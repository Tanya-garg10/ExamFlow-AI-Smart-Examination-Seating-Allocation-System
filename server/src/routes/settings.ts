import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler, ApiError, parseBody } from '../http';
import { dbFilePath } from '../db';
import {
  clearDemoData,
  demoCounts,
  examCount,
  getSettings,
  hallCount,
  invigilatorCount,
  logActivity,
  setSetting,
  studentCount,
  wipeAllData,
} from '../repo';
import { aiStatus } from '../services/ai';
import { loadDemoData } from '../seed';

export const settingsRouter = Router();

const settingsSchema = z.object({
  institutionName: z.string().trim().min(3, 'Institution name must be at least 3 characters').max(100),
  institutionShort: z.string().trim().min(2, 'Short name is required').max(40),
  academicYear: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{4}$/, 'Academic year must look like 2025-2026'),
  examOfficerName: z.string().trim().min(3, 'Exam officer title is required').max(60),
  defaultSeparationMode: z.enum(['none', 'department', 'department_semester']),
  defaultSeatSpacing: z.coerce.number().int().min(0).max(5),
});

function payload() {
  return {
    settings: getSettings(),
    ai: aiStatus(),
    storage: {
      engine: 'SQLite (node:sqlite)',
      file: dbFilePath(),
      persistent: true,
    },
    counts: {
      students: studentCount(),
      examinations: examCount(),
      halls: hallCount(),
      invigilators: invigilatorCount(),
    },
    demo: demoCounts(),
  };
}

settingsRouter.get(
  '/',
  asyncHandler((_req, res) => {
    res.json(payload());
  }),
);

settingsRouter.put(
  '/',
  asyncHandler((req, res) => {
    const body = parseBody(settingsSchema, req.body);
    setSetting('institutionName', body.institutionName);
    setSetting('institutionShort', body.institutionShort);
    setSetting('academicYear', body.academicYear);
    setSetting('examOfficerName', body.examOfficerName);
    setSetting('defaultSeparationMode', body.defaultSeparationMode);
    setSetting('defaultSeatSpacing', String(body.defaultSeatSpacing));
    logActivity('settings', 'Updated institution and allocation defaults');
    res.json(payload());
  }),
);

settingsRouter.post(
  '/demo/load',
  asyncHandler((_req, res) => {
    const result = loadDemoData();
    res.status(201).json({ result, ...payload() });
  }),
);

settingsRouter.delete(
  '/demo',
  asyncHandler((_req, res) => {
    const before = demoCounts();
    clearDemoData();
    logActivity('demo', 'Cleared all demo records');
    res.json({ cleared: before, ...payload() });
  }),
);

settingsRouter.delete(
  '/data',
  asyncHandler((req, res) => {
    const body = parseBody(
      z.object({ confirm: z.literal('DELETE ALL DATA', { errorMap: () => ({ message: 'Type DELETE ALL DATA to confirm.' }) }) }),
      req.body,
    );
    if (body.confirm !== 'DELETE ALL DATA') throw new ApiError(422, 'Confirmation text did not match.');
    wipeAllData();
    logActivity('settings', 'Erased all records from the database');
    res.json(payload());
  }),
);
