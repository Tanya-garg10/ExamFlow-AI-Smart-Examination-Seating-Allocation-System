import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Persistent storage layer.
 *
 * Uses Node's built-in SQLite driver (`node:sqlite`, available from Node 22.5) so the
 * project has zero native build steps. The database file lives in ./data/examflow.db
 * (override with the DB_FILE env var) and survives restarts.
 */

export const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.resolve(process.cwd(), 'data');

const DB_FILE = process.env.DB_FILE ? path.resolve(process.env.DB_FILE) : path.join(DATA_DIR, 'examflow.db');

let database: DatabaseSync | null = null;

const SCHEMA = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS students (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  department TEXT NOT NULL,
  semester INTEGER NOT NULL,
  email TEXT,
  phone TEXT,
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_students_dept ON students(department, semester);

CREATE TABLE IF NOT EXISTS halls (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  code TEXT NOT NULL UNIQUE,
  building TEXT,
  rows INTEGER NOT NULL,
  columns INTEGER NOT NULL,
  is_available INTEGER NOT NULL DEFAULT 1,
  invigilators_required INTEGER NOT NULL DEFAULT 1,
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS seats (
  id TEXT PRIMARY KEY,
  hall_id TEXT NOT NULL REFERENCES halls(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  row_index INTEGER NOT NULL,
  col_index INTEGER NOT NULL,
  blocked INTEGER NOT NULL DEFAULT 0,
  UNIQUE (hall_id, label),
  UNIQUE (hall_id, row_index, col_index)
);

CREATE TABLE IF NOT EXISTS examinations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  subject TEXT NOT NULL,
  department TEXT NOT NULL DEFAULT 'ALL',
  semester INTEGER NOT NULL DEFAULT 0,
  exam_date TEXT NOT NULL,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  hall_ids TEXT NOT NULL DEFAULT '[]',
  separation_mode TEXT NOT NULL DEFAULT 'department_semester',
  seat_spacing INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'scheduled',
  notes TEXT,
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS exam_registrations (
  id TEXT PRIMARY KEY,
  exam_id TEXT NOT NULL REFERENCES examinations(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  UNIQUE (exam_id, student_id)
);
CREATE INDEX IF NOT EXISTS idx_reg_exam ON exam_registrations(exam_id);

CREATE TABLE IF NOT EXISTS invigilators (
  id TEXT PRIMARY KEY,
  employee_id TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  department TEXT NOT NULL,
  available INTEGER NOT NULL DEFAULT 1,
  max_duties INTEGER NOT NULL DEFAULT 2,
  email TEXT,
  phone TEXT,
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS invigilator_unavailability (
  id TEXT PRIMARY KEY,
  invigilator_id TEXT NOT NULL REFERENCES invigilators(id) ON DELETE CASCADE,
  exam_date TEXT NOT NULL,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  reason TEXT
);

CREATE TABLE IF NOT EXISTS duty_assignments (
  id TEXT PRIMARY KEY,
  exam_id TEXT NOT NULL REFERENCES examinations(id) ON DELETE CASCADE,
  hall_id TEXT NOT NULL REFERENCES halls(id) ON DELETE CASCADE,
  invigilator_id TEXT NOT NULL REFERENCES invigilators(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  UNIQUE (exam_id, hall_id, invigilator_id)
);
CREATE INDEX IF NOT EXISTS idx_duty_invig ON duty_assignments(invigilator_id);

CREATE TABLE IF NOT EXISTS allocation_runs (
  id TEXT PRIMARY KEY,
  exam_id TEXT NOT NULL REFERENCES examinations(id) ON DELETE CASCADE,
  engine TEXT NOT NULL,
  created_at TEXT NOT NULL,
  summary TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS seating_allocations (
  id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL REFERENCES allocation_runs(id) ON DELETE CASCADE,
  exam_id TEXT NOT NULL,
  hall_id TEXT NOT NULL,
  seat_id TEXT NOT NULL,
  seat_label TEXT NOT NULL,
  row_index INTEGER NOT NULL,
  col_index INTEGER NOT NULL,
  student_id TEXT NOT NULL,
  group_key TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (run_id, hall_id, seat_id),
  UNIQUE (run_id, student_id)
);
CREATE INDEX IF NOT EXISTS idx_alloc_exam ON seating_allocations(exam_id);

CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY,
  report_type TEXT NOT NULL,
  exam_id TEXT,
  hall_id TEXT,
  title TEXT NOT NULL,
  file_name TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS activities (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  message TEXT NOT NULL,
  meta TEXT,
  created_at TEXT NOT NULL
);
`;

export function getDb(): DatabaseSync {
  if (database) return database;
  fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
  database = new DatabaseSync(DB_FILE);
  database.exec(SCHEMA);
  return database;
}

export function dbFilePath(): string {
  return DB_FILE;
}

type Param = string | number | null | bigint | Uint8Array;

function normalise(params: unknown[]): Param[] {
  return params.map((p) => {
    if (p === undefined) return null;
    if (typeof p === 'boolean') return p ? 1 : 0;
    return p as Param;
  });
}

export function all<T = Record<string, unknown>>(sql: string, ...params: unknown[]): T[] {
  return getDb().prepare(sql).all(...normalise(params)) as T[];
}

export function one<T = Record<string, unknown>>(sql: string, ...params: unknown[]): T | undefined {
  return getDb().prepare(sql).get(...normalise(params)) as T | undefined;
}

export function run(sql: string, ...params: unknown[]) {
  return getDb().prepare(sql).run(...normalise(params));
}

export function exec(sql: string) {
  getDb().exec(sql);
}

export function transaction<T>(fn: () => T): T {
  const db = getDb();
  db.exec('BEGIN');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    try {
      db.exec('ROLLBACK');
    } catch {
      /* ignore rollback failure */
    }
    throw error;
  }
}

export function count(sql: string, ...params: unknown[]): number {
  const row = one<{ c: number }>(sql, ...params);
  return row ? Number(row.c) : 0;
}

export function resetDatabase() {
  const db = getDb();
  db.exec('PRAGMA foreign_keys = OFF');
  for (const table of [
    'seating_allocations',
    'allocation_runs',
    'duty_assignments',
    'invigilator_unavailability',
    'exam_registrations',
    'examinations',
    'seats',
    'halls',
    'invigilators',
    'students',
    'reports',
    'activities',
  ]) {
    db.exec(`DELETE FROM ${table}`);
  }
  db.exec('PRAGMA foreign_keys = ON');
}

export function closeDb() {
  if (database) {
    database.close();
    database = null;
  }
}
