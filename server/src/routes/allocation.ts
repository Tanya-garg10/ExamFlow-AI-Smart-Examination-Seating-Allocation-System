import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler, ApiError, parseBody } from '../http';
import {
  allocationsForExam,
  clearAllocations,
  examRegistrations,
  getExam,
  getHallWithSeats,
  latestRun,
  listHalls,
  logActivity,
  saveAllocationRun,
  setExamStatus,
  updateExam,
  listStudents,
} from '../repo';
import { allocateSeats, toEngineHall } from '../services/allocation';
import type { HallUtilization, ValidationReport } from '../types';

export const allocationRouter = Router({ mergeParams: true });

interface DecoratedAllocation {
  hallId: string;
  hallName: string;
  hallCode: string;
  seatId: string;
  seatLabel: string;
  row: number;
  col: number;
  studentId: string;
  studentRoll: string;
  studentName: string;
  department: string;
  semester: number;
  groupKey: string;
}

function hallIndex() {
  return new Map(listHalls(true).map((hall) => [hall.id, hall]));
}

function decorateAllocations(examId: string): DecoratedAllocation[] {
  const students = new Map(listStudents().map((s) => [s.id, s]));
  const halls = hallIndex();
  return allocationsForExam(examId).map((allocation) => {
    const student = students.get(allocation.studentId);
    const hall = halls.get(allocation.hallId);
    return {
      hallId: allocation.hallId,
      hallName: hall?.name ?? 'Unknown hall',
      hallCode: hall?.code ?? '—',
      seatId: allocation.seatId,
      seatLabel: allocation.seatLabel,
      row: allocation.row,
      col: allocation.col,
      studentId: allocation.studentId,
      studentRoll: student?.studentId ?? '—',
      studentName: student?.fullName ?? 'Removed student',
      department: student?.department ?? '—',
      semester: student?.semester ?? 0,
      groupKey: allocation.groupKey,
    };
  });
}

allocationRouter.post(
  '/allocate',
  asyncHandler((req, res) => {
    const exam = getExam(req.params.id);
    if (!exam) throw new ApiError(404, 'Examination not found');

    const overrides = parseBody(
      z.object({
        separationMode: z.enum(['none', 'department', 'department_semester']).optional(),
        seatSpacing: z.coerce.number().int().min(0).max(5).optional(),
      }),
      req.body ?? {},
    );

    const effectiveExam = {
      ...exam,
      separationMode: overrides.separationMode ?? exam.separationMode,
      seatSpacing: overrides.seatSpacing ?? exam.seatSpacing,
    };

    if (overrides.separationMode !== undefined || overrides.seatSpacing !== undefined) {
      updateExam(exam.id, {
        name: exam.name,
        subject: exam.subject,
        department: exam.department,
        semester: exam.semester,
        examDate: exam.examDate,
        startTime: exam.startTime,
        endTime: exam.endTime,
        hallIds: exam.hallIds,
        separationMode: effectiveExam.separationMode,
        seatSpacing: effectiveExam.seatSpacing,
        notes: exam.notes,
        status: exam.status,
      });
    }

    const registrations = examRegistrations(exam.id);
    const halls = exam.hallIds
      .map((id) => getHallWithSeats(id))
      .filter((hall): hall is NonNullable<typeof hall> => Boolean(hall))
      .map(toEngineHall);

    const result = allocateSeats({
      exam: {
        id: exam.id,
        name: exam.name,
        separationMode: effectiveExam.separationMode,
        seatSpacing: effectiveExam.seatSpacing,
      },
      halls,
      students: registrations.map((student) => ({
        id: student.id,
        studentId: student.studentId,
        fullName: student.fullName,
        department: student.department,
        semester: student.semester,
      })),
    });

    saveAllocationRun(exam.id, result.report.engine, result.report, result.assignments);
    setExamStatus(exam.id, result.assignments.length > 0 ? 'allocated' : 'scheduled');

    logActivity(
      'allocation',
      `Allocated ${result.assignments.length}/${result.report.totalEligibleStudents} student(s) for ${exam.name}`,
      { hardViolations: result.report.hardViolations, halls: halls.length },
    );

    res.json({
      report: result.report,
      unallocated: result.unallocated,
      allocations: decorateAllocations(exam.id),
    });
  }),
);

allocationRouter.get(
  '/allocation',
  asyncHandler((req, res) => {
    const exam = getExam(req.params.id);
    if (!exam) throw new ApiError(404, 'Examination not found');

    const run = latestRun(exam.id);
    const allocations = decorateAllocations(exam.id);
    const registered = examRegistrations(exam.id);
    const allocatedIds = new Set(allocations.map((a) => a.studentId));
    const halls = exam.hallIds.map((id) => getHallWithSeats(id)).filter(Boolean);

    const availableSeats = halls.reduce((sum, hall) => {
      if (!hall!.isAvailable) return sum;
      return sum + hall!.rows * hall!.columns - (hall!.seats ?? []).filter((s) => s.blocked).length;
    }, 0);

    const reason = (() => {
      if (halls.length === 0) return 'No examination hall is assigned to this examination.';
      if (halls.every((h) => !h!.isAvailable)) return 'Every assigned hall is marked unavailable.';
      if (availableSeats === 0) return 'All seats in the assigned halls are blocked.';
      return `Insufficient capacity — ${registered.length} registered student(s) for ${availableSeats} usable seats.`;
    })();

    const unallocated = registered
      .filter((student) => !allocatedIds.has(student.id))
      .map((student) => ({
        studentId: student.id,
        rollNumber: student.studentId,
        fullName: student.fullName,
        department: student.department,
        semester: student.semester,
        reason: run ? reason : 'No allocation has been generated for this examination yet.',
      }));

    const report = (run?.summary ?? null) as ValidationReport | null;
    const hallUtilisation: HallUtilization[] = halls.map((hall) => {
      const blocked = (hall!.seats ?? []).filter((s) => s.blocked).length;
      const usable = hall!.isAvailable ? hall!.rows * hall!.columns - blocked : 0;
      const occupied = allocations.filter((a) => a.hallId === hall!.id).length;
      return {
        hallId: hall!.id,
        hallName: hall!.name,
        hallCode: hall!.code,
        totalSeats: hall!.rows * hall!.columns,
        blockedSeats: blocked,
        availableSeats: usable,
        occupiedSeats: occupied,
        freeSeats: Math.max(0, usable - occupied),
        utilizationPercent: usable === 0 ? 0 : Math.round((occupied / usable) * 10000) / 100,
        skipped: !hall!.isAvailable,
        skipReason: hall!.isAvailable ? undefined : 'Hall is marked unavailable',
      };
    });

    res.json({
      run: run ? { id: run.id, engine: run.engine, createdAt: run.createdAt } : null,
      report,
      allocations,
      unallocated,
      registered: registered.length,
      hallUtilisation,
      engine: 'ExamFlow Deterministic Greedy v1',
    });
  }),
);

allocationRouter.delete(
  '/allocation',
  asyncHandler((req, res) => {
    const exam = getExam(req.params.id);
    if (!exam) throw new ApiError(404, 'Examination not found');
    clearAllocations(exam.id);
    setExamStatus(exam.id, 'scheduled');
    logActivity('allocation', `Cleared the seating allocation for ${exam.name}`);
    res.json({ ok: true });
  }),
);

allocationRouter.get(
  '/seating',
  asyncHandler((req, res) => {
    const exam = getExam(req.params.id);
    if (!exam) throw new ApiError(404, 'Examination not found');
    const hallId = String(req.query.hallId ?? '');
    if (!hallId) throw new ApiError(422, 'Select a hall to view its seating chart.');
    const hall = getHallWithSeats(hallId);
    if (!hall) throw new ApiError(404, 'Hall not found');

    const allocations = decorateAllocations(exam.id).filter((a) => a.hallId === hallId);
    const bySeat = new Map(allocations.map((a) => [a.seatId, a]));
    const seats = (hall.seats ?? []).map((seat) => {
      const allocation = bySeat.get(seat.id);
      return {
        id: seat.id,
        label: seat.label,
        row: seat.row,
        col: seat.col,
        blocked: seat.blocked,
        occupied: Boolean(allocation),
        student: allocation
          ? {
              id: allocation.studentId,
              rollNumber: allocation.studentRoll,
              fullName: allocation.studentName,
              department: allocation.department,
              semester: allocation.semester,
            }
          : null,
      };
    });

    const usable = hall.seats?.filter((s) => !s.blocked).length ?? 0;
    res.json({
      examination: { id: exam.id, name: exam.name, subject: exam.subject, examDate: exam.examDate, startTime: exam.startTime, endTime: exam.endTime },
      hall: {
        id: hall.id,
        name: hall.name,
        code: hall.code,
        building: hall.building,
        rows: hall.rows,
        columns: hall.columns,
        isAvailable: hall.isAvailable,
        invigilatorsRequired: hall.invigilatorsRequired,
      },
      seats,
      stats: {
        total: hall.rows * hall.columns,
        blocked: (hall.seats ?? []).filter((s) => s.blocked).length,
        usable,
        occupied: allocations.length,
        free: Math.max(0, usable - allocations.length),
        utilizationPercent: usable === 0 ? 0 : Math.round((allocations.length / usable) * 10000) / 100,
      },
    });
  }),
);
