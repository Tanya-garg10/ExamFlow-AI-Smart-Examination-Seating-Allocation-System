import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  Armchair,
  ArrowUpRight,
  Building2,
  CalendarClock,
  CheckCircle2,
  Gauge,
  Info,
  Layers,
  Loader2,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../lib/api';
import { cn, formatDate, formatSlot, relativeTime } from '../lib/format';
import { useFetch } from '../lib/useFetch';
import type { DashboardData } from '../lib/types';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  ErrorState,
  LoadingBlock,
  PageHeader,
  ProgressBar,
  StatCard,
  useToast,
} from '../components/ui';
import { useState } from 'react';

const CHART_COLORS = ['#7C5CFF', '#22D3EE', '#34D399', '#FBBF24', '#FB7185'];

const ACTIVITY_ICON: Record<string, typeof Activity> = {
  student: Users,
  exam: CalendarClock,
  hall: Building2,
  allocation: Layers,
  invigilation: ShieldCheck,
  report: ArrowUpRight,
  settings: Info,
  demo: Sparkles,
};

function ChartTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-white/10 bg-ink-900/95 px-3 py-2 text-[11.5px] shadow-xl">
      {label ? <p className="mb-1 font-medium text-mist-200">{label}</p> : null}
      {payload.map((entry: any) => (
        <p key={entry.name} className="text-mist-400">
          <span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full" style={{ background: entry.color }} />
          {entry.name}: <span className="font-medium text-mist-100">{entry.value}</span>
        </p>
      ))}
    </div>
  );
}

export function Dashboard() {
  const { data, loading, error, reload, setData } = useFetch<DashboardData>(() => api.dashboard(), []);
  const [loadingDemo, setLoadingDemo] = useState(false);
  const toast = useToast();

  async function loadDemo() {
    setLoadingDemo(true);
    try {
      await api.loadDemo();
      toast.push('Demo dataset loaded — 120 students, 3 halls, 6 invigilators and 4 examinations.', 'success');
      await reload(true);
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Could not load demo data', 'error');
    } finally {
      setLoadingDemo(false);
    }
  }

  if (loading && !data) {
    return (
      <div>
        <PageHeader eyebrow="Command centre" title="Examination overview" />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, index) => (
            <div key={index} className="panel p-4">
              <div className="skeleton h-3 w-20" />
              <div className="skeleton mt-3 h-7 w-16" />
              <div className="skeleton mt-3 h-2.5 w-24" />
            </div>
          ))}
        </div>
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <Card>
            <LoadingBlock rows={5} label="Loading hall utilisation…" />
          </Card>
          <Card>
            <LoadingBlock rows={5} label="Loading department mix…" />
          </Card>
        </div>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div>
        <PageHeader eyebrow="Command centre" title="Examination overview" />
        <Card>
          <ErrorState message={error} onRetry={() => reload()} />
        </Card>
      </div>
    );
  }

  if (!data) return null;

  const { stats } = data;
  const empty = stats.students === 0 && stats.halls === 0 && stats.examinations === 0;
  const departmentData = data.departments.map((entry) => ({ name: entry.department, value: entry.total }));
  const hallData = data.hallUtilisation.map((hall) => ({
    name: hall.code,
    hall: hall.name,
    occupied: hall.occupied,
    free: Math.max(0, hall.usable - hall.occupied),
    usable: hall.usable,
  }));

  if (empty) {
    return (
      <div>
        <PageHeader
          eyebrow="Command centre"
          title="Welcome to ExamFlow AI"
          subtitle="Intelligent Planning. Conflict-Free Seating. Smarter Examinations."
        />
        <Card className="overflow-hidden">
          <div className="border-b border-white/[0.06] px-6 py-8">
            <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-violet-500/25 bg-violet-500/10">
              <Sparkles className="h-5 w-5 text-violet-400" />
            </div>
            <h2 className="font-display text-xl font-semibold tracking-tight text-mist-100">
              Your examination workspace is ready
            </h2>
            <p className="mt-2 max-w-2xl text-[13px] leading-relaxed text-mist-400">
              ExamFlow AI turns manual seating planning into a deterministic, validated process. Start from scratch or
              load a realistic dataset to explore every module immediately.
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              <Button variant="primary" loading={loadingDemo} icon={<Sparkles className="h-4 w-4" />} onClick={loadDemo}>
                Load demo dataset
              </Button>
              <Link to="/students">
                <Button icon={<Plus className="h-4 w-4" />}>Import students</Button>
              </Link>
              <Link to="/halls">
                <Button icon={<Building2 className="h-4 w-4" />}>Create a hall</Button>
              </Link>
            </div>
          </div>
          <div className="grid gap-px bg-white/[0.04] sm:grid-cols-3">
            {[
              { step: '01', title: 'Register students', body: 'Add records manually or bulk-import a CSV with duplicate detection.' },
              { step: '02', title: 'Plan examinations', body: 'Configure halls, time slots and separation rules with conflict checks.' },
              { step: '03', title: 'Allocate & publish', body: 'Run the engine, review the validation report, export PDF seating charts.' },
            ].map((item) => (
              <div key={item.step} className="bg-ink-850 px-6 py-5">
                <p className="font-mono text-[11px] text-violet-400">{item.step}</p>
                <p className="mt-1.5 text-[13px] font-semibold text-mist-100">{item.title}</p>
                <p className="mt-1 text-[12px] leading-relaxed text-mist-400">{item.body}</p>
              </div>
            ))}
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Command centre"
        title="Examination overview"
        subtitle="Every figure below is computed live from the records in your database — no placeholders."
        actions={
          <>
            {Object.values(data.demo).some((value) => value > 0) ? (
              <Badge tone="amber">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-400" /> Demo data active
              </Badge>
            ) : null}
            <Link to="/examinations">
              <Button variant="primary" icon={<Plus className="h-4 w-4" />}>
                New examination
              </Button>
            </Link>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Registered students" value={stats.students} icon={<Users className="h-3.5 w-3.5" />} hint={`${data.departments.length} department(s)`} />
        <StatCard label="Examinations" value={stats.examinations} icon={<CalendarClock className="h-3.5 w-3.5" />} tone="cyan" hint={`${data.totals.registeredAcrossExams} seat request(s)`} />
        <StatCard
          label="Examination halls"
          value={stats.hallsAvailable}
          icon={<Building2 className="h-3.5 w-3.5" />}
          tone="mint"
          hint={`${stats.halls} configured · ${stats.blockedSeats} blocked seat(s)`}
        />
        <StatCard
          label="Invigilators"
          value={stats.invigilators}
          icon={<ShieldCheck className="h-3.5 w-3.5" />}
          tone="amber"
          hint={`${stats.invigilatorsAvailable} available · ${stats.dutiesAssigned} duty assignment(s)`}
        />
        <StatCard
          label="Allocated students"
          value={stats.allocatedStudents}
          icon={<UserCheck className="h-3.5 w-3.5" />}
          hint={`${stats.allocationRecords} seat record(s)`}
        />
        <StatCard label="Available seats" value={stats.availableSeats} icon={<Armchair className="h-3.5 w-3.5" />} tone="cyan" hint={`${stats.totalSeats} physical seat(s) in usable halls`} />
        <StatCard
          label="Seat utilisation"
          value={`${stats.utilizationPercent}%`}
          icon={<Gauge className="h-3.5 w-3.5" />}
          tone="violet"
          footer={<ProgressBar value={stats.utilizationPercent} />}
          hint="Allocated seat records ÷ usable seats"
        />
        <StatCard
          label="Allocation conflicts"
          value={stats.conflicts}
          icon={<ShieldAlert className="h-3.5 w-3.5" />}
          tone={stats.conflicts === 0 ? 'mint' : 'rose'}
          hint={stats.conflicts === 0 ? 'Verified by the engine validation pass' : 'Regenerate the affected allocations'}
          footer={
            <span className={cn('inline-flex items-center gap-1.5 text-[11px]', stats.conflicts === 0 ? 'text-mint-400' : 'text-rose-400')}>
              {stats.conflicts === 0 ? <CheckCircle2 className="h-3 w-3" /> : <AlertTriangle className="h-3 w-3" />}
              {stats.conflicts === 0 ? 'No hard violations' : 'Hard violations present'}
            </span>
          }
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title="Hall utilisation"
            subtitle="Occupied versus free seats in every usable hall, across all examinations"
            icon={<Layers className="h-4 w-4" />}
            action={<Link to="/seating"><Button size="sm" variant="ghost">Seating charts</Button></Link>}
          />
          <div className="h-[248px] px-2 pb-4 pt-5">
            {hallData.length === 0 ? (
              <EmptyState compact title="No halls yet" description="Create a hall to start planning seating." />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={hallData} barSize={22} margin={{ top: 4, right: 12, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                  <XAxis dataKey="name" tick={{ fill: '#8A93A8', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: '#8A93A8', fontSize: 11 }} axisLine={false} tickLine={false} allowDecimals={false} />
                  <Tooltip content={<ChartTooltip />} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
                  <Bar dataKey="occupied" name="Occupied" stackId="a" fill="#7C5CFF" radius={[0, 0, 0, 0]} />
                  <Bar dataKey="free" name="Free" stackId="a" fill="rgba(34,211,238,0.28)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>

        <Card>
          <CardHeader title="Department mix" subtitle="Registered students per department" icon={<Users className="h-4 w-4" />} />
          <div className="flex h-[248px] items-center justify-center px-3 pb-4">
            {departmentData.length === 0 ? (
              <EmptyState compact title="No students yet" description="Import a CSV to populate the register." />
            ) : (
              <div className="flex w-full items-center gap-2">
                <div className="h-[180px] w-[150px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={departmentData} dataKey="value" nameKey="name" innerRadius={44} outerRadius={68} paddingAngle={3} stroke="none">
                        {departmentData.map((entry, index) => (
                          <Cell key={entry.name} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip content={<ChartTooltip />} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <ul className="flex-1 space-y-2">
                  {departmentData.map((entry, index) => (
                    <li key={entry.name} className="flex items-center justify-between gap-2 text-[11.5px]">
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ background: CHART_COLORS[index % CHART_COLORS.length] }}
                        />
                        <span className="truncate text-mist-300">{entry.name}</span>
                      </span>
                      <span className="font-medium text-mist-100">{entry.value}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title="Upcoming examinations"
            subtitle="Next sessions on the calendar, with live seat coverage"
            icon={<CalendarClock className="h-4 w-4" />}
            action={<Link to="/examinations"><Button size="sm" variant="ghost">Manage</Button></Link>}
          />
          <div className="px-5 pb-5 pt-3">
            {data.upcoming.length === 0 ? (
              <EmptyState
                compact
                icon={<CalendarClock className="h-5 w-5" />}
                title="No upcoming examinations"
                description="Schedule the next session to start allocating seats."
                action={<Link to="/examinations"><Button size="sm">Create examination</Button></Link>}
              />
            ) : (
              <ul className="divide-y divide-white/[0.05]">
                {data.upcoming.map((exam) => (
                  <li key={exam.id} className="flex flex-wrap items-center gap-3 py-3 first:pt-1 last:pb-0">
                    <div className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-xl border border-white/[0.07] bg-white/[0.03]">
                      <span className="text-[9px] uppercase tracking-wide text-mist-500">{exam.examDate.slice(5, 7)}</span>
                      <span className="font-display text-[13px] font-semibold leading-none text-mist-100">
                        {exam.examDate.slice(8, 10)}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-medium text-mist-100">{exam.name}</p>
                      <p className="mt-0.5 truncate text-[11.5px] text-mist-400">
                        {exam.subject} · {formatSlot(exam.startTime, exam.endTime)} ·{' '}
                        {exam.halls.length > 0 ? exam.halls.map((hall) => hall.code).join(', ') : 'no hall assigned'}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[12px] font-medium text-mist-200">
                        {exam.allocated}/{exam.registered}
                      </p>
                      <p className="text-[10.5px] text-mist-500">seated</p>
                    </div>
                    <Badge tone={exam.allocated >= exam.registered && exam.registered > 0 ? 'mint' : exam.registered === 0 ? 'muted' : 'amber'}>
                      {exam.allocated >= exam.registered && exam.registered > 0
                        ? 'Ready'
                        : exam.registered === 0
                          ? 'No cohort'
                          : 'Pending'}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Planning insights"
            subtitle="Deterministic diagnostics, refreshed with your data"
            icon={<Sparkles className="h-4 w-4" />}
            action={<Link to="/assistant"><Button size="sm" variant="ghost">Ask AI</Button></Link>}
          />
          <div className="space-y-2.5 px-5 pb-5 pt-3">
            {data.insights.length === 0 ? (
              <p className="py-6 text-center text-[12px] text-mist-400">No insights available yet.</p>
            ) : (
              data.insights.map((insight) => (
                <div key={insight.id} className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
                  <div className="flex items-start gap-2">
                    <span
                      className={cn(
                        'mt-1 h-1.5 w-1.5 shrink-0 rounded-full',
                        insight.severity === 'critical' && 'bg-rose-400',
                        insight.severity === 'warning' && 'bg-amber-400',
                        insight.severity === 'info' && 'bg-cyan-400',
                        insight.severity === 'ok' && 'bg-mint-400',
                      )}
                    />
                    <div className="min-w-0">
                      <p className="text-[12px] font-medium leading-snug text-mist-100">{insight.title}</p>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-mist-400">{insight.detail}</p>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Recent activity" subtitle="An audit trail of every administrative action" icon={<Activity className="h-4 w-4" />} />
          <div className="px-5 pb-5 pt-2">
            {data.activities.length === 0 ? (
              <p className="py-8 text-center text-[12px] text-mist-400">No activity recorded yet.</p>
            ) : (
              <ul className="relative space-y-3 before:absolute before:left-[13px] before:top-2 before:h-[calc(100%-16px)] before:w-px before:bg-white/[0.07]">
                {data.activities.map((activity) => {
                  const Icon = ACTIVITY_ICON[activity.kind] ?? Info;
                  return (
                    <li key={activity.id} className="relative flex items-start gap-3 pl-0">
                      <span className="relative z-10 flex h-[27px] w-[27px] shrink-0 items-center justify-center rounded-full border border-white/[0.08] bg-ink-850 text-mist-400">
                        <Icon className="h-3 w-3" />
                      </span>
                      <div className="min-w-0 flex-1 pt-0.5">
                        <p className="text-[12px] leading-snug text-mist-200">{activity.message}</p>
                        <p className="mt-0.5 text-[10.5px] text-mist-500">{relativeTime(activity.createdAt)}</p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </Card>

        <Card>
          <CardHeader title="Readiness" subtitle="Where attention is needed right now" icon={<ShieldAlert className="h-4 w-4" />} />
          <div className="space-y-3 px-5 pb-5 pt-3">
            {[
              {
                label: 'Examinations awaiting allocation',
                value: data.totals.examsAwaitingAllocation,
                tone: data.totals.examsAwaitingAllocation > 0 ? 'amber' : 'mint',
              },
              {
                label: 'Examinations with unallocated students',
                value: data.totals.examsWithUnallocated,
                tone: data.totals.examsWithUnallocated > 0 ? 'rose' : 'mint',
              },
              {
                label: 'Examinations short of invigilators',
                value: data.totals.examsUnderstaffed,
                tone: data.totals.examsUnderstaffed > 0 ? 'amber' : 'mint',
              },
            ].map((item) => (
              <div key={item.label} className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5">
                <span className="text-[12px] leading-snug text-mist-300">{item.label}</span>
                <Badge tone={item.tone as 'amber' | 'mint' | 'rose'}>{item.value}</Badge>
              </div>
            ))}
            <Link to="/allocation" className="block">
              <Button className="w-full" icon={<Layers className="h-4 w-4" />}>
                Open seat allocation
              </Button>
            </Link>
          </div>
        </Card>
      </div>

      {loadingDemo ? (
        <div className="flex items-center gap-2 text-[11.5px] text-mist-400">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading demo dataset…
        </div>
      ) : null}
    </div>
  );
}
