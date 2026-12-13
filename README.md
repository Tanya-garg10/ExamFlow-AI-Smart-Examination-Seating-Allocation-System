# ExamFlow AI

**Intelligent Planning. Conflict-Free Seating. Smarter Examinations.**

ExamFlow AI is a complete examination management and seating-allocation platform built for **Rack It Up 2026**.
It replaces spreadsheets and manual room planning with a deterministic, constraint-based allocation engine,
validated seat maps, automatic invigilator rostering and downloadable PDF documentation.

This is a working full-stack application — persistent database, real business logic, no placeholder screens.

---

## 1. What it does

| Module | Capability |
| --- | --- |
| **Dashboard** | Live totals (students, examinations, halls, invigilators, allocated seats, available seats, utilisation, verified conflicts), upcoming sessions, activity audit trail and deterministic planning insights. |
| **Students** | Full CRUD, unique roll-number validation, search / filter / sort, CSV bulk import with a per-row error report, downloadable CSV template. |
| **Examinations** | Create, edit, delete; department + semester cohorts; date and time slots; hall selection; separation and spacing rules; registration management; hall double-booking and duplicate-session prevention. |
| **Examination Halls** | Physical row × column grid, capacity, per-hall invigilator requirement, availability toggle, click-to-block seat layout editor. |
| **Seat Allocation** | Deterministic engine, rule configuration, full validation report, unallocated students with reasons, hall utilisation, regeneration, duty assignment. |
| **Seating Charts** | Interactive hall map (occupied / empty / blocked), roll-number search, department filter, seat inspector, browser print, hall-wise PDF. |
| **Invigilators** | CRUD, availability, maximum duty capacity, recorded unavailability windows, automatic fair assignment, unassigned-hall reporting. |
| **Reports** | Five branded PDF documents generated server-side with page numbers, plus a history of everything produced. |
| **AI Assistant** | Gemini-backed chat over live data (key held server-side only) with a deterministic local analyst as automatic fallback. |
| **Settings** | Institution identity used on PDFs, allocation defaults, AI integration status, storage info, demo data load/clear, full data erase. |

---

## 2. Architecture

```
client/  React 18 + TypeScript + Vite + Tailwind CSS + Recharts   (SPA)
server/  Express + TypeScript + SQLite (node:sqlite) + PDFKit     (API + PDF + AI proxy)
data/    examflow.db — persistent database file
```

Why this stack:

- **One deployable process.** The Express server serves the built SPA *and* the API, so production is
  `npm run build && npm start` behind any host or container. No second service to wire up.
- **SQLite via Node's built-in driver.** Real relational storage with foreign keys, unique constraints and
  transactions, with **zero native build steps** — no `better-sqlite3` compilation failures on any machine.
- **PDFKit** produces the reports in-process; no headless browser needed.
- **Gemini is called only from the server.** The browser talks to `/api/ai/chat`; the API key never leaves
  the backend.

### Data model

`students` · `examinations` · `exam_registrations` · `halls` · `seats` · `invigilators` ·
`invigilator_unavailability` · `duty_assignments` · `seating_allocations` · `allocation_runs` ·
`reports` · `activities` · `settings`

Schema is created on first boot (`server/src/db.ts`). Uniqueness is enforced in the database, not only in code:
`students.student_id`, `halls.code`, `invigilators.employee_id`, `(exam_id, student_id)` for registrations and
`(run_id, seat_id)` / `(run_id, student_id)` for allocations.

---

## 3. Quick start

**Requirements:** Node.js **22.5+** (uses the built-in `node:sqlite` module).

```bash
npm install
cp .env.example .env      # optional — add a Gemini key if you have one
npm run dev               # API on :4000, Vite dev server on :5173
```

Open **http://localhost:5173**.

Then load sample data from **Settings → Demo data → Load demo dataset** (or the empty-dashboard button).

### Production

```bash
npm run build             # builds the SPA into dist/client and compiles the server into dist/server
npm start                 # serves SPA + API on http://localhost:4000
```

### Docker

```bash
docker build -t examflow-ai .
docker run -p 4000:4000 -v examflow-data:/app/data examflow-ai
```

Mount `/app/data` (or set `DATA_DIR` / `DB_FILE`) so the database survives container replacement.

---

## 4. Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `4000` | API + SPA port |
| `GEMINI_API_KEY` | _(empty)_ | Enables the Gemini assistant. Empty ⇒ local analyst mode. |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | Any Gemini model your key can access. A retired model (HTTP 404) falls back automatically. |
| `DATA_DIR` | `./data` | Database directory |
| `DB_FILE` | `./data/examflow.db` | Exact database file path |

The AI assistant degrades gracefully: missing key, rate limit (429), timeout or upstream error all fall back to
the deterministic analyst over the same live data, with a visible notice explaining why. **The product never
depends on the AI being reachable.**

---

## 5. The allocation engine

`server/src/services/allocation.ts` — deterministic, no randomness anywhere.

1. **Flatten** every assigned hall into seat nodes; blocked seats and unavailable halls are removed from the pool.
2. **Interleave** students round-robin by separation group (`department`, `department|semester`, or a single group),
   which already breaks up same-group runs.
3. **Place** each student at the minimum-cost free seat. The cost function penalises, in order:
   same-group adjacency → same-department adjacency → same-group seats nearby → empty-seat-spacing violations,
   then prefers earlier seats so the layout is tidy and reproducible.
4. **Enforce spacing** as a hard filter first; relax it only when no compliant seat remains, and record that
   relaxation in the report instead of silently ignoring it.
5. **Re-validate from scratch** on the produced rows: duplicate seats, duplicate students, blocked-seat use,
   capacity overflow, adjacency pairs and spacing pairs.

The validation report only reports `conflictFree: true` when the independent re-validation finds **zero** hard
violations. Soft metrics (adjacent same-group pairs, spacing relaxations) are always shown with their counts.

**Invigilator engine** (`server/src/services/invigilators.ts`) only considers available staff, skips anyone
already committed to an overlapping slot, respects `maxDuties`, fills the least-loaded person first (employee ID
as the deterministic tie-break), and reports every hall it could not staff with the specific reason.

---

## 6. Demo data

Settings → *Load demo dataset* creates, all flagged `is_demo`:

- **120 students** — 3 departments (Computer Science, Information Technology, Electronics) × 4 semesters × 10
- **3 halls** — 48, 30 and 80 physical seats with 3, 1 and 4 blocked seats (150 usable)
- **6 invigilators** — one marked unavailable, one with recorded conference leave, varied duty capacities
- **4 examinations** — cross-department and single-department sessions, different separation and spacing rules
- Generated seat allocations and invigilator duty assignments

*Clear demo data* removes exactly those records and leaves anything you created untouched. Demo records are
badged in the UI.

---

## 7. Tests

```bash
npm test
```

The suite boots the real HTTP API against a throwaway SQLite database and asserts every scenario from the brief:

| # | Scenario |
| --- | --- |
| 1 | CSV import: valid rows inserted, duplicates and invalid rows reported; duplicate roll numbers refused by the API |
| 2 | Hall creation: seat grid generated correctly (`A1`…`D5`), unique identifiers enforced |
| 3 | Examination creation auto-registers the cohort; invalid time slots and hall conflicts rejected |
| 4 | Allocation seats every eligible student exactly once (verified from the stored rows); regeneration is deterministic |
| 5 | Duplicate prevention at both API and database level |
| 6 | Insufficient capacity: graceful shortfall with per-student reasons, no false violations |
| 7 | Blocked seats are never allocated, even after regeneration; seating chart reflects them |
| 8 | Invigilator assignment fills every hall requirement; unavailable staff never assigned |
| 9 | Overlapping duties prevented, unassigned halls reported, manual override refused with 409 |
| 10 | All five PDFs download as valid PDFs with page objects and attachment headers |
| 11–15 | AI fallback, dashboard metrics derived from stored data, demo load/clear isolation, persistence, settings |

Current status: **22 passed, 0 failed.**

---

## 8. API surface

```
GET    /api/health
GET    /api/dashboard
GET    /api/students                     POST /api/students
GET    /api/students/template.csv        POST /api/students/import
PUT    /api/students/:id                 DELETE /api/students/:id
GET    /api/halls                        POST /api/halls
PUT    /api/halls/:id                    DELETE /api/halls/:id
PUT    /api/halls/:id/blocked
GET    /api/exams                        POST /api/exams
GET    /api/exams/:id                    PUT  /api/exams/:id            DELETE /api/exams/:id
POST   /api/exams/:id/registrations      DELETE /api/exams/:id/registrations/:studentId
POST   /api/exams/:id/allocate           GET  /api/exams/:id/allocation  DELETE /api/exams/:id/allocation
GET    /api/exams/:id/seating?hallId=…
POST   /api/exams/:id/duties/assign      GET  /api/exams/:id/duties      DELETE /api/exams/:id/duties
POST   /api/exams/:id/duties/manual
GET    /api/invigilators                 POST /api/invigilators
PUT    /api/invigilators/:id             DELETE /api/invigilators/:id
POST   /api/invigilators/:id/unavailability
GET    /api/reports                      GET /api/reports/pdf/:type?examId=&hallId=
GET    /api/ai/status                    GET /api/ai/insights            POST /api/ai/chat
GET    /api/settings                     PUT /api/settings
POST   /api/settings/demo/load           DELETE /api/settings/demo       DELETE /api/settings/data
```

All input is validated with Zod server-side; validation failures return `422` with field-level details,
conflicts return `409`, and the client renders those messages inline.

---

## 9. Project structure

```
server/src/
  app.ts                 Express app (API + static SPA)
  index.ts               server bootstrap
  db.ts                  schema, connection, transactions
  repo.ts                entity mapping + queries
  http.ts                ApiError, async handler, error middleware
  seed.ts                demo dataset generator
  routes/                dashboard, students, halls, exams, allocation, duties,
                         invigilators, reports, ai, settings
  services/
    allocation.ts        deterministic seating engine + validator
    invigilators.ts      duty assignment engine
    ai.ts                Gemini proxy, local analyst, insights
    pdf/builder.ts       PDFKit layout toolkit (headers, tables, footers)
    pdf/reports.ts       the five report documents
  tests/run-tests.ts     end-to-end suite

client/src/
  App.tsx, main.tsx, index.css        router, entry, design system
  components/Layout.tsx               sidebar + topbar shell
  components/ui.tsx                   buttons, cards, modals, toasts, states
  pages/                              ten module screens
  lib/api.ts, types.ts, format.ts, useFetch.ts
```

---

## 10. Scope and honest limitations

- **Single-tenant workspace.** There is no authentication layer; the platform assumes one trusted examination
  office operating the deployment. Adding auth (sessions/OIDC) is the first step before exposing it publicly.
- **`node:sqlite` is an experimental Node API.** It prints an experimental warning in development and is stable in
  practice; `npm start` suppresses the warning. Swap in `better-sqlite3` or Postgres behind `db.ts` if you prefer.
- **Gemini free-tier quota** can be exhausted (HTTP 429). The assistant reports this and answers from the local
  analyst instead; no feature is lost.
- **Spacing rule** means "at least N empty seats in every direction" (Chebyshev). With large cohorts the engine
  may have to relax it, and when it does it says so in the report rather than pretending the rule held.
- **Adjacency separation is a hard preference, not a guarantee.** When a cohort nearly fills the available halls,
  same-group adjacency can be mathematically unavoidable; the report always states the real count.
