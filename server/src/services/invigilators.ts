import type { DutyPlan, DutyPlanHall, Examination, Hall, Invigilator, InvigilatorUnavailability } from '../types';

/**
 * Deterministic invigilator duty assignment.
 *
 * Rules enforced here:
 *  - only available invigilators are considered;
 *  - an invigilator cannot hold two duties that overlap in time (same date, intersecting
 *    slot), which also covers the "same examination" case;
 *  - declared unavailability blocks the matching slot;
 *  - duty load is respected (maxDuties) and duties are distributed fairly, least-loaded
 *    first, with employee id as the deterministic tie-breaker;
 *  - halls that cannot be staffed are returned explicitly with a reason.
 */

export interface OverlapExam {
  id: string;
  examDate: string;
  startTime: string;
  endTime: string;
}

export function minutesOf(time: string): number {
  const [h, m] = time.split(':').map((part) => Number(part));
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
}

export function slotsOverlap(
  a: { examDate: string; startTime: string; endTime: string },
  b: { examDate: string; startTime: string; endTime: string },
): boolean {
  if (a.examDate !== b.examDate) return false;
  return minutesOf(a.startTime) < minutesOf(b.endTime) && minutesOf(b.startTime) < minutesOf(a.endTime);
}

export interface DutyAssignmentInput {
  exam: Examination;
  halls: Hall[];
  invigilators: Invigilator[];
  unavailability: InvigilatorUnavailability[];
  /** examId -> exam, for overlap checks */
  exams: Examination[];
  /** invigilatorId -> number of duties already held outside this exam */
  existingLoad: Map<string, number>;
  /** invigilatorId -> examIds they are already committed to outside this exam */
  commitments: Map<string, OverlapExam[]>;
}

export function planDuties(input: DutyAssignmentInput): {
  plan: DutyPlan;
  assignments: Array<{ hallId: string; invigilatorId: string }>;
} {
  const { exam, halls, invigilators, unavailability, existingLoad, commitments } = input;
  const notes: string[] = [];

  const assignedHalls = exam.hallIds
    .map((id) => halls.find((h) => h.id === id))
    .filter((h): h is Hall => Boolean(h));

  const activeHalls = assignedHalls.filter((h) => h.isAvailable);
  if (assignedHalls.length === 0) {
    notes.push('No halls are assigned to this examination, so no invigilator duty is required yet.');
  }
  if (activeHalls.length !== assignedHalls.length) {
    notes.push(`${assignedHalls.length - activeHalls.length} hall(s) marked unavailable were skipped.`);
  }

  const requiredTotal = activeHalls.reduce((sum, h) => sum + Math.max(0, h.invigilatorsRequired), 0);

  const load = new Map<string, number>();
  for (const inv of invigilators) load.set(inv.id, existingLoad.get(inv.id) ?? 0);

  const busy: Array<{ invigilatorId: string; slot: { examDate: string; startTime: string; endTime: string } }> = [];
  for (const [invigilatorId, exams] of commitments.entries()) {
    for (const other of exams) {
      if (other.id === exam.id) continue;
      busy.push({ invigilatorId, slot: other });
    }
  }

  const availablePool = invigilators.filter((inv) => inv.available);
  const blockedByUnavailability = availablePool.filter((inv) =>
    unavailability.some(
      (u) =>
        u.invigilatorId === inv.id &&
        slotsOverlap(
          { examDate: u.examDate, startTime: u.startTime, endTime: u.endTime },
          { examDate: exam.examDate, startTime: exam.startTime, endTime: exam.endTime },
        ),
    ),
  );
  if (blockedByUnavailability.length > 0) {
    notes.push(
      `${blockedByUnavailability.length} invigilator(s) declared themselves unavailable for this slot: ${blockedByUnavailability
        .map((i) => i.employeeId)
        .join(', ')}.`,
    );
  }

  const eligible = availablePool
    .filter((inv) => !blockedByUnavailability.some((b) => b.id === inv.id))
    .filter((inv) => {
      const slot = { examDate: exam.examDate, startTime: exam.startTime, endTime: exam.endTime };
      return !busy.some((b) => b.invigilatorId === inv.id && slotsOverlap(b.slot, slot));
    })
    .filter((inv) => (load.get(inv.id) ?? 0) < inv.maxDuties)
    .sort((a, b) => {
      const la = load.get(a.id) ?? 0;
      const lb = load.get(b.id) ?? 0;
      if (la !== lb) return la - lb;
      return a.employeeId.localeCompare(b.employeeId, 'en', { numeric: true });
    });

  const overCapacity = availablePool.filter((inv) => (load.get(inv.id) ?? 0) >= inv.maxDuties);
  if (overCapacity.length > 0) {
    notes.push(
      `${overCapacity.length} available invigilator(s) already reached their maximum duty capacity and were skipped.`,
    );
  }

  const assignments: Array<{ hallId: string; invigilatorId: string }> = [];
  const hallPlans: DutyPlanHall[] = [];
  const unassignedHalls: DutyPlan['unassignedHalls'] = [];
  const used = new Set<string>();
  let cursor = 0;

  for (const hall of activeHalls) {
    const required = Math.max(0, hall.invigilatorsRequired);
    const assigned: DutyPlanHall['assigned'] = [];
    for (let slot = 0; slot < required; slot++) {
      let picked: Invigilator | undefined;
      // Round-robin over the fairness-ordered pool, never reusing the same person in
      // the same hall and always respecting the live duty load.
      for (let probe = 0; probe < eligible.length; probe++) {
        const candidate = eligible[(cursor + probe) % eligible.length];
        if (!candidate || used.has(candidate.id)) continue;
        if ((load.get(candidate.id) ?? 0) >= candidate.maxDuties) continue;
        picked = candidate;
        cursor = (cursor + probe + 1) % Math.max(1, eligible.length);
        break;
      }
      if (!picked) {
        unassignedHalls.push({
          hallId: hall.id,
          hallName: hall.name,
          missing: required - assigned.length,
          reason:
            eligible.length === 0
              ? 'No available invigilator is free for this time slot.'
              : 'Every available invigilator for this slot is already on duty or at maximum capacity.',
        });
        break;
      }
      used.add(picked.id);
      load.set(picked.id, (load.get(picked.id) ?? 0) + 1);
      assignments.push({ hallId: hall.id, invigilatorId: picked.id });
      assigned.push({ invigilatorId: picked.id, employeeId: picked.employeeId, fullName: picked.fullName });
    }
    hallPlans.push({ hallId: hall.id, hallName: hall.name, required, assigned });
  }

  const assignedTotal = assignments.length;
  if (requiredTotal > assignedTotal) {
    notes.push(
      `${requiredTotal - assignedTotal} duty slot(s) could not be filled. Add invigilators, raise their maximum duty capacity, or lower the per-hall requirement.`,
    );
  }
  if (requiredTotal === 0) {
    notes.push('No invigilator duties are required for the current hall configuration.');
  }
  if (requiredTotal > 0 && assignedTotal === requiredTotal) {
    notes.push('All hall requirements are covered with no overlapping duties.');
  }

  return {
    plan: {
      examId: exam.id,
      examName: exam.name,
      requiredTotal,
      assignedTotal,
      unassignedHalls,
      halls: hallPlans,
      poolSize: eligible.length,
      notes,
    },
    assignments,
  };
}
