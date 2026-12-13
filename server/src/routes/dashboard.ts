import { Router } from 'express';
import { asyncHandler } from '../http';
import {
  allocatedSeatCount,
  allocationsForExam,
  availableSeatTotal,
  dutyAssignments,
  examCount,
  examRegistrations,
  hallCount,
  invigilatorCount,
  latestRun,
  listActivities,
  listExams,
  listHalls,
  listInvigilators,
  listStudents,
  studentCount,
  studentCountByDepartment,
  studentCountBySemester,
  upcomingExams,
  demoCounts,
} from '../repo';
import { planningInsights } from '../services/ai';
import type { ValidationReport } from '../types';

export const dashboardRouter = Router();

dashboardRouter.get(
  '/',
  asyncHandler((_req, res) => {
    const students = listStudents();
    const halls = listHalls(true);
    const exams = listExams();
    const invigilators = listInvigilators();
    const seatTotals = availableSeatTotal();
    const allocated = allocatedSeatCount();
    const duties = dutyAssignments();

    const examStats = exams.map((exam) => {
      const registered = examRegistrations(exam.id).length;
      const allocations = allocationsForExam(exam.id);
      const run = latestRun(exam.id);
      const report = (run?.summary ?? null) as ValidationReport | null;
      const examHalls = exam.hallIds
        .map((id) => halls.find((h) => h.id === id))
        .filter((h): h is NonNullable<typeof h> => Boolean(h));
      const usable = examHalls
        .filter((h) => h.isAvailable)
        .reduce((sum, h) => sum + h.rows * h.columns - (h.seats ?? []).filter((s) => s.blocked).length, 0);
      const requiredDuties = examHalls
        .filter((h) => h.isAvailable)
        .reduce((sum, h) => sum + h.invigilatorsRequired, 0);
      return {
        id: exam.id,
        name: exam.name,
        subject: exam.subject,
        examDate: exam.examDate,
        startTime: exam.startTime,
        endTime: exam.endTime,
        department: exam.department,
        semester: exam.semester,
        status: exam.status,
        halls: examHalls.map((h) => ({ id: h.id, name: h.name, code: h.code })),
        registered,
        allocated: allocations.length,
        unallocated: Math.max(0, registered - allocations.length),
        usableSeats: usable,
        utilization: report?.utilizationPercent ?? null,
        hardViolations: report?.hardViolations ?? null,
        adjacentSameGroupPairs: report?.adjacentSameGroupPairs ?? null,
        requiredDuties,
        assignedDuties: duties.filter((d) => d.examId === exam.id).length,
        hasAllocation: allocations.length > 0,
      };
    });

    const conflicts = examStats.reduce((sum, exam) => sum + (exam.hardViolations ?? 0), 0);
    const allocatedStudents = new Set(
      exams.flatMap((exam) => allocationsForExam(exam.id).map((a) => a.studentId)),
    ).size;

    const hallUtilisation = halls.map((hall) => {
      const blocked = (hall.seats ?? []).filter((s) => s.blocked).length;
      const usable = hall.isAvailable ? hall.rows * hall.columns - blocked : 0;
      const occupied = exams.reduce(
        (sum, exam) => sum + allocationsForExam(exam.id).filter((a) => a.hallId === hall.id).length,
        0,
      );
      return {
        id: hall.id,
        name: hall.name,
        code: hall.code,
        capacity: hall.rows * hall.columns,
        blocked,
        usable,
        occupied,
        isAvailable: hall.isAvailable,
        utilizationPercent: usable === 0 ? 0 : Math.round((occupied / usable) * 100),
      };
    });

    res.json({
      stats: {
        students: studentCount(),
        examinations: examCount(),
        halls: hallCount(),
        hallsAvailable: halls.filter((h) => h.isAvailable).length,
        invigilators: invigilatorCount(),
        invigilatorsAvailable: invigilators.filter((i) => i.available).length,
        allocatedStudents,
        allocationRecords: allocated,
        availableSeats: seatTotals.available,
        blockedSeats: seatTotals.blocked,
        utilizationPercent: seatTotals.available === 0 ? 0 : Math.round((allocated / seatTotals.available) * 100),
        conflicts,
        dutiesAssigned: duties.length,
        totalSeats: seatTotals.total,
      },
      upcoming: upcomingExams(6).map((exam) => {
        const stat = examStats.find((s) => s.id === exam.id);
        return {
          id: exam.id,
          name: exam.name,
          subject: exam.subject,
          examDate: exam.examDate,
          startTime: exam.startTime,
          endTime: exam.endTime,
          halls: stat?.halls ?? [],
          registered: stat?.registered ?? 0,
          allocated: stat?.allocated ?? 0,
          status: exam.status,
        };
      }),
      examStats,
      hallUtilisation,
      departments: studentCountByDepartment(),
      semesters: studentCountBySemester(),
      activities: listActivities(10),
      insights: planningInsights().slice(0, 6),
      demo: demoCounts(),
      totals: {
        registeredAcrossExams: examStats.reduce((sum, e) => sum + e.registered, 0),
        studentRecords: students.length,
        examsAwaitingAllocation: examStats.filter((e) => e.registered > 0 && !e.hasAllocation).length,
        examsWithUnallocated: examStats.filter((e) => e.unallocated > 0).length,
        examsUnderstaffed: examStats.filter((e) => e.assignedDuties < e.requiredDuties).length,
      },
    });
  }),
);
