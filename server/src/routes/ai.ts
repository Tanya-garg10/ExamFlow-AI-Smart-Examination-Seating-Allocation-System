import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler, ApiError, parseBody } from '../http';
import { aiStatus, askAssistant, planningInsights } from '../services/ai';

export const aiRouter = Router();

aiRouter.get(
  '/status',
  asyncHandler((_req, res) => {
    res.json(aiStatus());
  }),
);

aiRouter.get(
  '/insights',
  asyncHandler((_req, res) => {
    res.json({ insights: planningInsights(), mode: aiStatus().mode });
  }),
);

const chatSchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().trim().min(1, 'Message cannot be empty').max(4000),
      }),
    )
    .min(1, 'Send at least one message')
    .max(30, 'Conversation is too long'),
});

aiRouter.post(
  '/chat',
  asyncHandler(async (req, res) => {
    const body = parseBody(chatSchema, req.body);
    const last = body.messages[body.messages.length - 1];
    if (last.role !== 'user') throw new ApiError(422, 'The last message must come from the administrator.');
    const answer = await askAssistant(body.messages);
    res.json(answer);
  }),
);
