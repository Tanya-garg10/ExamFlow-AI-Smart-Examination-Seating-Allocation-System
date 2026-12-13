import { useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Building2,
  CalendarClock,
  ChevronRight,
  FileDown,
  Info,
  Layers,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Upload,
  UserPlus,
  Users,
  Wand2,
  type LucideIcon,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../lib/api';
import { cn, formatDateShort, formatSlot, relativeTime } from '../lib/format';
import { useFetch } from '../lib/useFetch';
import type { DashboardData } from '../lib/types';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  LoadingBlock,
  Select,
  useToast,
} from '../components/ui';

/* Palette: violet family for primary data, emerald/amber for state. */
const VIOLET = '#5B45E0';
const LAVENDER = '#DDD4FF';
const EMERALD = '#10B981';
const AMBER = '#D97706';
const DEPT_COLORS = [VIOLET, '#8B7CF0', '#B8ACF7', EMERALD, AMBER, '#A8A29E'];

const ACTIVITY_ICON: Record<string, LucideIcon> = {
  student: Users,
  exam: CalendarClock,
  hall: Building2,
  allocation: Layers,
  invigilation: ShieldCheck,
  report: FileDown,
  settings: Info,
  demo: Sparkles,
};

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

function ChartTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-white/[0.08] bg-ink-850 px-3 py-2 text-[12px] shadow-[0_12px_32px_-12px_rgba(23,23,28,0.3)]">
      {label ? <p className="mb-1 font-medium text-mist-100">{label}</p> : null}
      {payload.map((entry: any) => (
        <p key={entry.name} className="flex items-center gap-1.5 text-mist-400">
          <span className="inline-block h-2 w-2 rounded-full" style={{ background: entry.color ?? entry.payload?.fill }} />
          {entry.name}: <span className="font-semibold text-mist-100">{entry.value}</span>
        </p>
      ))}
    </div>
  );
}

function Panel({
  title,
  subtitle,
  action,
  children,
  className,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Card className={className}>
      <div className="flex items-start justify-between gap-3 px-5 pt-5">
        <div>
          <h2 className="section-title">{title}</h2>
          {subtitle ? <p className="mt-0.5 text-[12px] text-mist-400">{subtitle}</p> : null}
        </div>
        {action}
      </div>
      {children}
    </Card>
  );
}

function Metric({
  label,
  value,
  detail,
  icon: Icon,
  to,
}: {
  label: string;
  value: number;
  detail: string;
  icon: LucideIcon;
  to: string;
}) {
  return (
    <Link
      to={to}
      className="panel-interactive group flex items-start justify-between gap-3 p-5 focus-visible:outline-violet-500"
    >
      <div className="min-w-0">
        <p className="text-[12.5px] font-medium text-mist-400">{label}</p>
        <p className="mt-2 font-display text-[30px] font-semibold leading-none tracking-tight text-mist-100 tabular-nums">
          {value.toLocaleString()}
        </p>
        <p className="mt-2.5 truncate text-[12px] text-mist-500">{detail}</p>
      </div>
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-lav-100 text-violet-400 transition group-hover:bg-violet-500 group-hover:text-snow">
        <Icon className="h-[18px] w-[18px]" strokeWidth={1.9} />
      </span>
    </Link>
  );
}

function utilTone(percent: number): { bar: string; text: string } {
  if (percent >= 90) return { bar: 'bg-rose-500', text: 'text-rose-400' };
  if (percent >= 70) return { bar: 'bg-amber-400', text: 'text-amber-400' };
  return { bar: 'bg-violet-500', text: 'text-violet-400' };
}

type ExamRow = DashboardData['examStats'][number];

function deriveStatus(exam: ExamRow): { key: string; label: string; tone: 'mint' | 'amber' | 'rose' | 'muted' | 'violet' } {
  if (exam.status === 'completed') return { key: 'completed', label: 'Completed', tone: 'muted' };
  if ((exam.hardViolations ?? 0) > 0) return { key: 'conflict', label: 'Conflicts', tone: 'rose' };
  if (exam.registered === 0) return { key: 'empty', label: 'No students', tone: 'muted' };
  if (exam.hasAllocation && exam.unallocated === 0) return { key: 'allocated', label: 'Allocated', tone: 'mint' };
  if (exam.hasAllocation) return { key: 'partial', label: 'Partially seated', tone: 'amber' };
  return { key: 'pending', label: 'Awaiting seating', tone: 'amber' };
}

export function Dashboard() {
  const { data, loading, error, reload } = useFetch<DashboardData>(() => api.dashboard(), []);
  const [loadingDemo, setLoadingDemo] = useState(false);
  const [search, setSearch] = useState('');
  const [department, setDepartment] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('UPCOMING');
  const [hallView, setHallView] = useState<'seats' | 'percent'>('seats');
  const toast = useToast();
  const navigate = useNavigate();

  async function loadDemo() {
    setLoadingDemo(true);
    try {
      await api.loadDemo();
      toast.push('Demo data loaded. All metrics now reflect the sample records.', 'success');
      await reload(true);
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Could not load demo data', 'error');
    } finally {
      setLoadingDemo(false);
    }
  }

  const exams = data?.examStats ?? [];
  const departments = useMemo(() => [...new Set(exams.map((exam) => exam.department))].sort(), [exams]);
  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return exams
      .filter((exam) => {
        const status = deriveStatus(exam);
        if (statusFilter === 'UPCOMING' && status.key === 'completed') return false;
        if (statusFilter !== 'UPCOMING' && statusFilter !== 'ALL' && status.key !== statusFilter) return false;
        if (department !== 'ALL' && exam.department !== department) return false;
        if (!q) return true;
        return [exam.name, exam.subject, exam.department].some((field) => field.toLowerCase().includes(q));
      })
      .sort((a, b) => `${a.examDate} ${a.startTime}`.localeCompare(`${b.examDate} ${b.startTime}`));
  }, [exams, search, department, statusFilter]);

  /* ----------------------------------------------------------- page header */
  const header = (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="animate-fade-up">
        <nav aria-label="Breadcrumb" className="mb-2 flex items-center gap-1.5 text-[12px] text-mist-500">
          <span>Workspace</span>
          <ChevronRight className="h-3 w-3" />
          <span className="font-medium text-mist-300">Overview</span>
        </nav>
        <h1 className="font-display text-[24px] font-semibold leading-tight tracking-tight text-mist-100">
          {greeting()}, Administrator
        </h1>
        <p className="mt-1 text-[13.5px] text-mist-400">
          Here&apos;s what&apos;s happening across your examination operations.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button icon={<Upload className="h-4 w-4" />} onClick={() => navigate('/students?do=import')}>
          Import Students
        </Button>
        <Button icon={<Wand2 className="h-4 w-4" />} onClick={() => navigate('/allocation')}>
          Generate Seating Plan
        </Button>
        <Button variant="primary" icon={<Plus className="h-4 w-4" />} onClick={() => navigate('/examinations?do=create')}>
          Create Examination
        </Button>
      </div>
    </div>
  );

  if (loading && !data) {
    return (
      <div>
        {header}
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="panel p-5">
              <div className="skeleton h-3 w-24" />
              <div className="skeleton mt-4 h-8 w-20" />
              <div className="skeleton mt-4 h-3 w-32" />
            </div>
          ))}
        </div>
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <Card>
            <LoadingBlock rows={5} label="Loading analytics…" />
          </Card>
          <Card>
            <LoadingBlock rows={5} label="Loading analytics…" />
          </Card>
        </div>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div>
        {header}
        <Card>
          <ErrorState message={error} onRetry={() => reload()} />
        </Card>
      </div>
    );
  }

  if (!data) return null;

  const { stats, totals } = data;
  const demoActive = Object.values(data.demo).some((value) => value > 0);
  const workspaceEmpty = stats.students === 0 && stats.halls === 0 && stats.examinations === 0;
  const activeExams = exams.filter((exam) => exam.status !== 'completed').length;

  const allocatedTotal = exams.reduce((sum, exam) => sum + exam.allocated, 0);
  const unallocatedTotal = exams.reduce((sum, exam) => sum + exam.unallocated, 0);
  const requestTotal = allocatedTotal + unallocatedTotal;
  const allocationPercent = requestTotal === 0 ? 0 : Math.round((allocatedTotal / requestTotal) * 100);
  const allocationData = [
    { name: 'Seated', value: allocatedTotal, fill: VIOLET },
    { name: 'Awaiting seat', value: unallocatedTotal, fill: LAVENDER },
  ];

  const hallData = data.hallUtilisation
    .filter((hall) => hall.isAvailable)
    .map((hall) => ({
      name: hall.code,
      hall: hall.name,
      Occupied: hall.occupied,
      Available: Math.max(0, hall.usable - hall.occupied),
      'Utilisation %': hall.utilizationPercent,
    }));

  const departmentData = data.departments.map((entry, index) => ({
    name: entry.department,
    value: entry.total,
    fill: DEPT_COLORS[index % DEPT_COLORS.length],
  }));

  const actions: Array<{ label: string; hint: string; icon: LucideIcon; to: string }> = [
    { label: 'Add Students', hint: 'Register or bulk import', icon: UserPlus, to: '/students?do=create' },
    { label: 'Create Examination', hint: 'Schedule a new session', icon: CalendarClock, to: '/examinations?do=create' },
    { label: 'Configure Halls', hint: 'Layouts and blocked seats', icon: Building2, to: '/halls' },
    { label: 'Assign Invigilators', hint: 'Plan duty coverage', icon: ShieldCheck, to: '/invigilators' },
    { label: 'Generate Reports', hint: 'Export branded PDFs', icon: FileDown, to: '/reports' },
  ];

  return (
    <div>
      {header}

      {workspaceEmpty ? (
        <Card className="mb-4 border-violet-500/20 bg-lav-50">
          <div className="flex flex-wrap items-center justify-between gap-4 p-5">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-500 text-snow">
                <Sparkles className="h-[18px] w-[18px]" />
              </span>
              <div>
                <p className="text-[14px] font-semibold text-mist-100">Your workspace is empty</p>
                <p className="mt-0.5 max-w-xl text-[12.5px] leading-relaxed text-mist-400">
                  Load a realistic sample dataset (120 students, 3 halls, 6 invigilators, 4 examinations with seating
                  already generated) to see every chart and workflow populated. It can be removed later from Settings.
                </p>
              </div>
            </div>
            <Button variant="primary" loading={loadingDemo} icon={<Sparkles className="h-4 w-4" />} onClick={loadDemo}>
              Load Demo Data
            </Button>
          </div>
        </Card>
      ) : demoActive ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-amber-400/[0.08] px-4 py-2.5">
          <p className="flex items-center gap-2 text-[12.5px] text-amber-400">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
            Sample data is active. Metrics include demo records.
          </p>
          <Link to="/settings" className="text-[12px] font-medium text-amber-400 hover:underline">
            Manage in Settings
          </Link>
        </div>
      ) : (
        <div className="mb-4 flex justify-end">
          <Button size="sm" variant="ghost" loading={loadingDemo} icon={<Sparkles className="h-3.5 w-3.5" />} onClick={loadDemo}>
            Load Demo Data
          </Button>
        </div>
      )}

      {/* A — key metrics */}
      <section aria-label="Key metrics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric
          label="Total Students"
          value={stats.students}
          icon={Users}
          to="/students"
          detail={`${data.departments.length} department${data.departments.length === 1 ? '' : 's'} registered`}
        />
        <Metric
          label="Active Examinations"
          value={activeExams}
          icon={CalendarClock}
          to="/examinations"
          detail={
            totals.examsAwaitingAllocation > 0
              ? `${totals.examsAwaitingAllocation} awaiting seat allocation`
              : `${stats.examinations} scheduled in total`
          }
        />
        <Metric
          label="Examination Halls"
          value={stats.halls}
          icon={Building2}
          to="/halls"
          detail={`${stats.hallsAvailable} available · ${stats.availableSeats.toLocaleString()} usable seats`}
        />
        <Metric
          label="Available Invigilators"
          value={stats.invigilatorsAvailable}
          icon={ShieldCheck}
          to="/invigilators"
          detail={`of ${stats.invigilators} staff · ${stats.dutiesAssigned} duties assigned`}
        />
      </section>

      {/* B — analytics */}
      <section aria-label="Examination analytics" className="mt-4 grid gap-4 lg:grid-cols-2">
        <Panel title="Student allocation" subtitle="Seat requests across all examinations">
          <div className="flex flex-wrap items-center gap-6 px-5 pb-5 pt-4">
            {requestTotal === 0 ? (
              <div className="w-full">
                <EmptyState compact title="No registrations yet" description="Register students to examinations to see allocation progress." />
              </div>
            ) : (
              <>
                <div className="relative h-[168px] w-[168px] shrink-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={allocationData}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={56}
                        outerRadius={80}
                        paddingAngle={allocatedTotal > 0 && unallocatedTotal > 0 ? 3 : 0}
                        stroke="none"
                        startAngle={90}
                        endAngle={-270}
                      >
                        {allocationData.map((entry) => (
                          <Cell key={entry.name} fill={entry.fill} />
                        ))}
                      </Pie>
                      <Tooltip content={<ChartTooltip />} />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                    <span className="font-display text-[26px] font-semibold leading-none text-mist-100">{allocationPercent}%</span>
                    <span className="mt-1 text-[11px] text-mist-500">seated</span>
                  </div>
                </div>
                <ul className="min-w-[160px] flex-1 space-y-3">
                  {allocationData.map((entry) => (
                    <li key={entry.name} className="flex items-center justify-between gap-3 text-[13px]">
                      <span className="flex items-center gap-2 text-mist-300">
                        <span className="h-2.5 w-2.5 rounded-full" style={{ background: entry.fill }} />
                        {entry.name}
                      </span>
                      <span className="font-semibold tabular-nums text-mist-100">{entry.value}</span>
                    </li>
                  ))}
                  <li className="flex items-center justify-between gap-3 border-t border-white/[0.07] pt-3 text-[12px] text-mist-500">
                    <span>Students allocated</span>
                    <span className="font-medium tabular-nums text-mist-300">{stats.allocatedStudents}</span>
                  </li>
                </ul>
              </>
            )}
          </div>
        </Panel>

        <Panel
          title="Occupied vs available seats"
          subtitle="Per hall, across scheduled examinations"
          action={
            <div className="inline-flex rounded-lg bg-white/[0.05] p-0.5" role="tablist" aria-label="Chart view">
              {(
                [
                  ['seats', 'Seats'],
                  ['percent', 'Utilisation %'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  role="tab"
                  aria-selected={hallView === key}
                  onClick={() => setHallView(key)}
                  className={cn(
                    'rounded-md px-2.5 py-1 text-[11.5px] font-medium transition',
                    hallView === key ? 'bg-ink-850 text-mist-100 shadow-sm' : 'text-mist-400 hover:text-mist-100',
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          }
        >
          <div className="h-[216px] px-3 pb-4 pt-4">
            {hallData.length === 0 ? (
              <EmptyState compact title="No halls available" description="Configure a hall to see seat occupancy." />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                {hallView === 'seats' ? (
                  <BarChart data={hallData} barSize={26} margin={{ top: 4, right: 8, left: -18, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(23,23,28,0.07)" vertical={false} />
                    <XAxis dataKey="name" tick={{ fill: '#6B6B78', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: '#6B6B78', fontSize: 11 }} axisLine={false} tickLine={false} allowDecimals={false} />
                    <Tooltip content={<ChartTooltip />} cursor={{ fill: 'rgba(91,69,224,0.06)' }} />
                    <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, color: '#50505C' }} />
                    <Bar dataKey="Occupied" stackId="a" fill={VIOLET} />
                    <Bar dataKey="Available" stackId="a" fill={LAVENDER} radius={[5, 5, 0, 0]} />
                  </BarChart>
                ) : (
                  <BarChart data={hallData} barSize={26} margin={{ top: 4, right: 8, left: -18, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(23,23,28,0.07)" vertical={false} />
                    <XAxis dataKey="name" tick={{ fill: '#6B6B78', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis
                      domain={[0, 100]}
                      unit="%"
                      tick={{ fill: '#6B6B78', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip content={<ChartTooltip />} cursor={{ fill: 'rgba(91,69,224,0.06)' }} />
                    <Bar dataKey="Utilisation %" radius={[5, 5, 0, 0]}>
                      {hallData.map((entry) => (
                        <Cell
                          key={entry.name}
                          fill={entry['Utilisation %'] >= 90 ? '#E11D48' : entry['Utilisation %'] >= 70 ? AMBER : VIOLET}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                )}
              </ResponsiveContainer>
            )}
          </div>
        </Panel>

        <Panel
          title="Hall utilisation"
          subtitle={`Overall ${stats.utilizationPercent}% of ${stats.availableSeats.toLocaleString()} usable seats in use`}
          action={
            <Link to="/seating" className="inline-flex items-center gap-1 text-[12px] font-medium text-violet-400 hover:underline">
              Seating charts <ArrowUpRight className="h-3 w-3" />
            </Link>
          }
        >
          <ul className="space-y-4 px-5 pb-5 pt-4">
            {data.hallUtilisation.length === 0 ? (
              <li>
                <EmptyState compact title="No halls configured" description="Add a hall to track capacity." />
              </li>
            ) : (
              data.hallUtilisation.map((hall) => {
                const tone = utilTone(hall.utilizationPercent);
                return (
                  <li key={hall.id}>
                    <div className="mb-1.5 flex items-center justify-between gap-3 text-[12.5px]">
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="truncate font-medium text-mist-100">{hall.name}</span>
                        {!hall.isAvailable ? <Badge tone="muted">Unavailable</Badge> : null}
                      </span>
                      <span className="shrink-0 tabular-nums text-mist-400">
                        {hall.occupied}/{hall.usable} ·{' '}
                        <span className={cn('font-semibold', tone.text)}>{hall.utilizationPercent}%</span>
                      </span>
                    </div>
                    <div
                      className="h-2 w-full overflow-hidden rounded-full bg-white/[0.07]"
                      role="progressbar"
                      aria-valuenow={hall.utilizationPercent}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label={`${hall.name} utilisation`}
                    >
                      <div
                        className={cn('h-full rounded-full transition-all duration-700', tone.bar)}
                        style={{ width: `${Math.min(100, hall.utilizationPercent)}%` }}
                      />
                    </div>
                  </li>
                );
              })
            )}
          </ul>
        </Panel>

        <Panel
          title="Students by department"
          subtitle={`${stats.students} registered students`}
          action={
            <Link to="/students" className="inline-flex items-center gap-1 text-[12px] font-medium text-violet-400 hover:underline">
              View all <ArrowUpRight className="h-3 w-3" />
            </Link>
          }
        >
          <div className="flex flex-wrap items-center gap-6 px-5 pb-5 pt-4">
            {departmentData.length === 0 ? (
              <div className="w-full">
                <EmptyState compact title="No students yet" description="Import a CSV to see department distribution." />
              </div>
            ) : (
              <>
                <div className="h-[168px] w-[168px] shrink-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={departmentData}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={50}
                        outerRadius={80}
                        paddingAngle={2}
                        stroke="none"
                      >
                        {departmentData.map((entry) => (
                          <Cell key={entry.name} fill={entry.fill} />
                        ))}
                      </Pie>
                      <Tooltip content={<ChartTooltip />} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <ul className="min-w-[180px] flex-1 space-y-2.5">
                  {departmentData.map((entry) => (
                    <li key={entry.name} className="flex items-center justify-between gap-3 text-[13px]">
                      <span className="flex min-w-0 items-center gap-2 text-mist-300">
                        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: entry.fill }} />
                        <span className="truncate">{entry.name}</span>
                      </span>
                      <span className="shrink-0 tabular-nums text-mist-100">
                        <span className="font-semibold">{entry.value}</span>
                        <span className="ml-1.5 text-[11.5px] text-mist-500">
                          {stats.students ? Math.round((entry.value / stats.students) * 100) : 0}%
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </Panel>
      </section>

      {/* C — upcoming examinations */}
      <section aria-label="Upcoming examinations" className="mt-4">
        <Panel
          title="Upcoming examinations"
          subtitle={`${rows.length} of ${exams.length} examination${exams.length === 1 ? '' : 's'}`}
          action={
            <Link to="/examinations" className="inline-flex items-center gap-1 text-[12px] font-medium text-violet-400 hover:underline">
              Manage <ArrowUpRight className="h-3 w-3" />
            </Link>
          }
        >
          <div className="flex flex-wrap items-center gap-2 px-5 pb-3 pt-4">
            <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-mist-500" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search examination, subject…"
                className="pl-9"
                aria-label="Search examinations"
              />
            </div>
            <Select
              value={department}
              onChange={(event) => setDepartment(event.target.value)}
              className="!w-auto min-w-[170px]"
              aria-label="Filter by department"
            >
              <option value="ALL">All departments</option>
              {departments.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </Select>
            <Select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              className="!w-auto min-w-[170px]"
              aria-label="Filter by status"
            >
              <option value="UPCOMING">Upcoming (not completed)</option>
              <option value="ALL">All statuses</option>
              <option value="allocated">Allocated</option>
              <option value="pending">Awaiting seating</option>
              <option value="partial">Partially seated</option>
              <option value="conflict">Conflicts</option>
              <option value="completed">Completed</option>
            </Select>
            {search || department !== 'ALL' || statusFilter !== 'UPCOMING' ? (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setSearch('');
                  setDepartment('ALL');
                  setStatusFilter('UPCOMING');
                }}
              >
                Reset
              </Button>
            ) : null}
          </div>

          {rows.length === 0 ? (
            <EmptyState
              compact
              icon={<CalendarClock className="h-5 w-5" />}
              title={exams.length === 0 ? 'No examinations scheduled' : 'No examinations match your filters'}
              description={
                exams.length === 0
                  ? 'Create an examination to start planning seating.'
                  : 'Try a different search term or reset the filters.'
              }
              action={
                exams.length === 0 ? (
                  <Button size="sm" variant="primary" onClick={() => navigate('/examinations?do=create')}>
                    Create Examination
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="table-shell pb-2">
              <table className="data-table min-w-[900px]">
                <thead>
                  <tr>
                    <th className="pl-5">Examination</th>
                    <th>Subject</th>
                    <th>Department</th>
                    <th>Date</th>
                    <th>Time</th>
                    <th className="text-right">Registered</th>
                    <th>Status</th>
                    <th className="pr-5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(0, 10).map((exam) => {
                    const status = deriveStatus(exam);
                    const ready = exam.hasAllocation;
                    return (
                      <tr key={exam.id}>
                        <td className="pl-5 font-medium text-mist-100">{exam.name}</td>
                        <td className="text-mist-300">{exam.subject}</td>
                        <td className="text-mist-300">
                          {exam.department}
                          {exam.semester ? <span className="text-mist-500"> · S{exam.semester}</span> : null}
                        </td>
                        <td className="whitespace-nowrap">{formatDateShort(exam.examDate)}</td>
                        <td className="whitespace-nowrap text-mist-300">{formatSlot(exam.startTime, exam.endTime)}</td>
                        <td className="text-right tabular-nums">{exam.registered}</td>
                        <td>
                          <Badge tone={status.tone}>{status.label}</Badge>
                        </td>
                        <td className="pr-5 text-right">
                          <Button
                            size="sm"
                            onClick={() => navigate(ready ? '/seating' : `/allocation?exam=${exam.id}`)}
                            aria-label={`${ready ? 'View seating for' : 'Allocate seats for'} ${exam.name}`}
                          >
                            {ready ? 'View seating' : 'Allocate'}
                            <ArrowRight className="h-3 w-3" />
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </section>

      {/* D + E — activity, attention and quick actions */}
      <section className="mt-4 grid gap-4 lg:grid-cols-3">
        <Panel title="Recent activity" subtitle="Latest administrative events" className="lg:col-span-2">
          <div className="px-5 pb-5 pt-4">
            {data.activities.length === 0 ? (
              <EmptyState compact icon={<Activity className="h-5 w-5" />} title="No activity yet" description="Actions you take will appear here." />
            ) : (
              <ul className="relative space-y-4 before:absolute before:bottom-3 before:left-[15px] before:top-3 before:w-px before:bg-white/[0.08]">
                {data.activities.slice(0, 7).map((activity) => {
                  const Icon = ACTIVITY_ICON[activity.kind] ?? Info;
                  return (
                    <li key={activity.id} className="relative flex items-start gap-3">
                      <span className="relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/[0.08] bg-ink-850 text-violet-400">
                        <Icon className="h-3.5 w-3.5" />
                      </span>
                      <div className="min-w-0 flex-1 pt-1">
                        <p className="text-[13px] leading-snug text-mist-200">{activity.message}</p>
                        <p className="mt-0.5 text-[11.5px] text-mist-500">{relativeTime(activity.createdAt)}</p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </Panel>

        <Panel title="Needs attention" subtitle="Live readiness checks">
          <div className="space-y-2.5 px-5 pb-5 pt-4">
            {[
              { label: 'Awaiting seat allocation', value: totals.examsAwaitingAllocation, warn: 'amber' as const },
              { label: 'With unseated students', value: totals.examsWithUnallocated, warn: 'rose' as const },
              { label: 'Short of invigilators', value: totals.examsUnderstaffed, warn: 'amber' as const },
              { label: 'Allocation conflicts', value: stats.conflicts, warn: 'rose' as const },
            ].map((item) => (
              <div key={item.label} className="flex items-center justify-between gap-3 rounded-xl bg-white/[0.035] px-3.5 py-2.5">
                <span className="flex items-center gap-2 text-[12.5px] text-mist-300">
                  {item.value > 0 ? <AlertTriangle className={cn('h-3.5 w-3.5', item.warn === 'rose' ? 'text-rose-400' : 'text-amber-400')} /> : null}
                  {item.label}
                </span>
                <Badge tone={item.value > 0 ? item.warn : 'mint'}>{item.value > 0 ? item.value : 'Clear'}</Badge>
              </div>
            ))}
            <Link to="/assistant" className="block pt-1">
              <Button className="w-full" icon={<Sparkles className="h-4 w-4" />}>
                Ask AI Assistant
              </Button>
            </Link>
          </div>
        </Panel>
      </section>

      <section aria-label="Quick actions" className="mt-4">
        <h2 className="section-title mb-3">Quick actions</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {actions.map((action) => {
            const Icon = action.icon;
            return (
              <Link
                key={action.label}
                to={action.to}
                className="panel-interactive group flex items-center gap-3 p-4"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-lav-100 text-violet-400 transition group-hover:bg-violet-500 group-hover:text-snow">
                  <Icon className="h-[18px] w-[18px]" strokeWidth={1.9} />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[13.5px] font-semibold text-mist-100">{action.label}</span>
                  <span className="block truncate text-[11.5px] text-mist-500">{action.hint}</span>
                </span>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
