import { randomUUID } from 'node:crypto';
import { all, one, run, transaction, count, resetDatabase } from './db';
import type {
  Activity,
  DutyAssignment,
  Examination,
  Hall,
  Invigilator,
  InvigilatorUnavailability,
  ReportRecord,
  Seat,
  SeatingAllocation,
  SeparationMode,
  Student,
} from './types';

export const nowIso = () => new Date().toISOString();
export const newId = () => randomUUID();

export function rowLabel(index: number): string {
  // 0 -> A, 25 -> Z, 26 -> AA
  let n = index;
  let label = '';
  do {
    label = String.fromCharCode(65 + (n % 26)) + label;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return label;
}

export function seatLabel(row: number, col: number): string {
  return `${rowLabel(row)}${col + 1}`;
}

/* ------------------------------------------------------------------ settings */

export function getSetting(key: string, fallback = ''): string {
  const row = one<{ value: string }>('SELECT value FROM settings WHERE key = ?', key);
  return row ? row.value : fallback;
}

export function setSetting(key: string, value: string) {
  run(
    `INSERT INTO settings (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    key,
    value,
  );
}

export const SETTINGS_DEFAULTS = {
  institutionName: 'Rack It Up Institute of Technology',
  institutionShort: 'Rack It Up Institute',
  academicYear: '2025-2026',
  defaultSeparationMode: 'department_semester' as SeparationMode,
  defaultSeatSpacing: '0',
  examOfficerName: 'Examination Controller',
};

export function getSettings() {
  return {
    institutionName: getSetting('institutionName', SETTINGS_DEFAULTS.institutionName),
    institutionShort: getSetting('institutionShort', SETTINGS_DEFAULTS.institutionShort),
    academicYear: getSetting('academicYear', SETTINGS_DEFAULTS.academicYear),
    defaultSeparationMode: getSetting(
      'defaultSeparationMode',
      SETTINGS_DEFAULTS.defaultSeparationMode,
    ) as SeparationMode,
    defaultSeatSpacing: Number(getSetting('defaultSeatSpacing', SETTINGS_DEFAULTS.defaultSeatSpacing)),
    examOfficerName: getSetting('examOfficerName', SETTINGS_DEFAULTS.examOfficerName),
  };
}

/* ------------------------------------------------------------------ students */

interface StudentRow {
  id: string;
  student_id: string;
  full_name: string;
  department: string;
  semester: number;
  email: string | null;
  phone: string | null;
  is_demo: number;
  created_at: string;
  updated_at: string;
}

function mapStudent(r: StudentRow): Student {
  return {
    id: r.id,
    studentId: r.student_id,
    fullName: r.full_name,
    department: r.department,
    semester: Number(r.semester),
    email: r.email,
    phone: r.phone,
    isDemo: !!r.is_demo,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export function listStudents(): Student[] {
  return all<StudentRow>('SELECT * FROM students ORDER BY student_id COLLATE NOCASE ASC').map(mapStudent);
}

export function getStudent(id: string): Student | undefined {
  const row = one<StudentRow>('SELECT * FROM students WHERE id = ?', id);
  return row ? mapStudent(row) : undefined;
}

export function findStudentByRoll(studentId: string): Student | undefined {
  const row = one<StudentRow>('SELECT * FROM students WHERE student_id = ? COLLATE NOCASE', studentId.trim());
  return row ? mapStudent(row) : undefined;
}

export function createStudent(input: {
  studentId: string;
  fullName: string;
  department: string;
  semester: number;
  email?: string | null;
  phone?: string | null;
  isDemo?: boolean;
}): Student {
  const id = newId();
  const ts = nowIso();
  run(
    `INSERT INTO students (id, student_id, full_name, department, semester, email, phone, is_demo, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    input.studentId.trim(),
    input.fullName.trim(),
    input.department.trim(),
    input.semester,
    input.email ?? null,
    input.phone ?? null,
    input.isDemo ? 1 : 0,
    ts,
    ts,
  );
  return getStudent(id)!;
}

export function updateStudent(
  id: string,
  input: {
    studentId: string;
    fullName: string;
    department: string;
    semester: number;
    email?: string | null;
    phone?: string | null;
  },
) {
  run(
    `UPDATE students SET student_id = ?, full_name = ?, department = ?, semester = ?, email = ?, phone = ?, updated_at = ?
     WHERE id = ?`,
    input.studentId.trim(),
    input.fullName.trim(),
    input.department.trim(),
    input.semester,
    input.email ?? null,
    input.phone ?? null,
    nowIso(),
    id,
  );
  return getStudent(id);
}

export function deleteStudent(id: string) {
  run('DELETE FROM students WHERE id = ?', id);
}

export function studentCount(): number {
  return count('SELECT COUNT(*) AS c FROM students');
}

export function distinctDepartments(): string[] {
  return all<{ department: string }>(
    'SELECT DISTINCT department FROM students ORDER BY department COLLATE NOCASE',
  ).map((r) => r.department);
}

export function studentCountByDepartment(): Array<{ department: string; total: number }> {
  return all<{ department: string; total: number }>(
    'SELECT department, COUNT(*) AS total FROM students GROUP BY department ORDER BY department',
  ).map((r) => ({ department: r.department, total: Number(r.total) }));
}

export function studentCountBySemester(): Array<{ semester: number; total: number }> {
  return all<{ semester: number; total: number }>(
    'SELECT semester, COUNT(*) AS total FROM students GROUP BY semester ORDER BY semester',
  ).map((r) => ({ semester: Number(r.semester), total: Number(r.total) }));
}

/* --------------------------------------------------------------------- halls */

interface HallRow {
  id: string;
  name: string;
  code: string;
  building: string | null;
  rows: number;
  columns: number;
  is_available: number;
  invigilators_required: number;
  is_demo: number;
  created_at: string;
  updated_at: string;
}

interface SeatRow {
  id: string;
  hall_id: string;
  label: string;
  row_index: number;
  col_index: number;
  blocked: number;
}

function mapSeat(r: SeatRow): Seat {
  return {
    id: r.id,
    hallId: r.hall_id,
    label: r.label,
    row: Number(r.row_index),
    col: Number(r.col_index),
    blocked: !!r.blocked,
  };
}

function mapHall(r: HallRow): Hall {
  return {
    id: r.id,
    name: r.name,
    code: r.code,
    building: r.building,
    rows: Number(r.rows),
    columns: Number(r.columns),
    isAvailable: !!r.is_available,
    invigilatorsRequired: Number(r.invigilators_required),
    isDemo: !!r.is_demo,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export function listHalls(withSeats = false): Hall[] {
  const halls = all<HallRow>('SELECT * FROM halls ORDER BY code COLLATE NOCASE').map(mapHall);
  if (!withSeats) return halls;
  return halls.map((h) => ({ ...h, seats: listSeats(h.id) }));
}

export function getHall(id: string): Hall | undefined {
  const row = one<HallRow>('SELECT * FROM halls WHERE id = ?', id);
  return row ? mapHall(row) : undefined;
}

export function getHallWithSeats(id: string): Hall | undefined {
  const hall = getHall(id);
  if (!hall) return undefined;
  return { ...hall, seats: listSeats(id) };
}

export function findHallByCode(code: string): Hall | undefined {
  const row = one<HallRow>('SELECT * FROM halls WHERE code = ? COLLATE NOCASE', code.trim());
  return row ? mapHall(row) : undefined;
}

export function listSeats(hallId: string): Seat[] {
  return all<SeatRow>(
    'SELECT * FROM seats WHERE hall_id = ? ORDER BY row_index, col_index',
    hallId,
  ).map(mapSeat);
}

export function seatCount(hallId: string): { total: number; blocked: number } {
  const row = one<{ total: number; blocked: number }>(
    'SELECT COUNT(*) AS total, COALESCE(SUM(blocked), 0) AS blocked FROM seats WHERE hall_id = ?',
    hallId,
  );
  return { total: Number(row?.total ?? 0), blocked: Number(row?.blocked ?? 0) };
}

function syncSeats(hallId: string, rows: number, columns: number, blockedPositions: Set<string>) {
  run('DELETE FROM seats WHERE hall_id = ?', hallId);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < columns; c++) {
      const blocked = blockedPositions.has(`${r}:${c}`) ? 1 : 0;
      run(
        'INSERT INTO seats (id, hall_id, label, row_index, col_index, blocked) VALUES (?, ?, ?, ?, ?, ?)',
        newId(),
        hallId,
        seatLabel(r, c),
        r,
        c,
        blocked,
      );
    }
  }
}

export function createHall(input: {
  name: string;
  code: string;
  building?: string | null;
  rows: number;
  columns: number;
  isAvailable: boolean;
  invigilatorsRequired: number;
  blockedPositions?: Array<{ row: number; col: number }>;
  isDemo?: boolean;
}): Hall {
  return transaction(() => {
    const id = newId();
    const ts = nowIso();
    run(
      `INSERT INTO halls (id, name, code, building, rows, columns, is_available, invigilators_required, is_demo, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      input.name.trim(),
      input.code.trim().toUpperCase(),
      input.building ?? null,
      input.rows,
      input.columns,
      input.isAvailable ? 1 : 0,
      input.invigilatorsRequired,
      input.isDemo ? 1 : 0,
      ts,
      ts,
    );
    const blocked = new Set((input.blockedPositions ?? []).map((p) => `${p.row}:${p.col}`));
    syncSeats(id, input.rows, input.columns, blocked);
    return getHall(id)!;
  });
}

export function updateHall(
  id: string,
  input: {
    name: string;
    code: string;
    building?: string | null;
    rows: number;
    columns: number;
    isAvailable: boolean;
    invigilatorsRequired: number;
  },
) {
  return transaction(() => {
    run(
      `UPDATE halls SET name = ?, code = ?, building = ?, rows = ?, columns = ?, is_available = ?, invigilators_required = ?, updated_at = ?
       WHERE id = ?`,
      input.name.trim(),
      input.code.trim().toUpperCase(),
      input.building ?? null,
      input.rows,
      input.columns,
      input.isAvailable ? 1 : 0,
      input.invigilatorsRequired,
      nowIso(),
      id,
    );
    const existing = listSeats(id);
    const blocked = new Set(
      existing.filter((s) => s.blocked).map((s) => `${s.row}:${s.col}`),
    );
    syncSeats(id, input.rows, input.columns, blocked);
    return getHall(id);
  });
}

export function setBlockedSeats(hallId: string, positions: Array<{ row: number; col: number }>) {
  return transaction(() => {
    run('UPDATE seats SET blocked = 0 WHERE hall_id = ?', hallId);
    for (const p of positions) {
      run('UPDATE seats SET blocked = 1 WHERE hall_id = ? AND row_index = ? AND col_index = ?', hallId, p.row, p.col);
    }
    run('UPDATE halls SET updated_at = ? WHERE id = ?', nowIso(), hallId);
    return getHallWithSeats(hallId);
  });
}

export function deleteHall(id: string) {
  run('DELETE FROM halls WHERE id = ?', id);
}

export function hallCount(): number {
  return count('SELECT COUNT(*) AS c FROM halls');
}

export function availableSeatTotal(): { total: number; blocked: number; available: number } {
  const row = one<{ total: number; blocked: number }>(
    `SELECT COUNT(s.id) AS total, COALESCE(SUM(s.blocked), 0) AS blocked
     FROM seats s JOIN halls h ON h.id = s.hall_id WHERE h.is_available = 1`,
  );
  const total = Number(row?.total ?? 0);
  const blocked = Number(row?.blocked ?? 0);
  return { total, blocked, available: total - blocked };
}

/* -------------------------------------------------------------- examinations */

interface ExamRow {
  id: string;
  name: string;
  subject: string;
  department: string;
  semester: number;
  exam_date: string;
  start_time: string;
  end_time: string;
  hall_ids: string;
  separation_mode: string;
  seat_spacing: number;
  status: string;
  notes: string | null;
  is_demo: number;
  created_at: string;
  updated_at: string;
}

function parseIds(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function mapExam(r: ExamRow): Examination {
  return {
    id: r.id,
    name: r.name,
    subject: r.subject,
    department: r.department,
    semester: Number(r.semester),
    examDate: r.exam_date,
    startTime: r.start_time,
    endTime: r.end_time,
    hallIds: parseIds(r.hall_ids),
    separationMode: r.separation_mode as SeparationMode,
    seatSpacing: Number(r.seat_spacing),
    status: r.status as Examination['status'],
    notes: r.notes,
    isDemo: !!r.is_demo,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export function listExams(): Examination[] {
  return all<ExamRow>('SELECT * FROM examinations ORDER BY exam_date ASC, start_time ASC').map(mapExam);
}

export function getExam(id: string): Examination | undefined {
  const row = one<ExamRow>('SELECT * FROM examinations WHERE id = ?', id);
  return row ? mapExam(row) : undefined;
}

export function createExam(input: {
  name: string;
  subject: string;
  department: string;
  semester: number;
  examDate: string;
  startTime: string;
  endTime: string;
  hallIds: string[];
  separationMode: SeparationMode;
  seatSpacing: number;
  notes?: string | null;
  isDemo?: boolean;
}): Examination {
  const id = newId();
  const ts = nowIso();
  run(
    `INSERT INTO examinations
      (id, name, subject, department, semester, exam_date, start_time, end_time, hall_ids, separation_mode, seat_spacing, status, notes, is_demo, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'scheduled', ?, ?, ?, ?)`,
    id,
    input.name.trim(),
    input.subject.trim(),
    input.department,
    input.semester,
    input.examDate,
    input.startTime,
    input.endTime,
    JSON.stringify(input.hallIds),
    input.separationMode,
    input.seatSpacing,
    input.notes ?? null,
    input.isDemo ? 1 : 0,
    ts,
    ts,
  );
  return getExam(id)!;
}

export function updateExam(
  id: string,
  input: {
    name: string;
    subject: string;
    department: string;
    semester: number;
    examDate: string;
    startTime: string;
    endTime: string;
    hallIds: string[];
    separationMode: SeparationMode;
    seatSpacing: number;
    notes?: string | null;
    status?: Examination['status'];
  },
) {
  run(
    `UPDATE examinations SET name = ?, subject = ?, department = ?, semester = ?, exam_date = ?, start_time = ?, end_time = ?,
      hall_ids = ?, separation_mode = ?, seat_spacing = ?, notes = ?, status = ?, updated_at = ?
     WHERE id = ?`,
    input.name.trim(),
    input.subject.trim(),
    input.department,
    input.semester,
    input.examDate,
    input.startTime,
    input.endTime,
    JSON.stringify(input.hallIds),
    input.separationMode,
    input.seatSpacing,
    input.notes ?? null,
    input.status ?? 'scheduled',
    nowIso(),
    id,
  );
  return getExam(id);
}

export function setExamStatus(id: string, status: Examination['status']) {
  run('UPDATE examinations SET status = ?, updated_at = ? WHERE id = ?', status, nowIso(), id);
}

export function deleteExam(id: string) {
  run('DELETE FROM examinations WHERE id = ?', id);
}

export function examCount(): number {
  return count('SELECT COUNT(*) AS c FROM examinations');
}

export function upcomingExams(limit = 5): Examination[] {
  const today = new Date().toISOString().slice(0, 10);
  return all<ExamRow>(
    'SELECT * FROM examinations WHERE exam_date >= ? ORDER BY exam_date ASC, start_time ASC LIMIT ?',
    today,
    limit,
  ).map(mapExam);
}

/* --------------------------------------------------------- registrations */

export function registerStudent(examId: string, studentId: string) {
  run(
    `INSERT INTO exam_registrations (id, exam_id, student_id, created_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(exam_id, student_id) DO NOTHING`,
    newId(),
    examId,
    studentId,
    nowIso(),
  );
}

export function unregisterStudent(examId: string, studentId: string) {
  run('DELETE FROM exam_registrations WHERE exam_id = ? AND student_id = ?', examId, studentId);
}

export function clearRegistrations(examId: string) {
  run('DELETE FROM exam_registrations WHERE exam_id = ?', examId);
}

export function examRegistrations(examId: string): Student[] {
  return all<StudentRow>(
    `SELECT s.* FROM students s
     JOIN exam_registrations r ON r.student_id = s.id
     WHERE r.exam_id = ? ORDER BY s.student_id COLLATE NOCASE`,
    examId,
  ).map(mapStudent);
}

export function registeredStudentIds(examId: string): string[] {
  return all<{ student_id: string }>(
    'SELECT student_id FROM exam_registrations WHERE exam_id = ?',
    examId,
  ).map((r) => r.student_id);
}

export function registrationCount(examId: string): number {
  return count('SELECT COUNT(*) AS c FROM exam_registrations WHERE exam_id = ?', examId);
}

export function registrationsForStudent(studentId: string): Examination[] {
  return all<ExamRow>(
    `SELECT e.* FROM examinations e
     JOIN exam_registrations r ON r.exam_id = e.id
     WHERE r.student_id = ? ORDER BY e.exam_date, e.start_time`,
    studentId,
  ).map(mapExam);
}

/* ------------------------------------------------------------- invigilators */

interface InvigRow {
  id: string;
  employee_id: string;
  full_name: string;
  department: string;
  available: number;
  max_duties: number;
  email: string | null;
  phone: string | null;
  is_demo: number;
  created_at: string;
  updated_at: string;
}

function mapInvigilator(r: InvigRow): Invigilator {
  return {
    id: r.id,
    employeeId: r.employee_id,
    fullName: r.full_name,
    department: r.department,
    available: !!r.available,
    maxDuties: Number(r.max_duties),
    email: r.email,
    phone: r.phone,
    isDemo: !!r.is_demo,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export function listInvigilators(): Invigilator[] {
  return all<InvigRow>('SELECT * FROM invigilators ORDER BY employee_id COLLATE NOCASE').map(mapInvigilator);
}

export function getInvigilator(id: string): Invigilator | undefined {
  const row = one<InvigRow>('SELECT * FROM invigilators WHERE id = ?', id);
  return row ? mapInvigilator(row) : undefined;
}

export function findInvigilatorByEmployeeId(employeeId: string): Invigilator | undefined {
  const row = one<InvigRow>('SELECT * FROM invigilators WHERE employee_id = ? COLLATE NOCASE', employeeId.trim());
  return row ? mapInvigilator(row) : undefined;
}

export function createInvigilator(input: {
  employeeId: string;
  fullName: string;
  department: string;
  available: boolean;
  maxDuties: number;
  email?: string | null;
  phone?: string | null;
  isDemo?: boolean;
}): Invigilator {
  const id = newId();
  const ts = nowIso();
  run(
    `INSERT INTO invigilators (id, employee_id, full_name, department, available, max_duties, email, phone, is_demo, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    input.employeeId.trim(),
    input.fullName.trim(),
    input.department.trim(),
    input.available ? 1 : 0,
    input.maxDuties,
    input.email ?? null,
    input.phone ?? null,
    input.isDemo ? 1 : 0,
    ts,
    ts,
  );
  return getInvigilator(id)!;
}

export function updateInvigilator(
  id: string,
  input: {
    employeeId: string;
    fullName: string;
    department: string;
    available: boolean;
    maxDuties: number;
    email?: string | null;
    phone?: string | null;
  },
) {
  run(
    `UPDATE invigilators SET employee_id = ?, full_name = ?, department = ?, available = ?, max_duties = ?, email = ?, phone = ?, updated_at = ?
     WHERE id = ?`,
    input.employeeId.trim(),
    input.fullName.trim(),
    input.department.trim(),
    input.available ? 1 : 0,
    input.maxDuties,
    input.email ?? null,
    input.phone ?? null,
    nowIso(),
    id,
  );
  return getInvigilator(id);
}

export function deleteInvigilator(id: string) {
  run('DELETE FROM invigilators WHERE id = ?', id);
}

export function invigilatorCount(): number {
  return count('SELECT COUNT(*) AS c FROM invigilators');
}

interface UnavailRow {
  id: string;
  invigilator_id: string;
  exam_date: string;
  start_time: string;
  end_time: string;
  reason: string | null;
}

export function listUnavailability(invigilatorId?: string): InvigilatorUnavailability[] {
  const rows = invigilatorId
    ? all<UnavailRow>('SELECT * FROM invigilator_unavailability WHERE invigilator_id = ? ORDER BY exam_date', invigilatorId)
    : all<UnavailRow>('SELECT * FROM invigilator_unavailability ORDER BY exam_date');
  return rows.map((r) => ({
    id: r.id,
    invigilatorId: r.invigilator_id,
    examDate: r.exam_date,
    startTime: r.start_time,
    endTime: r.end_time,
    reason: r.reason,
  }));
}

export function addUnavailability(input: {
  invigilatorId: string;
  examDate: string;
  startTime: string;
  endTime: string;
  reason?: string | null;
}) {
  run(
    `INSERT INTO invigilator_unavailability (id, invigilator_id, exam_date, start_time, end_time, reason)
     VALUES (?, ?, ?, ?, ?, ?)`,
    newId(),
    input.invigilatorId,
    input.examDate,
    input.startTime,
    input.endTime,
    input.reason ?? null,
  );
}

export function removeUnavailability(id: string) {
  run('DELETE FROM invigilator_unavailability WHERE id = ?', id);
}

/* ------------------------------------------------------------------- duties */

export function dutyAssignments(examId?: string): DutyAssignment[] {
  const rows = examId
    ? all<{ id: string; exam_id: string; hall_id: string; invigilator_id: string; created_at: string }>(
        'SELECT * FROM duty_assignments WHERE exam_id = ?',
        examId,
      )
    : all<{ id: string; exam_id: string; hall_id: string; invigilator_id: string; created_at: string }>(
        'SELECT * FROM duty_assignments',
      );
  return rows.map((r) => ({
    id: r.id,
    examId: r.exam_id,
    hallId: r.hall_id,
    invigilatorId: r.invigilator_id,
    createdAt: r.created_at,
  }));
}

export function clearDutiesForExam(examId: string) {
  run('DELETE FROM duty_assignments WHERE exam_id = ?', examId);
}

export function insertDuty(examId: string, hallId: string, invigilatorId: string) {
  run(
    `INSERT INTO duty_assignments (id, exam_id, hall_id, invigilator_id, created_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(exam_id, hall_id, invigilator_id) DO NOTHING`,
    newId(),
    examId,
    hallId,
    invigilatorId,
    nowIso(),
  );
}

export function dutyCountForInvigilator(invigilatorId: string): number {
  return count('SELECT COUNT(*) AS c FROM duty_assignments WHERE invigilator_id = ?', invigilatorId);
}

/* -------------------------------------------------------------- allocations */

export function latestRun(examId: string):
  | { id: string; examId: string; engine: string; createdAt: string; summary: unknown }
  | undefined {
  const row = one<{ id: string; exam_id: string; engine: string; created_at: string; summary: string }>(
    'SELECT * FROM allocation_runs WHERE exam_id = ? ORDER BY created_at DESC LIMIT 1',
    examId,
  );
  if (!row) return undefined;
  let summary: unknown = null;
  try {
    summary = JSON.parse(row.summary);
  } catch {
    summary = null;
  }
  return { id: row.id, examId: row.exam_id, engine: row.engine, createdAt: row.created_at, summary };
}

export function saveAllocationRun(
  examId: string,
  engine: string,
  summary: unknown,
  assignments: Array<{
    hallId: string;
    seatId: string;
    seatLabel: string;
    row: number;
    col: number;
    studentId: string;
    groupKey: string;
  }>,
): string {
  return transaction(() => {
    run('DELETE FROM allocation_runs WHERE exam_id = ?', examId);
    const runId = newId();
    run(
      'INSERT INTO allocation_runs (id, exam_id, engine, created_at, summary) VALUES (?, ?, ?, ?, ?)',
      runId,
      examId,
      engine,
      nowIso(),
      JSON.stringify(summary),
    );
    for (const a of assignments) {
      run(
        `INSERT INTO seating_allocations
          (id, run_id, exam_id, hall_id, seat_id, seat_label, row_index, col_index, student_id, group_key, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        newId(),
        runId,
        examId,
        a.hallId,
        a.seatId,
        a.seatLabel,
        a.row,
        a.col,
        a.studentId,
        a.groupKey,
        nowIso(),
      );
    }
    return runId;
  });
}

export function allocationsForExam(examId: string): SeatingAllocation[] {
  return all<{
    id: string;
    run_id: string;
    exam_id: string;
    hall_id: string;
    seat_id: string;
    seat_label: string;
    row_index: number;
    col_index: number;
    student_id: string;
    group_key: string;
    created_at: string;
  }>('SELECT * FROM seating_allocations WHERE exam_id = ? ORDER BY hall_id, row_index, col_index', examId).map(
    (r) => ({
      id: r.id,
      runId: r.run_id,
      examId: r.exam_id,
      hallId: r.hall_id,
      seatId: r.seat_id,
      seatLabel: r.seat_label,
      row: Number(r.row_index),
      col: Number(r.col_index),
      studentId: r.student_id,
      groupKey: r.group_key,
      createdAt: r.created_at,
    }),
  );
}

export function clearAllocations(examId: string) {
  transaction(() => {
    run('DELETE FROM allocation_runs WHERE exam_id = ?', examId);
    run('DELETE FROM seating_allocations WHERE exam_id = ?', examId);
  });
}

export function allocatedSeatCount(): number {
  return count('SELECT COUNT(*) AS c FROM seating_allocations');
}

/* ------------------------------------------------------------------ reports */

export function recordReport(input: {
  reportType: string;
  examId?: string | null;
  hallId?: string | null;
  title: string;
  fileName: string;
  sizeBytes: number;
}) {
  const id = newId();
  run(
    `INSERT INTO reports (id, report_type, exam_id, hall_id, title, file_name, size_bytes, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    input.reportType,
    input.examId ?? null,
    input.hallId ?? null,
    input.title,
    input.fileName,
    input.sizeBytes,
    nowIso(),
  );
  return id;
}

export function listReports(limit = 25): ReportRecord[] {
  return all<{
    id: string;
    report_type: string;
    exam_id: string | null;
    hall_id: string | null;
    title: string;
    file_name: string;
    size_bytes: number;
    created_at: string;
  }>('SELECT * FROM reports ORDER BY created_at DESC LIMIT ?', limit).map((r) => ({
    id: r.id,
    reportType: r.report_type,
    examId: r.exam_id,
    hallId: r.hall_id,
    title: r.title,
    fileName: r.file_name,
    sizeBytes: Number(r.size_bytes),
    createdAt: r.created_at,
  }));
}

/* --------------------------------------------------------------- activities */

export function logActivity(kind: string, message: string, meta?: unknown) {
  run(
    'INSERT INTO activities (id, kind, message, meta, created_at) VALUES (?, ?, ?, ?, ?)',
    newId(),
    kind,
    message,
    meta === undefined ? null : JSON.stringify(meta),
    nowIso(),
  );
}

export function listActivities(limit = 12): Activity[] {
  return all<{ id: string; kind: string; message: string; meta: string | null; created_at: string }>(
    'SELECT * FROM activities ORDER BY created_at DESC LIMIT ?',
    limit,
  ).map((r) => ({ id: r.id, kind: r.kind, message: r.message, meta: r.meta, createdAt: r.created_at }));
}

/* ------------------------------------------------------------- demo helpers */

export function clearDemoData() {
  transaction(() => {
    // Demo records are removed in dependency order so foreign keys stay valid.
    run('DELETE FROM seating_allocations WHERE exam_id IN (SELECT id FROM examinations WHERE is_demo = 1)');
    run('DELETE FROM allocation_runs WHERE exam_id IN (SELECT id FROM examinations WHERE is_demo = 1)');
    run('DELETE FROM duty_assignments WHERE exam_id IN (SELECT id FROM examinations WHERE is_demo = 1)');
    run('DELETE FROM exam_registrations WHERE exam_id IN (SELECT id FROM examinations WHERE is_demo = 1)');
    run('DELETE FROM examinations WHERE is_demo = 1');
    run('DELETE FROM seats WHERE hall_id IN (SELECT id FROM halls WHERE is_demo = 1)');
    run('DELETE FROM halls WHERE is_demo = 1');
    run('DELETE FROM invigilator_unavailability WHERE invigilator_id IN (SELECT id FROM invigilators WHERE is_demo = 1)');
    run('DELETE FROM duty_assignments WHERE invigilator_id IN (SELECT id FROM invigilators WHERE is_demo = 1)');
    run('DELETE FROM invigilators WHERE is_demo = 1');
    run('DELETE FROM exam_registrations WHERE student_id IN (SELECT id FROM students WHERE is_demo = 1)');
    run('DELETE FROM seating_allocations WHERE student_id IN (SELECT id FROM students WHERE is_demo = 1)');
    run('DELETE FROM students WHERE is_demo = 1');
  });
}

export function demoCounts() {
  return {
    students: count('SELECT COUNT(*) AS c FROM students WHERE is_demo = 1'),
    halls: count('SELECT COUNT(*) AS c FROM halls WHERE is_demo = 1'),
    invigilators: count('SELECT COUNT(*) AS c FROM invigilators WHERE is_demo = 1'),
    examinations: count('SELECT COUNT(*) AS c FROM examinations WHERE is_demo = 1'),
  };
}

export function wipeAllData() {
  resetDatabase();
}
