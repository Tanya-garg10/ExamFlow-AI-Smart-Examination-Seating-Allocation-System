import { useIntent } from '../lib/useIntent';
import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CalendarOff,
  CheckCircle2,
  Clock,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react';
import { api } from '../lib/api';
import { addDaysIso, cn, formatDate, formatSlot } from '../lib/format';
import { useFetch } from '../lib/useFetch';
import type { DutyPlan, Examination, Invigilator, InvigilatorUnavailability } from '../lib/types';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Field,
  Input,
  LoadingBlock,
  Modal,
  PageHeader,
  ProgressBar,
  Select,
  StatCard,
  Toggle,
  useToast,
} from '../components/ui';

interface InvigilatorForm {
  employeeId: string;
  fullName: string;
  department: string;
  available: boolean;
  maxDuties: number;
  email: string;
  phone: string;
}

const EMPTY: InvigilatorForm = {
  employeeId: '',
  fullName: '',
  department: '',
  available: true,
  maxDuties: 2,
  email: '',
  phone: '',
};

export function Invigilators() {
  const invigilators = useFetch<{ invigilators: Invigilator[]; total: number; available: number; totalDuties: number }>(
    () => api.invigilators(),
    [],
  );
  const exams = useFetch<{ examinations: Examination[]; total: number }>(() => api.exams(), []);
  const toast = useToast();

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Invigilator | null>(null);
  const [form, setForm] = useState<InvigilatorForm>(EMPTY);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [deleting, setDeleting] = useState<Invigilator | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const [unavailabilityFor, setUnavailabilityFor] = useState<Invigilator | null>(null);
  const [unavailability, setUnavailability] = useState<InvigilatorUnavailability[]>([]);
  const [slotForm, setSlotForm] = useState({ examDate: addDaysIso(2), startTime: '09:00', endTime: '12:00', reason: '' });
  const [slotBusy, setSlotBusy] = useState(false);

  const [dutyExamId, setDutyExamId] = useState('');
  const [plan, setPlan] = useState<DutyPlan | null>(null);
  const [planLoading, setPlanLoading] = useState(false);
  const [assigning, setAssigning] = useState(false);

  const examList = exams.data?.examinations ?? [];
  const list = invigilators.data?.invigilators ?? [];
  const departments = [...new Set(list.map((person) => person.department))].sort();

  useEffect(() => {
    if (!dutyExamId && examList.length > 0) setDutyExamId(examList[0].id);
  }, [examList, dutyExamId]);

  useEffect(() => {
    if (!dutyExamId) {
      setPlan(null);
      return;
    }
    setPlanLoading(true);
    api
      .duties(dutyExamId)
      .then((result) => setPlan(result.plan))
      .catch((error) => toast.push(error.message ?? 'Could not load the duty plan', 'error'))
      .finally(() => setPlanLoading(false));
  }, [dutyExamId]);

  const totalCapacity = list.reduce((sum, person) => sum + person.maxDuties, 0);

  function openCreate() {
    setEditing(null);
    setForm({ ...EMPTY, department: departments[0] ?? '' });
    setFormError(null);
    setFormOpen(true);
  }

  useIntent({ create: openCreate });

  function openEdit(person: Invigilator) {
    setEditing(person);
    setForm({
      employeeId: person.employeeId,
      fullName: person.fullName,
      department: person.department,
      available: person.available,
      maxDuties: person.maxDuties,
      email: person.email ?? '',
      phone: person.phone ?? '',
    });
    setFormError(null);
    setFormOpen(true);
  }

  async function submitForm() {
    setSaving(true);
    setFormError(null);
    try {
      if (editing) {
        await api.updateInvigilator(editing.id, form);
        toast.push(`${form.fullName} updated.`, 'success');
      } else {
        await api.createInvigilator(form);
        toast.push(`${form.fullName} added to the invigilator pool.`, 'success');
      }
      setFormOpen(false);
      await invigilators.reload(true);
      if (dutyExamId) {
        const result = await api.duties(dutyExamId);
        setPlan(result.plan);
      }
    } catch (error: any) {
      setFormError(error.message ?? 'Could not save the invigilator');
    } finally {
      setSaving(false);
    }
  }

  async function toggleAvailability(person: Invigilator) {
    try {
      await api.updateInvigilator(person.id, {
        employeeId: person.employeeId,
        fullName: person.fullName,
        department: person.department,
        available: !person.available,
        maxDuties: person.maxDuties,
        email: person.email ?? '',
        phone: person.phone ?? '',
      });
      toast.push(`${person.fullName} is now ${!person.available ? 'available' : 'unavailable'}.`, 'success');
      await invigilators.reload(true);
    } catch (error) {
      toast.push(error instanceof Error ? error.message : 'Could not update availability', 'error');
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      await api.deleteInvigilator(deleting.id);
      toast.push(`${deleting.fullName} removed from the pool.`, 'success');
      setDeleting(null);
      await invigilators.reload(true);
      if (dutyExamId) {
        const result = await api.duties(dutyExamId);
        setPlan(result.plan);
      }
    } catch (error) {
      toast.push(error instanceof Error ? error.message : 'Could not delete the invigilator', 'error');
    } finally {
      setDeleteBusy(false);
    }
  }

  function openUnavailability(person: Invigilator) {
    setUnavailabilityFor(person);
    setUnavailability(person.unavailability ?? []);
    setSlotForm({ examDate: addDaysIso(2), startTime: '09:00', endTime: '12:00', reason: '' });
  }

  async function addSlot() {
    if (!unavailabilityFor) return;
    setSlotBusy(true);
    try {
      const result = await api.addUnavailability(unavailabilityFor.id, slotForm);
      setUnavailability(result.unavailability);
      setSlotForm({ ...slotForm, reason: '' });
      toast.push('Unavailability recorded.', 'success');
      await invigilators.reload(true);
    } catch (error) {
      toast.push(error instanceof Error ? error.message : 'Could not add the slot', 'error');
    } finally {
      setSlotBusy(false);
    }
  }

  async function removeSlot(slotId: string) {
    if (!unavailabilityFor) return;
    try {
      const result = await api.removeUnavailability(unavailabilityFor.id, slotId);
      setUnavailability(result.unavailability);
      await invigilators.reload(true);
    } catch (error) {
      toast.push(error instanceof Error ? error.message : 'Could not remove the slot', 'error');
    }
  }

  async function assignDuties() {
    if (!dutyExamId) return;
    setAssigning(true);
    try {
      const result = await api.assignDuties(dutyExamId);
      setPlan(result.plan);
      toast.push(
        `${result.plan.assignedTotal}/${result.plan.requiredTotal} duty slot(s) covered.`,
        result.plan.unassignedHalls.length === 0 ? 'success' : 'error',
      );
      await invigilators.reload(true);
    } catch (error) {
      toast.push(error instanceof Error ? error.message : 'Could not assign duties', 'error');
    } finally {
      setAssigning(false);
    }
  }

  async function clearDuties() {
    if (!dutyExamId) return;
    try {
      const result = await api.clearDuties(dutyExamId);
      setPlan(result.plan);
      toast.push('Duties cleared for this examination.', 'success');
      await invigilators.reload(true);
    } catch (error) {
      toast.push(error instanceof Error ? error.message : 'Could not clear duties', 'error');
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Staffing"
        title="Invigilator management"
        subtitle="Maintain the duty pool, record unavailability and let the engine cover every hall fairly — never double-booking an overlapping slot."
        actions={
          <Button variant="primary" icon={<Plus className="h-4 w-4" />} onClick={openCreate}>
            Add invigilator
          </Button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Invigilators" value={list.length} icon={<Users className="h-3.5 w-3.5" />} hint={`${departments.length} department(s)`} />
        <StatCard label="Available now" value={invigilators.data?.available ?? 0} tone="mint" icon={<UserCheck className="h-3.5 w-3.5" />} hint="Excluded staff are never assigned" />
        <StatCard label="Duty assignments" value={invigilators.data?.totalDuties ?? 0} tone="cyan" icon={<ShieldCheck className="h-3.5 w-3.5" />} hint="Across all examinations" />
        <StatCard
          label="Duty capacity"
          value={totalCapacity}
          tone="amber"
          icon={<Clock className="h-3.5 w-3.5" />}
          footer={<ProgressBar value={totalCapacity === 0 ? 0 : ((invigilators.data?.totalDuties ?? 0) / totalCapacity) * 100} tone="amber" />}
          hint="Sum of every invigilator's maximum duties"
        />
      </div>

      <Card>
        <CardHeader
          title="Automatic duty assignment"
          subtitle="Pick an examination and let the engine fill each hall's requirement"
          icon={<ShieldCheck className="h-4 w-4" />}
          action={
            <Select value={dutyExamId} onChange={(event) => setDutyExamId(event.target.value)} className="w-auto min-w-[240px]" aria-label="Select examination">
              {examList.length === 0 ? <option value="">No examinations</option> : null}
              {examList.map((exam) => (
                <option key={exam.id} value={exam.id}>
                  {exam.name}
                </option>
              ))}
            </Select>
          }
        />
        <div className="px-5 pb-5 pt-3">
          {planLoading ? (
            <LoadingBlock rows={3} label="Loading duty plan…" />
          ) : !plan ? (
            <EmptyState compact title="No examination selected" description="Create an examination with halls to plan invigilator duties." />
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={plan.assignedTotal >= plan.requiredTotal ? 'mint' : 'amber'}>
                  {plan.assignedTotal}/{plan.requiredTotal} slots covered
                </Badge>
                <Badge tone="muted">{plan.poolSize} eligible invigilator(s)</Badge>
                <Badge tone="muted">{plan.halls.length} hall(s)</Badge>
                <div className="ml-auto flex gap-1.5">
                  <Button size="sm" variant="ghost" onClick={clearDuties}>
                    Clear duties
                  </Button>
                  <Button size="sm" variant="primary" loading={assigning} icon={<ShieldCheck className="h-3.5 w-3.5" />} onClick={assignDuties}>
                    {plan.assignedTotal > 0 ? 'Reassign duties' : 'Assign duties'}
                  </Button>
                </div>
              </div>

              {plan.halls.length === 0 ? (
                <p className="text-[12px] text-mist-400">This examination has no halls assigned, so no duty is required.</p>
              ) : (
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {plan.halls.map((hall) => (
                    <div key={hall.hallId} className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-[12.5px] font-medium text-mist-100">{hall.hallName}</p>
                        <Badge tone={hall.assigned.length >= hall.required ? 'mint' : hall.required === 0 ? 'muted' : 'amber'}>
                          {hall.assigned.length}/{hall.required}
                        </Badge>
                      </div>
                      <ul className="mt-2 space-y-1">
                        {hall.assigned.length === 0 ? (
                          <li className="text-[11px] text-mist-500">Unassigned</li>
                        ) : (
                          hall.assigned.map((person) => (
                            <li key={person.invigilatorId} className="flex items-center gap-1.5 text-[11px] text-mist-300">
                              <CheckCircle2 className="h-3 w-3 shrink-0 text-mint-400" />
                              <span className="truncate">
                                <span className="font-mono text-[10px] text-mist-500">{person.employeeId}</span> ·{' '}
                                {person.fullName}
                              </span>
                            </li>
                          ))
                        )}
                      </ul>
                    </div>
                  ))}
                </div>
              )}

              {plan.unassignedHalls.length > 0 ? (
                <div className="space-y-1.5">
                  {plan.unassignedHalls.map((hall) => (
                    <div
                      key={hall.hallId}
                      className="flex items-start gap-2 rounded-xl border border-amber-400/25 bg-amber-400/[0.06] px-3 py-2 text-[11.5px] leading-relaxed text-amber-400"
                    >
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>
                        <strong>{hall.hallName}</strong> needs {hall.missing} more invigilator(s). {hall.reason}
                      </span>
                    </div>
                  ))}
                </div>
              ) : null}

              {plan.notes.length > 0 ? (
                <ul className="space-y-1">
                  {plan.notes.map((note, index) => (
                    <li key={index} className="text-[11px] leading-relaxed text-mist-500">
                      · {note}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          )}
        </div>
      </Card>

      <Card>
        <CardHeader
          title="Invigilator pool"
          subtitle="Availability, duty load and recorded unavailability"
          icon={<Users className="h-4 w-4" />}
          action={<Badge tone="violet">{list.length} staff</Badge>}
        />
        {invigilators.loading && !invigilators.data ? (
          <LoadingBlock rows={5} label="Loading invigilators…" />
        ) : invigilators.error ? (
          <ErrorState message={invigilators.error} onRetry={() => invigilators.reload()} />
        ) : list.length === 0 ? (
          <EmptyState
            icon={<ShieldCheck className="h-5 w-5" />}
            title="No invigilators registered"
            description="Add staff with their maximum duty capacity. The engine assigns available staff only, filling the least-loaded first."
            action={
              <Button variant="primary" icon={<Plus className="h-4 w-4" />} onClick={openCreate}>
                Add the first invigilator
              </Button>
            }
          />
        ) : (
          <div className="table-shell">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Employee ID</th>
                  <th>Invigilator</th>
                  <th>Department</th>
                  <th>Availability</th>
                  <th>Duty load</th>
                  <th>Unavailability</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {list.map((person) => {
                  const duties = person.duties ?? 0;
                  const load = person.maxDuties === 0 ? 100 : Math.min(100, (duties / person.maxDuties) * 100);
                  return (
                    <tr key={person.id}>
                      <td className="font-mono text-[12px] text-mist-100">
                        {person.employeeId}
                        {person.isDemo ? <span className="ml-2 align-middle"><Badge tone="amber">demo</Badge></span> : null}
                      </td>
                      <td className="font-medium text-mist-100">{person.fullName}</td>
                      <td className="text-mist-300">{person.department}</td>
                      <td>
                        <button
                          onClick={() => toggleAvailability(person)}
                          className={cn(
                            'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium transition',
                            person.available
                              ? 'border-mint-500/30 bg-mint-500/10 text-mint-400 hover:bg-mint-500/20'
                              : 'border-white/10 bg-white/[0.04] text-mist-400 hover:bg-white/[0.08]',
                          )}
                        >
                          {person.available ? <UserCheck className="h-3 w-3" /> : <UserX className="h-3 w-3" />}
                          {person.available ? 'available' : 'unavailable'}
                        </button>
                      </td>
                      <td className="min-w-[140px]">
                        <div className="flex items-center gap-2">
                          <div className="w-16">
                            <ProgressBar value={load} tone={duties >= person.maxDuties && person.maxDuties > 0 ? 'amber' : 'violet'} />
                          </div>
                          <span className="text-[11px] text-mist-400">
                            {duties}/{person.maxDuties}
                          </span>
                        </div>
                      </td>
                      <td>
                        {(person.unavailability ?? []).length === 0 ? (
                          <span className="text-[11px] text-mist-500">None</span>
                        ) : (
                          <button
                            onClick={() => openUnavailability(person)}
                            className="text-[11px] text-amber-400 hover:underline"
                          >
                            {(person.unavailability ?? []).length} slot(s)
                          </button>
                        )}
                      </td>
                      <td>
                        <div className="flex justify-end gap-1">
                          <button
                            onClick={() => openUnavailability(person)}
                            className="rounded-lg p-1.5 text-mist-400 transition hover:bg-white/[0.06] hover:text-mist-100"
                            aria-label={`Manage unavailability for ${person.fullName}`}
                          >
                            <CalendarOff className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => openEdit(person)}
                            className="rounded-lg p-1.5 text-mist-400 transition hover:bg-white/[0.06] hover:text-mist-100"
                            aria-label={`Edit ${person.fullName}`}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => setDeleting(person)}
                            className="rounded-lg p-1.5 text-mist-400 transition hover:bg-rose-500/10 hover:text-rose-400"
                            aria-label={`Delete ${person.fullName}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Edit ${editing.fullName}` : 'Add an invigilator'}
        subtitle="Employee IDs must be unique. Availability and maximum duties control automatic assignment."
        footer={
          <>
            <Button onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button variant="primary" loading={saving} onClick={submitForm}>
              {editing ? 'Save changes' : 'Add invigilator'}
            </Button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Employee ID">
            <Input
              value={form.employeeId}
              onChange={(event) => setForm({ ...form, employeeId: event.target.value })}
              placeholder="FAC-101"
              className="font-mono"
              autoFocus
            />
          </Field>
          <Field label="Full name">
            <Input
              value={form.fullName}
              onChange={(event) => setForm({ ...form, fullName: event.target.value })}
              placeholder="Dr. Vandana Rao"
            />
          </Field>
          <Field label="Department">
            <Input
              value={form.department}
              onChange={(event) => setForm({ ...form, department: event.target.value })}
              placeholder="Computer Science"
              list="invigilator-departments"
            />
            <datalist id="invigilator-departments">
              {departments.map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
          </Field>
          <Field label="Maximum duties" hint="Per examination cycle.">
            <Select value={form.maxDuties} onChange={(event) => setForm({ ...form, maxDuties: Number(event.target.value) })}>
              {[0, 1, 2, 3, 4, 5, 6, 8, 10].map((value) => (
                <option key={value} value={value}>
                  {value} duty slot(s)
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Email (optional)">
            <Input type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} />
          </Field>
          <Field label="Phone (optional)">
            <Input value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} />
          </Field>
          <div className="sm:col-span-2">
            <Toggle
              checked={form.available}
              onChange={(value) => setForm({ ...form, available: value })}
              label="Available for duty"
              description="Unavailable invigilators are excluded from every automatic assignment."
            />
          </div>
        </div>
        {formError ? (
          <div className="mt-3 rounded-xl border border-rose-500/25 bg-rose-500/[0.08] px-3 py-2 text-[12px] text-rose-400">
            {formError}
          </div>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(unavailabilityFor)}
        onClose={() => setUnavailabilityFor(null)}
        title={`Unavailability — ${unavailabilityFor?.fullName ?? ''}`}
        subtitle="Duty assignment skips any slot that overlaps a recorded absence."
        footer={<Button onClick={() => setUnavailabilityFor(null)}>Done</Button>}
      >
        <div className="space-y-4">
          <div className="grid gap-2 sm:grid-cols-2">
            <Field label="Date">
              <Input type="date" value={slotForm.examDate} onChange={(event) => setSlotForm({ ...slotForm, examDate: event.target.value })} />
            </Field>
            <Field label="Reason (optional)">
              <Input
                value={slotForm.reason}
                onChange={(event) => setSlotForm({ ...slotForm, reason: event.target.value })}
                placeholder="Conference leave"
              />
            </Field>
            <Field label="From">
              <Input type="time" value={slotForm.startTime} onChange={(event) => setSlotForm({ ...slotForm, startTime: event.target.value })} />
            </Field>
            <Field label="To">
              <Input type="time" value={slotForm.endTime} onChange={(event) => setSlotForm({ ...slotForm, endTime: event.target.value })} />
            </Field>
          </div>
          <Button variant="primary" loading={slotBusy} icon={<Plus className="h-4 w-4" />} onClick={addSlot} className="w-full">
            Record unavailability
          </Button>

          <div className="rounded-xl border border-white/[0.07]">
            {unavailability.length === 0 ? (
              <p className="px-3 py-5 text-center text-[11.5px] text-mist-500">No unavailability recorded.</p>
            ) : (
              unavailability.map((slot) => (
                <div key={slot.id} className="flex items-center gap-2 border-b border-white/[0.04] px-3 py-2 last:border-0">
                  <Clock className="h-3 w-3 shrink-0 text-amber-400" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[12px] text-mist-200">
                      {formatDate(slot.examDate)} · {formatSlot(slot.startTime, slot.endTime)}
                    </p>
                    {slot.reason ? <p className="text-[10.5px] text-mist-500">{slot.reason}</p> : null}
                  </div>
                  <button
                    onClick={() => removeSlot(slot.id)}
                    className="rounded-lg p-1 text-mist-500 hover:bg-rose-500/10 hover:text-rose-400"
                    aria-label="Remove unavailability"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title={`Remove ${deleting?.fullName ?? 'invigilator'}?`}
        description="The invigilator and their recorded unavailability will be deleted, and any duty assignments they hold will be released."
        confirmLabel="Remove invigilator"
        loading={deleteBusy}
        onConfirm={confirmDelete}
        onClose={() => setDeleting(null)}
      />
    </div>
  );
}
