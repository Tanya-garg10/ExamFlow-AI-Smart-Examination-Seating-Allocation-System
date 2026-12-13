/**
 * Render smoke test: mounts every route with react-dom/server to prove each page
 * module imports and renders without throwing. Effects do not run, so this is a
 * crash check rather than a data check — the end-to-end suite covers behaviour.
 *
 * Run with: npm run test:render
 */
import { renderToString } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ToastProvider } from '../../client/src/components/ui';
import { AppShell } from '../../client/src/components/Layout';
import { Dashboard } from '../../client/src/pages/Dashboard';
import { Students } from '../../client/src/pages/Students';
import { Examinations } from '../../client/src/pages/Examinations';
import { Halls } from '../../client/src/pages/Halls';
import { Allocation } from '../../client/src/pages/Allocation';
import { SeatingCharts } from '../../client/src/pages/SeatingCharts';
import { Invigilators } from '../../client/src/pages/Invigilators';
import { Reports } from '../../client/src/pages/Reports';
import { Assistant } from '../../client/src/pages/Assistant';
import { Settings } from '../../client/src/pages/Settings';

const routes: Array<[string, () => JSX.Element]> = [
  ['/', Dashboard],
  ['/students', Students],
  ['/examinations', Examinations],
  ['/halls', Halls],
  ['/allocation', Allocation],
  ['/seating', SeatingCharts],
  ['/invigilators', Invigilators],
  ['/reports', Reports],
  ['/assistant', Assistant],
  ['/settings', Settings],
];

let failures = 0;

// react-router uses useLayoutEffect, which React warns about under server rendering.
// These components are client-only, so the warning is expected noise here.
const originalError = console.error;
console.error = (...args: unknown[]) => {
  if (String(args[0] ?? '').includes('useLayoutEffect does nothing on the server')) return;
  originalError(...args);
};

console.log('\nExamFlow AI — route render smoke test\n');

for (const [path, Page] of routes) {
  try {
    const html = renderToString(
      <ToastProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route element={<AppShell />}>
              <Route path="*" element={<Page />} />
            </Route>
          </Routes>
        </MemoryRouter>
      </ToastProvider>,
    );
    const ok = html.length > 800;
    if (!ok) failures++;
    console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${path.padEnd(14)} ${html.length} bytes`);
  } catch (error) {
    failures++;
    console.log(`  FAIL  ${path.padEnd(14)} ${error instanceof Error ? error.message : String(error)}`);
  }
}

console.log(`\n  ${routes.length - failures}/${routes.length} routes rendered\n`);
process.exitCode = failures > 0 ? 1 : 0;
