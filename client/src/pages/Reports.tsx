import { useEffect, useState } from 'react';
import {
  Download,
  FileBarChart,
  FileSpreadsheet,
  FileText,
  Grid3x3,
  History,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { api, downloadPdf } from '../lib/api';
import { formatBytes, relativeTime } from '../lib/format';
import { useFetch } from '../lib/useFetch';
import type { Examination, Hall, ReportRecord } from '../lib/types';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  ErrorState,
  Field,
  LoadingBlock,
  PageHeader,
  Select,
  useToast,
} from '../components/ui';

const REPORTS = [
  {
    type: 'exam-seating',
    title: 'Examination seating chart',
    description: 'Every assigned hall drawn as a physical grid with roll numbers, names and departments per seat.',
    icon: Grid3x3,
    needsExam: true,
    needsHall: false,
  },
  {
    type: 'hall-seating',
    title: 'Hall-wise seating chart',
    description: 'A single hall in detail: layout, seat register, invigilator on duty and utilisation.',
    icon: FileText,
    needsExam: true,
    needsHall: true,
  },
  {
    type: 'student-allocations',
    title: 'Student-wise seat allocation',
    description: 'A printable register of every candidate with their hall and seat for the examination.',
    icon: Users,
    needsExam: true,
    needsHall: false,
  },
  {
    type: 'invigilator-duties',
    title: 'Invigilator duty allocation',
    description: 'Duty roster with date, slot, hall and invigilator contact details for every session.',
    icon: ShieldCheck,
    needsExam: false,
    needsHall: false,
  },
  {
    type: 'exam-summary',
    title: 'Examination summary report',
    description: 'Capacity, utilisation, department participation, hall plan and unallocated students in one document.',
    icon: FileBarChart,
    needsExam: true,
    needsHall: false,
  },
] as const;

export function Reports() {
  const exams = useFetch<{ examinations: Examination[]; total: number }>(() => api.exams(), []);
  const halls = useFetch<{ halls: Hall[] }>(() => api.halls(), []);
  const history = useFetch<{ reports: ReportRecord[] }>(() => api.reports(), []);
  const toast = useToast();

  const [examId, setExamId] = useState('');
  const [hallId, setHallId] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  const examList = exams.data?.examinations ?? [];
  const hallList = halls.data?.halls ?? [];

  useEffect(() => {
    if (!examId && examList.length > 0) setExamId(examList[0].id);
  }, [examList, examId]);

  useEffect(() => {
    const selected = examList.find((exam) => exam.id === examId);
    if (!selected) return;
    if (selected.halls.length > 0 && !selected.halls.some((hall) => hall.id === hallId)) {
      setHallId(selected.halls[0].id);
    }
  }, [examId, examList]);

  const selectedExam = examList.find((exam) => exam.id === examId);
  const examHalls = selectedExam ? hallList.filter((hall) => selectedExam.hallIds.includes(hall.id)) : [];

  async function generate(type: string) {
    setBusy(type);
    try {
      downloadPdf(type, { examId: examId || undefined, hallId: hallId || undefined });
      toast.push('Your PDF is downloading. It is also recorded in the report history.', 'success');
      window.setTimeout(() => {
        void history.reload(true);
      }, 1600);
    } catch (error) {
      toast.push(error instanceof Error ? error.message : 'Could not generate the report', 'error');
    } finally {
      window.setTimeout(() => setBusy(null), 800);
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Documentation"
        title="PDF reports"
        subtitle="Professionally formatted, institution-branded documents with page numbers — generated on the server from your live data."
        actions={
          <Button
            icon={<History className="h-4 w-4" />}
            onClick={() => {
              void history.reload();
              toast.push('Report history refreshed.', 'info');
            }}
          >
            Refresh history
          </Button>
        }
      />

      <Card className="p-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Examination" hint="Required for every report except the duty roster.">
            <Select value={examId} onChange={(event) => setExamId(event.target.value)} aria-label="Select examination">
              {examList.length === 0 ? <option value="">No examinations available</option> : null}
              {examList.map((exam) => (
                <option key={exam.id} value={exam.id}>
                  {exam.name} · {exam.examDate}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Hall (for the hall-wise chart)" hint="Only halls assigned to the selected examination are listed.">
            <Select value={hallId} onChange={(event) => setHallId(event.target.value)} aria-label="Select hall">
              {examHalls.length === 0 ? <option value="">No halls assigned</option> : null}
              {examHalls.map((hall) => (
                <option key={hall.id} value={hall.id}>
                  {hall.name} ({hall.code})
                </option>
              ))}
            </Select>
          </Field>
        </div>
        {selectedExam ? (
          <div className="mt-3 flex flex-wrap gap-2">
            <Badge tone="violet">{selectedExam.registered} registered</Badge>
            <Badge tone={selectedExam.allocated > 0 ? 'mint' : 'muted'}>{selectedExam.allocated} seated</Badge>
            <Badge tone={selectedExam.dutiesAssigned > 0 ? 'mint' : 'muted'}>
              {selectedExam.dutiesAssigned} duty assignment(s)
            </Badge>
            {selectedExam.unallocated > 0 ? <Badge tone="amber">{selectedExam.unallocated} unallocated</Badge> : null}
          </div>
        ) : null}
      </Card>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {REPORTS.map((report) => {
          const Icon = report.icon;
          const disabled = (report.needsExam && !examId) || (report.needsHall && !hallId);
          return (
            <Card key={report.type} className="flex flex-col p-4">
              <div className="flex items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-violet-500/20 bg-violet-500/[0.08] text-violet-400">
                  <Icon className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-mist-100">{report.title}</p>
                  <p className="mt-1 text-[11.5px] leading-relaxed text-mist-400">{report.description}</p>
                </div>
              </div>
              <div className="mt-3 flex items-center gap-2 border-t border-white/[0.05] pt-3">
                <Button
                  size="sm"
                  variant="primary"
                  icon={<Download className="h-3.5 w-3.5" />}
                  loading={busy === report.type}
                  disabled={disabled}
                  onClick={() => generate(report.type)}
                >
                  Download PDF
                </Button>
                {disabled ? (
                  <span className="text-[10.5px] text-mist-500">
                    {report.needsHall && !hallId ? 'Assign a hall first' : 'Select an examination'}
                  </span>
                ) : null}
              </div>
            </Card>
          );
        })}
      </div>

      <Card>
        <CardHeader
          title="Generated reports"
          subtitle="Every document produced from this workspace"
          icon={<FileSpreadsheet className="h-4 w-4" />}
          action={<Badge tone="muted">{history.data?.reports.length ?? 0}</Badge>}
        />
        {history.loading && !history.data ? (
          <LoadingBlock rows={4} label="Loading report history…" />
        ) : history.error ? (
          <ErrorState message={history.error} onRetry={() => history.reload()} />
        ) : (history.data?.reports.length ?? 0) === 0 ? (
          <EmptyState
            compact
            icon={<FileSpreadsheet className="h-5 w-5" />}
            title="No reports generated yet"
            description="Download any report above and it will appear here with its size and timestamp."
          />
        ) : (
          <div className="table-shell">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Report</th>
                  <th>Type</th>
                  <th>File</th>
                  <th className="text-right">Size</th>
                  <th className="text-right">Generated</th>
                </tr>
              </thead>
              <tbody>
                {history.data!.reports.map((report) => (
                  <tr key={report.id}>
                    <td className="text-mist-100">{report.title}</td>
                    <td>
                      <Badge tone="violet">{report.reportType}</Badge>
                    </td>
                    <td className="font-mono text-[11px] text-mist-400">{report.fileName}</td>
                    <td className="text-right text-mist-300">{formatBytes(report.sizeBytes)}</td>
                    <td className="text-right text-mist-400">{relativeTime(report.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-4 py-3 text-[11.5px] leading-relaxed text-mist-400">
        <strong className="text-mist-200">Note:</strong> reports are generated server-side from the current database
        state, so they always match what the platform shows. Regenerate an allocation before downloading a chart if you
        changed halls, blocked seats or registrations.
      </div>
    </div>
  );
}
