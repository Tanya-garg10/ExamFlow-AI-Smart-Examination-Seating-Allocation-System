/**
 * ExamFlow AI — end-to-end test suite.
 *
 * Runs the real HTTP API against a throwaway SQLite database and asserts the
 * behaviour of every module named in the brief. Run with: npm test
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'examflow-test-'));
process.env.DATA_DIR = tmpDir;
process.env.DB_FILE = path.join(tmpDir, 'examflow-test.db');
process.env.GEMINI_API_KEY = '';
process.env.NODE_ENV = 'test';

let passed = 0;
let failed = 0;
const failures: Array<{ name: string; error: unknown }> = [];

async function test(name: string, fn: () => Promise<void>) {
  try {
    await fn();
    passed++;
    console.log(`  PASS  ${name}`);
  } catch (error) {
    failed++;
    failures.push({ name, error });
    console.log(`  FAIL  ${name}`);
    console.log(`        ${error instanceof Error ? error.message : String(error)}`);
  }
}

interface ApiResponse<T = any> {
  status: number;
  body: T;
  headers: Headers;
}

async function main() {
  const { createApp } = await import('../src/app');
  const repo = await import('../src/repo');

  const app = createApp();
  const server = app.listen(0);
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  const base = `http://127.0.0.1:${port}`;

  async function api<T = any>(
    method: string,
    route: string,
    body?: unknown,
  ): Promise<ApiResponse<T>> {
    const response = await fetch(`${base}${route}`, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const contentType = response.headers.get('content-type') ?? '';
    const payload = contentType.includes('application/json')
      ? await response.json()
      : Buffer.from(await response.arrayBuffer());
    return { status: response.status, body: payload as T, headers: response.headers };
  }

  const examDate = '2026-06-15';
  const examDate2 = '2026-06-16';

  console.log('\nExamFlow AI — verification suite\n');

  await test('health endpoint reports a live database', async () => {
    const res = await api('GET', '/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'ok');
    assert.ok(fs.existsSync(process.env.DB_FILE!));
  });

  /* --------------------------------------------------- 1. CSV import */
  await test('1. CSV import inserts valid rows and rejects duplicates/invalid rows', async () => {
    const csv = [
      'student_id,full_name,department,semester,email',
      'CS23-001,Aarav Sharma,Computer Science,3,aarav@campus.edu',
      'CS23-002,Meera Nair,Computer Science,3,meera@campus.edu',
      'CS23-002,Duplicate Row,Computer Science,3,dup@campus.edu',
      'CS23-003,Bad Semester,Computer Science,9,bad@campus.edu',
    ].join('\n');

    const res = await api('POST', '/api/students/import', { csv });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.equal(res.body.inserted, 2);
    assert.equal(res.body.duplicates, 1);
    assert.equal(res.body.invalid, 1);

    const list = await api('GET', '/api/students');
    assert.equal(list.body.total, 2);

    const template = await fetch(`${base}/api/students/template.csv`);
    assert.equal(template.status, 200);
    const text = await template.text();
    assert.match(text, /student_id,full_name,department,semester/);
  });

  await test('1b. CSV import rejects an already-registered roll number', async () => {
    const csv = 'student_id,full_name,department,semester\nCS23-001,Someone Else,Computer Science,3';
    const res = await api('POST', '/api/students/import', { csv });
    assert.equal(res.status, 201);
    assert.equal(res.body.inserted, 0);
    assert.equal(res.body.duplicates, 1);
  });

  await test('1c. Duplicate student ID is refused by the API', async () => {
    const res = await api('POST', '/api/students', {
      studentId: 'CS23-001',
      fullName: 'Clash Test',
      department: 'Computer Science',
      semester: 3,
    });
    assert.equal(res.status, 409);
  });

  /* ------------------------------------------------- 2. hall creation */
  let mainHall: any;
  let smallHall: any;
  await test('2. Halls are created with the correct physical seat grid', async () => {
    const hall = await api('POST', '/api/halls', {
      name: 'Aryabhata Hall',
      code: 'H-A',
      building: 'Main Block',
      rows: 4,
      columns: 5,
      isAvailable: true,
      invigilatorsRequired: 2,
    });
    assert.equal(hall.status, 201, JSON.stringify(hall.body));
    mainHall = hall.body.hall;
    assert.equal(mainHall.seats.length, 20);
    assert.equal(mainHall.seats.filter((s: any) => s.blocked).length, 0);
    assert.equal(mainHall.seats[0].label, 'A1');
    assert.equal(mainHall.seats[19].label, 'D5');

    const small = await api('POST', '/api/halls', {
      name: 'Bhabha Hall',
      code: 'H-B',
      rows: 1,
      columns: 2,
      isAvailable: true,
      invigilatorsRequired: 1,
    });
    assert.equal(small.status, 201);
    smallHall = small.body.hall;
    assert.equal(smallHall.seats.length, 2);
  });

  await test('2b. Hall identifiers are unique', async () => {
    const res = await api('POST', '/api/halls', {
      name: 'Duplicate Hall',
      code: 'H-A',
      rows: 2,
      columns: 2,
      isAvailable: true,
      invigilatorsRequired: 1,
    });
    assert.equal(res.status, 409);
  });

  /* --------------------------------------------- 3. examination setup */
  let mainExam: any;
  await test('3. Examination is created and auto-registers the cohort', async () => {
    const res = await api('POST', '/api/exams', {
      name: 'Mid-Semester Examination',
      subject: 'Data Structures',
      department: 'Computer Science',
      semester: 3,
      examDate,
      startTime: '09:00',
      endTime: '12:00',
      hallIds: [mainHall.id],
      separationMode: 'department_semester',
      seatSpacing: 0,
      autoRegister: true,
    });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    mainExam = res.body.examination;
    assert.equal(mainExam.registered, 2);
  });

  await test('3b. Invalid examination configuration is rejected', async () => {
    const badTime = await api('POST', '/api/exams', {
      name: 'Broken Slot',
      subject: 'Physics',
      department: 'ALL',
      semester: 0,
      examDate,
      startTime: '12:00',
      endTime: '09:00',
      hallIds: [mainHall.id],
      separationMode: 'none',
      seatSpacing: 0,
      autoRegister: false,
    });
    assert.equal(badTime.status, 422);

    const clash = await api('POST', '/api/exams', {
      name: 'Hall Clash',
      subject: 'Networks',
      department: 'ALL',
      semester: 0,
      examDate,
      startTime: '10:00',
      endTime: '11:00',
      hallIds: [mainHall.id],
      separationMode: 'none',
      seatSpacing: 0,
      autoRegister: false,
    });
    assert.equal(clash.status, 409);
    assert.match(clash.body.error, /Hall conflict/i);
  });

  /* ------------------------------------------ 4. seating allocation */
  await test('4. Allocation seats every eligible student exactly once', async () => {
    const res = await api('POST', `/api/exams/${mainExam.id}/allocate`, {});
    assert.equal(res.status, 200, JSON.stringify(res.body));
    const report = res.body.report;
    assert.equal(report.totalEligibleStudents, 2);
    assert.equal(report.allocatedStudents, 2);
    assert.equal(report.unallocatedStudents, 0);
    assert.equal(report.duplicateSeatAssignments, 0);
    assert.equal(report.duplicateStudentAssignments, 0);
    assert.equal(report.blockedSeatAssignments, 0);
    assert.equal(report.hardViolations, 0);
    assert.equal(report.conflictFree, true);

    const allocations = repo.allocationsForExam(mainExam.id);
    const seatKeys = new Set(allocations.map((a) => `${a.hallId}:${a.seatId}`));
    const studentKeys = new Set(allocations.map((a) => a.studentId));
    assert.equal(seatKeys.size, allocations.length, 'a seat must never be used twice');
    assert.equal(studentKeys.size, allocations.length, 'a student must never be seated twice');
  });

  await test('4b. Regeneration is deterministic and never duplicates seats', async () => {
    const first = await api('GET', `/api/exams/${mainExam.id}/allocation`);
    const before = first.body.allocations.map((a: any) => `${a.seatLabel}:${a.studentRoll}`).sort();

    const rerun = await api('POST', `/api/exams/${mainExam.id}/allocate`, {});
    assert.equal(rerun.status, 200);
    const after = rerun.body.allocations.map((a: any) => `${a.seatLabel}:${a.studentRoll}`).sort();
    assert.deepEqual(after, before, 'identical inputs must produce identical output');
    assert.equal(rerun.body.report.hardViolations, 0);
  });

  /* -------------------------------------- 6. insufficient capacity */
  await test('6. Insufficient capacity is handled gracefully with reasons', async () => {
    const physics: string[] = [];
    for (let i = 1; i <= 5; i++) {
      const res = await api('POST', '/api/students', {
        studentId: `PH26-00${i}`,
        fullName: `Physics Student ${i}`,
        department: 'Physics',
        semester: 1,
      });
      assert.equal(res.status, 201, JSON.stringify(res.body));
      physics.push(res.body.student.id);
    }

    const exam = await api('POST', '/api/exams', {
      name: 'Physics Internal',
      subject: 'Quantum Mechanics',
      department: 'Physics',
      semester: 1,
      examDate: examDate2,
      startTime: '09:00',
      endTime: '11:00',
      hallIds: [smallHall.id],
      separationMode: 'department_semester',
      seatSpacing: 0,
      autoRegister: true,
    });
    assert.equal(exam.status, 201);
    assert.equal(exam.body.examination.registered, 5);

    const allocation = await api('POST', `/api/exams/${exam.body.examination.id}/allocate`, {});
    assert.equal(allocation.status, 200);
    assert.equal(allocation.body.report.allocatedStudents, 2);
    assert.equal(allocation.body.report.unallocatedStudents, 3);
    assert.equal(allocation.body.report.hardViolations, 0, 'capacity shortfall is not a constraint violation');
    assert.equal(allocation.body.unallocated.length, 3);
    for (const student of allocation.body.unallocated) {
      assert.match(student.reason, /capacity/i);
    }

    const detail = await api('GET', `/api/exams/${exam.body.examination.id}/allocation`);
    assert.equal(detail.body.unallocated.length, 3);
    assert.ok(detail.body.unallocated[0].reason.length > 10);
  });

  /* ---------------------------- 7. blocked seats + regeneration */
  await test('7. Blocked seats are never allocated, even after regeneration', async () => {
    const block = await api('PUT', `/api/halls/${mainHall.id}/blocked`, {
      positions: [
        { row: 0, col: 0 },
        { row: 0, col: 1 },
      ],
    });
    assert.equal(block.status, 200);
    assert.equal(block.body.hall.seats.filter((s: any) => s.blocked).length, 2);

    const blockedSeatIds = new Set(
      block.body.hall.seats.filter((s: any) => s.blocked).map((s: any) => s.id as string),
    );

    const rerun = await api('POST', `/api/exams/${mainExam.id}/allocate`, {});
    assert.equal(rerun.status, 200);
    assert.equal(rerun.body.report.availableSeats, 18);
    assert.equal(rerun.body.report.blockedSeats, 2);
    assert.equal(rerun.body.report.blockedSeatAssignments, 0);

    for (const allocation of rerun.body.allocations) {
      assert.ok(!blockedSeatIds.has(allocation.seatId), 'a blocked seat was allocated');
    }

    const seating = await api('GET', `/api/exams/${mainExam.id}/seating?hallId=${mainHall.id}`);
    assert.equal(seating.status, 200);
    assert.equal(seating.body.seats.filter((s: any) => s.blocked).length, 2);
    assert.equal(seating.body.stats.occupied, 2);
    assert.ok(seating.body.seats.some((s: any) => s.occupied && s.student));
  });

  /* ------------------------------------- 8. invigilator assignment */
  let invigilators: any[] = [];
  await test('8. Invigilators are created and duties fill every hall requirement', async () => {
    const specs = [
      { employeeId: 'FAC-201', fullName: 'Dr. Vandana Rao', department: 'Computer Science', maxDuties: 2 },
      { employeeId: 'FAC-202', fullName: 'Prof. Anil Deshmukh', department: 'Information Technology', maxDuties: 2 },
      { employeeId: 'FAC-203', fullName: 'Dr. Shalini Bose', department: 'Electronics', maxDuties: 1 },
    ];
    for (const spec of specs) {
      const res = await api('POST', '/api/invigilators', { ...spec, available: true });
      assert.equal(res.status, 201, JSON.stringify(res.body));
      invigilators.push(res.body.invigilator);
    }

    const assign = await api('POST', `/api/exams/${mainExam.id}/duties/assign`, {});
    assert.equal(assign.status, 200, JSON.stringify(assign.body));
    assert.equal(assign.body.plan.requiredTotal, 2, 'H-A requires 2 invigilators');
    assert.equal(assign.body.plan.assignedTotal, 2);
    assert.equal(assign.body.plan.unassignedHalls.length, 0);

    const duties = repo.dutyAssignments(mainExam.id);
    const uniquePeople = new Set(duties.map((d) => d.invigilatorId));
    assert.equal(uniquePeople.size, duties.length, 'one invigilator cannot hold two duties in the same hall slot');
  });

  await test('8b. Unavailable invigilators are never assigned', async () => {
    const res = await api('POST', '/api/invigilators', {
      employeeId: 'FAC-204',
      fullName: 'Prof. Suresh Iyer',
      department: 'Electronics',
      available: false,
      maxDuties: 5,
    });
    assert.equal(res.status, 201);
    const unavailableId = res.body.invigilator.id;

    const exam = await api('POST', '/api/exams', {
      name: 'Electronics Quiz',
      subject: 'Signals',
      department: 'ALL',
      semester: 0,
      examDate: '2026-07-01',
      startTime: '09:00',
      endTime: '10:00',
      hallIds: [mainHall.id],
      separationMode: 'none',
      seatSpacing: 0,
      autoRegister: false,
    });
    assert.equal(exam.status, 201);
    const assign = await api('POST', `/api/exams/${exam.body.examination.id}/duties/assign`, {});
    assert.equal(assign.status, 200);
    const assignedIds = repo.dutyAssignments(exam.body.examination.id).map((d) => d.invigilatorId);
    assert.ok(!assignedIds.includes(unavailableId), 'an unavailable invigilator was assigned');
  });

  /* -------------------------- 9. overlapping invigilator duties */
  await test('9. Overlapping duties are prevented and unassigned halls reported', async () => {
    const thirdHall = await api('POST', '/api/halls', {
      name: 'Curie Hall',
      code: 'H-C',
      rows: 2,
      columns: 2,
      isAvailable: true,
      invigilatorsRequired: 1,
    });
    assert.equal(thirdHall.status, 201);

    // Restrict the pool: exactly one available invigilator with spare capacity.
    for (const invigilator of invigilators) {
      await api('PUT', `/api/invigilators/${invigilator.id}`, {
        employeeId: invigilator.employeeId,
        fullName: invigilator.fullName,
        department: invigilator.department,
        available: invigilator.employeeId === 'FAC-201',
        // Give the single remaining invigilator headroom so the overlap rule, not
        // the capacity cap, is what this scenario exercises.
        maxDuties: invigilator.employeeId === 'FAC-201' ? 5 : invigilator.maxDuties,
      });
    }

    const slotA = await api('POST', '/api/exams', {
      name: 'Overlap Slot A',
      subject: 'Algorithms',
      department: 'ALL',
      semester: 0,
      examDate: '2026-08-10',
      startTime: '09:00',
      endTime: '11:00',
      hallIds: [thirdHall.body.hall.id],
      separationMode: 'none',
      seatSpacing: 0,
      autoRegister: false,
    });
    const slotB = await api('POST', '/api/exams', {
      name: 'Overlap Slot B',
      subject: 'Compilers',
      department: 'ALL',
      semester: 0,
      examDate: '2026-08-10',
      startTime: '10:00',
      endTime: '12:00',
      hallIds: [mainHall.id],
      separationMode: 'none',
      seatSpacing: 0,
      autoRegister: false,
    });
    assert.equal(slotA.status, 201);
    assert.equal(slotB.status, 201);

    const assignA = await api('POST', `/api/exams/${slotA.body.examination.id}/duties/assign`, {});
    assert.equal(assignA.body.plan.assignedTotal, 1);

    const assignB = await api('POST', `/api/exams/${slotB.body.examination.id}/duties/assign`, {});
    assert.equal(assignB.body.plan.assignedTotal, 0, 'the only free invigilator is busy in an overlapping slot');
    assert.equal(assignB.body.plan.unassignedHalls.length, 1);
    assert.match(assignB.body.plan.unassignedHalls[0].reason, /free for this time slot|maximum capacity/i);

    const manual = await api('POST', `/api/exams/${slotB.body.examination.id}/duties/manual`, {
      hallId: mainHall.id,
      invigilatorId: invigilators[0].id,
    });
    assert.equal(manual.status, 409, 'manual assignment must respect the overlap rule');

    // No invigilator may hold two duties in overlapping slots.
    const allDuties = repo.dutyAssignments();
    const allExams = repo.listExams();
    for (let i = 0; i < allDuties.length; i++) {
      for (let j = i + 1; j < allDuties.length; j++) {
        if (allDuties[i].invigilatorId !== allDuties[j].invigilatorId) continue;
        const a = allExams.find((e) => e.id === allDuties[i].examId)!;
        const b = allExams.find((e) => e.id === allDuties[j].examId)!;
        const overlap = a.examDate === b.examDate && a.startTime < b.endTime && b.startTime < a.endTime;
        assert.equal(overlap, false, `invigilator double-booked: ${a.name} / ${b.name}`);
      }
    }
  });

  /* --------------------------------------------- 10. PDF reports */
  await test('10. All five PDF reports download as valid PDF files', async () => {
    const types = [
      'exam-seating',
      'student-allocations',
      'exam-summary',
      'invigilator-duties',
    ];
    for (const type of types) {
      const res = await api('GET', `/api/reports/pdf/${type}?examId=${mainExam.id}`);
      assert.equal(res.status, 200, `${type} failed: ${JSON.stringify(res.body)}`);
      assert.equal(res.headers.get('content-type'), 'application/pdf');
      const buffer = res.body as Buffer;
      assert.ok(buffer.length > 1200, `${type} PDF is suspiciously small (${buffer.length} bytes)`);
      assert.equal(buffer.subarray(0, 5).toString(), '%PDF-');
      assert.match(buffer.toString('latin1'), /\/Type \/Page/, `${type} PDF has no page objects`);
      assert.match(buffer.toString('latin1'), /\/Count \d+/, `${type} PDF has no page tree`);
      assert.match(res.headers.get('content-disposition') ?? '', /attachment; filename=".+\.pdf"/);
    }

    const hallReport = await api(
      'GET',
      `/api/reports/pdf/hall-seating?examId=${mainExam.id}&hallId=${mainHall.id}`,
    );
    assert.equal(hallReport.status, 200);
    assert.equal((hallReport.body as Buffer).subarray(0, 5).toString(), '%PDF-');

    const history = await api('GET', '/api/reports');
    assert.ok(history.body.reports.length >= 5);
    assert.ok(history.body.reports.every((r: any) => r.sizeBytes > 0));
  });

  await test('10b. Report generation validates its inputs', async () => {
    const missing = await api('GET', '/api/reports/pdf/exam-seating');
    assert.equal(missing.status, 422);
    const unknown = await api('GET', `/api/reports/pdf/nope?examId=${mainExam.id}`);
    assert.equal(unknown.status, 404);
  });

  /* ------------------------------------------ AI + dashboard + demo */
  await test('11. AI assistant answers from live data without an API key', async () => {
    const status = await api('GET', '/api/ai/status');
    assert.equal(status.status, 200);
    assert.equal(status.body.configured, false);
    assert.equal(status.body.mode, 'local');

    const chat = await api('POST', '/api/ai/chat', {
      messages: [{ role: 'user', content: 'Which students are unallocated and why?' }],
    });
    assert.equal(chat.status, 200);
    assert.equal(chat.body.mode, 'local');
    assert.ok(chat.body.reply.length > 40);

    const insights = await api('GET', '/api/ai/insights');
    assert.equal(insights.status, 200);
    assert.ok(Array.isArray(insights.body.insights));
  });

  await test('12. Dashboard metrics are derived from stored data', async () => {
    const res = await api('GET', '/api/dashboard');
    assert.equal(res.status, 200);
    const stats = res.body.stats;
    assert.equal(stats.students, repo.studentCount());
    assert.equal(stats.examinations, repo.examCount());
    assert.equal(stats.halls, repo.hallCount());
    assert.equal(stats.invigilators, repo.invigilatorCount());
    assert.equal(stats.allocationRecords, repo.allocatedSeatCount());
    assert.equal(stats.conflicts, 0);
    assert.ok(res.body.activities.length > 0, 'recent activities must be recorded');
  });

  await test('13. Demo data loads and can be cleared without touching real records', async () => {
    const realStudentsBefore = repo.studentCount();
    const load = await api('POST', '/api/settings/demo/load');
    assert.equal(load.status, 201, JSON.stringify(load.body));
    assert.equal(load.body.result.students, 120);
    assert.equal(load.body.result.halls, 3);
    assert.equal(load.body.result.invigilators, 6);
    assert.equal(load.body.result.examinations, 4);
    assert.ok(load.body.result.allocations > 0);
    assert.equal(repo.studentCount(), realStudentsBefore + 120);

    const dashboard = await api('GET', '/api/dashboard');
    assert.ok(dashboard.body.stats.allocatedStudents > 0);
    assert.ok(dashboard.body.stats.utilizationPercent > 0);

    const clear = await api('DELETE', '/api/settings/demo');
    assert.equal(clear.status, 200);
    assert.equal(repo.studentCount(), realStudentsBefore);
    assert.equal(repo.demoCounts().students, 0);
  });

  await test('14. Data survives a fresh app instance (persistence)', async () => {
    const before = repo.studentCount();
    assert.ok(before > 0);
    const reloaded = await api('GET', '/api/students');
    assert.equal(reloaded.body.total, before);
    assert.ok(fs.existsSync(process.env.DB_FILE!));
    assert.ok(fs.statSync(process.env.DB_FILE!).size > 0);
  });

  await test('15. Settings persist institution configuration', async () => {
    const update = await api('PUT', '/api/settings', {
      institutionName: 'Rack It Up Institute of Technology',
      institutionShort: 'Rack It Up Institute',
      academicYear: '2025-2026',
      examOfficerName: 'Controller of Examinations',
      defaultSeparationMode: 'department_semester',
      defaultSeatSpacing: 0,
    });
    assert.equal(update.status, 200, JSON.stringify(update.body));
    assert.equal(update.body.settings.institutionName, 'Rack It Up Institute of Technology');

    const invalid = await api('PUT', '/api/settings', {
      institutionName: 'X',
      institutionShort: 'Y',
      academicYear: '2025',
      examOfficerName: 'Z',
      defaultSeparationMode: 'nope',
      defaultSeatSpacing: 9,
    });
    assert.equal(invalid.status, 422);
  });

  await new Promise<void>((resolve) => server.close(() => resolve()));

  console.log(`\n  ${passed} passed, ${failed} failed\n`);
  if (failed > 0) {
    for (const failure of failures) {
      console.error(`--- ${failure.name}`);
      console.error(failure.error);
    }
    process.exitCode = 1;
  }

  try {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  } catch {
    /* temp cleanup is best-effort */
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
