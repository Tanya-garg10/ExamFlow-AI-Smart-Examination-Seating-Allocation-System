import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Armchair,
  CheckCircle2,
  CircleSlash,
  Layers,
  RefreshCw,
  Search,
  ShieldCheck,
  ShieldX,
  Sparkles,
  Trash2,
  Users,
  Wand2,
} from 'lucide-react';
import { api } from '../lib/api';
import { cn, formatSlot, groupLabel, separationLabel } from '../lib/format';
import { useFetch } from '../lib/useFetch';
import type { AllocationResponse, DutyPlan, Examination } from '../lib/types';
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
  PageHeader,
  ProgressBar,
  Select,
  StatCard,
  useToast,
} from '../components/ui';

export function Allocation() {
  const exams = useFetch<{ examinations: Examination[]; total: number }>(() => api.exams(), []);
  const [params, setParams] = useSearchParams();
  const [examId, setExamId] = useState(params.get('exam') ?? '');
  const toast = useToast();

  const [separationMode, setSeparationMode] = useState<'none' | 'department' | 'department_semester'>('department_semester');
  const [seatSpacing, setSeatSpacing] = useState(0);
  const [generating, setGenerating] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [assigning, setAssigning] = useState(false);
  const [search, setSearch] = useState('');
  const [hallFilter, setHallFilter] = useState('ALL');

  const examList = exams.data?.examinations ?? [];

  useEffect(() => {
    if (!examId && examList.length > 0) setExamId(examList[0].id);
  }, [examList, examId]);

  const selectedExam = examList.find((exam) => exam.id === examId);

  useEffect(() => {
    if (!selectedExam) return;
    setSeparationMode(selectedExam.separationMode);
    setSeatSpacing(selectedExam.seatSpacing);
    setHallFilter('ALL');
  }, [selectedExam?.id]);

  const allocation = useFetch<AllocationResponse | null>(
    () => (examId ? api.allocation(examId) : Promise.resolve(null)),
    [examId],
  );
  const duties = useFetch<{ plan: DutyPlan } | null>(
    () => (examId ? api.duties(examId) : Promise.resolve(null)),
    [examId],
  );

  function selectExam(id: string) {
    setExamId(id);
    setParams({ exam: id }, { replace: true });
    setSearch('');
  }

  async function generate() {
    if (!examId) return;
    setGenerating(true);
    try {
      const result = await api.allocate(examId, { separationMode, seatSpacing });
      const report = result.report;
      toast.push(
        `Seated ${report.allocatedStudents}/${report.totalEligibleStudents} student(s) · ${report.hardViolations} hard violation(s).`,
        report.hardViolations === 0 ? 'success' : 'error',
      );
      await allocation.reload(true);
      await exams.reload(true);
      await duties.reload(true);
    } catch (error) {
      toast.push(error instanceof Error ? error.message : 'Allocation failed', 'error');
    } finally {
      setGenerating(false);
    }
  }

  async function clearAllocation() {
    if (!examId) return;
    setClearing(true);
    try {
      await api.clearAllocation(examId);
      toast.push('Allocation cleared for this examination.', 'success');
      setConfirmClear(false);
      await allocation.reload(true);
      await exams.reload(true);
    } catch (error) {
      toast.push(error instanceof Error ? error.message : 'Could not clear the allocation', 'error');
    } finally {
      setClearing(false);
    }
  }

  async function assignDuties() {
    if (!examId) return;
    setAssigning(true);
    try {
      const result = await api.assignDuties(examId);
      toast.push(
        `${result.plan.assignedTotal}/${result.plan.requiredTotal} duty slot(s) covered.`,
        result.plan.unassignedHalls.length === 0 ? 'success' : 'error',
      );
      await duties.reload(true);
      await exams.reload(true);
    } catch (error) {
      toast.push(error instanceof Error ? error.message : 'Could not assign invigilators', 'error');
    } finally {
      setAssigning(false);
    }
  }

  const data = allocation.data;
  const report = data?.report ?? null;
  const plan = duties.data?.plan ?? null;

  const filteredAllocations = useMemo(() => {
    const rows = data?.allocations ?? [];
    const term = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (hallFilter !== 'ALL' && row.hallId !== hallFilter) return false;
      if (!term) return true;
      return (
        row.studentRoll.toLowerCase().includes(term) ||
        row.studentName.toLowerCase().includes(term) ||
        row.department.toLowerCase().includes(term) ||
        row.seatLabel.toLowerCase().includes(term)
      );
    });
  }, [data, search, hallFilter]);

  if (exams.loading && !exams.data) {
    return (
      <div>
        <PageHeader eyebrow="Engine" title="Seat allocation" />
        <Card>
          <LoadingBlock rows={6} label="Loading examinations…" />
        </Card>
      </div>
    );
  }

  if (examList.length === 0) {
    return (
      <div>
        <PageHeader eyebrow="Engine" title="Seat allocation" />
        <Card>
          <EmptyState
            icon={<Wand2 className="h-5 w-5" />}
            title="No examinations to allocate"
            description="Create an examination with at least one hall and a registered cohort, then run the deterministic allocation engine."
            action={
              <Link to="/examinations">
                <Button variant="primary">Create an examination</Button>
              </Link>
            }
          />
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Deterministic engine"
        title="Seat allocation"
        subtitle="Constraint-based, reproducible and validated. The engine seats every eligible student once, never reuses a seat, never touches a blocked seat, and reports exactly what it could not satisfy."
        actions={
          <>
            <Select value={examId} onChange={(event) => selectExam(event.target.value)} className="w-auto min-w-[260px]" aria-label="Select examination">
              {examList.map((exam) => (
                <option key={exam.id} value={exam.id}>
                  {exam.name} · {exam.examDate}
                </option>
              ))}
            </Select>
            <Button variant="primary" loading={generating} icon={<Wand2 className="h-4 w-4" />} onClick={generate}>
              {report ? 'Regenerate allocation' : 'Generate allocation'}
            </Button>
          </>
        }
      />

      {selectedExam ? (
        <Card className="p-4">
          <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-[15px] font-semibold text-mist-100">{selectedExam.name}</h2>
                <Badge tone={selectedExam.hasAllocation ? 'mint' : 'muted'}>
                  {selectedExam.hasAllocation ? 'allocation active' : 'not allocated'}
                </Badge>
                {selectedExam.conflicts !== null ? (
                  <Badge tone={selectedExam.conflicts === 0 ? 'mint' : 'rose'}>
                    {selectedExam.conflicts === 0 ? 'conflict-free' : `${selectedExam.conflicts} conflict(s)`}
                  </Badge>
                ) : null}
              </div>
              <p className="mt-1 text-[12px] text-mist-400">
                {selectedExam.subject} · {selectedExam.examDate} · {formatSlot(selectedExam.startTime, selectedExam.endTime)} ·{' '}
                {selectedExam.halls.length > 0 ? selectedExam.halls.map((hall) => `${hall.name} (${hall.code})`).join(', ') : 'no halls assigned'}
              </p>
              <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[11.5px] text-mist-400">
                <span>
                  Registered <span className="font-medium text-mist-100">{selectedExam.registered}</span>
                </span>
                <span>
                  Seated <span className="font-medium text-mist-100">{selectedExam.allocated}</span>
                </span>
                <span>
                  Waiting <span className="font-medium text-mist-100">{selectedExam.unallocated}</span>
                </span>
                <span>
                  Rule <span className="font-medium text-mist-100">{separationLabel(selectedExam.separationMode)}</span>
                </span>
              </div>
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              <Field label="Separation rule">
                <Select
                  value={separationMode}
                  onChange={(event) => setSeparationMode(event.target.value as typeof separationMode)}
                >
                  <option value="department_semester">Department + semester</option>
                  <option value="department">Department only</option>
                  <option value="none">No separation</option>
                </Select>
              </Field>
              <Field label="Empty seat spacing">
                <Select value={seatSpacing} onChange={(event) => setSeatSpacing(Number(event.target.value))}>
                  {[0, 1, 2, 3].map((value) => (
                    <option key={value} value={value}>
                      {value === 0 ? 'No forced gap' : `${value} empty seat(s)`}
                    </option>
                  ))}
                </Select>
              </Field>
              <p className="sm:col-span-2 text-[10.5px] leading-relaxed text-mist-500">
                Rule changes are saved to the examination when you generate. Regenerating replaces the previous layout
                deterministically — identical inputs always produce identical seats.
              </p>
            </div>
          </div>
        </Card>
      ) : null}

      {allocation.loading && !allocation.data ? (
        <Card>
          <LoadingBlock rows={6} label="Loading allocation…" />
        </Card>
      ) : allocation.error ? (
        <Card>
          <ErrorState message={allocation.error} onRetry={() => allocation.reload()} />
        </Card>
      ) : !report ? (
        <Card>
          <EmptyState
            icon={<Wand2 className="h-5 w-5" />}
            title="No allocation generated yet"
            description={
              selectedExam && selectedExam.halls.length === 0
                ? 'This examination has no hall assigned. Add a hall first, then run the engine.'
                : `${selectedExam?.registered ?? 0} student(s) are registered for this examination. Run the engine to seat them and produce a validation report.`
            }
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button variant="primary" loading={generating} icon={<Sparkles className="h-4 w-4" />} onClick={generate}>
                  Generate allocation
                </Button>
                {selectedExam && selectedExam.halls.length === 0 ? (
                  <Link to="/examinations">
                    <Button>Assign a hall</Button>
                  </Link>
                ) : null}
              </div>
            }
          />
        </Card>
      ) : (
        <>
          <div
            className={cn(
              'flex flex-wrap items-center gap-3 rounded-2xl border px-4 py-3',
              report.hardViolations === 0
                ? 'border-mint-500/25 bg-mint-500/[0.07]'
                : 'border-rose-500/30 bg-rose-500/[0.07]',
            )}
          >
            {report.hardViolations === 0 ? (
              <ShieldCheck className="h-5 w-5 shrink-0 text-mint-400" />
            ) : (
              <ShieldX className="h-5 w-5 shrink-0 text-rose-400" />
            )}
            <div className="min-w-0 flex-1">
              <p className={cn('text-[13px] font-semibold', report.hardViolations === 0 ? 'text-mint-400' : 'text-rose-400')}>
                {report.hardViolations === 0
                  ? 'Validated: no hard constraint violations'
                  : `${report.hardViolations} hard constraint violation(s) detected`}
              </p>
              <p className="mt-0.5 text-[11.5px] leading-relaxed text-mist-400">
                Re-validated from the stored rows: {report.duplicateSeatAssignments} duplicate seat(s),{' '}
                {report.duplicateStudentAssignments} duplicate student(s), {report.blockedSeatAssignments} blocked seat(s),{' '}
                {report.capacityViolations} capacity overflow(s). Engine: {report.engine}.
              </p>
            </div>
            <div className="text-right">
              <p className="font-display text-lg font-semibold text-mist-100">{report.utilizationPercent}%</p>
              <p className="text-[10px] uppercase tracking-wide text-mist-500">utilisation</p>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Eligible students" value={report.totalEligibleStudents} icon={<Users className="h-3.5 w-3.5" />} hint="Registered for this examination" />
            <StatCard label="Successfully allocated" value={report.allocatedStudents} tone="mint" icon={<CheckCircle2 className="h-3.5 w-3.5" />} hint={`${report.occupiedSeats} occupied seat(s)`} />
            <StatCard
              label="Unallocated"
              value={report.unallocatedStudents}
              tone={report.unallocatedStudents > 0 ? 'amber' : 'mint'}
              icon={<CircleSlash className="h-3.5 w-3.5" />}
              hint={report.unallocatedStudents > 0 ? 'See the reasons below' : 'Every eligible student is seated'}
            />
            <StatCard label="Available seats" value={report.availableSeats} tone="cyan" icon={<Armchair className="h-3.5 w-3.5" />} hint={`${report.blockedSeats} blocked of ${report.totalCapacity} physical`} />
            <StatCard
              label="Duplicate assignments"
              value={report.duplicateSeatAssignments + report.duplicateStudentAssignments}
              tone={report.duplicateSeatAssignments + report.duplicateStudentAssignments === 0 ? 'mint' : 'rose'}
              icon={<ShieldX className="h-3.5 w-3.5" />}
              hint="Seat and student uniqueness, re-checked"
            />
            <StatCard
              label="Hard violations"
              value={report.hardViolations}
              tone={report.hardViolations === 0 ? 'mint' : 'rose'}
              icon={<AlertTriangle className="h-3.5 w-3.5" />}
              hint="Duplicates + blocked seats + capacity"
            />
            <StatCard
              label="Soft violations"
              value={report.softViolations}
              tone={report.softViolations === 0 ? 'mint' : 'amber'}
              icon={<Layers className="h-3.5 w-3.5" />}
              hint={`${report.adjacentSameGroupPairs} adjacent same-group · ${report.spacingViolations} spacing`}
            />
            <StatCard
              label="Seat utilisation"
              value={`${report.utilizationPercent}%`}
              icon={<Armchair className="h-3.5 w-3.5" />}
              footer={<ProgressBar value={report.utilizationPercent} />}
              hint={`Generated ${new Date(report.generatedAt).toLocaleTimeString('en-GB')}`}
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader
                title="Hall utilisation"
                subtitle="Occupied vs usable seats for each assigned hall"
                icon={<Layers className="h-4 w-4" />}
              />
              <div className="space-y-3 px-5 pb-5 pt-3">
                {report.halls.length === 0 ? (
                  <p className="py-6 text-center text-[12px] text-mist-400">No halls assigned to this examination.</p>
                ) : (
                  report.halls.map((hall) => (
                    <div key={hall.hallId}>
                      <div className="mb-1 flex items-center justify-between gap-2 text-[11.5px]">
                        <span className="flex min-w-0 items-center gap-1.5">
                          <span className="truncate text-mist-200">{hall.hallName}</span>
                          <span className="font-mono text-[10.5px] text-mist-500">{hall.hallCode}</span>
                          {hall.skipped ? <Badge tone="rose">skipped</Badge> : null}
                        </span>
                        <span className="shrink-0 text-mist-400">
                          {hall.occupiedSeats}/{hall.availableSeats} · {hall.utilizationPercent}%
                        </span>
                      </div>
                      <ProgressBar
                        value={hall.utilizationPercent}
                        tone={hall.skipped ? 'rose' : hall.utilizationPercent > 90 ? 'amber' : 'violet'}
                      />
                      {hall.skipped ? (
                        <p className="mt-1 text-[10.5px] text-rose-400">{hall.skipReason}</p>
                      ) : null}
                    </div>
                  ))
                )}
              </div>
            </Card>

            <Card>
              <CardHeader
                title="Engine notes"
                subtitle="What the validator found, in plain language"
                icon={<AlertTriangle className="h-4 w-4" />}
              />
              <ul className="space-y-2 px-5 pb-5 pt-3">
                {report.notes.map((note, index) => (
                  <li key={index} className="flex items-start gap-2 text-[11.5px] leading-relaxed text-mist-400">
                    <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-violet-400" />
                    <span>{note}</span>
                  </li>
                ))}
              </ul>
              <div className="flex gap-2 border-t border-white/[0.06] px-5 py-3">
                <Button size="sm" variant="danger" icon={<Trash2 className="h-3.5 w-3.5" />} onClick={() => setConfirmClear(true)}>
                  Clear allocation
                </Button>
                <Button size="sm" variant="ghost" icon={<RefreshCw className="h-3.5 w-3.5" />} loading={generating} onClick={generate}>
                  Regenerate
                </Button>
              </div>
            </Card>
          </div>

          {data && data.unallocated.length > 0 ? (
            <Card>
              <CardHeader
                title="Unallocated students"
                subtitle="Every student below has a concrete, verifiable reason for not receiving a seat"
                icon={<CircleSlash className="h-4 w-4" />}
                action={<Badge tone="amber">{data.unallocated.length} waiting</Badge>}
              />
              <div className="table-shell px-1 pb-2">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Roll number</th>
                      <th>Student</th>
                      <th>Department</th>
                      <th className="text-right">Semester</th>
                      <th>Reason</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.unallocated.map((row) => (
                      <tr key={row.studentId}>
                        <td className="font-mono text-[12px] text-mist-100">{row.rollNumber}</td>
                        <td className="text-mist-200">{row.fullName}</td>
                        <td className="text-mist-300">{row.department}</td>
                        <td className="text-right text-mist-300">S{row.semester}</td>
                        <td className="text-[11.5px] leading-relaxed text-amber-400">{row.reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          ) : null}

          <Card>
            <CardHeader
              title="Invigilator duties"
              subtitle={
                plan
                  ? `${plan.assignedTotal} of ${plan.requiredTotal} required duty slot(s) covered · ${plan.poolSize} eligible invigilator(s)`
                  : 'Automatic duty assignment'
              }
              icon={<ShieldCheck className="h-4 w-4" />}
              action={
                <div className="flex gap-1.5">
                  <Button size="sm" loading={assigning} icon={<ShieldCheck className="h-3.5 w-3.5" />} onClick={assignDuties}>
                    {plan && plan.assignedTotal > 0 ? 'Reassign duties' : 'Assign duties'}
                  </Button>
                </div>
              }
            />
            <div className="px-5 pb-5 pt-3">
              {!plan || plan.halls.length === 0 ? (
                <p className="py-4 text-[12px] text-mist-400">Assign halls to this examination to generate duty requirements.</p>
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
                          <li className="text-[11px] text-mist-500">No invigilator assigned</li>
                        ) : (
                          hall.assigned.map((person) => (
                            <li key={person.invigilatorId} className="text-[11px] text-mist-300">
                              <span className="font-mono text-[10.5px] text-mist-500">{person.employeeId}</span> ·{' '}
                              {person.fullName}
                            </li>
                          ))
                        )}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
              {plan && plan.unassignedHalls.length > 0 ? (
                <div className="mt-3 space-y-1.5">
                  {plan.unassignedHalls.map((hall) => (
                    <div
                      key={hall.hallId}
                      className="flex items-start gap-2 rounded-xl border border-amber-400/25 bg-amber-400/[0.06] px-3 py-2 text-[11.5px] text-amber-400"
                    >
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>
                        <strong>{hall.hallName}</strong> still needs {hall.missing} invigilator(s). {hall.reason}
                      </span>
                    </div>
                  ))}
                </div>
              ) : null}
              {plan && plan.notes.length > 0 ? (
                <ul className="mt-3 space-y-1">
                  {plan.notes.map((note, index) => (
                    <li key={index} className="text-[11px] leading-relaxed text-mist-500">
                      · {note}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          </Card>

          <Card>
            <CardHeader
              title="Seat assignments"
              subtitle="Every allocated student with their hall and seat"
              icon={<Armchair className="h-4 w-4" />}
              action={<Badge tone="violet">{filteredAllocations.length} row(s)</Badge>}
            />
            <div className="flex flex-wrap items-center gap-2 px-5 py-3">
              <div className="relative min-w-[200px] flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-mist-500" />
                <Input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search roll number, student, department or seat…"
                  className="pl-9"
                  aria-label="Search seat assignments"
                />
              </div>
              <Select value={hallFilter} onChange={(event) => setHallFilter(event.target.value)} className="w-auto min-w-[170px]" aria-label="Filter by hall">
                <option value="ALL">All halls</option>
                {(data?.hallUtilisation ?? []).map((hall) => (
                  <option key={hall.hallId} value={hall.hallId}>
                    {hall.hallCode} · {hall.hallName}
                  </option>
                ))}
              </Select>
            </div>
            {filteredAllocations.length === 0 ? (
              <EmptyState compact title="No matching assignments" description="Adjust the search term or hall filter." />
            ) : (
              <div className="table-shell">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Hall</th>
                      <th>Seat</th>
                      <th>Row / Col</th>
                      <th>Roll number</th>
                      <th>Student</th>
                      <th>Department</th>
                      <th className="text-right">Sem</th>
                      <th>Group</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredAllocations.map((row) => (
                      <tr key={`${row.hallId}-${row.seatId}`}>
                        <td className="font-mono text-[11.5px] text-mist-300">{row.hallCode}</td>
                        <td className="font-mono text-[12px] font-medium text-violet-300">{row.seatLabel}</td>
                        <td className="text-[11.5px] text-mist-500">
                          {String.fromCharCode(65 + (row.row % 26))} / {row.col + 1}
                        </td>
                        <td className="font-mono text-[12px] text-mist-100">{row.studentRoll}</td>
                        <td className="text-mist-200">{row.studentName}</td>
                        <td className="text-mist-300">{row.department}</td>
                        <td className="text-right text-mist-300">S{row.semester}</td>
                        <td className="text-[11px] text-mist-500">{groupLabel(row.groupKey)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}

      <ConfirmDialog
        open={confirmClear}
        title="Clear this allocation?"
        description="The seating allocation for this examination will be deleted. Students stay registered, but every seat becomes unassigned until you run the engine again."
        confirmLabel="Clear allocation"
        loading={clearing}
        onConfirm={clearAllocation}
        onClose={() => setConfirmClear(false)}
      />
    </div>
  );
}
