import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler, ApiError, parseBody } from '../http';
import {
  addUnavailability,
  createInvigilator,
  deleteInvigilator,
  dutyCountForInvigilator,
  findInvigilatorByEmployeeId,
  getInvigilator,
  listInvigilators,
  listUnavailability,
  logActivity,
  removeUnavailability,
  updateInvigilator,
} from '../repo';

export const invigilatorsRouter = Router();

const timePattern = /^([01]\d|2[0-3]):([0-5]\d)$/;

const invigilatorSchema = z.object({
  employeeId: z
    .string()
    .trim()
    .min(2, 'Employee ID must be at least 2 characters')
    .max(24)
    .regex(/^[A-Za-z0-9\-_/]+$/, 'Employee ID may contain letters, numbers, - _ and / only'),
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters').max(80),
  department: z.string().trim().min(2, 'Department is required').max(60),
  available: z.boolean().default(true),
  maxDuties: z.coerce.number().int().min(0, 'Maximum duties cannot be negative').max(20, 'Maximum 20 duties'),
  email: z.string().trim().email('Enter a valid email address').max(120).optional().or(z.literal('')),
  phone: z.string().trim().max(24).optional().or(z.literal('')),
});

function decorate() {
  const invigilators = listInvigilators();
  const unavailability = listUnavailability();
  return invigilators.map((invigilator) => ({
    ...invigilator,
    duties: dutyCountForInvigilator(invigilator.id),
    unavailability: unavailability.filter((u) => u.invigilatorId === invigilator.id),
  }));
}

invigilatorsRouter.get(
  '/',
  asyncHandler((_req, res) => {
    const invigilators = decorate();
    res.json({
      invigilators,
      total: invigilators.length,
      available: invigilators.filter((i) => i.available).length,
      totalDuties: invigilators.reduce((sum, i) => sum + i.duties, 0),
    });
  }),
);

invigilatorsRouter.post(
  '/',
  asyncHandler((req, res) => {
    const body = parseBody(invigilatorSchema, req.body);
    if (findInvigilatorByEmployeeId(body.employeeId)) {
      throw new ApiError(409, `Employee ID ${body.employeeId} already exists.`);
    }
    const invigilator = createInvigilator({
      ...body,
      email: body.email || null,
      phone: body.phone || null,
    });
    logActivity('invigilator', `Added invigilator ${invigilator.employeeId} — ${invigilator.fullName}`);
    res.status(201).json({ invigilator: { ...invigilator, duties: 0, unavailability: [] } });
  }),
);

invigilatorsRouter.put(
  '/:id',
  asyncHandler((req, res) => {
    const existing = getInvigilator(req.params.id);
    if (!existing) throw new ApiError(404, 'Invigilator not found');
    const body = parseBody(invigilatorSchema, req.body);
    const clash = findInvigilatorByEmployeeId(body.employeeId);
    if (clash && clash.id !== existing.id) {
      throw new ApiError(409, `Employee ID ${body.employeeId} is already used by another invigilator.`);
    }
    const invigilator = updateInvigilator(existing.id, {
      ...body,
      email: body.email || null,
      phone: body.phone || null,
    });
    logActivity('invigilator', `Updated invigilator ${body.employeeId} — ${body.fullName}`);
    res.json({ invigilator });
  }),
);

invigilatorsRouter.delete(
  '/:id',
  asyncHandler((req, res) => {
    const existing = getInvigilator(req.params.id);
    if (!existing) throw new ApiError(404, 'Invigilator not found');
    deleteInvigilator(existing.id);
    logActivity('invigilator', `Removed invigilator ${existing.employeeId} — ${existing.fullName}`);
    res.json({ ok: true });
  }),
);

invigilatorsRouter.post(
  '/:id/unavailability',
  asyncHandler((req, res) => {
    const existing = getInvigilator(req.params.id);
    if (!existing) throw new ApiError(404, 'Invigilator not found');
    const body = parseBody(
      z
        .object({
          examDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
          startTime: z.string().regex(timePattern, 'Start time must be HH:MM'),
          endTime: z.string().regex(timePattern, 'End time must be HH:MM'),
          reason: z.string().trim().max(120).optional().or(z.literal('')),
        })
        .refine((value) => value.endTime > value.startTime, {
          message: 'End time must be after the start time',
          path: ['endTime'],
        }),
      req.body,
    );
    addUnavailability({
      invigilatorId: existing.id,
      examDate: body.examDate,
      startTime: body.startTime,
      endTime: body.endTime,
      reason: body.reason || null,
    });
    logActivity(
      'invigilator',
      `Marked ${existing.fullName} unavailable on ${body.examDate} ${body.startTime}–${body.endTime}`,
    );
    res.status(201).json({ invigilator: getInvigilator(existing.id), unavailability: listUnavailability(existing.id) });
  }),
);

invigilatorsRouter.delete(
  '/:id/unavailability/:slotId',
  asyncHandler((req, res) => {
    const existing = getInvigilator(req.params.id);
    if (!existing) throw new ApiError(404, 'Invigilator not found');
    removeUnavailability(req.params.slotId);
    res.json({ unavailability: listUnavailability(existing.id) });
  }),
);
