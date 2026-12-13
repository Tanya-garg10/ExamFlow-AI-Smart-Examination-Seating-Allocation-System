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
  seats?: Seat[];
}

export type SeparationMode = 'none' | 'department' | 'department_semester';

export interface ExamHallRef {
  id: string;
  name: string;
  code: string;
  rows: number;
  columns: number;
  isAvailable: boolean;
  invigilatorsRequired: number;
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
  status: 'scheduled' | 'allocated' | 'completed';
  notes: string | null;
  isDemo: boolean;
  registered: number;
  allocated: number;
  unallocated: number;
  hasAllocation: boolean;
  dutiesAssigned: number;
  halls: ExamHallRef[];
  utilization: number | null;
  conflicts: number | null;
}

export interface InvigilatorUnavailability {
  id: string;
  invigilatorId: string;
  examDate: string;
  startTime: string;
  endTime: string;
  reason: string | null;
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
  duties?: number;
  unavailability?: InvigilatorUnavailability[];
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

export interface AllocationRow {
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

export interface UnallocatedRow {
  studentId: string;
  rollNumber: string;
  fullName: string;
  department: string;
  semester: number;
  reason: string;
}

export interface AllocationResponse {
  run: { id: string; engine: string; createdAt: string } | null;
  report: ValidationReport | null;
  allocations: AllocationRow[];
  unallocated: UnallocatedRow[];
  registered: number;
  hallUtilisation: HallUtilization[];
  engine: string;
}

export interface DutyHallPlan {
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
  halls: DutyHallPlan[];
  poolSize: number;
  notes: string[];
}

export interface SeatingSeat {
  id: string;
  label: string;
  row: number;
  col: number;
  blocked: boolean;
  occupied: boolean;
  student: {
    id: string;
    rollNumber: string;
    fullName: string;
    department: string;
    semester: number;
  } | null;
}

export interface SeatingChartResponse {
  examination: {
    id: string;
    name: string;
    subject: string;
    examDate: string;
    startTime: string;
    endTime: string;
  };
  hall: {
    id: string;
    name: string;
    code: string;
    building: string | null;
    rows: number;
    columns: number;
    isAvailable: boolean;
    invigilatorsRequired: number;
  };
  seats: SeatingSeat[];
  stats: {
    total: number;
    blocked: number;
    usable: number;
    occupied: number;
    free: number;
    utilizationPercent: number;
  };
}

export interface Insight {
  id: string;
  severity: 'critical' | 'warning' | 'info' | 'ok';
  title: string;
  detail: string;
  action: string;
}

export interface DashboardData {
  stats: {
    students: number;
    examinations: number;
    halls: number;
    hallsAvailable: number;
    invigilators: number;
    invigilatorsAvailable: number;
    allocatedStudents: number;
    allocationRecords: number;
    availableSeats: number;
    blockedSeats: number;
    utilizationPercent: number;
    conflicts: number;
    dutiesAssigned: number;
    totalSeats: number;
  };
  upcoming: Array<{
    id: string;
    name: string;
    subject: string;
    examDate: string;
    startTime: string;
    endTime: string;
    halls: Array<{ id: string; name: string; code: string }>;
    registered: number;
    allocated: number;
    status: string;
  }>;
  examStats: Array<{
    id: string;
    name: string;
    subject: string;
    examDate: string;
    startTime: string;
    endTime: string;
    department: string;
    semester: number;
    status: string;
    halls: Array<{ id: string; name: string; code: string }>;
    registered: number;
    allocated: number;
    unallocated: number;
    usableSeats: number;
    utilization: number | null;
    hardViolations: number | null;
    adjacentSameGroupPairs: number | null;
    requiredDuties: number;
    assignedDuties: number;
    hasAllocation: boolean;
  }>;
  hallUtilisation: Array<{
    id: string;
    name: string;
    code: string;
    capacity: number;
    blocked: number;
    usable: number;
    occupied: number;
    isAvailable: boolean;
    utilizationPercent: number;
  }>;
  departments: Array<{ department: string; total: number }>;
  semesters: Array<{ semester: number; total: number }>;
  activities: Array<{ id: string; kind: string; message: string; createdAt: string }>;
  insights: Insight[];
  demo: { students: number; halls: number; invigilators: number; examinations: number };
  totals: {
    registeredAcrossExams: number;
    studentRecords: number;
    examsAwaitingAllocation: number;
    examsWithUnallocated: number;
    examsUnderstaffed: number;
  };
}

export interface SettingsData {
  settings: {
    institutionName: string;
    institutionShort: string;
    academicYear: string;
    defaultSeparationMode: SeparationMode;
    defaultSeatSpacing: number;
    examOfficerName: string;
  };
  ai: {
    configured: boolean;
    provider: string;
    model: string;
    mode: 'gemini' | 'local';
    note: string;
  };
  storage: { engine: string; file: string; persistent: boolean };
  counts: { students: number; examinations: number; halls: number; invigilators: number };
  demo: { students: number; halls: number; invigilators: number; examinations: number };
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

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}
