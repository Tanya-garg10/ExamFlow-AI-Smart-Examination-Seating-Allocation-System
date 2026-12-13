import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/Layout';
import { ToastProvider } from './components/ui';
import { Dashboard } from './pages/Dashboard';
import { Students } from './pages/Students';
import { Examinations } from './pages/Examinations';
import { Halls } from './pages/Halls';
import { Allocation } from './pages/Allocation';
import { SeatingCharts } from './pages/SeatingCharts';
import { Invigilators } from './pages/Invigilators';
import { Reports } from './pages/Reports';
import { Assistant } from './pages/Assistant';
import { Settings } from './pages/Settings';

export function App() {
  return (
    <ToastProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<AppShell />}>
            <Route path="/" element={<Dashboard />} />
            <Route path="/students" element={<Students />} />
            <Route path="/examinations" element={<Examinations />} />
            <Route path="/halls" element={<Halls />} />
            <Route path="/allocation" element={<Allocation />} />
            <Route path="/seating" element={<SeatingCharts />} />
            <Route path="/invigilators" element={<Invigilators />} />
            <Route path="/reports" element={<Reports />} />
            <Route path="/assistant" element={<Assistant />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </ToastProvider>
  );
}
