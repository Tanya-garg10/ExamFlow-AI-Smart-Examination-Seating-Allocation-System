import {
  clearDemoData,
  createExam,
  createHall,
  createInvigilator,
  createStudent,
  demoCounts,
  getExam,
  getHallWithSeats,
  insertDuty,
  listExams,
  listHalls,
  listInvigilators,
  listUnavailability,
  logActivity,
  registerStudent,
  saveAllocationRun,
  setExamStatus,
  addUnavailability,
  dutyAssignments,
  examRegistrations,
  findInvigilatorByEmployeeId,
  findStudentByRoll,
} from './repo';
import { allocateSeats, toEngineHall } from './services/allocation';
import { planDuties } from './services/invigilators';
import type { Examination } from './types';

/**
 * Demo dataset: 120 students across 3 departments and 4 semesters, 3 halls with
 * different capacities, 6 invigilators and 4 examinations. Every record is flagged
 * `is_demo` so Settings can clear exactly this data without touching real records.
 */

const DEPARTMENTS = [
  { name: 'Computer Science', code: 'CS' },
  { name: 'Information Technology', code: 'IT' },
  { name: 'Electronics', code: 'EC' },
];

const FIRST_NAMES = [
  'Aarav', 'Meera', 'Rohan', 'Ananya', 'Kabir', 'Ishita', 'Vivaan', 'Saanvi',
  'Arjun', 'Diya', 'Aditya', 'Nisha', 'Rahul', 'Tara', 'Karan', 'Priya',
  'Devansh', 'Riya', 'Siddharth', 'Aisha', 'Nikhil', 'Neha', 'Manav', 'Kavya',
  'Yash', 'Sneha', 'Harsh', 'Pooja', 'Aryan', 'Trisha', 'Varun', 'Simran',
  'Rudra', 'Aditi', 'Om', 'Bhavya', 'Krish', 'Lakshmi', 'Naveen', 'Swara',
];

const LAST_NAMES = [
  'Sharma', 'Nair', 'Verma', 'Iyer', 'Patel', 'Reddy', 'Kulkarni', 'Menon',
  'Chopra', 'Bansal', 'Rao', 'Gupta', 'Joshi', 'Pillai', 'Malhotra', 'Sinha',
  'Desai', 'Kaur', 'Mehta', 'Sethi', 'Bhat', 'Chandra', 'Kapoor', 'Mishra',
];

function dayOffset(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Demo identifiers must never collide with records the administrator already owns. */
function uniqueStudentRoll(base: string): string {
  if (!findStudentByRoll(base)) return base;
  let suffix = 2;
  while (findStudentByRoll(`${base}-D${suffix}`)) suffix++;
  return `${base}-D${suffix}`;
}

function uniqueEmployeeId(base: string): string {
  if (!findInvigilatorByEmployeeId(base)) return base;
  let suffix = 2;
  while (findInvigilatorByEmployeeId(`${base}-D${suffix}`)) suffix++;
  return `${base}-D${suffix}`;
}

export interface DemoResult {
  students: number;
  halls: number;
  invigilators: number;
  examinations: number;
  allocations: number;
  duties: number;
}

export function loadDemoData(): DemoResult {
  clearDemoData();

  // ---------------------------------------------------------------- halls
  const hallSpecs = [
    {
      name: 'Aryabhata Hall',
      code: 'DEMO-A',
      building: 'Main Academic Block',
      rows: 6,
      columns: 8,
      invigilatorsRequired: 1,
      blocked: [
        { row: 2, col: 3 },
        { row: 2, col: 4 },
        { row: 5, col: 0 },
      ],
    },
    {
      name: 'Bhabha Hall',
      code: 'DEMO-B',
      building: 'Science Wing',
      rows: 5,
      columns: 6,
      invigilatorsRequired: 1,
      blocked: [{ row: 4, col: 5 }],
    },
    {
      name: 'Curie Hall',
      code: 'DEMO-C',
      building: 'Examination Complex',
      rows: 8,
      columns: 10,
      invigilatorsRequired: 2,
      blocked: [
        { row: 0, col: 0 },
        { row: 7, col: 9 },
        { row: 3, col: 5 },
        { row: 3, col: 6 },
      ],
    },
  ];

  const halls = hallSpecs.map((spec) =>
    createHall({
      name: spec.name,
      code: spec.code,
      building: spec.building,
      rows: spec.rows,
      columns: spec.columns,
      isAvailable: true,
      invigilatorsRequired: spec.invigilatorsRequired,
      blockedPositions: spec.blocked,
      isDemo: true,
    }),
  );

  // ------------------------------------------------------------- students
  const students = [];
  let nameCursor = 0;
  for (const department of DEPARTMENTS) {
    for (let semester = 1; semester <= 4; semester++) {
      for (let index = 0; index < 10; index++) {
        const first = FIRST_NAMES[nameCursor % FIRST_NAMES.length];
        const last = LAST_NAMES[(nameCursor * 7 + semester) % LAST_NAMES.length];
        nameCursor++;
        students.push(
          createStudent({
            studentId: uniqueStudentRoll(
              `${department.code}${String(semester).padStart(2, '0')}-${String(index + 1).padStart(3, '0')}`,
            ),
            fullName: `${first} ${last}`,
            department: department.name,
            semester,
            email: `${first.toLowerCase()}.${last.toLowerCase()}${nameCursor}@campus.edu`,
            phone: `98765${String(10000 + nameCursor).slice(-5)}`,
            isDemo: true,
          }),
        );
      }
    }
  }

  // --------------------------------------------------------- invigilators
  const invigilatorSpecs = [
    { employeeId: 'FAC-101', fullName: 'Dr. Vandana Rao', department: 'Computer Science', maxDuties: 3 },
    { employeeId: 'FAC-102', fullName: 'Prof. Anil Deshmukh', department: 'Information Technology', maxDuties: 2 },
    { employeeId: 'FAC-103', fullName: 'Dr. Shalini Bose', department: 'Electronics', maxDuties: 2 },
    { employeeId: 'FAC-104', fullName: 'Prof. Imran Sheikh', department: 'Computer Science', maxDuties: 2 },
    { employeeId: 'FAC-105', fullName: 'Dr. Kavita Menon', department: 'Information Technology', maxDuties: 3 },
    { employeeId: 'FAC-106', fullName: 'Prof. Suresh Iyer', department: 'Electronics', maxDuties: 1 },
  ];

  const invigilators = invigilatorSpecs.map((spec) =>
    createInvigilator({
      ...spec,
      employeeId: uniqueEmployeeId(spec.employeeId),
      available: spec.employeeId !== 'FAC-106',
      email: `${spec.employeeId.toLowerCase()}@campus.edu`,
      phone: `91234${spec.employeeId.slice(-3)}00`,
      isDemo: true,
    }),
  );

  addUnavailability({
    invigilatorId: invigilators[2].id,
    examDate: dayOffset(4),
    startTime: '09:00',
    endTime: '12:00',
    reason: 'Approved conference leave',
  });

  // -------------------------------------------------------- examinations
  const examSpecs: Array<{
    name: string;
    subject: string;
    department: string;
    semester: number;
    examDate: string;
    startTime: string;
    endTime: string;
    hallCodes: string[];
    separationMode: 'none' | 'department' | 'department_semester';
    seatSpacing: number;
    notes: string;
  }> = [
    {
      name: 'Mid-Semester Examination — Semester 3',
      subject: 'Discrete Mathematics',
      department: 'ALL',
      semester: 3,
      examDate: dayOffset(2),
      startTime: '09:00',
      endTime: '12:00',
      hallCodes: ['DEMO-A', 'DEMO-B'],
      separationMode: 'department_semester',
      seatSpacing: 0,
      notes: 'Cross-department cohort — full separation rules applied.',
    },
    {
      name: 'Semester 1 Internal Assessment',
      subject: 'Engineering Mathematics I',
      department: 'ALL',
      semester: 1,
      examDate: dayOffset(2),
      startTime: '14:00',
      endTime: '17:00',
      hallCodes: ['DEMO-A', 'DEMO-B'],
      separationMode: 'department',
      seatSpacing: 1,
      notes: 'One empty seat between candidates for this assessment.',
    },
    {
      name: 'Semester 4 Practical Examination',
      subject: 'Operating Systems Laboratory',
      department: 'ALL',
      semester: 4,
      examDate: dayOffset(4),
      startTime: '09:00',
      endTime: '12:00',
      hallCodes: ['DEMO-A', 'DEMO-B', 'DEMO-C'],
      separationMode: 'department_semester',
      seatSpacing: 0,
      notes: 'Largest session of the cycle — all three halls in use.',
    },
    {
      name: 'Departmental Final — Computer Science',
      subject: 'Machine Learning',
      department: 'Computer Science',
      semester: 0,
      examDate: dayOffset(6),
      startTime: '09:30',
      endTime: '12:30',
      hallCodes: ['DEMO-C'],
      separationMode: 'none',
      seatSpacing: 0,
      notes: 'Single-department examination, no separation required.',
    },
  ];

  const exams: Examination[] = [];
  for (const spec of examSpecs) {
    const hallIds = spec.hallCodes
      .map((code) => halls.find((hall) => hall.code === code)?.id)
      .filter((id): id is string => Boolean(id));
    const exam = createExam({
      name: spec.name,
      subject: spec.subject,
      department: spec.department,
      semester: spec.semester,
      examDate: spec.examDate,
      startTime: spec.startTime,
      endTime: spec.endTime,
      hallIds,
      separationMode: spec.separationMode,
      seatSpacing: spec.seatSpacing,
      notes: spec.notes,
      isDemo: true,
    });
    const eligible = students.filter(
      (student) =>
        (spec.department === 'ALL' || student.department === spec.department) &&
        (spec.semester === 0 || student.semester === spec.semester),
    );
    for (const student of eligible) registerStudent(exam.id, student.id);
    exams.push(exam);
  }

  // --------------------------------------------- allocations + duty plans
  let allocations = 0;
  for (const exam of exams) {
    const engineHalls = exam.hallIds
      .map((id) => getHallWithSeats(id))
      .filter((hall): hall is NonNullable<typeof hall> => Boolean(hall))
      .map(toEngineHall);
    const registrations = examRegistrations(exam.id);
    const result = allocateSeats({
      exam: {
        id: exam.id,
        name: exam.name,
        separationMode: exam.separationMode,
        seatSpacing: exam.seatSpacing,
      },
      halls: engineHalls,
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
    allocations += result.assignments.length;
  }

  let duties = 0;
  const orderedExams = listExams();
  for (const exam of orderedExams) {
    const invigilatorPool = listInvigilators();
    const existingLoad = new Map<string, number>();
    for (const invigilator of invigilatorPool) {
      existingLoad.set(
        invigilator.id,
        dutyAssignments().filter((d) => d.invigilatorId === invigilator.id && d.examId !== exam.id).length,
      );
    }
    const commitments = new Map<string, Array<{ id: string; examDate: string; startTime: string; endTime: string }>>();
    for (const duty of dutyAssignments()) {
      if (duty.examId === exam.id) continue;
      const other = orderedExams.find((e) => e.id === duty.examId);
      if (!other) continue;
      const list = commitments.get(duty.invigilatorId) ?? [];
      list.push({ id: other.id, examDate: other.examDate, startTime: other.startTime, endTime: other.endTime });
      commitments.set(duty.invigilatorId, list);
    }
    const { assignments } = planDuties({
      exam,
      halls: listHalls(),
      invigilators: invigilatorPool,
      unavailability: listUnavailability(),
      exams: orderedExams,
      existingLoad,
      commitments,
    });
    for (const assignment of assignments) insertDuty(exam.id, assignment.hallId, assignment.invigilatorId);
    duties += assignments.length;
  }

  logActivity('demo', 'Loaded the demo dataset (120 students, 3 halls, 6 invigilators, 4 examinations)');
  const counts = demoCounts();
  return {
    students: counts.students,
    halls: counts.halls,
    invigilators: counts.invigilators,
    examinations: counts.examinations,
    allocations,
    duties,
  };
}

export function demoSummary() {
  return demoCounts();
}

export function examExists(id: string) {
  return Boolean(getExam(id));
}
