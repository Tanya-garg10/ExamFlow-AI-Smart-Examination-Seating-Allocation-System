import { Router } from 'express';
import Papa from 'papaparse';
import { z } from 'zod';
import { asyncHandler, ApiError, parseBody } from '../http';
import {
  createStudent,
  deleteStudent,
  examRegistrations,
  findStudentByRoll,
  getStudent,
  listStudents,
  logActivity,
  registrationsForStudent,
  updateStudent,
} from '../repo';

export const studentsRouter = Router();

const SEMESTER_MIN = 1;
const SEMESTER_MAX = 8;

const studentSchema = z.object({
  studentId: z
    .string()
    .trim()
    .min(2, 'Roll number must be at least 2 characters')
    .max(32, 'Roll number is too long')
    .regex(/^[A-Za-z0-9\-_/]+$/, 'Roll number may contain letters, numbers, - _ and / only'),
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters').max(80),
  department: z.string().trim().min(2, 'Department is required').max(60),
  semester: z.coerce
    .number()
    .int('Semester must be a whole number')
    .min(SEMESTER_MIN, 'Semester must be between 1 and 8')
    .max(SEMESTER_MAX, 'Semester must be between 1 and 8'),
  email: z.string().trim().email('Enter a valid email address').max(120).optional().or(z.literal('')),
  phone: z.string().trim().max(24).optional().or(z.literal('')),
});

studentsRouter.get(
  '/',
  asyncHandler((_req, res) => {
    const students = listStudents();
    res.json({ students, total: students.length });
  }),
);

studentsRouter.get(
  '/template.csv',
  asyncHandler((_req, res) => {
    const rows = [
      ['student_id', 'full_name', 'department', 'semester', 'email', 'phone'],
      ['CS23-001', 'Aarav Sharma', 'Computer Science', '3', 'aarav.sharma@campus.edu', '9876500001'],
      ['IT23-014', 'Meera Nair', 'Information Technology', '3', 'meera.nair@campus.edu', '9876500002'],
      ['EC23-007', 'Rohan Verma', 'Electronics', '3', 'rohan.verma@campus.edu', '9876500003'],
    ];
    const csv = Papa.unparse(rows);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="examflow-students-template.csv"');
    res.send(csv);
  }),
);

studentsRouter.get(
  '/:id',
  asyncHandler((req, res) => {
    const student = getStudent(req.params.id);
    if (!student) throw new ApiError(404, 'Student not found');
    res.json({ student, examinations: registrationsForStudent(student.id) });
  }),
);

studentsRouter.post(
  '/',
  asyncHandler((req, res) => {
    const body = parseBody(studentSchema, req.body);
    if (findStudentByRoll(body.studentId)) {
      throw new ApiError(409, `Roll number ${body.studentId} already exists. Student IDs must be unique.`);
    }
    const student = createStudent({
      ...body,
      email: body.email || null,
      phone: body.phone || null,
    });
    logActivity('student', `Added student ${student.studentId} — ${student.fullName}`);
    res.status(201).json({ student });
  }),
);

studentsRouter.put(
  '/:id',
  asyncHandler((req, res) => {
    const existing = getStudent(req.params.id);
    if (!existing) throw new ApiError(404, 'Student not found');
    const body = parseBody(studentSchema, req.body);
    const clash = findStudentByRoll(body.studentId);
    if (clash && clash.id !== existing.id) {
      throw new ApiError(409, `Roll number ${body.studentId} is already used by another student.`);
    }
    const student = updateStudent(existing.id, {
      ...body,
      email: body.email || null,
      phone: body.phone || null,
    });
    logActivity('student', `Updated student ${body.studentId} — ${body.fullName}`);
    res.json({ student });
  }),
);

studentsRouter.delete(
  '/:id',
  asyncHandler((req, res) => {
    const existing = getStudent(req.params.id);
    if (!existing) throw new ApiError(404, 'Student not found');
    deleteStudent(existing.id);
    logActivity('student', `Removed student ${existing.studentId} — ${existing.fullName}`);
    res.json({ ok: true });
  }),
);

const importSchema = z.object({
  csv: z.string().min(1, 'CSV content is empty').max(2_000_000, 'CSV file is too large (max 2MB)'),
});

interface ImportReport {
  inserted: number;
  duplicates: number;
  invalid: number;
  total: number;
  errors: Array<{ row: number; message: string }>;
  students: ReturnType<typeof createStudent>[];
}

function normaliseHeader(header: string): string {
  return header.trim().toLowerCase().replace(/[\s-]+/g, '_');
}

const HEADER_ALIASES: Record<string, string> = {
  student_id: 'student_id',
  roll_number: 'student_id',
  roll_no: 'student_id',
  rollno: 'student_id',
  id: 'student_id',
  full_name: 'full_name',
  name: 'full_name',
  student_name: 'full_name',
  department: 'department',
  dept: 'department',
  branch: 'department',
  semester: 'semester',
  sem: 'semester',
  email: 'email',
  phone: 'phone',
  mobile: 'phone',
};

studentsRouter.post(
  '/import',
  asyncHandler((req, res) => {
    const { csv } = parseBody(importSchema, req.body);
    const parsed = Papa.parse<Record<string, string>>(csv, {
      header: true,
      skipEmptyLines: 'greedy',
      transformHeader: (header) => HEADER_ALIASES[normaliseHeader(header)] ?? normaliseHeader(header),
    });

    if (parsed.errors.length > 0 && parsed.data.length === 0) {
      throw new ApiError(422, `CSV could not be parsed: ${parsed.errors[0].message}`);
    }

    const report: ImportReport = { inserted: 0, duplicates: 0, invalid: 0, total: 0, errors: [], students: [] };
    const seenInFile = new Set<string>();

    parsed.data.forEach((rawRow, index) => {
      const rowNumber = index + 2; // header is row 1
      const row = Object.fromEntries(
        Object.entries(rawRow).map(([key, value]) => [key, typeof value === 'string' ? value.trim() : '']),
      );
      const hasContent = Object.values(row).some((value) => value !== '');
      if (!hasContent) return;
      report.total++;

      const candidate = {
        studentId: row.student_id ?? '',
        fullName: row.full_name ?? '',
        department: row.department ?? '',
        semester: row.semester ?? '',
        email: row.email ?? '',
        phone: row.phone ?? '',
      };

      const result = studentSchema.safeParse(candidate);
      if (!result.success) {
        report.invalid++;
        report.errors.push({
          row: rowNumber,
          message: result.error.issues[0]?.message ?? 'Invalid row',
        });
        return;
      }
      const rollKey = result.data.studentId.toLowerCase();
      if (seenInFile.has(rollKey)) {
        report.duplicates++;
        report.errors.push({ row: rowNumber, message: `Duplicate roll number ${result.data.studentId} inside the CSV` });
        return;
      }
      if (findStudentByRoll(result.data.studentId)) {
        report.duplicates++;
        report.errors.push({
          row: rowNumber,
          message: `Roll number ${result.data.studentId} already exists in the register`,
        });
        return;
      }
      seenInFile.add(rollKey);
      const student = createStudent({
        ...result.data,
        email: result.data.email || null,
        phone: result.data.phone || null,
      });
      report.inserted++;
      report.students.push(student);
    });

    if (report.inserted > 0) {
      logActivity('student', `Imported ${report.inserted} student(s) from CSV`, {
        inserted: report.inserted,
        duplicates: report.duplicates,
        invalid: report.invalid,
      });
    }
    res.status(201).json(report);
  }),
);

studentsRouter.get(
  '/:id/examinations',
  asyncHandler((req, res) => {
    const student = getStudent(req.params.id);
    if (!student) throw new ApiError(404, 'Student not found');
    res.json({ examinations: registrationsForStudent(student.id) });
  }),
);

export { examRegistrations };
