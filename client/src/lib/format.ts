export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatDateShort(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
}

export function formatTime(value: string): string {
  const [hours, minutes] = value.split(':').map(Number);
  const date = new Date();
  date.setHours(hours, minutes, 0, 0);
  return date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });
}

export function formatSlot(start: string, end: string): string {
  return `${formatTime(start)} – ${formatTime(end)}`;
}

export function relativeTime(iso: string): string {
  const date = new Date(iso);
  const diff = Date.now() - date.getTime();
  const minutes = Math.round(diff / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days} d ago`;
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
}

export function initials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function semesterLabel(semester: number): string {
  return semester === 0 ? 'All semesters' : `Semester ${semester}`;
}

export function separationLabel(mode: string): string {
  if (mode === 'none') return 'No separation';
  if (mode === 'department') return 'Separate departments';
  return 'Separate department + semester';
}

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function addDaysIso(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

export function groupLabel(key: string): string {
  if (key === 'ALL') return 'All students';
  if (key.includes('|')) {
    const [department, semester] = key.split('|');
    return `${department} · Sem ${semester}`;
  }
  return key;
}

/** Minimal, safe markdown renderer for assistant replies (bold, lists, headings, code). */
export function renderMarkdownBlocks(text: string): Array<{ type: 'p' | 'bullet' | 'heading'; content: string }> {
  return text
    .split('\n')
    .map((line) => line.trimEnd())
    .filter((line, index, all) => !(line === '' && all[index - 1] === ''))
    .map((line) => {
      if (/^#{1,3}\s+/.test(line)) return { type: 'heading' as const, content: line.replace(/^#{1,3}\s+/, '') };
      if (/^[-*]\s+/.test(line)) return { type: 'bullet' as const, content: line.replace(/^[-*]\s+/, '') };
      return { type: 'p' as const, content: line };
    });
}
