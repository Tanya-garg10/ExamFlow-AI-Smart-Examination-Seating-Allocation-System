import { useIntent } from '../lib/useIntent';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  Clock,
  MapPin,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserPlus,
  Users,
  Wand2,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import { addDaysIso, cn, formatDate, formatSlot, separationLabel } from '../lib/format';
import { useFetch } from '../lib/useFetch';
import type { Examination, Hall, Student } from '../lib/types';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Field,
  Input,
  LoadingBlock,
  Modal,
  PageHeader,
  Select,
  Textarea,
  Toggle,
  useToast,
} from '../components/ui';

interface ExamForm {
  name: string;
  subject: string;
  department: string;
  semester: number;
  examDate: string;
  startTime: string;
  endTime: string;
  hallIds: string[];
  separationMode: 'none' | 'department' | 'department_semester';
  seatSpacing: number;
  notes: string;
  autoRegister: boolean;
}

function emptyForm(defaults: { separationMode: ExamForm['separationMode']; seatSpacing: number }): ExamForm {
  return {
    name: '',
    subject: '',
    department: 'ALL',
    semester: 0,
    examDate: addDaysIso(3),
    startTime: '09:00',
    endTime: '12:00',
    hallIds: [],
    separationMode: defaults.separationMode,
    seatSpacing: defaults.seatSpacing,
    notes: '',
    autoRegister: true,
  };
}

const STATUS_TONE: Record<string, 'muted' | 'mint' | 'cyan' | 'amber'> = {
  scheduled: 'muted',
  allocated: 'mint',
  completed: 'cyan',
};

export function Examinations() {
  const exams = useFetch<{ examinations: Examination[]; total: number }>(() => api.exams(), []);
  const halls = useFetch<{ halls: Hall[] }>(() => api.halls(), []);
  const students = useFetch<{ students: Student[]; total: number }>(() => api.students(), []);
  const settings = useFetch<any>(() => api.settings(), []);
  const toast = useToast();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Examination | null>(null);
  const [form, setForm] = useState<ExamForm>(emptyForm({ separationMode: 'department_semester', seatSpacing: 0 }));
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [deleting, setDeleting] = useState<Examination | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const [registrationExam, setRegistrationExam] = useState<Examination | null>(null);
  const [registrations, setRegistrations] = useState<Student[]>([]);
  const [regLoading, setRegLoading] = useState(false);
  const [regBusy, setRegBusy] = useState(false);
  const [regSearch, setRegSearch] = useState('');
  const [addSearch, setAddSearch] = useState('');
  const [selectedToAdd, setSelectedToAdd] = useState<string[]>([]);

  const departments = useMemo(
    () => [...new Set((students.data?.students ?? []).map((student) => student.department))].sort(),
    [students.data],
  );

  useEffect(() => {
    if (!settings.data) return;
    setForm((current) => {
      if (current.name || current.subject) return current;
      return emptyForm({
        separationMode: settings.data.settings.defaultSeparationMode,
        seatSpacing: settings.data.settings.defaultSeatSpacing,
      });
    });
  }, [settings.data]);

  const all = exams.data?.examinations ?? [];
  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return all.filter((exam) => {
      if (statusFilter !== 'ALL' && exam.status !== statusFilter) return false;
      if (!term) return true;
      return (
        exam.name.toLowerCase().includes(term) ||
        exam.subject.toLowerCase().includes(term) ||
        exam.department.toLowerCase().includes(term) ||
        exam.halls.some((hall) => hall.code.toLowerCase().includes(term))
      );
    });
  }, [all, search, statusFilter]);

  function openCreate() {
    setEditing(null);
    setForm(
      emptyForm({
        separationMode: settings.data?.settings?.defaultSeparationMode ?? 'department_semester',
        seatSpacing: settings.data?.settings?.defaultSeatSpacing ?? 0,
      }),
    );
    setFormError(null);
    setFormOpen(true);
  }

  useIntent({ create: openCreate });

  function openEdit(exam: Examination) {
    setEditing(exam);
    setForm({
      name: exam.name,
      subject: exam.subject,
      department: exam.department,
      semester: exam.semester,
      examDate: exam.examDate,
      startTime: exam.startTime,
      endTime: exam.endTime,
      hallIds: [...exam.hallIds],
      separationMode: exam.separationMode,
      seatSpacing: exam.seatSpacing,
      notes: exam.notes ?? '',
      autoRegister: false,
    });
    setFormError(null);
    setFormOpen(true);
  }

  async function submitForm() {
    setSaving(true);
    setFormError(null);
    try {
      if (editing) {
        const result = await api.updateExam(editing.id, form);
        toast.push(
          result.allocationCleared
            ? 'Examination updated. The previous allocation was cleared because the schedule or halls changed.'
            : 'Examination updated.',
          'success',
        );
      } else {
        const result = await api.createExam(form);
        toast.push(`Examination scheduled · ${result.autoRegistered} student(s) auto-registered.`, 'success');
      }
      setFormOpen(false);
      await exams.reload(true);
    } catch (error: any) {
      setFormError(error.message ?? 'Could not save the examination');
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      await api.deleteExam(deleting.id);
      toast.push(`Deleted ${deleting.name}.`, 'success');
      setDeleting(null);
      await exams.reload(true);
    } catch (error) {
      toast.push(error instanceof Error ? error.message : 'Could not delete the examination', 'error');
    } finally {
      setDeleteBusy(false);
    }
  }

  async function openRegistrations(exam: Examination) {
    setRegistrationExam(exam);
    setRegSearch('');
    setAddSearch('');
    setSelectedToAdd([]);
    setRegLoading(true);
    try {
      const detail = await api.exam(exam.id);
      setRegistrations(detail.registrations ?? []);
    } catch (error) {
      toast.push(error instanceof Error ? error.message : 'Could not load registrations', 'error');
    } finally {
      setRegLoading(false);
    }
  }

  async function syncCohort() {
    if (!registrationExam) return;
    setRegBusy(true);
    try {
      const result = await api.addRegistrations(registrationExam.id, { auto: true });
      toast.push(`Cohort synced · ${result.registered} student(s) registered.`, 'success');
      const detail = await api.exam(registrationExam.id);
      setRegistrations(detail.registrations ?? []);
      await exams.reload(true);
    } catch (error) {
      toast.push(error instanceof Error ? error.message : 'Could not sync the cohort', 'error');
    } finally {
      setRegBusy(false);
    }
  }

  async function addSelected() {
    if (!registrationExam || selectedToAdd.length === 0) return;
    setRegBusy(true);
    try {
      const result = await api.addRegistrations(registrationExam.id, { studentIds: selectedToAdd });
      toast.push(`${result.added} student(s) added to the examination.`, 'success');
      setSelectedToAdd([]);
      const detail = await api.exam(registrationExam.id);
      setRegistrations(detail.registrations ?? []);
      await exams.reload(true);
    } catch (error) {
      toast.push(error instanceof Error ? error.message : 'Could not add students', 'error');
    } finally {
      setRegBusy(false);
    }
  }

  async function removeRegistration(studentId: string) {
    if (!registrationExam) return;
    try {
      await api.removeRegistration(registrationExam.id, studentId);
      setRegistrations((prev) => prev.filter((student) => student.id !== studentId));
      await exams.reload(true);
    } catch (error) {
      toast.push(error instanceof Error ? error.message : 'Could not remove the student', 'error');
    }
  }

  const registeredIds = new Set(registrations.map((student) => student.id));
  const availableStudents = (students.data?.students ?? [])
    .filter((student) => !registeredIds.has(student.id))
    .filter((student) => {
      const term = addSearch.trim().toLowerCase();
      if (!term) return true;
      return (
        student.studentId.toLowerCase().includes(term) ||
        student.fullName.toLowerCase().includes(term) ||
        student.department.toLowerCase().includes(term)
      );
    })
    .slice(0, 60);

  const filteredRegistrations = registrations.filter((student) => {
    const term = regSearch.trim().toLowerCase();
    if (!term) return true;
    return (
      student.studentId.toLowerCase().includes(term) ||
      student.fullName.toLowerCase().includes(term) ||
      student.department.toLowerCase().includes(term)
    );
  });

  const hallsList = halls.data?.halls ?? [];
  const selectedCapacity = form.hallIds.reduce((sum, id) => {
    const hall = hallsList.find((item) => item.id === id);
    if (!hall || !hall.isAvailable) return sum;
    const blocked = (hall.seats ?? []).filter((seat) => seat.blocked).length;
    return sum + hall.rows * hall.columns - blocked;
  }, 0);

  return (
    <div>
      <PageHeader
        eyebrow="Scheduling"
        title="Examination management"
        subtitle="Configure sessions, cohorts and seating rules. Conflicting halls, duplicate sessions and invalid time slots are rejected before they are saved."
        actions={
          <Button variant="primary" icon={<Plus className="h-4 w-4" />} onClick={openCreate}>
            New examination
          </Button>
        }
      />

      <Card>
        <div className="flex flex-wrap items-center gap-2 border-b border-white/[0.06] px-4 py-3">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-mist-500" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search examinations, subjects or halls…"
              className="pl-9"
              aria-label="Search examinations"
            />
          </div>
          <Select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="w-auto min-w-[150px]" aria-label="Filter by status">
            <option value="ALL">All statuses</option>
            <option value="scheduled">Scheduled</option>
            <option value="allocated">Allocated</option>
            <option value="completed">Completed</option>
          </Select>
          <Badge tone="muted">{filtered.length} shown</Badge>
        </div>

        {exams.loading && !exams.data ? (
          <LoadingBlock rows={5} label="Loading examination schedule…" />
        ) : exams.error ? (
          <ErrorState message={exams.error} onRetry={() => exams.reload()} />
        ) : all.length === 0 ? (
          <EmptyState
            icon={<CalendarClock className="h-5 w-5" />}
            title="No examinations scheduled"
            description="Create a session, assign halls and let the engine seat the cohort. Hall conflicts and duplicate sessions are blocked automatically."
            action={
              <Button variant="primary" icon={<Plus className="h-4 w-4" />} onClick={openCreate}>
                Schedule the first examination
              </Button>
            }
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            compact
            icon={<Search className="h-5 w-5" />}
            title="No matching examinations"
            description="Try a different search term or status filter."
            action={
              <Button
                onClick={() => {
                  setSearch('');
                  setStatusFilter('ALL');
                }}
              >
                Clear filters
              </Button>
            }
          />
        ) : (
          <div className="grid gap-3 p-4 xl:grid-cols-2">
            {filtered.map((exam) => {
              const coverage = exam.registered === 0 ? 0 : Math.round((exam.allocated / exam.registered) * 100);
              return (
                <div key={exam.id} className="panel-interactive flex flex-col p-4">
                  <div className="flex items-start gap-3">
                    <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl border border-white/[0.07] bg-white/[0.03]">
                      <span className="text-[9px] uppercase tracking-wide text-mist-500">
                        {exam.examDate.slice(5, 7)}/{exam.examDate.slice(8, 10)}
                      </span>
                      <span className="font-display text-[15px] font-semibold leading-none text-mist-100">
                        {exam.examDate.slice(8, 10)}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-[13.5px] font-semibold text-mist-100">{exam.name}</p>
                          <p className="mt-0.5 truncate text-[11.5px] text-mist-400">
                            {exam.subject} · {exam.department === 'ALL' ? 'All departments' : exam.department} ·{' '}
                            {exam.semester === 0 ? 'All semesters' : `Semester ${exam.semester}`}
                          </p>
                        </div>
                        <Badge tone={STATUS_TONE[exam.status] ?? 'muted'}>{exam.status}</Badge>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-mist-400">
                        <span className="inline-flex items-center gap-1">
                          <CalendarDays className="h-3 w-3" /> {formatDate(exam.examDate)}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" /> {formatSlot(exam.startTime, exam.endTime)}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3" />
                          {exam.halls.length > 0 ? exam.halls.map((hall) => hall.code).join(', ') : 'No hall assigned'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 grid grid-cols-4 gap-2 rounded-xl border border-white/[0.05] bg-white/[0.02] px-3 py-2 text-center">
                    {[
                      { label: 'Registered', value: exam.registered },
                      { label: 'Seated', value: exam.allocated },
                      { label: 'Waiting', value: exam.unallocated },
                      { label: 'Invigilators', value: exam.dutiesAssigned },
                    ].map((item) => (
                      <div key={item.label}>
                        <p className="font-display text-[14px] font-semibold text-mist-100">{item.value}</p>
                        <p className="text-[9.5px] uppercase tracking-wide text-mist-500">{item.label}</p>
                      </div>
                    ))}
                  </div>

                  <div className="mt-2.5 flex items-center gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.07]">
                      <div
                        className={cn('h-full rounded-full', coverage === 100 ? 'bg-mint-500' : 'bg-violet-500')}
                        style={{ width: `${coverage}%` }}
                      />
                    </div>
                    <span className="text-[10.5px] text-mist-500">{coverage}% seated</span>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-white/[0.05] pt-3">
                    <Button size="sm" icon={<Users className="h-3.5 w-3.5" />} onClick={() => openRegistrations(exam)}>
                      Students
                    </Button>
                    <Link to={`/allocation?exam=${exam.id}`}>
                      <Button size="sm" icon={<Wand2 className="h-3.5 w-3.5" />}>
                        Allocate
                      </Button>
                    </Link>
                    <Button size="sm" variant="ghost" icon={<Pencil className="h-3.5 w-3.5" />} onClick={() => openEdit(exam)}>
                      Edit
                    </Button>
                    <button
                      onClick={() => setDeleting(exam)}
                      className="ml-auto rounded-lg p-1.5 text-mist-500 transition hover:bg-rose-500/10 hover:text-rose-400"
                      aria-label={`Delete ${exam.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Create / edit */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Edit examination' : 'Schedule an examination'}
        subtitle="Halls cannot be double-booked in overlapping time slots, and the end time must be after the start time."
        size="lg"
        footer={
          <>
            <Button onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button variant="primary" loading={saving} onClick={submitForm}>
              {editing ? 'Save changes' : 'Create examination'}
            </Button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Examination name" className="sm:col-span-2">
            <Input
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              placeholder="Mid-Semester Examination — Semester 3"
              autoFocus
            />
          </Field>
          <Field label="Subject">
            <Input
              value={form.subject}
              onChange={(event) => setForm({ ...form, subject: event.target.value })}
              placeholder="Discrete Mathematics"
            />
          </Field>
          <Field label="Date">
            <Input type="date" value={form.examDate} onChange={(event) => setForm({ ...form, examDate: event.target.value })} />
          </Field>
          <Field label="Department">
            <Select value={form.department} onChange={(event) => setForm({ ...form, department: event.target.value })}>
              <option value="ALL">All departments</option>
              {departments.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Semester">
            <Select value={form.semester} onChange={(event) => setForm({ ...form, semester: Number(event.target.value) })}>
              <option value={0}>All semesters</option>
              {[1, 2, 3, 4, 5, 6, 7, 8].map((value) => (
                <option key={value} value={value}>
                  Semester {value}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Start time">
            <Input type="time" value={form.startTime} onChange={(event) => setForm({ ...form, startTime: event.target.value })} />
          </Field>
          <Field label="End time">
            <Input type="time" value={form.endTime} onChange={(event) => setForm({ ...form, endTime: event.target.value })} />
          </Field>

          <div className="sm:col-span-2">
            <span className="label">Examination halls</span>
            <div className="grid gap-2 sm:grid-cols-2">
              {hallsList.length === 0 ? (
                <p className="rounded-xl border border-white/[0.07] bg-white/[0.02] px-3 py-3 text-[12px] text-mist-400">
                  No halls configured yet. <Link className="text-violet-400" to="/halls">Create a hall</Link> first.
                </p>
              ) : (
                hallsList.map((hall) => {
                  const blocked = (hall.seats ?? []).filter((seat) => seat.blocked).length;
                  const usable = hall.rows * hall.columns - blocked;
                  const checked = form.hallIds.includes(hall.id);
                  return (
                    <button
                      key={hall.id}
                      type="button"
                      disabled={!hall.isAvailable}
                      onClick={() =>
                        setForm({
                          ...form,
                          hallIds: checked ? form.hallIds.filter((id) => id !== hall.id) : [...form.hallIds, hall.id],
                        })
                      }
                      className={cn(
                        'flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-left transition',
                        checked
                          ? 'border-violet-500/50 bg-violet-500/10'
                          : 'border-white/[0.07] bg-white/[0.02] hover:border-white/20',
                        !hall.isAvailable && 'cursor-not-allowed opacity-50',
                      )}
                    >
                      <span
                        className={cn(
                          'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border',
                          checked ? 'border-violet-400 bg-violet-500 text-snow' : 'border-white/25',
                        )}
                      >
                        {checked ? <CheckCircle2 className="h-3 w-3" /> : null}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-[12.5px] font-medium text-mist-100">
                          {hall.name} <span className="font-mono text-[11px] text-mist-400">{hall.code}</span>
                        </span>
                        <span className="block text-[10.5px] text-mist-500">
                          {hall.rows}×{hall.columns} · {usable} usable seat(s)
                          {!hall.isAvailable ? ' · unavailable' : ''}
                        </span>
                      </span>
                    </button>
                  );
                })
              )}
            </div>
            <p className="mt-1.5 text-[11px] text-mist-500">
              Selected capacity: <span className="font-medium text-mist-300">{selectedCapacity}</span> usable seat(s)
            </p>
          </div>

          <Field label="Separation rule" hint="Applied by the allocation engine.">
            <Select
              value={form.separationMode}
              onChange={(event) => setForm({ ...form, separationMode: event.target.value as ExamForm['separationMode'] })}
            >
              <option value="department_semester">Separate department + semester</option>
              <option value="department">Separate departments only</option>
              <option value="none">No separation</option>
            </Select>
          </Field>
          <Field label="Empty seat spacing" hint="Forces at least N empty seats between candidates.">
            <Select value={form.seatSpacing} onChange={(event) => setForm({ ...form, seatSpacing: Number(event.target.value) })}>
              {[0, 1, 2, 3].map((value) => (
                <option key={value} value={value}>
                  {value === 0 ? 'No forced gap' : `${value} empty seat(s)`}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Notes (optional)" className="sm:col-span-2">
            <Textarea
              value={form.notes}
              onChange={(event) => setForm({ ...form, notes: event.target.value })}
              rows={2}
              className="min-h-[64px] font-sans text-[12.5px]"
              placeholder="Instructions for the examination officer…"
            />
          </Field>

          {!editing ? (
            <div className="sm:col-span-2">
              <Toggle
                checked={form.autoRegister}
                onChange={(value) => setForm({ ...form, autoRegister: value })}
                label="Auto-register the matching cohort"
                description="Every student matching the selected department and semester is registered immediately."
              />
            </div>
          ) : null}
        </div>

        {formError ? (
          <div className="mt-3 rounded-xl border border-rose-500/25 bg-rose-500/[0.08] px-3 py-2 text-[12px] leading-relaxed text-rose-400">
            {formError}
          </div>
        ) : null}
      </Modal>

      {/* Registrations */}
      <Modal
        open={Boolean(registrationExam)}
        onClose={() => setRegistrationExam(null)}
        title={`Registered students — ${registrationExam?.name ?? ''}`}
        subtitle={`${registrations.length} student(s) registered. Removing a student also removes their seat.`}
        size="xl"
        footer={
          <>
            <Button onClick={() => setRegistrationExam(null)}>Done</Button>
            <Button variant="primary" loading={regBusy} icon={<UserPlus className="h-4 w-4" />} onClick={syncCohort}>
              Sync full cohort
            </Button>
          </>
        }
      >
        {regLoading ? (
          <LoadingBlock rows={5} label="Loading registrations…" />
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-white/[0.07]">
              <div className="flex items-center justify-between gap-2 border-b border-white/[0.06] px-3 py-2">
                <p className="text-[12px] font-medium text-mist-200">Registered ({registrations.length})</p>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-mist-500" />
                  <Input
                    value={regSearch}
                    onChange={(event) => setRegSearch(event.target.value)}
                    placeholder="Search…"
                    className="h-7 w-[150px] pl-7 text-[11.5px]"
                  />
                </div>
              </div>
              <div className="max-h-[340px] overflow-y-auto">
                {filteredRegistrations.length === 0 ? (
                  <p className="px-3 py-6 text-center text-[11.5px] text-mist-500">No students registered yet.</p>
                ) : (
                  filteredRegistrations.map((student) => (
                    <div key={student.id} className="flex items-center gap-2 border-b border-white/[0.04] px-3 py-2 last:border-0">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[12px] font-medium text-mist-100">
                          <span className="font-mono text-[11px] text-mist-400">{student.studentId}</span> · {student.fullName}
                        </p>
                        <p className="text-[10.5px] text-mist-500">
                          {student.department} · S{student.semester}
                        </p>
                      </div>
                      <button
                        onClick={() => removeRegistration(student.id)}
                        className="rounded-lg p-1 text-mist-500 transition hover:bg-rose-500/10 hover:text-rose-400"
                        aria-label={`Remove ${student.studentId}`}
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="rounded-xl border border-white/[0.07]">
              <div className="flex items-center justify-between gap-2 border-b border-white/[0.06] px-3 py-2">
                <p className="text-[12px] font-medium text-mist-200">Add students</p>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-mist-500" />
                  <Input
                    value={addSearch}
                    onChange={(event) => setAddSearch(event.target.value)}
                    placeholder="Search…"
                    className="h-7 w-[150px] pl-7 text-[11.5px]"
                  />
                </div>
              </div>
              <div className="max-h-[300px] overflow-y-auto">
                {availableStudents.length === 0 ? (
                  <p className="px-3 py-6 text-center text-[11.5px] text-mist-500">Every matching student is already registered.</p>
                ) : (
                  availableStudents.map((student) => {
                    const checked = selectedToAdd.includes(student.id);
                    return (
                      <button
                        key={student.id}
                        onClick={() =>
                          setSelectedToAdd((prev) =>
                            checked ? prev.filter((id) => id !== student.id) : [...prev, student.id],
                          )
                        }
                        className="flex w-full items-center gap-2 border-b border-white/[0.04] px-3 py-2 text-left last:border-0 hover:bg-white/[0.03]"
                      >
                        <span
                          className={cn(
                            'flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border',
                            checked ? 'border-violet-400 bg-violet-500 text-snow' : 'border-white/25',
                          )}
                        >
                          {checked ? <CheckCircle2 className="h-2.5 w-2.5" /> : null}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[12px] text-mist-100">
                            <span className="font-mono text-[11px] text-mist-400">{student.studentId}</span> · {student.fullName}
                          </span>
                          <span className="block text-[10.5px] text-mist-500">
                            {student.department} · S{student.semester}
                          </span>
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
              <div className="flex items-center justify-between gap-2 border-t border-white/[0.06] px-3 py-2">
                <span className="text-[11px] text-mist-500">{selectedToAdd.length} selected</span>
                <Button size="sm" variant="primary" disabled={selectedToAdd.length === 0} loading={regBusy} onClick={addSelected}>
                  Add selected
                </Button>
              </div>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title={`Delete ${deleting?.name ?? 'examination'}?`}
        description="The examination, its registrations, seat allocations and invigilator duties will be permanently removed. This cannot be undone."
        confirmLabel="Delete examination"
        loading={deleteBusy}
        onConfirm={confirmDelete}
        onClose={() => setDeleting(null)}
      />

      {settings.data ? (
        <p className="mt-4 text-[11px] text-mist-500">
          Default separation rule: {separationLabel(settings.data.settings.defaultSeparationMode)} · default spacing{' '}
          {settings.data.settings.defaultSeatSpacing} seat(s). Change these in Settings.
        </p>
      ) : null}
    </div>
  );
}
