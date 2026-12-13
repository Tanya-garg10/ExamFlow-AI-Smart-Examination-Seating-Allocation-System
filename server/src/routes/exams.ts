import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler, ApiError, parseBody } from '../http';
import {
  allocationsForExam,
  clearAllocations,
  clearDutiesForExam,
  clearRegistrations,
  createExam,
  deleteExam,
  dutyAssignments,
  examRegistrations,
  getExam,
  getHallWithSeats,
  latestRun,
  listExams,
  listHalls,
  listStudents,
  logActivity,
  registerStudent,
  registrationCount,
  unregisterStudent,
  updateExam,
  setExamStatus,
} from '../repo';
import { slotsOverlap } from '../services/invigilators';
import type { Examination } from '../types';

export const examsRouter = Router();

const timePattern = /^([01]\d|2[0-3]):([0-5]\d)$/;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;

const examSchema = z
  .object({
    name: z.string().trim().min(3, 'Examination name must be at least 3 characters').max(80),
    subject: z.string().trim().min(2, 'Subject is required').max(80),
    department: z.string().trim().min(2).max(60).default('ALL'),
    semester: z.coerce.number().int().min(0, 'Semester must be 0 (all) or 1-8').max(8).default(0),
    examDate: z.string().regex(datePattern, 'Date must be in YYYY-MM-DD format'),
    startTime: z.string().regex(timePattern, 'Start time must be HH:MM'),
    endTime: z.string().regex(timePattern, 'End time must be HH:MM'),
    hallIds: z.array(z.string()).default([]),
    separationMode: z.enum(['none', 'department', 'department_semester']).default('department_semester'),
    seatSpacing: z.coerce.number().int().min(0).max(5).default(0),
    notes: z.string().trim().max(400).optional().or(z.literal('')),
    autoRegister: z.boolean().default(true),
  })
  .refine((value) => value.endTime > value.startTime, {
    message: 'End time must be after the start time',
    path: ['endTime'],
  })
  .refine((value) => {
    const date = new Date(`${value.examDate}T00:00:00`);
    return !Number.isNaN(date.getTime());
  }, { message: 'Enter a valid examination date', path: ['examDate'] });

function toMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

/**
 * Prevents invalid or conflicting examination configurations:
 *  - halls must exist and be available;
 *  - two examinations cannot share a hall in overlapping time slots;
 *  - the same subject cannot be scheduled twice for the same cohort and slot.
 */
function assertExamConfigValid(
  candidate: {
    id?: string;
    name: string;
    subject: string;
    department: string;
    semester: number;
    examDate: string;
    startTime: string;
    endTime: string;
    hallIds: string[];
  },
  existingExams: Examination[],
) {
  const halls = listHalls();
  for (const hallId of candidate.hallIds) {
    const hall = halls.find((h) => h.id === hallId);
    if (!hall) throw new ApiError(422, 'One of the selected halls no longer exists.');
    if (!hall.isAvailable) {
      throw new ApiError(409, `${hall.name} is marked unavailable and cannot be assigned to an examination.`);
    }
  }

  for (const other of existingExams) {
    if (other.id === candidate.id) continue;
    const overlaps = slotsOverlap(candidate, other);
    if (!overlaps) continue;
    const sharedHalls = candidate.hallIds.filter((id) => other.hallIds.includes(id));
    if (sharedHalls.length > 0) {
      const names = sharedHalls
        .map((id) => halls.find((h) => h.id === id)?.name ?? 'a hall')
        .join(', ');
      throw new ApiError(
        409,
        `Hall conflict: ${names} is already used by “${other.name}” on ${other.examDate} between ${other.startTime} and ${other.endTime}.`,
      );
    }
    if (
      other.subject.toLowerCase() === candidate.subject.toLowerCase() &&
      other.department === candidate.department &&
      other.semester === candidate.semester
    ) {
      throw new ApiError(
        409,
        `Duplicate session: “${other.name}” already schedules ${candidate.subject} for this cohort at the same time.`,
      );
    }
  }

  if (toMinutes(candidate.endTime) - toMinutes(candidate.startTime) < 15) {
    throw new ApiError(422, 'An examination slot must be at least 15 minutes long.');
  }
}

function decorate(exam: Examination) {
  const halls = listHalls();
  const registered = registrationCount(exam.id);
  const allocations = allocationsForExam(exam.id);
  const run = latestRun(exam.id);
  const duties = dutyAssignments(exam.id).length;
  return {
    ...exam,
    registered,
    allocated: allocations.length,
    unallocated: Math.max(0, registered - allocations.length),
    hasAllocation: allocations.length > 0,
    dutiesAssigned: duties,
    halls: exam.hallIds
      .map((id) => halls.find((h) => h.id === id))
      .filter(Boolean)
      .map((h) => ({
        id: h!.id,
        name: h!.name,
        code: h!.code,
        rows: h!.rows,
        columns: h!.columns,
        isAvailable: h!.isAvailable,
        invigilatorsRequired: h!.invigilatorsRequired,
      })),
    utilization: (run?.summary as { utilizationPercent?: number } | null)?.utilizationPercent ?? null,
    conflicts: (run?.summary as { hardViolations?: number } | null)?.hardViolations ?? null,
  };
}

examsRouter.get(
  '/',
  asyncHandler((_req, res) => {
    const exams = listExams().map(decorate);
    res.json({ examinations: exams, total: exams.length });
  }),
);

examsRouter.get(
  '/:id',
  asyncHandler((req, res) => {
    const exam = getExam(req.params.id);
    if (!exam) throw new ApiError(404, 'Examination not found');
    const registrations = examRegistrations(exam.id);
    const halls = exam.hallIds.map((id) => getHallWithSeats(id)).filter(Boolean);
    const run = latestRun(exam.id);
    res.json({
      examination: decorate(exam),
      registrations,
      halls,
      allocation: run,
      duties: dutyAssignments(exam.id),
    });
  }),
);

examsRouter.post(
  '/',
  asyncHandler((req, res) => {
    const body = parseBody(examSchema, req.body);
    assertExamConfigValid(body, listExams());

    const exam = createExam({
      ...body,
      notes: body.notes || null,
    });

    let autoRegistered = 0;
    if (body.autoRegister) {
      const eligible = listStudents().filter(
        (student) =>
          (body.department === 'ALL' || student.department === body.department) &&
          (body.semester === 0 || student.semester === body.semester),
      );
      for (const student of eligible) {
        registerStudent(exam.id, student.id);
        autoRegistered++;
      }
    }

    logActivity(
      'exam',
      `Scheduled ${exam.name} (${exam.subject}) on ${exam.examDate} · ${autoRegistered} student(s) auto-registered`,
    );
    res.status(201).json({ examination: decorate(exam), autoRegistered });
  }),
);

examsRouter.put(
  '/:id',
  asyncHandler((req, res) => {
    const existing = getExam(req.params.id);
    if (!existing) throw new ApiError(404, 'Examination not found');
    const body = parseBody(examSchema, req.body);
    assertExamConfigValid({ ...body, id: existing.id }, listExams());

    const exam = updateExam(existing.id, {
      ...body,
      notes: body.notes || null,
      status: existing.status,
    });

    // A schedule or hall change invalidates the previous layout, so the stale
    // allocation is cleared rather than left to silently misrepresent the exam.
    const scheduleChanged =
      existing.examDate !== body.examDate ||
      existing.startTime !== body.startTime ||
      existing.endTime !== body.endTime ||
      JSON.stringify(existing.hallIds) !== JSON.stringify(body.hallIds);
    if (scheduleChanged && existing.hallIds.length > 0) {
      clearAllocations(existing.id);
      clearDutiesForExam(existing.id);
      setExamStatus(existing.id, 'scheduled');
    }

    logActivity('exam', `Updated ${body.name} (${body.subject})`);
    res.json({
      examination: decorate(exam!),
      allocationCleared: scheduleChanged,
    });
  }),
);

examsRouter.delete(
  '/:id',
  asyncHandler((req, res) => {
    const existing = getExam(req.params.id);
    if (!existing) throw new ApiError(404, 'Examination not found');
    deleteExam(existing.id);
    logActivity('exam', `Deleted examination ${existing.name}`);
    res.json({ ok: true });
  }),
);

examsRouter.post(
  '/:id/registrations',
  asyncHandler((req, res) => {
    const exam = getExam(req.params.id);
    if (!exam) throw new ApiError(404, 'Examination not found');
    const body = parseBody(
      z.object({
        studentIds: z.array(z.string()).optional(),
        auto: z.boolean().optional(),
      }),
      req.body,
    );

    if (body.auto) {
      const eligible = listStudents().filter(
        (student) =>
          (exam.department === 'ALL' || student.department === exam.department) &&
          (exam.semester === 0 || student.semester === exam.semester),
      );
      for (const student of eligible) registerStudent(exam.id, student.id);
      logActivity('exam', `Re-synced registrations for ${exam.name} — ${eligible.length} eligible student(s)`);
      return res.json({ registered: registrationCount(exam.id), added: eligible.length });
    }

    if (!body.studentIds || body.studentIds.length === 0) {
      throw new ApiError(422, 'Select at least one student to register.');
    }
    const students = listStudents();
    let added = 0;
    for (const id of body.studentIds) {
      if (!students.some((s) => s.id === id)) {
        throw new ApiError(422, 'One of the selected students no longer exists.');
      }
      registerStudent(exam.id, id);
      added++;
    }
    logActivity('exam', `Added ${added} student(s) to ${exam.name}`);
    res.json({ registered: registrationCount(exam.id), added });
  }),
);

examsRouter.delete(
  '/:id/registrations/:studentId',
  asyncHandler((req, res) => {
    const exam = getExam(req.params.id);
    if (!exam) throw new ApiError(404, 'Examination not found');
    unregisterStudent(exam.id, req.params.studentId);
    res.json({ registered: registrationCount(exam.id) });
  }),
);

examsRouter.delete(
  '/:id/registrations',
  asyncHandler((req, res) => {
    const exam = getExam(req.params.id);
    if (!exam) throw new ApiError(404, 'Examination not found');
    clearRegistrations(exam.id);
    clearAllocations(exam.id);
    logActivity('exam', `Cleared all registrations for ${exam.name}`);
    res.json({ registered: 0 });
  }),
);
