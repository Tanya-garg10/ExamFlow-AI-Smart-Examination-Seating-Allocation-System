import { Router } from 'express';
import { asyncHandler, ApiError } from '../http';
import {
  clearDutiesForExam,
  dutyAssignments,
  getExam,
  getHallWithSeats,
  getInvigilator,
  insertDuty,
  listExams,
  listHalls,
  listInvigilators,
  listUnavailability,
  logActivity,
  dutyCountForInvigilator,
} from '../repo';
import { planDuties } from '../services/invigilators';
import type { DutyPlan } from '../types';

export const dutiesRouter = Router({ mergeParams: true });

function buildCommitments(examId: string) {
  const exams = listExams();
  const all = dutyAssignments();
  const commitments = new Map<string, Array<{ id: string; examDate: string; startTime: string; endTime: string }>>();
  for (const duty of all) {
    if (duty.examId === examId) continue;
    const exam = exams.find((e) => e.id === duty.examId);
    if (!exam) continue;
    const list = commitments.get(duty.invigilatorId) ?? [];
    list.push({ id: exam.id, examDate: exam.examDate, startTime: exam.startTime, endTime: exam.endTime });
    commitments.set(duty.invigilatorId, list);
  }
  return commitments;
}

function currentPlan(examId: string): DutyPlan {
  const exam = getExam(examId)!;
  const halls = listHalls();
  const invigilators = listInvigilators();
  const duties = dutyAssignments(examId);
  const hallPlans = exam.hallIds
    .map((id) => halls.find((h) => h.id === id))
    .filter((hall): hall is NonNullable<typeof hall> => Boolean(hall))
    .map((hall) => ({
      hallId: hall.id,
      hallName: hall.name,
      required: hall.isAvailable ? hall.invigilatorsRequired : 0,
      assigned: duties
        .filter((d) => d.hallId === hall.id)
        .map((d) => {
          const person = invigilators.find((i) => i.id === d.invigilatorId);
          return {
            invigilatorId: d.invigilatorId,
            employeeId: person?.employeeId ?? '—',
            fullName: person?.fullName ?? 'Removed invigilator',
          };
        }),
    }));

  const requiredTotal = hallPlans.reduce((sum, h) => sum + h.required, 0);
  const assignedTotal = hallPlans.reduce((sum, h) => sum + h.assigned.length, 0);
  return {
    examId: exam.id,
    examName: exam.name,
    requiredTotal,
    assignedTotal,
    halls: hallPlans,
    unassignedHalls: hallPlans
      .filter((h) => h.assigned.length < h.required)
      .map((h) => ({
        hallId: h.hallId,
        hallName: h.hallName,
        missing: h.required - h.assigned.length,
        reason: 'Not enough available invigilators for this slot.',
      })),
    poolSize: invigilators.filter((i) => i.available).length,
    notes:
      requiredTotal === assignedTotal
        ? ['All hall requirements are covered with no overlapping duties.']
        : ['Some halls still need an invigilator.'],
  };
}

dutiesRouter.get(
  '/duties',
  asyncHandler((req, res) => {
    const exam = getExam(req.params.id);
    if (!exam) throw new ApiError(404, 'Examination not found');
    res.json({ plan: currentPlan(exam.id) });
  }),
);

dutiesRouter.post(
  '/duties/assign',
  asyncHandler((req, res) => {
    const exam = getExam(req.params.id);
    if (!exam) throw new ApiError(404, 'Examination not found');

    const halls = listHalls();
    const invigilators = listInvigilators();
    const unavailability = listUnavailability();
    const exams = listExams();

    // Load is measured *outside* this examination: the exam's own duties are about to be
    // replaced, so counting them would unfairly penalise its existing invigilators.
    const thisExamDuties = dutyAssignments(exam.id);
    const existingLoad = new Map<string, number>();
    for (const invigilator of invigilators) {
      const ownDuties = thisExamDuties.filter((d) => d.invigilatorId === invigilator.id).length;
      existingLoad.set(invigilator.id, dutyCountForInvigilator(invigilator.id) - ownDuties);
    }

    const { plan, assignments } = planDuties({
      exam,
      halls,
      invigilators,
      unavailability,
      exams,
      existingLoad,
      commitments: buildCommitments(exam.id),
    });

    clearDutiesForExam(exam.id);
    for (const assignment of assignments) {
      insertDuty(exam.id, assignment.hallId, assignment.invigilatorId);
    }

    logActivity(
      'invigilation',
      `Assigned ${plan.assignedTotal}/${plan.requiredTotal} invigilator duty slot(s) for ${exam.name}`,
      { unassignedHalls: plan.unassignedHalls.length },
    );

    // The persisted view is authoritative for totals, but the engine's own reasons
    // explain *why* a hall stayed empty, so they are merged in for the administrator.
    const persisted = currentPlan(exam.id);
    const detailedReason = new Map(plan.unassignedHalls.map((hall) => [hall.hallId, hall.reason]));
    res.json({
      plan: {
        ...persisted,
        unassignedHalls: persisted.unassignedHalls.map((hall) => ({
          ...hall,
          reason: detailedReason.get(hall.hallId) ?? hall.reason,
        })),
        notes: plan.notes,
      },
      computed: plan,
    });
  }),
);

dutiesRouter.delete(
  '/duties',
  asyncHandler((req, res) => {
    const exam = getExam(req.params.id);
    if (!exam) throw new ApiError(404, 'Examination not found');
    clearDutiesForExam(exam.id);
    logActivity('invigilation', `Cleared invigilator duties for ${exam.name}`);
    res.json({ plan: currentPlan(exam.id) });
  }),
);

dutiesRouter.post(
  '/duties/manual',
  asyncHandler((req, res) => {
    const exam = getExam(req.params.id);
    if (!exam) throw new ApiError(404, 'Examination not found');
    const hallId = String(req.body?.hallId ?? '');
    const invigilatorId = String(req.body?.invigilatorId ?? '');
    const hall = getHallWithSeats(hallId);
    if (!hall) throw new ApiError(422, 'Select a valid hall.');
    const invigilator = getInvigilator(invigilatorId);
    if (!invigilator) throw new ApiError(422, 'Select a valid invigilator.');
    if (!invigilator.available) throw new ApiError(409, `${invigilator.fullName} is currently unavailable.`);

    const clash = dutyAssignments().find((d) => {
      if (d.invigilatorId !== invigilatorId || d.examId === exam.id) return false;
      const other = examsFind(d.examId);
      if (!other) return false;
      const overlap =
        other.examDate === exam.examDate &&
        other.startTime < exam.endTime &&
        exam.startTime < other.endTime;
      return overlap;
    });
    if (clash) {
      const other = examsFind(clash.examId);
      throw new ApiError(
        409,
        `${invigilator.fullName} is already on duty for “${other?.name ?? 'another examination'}” in an overlapping slot.`,
      );
    }

    insertDuty(exam.id, hallId, invigilatorId);
    logActivity('invigilation', `Manually assigned ${invigilator.fullName} to ${hall.name} for ${exam.name}`);
    res.json({ plan: currentPlan(exam.id) });
  }),
);

function examsFind(id: string) {
  return listExams().find((exam) => exam.id === id);
}
