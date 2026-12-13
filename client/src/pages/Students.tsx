import { useIntent } from '../lib/useIntent';
import { useMemo, useRef, useState } from 'react';
import Papa from 'papaparse';
import {
  ArrowDownAZ,
  ArrowUpAZ,
  Download,
  FileSpreadsheet,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { api } from '../lib/api';
import { cn } from '../lib/format';
import { useFetch } from '../lib/useFetch';
import type { Student } from '../lib/types';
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
  useToast,
} from '../components/ui';

interface FormState {
  studentId: string;
  fullName: string;
  department: string;
  semester: number;
  email: string;
  phone: string;
}

const EMPTY_FORM: FormState = {
  studentId: '',
  fullName: '',
  department: '',
  semester: 1,
  email: '',
  phone: '',
};

type SortKey = 'studentId' | 'fullName' | 'department' | 'semester';

export function Students() {
  const students = useFetch<{ students: Student[]; total: number }>(() => api.students(), []);
  const toast = useToast();

  const [search, setSearch] = useState('');
  const [department, setDepartment] = useState('ALL');
  const [semester, setSemester] = useState('ALL');
  const [sortKey, setSortKey] = useState<SortKey>('studentId');
  const [sortAsc, setSortAsc] = useState(true);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Student | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const [deleting, setDeleting] = useState<Student | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const [importOpen, setImportOpen] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [importResult, setImportResult] = useState<any>(null);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const all = students.data?.students ?? [];
  const departments = useMemo(
    () => [...new Set(all.map((student) => student.department))].sort(),
    [all],
  );

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    const rows = all.filter((student) => {
      if (department !== 'ALL' && student.department !== department) return false;
      if (semester !== 'ALL' && student.semester !== Number(semester)) return false;
      if (!term) return true;
      return (
        student.studentId.toLowerCase().includes(term) ||
        student.fullName.toLowerCase().includes(term) ||
        student.department.toLowerCase().includes(term) ||
        (student.email ?? '').toLowerCase().includes(term)
      );
    });
    return rows.sort((a, b) => {
      const direction = sortAsc ? 1 : -1;
      if (sortKey === 'semester') return (a.semester - b.semester) * direction;
      return String(a[sortKey]).localeCompare(String(b[sortKey]), 'en', { numeric: true }) * direction;
    });
  }, [all, search, department, semester, sortKey, sortAsc]);

  const csvPreview = useMemo(() => {
    if (!csvText.trim()) return null;
    const parsed = Papa.parse(csvText.trim(), { header: true, skipEmptyLines: 'greedy' });
    return {
      rows: parsed.data.length,
      headers: parsed.meta.fields ?? [],
      errors: parsed.errors.slice(0, 3).map((error) => error.message),
    };
  }, [csvText]);

  function openCreate() {
    setEditing(null);
    setForm({ ...EMPTY_FORM, department: departments[0] ?? '' });
    setFormError(null);
    setFieldErrors({});
    setFormOpen(true);
  }

  useIntent({ create: openCreate, import: () => { setImportOpen(true); setImportResult(null); setImportError(null); } });

  function openEdit(student: Student) {
    setEditing(student);
    setForm({
      studentId: student.studentId,
      fullName: student.fullName,
      department: student.department,
      semester: student.semester,
      email: student.email ?? '',
      phone: student.phone ?? '',
    });
    setFormError(null);
    setFieldErrors({});
    setFormOpen(true);
  }

  async function submitForm() {
    setSaving(true);
    setFormError(null);
    setFieldErrors({});
    try {
      const payload = {
        ...form,
        studentId: form.studentId.trim(),
        fullName: form.fullName.trim(),
        department: form.department.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
      };
      if (editing) {
        await api.updateStudent(editing.id, payload);
        toast.push(`Updated ${payload.studentId}.`, 'success');
      } else {
        await api.createStudent(payload);
        toast.push(`Added ${payload.studentId} to the register.`, 'success');
      }
      setFormOpen(false);
      await students.reload(true);
    } catch (error: any) {
      setFormError(error.message ?? 'Could not save the student');
      if (Array.isArray(error.details)) {
        const map: Record<string, string> = {};
        for (const detail of error.details) map[detail.field] = detail.message;
        setFieldErrors(map);
      }
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      await api.deleteStudent(deleting.id);
      toast.push(`Removed ${deleting.studentId} from the register.`, 'success');
      setDeleting(null);
      await students.reload(true);
    } catch (error) {
      toast.push(error instanceof Error ? error.message : 'Could not delete the student', 'error');
    } finally {
      setDeleteBusy(false);
    }
  }

  function handleFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 2_000_000) {
      setImportError('CSV file is larger than 2MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setCsvText(String(reader.result ?? ''));
      setImportError(null);
      setImportResult(null);
    };
    reader.readAsText(file);
  }

  async function runImport() {
    setImporting(true);
    setImportError(null);
    try {
      const result = await api.importStudents(csvText);
      setImportResult(result);
      if (result.inserted > 0) {
        toast.push(`Imported ${result.inserted} student(s).`, 'success');
        await students.reload(true);
      } else {
        toast.push('No new students were imported — see the report below.', 'info');
      }
    } catch (error) {
      setImportError(error instanceof Error ? error.message : 'Import failed');
    } finally {
      setImporting(false);
    }
  }

  const total = students.data?.total ?? 0;

  return (
    <div>
      <PageHeader
        eyebrow="Registry"
        title="Student management"
        subtitle="Maintain the candidate register. Roll numbers are unique, so duplicate students can never enter the system."
        actions={
          <>
            <Button
              icon={<Download className="h-4 w-4" />}
              onClick={() => window.open('/api/students/template.csv', '_blank')}
            >
              CSV template
            </Button>
            <Button icon={<Upload className="h-4 w-4" />} onClick={() => { setImportOpen(true); setImportResult(null); setImportError(null); }}>
              Import CSV
            </Button>
            <Button variant="primary" icon={<Plus className="h-4 w-4" />} onClick={openCreate}>
              Add student
            </Button>
          </>
        }
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <Card className="flex items-center justify-between px-4 py-3">
          <div>
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-mist-400">Total students</p>
            <p className="mt-1 font-display text-xl font-semibold text-mist-100">{total}</p>
          </div>
          <Users className="h-5 w-5 text-violet-400" />
        </Card>
        <Card className="flex items-center justify-between px-4 py-3">
          <div>
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-mist-400">Departments</p>
            <p className="mt-1 font-display text-xl font-semibold text-mist-100">{departments.length}</p>
          </div>
          <FileSpreadsheet className="h-5 w-5 text-cyan-300" />
        </Card>
        <Card className="flex items-center justify-between px-4 py-3">
          <div>
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-mist-400">Showing</p>
            <p className="mt-1 font-display text-xl font-semibold text-mist-100">{filtered.length}</p>
          </div>
          <Search className="h-5 w-5 text-mist-400" />
        </Card>
      </div>

      <Card>
        <div className="flex flex-wrap items-center gap-2 border-b border-white/[0.06] px-4 py-3">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-mist-500" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search roll number, name, department or email…"
              className="pl-9"
              aria-label="Search students"
            />
          </div>
          <Select value={department} onChange={(event) => setDepartment(event.target.value)} className="w-auto min-w-[150px]" aria-label="Filter by department">
            <option value="ALL">All departments</option>
            {departments.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </Select>
          <Select value={semester} onChange={(event) => setSemester(event.target.value)} className="w-auto min-w-[130px]" aria-label="Filter by semester">
            <option value="ALL">All semesters</option>
            {[1, 2, 3, 4, 5, 6, 7, 8].map((value) => (
              <option key={value} value={value}>
                Semester {value}
              </option>
            ))}
          </Select>
          <Select
            value={sortKey}
            onChange={(event) => setSortKey(event.target.value as SortKey)}
            className="w-auto min-w-[140px]"
            aria-label="Sort students"
          >
            <option value="studentId">Sort: roll number</option>
            <option value="fullName">Sort: name</option>
            <option value="department">Sort: department</option>
            <option value="semester">Sort: semester</option>
          </Select>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setSortAsc((value) => !value)}
            icon={sortAsc ? <ArrowUpAZ className="h-3.5 w-3.5" /> : <ArrowDownAZ className="h-3.5 w-3.5" />}
            aria-label={sortAsc ? 'Ascending' : 'Descending'}
          >
            {sortAsc ? 'Asc' : 'Desc'}
          </Button>
        </div>

        {students.loading && !students.data ? (
          <LoadingBlock rows={6} label="Loading student register…" />
        ) : students.error ? (
          <ErrorState message={students.error} onRetry={() => students.reload()} />
        ) : all.length === 0 ? (
          <EmptyState
            icon={<Users className="h-5 w-5" />}
            title="No students registered"
            description="Add candidates one at a time or bulk-import them from a CSV file. The template includes the exact column names the importer expects."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button variant="primary" icon={<Plus className="h-4 w-4" />} onClick={openCreate}>
                  Add student
                </Button>
                <Button icon={<Upload className="h-4 w-4" />} onClick={() => setImportOpen(true)}>
                  Import CSV
                </Button>
                <Button icon={<Download className="h-4 w-4" />} onClick={() => window.open('/api/students/template.csv', '_blank')}>
                  Download template
                </Button>
              </div>
            }
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            compact
            icon={<Search className="h-5 w-5" />}
            title="No matching students"
            description="Adjust the search term or filters to find the record you need."
            action={
              <Button
                onClick={() => {
                  setSearch('');
                  setDepartment('ALL');
                  setSemester('ALL');
                }}
              >
                Clear filters
              </Button>
            }
          />
        ) : (
          <div className="table-shell">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Roll number</th>
                  <th>Student</th>
                  <th>Department</th>
                  <th className="text-right">Semester</th>
                  <th>Contact</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((student) => (
                  <tr key={student.id}>
                    <td className="font-mono text-[12.5px] text-mist-100">
                      {student.studentId}
                      {student.isDemo ? <span className="ml-2 align-middle"><Badge tone="amber">demo</Badge></span> : null}
                    </td>
                    <td className="font-medium text-mist-100">{student.fullName}</td>
                    <td className="text-mist-300">{student.department}</td>
                    <td className="text-right text-mist-300">S{student.semester}</td>
                    <td className="text-[12px] text-mist-400">
                      {student.email ?? '—'}
                      {student.phone ? <span className="block text-[11px] text-mist-500">{student.phone}</span> : null}
                    </td>
                    <td>
                      <div className="flex justify-end gap-1">
                        <button
                          onClick={() => openEdit(student)}
                          className="rounded-lg p-1.5 text-mist-400 transition hover:bg-white/[0.06] hover:text-mist-100"
                          aria-label={`Edit ${student.studentId}`}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => setDeleting(student)}
                          className="rounded-lg p-1.5 text-mist-400 transition hover:bg-rose-500/10 hover:text-rose-400"
                          aria-label={`Delete ${student.studentId}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Edit ${editing.studentId}` : 'Add a student'}
        subtitle="Roll numbers must be unique across the whole register."
        footer={
          <>
            <Button onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button variant="primary" loading={saving} onClick={submitForm}>
              {editing ? 'Save changes' : 'Add student'}
            </Button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Roll number / student ID" error={fieldErrors.studentId}>
            <Input
              value={form.studentId}
              onChange={(event) => setForm({ ...form, studentId: event.target.value })}
              placeholder="CS23-001"
              invalid={Boolean(fieldErrors.studentId)}
              autoFocus
            />
          </Field>
          <Field label="Full name" error={fieldErrors.fullName}>
            <Input
              value={form.fullName}
              onChange={(event) => setForm({ ...form, fullName: event.target.value })}
              placeholder="Aarav Sharma"
              invalid={Boolean(fieldErrors.fullName)}
            />
          </Field>
          <Field label="Department" error={fieldErrors.department} hint="Used by the separation engine.">
            <Input
              value={form.department}
              onChange={(event) => setForm({ ...form, department: event.target.value })}
              placeholder="Computer Science"
              list="department-suggestions"
              invalid={Boolean(fieldErrors.department)}
            />
            <datalist id="department-suggestions">
              {departments.map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
          </Field>
          <Field label="Semester" error={fieldErrors.semester}>
            <Select value={form.semester} onChange={(event) => setForm({ ...form, semester: Number(event.target.value) })}>
              {[1, 2, 3, 4, 5, 6, 7, 8].map((value) => (
                <option key={value} value={value}>
                  Semester {value}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Email (optional)" error={fieldErrors.email}>
            <Input
              type="email"
              value={form.email}
              onChange={(event) => setForm({ ...form, email: event.target.value })}
              placeholder="student@campus.edu"
              invalid={Boolean(fieldErrors.email)}
            />
          </Field>
          <Field label="Phone (optional)" error={fieldErrors.phone}>
            <Input
              value={form.phone}
              onChange={(event) => setForm({ ...form, phone: event.target.value })}
              placeholder="98765 43210"
            />
          </Field>
        </div>
        {formError ? (
          <div className="mt-3 rounded-xl border border-rose-500/25 bg-rose-500/[0.08] px-3 py-2 text-[12px] text-rose-400">
            {formError}
          </div>
        ) : null}
      </Modal>

      <Modal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Bulk import students"
        subtitle="Upload a CSV or paste rows. Duplicate roll numbers and invalid rows are reported, never silently dropped."
        size="lg"
        footer={
          <>
            <Button onClick={() => window.open('/api/students/template.csv', '_blank')} icon={<Download className="h-4 w-4" />}>
              Template
            </Button>
            <Button onClick={() => setImportOpen(false)}>Close</Button>
            <Button variant="primary" loading={importing} disabled={!csvText.trim()} onClick={runImport}>
              Import {csvPreview ? `${csvPreview.rows} row(s)` : ''}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div
            className="flex flex-col items-center justify-center rounded-xl border border-dashed border-white/15 bg-white/[0.02] px-4 py-6 text-center transition hover:border-violet-500/40"
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              const file = event.dataTransfer.files?.[0];
              if (!file) return;
              const reader = new FileReader();
              reader.onload = () => {
                setCsvText(String(reader.result ?? ''));
                setImportResult(null);
              };
              reader.readAsText(file);
            }}
          >
            <Upload className="mb-2 h-5 w-5 text-violet-400" />
            <p className="text-[12.5px] text-mist-200">Drop a CSV file here, or</p>
            <Button size="sm" className="mt-2" onClick={() => fileRef.current?.click()}>
              Choose file
            </Button>
            <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={handleFile} />
            <p className="mt-2 text-[10.5px] text-mist-500">
              Required columns: student_id, full_name, department, semester
            </p>
          </div>

          <Field label="CSV content" hint="Edit the rows before importing if needed.">
            <Textarea
              value={csvText}
              onChange={(event) => {
                setCsvText(event.target.value);
                setImportResult(null);
              }}
              rows={8}
              placeholder={'student_id,full_name,department,semester\nCS23-001,Aarav Sharma,Computer Science,3'}
              className="min-h-[150px]"
            />
          </Field>

          {csvPreview ? (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-white/[0.07] bg-white/[0.02] px-3 py-2 text-[11.5px] text-mist-300">
              <Badge tone="violet">{csvPreview.rows} data row(s)</Badge>
              <span className="text-mist-500">Columns:</span>
              <span className="font-mono text-[11px] text-mist-300">{csvPreview.headers.join(', ') || 'none detected'}</span>
              {csvPreview.errors.length > 0 ? <span className="text-amber-400">{csvPreview.errors[0]}</span> : null}
            </div>
          ) : null}

          {importError ? (
            <div className="rounded-xl border border-rose-500/25 bg-rose-500/[0.08] px-3 py-2 text-[12px] text-rose-400">
              {importError}
            </div>
          ) : null}

          {importResult ? (
            <div className="space-y-2 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
              <div className="flex flex-wrap gap-2">
                <Badge tone="mint">{importResult.inserted} imported</Badge>
                <Badge tone="amber">{importResult.duplicates} duplicate(s)</Badge>
                <Badge tone="rose">{importResult.invalid} invalid</Badge>
                <Badge tone="muted">{importResult.total} row(s) read</Badge>
              </div>
              {importResult.errors?.length > 0 ? (
                <div className="max-h-40 overflow-y-auto">
                  <table className="w-full text-[11.5px]">
                    <tbody>
                      {importResult.errors.map((row: any, index: number) => (
                        <tr key={index} className="border-b border-white/[0.04] last:border-0">
                          <td className="w-16 py-1 font-mono text-mist-500">row {row.row}</td>
                          <td className={cn('py-1', /duplicate/i.test(row.message) ? 'text-amber-400' : 'text-rose-400')}>
                            {row.message}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title={`Delete ${deleting?.studentId ?? 'student'}?`}
        description={`${deleting?.fullName ?? 'This student'} will be removed from the register and from every examination they are registered for. Their seat allocation, if any, is cleared with them.`}
        confirmLabel="Delete student"
        loading={deleteBusy}
        onConfirm={confirmDelete}
        onClose={() => setDeleting(null)}
      />
    </div>
  );
}
