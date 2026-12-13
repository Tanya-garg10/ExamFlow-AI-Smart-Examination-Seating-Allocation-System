import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  Building2,
  CalendarClock,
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
} from 'lucide-react';
import { api } from '../lib/api';
import { cn } from '../lib/format';
import { useFetch } from '../lib/useFetch';

const NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/students', label: 'Students', icon: Users },
  { to: '/examinations', label: 'Examinations', icon: CalendarClock },
  { to: '/halls', label: 'Examination Halls', icon: Building2 },
  { to: '/allocation', label: 'Seat Allocation', icon: Wand2 },
  { to: '/seating', label: 'Seating Charts', icon: LayoutGrid },
  { to: '/invigilators', label: 'Invigilators', icon: ShieldCheck },
  { to: '/reports', label: 'Reports', icon: FileDown },
  { to: '/assistant', label: 'AI Assistant', icon: Sparkles },
  { to: '/settings', label: 'Settings', icon: SettingsIcon },
];

function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <div className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-cyan-500 shadow-[0_8px_24px_-10px_rgba(124,92,255,0.9)]">
        <Grid3x3 className="h-[18px] w-[18px] text-white" strokeWidth={2.4} />
      </div>
      <div className="leading-tight">
        <p className="font-display text-[15px] font-semibold tracking-tight text-mist-100">
          ExamFlow <span className="text-violet-400">AI</span>
        </p>
        <p className="text-[10px] uppercase tracking-[0.14em] text-mist-500">Examination OS</p>
      </div>
    </div>
  );
}

export function AppShell() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const settings = useFetch(() => api.settings(), []);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  const demoCount = settings.data?.demo
    ? Object.values(settings.data.demo as Record<string, number>).reduce((sum, value) => sum + value, 0)
    : 0;
  const aiMode = settings.data?.ai?.mode as 'gemini' | 'local' | undefined;

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between px-5 pb-5 pt-5">
        <Logo />
        <button
          className="rounded-lg p-1.5 text-mist-400 hover:bg-white/[0.06] lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 pb-4">
        {NAV.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => cn('nav-link', isActive && 'nav-link-active')}
            >
              <Icon className="h-4 w-4 shrink-0" strokeWidth={1.9} />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="space-y-3 border-t border-white/[0.06] px-4 py-4">
        <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
          <div className="flex items-center gap-2">
            <Sparkles className="h-3.5 w-3.5 text-violet-400" />
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-mist-400">Assistant</p>
          </div>
          <p className="mt-1.5 text-[11.5px] leading-relaxed text-mist-300">
            {aiMode === 'gemini' ? 'Gemini connected · secure server proxy' : 'Local analyst mode · add a Gemini key to upgrade'}
          </p>
        </div>
        {demoCount > 0 ? (
          <div className="flex items-center gap-2 rounded-lg border border-amber-400/20 bg-amber-400/[0.06] px-2.5 py-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
            <p className="text-[11px] font-medium text-amber-400">Demo data loaded</p>
          </div>
        ) : null}
        <p className="text-[10.5px] leading-relaxed text-mist-500">
          Intelligent Planning. Conflict-Free Seating. Smarter Examinations.
        </p>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen">
      {/* Desktop sidebar */}
      <aside className="no-print sticky top-0 hidden h-screen w-[248px] shrink-0 border-r border-white/[0.06] bg-ink-900/70 backdrop-blur-xl lg:block">
        {sidebar}
      </aside>

      {/* Mobile sidebar */}
      {mobileOpen ? (
        <div className="no-print fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 animate-fade-in bg-ink-950/80 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
          <aside className="relative h-full w-[270px] animate-fade-up border-r border-white/[0.08] bg-ink-900">
            {sidebar}
          </aside>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-white/[0.06] bg-ink-950/80 px-4 backdrop-blur-xl sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              className="rounded-lg p-1.5 text-mist-300 hover:bg-white/[0.06] lg:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <p className="truncate text-[12.5px] font-medium text-mist-200">
                {settings.data?.settings?.institutionShort ?? 'ExamFlow AI'}
              </p>
              <p className="truncate text-[10.5px] text-mist-500">
                {settings.data?.settings?.academicYear
                  ? `Academic year ${settings.data.settings.academicYear}`
                  : 'Examination management platform'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={cn(
                'hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10.5px] font-medium sm:inline-flex',
                aiMode === 'gemini'
                  ? 'border-mint-500/30 bg-mint-500/10 text-mint-400'
                  : 'border-white/10 bg-white/[0.04] text-mist-400',
              )}
            >
              <span
                className={cn(
                  'h-1.5 w-1.5 rounded-full',
                  aiMode === 'gemini' ? 'bg-mint-400 animate-pulse-ring' : 'bg-mist-500',
                )}
              />
              {aiMode === 'gemini' ? 'AI live' : 'Local AI'}
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-full border border-violet-500/25 bg-violet-500/10 font-display text-[11px] font-semibold text-violet-300">
              EC
            </div>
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
