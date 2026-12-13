import express from 'express';
import cors from 'cors';
import path from 'node:path';
import fs from 'node:fs';
import { errorMiddleware } from './http';
import { dbFilePath, getDb } from './db';
import { studentsRouter } from './routes/students';
import { hallsRouter } from './routes/halls';
import { examsRouter } from './routes/exams';
import { allocationRouter } from './routes/allocation';
import { dutiesRouter } from './routes/duties';
import { invigilatorsRouter } from './routes/invigilators';
import { reportsRouter } from './routes/reports';
import { aiRouter } from './routes/ai';
import { dashboardRouter } from './routes/dashboard';
import { settingsRouter } from './routes/settings';
import { aiStatus } from './services/ai';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(cors());
  app.use(express.json({ limit: '5mb' }));

  // Touch the database on boot so schema creation failures surface immediately.
  getDb();

  const api = express.Router();

  api.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'ExamFlow AI',
      time: new Date().toISOString(),
      database: { engine: 'sqlite', file: dbFilePath() },
      ai: aiStatus(),
    });
  });

  api.use('/dashboard', dashboardRouter);
  api.use('/students', studentsRouter);
  api.use('/halls', hallsRouter);
  api.use('/exams', examsRouter);
  api.use('/exams/:id', allocationRouter);
  api.use('/exams/:id', dutiesRouter);
  api.use('/invigilators', invigilatorsRouter);
  api.use('/reports', reportsRouter);
  api.use('/ai', aiRouter);
  api.use('/settings', settingsRouter);

  api.use((_req, res) => {
    res.status(404).json({ error: 'API route not found' });
  });

  app.use('/api', api);
  app.use(errorMiddleware);

  // Serve the built SPA in production; Vite handles the dev server.
  const clientDir = path.resolve(process.cwd(), 'dist/client');
  if (fs.existsSync(clientDir)) {
    app.use(express.static(clientDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api')) return next();
      res.sendFile(path.join(clientDir, 'index.html'));
    });
  }

  return app;
}
