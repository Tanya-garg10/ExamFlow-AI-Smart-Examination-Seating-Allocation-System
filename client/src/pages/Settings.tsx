import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Database,
  Download,
  KeyRound,
  Save,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { api } from '../lib/api';
import { cn, separationLabel } from '../lib/format';
import { useFetch } from '../lib/useFetch';
import type { SettingsData } from '../lib/types';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  ConfirmDialog,
  Field,
  Input,
  LoadingBlock,
  Modal,
  PageHeader,
  ProgressBar,
  Select,
  useToast,
} from '../components/ui';

export function Settings() {
  const settings = useFetch<SettingsData>(() => api.settings(), []);
  const toast = useToast();

  const [form, setForm] = useState({
    institutionName: '',
    institutionShort: '',
    academicYear: '',
    examOfficerName: '',
    defaultSeparationMode: 'department_semester' as 'none' | 'department' | 'department_semester',
    defaultSeatSpacing: 0,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [demoBusy, setDemoBusy] = useState(false);
  const [confirmClearDemo, setConfirmClearDemo] = useState(false);
  const [eraseOpen, setEraseOpen] = useState(false);
  const [eraseText, setEraseText] = useState('');
  const [eraseBusy, setEraseBusy] = useState(false);

  useEffect(() => {
    if (!settings.data) return;
    setForm({
      institutionName: settings.data.settings.institutionName,
      institutionShort: settings.data.settings.institutionShort,
      academicYear: settings.data.settings.academicYear,
      examOfficerName: settings.data.settings.examOfficerName,
      defaultSeparationMode: settings.data.settings.defaultSeparationMode,
      defaultSeatSpacing: settings.data.settings.defaultSeatSpacing,
    });
  }, [settings.data]);

  async function saveSettings() {
    setSaving(true);
    setError(null);
    try {
      const result = await api.updateSettings(form);
      settings.setData(result);
      toast.push('Settings saved. New examinations will use these defaults.', 'success');
    } catch (err: any) {
      setError(err.message ?? 'Could not save settings');
    } finally {
      setSaving(false);
    }
  }

  async function loadDemo() {
    setDemoBusy(true);
    try {
      const result = await api.loadDemo();
      settings.setData(result);
      toast.push(
        `Demo dataset loaded — ${result.result.students} students, ${result.result.examinations} examinations, ${result.result.allocations} seats allocated.`,
        'success',
      );
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Could not load demo data', 'error');
    } finally {
      setDemoBusy(false);
    }
  }

  async function clearDemo() {
    setDemoBusy(true);
    try {
      const result = await api.clearDemo();
      settings.setData(result);
      setConfirmClearDemo(false);
      toast.push('All demo records cleared. Your own data is untouched.', 'success');
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Could not clear demo data', 'error');
    } finally {
      setDemoBusy(false);
    }
  }

  async function eraseAll() {
    setEraseBusy(true);
    try {
      const result = await api.eraseAll();
      settings.setData(result);
      setEraseOpen(false);
      setEraseText('');
      toast.push('Every record has been erased from the database.', 'success');
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Could not erase the data', 'error');
    } finally {
      setEraseBusy(false);
    }
  }

  if (settings.loading && !settings.data) {
    return (
      <div>
        <PageHeader eyebrow="Configuration" title="Settings" />
        <Card>
          <LoadingBlock rows={6} label="Loading workspace settings…" />
        </Card>
      </div>
    );
  }

  if (!settings.data) return null;

  const data = settings.data;
  const demoTotal = Object.values(data.demo).reduce((sum, value) => sum + value, 0);
  const demoLoaded = data.demo.students > 0 || data.demo.halls > 0 || data.demo.examinations > 0;

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Configuration"
        title="Settings"
        subtitle="Institution identity, allocation defaults, demo data and storage. Everything here is persisted in the SQLite database."
        actions={
          <Button variant="primary" loading={saving} icon={<Save className="h-4 w-4" />} onClick={saveSettings}>
            Save settings
          </Button>
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title="Institution profile"
            subtitle="Appears on every generated PDF report"
            icon={<Building2 className="h-4 w-4" />}
          />
          <div className="grid gap-3 px-5 pb-5 pt-3 sm:grid-cols-2">
            <Field label="Institution name" className="sm:col-span-2">
              <Input
                value={form.institutionName}
                onChange={(event) => setForm({ ...form, institutionName: event.target.value })}
                placeholder="Rack It Up Institute of Technology"
              />
            </Field>
            <Field label="Short name" hint="Used in PDF headers and the app bar.">
              <Input
                value={form.institutionShort}
                onChange={(event) => setForm({ ...form, institutionShort: event.target.value })}
              />
            </Field>
            <Field label="Academic year">
              <Input
                value={form.academicYear}
                onChange={(event) => setForm({ ...form, academicYear: event.target.value })}
                placeholder="2025-2026"
              />
            </Field>
            <Field label="Exam officer title" className="sm:col-span-2">
              <Input
                value={form.examOfficerName}
                onChange={(event) => setForm({ ...form, examOfficerName: event.target.value })}
                placeholder="Controller of Examinations"
              />
            </Field>
            {error ? (
              <div className="sm:col-span-2 rounded-xl border border-rose-500/25 bg-rose-500/[0.08] px-3 py-2 text-[12px] text-rose-400">
                {error}
              </div>
            ) : null}
          </div>

          <div className="border-t border-white/[0.06] px-5 py-4">
            <p className="text-[13px] font-semibold text-mist-100">Allocation defaults</p>
            <p className="mt-0.5 text-[11.5px] text-mist-400">Pre-filled whenever a new examination is created.</p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <Field label="Default separation rule">
                <Select
                  value={form.defaultSeparationMode}
                  onChange={(event) =>
                    setForm({ ...form, defaultSeparationMode: event.target.value as typeof form.defaultSeparationMode })
                  }
                >
                  <option value="department_semester">Separate department + semester</option>
                  <option value="department">Separate departments only</option>
                  <option value="none">No separation</option>
                </Select>
              </Field>
              <Field label="Default empty seat spacing">
                <Select
                  value={form.defaultSeatSpacing}
                  onChange={(event) => setForm({ ...form, defaultSeatSpacing: Number(event.target.value) })}
                >
                  {[0, 1, 2, 3].map((value) => (
                    <option key={value} value={value}>
                      {value === 0 ? 'No forced gap' : `${value} empty seat(s)`}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <Badge tone="violet">{separationLabel(form.defaultSeparationMode)}</Badge>
              <Badge tone="muted">
                {form.defaultSeatSpacing === 0 ? 'No forced gap' : `${form.defaultSeatSpacing} seat gap`}
              </Badge>
            </div>
          </div>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader title="AI assistant" subtitle="Server-side Gemini integration" icon={<Sparkles className="h-4 w-4" />} />
            <div className="space-y-3 px-5 pb-5 pt-3">
              <div
                className={cn(
                  'flex items-start gap-2 rounded-xl border px-3 py-2.5',
                  data.ai.configured
                    ? 'border-mint-500/25 bg-mint-500/[0.07]'
                    : 'border-amber-400/25 bg-amber-400/[0.06]',
                )}
              >
                {data.ai.configured ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-mint-400" />
                ) : (
                  <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                )}
                <div>
                  <p className={cn('text-[12px] font-medium', data.ai.configured ? 'text-mint-400' : 'text-amber-400')}>
                    {data.ai.configured ? 'Gemini is connected' : 'Local analyst mode'}
                  </p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-mist-400">{data.ai.note}</p>
                </div>
              </div>
              <dl className="space-y-1.5 text-[11.5px]">
                <div className="flex justify-between gap-2">
                  <dt className="text-mist-500">Provider</dt>
                  <dd className="text-mist-200">{data.ai.provider}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-mist-500">Model</dt>
                  <dd className="font-mono text-[11px] text-mist-200">{data.ai.model}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-mist-500">Key exposure</dt>
                  <dd className="text-mist-200">Server only</dd>
                </div>
              </dl>
              <p className="text-[10.5px] leading-relaxed text-mist-500">
                Set <span className="font-mono text-mist-300">GEMINI_API_KEY</span> in the server environment (see
                <span className="font-mono text-mist-300"> .env.example</span>). The browser never receives it.
              </p>
            </div>
          </Card>

          <Card>
            <CardHeader title="Storage" subtitle="Persistent local database" icon={<Database className="h-4 w-4" />} />
            <div className="space-y-2 px-5 pb-5 pt-3 text-[11.5px]">
              <div className="flex justify-between gap-2">
                <span className="text-mist-500">Engine</span>
                <span className="text-mist-200">{data.storage.engine}</span>
              </div>
              <div>
                <p className="text-mist-500">File</p>
                <p className="mt-0.5 break-all font-mono text-[10.5px] text-mist-300">{data.storage.file}</p>
              </div>
              <div className="flex items-center gap-1.5 text-mint-400">
                <CheckCircle2 className="h-3 w-3" /> Writes survive server restarts
              </div>
            </div>
          </Card>
        </div>
      </div>

      <Card>
        <CardHeader
          title="Workspace contents"
          subtitle="Live record counts"
          icon={<Database className="h-4 w-4" />}
          action={demoLoaded ? <Badge tone="amber">demo data present</Badge> : <Badge tone="muted">production data only</Badge>}
        />
        <div className="grid grid-cols-2 gap-3 px-5 pb-5 pt-3 sm:grid-cols-4">
          {[
            { label: 'Students', value: data.counts.students },
            { label: 'Examinations', value: data.counts.examinations },
            { label: 'Halls', value: data.counts.halls },
            { label: 'Invigilators', value: data.counts.invigilators },
          ].map((item) => (
            <div key={item.label} className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5">
              <p className="text-[10px] uppercase tracking-wide text-mist-500">{item.label}</p>
              <p className="mt-0.5 font-display text-lg font-semibold text-mist-100">{item.value}</p>
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <CardHeader
          title="Demo data"
          subtitle="A complete, clearly flagged sample workspace for the Rack It Up 2026 demonstration"
          icon={<Upload className="h-4 w-4" />}
          action={<Badge tone={demoLoaded ? 'amber' : 'muted'}>{demoTotal} demo record(s)</Badge>}
        />
        <div className="px-5 pb-5 pt-3">
          <div className="grid gap-2 sm:grid-cols-4">
            {[
              { label: 'Students', value: 120, current: data.demo.students },
              { label: 'Halls', value: 3, current: data.demo.halls },
              { label: 'Invigilators', value: 6, current: data.demo.invigilators },
              { label: 'Examinations', value: 4, current: data.demo.examinations },
            ].map((item) => (
              <div key={item.label} className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5">
                <p className="text-[10px] uppercase tracking-wide text-mist-500">{item.label}</p>
                <p className="mt-0.5 text-[12.5px] font-medium text-mist-100">
                  {item.current} <span className="text-mist-500">/ {item.value}</span>
                </p>
                <div className="mt-1.5">
                  <ProgressBar value={(item.current / item.value) * 100} tone={item.current >= item.value ? 'mint' : 'violet'} />
                </div>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[11.5px] leading-relaxed text-mist-400">
            Loading demo data creates 120 students across 3 departments and 4 semesters, 3 halls with different
            capacities (some blocked seats), 6 invigilators (one unavailable, one with recorded leave), 4 examinations
            with registrations, generated seat allocations and invigilator duties. Every demo record is flagged so it can
            be removed without touching your own data.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button variant="primary" loading={demoBusy} icon={<Sparkles className="h-4 w-4" />} onClick={loadDemo}>
              {demoLoaded ? 'Reload demo dataset' : 'Load demo dataset'}
            </Button>
            <Button
              variant="danger"
              disabled={!demoLoaded || demoBusy}
              icon={<Trash2 className="h-4 w-4" />}
              onClick={() => setConfirmClearDemo(true)}
            >
              Clear demo data
            </Button>
          </div>
        </div>
      </Card>

      <Card className="border-rose-500/20">
        <CardHeader
          title="Danger zone"
          subtitle="Irreversible operations"
          icon={<AlertTriangle className="h-4 w-4" />}
        />
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 pb-5 pt-3">
          <div className="min-w-0">
            <p className="text-[12.5px] font-medium text-mist-100">Erase all data</p>
            <p className="mt-0.5 max-w-xl text-[11.5px] leading-relaxed text-mist-400">
              Permanently deletes every student, examination, hall, invigilator, allocation, duty assignment and report
              record. Institution settings are preserved. This cannot be undone.
            </p>
          </div>
          <Button variant="danger" icon={<Trash2 className="h-4 w-4" />} onClick={() => setEraseOpen(true)}>
            Erase all data
          </Button>
        </div>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] px-4 py-3">
        <div>
          <p className="font-display text-[12.5px] font-semibold text-mist-100">
            ExamFlow AI <span className="text-violet-400">v1.0</span>
          </p>
          <p className="text-[11px] text-mist-500">Intelligent Planning. Conflict-Free Seating. Smarter Examinations.</p>
        </div>
        <div className="flex gap-2">
          <Button
            size="sm"
            icon={<Download className="h-3.5 w-3.5" />}
            onClick={() => window.open('/api/students/template.csv', '_blank')}
          >
            Student CSV template
          </Button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmClearDemo}
        title="Clear all demo data?"
        description="Only records flagged as demo will be removed. Students, halls, examinations and invigilators you created yourself are preserved."
        confirmLabel="Clear demo data"
        loading={demoBusy}
        onConfirm={clearDemo}
        onClose={() => setConfirmClearDemo(false)}
      />

      <Modal
        open={eraseOpen}
        onClose={() => setEraseOpen(false)}
        title="Erase every record"
        subtitle="This deletes all operational data permanently."
        size="sm"
        footer={
          <>
            <Button onClick={() => setEraseOpen(false)}>Cancel</Button>
            <Button
              variant="danger"
              loading={eraseBusy}
              disabled={eraseText !== 'DELETE ALL DATA'}
              onClick={eraseAll}
            >
              Erase everything
            </Button>
          </>
        }
      >
        <p className="text-[12.5px] leading-relaxed text-mist-300">
          Type <span className="font-mono text-rose-400">DELETE ALL DATA</span> to confirm. This cannot be undone.
        </p>
        <Input
          value={eraseText}
          onChange={(event) => setEraseText(event.target.value)}
          placeholder="DELETE ALL DATA"
          className="mt-3 font-mono"
          autoFocus
        />
      </Modal>
    </div>
  );
}
