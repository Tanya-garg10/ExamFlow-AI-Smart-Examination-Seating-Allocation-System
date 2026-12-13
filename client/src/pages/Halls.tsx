import { useIntent } from '../lib/useIntent';
import { useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Grid3x3,
  Pencil,
  Plus,
  ShieldOff,
  Trash2,
  Users,
  XCircle,
} from 'lucide-react';
import { api } from '../lib/api';
import { cn } from '../lib/format';
import { useFetch } from '../lib/useFetch';
import type { Hall } from '../lib/types';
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
  Toggle,
  useToast,
} from '../components/ui';

interface HallForm {
  name: string;
  code: string;
  building: string;
  rows: number;
  columns: number;
  isAvailable: boolean;
  invigilatorsRequired: number;
}

const EMPTY: HallForm = {
  name: '',
  code: '',
  building: '',
  rows: 5,
  columns: 6,
  isAvailable: true,
  invigilatorsRequired: 1,
};

function MiniGrid({ hall, onOpen }: { hall: Hall; onOpen: () => void }) {
  const seats = hall.seats ?? [];
  const blockedCount = seats.filter((seat) => seat.blocked).length;
  return (
    <button
      type="button"
      onClick={onOpen}
      className="group relative mt-3 block w-full overflow-hidden rounded-xl border border-white/[0.06] bg-ink-900/60 p-2.5 text-left transition hover:border-violet-500/30"
      aria-label={`Configure seat layout for ${hall.name}`}
    >
      <div
        className="grid gap-[3px]"
        style={{ gridTemplateColumns: `repeat(${hall.columns}, minmax(0, 1fr))` }}
      >
        {seats.map((seat) => (
          <span
            key={seat.id}
            className={cn(
              'aspect-square rounded-[3px] transition',
              seat.blocked
                ? 'bg-white/[0.06] ring-1 ring-inset ring-white/[0.06]'
                : 'bg-violet-500/25 ring-1 ring-inset ring-violet-400/25 group-hover:bg-violet-500/35',
            )}
            title={`${seat.label}${seat.blocked ? ' · blocked' : ''}`}
          />
        ))}
      </div>
      <span className="mt-2 flex items-center justify-between text-[10.5px] text-mist-500">
        <span>
          {hall.rows} × {hall.columns} grid
        </span>
        <span className={blockedCount > 0 ? 'text-amber-400' : 'text-mint-400'}>
          {blockedCount > 0 ? `${blockedCount} blocked` : 'All seats usable'}
        </span>
      </span>
    </button>
  );
}

export function Halls() {
  const halls = useFetch<{ halls: Hall[] }>(() => api.halls(), []);
  const toast = useToast();

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Hall | null>(null);
  const [form, setForm] = useState<HallForm>(EMPTY);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [blocking, setBlocking] = useState<Hall | null>(null);
  const [blockedSet, setBlockedSet] = useState<Set<string>>(new Set());
  const [blockBusy, setBlockBusy] = useState(false);

  const [deleting, setDeleting] = useState<Hall | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const list = halls.data?.halls ?? [];
  const totals = useMemo(() => {
    const capacity = list.reduce((sum, hall) => sum + hall.rows * hall.columns, 0);
    const blocked = list.reduce((sum, hall) => sum + (hall.seats ?? []).filter((seat) => seat.blocked).length, 0);
    return { capacity, blocked, usable: capacity - blocked, available: list.filter((hall) => hall.isAvailable).length };
  }, [list]);

  function openCreate() {
    setEditing(null);
    setForm(EMPTY);
    setFormError(null);
    setFormOpen(true);
  }

  useIntent({ create: openCreate });

  function openEdit(hall: Hall) {
    setEditing(hall);
    setForm({
      name: hall.name,
      code: hall.code,
      building: hall.building ?? '',
      rows: hall.rows,
      columns: hall.columns,
      isAvailable: hall.isAvailable,
      invigilatorsRequired: hall.invigilatorsRequired,
    });
    setFormError(null);
    setFormOpen(true);
  }

  async function submitForm() {
    setSaving(true);
    setFormError(null);
    try {
      if (editing) {
        await api.updateHall(editing.id, form);
        toast.push(`${form.name} updated.`, 'success');
      } else {
        await api.createHall(form);
        toast.push(`${form.name} created with ${form.rows * form.columns} seats.`, 'success');
      }
      setFormOpen(false);
      await halls.reload(true);
    } catch (error: any) {
      setFormError(error.message ?? 'Could not save the hall');
    } finally {
      setSaving(false);
    }
  }

  function openBlocking(hall: Hall) {
    setBlocking(hall);
    setBlockedSet(new Set((hall.seats ?? []).filter((seat) => seat.blocked).map((seat) => `${seat.row}:${seat.col}`)));
  }

  async function saveBlocked() {
    if (!blocking) return;
    setBlockBusy(true);
    try {
      const positions = [...blockedSet].map((key) => {
        const [row, col] = key.split(':').map(Number);
        return { row, col };
      });
      await api.setBlockedSeats(blocking.id, positions);
      toast.push(`${positions.length} seat(s) blocked in ${blocking.name}.`, 'success');
      setBlocking(null);
      await halls.reload(true);
    } catch (error) {
      toast.push(error instanceof Error ? error.message : 'Could not update blocked seats', 'error');
    } finally {
      setBlockBusy(false);
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      await api.deleteHall(deleting.id);
      toast.push(`${deleting.name} deleted.`, 'success');
      setDeleting(null);
      await halls.reload(true);
    } catch (error) {
      toast.push(error instanceof Error ? error.message : 'Could not delete the hall', 'error');
    } finally {
      setDeleteBusy(false);
    }
  }

  const blockedCount = blocking ? blockedSet.size : 0;
  const blockingUsable = blocking ? blocking.rows * blocking.columns - blockedCount : 0;

  return (
    <div>
      <PageHeader
        eyebrow="Infrastructure"
        title="Examination halls"
        subtitle="Define each hall's physical grid, mark unusable seats and set staffing requirements. Blocked seats are never allocated by the engine."
        actions={
          <Button variant="primary" icon={<Plus className="h-4 w-4" />} onClick={openCreate}>
            Create hall
          </Button>
        }
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Halls configured', value: list.length, icon: Building2, tone: 'text-violet-400' },
          { label: 'Available halls', value: totals.available, icon: CheckCircle2, tone: 'text-mint-400' },
          { label: 'Physical seats', value: totals.capacity, icon: Grid3x3, tone: 'text-cyan-300' },
          { label: 'Blocked seats', value: totals.blocked, icon: ShieldOff, tone: 'text-amber-400' },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.label} className="flex items-center justify-between px-4 py-3">
              <div>
                <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-mist-400">{item.label}</p>
                <p className="mt-1 font-display text-xl font-semibold text-mist-100">{item.value}</p>
              </div>
              <Icon className={cn('h-5 w-5', item.tone)} />
            </Card>
          );
        })}
      </div>

      {halls.loading && !halls.data ? (
        <Card>
          <LoadingBlock rows={4} label="Loading halls…" />
        </Card>
      ) : halls.error ? (
        <Card>
          <ErrorState message={halls.error} onRetry={() => halls.reload()} />
        </Card>
      ) : list.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Building2 className="h-5 w-5" />}
            title="No examination halls yet"
            description="Create a hall with its row and column count. You can block individual seats at any time — the allocation engine will never use them."
            action={
              <Button variant="primary" icon={<Plus className="h-4 w-4" />} onClick={openCreate}>
                Create the first hall
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {list.map((hall) => {
            const blocked = (hall.seats ?? []).filter((seat) => seat.blocked).length;
            const usable = hall.rows * hall.columns - blocked;
            return (
              <Card key={hall.id} className="flex flex-col p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-[13.5px] font-semibold text-mist-100">{hall.name}</p>
                    <p className="mt-0.5 text-[11px] text-mist-400">
                      <span className="font-mono text-[10.5px] text-violet-400">{hall.code}</span>
                      {hall.building ? ` · ${hall.building}` : ''}
                    </p>
                  </div>
                  <Badge tone={hall.isAvailable ? 'mint' : 'rose'}>{hall.isAvailable ? 'available' : 'offline'}</Badge>
                </div>

                <div className="mt-2.5 grid grid-cols-3 gap-2 rounded-xl border border-white/[0.05] bg-white/[0.02] px-3 py-2 text-center">
                  <div>
                    <p className="font-display text-[14px] font-semibold text-mist-100">{usable}</p>
                    <p className="text-[9.5px] uppercase tracking-wide text-mist-500">Usable</p>
                  </div>
                  <div>
                    <p className="font-display text-[14px] font-semibold text-mist-100">{blocked}</p>
                    <p className="text-[9.5px] uppercase tracking-wide text-mist-500">Blocked</p>
                  </div>
                  <div>
                    <p className="font-display text-[14px] font-semibold text-mist-100">{hall.invigilatorsRequired}</p>
                    <p className="text-[9.5px] uppercase tracking-wide text-mist-500">Staff</p>
                  </div>
                </div>

                <MiniGrid hall={hall} onOpen={() => openBlocking(hall)} />

                <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-white/[0.05] pt-3">
                  <Button size="sm" icon={<Grid3x3 className="h-3.5 w-3.5" />} onClick={() => openBlocking(hall)}>
                    Seat layout
                  </Button>
                  <Button size="sm" variant="ghost" icon={<Pencil className="h-3.5 w-3.5" />} onClick={() => openEdit(hall)}>
                    Edit
                  </Button>
                  <button
                    onClick={() => setDeleting(hall)}
                    className="ml-auto rounded-lg p-1.5 text-mist-500 transition hover:bg-rose-500/10 hover:text-rose-400"
                    aria-label={`Delete ${hall.name}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Create / edit hall */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Edit ${editing.name}` : 'Create an examination hall'}
        subtitle="Capacity is derived from rows × columns. Blocked seats reduce the usable capacity."
        footer={
          <>
            <Button onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button variant="primary" loading={saving} onClick={submitForm}>
              {editing ? 'Save changes' : 'Create hall'}
            </Button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Hall name">
            <Input
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              placeholder="Aryabhata Hall"
              autoFocus
            />
          </Field>
          <Field label="Unique identifier">
            <Input
              value={form.code}
              onChange={(event) => setForm({ ...form, code: event.target.value.toUpperCase() })}
              placeholder="H-A"
              className="font-mono"
            />
          </Field>
          <Field label="Building (optional)" className="sm:col-span-2">
            <Input
              value={form.building}
              onChange={(event) => setForm({ ...form, building: event.target.value })}
              placeholder="Main Academic Block"
            />
          </Field>
          <Field label="Rows" hint="1 – 20">
            <Input
              type="number"
              min={1}
              max={20}
              value={form.rows}
              onChange={(event) => setForm({ ...form, rows: Number(event.target.value) })}
            />
          </Field>
          <Field label="Columns" hint="1 – 20">
            <Input
              type="number"
              min={1}
              max={20}
              value={form.columns}
              onChange={(event) => setForm({ ...form, columns: Number(event.target.value) })}
            />
          </Field>
          <Field label="Invigilators required" hint="Duty slots generated per session.">
            <Select
              value={form.invigilatorsRequired}
              onChange={(event) => setForm({ ...form, invigilatorsRequired: Number(event.target.value) })}
            >
              {[0, 1, 2, 3, 4, 5].map((value) => (
                <option key={value} value={value}>
                  {value} invigilator(s)
                </option>
              ))}
            </Select>
          </Field>
          <div className="flex items-end">
            <div className="w-full rounded-xl border border-white/[0.07] bg-white/[0.02] px-3 py-2">
              <p className="text-[10.5px] uppercase tracking-wide text-mist-500">Capacity</p>
              <p className="font-display text-lg font-semibold text-mist-100">
                {Math.max(0, form.rows) * Math.max(0, form.columns)} seats
              </p>
            </div>
          </div>
          <div className="sm:col-span-2">
            <Toggle
              checked={form.isAvailable}
              onChange={(value) => setForm({ ...form, isAvailable: value })}
              label="Hall is available for examinations"
              description="Unavailable halls are excluded from allocation and duty planning."
            />
          </div>
        </div>
        {formError ? (
          <div className="mt-3 rounded-xl border border-rose-500/25 bg-rose-500/[0.08] px-3 py-2 text-[12px] text-rose-400">
            {formError}
          </div>
        ) : null}
      </Modal>

      {/* Seat layout / blocking */}
      <Modal
        open={Boolean(blocking)}
        onClose={() => setBlocking(null)}
        title={`Seat layout — ${blocking?.name ?? ''}`}
        subtitle="Click a seat to block or unblock it. Blocked seats are never allocated and are excluded from capacity."
        size="lg"
        footer={
          <>
            <Button onClick={() => setBlocking(null)}>Cancel</Button>
            <Button variant="primary" loading={blockBusy} onClick={saveBlocked}>
              Save layout
            </Button>
          </>
        }
      >
        {blocking ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="violet">{blocking.rows} rows × {blocking.columns} columns</Badge>
              <Badge tone={blockedCount > 0 ? 'amber' : 'mint'}>{blockedCount} blocked</Badge>
              <Badge tone="muted">{blockingUsable} usable</Badge>
              <div className="ml-auto flex gap-1.5">
                <Button size="sm" variant="ghost" onClick={() => setBlockedSet(new Set())}>
                  Unblock all
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    const next = new Set<string>();
                    for (let row = 0; row < blocking.rows; row++) {
                      for (let col = 0; col < blocking.columns; col++) next.add(`${row}:${col}`);
                    }
                    setBlockedSet(next);
                  }}
                >
                  Block all
                </Button>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-white/[0.07] bg-ink-900/60 p-3">
              <div className="min-w-max">
                <div className="mb-1.5 flex gap-1.5 pl-6">
                  {Array.from({ length: blocking.columns }).map((_, col) => (
                    <span key={col} className="w-9 text-center text-[10px] text-mist-500">
                      {col + 1}
                    </span>
                  ))}
                </div>
                {Array.from({ length: blocking.rows }).map((_, row) => (
                  <div key={row} className="mb-1.5 flex items-center gap-1.5">
                    <span className="w-4 text-right text-[10px] text-mist-500">
                      {String.fromCharCode(65 + (row % 26))}
                    </span>
                    {Array.from({ length: blocking.columns }).map((_, col) => {
                      const key = `${row}:${col}`;
                      const isBlocked = blockedSet.has(key);
                      return (
                        <button
                          key={key}
                          onClick={() =>
                            setBlockedSet((prev) => {
                              const next = new Set(prev);
                              if (next.has(key)) next.delete(key);
                              else next.add(key);
                              return next;
                            })
                          }
                          className={cn(
                            'flex h-9 w-9 items-center justify-center rounded-md border text-[9.5px] font-medium transition',
                            isBlocked
                              ? 'border-rose-500/40 bg-rose-500/15 text-rose-400'
                              : 'border-violet-500/30 bg-violet-500/15 text-violet-300 hover:bg-violet-500/25',
                          )}
                          title={`${String.fromCharCode(65 + (row % 26))}${col + 1}${isBlocked ? ' · blocked' : ' · usable'}`}
                        >
                          {isBlocked ? <XCircle className="h-3.5 w-3.5" /> : `${String.fromCharCode(65 + (row % 26))}${col + 1}`}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
            <p className="text-[11px] leading-relaxed text-mist-500">
              Layout changes apply immediately after saving. Existing allocations are not modified, so regenerate an
              examination's seating after changing blocked seats.
            </p>
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title={`Delete ${deleting?.name ?? 'hall'}?`}
        description="The hall and all of its seats will be removed. Halls referenced by an examination cannot be deleted until they are unassigned."
        confirmLabel="Delete hall"
        loading={deleteBusy}
        onConfirm={confirmDelete}
        onClose={() => setDeleting(null)}
      />

      <div className="mt-4 flex items-start gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3.5 py-3 text-[11.5px] leading-relaxed text-mist-400">
        <Users className="mt-0.5 h-3.5 w-3.5 shrink-0 text-violet-400" />
        <span>
          Invigilator requirements are set per hall. The duty engine fills these slots from available staff, least-loaded
          first, and never double-books an overlapping time slot.
        </span>
      </div>
    </div>
  );
}
