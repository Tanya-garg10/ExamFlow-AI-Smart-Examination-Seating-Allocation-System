import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Armchair,
  Download,
  Filter,
  Grid3x3,
  MapPin,
  Printer,
  Search,
  ShieldOff,
  UserRound,
  Users,
  X,
} from 'lucide-react';
import { api, downloadPdf } from '../lib/api';
import { cn, formatDate, formatSlot } from '../lib/format';
import { useFetch } from '../lib/useFetch';
import type { Examination, SeatingChartResponse } from '../lib/types';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  ErrorState,
  Input,
  LoadingBlock,
  PageHeader,
  Select,
  useToast,
} from '../components/ui';

function departmentCode(department: string): string {
  const words = department.split(/[\s-]+/).filter(Boolean);
  if (words.length === 1) return department.slice(0, 3).toUpperCase();
  return words.map((word) => word[0]).join('').slice(0, 3).toUpperCase();
}

export function SeatingCharts() {
  const exams = useFetch<{ examinations: Examination[]; total: number }>(() => api.exams(), []);
  const [params, setParams] = useSearchParams();
  const [examId, setExamId] = useState(params.get('exam') ?? '');
  const [hallId, setHallId] = useState(params.get('hall') ?? '');
  const [search, setSearch] = useState('');
  const [department, setDepartment] = useState('ALL');
  const [selectedSeat, setSelectedSeat] = useState<SeatingChartResponse['seats'][number] | null>(null);
  const toast = useToast();

  const examList = exams.data?.examinations ?? [];

  useEffect(() => {
    if (!examId && examList.length > 0) setExamId(examList[0].id);
  }, [examList, examId]);

  const examDetail = useFetch<any>(() => (examId ? api.exam(examId) : Promise.resolve(null)), [examId]);

  useEffect(() => {
    const halls = examDetail.data?.halls ?? [];
    if (halls.length === 0) {
      setHallId('');
      return;
    }
    if (!halls.some((hall: any) => hall.id === hallId)) setHallId(halls[0].id);
  }, [examDetail.data]);

  const seating = useFetch<SeatingChartResponse | null>(
    () => (examId && hallId ? api.seating(examId, hallId) : Promise.resolve(null)),
    [examId, hallId],
  );

  const chart = seating.data;
  const halls: any[] = examDetail.data?.halls ?? [];

  const departments = useMemo(() => {
    const set = new Set<string>();
    (chart?.seats ?? []).forEach((seat) => {
      if (seat.student) set.add(seat.student.department);
    });
    return [...set].sort();
  }, [chart]);

  const term = search.trim().toLowerCase();
  const matches = (seat: SeatingChartResponse['seats'][number]) => {
    if (!seat.student) return false;
    if (department !== 'ALL' && seat.student.department !== department) return false;
    if (!term) return true;
    return (
      seat.student.rollNumber.toLowerCase().includes(term) ||
      seat.student.fullName.toLowerCase().includes(term) ||
      seat.label.toLowerCase().includes(term)
    );
  };

  const matchCount = (chart?.seats ?? []).filter(matches).length;
  const activeFilter = department !== 'ALL' || term.length > 0;

  function selectExam(id: string) {
    setExamId(id);
    setHallId('');
    setParams({ exam: id }, { replace: true });
  }

  function selectHall(id: string) {
    setHallId(id);
    setParams({ exam: examId, hall: id }, { replace: true });
  }

  if (exams.loading && !exams.data) {
    return (
      <div>
        <PageHeader eyebrow="Visualisation" title="Seating charts" />
        <Card>
          <LoadingBlock rows={6} label="Loading examinations…" />
        </Card>
      </div>
    );
  }

  return (
    <div>
      <div className="no-print">
        <PageHeader
          eyebrow="Visualisation"
          title="Seating charts"
          subtitle="A live map of every seat in the hall: occupied, empty and blocked. Search a roll number, filter by department, print the chart or export it as a PDF."
          actions={
            <>
              <Select value={examId} onChange={(event) => selectExam(event.target.value)} className="w-auto min-w-[240px]" aria-label="Select examination">
                {examList.map((exam) => (
                  <option key={exam.id} value={exam.id}>
                    {exam.name}
                  </option>
                ))}
              </Select>
              {halls.length > 0 ? (
                <Select value={hallId} onChange={(event) => selectHall(event.target.value)} className="w-auto min-w-[180px]" aria-label="Select hall">
                  {halls.map((hall: any) => (
                    <option key={hall.id} value={hall.id}>
                      {hall.name} ({hall.code})
                    </option>
                  ))}
                </Select>
              ) : null}
              <Button
                icon={<Printer className="h-4 w-4" />}
                onClick={() => window.print()}
                disabled={!chart}
              >
                Print
              </Button>
              <Button
                variant="primary"
                icon={<Download className="h-4 w-4" />}
                disabled={!chart}
                onClick={() => {
                  downloadPdf('hall-seating', { examId, hallId });
                  toast.push('Generating the hall seating PDF…', 'info');
                }}
              >
                PDF
              </Button>
            </>
          }
        />
      </div>

      {examList.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Grid3x3 className="h-5 w-5" />}
            title="No examinations to visualise"
            description="Create an examination, assign halls and generate an allocation to see the seating chart."
          />
        </Card>
      ) : halls.length === 0 ? (
        <Card>
          <EmptyState
            icon={<MapPin className="h-5 w-5" />}
            title="No halls assigned"
            description="This examination has no hall assigned yet. Edit the examination to add one, then generate the allocation."
          />
        </Card>
      ) : seating.loading && !chart ? (
        <Card>
          <LoadingBlock rows={6} label="Rendering seat map…" />
        </Card>
      ) : seating.error ? (
        <Card>
          <ErrorState message={seating.error} onRetry={() => seating.reload()} />
        </Card>
      ) : !chart ? (
        <Card>
          <EmptyState title="Select a hall" description="Choose an examination and hall to view the layout." />
        </Card>
      ) : (
        <div className="print-area space-y-4">
          <Card className="no-print p-4">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[220px] flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-mist-500" />
                <Input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search roll number, student name or seat…"
                  className="pl-9"
                  aria-label="Search students"
                />
              </div>
              <Select value={department} onChange={(event) => setDepartment(event.target.value)} className="w-auto min-w-[170px]" aria-label="Filter by department">
                <option value="ALL">All departments</option>
                {departments.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </Select>
              {activeFilter ? (
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<X className="h-3.5 w-3.5" />}
                  onClick={() => {
                    setSearch('');
                    setDepartment('ALL');
                  }}
                >
                  Clear ({matchCount})
                </Button>
              ) : null}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-3 text-[11px] text-mist-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm border border-violet-400/60 bg-violet-500/40" /> Occupied
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm border border-white/15 bg-white/[0.04]" /> Empty
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm border border-rose-500/40 bg-rose-500/15" /> Blocked
              </span>
              <span className="ml-auto inline-flex items-center gap-1.5 text-mist-500">
                <Filter className="h-3 w-3" /> {matchCount} match(es)
              </span>
            </div>
          </Card>

          <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
            <Card className="p-4">
              <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-[13.5px] font-semibold text-mist-100">
                    {chart.hall.name} <span className="font-mono text-[11px] text-violet-400">{chart.hall.code}</span>
                  </p>
                  <p className="mt-0.5 text-[11.5px] text-mist-400">
                    {chart.examination.name} · {formatDate(chart.examination.examDate)} ·{' '}
                    {formatSlot(chart.examination.startTime, chart.examination.endTime)}
                    {chart.hall.building ? ` · ${chart.hall.building}` : ''}
                  </p>
                </div>
                <div className="flex gap-1.5">
                  <Badge tone="violet">{chart.stats.occupied} seated</Badge>
                  <Badge tone="muted">{chart.stats.free} free</Badge>
                  <Badge tone="rose">{chart.stats.blocked} blocked</Badge>
                </div>
              </div>

              <div className="overflow-x-auto pb-1">
                <div className="min-w-max">
                  <div className="mb-1.5 flex gap-1.5 pl-6">
                    {Array.from({ length: chart.hall.columns }).map((_, col) => (
                      <span key={col} className="w-[86px] text-center text-[10px] font-medium text-mist-500">
                        {col + 1}
                      </span>
                    ))}
                  </div>
                  {Array.from({ length: chart.hall.rows }).map((_, row) => (
                    <div key={row} className="mb-1.5 flex items-start gap-1.5">
                      <span className="w-4 pt-2 text-right text-[10px] font-medium text-mist-500">
                        {String.fromCharCode(65 + (row % 26))}
                      </span>
                      {Array.from({ length: chart.hall.columns }).map((_, col) => {
                        const seat = chart.seats.find((item) => item.row === row && item.col === col);
                        if (!seat) {
                          return (
                            <div
                              key={col}
                              className="h-[68px] w-[86px] rounded-lg border border-dashed border-white/[0.06] bg-white/[0.01]"
                            />
                          );
                        }
                        const isMatch = matches(seat);
                        const dimmed = activeFilter && !isMatch;
                        return (
                          <button
                            key={seat.id}
                            onClick={() => setSelectedSeat(seat)}
                            className={cn(
                              'group relative flex h-[68px] w-[86px] flex-col justify-between rounded-lg border p-1.5 text-left transition duration-150',
                              seat.blocked
                                ? 'cursor-not-allowed border-rose-500/25 bg-rose-500/[0.07]'
                                : seat.occupied
                                  ? 'border-violet-500/35 bg-violet-500/[0.12] hover:border-violet-400/70 hover:bg-violet-500/[0.2]'
                                  : 'border-white/[0.08] bg-white/[0.02] hover:border-white/20',
                              isMatch && 'ring-2 ring-cyan-400/70',
                              dimmed && 'opacity-30',
                            )}
                            aria-label={seat.blocked ? `${seat.label} blocked` : `${seat.label}${seat.student ? ` occupied by ${seat.student.rollNumber}` : ' empty'}`}
                          >
                            <span className="flex w-full items-center justify-between">
                              <span className="font-mono text-[9px] text-mist-500">{seat.label}</span>
                              {seat.blocked ? (
                                <ShieldOff className="h-2.5 w-2.5 text-rose-400" />
                              ) : seat.student ? (
                                <span className="text-[8px] font-semibold uppercase tracking-wide text-violet-300">
                                  {departmentCode(seat.student.department)}
                                </span>
                              ) : null}
                            </span>
                            {seat.blocked ? (
                              <span className="w-full text-center text-[9px] font-medium uppercase tracking-wide text-rose-400/80">
                                blocked
                              </span>
                            ) : seat.student ? (
                              <span className="w-full">
                                <span className="block truncate font-mono text-[10px] font-semibold text-mist-100">
                                  {seat.student.rollNumber}
                                </span>
                                <span className="mt-0.5 block truncate text-[9px] leading-tight text-mist-400">
                                  {seat.student.fullName}
                                </span>
                              </span>
                            ) : (
                              <span className="w-full text-center text-[9px] uppercase tracking-wide text-mist-500">empty</span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2 border-t border-white/[0.06] pt-3 sm:grid-cols-4">
                {[
                  { label: 'Total seats', value: chart.stats.total },
                  { label: 'Usable', value: chart.stats.usable },
                  { label: 'Occupied', value: chart.stats.occupied },
                  { label: 'Utilisation', value: `${chart.stats.utilizationPercent}%` },
                ].map((item) => (
                  <div key={item.label}>
                    <p className="text-[10px] uppercase tracking-wide text-mist-500">{item.label}</p>
                    <p className="font-display text-[15px] font-semibold text-mist-100">{item.value}</p>
                  </div>
                ))}
              </div>
            </Card>

            <div className="no-print space-y-4">
              <Card>
                <CardHeader
                  title={selectedSeat ? `Seat ${selectedSeat.label}` : 'Seat inspector'}
                  subtitle={selectedSeat ? 'Click another seat to inspect it' : 'Select any seat in the chart'}
                  icon={<Armchair className="h-4 w-4" />}
                  action={
                    selectedSeat ? (
                      <button
                        onClick={() => setSelectedSeat(null)}
                        className="rounded-lg p-1 text-mist-500 hover:bg-white/[0.06] hover:text-mist-100"
                        aria-label="Clear selection"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    ) : null
                  }
                />
                <div className="px-5 pb-5 pt-3">
                  {!selectedSeat ? (
                    <p className="text-[11.5px] leading-relaxed text-mist-400">
                      Pick a seat to see the student assigned to it, or confirm that it is empty or blocked.
                    </p>
                  ) : selectedSeat.blocked ? (
                    <div className="rounded-xl border border-rose-500/25 bg-rose-500/[0.07] p-3">
                      <p className="text-[12px] font-medium text-rose-400">Blocked seat</p>
                      <p className="mt-1 text-[11px] leading-relaxed text-mist-400">
                        This seat is out of service and can never be allocated by the engine.
                      </p>
                    </div>
                  ) : selectedSeat.student ? (
                    <div className="space-y-2.5">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-9 w-9 items-center justify-center rounded-full border border-violet-500/25 bg-violet-500/10 font-display text-[11px] font-semibold text-violet-300">
                          {selectedSeat.student.fullName
                            .split(' ')
                            .slice(0, 2)
                            .map((part) => part[0])
                            .join('')}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-[12.5px] font-medium text-mist-100">{selectedSeat.student.fullName}</p>
                          <p className="font-mono text-[11px] text-mist-400">{selectedSeat.student.rollNumber}</p>
                        </div>
                      </div>
                      <dl className="grid grid-cols-2 gap-2">
                        <div>
                          <dt className="text-[10px] uppercase tracking-wide text-mist-500">Department</dt>
                          <dd className="text-[11.5px] text-mist-200">{selectedSeat.student.department}</dd>
                        </div>
                        <div>
                          <dt className="text-[10px] uppercase tracking-wide text-mist-500">Semester</dt>
                          <dd className="text-[11.5px] text-mist-200">Semester {selectedSeat.student.semester}</dd>
                        </div>
                        <div>
                          <dt className="text-[10px] uppercase tracking-wide text-mist-500">Seat</dt>
                          <dd className="font-mono text-[11.5px] text-violet-300">{selectedSeat.label}</dd>
                        </div>
                        <div>
                          <dt className="text-[10px] uppercase tracking-wide text-mist-500">Position</dt>
                          <dd className="text-[11.5px] text-mist-200">
                            Row {String.fromCharCode(65 + (selectedSeat.row % 26))} · Col {selectedSeat.col + 1}
                          </dd>
                        </div>
                      </dl>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-3">
                      <p className="text-[12px] font-medium text-mist-200">Empty seat</p>
                      <p className="mt-1 text-[11px] leading-relaxed text-mist-400">
                        No candidate is seated here. It stays available if the allocation is regenerated with more
                        students.
                      </p>
                    </div>
                  )}
                </div>
              </Card>

              <Card>
                <CardHeader
                  title="Allocated students"
                  subtitle={`${matchCount} shown in this hall`}
                  icon={<Users className="h-4 w-4" />}
                />
                <div className="max-h-[320px] overflow-y-auto px-3 pb-4 pt-2">
                  {(chart.seats ?? [])
                    .filter((seat) => seat.student && (!activeFilter || matches(seat)))
                    .map((seat) => (
                      <button
                        key={seat.id}
                        onClick={() => setSelectedSeat(seat)}
                        className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left transition hover:bg-white/[0.04]"
                      >
                        <span className="w-8 shrink-0 rounded border border-white/[0.08] bg-white/[0.03] py-0.5 text-center font-mono text-[9.5px] text-violet-300">
                          {seat.label}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[11.5px] text-mist-200">{seat.student!.fullName}</span>
                          <span className="block truncate font-mono text-[10px] text-mist-500">
                            {seat.student!.rollNumber}
                          </span>
                        </span>
                        <UserRound className="h-3 w-3 shrink-0 text-mist-500" />
                      </button>
                    ))}
                  {matchCount === 0 ? (
                    <p className="px-2 py-4 text-center text-[11.5px] text-mist-500">No allocated students match the filter.</p>
                  ) : null}
                </div>
              </Card>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
