/**
 * Domain types shared by the API layer, the allocation engine and the PDF service.
 * These mirror the SQLite schema in `db.ts`.
 */

export type SeparationMode = 'none' | 'department' | 'department_semester';
export type ExamStatus = 'scheduled' | 'allocated' | 'completed';

export interface Student {
  id: string;
  studentId: string;
  fullName: string;
  department: string;
  semester: number;
  email: string | null;
  phone: string | null;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Seat {
  id: string;
  hallId: string;
  label: string;
  row: number;
  col: number;
  blocked: boolean;
}

export interface Hall {
  id: string;
  name: string;
  code: string;
  building: string | null;
  rows: number;
  columns: number;
  isAvailable: boolean;
  invigilatorsRequired: number;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
  seats?: Seat[];
}

export interface Examination {
  id: string;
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
  status: ExamStatus;
  notes: string | null;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Invigilator {
  id: string;
  employeeId: string;
  fullName: string;
  department: string;
  available: boolean;
  maxDuties: number;
  email: string | null;
  phone: string | null;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface InvigilatorUnavailability {
  id: string;
  invigilatorId: string;
  examDate: string;
  startTime: string;
  endTime: string;
  reason: string | null;
}

export interface DutyAssignment {
  id: string;
  examId: string;
  hallId: string;
  invigilatorId: string;
  createdAt: string;
}

export interface SeatingAllocation {
  id: string;
  runId: string;
  examId: string;
  hallId: string;
  seatId: string;
  seatLabel: string;
  row: number;
  col: number;
  studentId: string;
  groupKey: string;
  createdAt: string;
}

export interface ReportRecord {
  id: string;
  reportType: string;
  examId: string | null;
  hallId: string | null;
  title: string;
  fileName: string;
  sizeBytes: number;
  createdAt: string;
}

export interface Activity {
  id: string;
  kind: string;
  message: string;
  meta: string | null;
  createdAt: string;
}

/** ---------- Allocation engine contracts ---------- */

export interface EngineStudent {
  id: string;
  studentId: string;
  fullName: string;
  department: string;
  semester: number;
}

export interface EngineHall {
  id: string;
  name: string;
  code: string;
  isAvailable: boolean;
  rows: number;
  columns: number;
  seats: Array<{ id: string; label: string; row: number; col: number; blocked: boolean }>;
}

export interface AllocationInput {
  exam: {
    id: string;
    name: string;
    separationMode: SeparationMode;
    seatSpacing: number;
  };
  halls: EngineHall[];
  students: EngineStudent[];
}

export interface SeatAssignment {
  hallId: string;
  seatId: string;
  seatLabel: string;
  row: number;
  col: number;
  studentId: string;
  groupKey: string;
}

export interface UnallocatedStudent {
  studentId: string;
  rollNumber: string;
  fullName: string;
  department: string;
  semester: number;
  reason: string;
}

export interface HallUtilization {
  hallId: string;
  hallName: string;
  hallCode: string;
  totalSeats: number;
  blockedSeats: number;
  availableSeats: number;
  occupiedSeats: number;
  freeSeats: number;
  utilizationPercent: number;
  skipped: boolean;
  skipReason?: string;
}

export interface ValidationReport {
  engine: string;
  deterministic: boolean;
  generatedAt: string;
  totalEligibleStudents: number;
  allocatedStudents: number;
  unallocatedStudents: number;
  occupiedSeats: number;
  availableSeats: number;
  blockedSeats: number;
  totalCapacity: number;
  utilizationPercent: number;
  duplicateSeatAssignments: number;
  duplicateStudentAssignments: number;
  blockedSeatAssignments: number;
  capacityViolations: number;
  adjacentSameGroupPairs: number;
  adjacentSameDepartmentPairs: number;
  spacingViolations: number;
  hardViolations: number;
  softViolations: number;
  conflictFree: boolean;
  separationMode: SeparationMode;
  seatSpacing: number;
  halls: HallUtilization[];
  notes: string[];
}

export interface AllocationResult {
  assignments: SeatAssignment[];
  unallocated: UnallocatedStudent[];
  report: ValidationReport;
}

export interface DutyPlanHall {
  hallId: string;
  hallName: string;
  required: number;
  assigned: Array<{ invigilatorId: string; employeeId: string; fullName: string }>;
}

export interface DutyPlan {
  examId: string;
  examName: string;
  requiredTotal: number;
  assignedTotal: number;
  unassignedHalls: Array<{ hallId: string; hallName: string; missing: number; reason: string }>;
  halls: DutyPlanHall[];
  poolSize: number;
  notes: string[];
}
