import type { Examination, Hall, Invigilator, Seat } from '../../types';
import { groupLabel } from '../allocation';
import { PdfDoc, PALETTE, formatDate } from './builder';

export interface ReportStudent {
  id: string;
  studentId: string;
  fullName: string;
  department: string;
  semester: number;
}

export interface ReportAllocation {
  hallId: string;
  seatId: string;
  seatLabel: string;
  row: number;
  col: number;
  studentId: string;
  groupKey: string;
}

export interface ReportDuty {
  examId: string;
  hallId: string;
  invigilatorId: string;
}

export interface ReportSettings {
  institutionName: string;
  institutionShort: string;
  academicYear: string;
  examOfficerName: string;
}

export type ReportHall = Pick<Hall, 'id' | 'name' | 'code' | 'building' | 'rows' | 'columns'> & { seats: Seat[] };

export interface ReportContext {
  settings: ReportSettings;
  halls: ReportHall[];
  students: ReportStudent[];
  allocations: ReportAllocation[];
  duties: ReportDuty[];
  invigilators: Invigilator[];
  exams: Examination[];
}

function headerMeta(settings: ReportSettings): string[] {
  return [`Academic Year ${settings.academicYear}`, `Generated ${new Date().toLocaleString('en-GB')}`];
}

function examMeta(exam: Examination): Array<[string, string]> {
  return [
    ['Examination', exam.name],
    ['Subject', exam.subject],
    ['Date', formatDate(exam.examDate)],
    ['Time slot', `${exam.startTime} – ${exam.endTime}`],
    ['Department', exam.department === 'ALL' ? 'All departments' : exam.department],
    ['Semester', exam.semester === 0 ? 'All semesters' : `Semester ${exam.semester}`],
    ['Separation rule', separationLabel(exam.separationMode)],
    ['Seat spacing', exam.seatSpacing === 0 ? 'No forced gap' : `${exam.seatSpacing} empty seat(s)`],
  ];
}

export function separationLabel(mode: Examination['separationMode']): string {
  if (mode === 'none') return 'No separation';
  if (mode === 'department') return 'Separate departments';
  return 'Separate department + semester';
}

function studentMap(students: ReportStudent[]): Map<string, ReportStudent> {
  return new Map(students.map((s) => [s.id, s]));
}

function occupancyFor(allocations: ReportAllocation[], hallId: string) {
  const map = new Map<string, ReportAllocation>();
  for (const a of allocations) if (a.hallId === hallId) map.set(a.seatId, a);
  return map;
}

/** Draws a hall's physical grid with colour-coded seat states. */
function drawSeatGrid(
  pdf: PdfDoc,
  hall: ReportHall,
  bySeat: Map<string, ReportAllocation>,
  students: Map<string, ReportStudent>,
) {
  const rowLabelWidth = 20;
  const gap = 3;
  const usableWidth = pdf.contentWidth - rowLabelWidth - gap * (hall.columns - 1);
  const cellW = Math.max(30, Math.min(70, usableWidth / hall.columns));
  const cellH = cellW < 46 ? 26 : 34;
  const gridWidth = rowLabelWidth + hall.columns * cellW + gap * (hall.columns - 1);

  // Column numbers
  pdf.ensure(18);
  for (let c = 0; c < hall.columns; c++) {
    pdf.font(6.8, true, PALETTE.muted);
    pdf.doc.text(String(c + 1), pdf.left + rowLabelWidth + c * (cellW + gap), pdf.y, {
      width: cellW,
      align: 'center',
      lineBreak: false,
    });
  }
  pdf.y += 12;

  for (let r = 0; r < hall.rows; r++) {
    pdf.ensure(cellH + 4);
    const rowY = pdf.y;
    pdf.font(7, true, PALETTE.muted);
    pdf.doc.text(String.fromCharCode(65 + (r % 26)), pdf.left, rowY + cellH / 2 - 3, {
      width: rowLabelWidth - 6,
      align: 'left',
      lineBreak: false,
    });
    for (let c = 0; c < hall.columns; c++) {
      const x = pdf.left + rowLabelWidth + c * (cellW + gap);
      const seat = hall.seats.find((s) => s.row === r && s.col === c);
      const allocation = seat ? bySeat.get(seat.id) : undefined;
      const student = allocation ? students.get(allocation.studentId) : undefined;
      let fill = PALETTE.white;
      let stroke = PALETTE.line;
      if (!seat) {
        fill = '#FAFAFC';
        stroke = '#E7EAF1';
      } else if (seat.blocked) {
        fill = '#EDEFF4';
        stroke = '#CBD2DF';
      } else if (allocation) {
        fill = PALETTE.violetSoft;
        stroke = '#A78BFA';
      }
      pdf.doc.roundedRect(x, rowY, cellW, cellH, 3).fill(fill);
      pdf.doc.roundedRect(x, rowY, cellW, cellH, 3).lineWidth(0.6).strokeColor(stroke).stroke();

      if (!seat) continue;
      pdf.font(5.6, false, PALETTE.muted);
      pdf.doc.text(seat.label, x + 3, rowY + 2.5, { width: cellW - 6, lineBreak: false });

      if (seat.blocked) {
        pdf.font(6.4, true, '#94A3B8');
        pdf.doc.text('BLOCKED', x, rowY + cellH / 2 - 2, { width: cellW, align: 'center', lineBreak: false });
        continue;
      }
      if (!student) {
        pdf.font(6.4, false, '#B6BECF');
        pdf.doc.text('—', x, rowY + cellH / 2 - 2, { width: cellW, align: 'center', lineBreak: false });
        continue;
      }
      pdf.font(cellW < 46 ? 6.2 : 7.2, true, PALETTE.ink);
      pdf.doc.text(student.studentId, x + 1, rowY + 10, {
        width: cellW - 2,
        align: 'center',
        lineBreak: false,
        ellipsis: true,
      });
      if (cellW >= 46) {
        pdf.font(5.6, false, PALETTE.body);
        pdf.doc.text(student.fullName.split(' ').slice(0, 2).join(' '), x + 1, rowY + 20, {
          width: cellW - 2,
          align: 'center',
          lineBreak: false,
          ellipsis: true,
        });
        pdf.font(5.2, false, PALETTE.muted);
        pdf.doc.text(`${student.department} · S${student.semester}`, x + 1, rowY + 27, {
          width: cellW - 2,
          align: 'center',
          lineBreak: false,
          ellipsis: true,
        });
      }
    }
    pdf.y = rowY + cellH + 4;
  }
  void gridWidth;
  pdf.y += 8;
}

function seatingLegend(pdf: PdfDoc) {
  pdf.legend([
    { color: PALETTE.violetSoft, label: 'Occupied seat' },
    { color: PALETTE.white, label: 'Empty seat' },
    { color: '#EDEFF4', label: 'Blocked seat' },
  ]);
}

/* ------------------------------------------------- 1. examination seating chart */

export async function examSeatingPdf(exam: Examination, ctx: ReportContext): Promise<Buffer> {
  const students = studentMap(ctx.students);
  const examHalls = exam.hallIds.map((id) => ctx.halls.find((h) => h.id === id)).filter(Boolean) as ReportHall[];
  const pdf = new PdfDoc(`${ctx.settings.institutionShort} · Seating chart · ${exam.name}`);

  pdf.header({
    institution: ctx.settings.institutionName,
    institutionLine: `Office of the ${ctx.settings.examOfficerName} · Academic Year ${ctx.settings.academicYear}`,
    title: 'Examination Seating Chart',
    subtitle: `${exam.name} — ${exam.subject}`,
    meta: headerMeta(ctx.settings),
  });

  pdf.keyValues(examMeta(exam));
  pdf.sectionTitle('Hall utilisation');

  pdf.table({
    columns: [
      { header: 'Hall', width: 150 },
      { header: 'Building', width: 110 },
      { header: 'Capacity', width: 70, align: 'right' },
      { header: 'Blocked', width: 65, align: 'right' },
      { header: 'Allocated', width: 75, align: 'right' },
      { header: 'Free', width: 60, align: 'right' },
      { header: 'Utilisation', width: 85, align: 'right' },
    ],
    rows: examHalls.map((hall) => {
      const allocated = ctx.allocations.filter((a) => a.hallId === hall.id).length;
      const blocked = hall.seats.filter((s) => s.blocked).length;
      const usable = hall.rows * hall.columns - blocked;
      const free = Math.max(0, usable - allocated);
      return [
        `${hall.name} (${hall.code})`,
        hall.building ?? '—',
        String(hall.rows * hall.columns),
        String(blocked),
        String(allocated),
        String(free),
        usable === 0 ? '0%' : `${Math.round((allocated / usable) * 100)}%`,
      ];
    }),
    emptyLabel: 'No halls assigned to this examination',
  });

  seatingLegend(pdf);

  for (const hall of examHalls) {
    pdf.ensure(40);
    pdf.sectionTitle(`${hall.name} · ${hall.code}`, `${hall.rows} rows × ${hall.columns} columns`);
    drawSeatGrid(pdf, hall, occupancyFor(ctx.allocations, hall.id), students);
  }

  const allocatedStudentIds = new Set(ctx.allocations.map((a) => a.studentId));
  const missing = ctx.students.filter((s) => !allocatedStudentIds.has(s.id));
  if (missing.length > 0) {
    pdf.sectionTitle('Unallocated students', `${missing.length} student(s) without a seat`);
    pdf.table({
      columns: [
        { header: 'Roll number', width: 120 },
        { header: 'Student name', width: 200 },
        { header: 'Department', width: 110 },
        { header: 'Semester', width: 70, align: 'right' },
      ],
      rows: missing.map((s) => [s.studentId, s.fullName, s.department, `S${s.semester}`]),
    });
  }

  pdf.callout(
    'Deterministic allocation',
    `Seats were produced by the ExamFlow constraint engine (${separationLabel(exam.separationMode)}). Any manual change must be re-validated before the chart is published.`,
    'info',
  );

  return pdf.finish();
}

/* ------------------------------------------------------ 2. hall seating chart */

export async function hallSeatingPdf(
  exam: Examination,
  hall: ReportHall,
  ctx: ReportContext,
): Promise<Buffer> {
  const students = studentMap(ctx.students);
  const allocations = ctx.allocations.filter((a) => a.hallId === hall.id);
  const bySeat = new Map(allocations.map((a) => [a.seatId, a]));
  const blocked = hall.seats.filter((s) => s.blocked).length;
  const usable = hall.rows * hall.columns - blocked;
  const pdf = new PdfDoc(`${ctx.settings.institutionShort} · ${hall.name} seating`);

  pdf.header({
    institution: ctx.settings.institutionName,
    institutionLine: `Office of the ${ctx.settings.examOfficerName} · Academic Year ${ctx.settings.academicYear}`,
    title: 'Hall-wise Seating Chart',
    subtitle: `${hall.name} (${hall.code}) — ${exam.name}`,
    meta: headerMeta(ctx.settings),
  });

  pdf.keyValues([
    ['Examination', exam.name],
    ['Subject', exam.subject],
    ['Date', formatDate(exam.examDate)],
    ['Time slot', `${exam.startTime} – ${exam.endTime}`],
    ['Hall', `${hall.name} (${hall.code})`],
    ['Building', hall.building ?? '—'],
    ['Layout', `${hall.rows} rows × ${hall.columns} columns`],
    ['Capacity', `${usable} usable of ${hall.rows * hall.columns}`],
    ['Allocated', `${allocations.length} seat(s)`],
  ]);

  const invigilator = ctx.duties.find((d) => d.examId === exam.id && d.hallId === hall.id);
  if (invigilator) {
    const person = ctx.invigilators.find((i) => i.id === invigilator.invigilatorId);
    if (person) {
      pdf.callout(
        'Invigilator on duty',
        `${person.fullName} (${person.employeeId}) · ${person.department}. Report to the hall 15 minutes before the session starts.`,
        'info',
      );
    }
  }

  seatingLegend(pdf);
  drawSeatGrid(pdf, hall, bySeat, students);

  pdf.sectionTitle('Seat register');
  pdf.table({
    columns: [
      { header: 'Seat', width: 70 },
      { header: 'Row', width: 50, align: 'right' },
      { header: 'Col', width: 50, align: 'right' },
      { header: 'Roll number', width: 130 },
      { header: 'Student name', width: 175 },
      { header: 'Department', width: 100 },
      { header: 'Sem', width: 45, align: 'right' },
    ],
    rows: allocations
      .slice()
      .sort((a, b) => a.row - b.row || a.col - b.col)
      .map((a) => {
        const s = students.get(a.studentId);
        return [
          a.seatLabel,
          String(a.row + 1),
          String(a.col + 1),
          s?.studentId ?? '—',
          s?.fullName ?? '—',
          s?.department ?? '—',
          s ? `S${s.semester}` : '—',
        ];
      }),
    emptyLabel: 'No seats allocated in this hall',
  });

  return pdf.finish();
}

/* ------------------------------------------------ 3. student allocation list */

export async function studentAllocationPdf(exam: Examination, ctx: ReportContext): Promise<Buffer> {
  const students = studentMap(ctx.students);
  const pdf = new PdfDoc(`${ctx.settings.institutionShort} · Seat allocation list · ${exam.name}`);
  const hallName = (hallId: string) => {
    const hall = ctx.halls.find((h) => h.id === hallId);
    return hall ? `${hall.name} (${hall.code})` : '—';
  };

  pdf.header({
    institution: ctx.settings.institutionName,
    institutionLine: `Office of the ${ctx.settings.examOfficerName} · Academic Year ${ctx.settings.academicYear}`,
    title: 'Student-wise Seat Allocation',
    subtitle: `${exam.name} — ${exam.subject}`,
    meta: headerMeta(ctx.settings),
  });

  const sorted = ctx.allocations
    .slice()
    .sort((a, b) => {
      const sa = students.get(a.studentId);
      const sb = students.get(b.studentId);
      return (sa?.studentId ?? '').localeCompare(sb?.studentId ?? '', 'en', { numeric: true });
    });

  pdf.keyValues([
    ['Examination', exam.name],
    ['Date', formatDate(exam.examDate)],
    ['Time slot', `${exam.startTime} – ${exam.endTime}`],
    ['Registered students', String(ctx.students.length)],
    ['Allocated students', String(sorted.length)],
    ['Unallocated', String(Math.max(0, ctx.students.length - sorted.length))],
  ]);

  pdf.table({
    columns: [
      { header: '#', width: 32, align: 'right' },
      { header: 'Roll number', width: 115 },
      { header: 'Student name', width: 165 },
      { header: 'Department', width: 95 },
      { header: 'Sem', width: 42, align: 'right' },
      { header: 'Hall', width: 125 },
      { header: 'Seat', width: 55, align: 'center' },
    ],
    rows: sorted.map((a, index) => {
      const s = students.get(a.studentId);
      return [
        String(index + 1),
        s?.studentId ?? '—',
        s?.fullName ?? '—',
        s?.department ?? '—',
        s ? `S${s.semester}` : '—',
        hallName(a.hallId),
        a.seatLabel,
      ];
    }),
    emptyLabel: 'No allocation has been generated for this examination yet',
  });

  return pdf.finish();
}

/* ----------------------------------------------------- 4. invigilator duty list */

export async function invigilatorDutyPdf(ctx: ReportContext, examFilter?: Examination): Promise<Buffer> {
  const pdf = new PdfDoc(`${ctx.settings.institutionShort} · Invigilator duty allocation`);
  pdf.header({
    institution: ctx.settings.institutionName,
    institutionLine: `Office of the ${ctx.settings.examOfficerName} · Academic Year ${ctx.settings.academicYear}`,
    title: 'Invigilator Duty Allocation',
    subtitle: examFilter ? `${examFilter.name} — ${formatDate(examFilter.examDate)}` : 'All scheduled examinations',
    meta: headerMeta(ctx.settings),
  });

  const duties = examFilter ? ctx.duties.filter((d) => d.examId === examFilter.id) : ctx.duties;
  const rows = duties
    .map((duty) => {
      const exam = ctx.exams.find((e) => e.id === duty.examId);
      const hall = ctx.halls.find((h) => h.id === duty.hallId);
      const person = ctx.invigilators.find((i) => i.id === duty.invigilatorId);
      return {
        date: exam?.examDate ?? '',
        row: [
          exam ? formatDate(exam.examDate) : '—',
          exam ? `${exam.startTime}–${exam.endTime}` : '—',
          exam?.name ?? '—',
          hall ? `${hall.name} (${hall.code})` : '—',
          person?.employeeId ?? '—',
          person?.fullName ?? '—',
          person?.department ?? '—',
        ],
      };
    })
    .sort((a, b) => a.date.localeCompare(b.date));

  const uniqueInvigilators = new Set(duties.map((d) => d.invigilatorId)).size;
  pdf.keyValues([
    ['Duty assignments', String(duties.length)],
    ['Invigilators deployed', String(uniqueInvigilators)],
    ['Examinations covered', String(new Set(duties.map((d) => d.examId)).size)],
  ]);

  pdf.table({
    columns: [
      { header: 'Date', width: 78 },
      { header: 'Slot', width: 92 },
      { header: 'Examination', width: 140 },
      { header: 'Hall', width: 120 },
      { header: 'Employee ID', width: 80 },
      { header: 'Invigilator', width: 125 },
      { header: 'Department', width: 80 },
    ],
    rows: rows.map((r) => r.row),
    emptyLabel: 'No invigilator duties have been assigned yet',
  });

  pdf.callout(
    'Fair distribution guarantee',
    'Duties are assigned least-loaded first and never overlap in time. If a hall shows no invigilator, raise the pool size, availability or maximum duty capacity and re-run the assignment.',
    'info',
  );

  return pdf.finish();
}

/* ------------------------------------------------------ 5. examination summary */

export async function examSummaryPdf(
  exam: Examination,
  ctx: ReportContext,
  validation?: { summary: string } | null,
): Promise<Buffer> {
  const students = studentMap(ctx.students);
  const examHalls = exam.hallIds.map((id) => ctx.halls.find((h) => h.id === id)).filter(Boolean) as ReportHall[];
  const pdf = new PdfDoc(`${ctx.settings.institutionShort} · Examination summary · ${exam.name}`);

  pdf.header({
    institution: ctx.settings.institutionName,
    institutionLine: `Office of the ${ctx.settings.examOfficerName} · Academic Year ${ctx.settings.academicYear}`,
    title: 'Examination Summary Report',
    subtitle: `${exam.name} — ${exam.subject}`,
    meta: headerMeta(ctx.settings),
  });

  pdf.keyValues(examMeta(exam));

  const allocated = ctx.allocations.length;
  const blocked = examHalls.reduce((sum, h) => sum + h.seats.filter((s) => s.blocked).length, 0);
  const capacity = examHalls.reduce((sum, h) => sum + h.rows * h.columns, 0);
  const usable = capacity - blocked;

  pdf.sectionTitle('Allocation outcome');
  pdf.keyValues([
    ['Registered students', String(ctx.students.length)],
    ['Allocated students', String(allocated)],
    ['Unallocated students', String(Math.max(0, ctx.students.length - allocated))],
    ['Halls assigned', String(examHalls.length)],
    ['Seats usable', String(usable)],
    ['Utilisation', usable === 0 ? '0%' : `${Math.round((allocated / usable) * 100)}%`],
  ]);

  const deptRows = new Map<string, { total: number; allocated: number }>();
  for (const student of ctx.students) {
    const entry = deptRows.get(student.department) ?? { total: 0, allocated: 0 };
    entry.total++;
    if (ctx.allocations.some((a) => a.studentId === student.id)) entry.allocated++;
    deptRows.set(student.department, entry);
  }

  pdf.sectionTitle('Department participation');
  pdf.table({
    columns: [
      { header: 'Department', width: 220 },
      { header: 'Registered', width: 110, align: 'right' },
      { header: 'Allocated', width: 110, align: 'right' },
      { header: 'Unallocated', width: 110, align: 'right' },
    ],
    rows: [...deptRows.entries()].map(([dept, v]) => [
      dept,
      String(v.total),
      String(v.allocated),
      String(v.total - v.allocated),
    ]),
    emptyLabel: 'No students registered',
  });

  pdf.sectionTitle('Hall plan');
  pdf.table({
    columns: [
      { header: 'Hall', width: 165 },
      { header: 'Rows', width: 55, align: 'right' },
      { header: 'Cols', width: 55, align: 'right' },
      { header: 'Blocked', width: 65, align: 'right' },
      { header: 'Allocated', width: 80, align: 'right' },
      { header: 'Invigilator', width: 145 },
    ],
    rows: examHalls.map((hall) => {
      const duty = ctx.duties.find((d) => d.examId === exam.id && d.hallId === hall.id);
      const person = duty ? ctx.invigilators.find((i) => i.id === duty.invigilatorId) : undefined;
      return [
        `${hall.name} (${hall.code})`,
        String(hall.rows),
        String(hall.columns),
        String(hall.seats.filter((s) => s.blocked).length),
        String(ctx.allocations.filter((a) => a.hallId === hall.id).length),
        person ? `${person.fullName} (${person.employeeId})` : 'Unassigned',
      ];
    }),
    emptyLabel: 'No halls assigned',
  });

  const groupRows = new Map<string, number>();
  for (const a of ctx.allocations) {
    groupRows.set(a.groupKey, (groupRows.get(a.groupKey) ?? 0) + 1);
  }
  pdf.sectionTitle('Seating distribution by group');
  pdf.table({
    columns: [
      { header: 'Group', width: 300 },
      { header: 'Seats occupied', width: 130, align: 'right' },
    ],
    rows: [...groupRows.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([key, total]) => [groupLabel(key), String(total)]),
    emptyLabel: 'No seats allocated',
  });

  const unallocated = ctx.students.filter((s) => !ctx.allocations.some((a) => a.studentId === s.id));
  if (unallocated.length > 0) {
    pdf.sectionTitle('Unallocated students', 'Requires administrative action');
    pdf.table({
      columns: [
        { header: 'Roll number', width: 130 },
        { header: 'Student name', width: 230 },
        { header: 'Department', width: 120 },
        { header: 'Semester', width: 80, align: 'right' },
      ],
      rows: unallocated.map((s) => [s.studentId, s.fullName, s.department, `S${s.semester}`]),
    });
    pdf.callout(
      'Why students remain unallocated',
      `There are ${ctx.students.length} registered students and ${usable} usable seats across ${examHalls.length} hall(s). Assign an additional hall, unblock seats, or split the examination into multiple sessions.`,
      'warn',
    );
  }

  if (validation?.summary) {
    pdf.sectionTitle('Engine validation notes');
    pdf.paragraph(validation.summary, { size: 8.6 });
  }

  void students;
  return pdf.finish();
}
