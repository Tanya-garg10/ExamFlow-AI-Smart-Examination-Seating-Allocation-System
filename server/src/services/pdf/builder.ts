import PDFDocument from 'pdfkit';

/**
 * Small layout toolkit on top of PDFKit so every ExamFlow report shares the same
 * typography, spacing, tables, headers and page numbering.
 */

export const PALETTE = {
  ink: '#0F1320',
  body: '#334155',
  muted: '#64748B',
  line: '#DCE1EA',
  soft: '#F4F6FA',
  violet: '#6841F5',
  violetSoft: '#EFEBFF',
  cyan: '#0891B2',
  cyanSoft: '#E0F7FB',
  success: '#047857',
  danger: '#BE123C',
  white: '#FFFFFF',
};

export type Align = 'left' | 'right' | 'center';

export interface Column {
  header: string;
  width: number;
  align?: Align;
}

export interface TableOptions {
  columns: Column[];
  rows: string[][];
  rowHeight?: number;
  fontSize?: number;
  zebra?: boolean;
  headerFill?: string;
  rowTint?: (row: string[], index: number) => string | null;
  emptyLabel?: string;
}

const PAGE = { size: 'A4' as const, margin: 44 };

export class PdfDoc {
  doc: PDFKit.PDFDocument;
  y = 0;
  readonly left = PAGE.margin;
  readonly contentWidth = 595.28 - PAGE.margin * 2;
  readonly top = 48;
  readonly bottom = 62;
  readonly pageHeight = 841.89;
  readonly footerLabel: string;
  private chunks: Buffer[] = [];
  private finished: Promise<Buffer>;
  pageCount = 1;

  constructor(footerLabel: string) {
    this.doc = new PDFDocument({
      size: PAGE.size,
      margin: PAGE.margin,
      bufferPages: true,
      info: { Title: footerLabel, Author: 'ExamFlow AI', Creator: 'ExamFlow AI' },
    });
    this.footerLabel = footerLabel;
    this.doc.on('data', (chunk: Buffer) => this.chunks.push(chunk));
    this.finished = new Promise<Buffer>((resolve, reject) => {
      this.doc.on('end', () => resolve(Buffer.concat(this.chunks)));
      this.doc.on('error', reject);
    });
    this.y = this.top;
  }

  text(value: string, x: number, y: number, options: PDFKit.Mixins.TextOptions = {}) {
    this.doc.text(value, x, y, options);
  }

  font(size: number, bold = false, color = PALETTE.ink) {
    this.doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(size).fillColor(color);
  }

  ensure(height: number): void {
    if (this.y + height <= this.pageHeight - this.bottom) return;
    this.doc.addPage();
    this.pageCount++;
    this.y = this.top;
    this.continuationHeader();
  }

  private continuationHeader() {
    this.font(8.5, false, PALETTE.muted);
    this.doc.text(this.footerLabel, this.left, 24, { width: this.contentWidth, align: 'left' });
    this.doc
      .moveTo(this.left, 38)
      .lineTo(this.left + this.contentWidth, 38)
      .lineWidth(0.7)
      .strokeColor(PALETTE.line)
      .stroke();
    this.y = this.top + 6;
  }

  /** Branded first-page header with institution identity and report title. */
  header(opts: {
    institution: string;
    institutionLine?: string;
    title: string;
    subtitle?: string;
    meta?: string[];
  }) {
    const bandHeight = 96;
    this.doc.rect(0, 0, 595.28, bandHeight).fill(PALETTE.ink);
    this.doc.rect(0, bandHeight, 595.28, 3).fill(PALETTE.violet);

    this.font(15, true, PALETTE.white);
    this.doc.text(opts.institution, this.left, 26, { width: this.contentWidth - 120, lineBreak: false });
    this.font(8.5, false, '#A9B3C6');
    if (opts.institutionLine) {
      this.doc.text(opts.institutionLine, this.left, 46, { width: this.contentWidth - 120, lineBreak: false });
    }

    // Right aligned badge
    this.doc.roundedRect(595.28 - this.left - 92, 22, 92, 22, 4).fill(PALETTE.violet);
    this.font(8, true, PALETTE.white);
    this.doc.text('EXAMFLOW AI', 595.28 - this.left - 92, 28.5, { width: 92, align: 'center', lineBreak: false });

    this.font(18, true, PALETTE.white);
    this.doc.text(opts.title, this.left, 58, { width: this.contentWidth, lineBreak: false });
    if (opts.subtitle) {
      this.font(9, false, '#A9B3C6');
      this.doc.text(opts.subtitle, this.left, 80, { width: this.contentWidth, lineBreak: false });
    }
    if (opts.meta && opts.meta.length > 0) {
      this.font(8, false, '#8E9AB2');
      this.doc.text(opts.meta.join('   •   '), this.left, 80, {
        width: this.contentWidth,
        align: 'right',
        lineBreak: false,
      });
    }
    this.y = bandHeight + 22;
  }

  sectionTitle(title: string, note?: string) {
    this.ensure(34);
    this.font(10.5, true, PALETTE.ink);
    this.doc.text(title.toUpperCase(), this.left, this.y, { characterSpacing: 0.6, lineBreak: false });
    if (note) {
      this.font(8.5, false, PALETTE.muted);
      this.doc.text(note, this.left, this.y + 1, { width: this.contentWidth, align: 'right', lineBreak: false });
    }
    this.y += 17;
    this.doc
      .moveTo(this.left, this.y)
      .lineTo(this.left + this.contentWidth, this.y)
      .lineWidth(0.8)
      .strokeColor(PALETTE.line)
      .stroke();
    this.y += 10;
  }

  paragraph(text: string, options: { size?: number; color?: string; gap?: number } = {}) {
    const size = options.size ?? 9;
    this.font(size, false, options.color ?? PALETTE.body);
    const height = this.doc.heightOfString(text, { width: this.contentWidth, lineGap: 2 });
    this.ensure(height + 6);
    this.doc.text(text, this.left, this.y, { width: this.contentWidth, lineGap: 2 });
    this.y += height + (options.gap ?? 10);
  }

  bullets(items: string[]) {
    for (const item of items) {
      const height = this.doc.heightOfString(item, { width: this.contentWidth - 14, lineGap: 2 });
      this.ensure(height + 4);
      this.font(9, false, PALETTE.violet);
      this.doc.text('•', this.left, this.y - 1, { width: 10, lineBreak: false });
      this.font(9, false, PALETTE.body);
      this.doc.text(item, this.left + 12, this.y, { width: this.contentWidth - 14, lineGap: 2 });
      this.y += height + 5;
    }
    this.y += 6;
  }

  /** Grid of label/value pairs. */
  keyValues(pairs: Array<[string, string]>, columns = 3) {
    const gap = 12;
    const cellWidth = (this.contentWidth - gap * (columns - 1)) / columns;
    let row = 0;
    for (let i = 0; i < pairs.length; i += columns) {
      const slice = pairs.slice(i, i + columns);
      const rowHeight = 34;
      this.ensure(rowHeight + 4);
      slice.forEach(([label, value], idx) => {
        const x = this.left + idx * (cellWidth + gap);
        this.font(7.5, true, PALETTE.muted);
        this.doc.text(label.toUpperCase(), x, this.y, { width: cellWidth, characterSpacing: 0.4, lineBreak: false });
        this.font(9.5, true, PALETTE.ink);
        this.doc.text(value || '—', x, this.y + 12, {
          width: cellWidth,
          height: 16,
          ellipsis: true,
          lineBreak: false,
        });
      });
      this.y += rowHeight;
      row++;
    }
    void row;
    this.y += 4;
  }

  table(options: TableOptions) {
    const fontSize = options.fontSize ?? 8.4;
    const headerHeight = 20;
    const rowHeight = options.rowHeight ?? 17;
    const totalWidth = options.columns.reduce((sum, c) => sum + c.width, 0);
    const scale = totalWidth > this.contentWidth ? this.contentWidth / totalWidth : 1;
    const columns = options.columns.map((c) => ({ ...c, width: c.width * scale }));

    const drawHeader = () => {
      this.ensure(headerHeight + rowHeight);
      this.doc.rect(this.left, this.y, this.contentWidth, headerHeight).fill(PALETTE.ink);
      let x = this.left;
      for (const col of columns) {
        this.font(fontSize - 0.4, true, PALETTE.white);
        this.doc.text(col.header.toUpperCase(), x + 5, this.y + 6, {
          width: col.width - 10,
          align: col.align ?? 'left',
          lineBreak: false,
          characterSpacing: 0.3,
        });
        x += col.width;
      }
      this.y += headerHeight;
    };

    drawHeader();

    if (options.rows.length === 0) {
      this.font(9, false, PALETTE.muted);
      this.doc.rect(this.left, this.y, this.contentWidth, rowHeight + 6).fill(PALETTE.soft);
      this.doc.text(options.emptyLabel ?? 'No records', this.left + 6, this.y + 6, {
        width: this.contentWidth - 12,
        align: 'center',
      });
      this.y += rowHeight + 12;
      return;
    }

    options.rows.forEach((row, index) => {
      if (this.y + rowHeight > this.pageHeight - this.bottom) {
        this.doc.addPage();
        this.pageCount++;
        this.y = this.top;
        this.continuationHeader();
        drawHeader();
      }
      const tint = options.rowTint?.(row, index) ?? null;
      if (tint) {
        this.doc.rect(this.left, this.y, this.contentWidth, rowHeight).fill(tint);
      } else if (options.zebra !== false && index % 2 === 1) {
        this.doc.rect(this.left, this.y, this.contentWidth, rowHeight).fill(PALETTE.soft);
      }
      let x = this.left;
      columns.forEach((col, colIndex) => {
        this.font(fontSize, colIndex === 0, PALETTE.ink);
        this.doc.text(row[colIndex] ?? '', x + 5, this.y + 5, {
          width: col.width - 10,
          align: col.align ?? 'left',
          lineBreak: false,
          ellipsis: true,
        });
        x += col.width;
      });
      this.y += rowHeight;
      this.doc
        .moveTo(this.left, this.y)
        .lineTo(this.left + this.contentWidth, this.y)
        .lineWidth(0.4)
        .strokeColor(PALETTE.line)
        .stroke();
    });
    this.y += 12;
  }

  /** Legend row used by seating charts. */
  legend(items: Array<{ color: string; label: string }>) {
    this.ensure(18);
    let x = this.left;
    for (const item of items) {
      this.doc.roundedRect(x, this.y + 1, 9, 9, 2).fill(item.color);
      this.font(7.6, false, PALETTE.muted);
      this.doc.text(item.label, x + 13, this.y + 2, { lineBreak: false });
      x += 13 + this.doc.widthOfString(item.label) + 16;
    }
    this.y += 18;
  }

  callout(title: string, body: string, tone: 'info' | 'warn' | 'ok' = 'info') {
    const fill = tone === 'warn' ? '#FFF4E5' : tone === 'ok' ? '#E9FBF3' : PALETTE.violetSoft;
    const stroke = tone === 'warn' ? '#F0B357' : tone === 'ok' ? '#34D399' : '#A78BFA';
    const height = this.doc.heightOfString(body, { width: this.contentWidth - 24, lineGap: 2 }) + 26;
    this.ensure(height + 8);
    this.doc.roundedRect(this.left, this.y, this.contentWidth, height, 5).fill(fill);
    this.doc.roundedRect(this.left, this.y, this.contentWidth, height, 5).lineWidth(0.7).strokeColor(stroke).stroke();
    this.font(9, true, PALETTE.ink);
    this.doc.text(title, this.left + 12, this.y + 8, { width: this.contentWidth - 24 });
    this.font(8.5, false, PALETTE.body);
    this.doc.text(body, this.left + 12, this.y + 21, { width: this.contentWidth - 24, lineGap: 2 });
    this.y += height + 12;
  }

  finish(): Promise<Buffer> {
    const range = this.doc.bufferedPageRange();
    const total = range.count;
    for (let i = range.start; i < range.start + total; i++) {
      this.doc.switchToPage(i);
      const savedBottom = this.doc.page.margins.bottom;
      this.doc.page.margins.bottom = 0;
      const footerY = this.pageHeight - 44;
      this.doc
        .moveTo(this.left, footerY - 10)
        .lineTo(this.left + this.contentWidth, footerY - 10)
        .lineWidth(0.6)
        .strokeColor(PALETTE.line)
        .stroke();
      this.font(7.6, false, PALETTE.muted);
      this.doc.text(this.footerLabel, this.left, footerY, { width: this.contentWidth - 110, lineBreak: false });
      this.font(7.6, true, PALETTE.ink);
      this.doc.text(`Page ${i - range.start + 1} of ${total}`, this.left + this.contentWidth - 110, footerY, {
        width: 110,
        align: 'right',
        lineBreak: false,
      });
      this.doc.page.margins.bottom = savedBottom;
    }
    this.doc.end();
    return this.finished;
  }
}

export function formatDate(value: string): string {
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}
