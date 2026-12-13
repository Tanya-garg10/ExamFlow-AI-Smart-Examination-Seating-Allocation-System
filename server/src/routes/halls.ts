import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler, ApiError, parseBody } from '../http';
import {
  createHall,
  deleteHall,
  findHallByCode,
  getHallWithSeats,
  listHalls,
  logActivity,
  setBlockedSeats,
  updateHall,
} from '../repo';
import { getDb } from '../db';

export const hallsRouter = Router();

const hallSchema = z.object({
  name: z.string().trim().min(2, 'Hall name must be at least 2 characters').max(60),
  code: z
    .string()
    .trim()
    .min(2, 'Hall identifier must be at least 2 characters')
    .max(16, 'Hall identifier is too long')
    .regex(/^[A-Za-z0-9\-]+$/, 'Hall identifier may contain letters, numbers and dashes only'),
  building: z.string().trim().max(60).optional().or(z.literal('')),
  rows: z.coerce.number().int('Rows must be a whole number').min(1, 'At least 1 row is required').max(20, 'Maximum 20 rows'),
  columns: z.coerce
    .number()
    .int('Columns must be a whole number')
    .min(1, 'At least 1 column is required')
    .max(20, 'Maximum 20 columns'),
  isAvailable: z.boolean().default(true),
  invigilatorsRequired: z.coerce
    .number()
    .int('Invigilators per hall must be a whole number')
    .min(0, 'Cannot be negative')
    .max(5, 'Maximum 5 invigilators per hall'),
});

hallsRouter.get(
  '/',
  asyncHandler((_req, res) => {
    res.json({ halls: listHalls(true) });
  }),
);

hallsRouter.get(
  '/:id',
  asyncHandler((req, res) => {
    const hall = getHallWithSeats(req.params.id);
    if (!hall) throw new ApiError(404, 'Hall not found');
    res.json({ hall });
  }),
);

hallsRouter.post(
  '/',
  asyncHandler((req, res) => {
    const body = parseBody(hallSchema, req.body);
    if (findHallByCode(body.code)) {
      throw new ApiError(409, `Hall identifier ${body.code.toUpperCase()} already exists.`);
    }
    const hall = createHall({
      ...body,
      building: body.building || null,
    });
    logActivity('hall', `Created hall ${hall.name} (${hall.code}) — ${hall.rows * hall.columns} seats`);
    res.status(201).json({ hall: getHallWithSeats(hall.id) });
  }),
);

hallsRouter.put(
  '/:id',
  asyncHandler((req, res) => {
    const existing = getHallWithSeats(req.params.id);
    if (!existing) throw new ApiError(404, 'Hall not found');
    const body = parseBody(hallSchema, req.body);
    const clash = findHallByCode(body.code);
    if (clash && clash.id !== existing.id) {
      throw new ApiError(409, `Hall identifier ${body.code.toUpperCase()} is already used by ${clash.name}.`);
    }

    // A hall that is referenced by an examination keeps its seats, but shrinking the grid
    // could strand an existing allocation — block that explicitly instead of silently.
    const allocationCount = getDb()
      .prepare('SELECT COUNT(*) AS c FROM seating_allocations WHERE hall_id = ?')
      .get(existing.id) as { c: number } | undefined;
    if (Number(allocationCount?.c ?? 0) > 0 && (body.rows < existing.rows || body.columns < existing.columns)) {
      throw new ApiError(
        409,
        'This hall already holds seats in a generated allocation. Clear that allocation before shrinking the layout.',
      );
    }

    const hall = updateHall(existing.id, {
      ...body,
      building: body.building || null,
    });
    logActivity('hall', `Updated hall ${body.name} (${body.code})`);
    res.json({ hall: hall ? getHallWithSeats(hall.id) : null });
  }),
);

hallsRouter.put(
  '/:id/blocked',
  asyncHandler((req, res) => {
    const existing = getHallWithSeats(req.params.id);
    if (!existing) throw new ApiError(404, 'Hall not found');
    const body = parseBody(
      z.object({
        positions: z
          .array(
            z.object({
              row: z.coerce.number().int().min(0),
              col: z.coerce.number().int().min(0),
            }),
          )
          .max(400, 'Too many blocked seats'),
      }),
      req.body,
    );
    const invalid = body.positions.filter((p) => p.row >= existing.rows || p.col >= existing.columns);
    if (invalid.length > 0) {
      throw new ApiError(422, 'Blocked seat positions must fall inside the hall grid.');
    }
    const hall = setBlockedSeats(existing.id, body.positions);
    logActivity('hall', `Updated blocked seats for ${existing.name} — ${body.positions.length} blocked`);
    res.json({ hall });
  }),
);

hallsRouter.delete(
  '/:id',
  asyncHandler((req, res) => {
    const existing = getHallWithSeats(req.params.id);
    if (!existing) throw new ApiError(404, 'Hall not found');
    const examUse = getDb()
      .prepare("SELECT COUNT(*) AS c FROM examinations WHERE hall_ids LIKE ?")
      .get(`%"${existing.id}"%`) as { c: number } | undefined;
    if (Number(examUse?.c ?? 0) > 0) {
      throw new ApiError(
        409,
        `${existing.name} is assigned to ${examUse?.c} examination(s). Remove it from those examinations first.`,
      );
    }
    deleteHall(existing.id);
    logActivity('hall', `Deleted hall ${existing.name} (${existing.code})`);
    res.json({ ok: true });
  }),
);
