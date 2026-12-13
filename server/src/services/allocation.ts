import type {
  AllocationInput,
  AllocationResult,
  EngineHall,
  EngineStudent,
  HallUtilization,
  SeatAssignment,
  SeparationMode,
  UnallocatedStudent,
  ValidationReport,
} from '../types';

/**
 * ExamFlow AI — deterministic constraint-based seating engine.
 *
 * Strategy
 * --------
 * 1. Every hall is flattened into a grid of seat nodes; blocked seats are removed from the pool.
 * 2. Students are bucketed by their separation group (department / department+semester) and
 *    interleaved round-robin. Interleaving alone already breaks up same-group runs.
 * 3. Each student is placed with a greedy minimum-cost search over the remaining free seats.
 *    The cost function penalises: same-group neighbours (hard-ish), same-department
 *    neighbours (soft), same-group seats within a nearby radius, empty-seat spacing
 *    violations, and finally prefers earlier seats for a tidy, reproducible layout.
 * 4. Spacing is enforced as a hard filter on the first pass and relaxed (with a recorded
 *    note) only when no seat can satisfy it.
 * 5. The persisted result is then re-validated from scratch: duplicate seats, duplicate
 *    students, blocked-seat use, capacity overflow, adjacency and spacing violations.
 *
 * There is no randomness anywhere: identical inputs always produce identical output,
 * which is what makes regeneration and auditing trustworthy.
 */

export const ENGINE_NAME = 'ExamFlow Deterministic Greedy v1';

const W_ADJ_SAME_GROUP = 10_000;
const W_ADJ_SAME_DEPT = 1_200;
const W_NEAR_SAME_GROUP = 40;
const W_SPACING = 5_000;
const W_ORDER = 0.01;

export function groupKeyFor(student: EngineStudent, mode: SeparationMode): string {
  if (mode === 'none') return 'ALL';
  if (mode === 'department') return student.department;
  return `${student.department}|${student.semester}`;
}

export function groupLabel(key: string): string {
  if (key === 'ALL') return 'All students';
  if (key.includes('|')) {
    const [dept, sem] = key.split('|');
    return `${dept} · Semester ${sem}`;
  }
  return key;
}

interface SeatNode {
  index: number;
  hallIndex: number;
  hallId: string;
  seatId: string;
  label: string;
  row: number;
  col: number;
  blocked: boolean;
  adj: number[];
  near: number[];
}

interface Grid {
  nodes: SeatNode[];
  usable: number[];
  halls: Array<{ hall: EngineHall; nodes: number[]; usable: number[]; blocked: number }>;
}

function buildGrid(halls: EngineHall[], spacing: number): Grid {
  const nodes: SeatNode[] = [];
  const usable: number[] = [];
  const hallMeta: Grid['halls'] = [];
  const radius = Math.max(spacing, 2);

  halls.forEach((hall, hallIndex) => {
    const hallNodes: number[] = [];
    const hallUsable: number[] = [];
    let blocked = 0;
    const seats = [...hall.seats].sort((a, b) => a.row - b.row || a.col - b.col);
    for (const seat of seats) {
      const index = nodes.length;
      nodes.push({
        index,
        hallIndex,
        hallId: hall.id,
        seatId: seat.id,
        label: seat.label,
        row: seat.row,
        col: seat.col,
        blocked: seat.blocked,
        adj: [],
        near: [],
      });
      hallNodes.push(index);
      if (seat.blocked) blocked++;
      else if (hall.isAvailable) hallUsable.push(index);
    }
    hallMeta.push({ hall, nodes: hallNodes, usable: hallUsable, blocked });
  });

  // Neighbour indices are precomputed once, so the placement loop only ever touches
  // a handful of entries per candidate seat instead of scanning the whole grid.
  for (const hallMetaEntry of hallMeta) {
    const byPosition = new Map<string, number>();
    for (const idx of hallMetaEntry.nodes) {
      const n = nodes[idx];
      byPosition.set(`${n.row}:${n.col}`, idx);
    }
    for (const idx of hallMetaEntry.nodes) {
      const n = nodes[idx];
      const adj: number[] = [];
      const near: number[] = [];
      for (let dr = -radius; dr <= radius; dr++) {
        for (let dc = -radius; dc <= radius; dc++) {
          if (dr === 0 && dc === 0) continue;
          const neighbour = byPosition.get(`${n.row + dr}:${n.col + dc}`);
          if (neighbour === undefined) continue;
          const chebyshev = Math.max(Math.abs(dr), Math.abs(dc));
          if (chebyshev === 1) adj.push(neighbour);
          if (chebyshev <= radius) near.push(neighbour);
        }
      }
      n.adj = adj;
      n.near = near;
    }
  }

  for (let idx = 0; idx < nodes.length; idx++) {
    if (!nodes[idx].blocked) usable.push(idx);
  }

  return { nodes, usable, halls: hallMeta };
}

/** Interleave groups so consecutive placements rarely share a group. */
function orderStudents(students: EngineStudent[], mode: SeparationMode): EngineStudent[] {
  if (students.length === 0) return [];
  const buckets = new Map<string, EngineStudent[]>();
  for (const student of students) {
    const key = groupKeyFor(student, mode);
    const list = buckets.get(key);
    if (list) list.push(student);
    else buckets.set(key, [student]);
  }
  for (const list of buckets.values()) {
    list.sort((a, b) => a.studentId.localeCompare(b.studentId, 'en', { numeric: true }));
  }
  const ordered = [...buckets.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
  const result: EngineStudent[] = [];
  let remaining = ordered.reduce((sum, [, list]) => sum + list.length, 0);
  let cursor = 0;
  while (remaining > 0) {
    const list = ordered[cursor % ordered.length][1];
    const student = list.shift();
    if (student) {
      result.push(student);
      remaining--;
    }
    cursor++;
    // Skip buckets that are exhausted so the rotation stays even.
    let guard = 0;
    while (ordered[cursor % ordered.length][1].length === 0 && guard < ordered.length) {
      cursor++;
      guard++;
    }
  }
  return result;
}

function utilisationFor(grid: Grid, occupancy: Map<number, string>): HallUtilization[] {
  return grid.halls.map(({ hall, usable, blocked }) => {
    let occupied = 0;
    for (const idx of usable) if (occupancy.has(idx)) occupied++;
    const totalSeats = hall.rows * hall.columns;
    const availableSeats = usable.length;
    return {
      hallId: hall.id,
      hallName: hall.name,
      hallCode: hall.code,
      totalSeats,
      blockedSeats: blocked,
      availableSeats,
      occupiedSeats: occupied,
      freeSeats: Math.max(0, availableSeats - occupied),
      utilizationPercent: availableSeats === 0 ? 0 : round2((occupied / availableSeats) * 100),
      skipped: !hall.isAvailable,
      skipReason: hall.isAvailable ? undefined : 'Hall is marked unavailable',
    };
  });
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function allocateSeats(input: AllocationInput): AllocationResult {
  const { exam, halls } = input;
  const mode = exam.separationMode;
  const spacing = Math.max(0, Math.min(5, Math.floor(exam.seatSpacing ?? 0)));
  const notes: string[] = [];

  // De-duplicate students defensively: one student can only sit once.
  const seen = new Set<string>();
  const students: EngineStudent[] = [];
  for (const s of input.students) {
    if (seen.has(s.id)) continue;
    seen.add(s.id);
    students.push(s);
  }
  if (students.length !== input.students.length) {
    notes.push(
      `${input.students.length - students.length} duplicate student record(s) in the registration list were ignored.`,
    );
  }

  const orderedHalls = halls.filter((h) => h.isAvailable);
  const unavailable = halls.filter((h) => !h.isAvailable);
  if (unavailable.length > 0) {
    notes.push(
      `${unavailable.length} assigned hall(s) skipped because they are marked unavailable: ${unavailable
        .map((h) => h.code)
        .join(', ')}.`,
    );
  }

  const grid = buildGrid(halls, spacing);
  const occupancy = new Map<number, string>();
  const assignments: SeatAssignment[] = [];
  const unallocated: UnallocatedStudent[] = [];
  const order = orderStudents(students, mode);
  let relaxedPlacements = 0;

  const unallocatedReason = (): string => {
    if (halls.length === 0) return 'No examination hall is assigned to this examination.';
    if (orderedHalls.length === 0) return 'Every hall assigned to this examination is marked unavailable.';
    if (grid.usable.length === 0) return 'All seats in the assigned halls are blocked.';
    const shortfall = students.length - assignments.length;
    return `Insufficient capacity — ${students.length} eligible students for ${grid.usable.length} usable seats (shortfall ${shortfall}).`;
  };

  for (const student of order) {
    const key = groupKeyFor(student, mode);
    let bestIndex = -1;
    let bestCost = Number.POSITIVE_INFINITY;
    let bestRelaxedIndex = -1;
    let bestRelaxedCost = Number.POSITIVE_INFINITY;

    for (const idx of grid.usable) {
      if (occupancy.has(idx)) continue;
      const node = grid.nodes[idx];
      let adjSameGroup = 0;
      let adjSameDept = 0;
      let nearSameGroup = 0;
      let spacingOccupied = 0;

      for (const n of node.adj) {
        const occupant = occupancy.get(n);
        if (occupant === undefined) continue;
        if (occupant === key) adjSameGroup++;
        else if (mode === 'department_semester') {
          const occupantDept = occupant.split('|')[0];
          const studentDept = key.split('|')[0];
          if (occupantDept === studentDept) adjSameDept++;
        }
      }
      for (const n of node.near) {
        const occupant = occupancy.get(n);
        if (occupant === undefined) continue;
        if (occupant === key) nearSameGroup++;
        if (spacing > 0 && chebyshev(node, grid.nodes[n]) <= spacing) spacingOccupied++;
      }

      const cost =
        adjSameGroup * W_ADJ_SAME_GROUP +
        adjSameDept * W_ADJ_SAME_DEPT +
        nearSameGroup * W_NEAR_SAME_GROUP +
        spacingOccupied * W_SPACING +
        idx * W_ORDER;

      if (spacingOccupied === 0) {
        if (cost < bestCost) {
          bestCost = cost;
          bestIndex = idx;
        }
      } else if (cost < bestRelaxedCost) {
        bestRelaxedCost = cost;
        bestRelaxedIndex = idx;
      }
    }

    if (bestIndex === -1 && bestRelaxedIndex !== -1) {
      bestIndex = bestRelaxedIndex;
      relaxedPlacements++;
    }

    if (bestIndex === -1) {
      unallocated.push({
        studentId: student.id,
        rollNumber: student.studentId,
        fullName: student.fullName,
        department: student.department,
        semester: student.semester,
        reason: unallocatedReason(),
      });
      continue;
    }

    occupancy.set(bestIndex, key);
    const node = grid.nodes[bestIndex];
    assignments.push({
      hallId: node.hallId,
      seatId: node.seatId,
      seatLabel: node.label,
      row: node.row,
      col: node.col,
      studentId: student.id,
      groupKey: key,
    });
  }

  if (relaxedPlacements > 0) {
    notes.push(
      `${relaxedPlacements} seat(s) could not honour the ${spacing}-seat empty-spacing rule because no compliant seat remained; they were placed with the lowest-conflict fallback.`,
    );
  }

  const report = buildReport({
    exam,
    halls,
    grid,
    occupancy,
    assignments,
    unallocated,
    notes,
    spacing,
    mode,
    totalEligible: students.length,
  });

  return { assignments, unallocated, report };
}

function chebyshev(a: SeatNode, b: SeatNode): number {
  return Math.max(Math.abs(a.row - b.row), Math.abs(a.col - b.col));
}

export function buildReport(args: {
  exam: AllocationInput['exam'];
  halls: EngineHall[];
  grid: Grid;
  occupancy: Map<number, string>;
  assignments: SeatAssignment[];
  unallocated: UnallocatedStudent[];
  notes: string[];
  spacing: number;
  mode: SeparationMode;
  totalEligible: number;
}): ValidationReport {
  const { exam, halls, grid, occupancy, assignments, unallocated, notes, spacing, mode } = args;
  const hallUtilisation = utilisationFor(grid, occupancy);

  // --- Independent re-validation of the produced assignments ---
  const seatKeys = new Map<string, number>();
  const studentKeys = new Map<string, number>();
  let blockedSeatAssignments = 0;
  const seatById = new Map(grid.nodes.map((n) => [n.seatId, n]));

  for (const a of assignments) {
    const seatKey = `${a.hallId}:${a.seatId}`;
    seatKeys.set(seatKey, (seatKeys.get(seatKey) ?? 0) + 1);
    studentKeys.set(a.studentId, (studentKeys.get(a.studentId) ?? 0) + 1);
    const node = seatById.get(a.seatId);
    if (!node || node.blocked) blockedSeatAssignments++;
  }

  const duplicateSeatAssignments = [...seatKeys.values()].filter((c) => c > 1).reduce((s, c) => s + c - 1, 0);
  const duplicateStudentAssignments = [...studentKeys.values()].filter((c) => c > 1).reduce((s, c) => s + c - 1, 0);

  const capacityViolations = hallUtilisation.filter((h) => h.occupiedSeats > h.availableSeats).length;

  // Adjacency / spacing are measured on the final layout, pair by pair.
  let adjacentSameGroupPairs = 0;
  let adjacentSameDepartmentPairs = 0;
  let spacingViolations = 0;
  const occupiedSeats = [...occupancy.keys()];

  for (const idx of occupiedSeats) {
    const node = grid.nodes[idx];
    const key = occupancy.get(idx)!;
    for (const n of node.adj) {
      if (n <= idx) continue;
      const other = occupancy.get(n);
      if (other === undefined) continue;
      if (other === key) adjacentSameGroupPairs++;
      else if (mode === 'department_semester' && other.split('|')[0] === key.split('|')[0]) {
        adjacentSameDepartmentPairs++;
      }
    }
    if (spacing > 0) {
      for (const n of node.near) {
        if (n <= idx) continue;
        if (occupancy.has(n) && chebyshev(node, grid.nodes[n]) <= spacing) spacingViolations++;
      }
    }
  }

  const totalCapacity = halls.reduce((sum, h) => sum + h.rows * h.columns, 0);
  const blockedSeats = halls.reduce(
    (sum, h) => sum + h.seats.filter((s) => s.blocked).length,
    0,
  );
  const availableSeats = hallUtilisation.reduce((sum, h) => sum + h.availableSeats, 0);
  const occupiedSeatsCount = assignments.length;
  const hardViolations =
    duplicateSeatAssignments + duplicateStudentAssignments + blockedSeatAssignments + capacityViolations;
  const softViolations = adjacentSameGroupPairs + spacingViolations;

  if (unallocated.length > 0 && assignments.length > 0) {
    notes.push(
      `${unallocated.length} student(s) remain unallocated because every usable seat was consumed (${assignments.length}/${availableSeats} seats used).`,
    );
  }
  if (adjacentSameGroupPairs > 0) {
    notes.push(
      `${adjacentSameGroupPairs} adjacent same-group pair(s) remain — the separation rule is a hard preference, and with the current hall capacity some adjacency is unavoidable.`,
    );
  }
  if (halls.length === 0) {
    notes.push('Assign at least one examination hall before running the allocation engine.');
  }

  return {
    engine: ENGINE_NAME,
    deterministic: true,
    generatedAt: new Date().toISOString(),
    totalEligibleStudents: args.totalEligible,
    allocatedStudents: assignments.length,
    unallocatedStudents: unallocated.length,
    occupiedSeats: occupiedSeatsCount,
    availableSeats,
    blockedSeats,
    totalCapacity,
    utilizationPercent: availableSeats === 0 ? 0 : round2((occupiedSeatsCount / availableSeats) * 100),
    duplicateSeatAssignments,
    duplicateStudentAssignments,
    blockedSeatAssignments,
    capacityViolations,
    adjacentSameGroupPairs,
    adjacentSameDepartmentPairs,
    spacingViolations,
    hardViolations,
    softViolations,
    conflictFree: hardViolations === 0,
    separationMode: mode,
    seatSpacing: spacing,
    halls: hallUtilisation,
    notes: notes.length > 0 ? notes : ['All eligible students were seated with no hard constraint violations.'],
  };
}

/** Build the engine input contract from repository data. */
export function toEngineHall(hall: {
  id: string;
  name: string;
  code: string;
  isAvailable: boolean;
  rows: number;
  columns: number;
  seats?: Array<{ id: string; label: string; row: number; col: number; blocked: boolean }>;
}): EngineHall {
  return {
    id: hall.id,
    name: hall.name,
    code: hall.code,
    isAvailable: hall.isAvailable,
    rows: hall.rows,
    columns: hall.columns,
    seats: (hall.seats ?? []).map((s) => ({ id: s.id, label: s.label, row: s.row, col: s.col, blocked: s.blocked })),
  };
}
