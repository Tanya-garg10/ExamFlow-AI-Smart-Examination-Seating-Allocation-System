import { Router } from 'express';
import { asyncHandler, ApiError } from '../http';
import {
  allocationsForExam,
  dutyAssignments,
  examRegistrations,
  getExam,
  getHallWithSeats,
  getSettings,
  latestRun,
  listExams,
  listHalls,
  listInvigilators,
  listReports,
  logActivity,
  recordReport,
} from '../repo';
import {
  examSeatingPdf,
  examSummaryPdf,
  hallSeatingPdf,
  invigilatorDutyPdf,
  studentAllocationPdf,
  type ReportContext,
  type ReportHall,
} from '../services/pdf/reports';
import type { ValidationReport } from '../types';

export const reportsRouter = Router();

const REPORT_TYPES = [
  'exam-seating',
  'hall-seating',
  'student-allocations',
  'invigilator-duties',
  'exam-summary',
] as const;

type ReportType = (typeof REPORT_TYPES)[number];

const REPORT_LABELS: Record<ReportType, string> = {
  'exam-seating': 'Examination seating chart',
  'hall-seating': 'Hall-wise seating chart',
  'student-allocations': 'Student-wise seat allocation',
  'invigilator-duties': 'Invigilator duty allocation',
  'exam-summary': 'Examination summary report',
};

function buildContext(examId?: string): ReportContext {
  const settings = getSettings();
  const halls = listHalls(true).map<ReportHall>((hall) => ({
    id: hall.id,
    name: hall.name,
    code: hall.code,
    building: hall.building,
    rows: hall.rows,
    columns: hall.columns,
    seats: hall.seats ?? [],
  }));
  return {
    settings,
    halls,
    students: examId
      ? examRegistrations(examId).map((s) => ({
          id: s.id,
          studentId: s.studentId,
          fullName: s.fullName,
          department: s.department,
          semester: s.semester,
        }))
      : [],
    allocations: examId
      ? allocationsForExam(examId).map((a) => ({
          hallId: a.hallId,
          seatId: a.seatId,
          seatLabel: a.seatLabel,
          row: a.row,
          col: a.col,
          studentId: a.studentId,
          groupKey: a.groupKey,
        }))
      : [],
    duties: dutyAssignments(examId).map((d) => ({
      examId: d.examId,
      hallId: d.hallId,
      invigilatorId: d.invigilatorId,
    })),
    invigilators: listInvigilators(),
    exams: listExams(),
  };
}

function safeFileName(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

reportsRouter.get(
  '/',
  asyncHandler((_req, res) => {
    res.json({ reports: listReports(30), types: REPORT_TYPES.map((type) => ({ type, label: REPORT_LABELS[type] })) });
  }),
);

reportsRouter.get(
  '/pdf/:type',
  asyncHandler(async (req, res) => {
    const type = req.params.type as ReportType;
    if (!REPORT_TYPES.includes(type)) throw new ApiError(404, 'Unknown report type');
    const examId = typeof req.query.examId === 'string' ? req.query.examId : undefined;
    const hallId = typeof req.query.hallId === 'string' ? req.query.hallId : undefined;

    const exam = examId ? getExam(examId) : undefined;
    if (type !== 'invigilator-duties' && !exam) {
      throw new ApiError(422, 'Select an examination before generating this report.');
    }

    let buffer: Buffer;
    let title: string;
    let fileName: string;

    if (type === 'exam-seating') {
      const ctx = buildContext(exam!.id);
      buffer = await examSeatingPdf(exam!, ctx);
      title = `${REPORT_LABELS[type]} — ${exam!.name}`;
      fileName = `examflow-seating-${safeFileName(exam!.name)}.pdf`;
    } else if (type === 'hall-seating') {
      if (!hallId) throw new ApiError(422, 'Select a hall to generate a hall-wise seating chart.');
      const hall = getHallWithSeats(hallId);
      if (!hall) throw new ApiError(404, 'Hall not found');
      const ctx = buildContext(exam!.id);
      const reportHall = ctx.halls.find((h) => h.id === hallId);
      if (!reportHall) throw new ApiError(404, 'Hall not found');
      buffer = await hallSeatingPdf(exam!, reportHall, ctx);
      title = `${REPORT_LABELS[type]} — ${hall.name} (${exam!.name})`;
      fileName = `examflow-hall-${safeFileName(hall.code)}-${safeFileName(exam!.name)}.pdf`;
    } else if (type === 'student-allocations') {
      const ctx = buildContext(exam!.id);
      buffer = await studentAllocationPdf(exam!, ctx);
      title = `${REPORT_LABELS[type]} — ${exam!.name}`;
      fileName = `examflow-allocations-${safeFileName(exam!.name)}.pdf`;
    } else if (type === 'invigilator-duties') {
      const ctx = buildContext(exam?.id);
      buffer = await invigilatorDutyPdf(ctx, exam);
      title = exam ? `${REPORT_LABELS[type]} — ${exam.name}` : REPORT_LABELS[type];
      fileName = `examflow-invigilator-duties${exam ? `-${safeFileName(exam.name)}` : ''}.pdf`;
    } else {
      const ctx = buildContext(exam!.id);
      const run = latestRun(exam!.id);
      const report = (run?.summary ?? null) as ValidationReport | null;
      buffer = await examSummaryPdf(exam!, ctx, {
        summary: report
          ? `Engine ${report.engine} · ${report.allocatedStudents}/${report.totalEligibleStudents} students seated · hard violations: ${report.hardViolations} · utilisation ${report.utilizationPercent}%. ${report.notes.join(' ')}`
          : 'No allocation has been generated for this examination yet.',
      });
      title = `${REPORT_LABELS[type]} — ${exam!.name}`;
      fileName = `examflow-summary-${safeFileName(exam!.name)}.pdf`;
    }

    recordReport({
      reportType: type,
      examId: exam?.id ?? null,
      hallId: hallId ?? null,
      title,
      fileName,
      sizeBytes: buffer.length,
    });
    logActivity('report', `Generated ${REPORT_LABELS[type]}${exam ? ` for ${exam.name}` : ''}`);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.setHeader('Content-Length', String(buffer.length));
    res.setHeader('Cache-Control', 'no-store');
    res.end(buffer);
  }),
);
