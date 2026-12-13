import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  Building2,
  CalendarClock,
  CheckCircle2,
  ChevronsLeft,
  ChevronsRight,
  FileDown,
  Grid3x3,
  LayoutDashboard,
  LayoutGrid,
  Menu,
  Settings as SettingsIcon,
  ShieldCheck,
  Sparkles,
  Users,
  Wand2,
  X,
  AlertTriangle,
  Info,
  type LucideIcon,
} from 'lucide-react';
import { api } from '../lib/api';
import { cn } from '../lib/format';
import { useFetch } from '../lib/useFetch';
import type { DashboardData } from '../lib/types';

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
}

const NAV_GROUPS: Array<{ title: string; items: NavItem[] }> = [
  {
    title: 'Workspace',
    items: [
      { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
      { to: '/students', label: 'Students', icon: Users },
      { to: '/examinations', label: 'Examinations', icon: CalendarClock },
      { to: '/halls', label: 'Examination Halls', icon: Building2 },
      { to: '/allocation', label: 'Seat Allocation', icon: Wand2 },
      { to: '/seating', label: 'Seating Charts', icon: LayoutGrid },
      { to: '/invigilators', label: 'Invigilators', icon: ShieldCheck },
      { to: '/reports', label: 'Reports', icon: FileDown },
    ],
  },
  { title: 'Intelligence', items: [{ to: '/assistant', label: 'AI Assistant', icon: Sparkles }] },
  { title: 'System', items: [{ to: '/settings', label: 'Settings', icon: SettingsIcon }] },
];

const COLLAPSE_KEY = 'examflow.sidebar.collapsed';

function Logo({ collapsed }: { collapsed?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-500 shadow-[0_8px_20px_-8px_rgba(91,69,224,0.7)]">
        <Grid3x3 className="h-[18px] w-[18px] text-snow" strokeWidth={2.3} />
      </div>
      {!collapsed ? (
        <div className="min-w-0 leading-tight">
          <p className="font-display text-[15px] font-semibold tracking-tight text-mist-100">
            ExamFlow <span className="text-violet-400">AI</span>
          </p>
          <p className="text-[11px] text-mist-500">Examination Management</p>
        </div>
      ) : null}
    </div>
  );
}

function SidebarContent({
  collapsed,
  onToggle,
  onClose,
  demoActive,
}: {
  collapsed: boolean;
  onToggle?: () => void;
  onClose?: () => void;
  demoActive: boolean;
}) {
  return (
    <div className="flex h-full flex-col">
      <div className={cn('flex h-16 items-center border-b border-white/[0.06]', collapsed ? 'justify-center px-2' : 'justify-between px-4')}>
        <Logo collapsed={collapsed} />
        {onClose ? (
          <button
            className="rounded-lg p-2 text-mist-400 hover:bg-white/[0.06]"
            onClick={onClose}
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        ) : null}
      </div>

      <nav className={cn('flex-1 px-3 py-4', collapsed ? 'overflow-visible' : 'overflow-y-auto')} aria-label="Primary">
        {NAV_GROUPS.map((group) => (
          <div key={group.title} className="mb-5 last:mb-0">
            {collapsed ? (
              <div className="mx-3 mb-2 h-px bg-white/[0.07]" />
            ) : (
              <p className="mb-1.5 px-3 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-mist-500">
                {group.title}
              </p>
            )}
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    aria-label={item.label}
                    className={({ isActive }) =>
                      cn('nav-link group/nav', collapsed && 'justify-center px-0', isActive && 'nav-link-active')
                    }
                  >
                    <Icon className="h-[17px] w-[17px] shrink-0" strokeWidth={1.9} />
                    {!collapsed ? <span className="truncate">{item.label}</span> : null}
                    {collapsed ? (
                      <span
                        role="tooltip"
                        className="pointer-events-none absolute left-full z-50 ml-3 whitespace-nowrap rounded-lg bg-mist-100 px-2.5 py-1.5 text-[12px] font-medium text-snow opacity-0 shadow-lg transition-opacity duration-150 group-hover/nav:opacity-100 group-focus-visible/nav:opacity-100"
                      >
                        {item.label}
                      </span>
                    ) : null}
                  </NavLink>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="space-y-2 border-t border-white/[0.06] p-3">
        {demoActive && !collapsed ? (
          <div className="flex items-center gap-2 rounded-lg bg-amber-400/[0.08] px-2.5 py-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
            <p className="text-[11.5px] font-medium text-amber-400">Demo data loaded</p>
          </div>
        ) : null}
        {onToggle ? (
          <button
            onClick={onToggle}
            className={cn(
              'flex w-full items-center gap-2 rounded-xl px-3 py-2 text-[12.5px] font-medium text-mist-400 transition hover:bg-white/[0.05] hover:text-mist-100',
              collapsed && 'justify-center px-0',
            )}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-pressed={collapsed}
          >
            {collapsed ? <ChevronsRight className="h-4 w-4" /> : <ChevronsLeft className="h-4 w-4" />}
            {!collapsed ? 'Collapse' : null}
          </button>
        ) : null}
      </div>
    </div>
  );
}

function Notifications({ data }: { data: DashboardData | null }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    };
    const esc = (event: KeyboardEvent) => event.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);

  const items = (data?.insights ?? []).filter((insight) => insight.severity !== 'ok');
  const urgent = items.filter((insight) => insight.severity === 'critical' || insight.severity === 'warning').length;

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((value) => !value)}
        className="relative flex h-9 w-9 items-center justify-center rounded-xl text-mist-300 transition hover:bg-white/[0.06] hover:text-mist-100"
        aria-label={`Notifications${urgent ? `, ${urgent} need attention` : ''}`}
        aria-expanded={open}
      >
        <Bell className="h-[18px] w-[18px]" />
        {urgent > 0 ? <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-ink-850" /> : null}
      </button>
      {open ? (
        <div className="absolute right-0 top-11 z-50 w-[min(92vw,340px)] animate-fade-up overflow-hidden rounded-2xl border border-white/[0.08] bg-ink-850 shadow-[0_24px_48px_-16px_rgba(23,23,28,0.3)]">
          <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3">
            <p className="text-[13px] font-semibold text-mist-100">Notifications</p>
            <span className="text-[11px] text-mist-500">{items.length} item(s)</span>
          </div>
          <ul className="max-h-[360px] divide-y divide-white/[0.05] overflow-y-auto">
            {items.length === 0 ? (
              <li className="flex flex-col items-center gap-2 px-4 py-8 text-center">
                <CheckCircle2 className="h-5 w-5 text-mint-400" />
                <p className="text-[12.5px] text-mist-300">You're all caught up.</p>
              </li>
            ) : (
              items.map((insight) => (
                <li key={insight.id}>
                  <button
                    className="flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-white/[0.04]"
                    onClick={() => {
                      setOpen(false);
                      navigate('/assistant');
                    }}
                  >
                    {insight.severity === 'critical' ? (
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                    ) : insight.severity === 'warning' ? (
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                    ) : (
                      <Info className="mt-0.5 h-4 w-4 shrink-0 text-violet-400" />
                    )}
                    <span className="min-w-0">
                      <span className="block text-[12.5px] font-medium text-mist-100">{insight.title}</span>
                      <span className="mt-0.5 block text-[11.5px] leading-relaxed text-mist-400">{insight.detail}</span>
                    </span>
                  </button>
                </li>
              ))
            )}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

export function AppShell() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(COLLAPSE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const location = useLocation();
  const navigate = useNavigate();
  const shell = useFetch<DashboardData>(() => api.dashboard(), []);

  useEffect(() => {
    setMobileOpen(false);
    void shell.reload(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  function toggleCollapsed() {
    setCollapsed((value) => {
      try {
        localStorage.setItem(COLLAPSE_KEY, value ? '0' : '1');
      } catch {
        /* storage unavailable */
      }
      return !value;
    });
  }

  const demoActive = shell.data ? Object.values(shell.data.demo).some((value) => value > 0) : false;
  const today = new Date().toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' });

  return (
    <div className="flex min-h-screen">
      <aside
        className={cn(
          'no-print sticky top-0 hidden h-screen shrink-0 border-r border-white/[0.07] bg-ink-850 transition-[width] duration-200 md:block',
          collapsed ? 'w-[68px]' : 'w-[248px]',
        )}
      >
        <SidebarContent collapsed={collapsed} onToggle={toggleCollapsed} demoActive={demoActive} />
      </aside>

      {mobileOpen ? (
        <div className="no-print fixed inset-0 z-50 md:hidden">
          <div className="absolute inset-0 animate-fade-in bg-mist-100/40" onClick={() => setMobileOpen(false)} />
          <aside className="relative h-full w-[280px] animate-fade-up border-r border-white/[0.08] bg-ink-850">
            <SidebarContent collapsed={false} onClose={() => setMobileOpen(false)} demoActive={demoActive} />
          </aside>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-white/[0.07] bg-ink-950/85 px-4 backdrop-blur-md sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              className="flex h-10 w-10 items-center justify-center rounded-xl text-mist-300 hover:bg-white/[0.06] md:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <p className="truncate text-[13px] font-semibold text-mist-100">ExamFlow AI</p>
              <p className="hidden truncate text-[11.5px] text-mist-500 sm:block">Examination Management</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-3">
            <span className="hidden rounded-lg bg-white/[0.05] px-3 py-1.5 text-[12px] font-medium text-mist-300 sm:inline">
              {today}
            </span>
            <Notifications data={shell.data} />
            <button
              onClick={() => navigate('/settings')}
              className="flex items-center gap-2.5 rounded-xl py-1 pl-1 pr-2 transition hover:bg-white/[0.05] sm:pr-3"
              aria-label="Administrator profile and settings"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-lav-100 font-display text-[11px] font-semibold text-violet-400">
                AD
              </span>
              <span className="hidden text-left leading-tight sm:block">
                <span className="block text-[12.5px] font-medium text-mist-100">Administrator</span>
                <span className="block text-[11px] text-mist-500">Exam office</span>
              </span>
            </button>
          </div>
        </header>

        <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto w-full max-w-[1440px]">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
