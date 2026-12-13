import 'dotenv/config';
import { createApp } from './app';
import { dbFilePath } from './db';
import { aiStatus } from './services/ai';

const port = Number(process.env.PORT ?? 4000);
const app = createApp();

const server = app.listen(port, () => {
  const ai = aiStatus();
  console.log('');
  console.log('  ExamFlow AI — Intelligent Planning. Conflict-Free Seating. Smarter Examinations.');
  console.log('  ----------------------------------------------------------------');
  console.log(`  API      : http://localhost:${port}/api/health`);
  console.log(`  Database : ${dbFilePath()}`);
  console.log(`  AI       : ${ai.mode === 'gemini' ? `Gemini (${ai.model})` : 'local analyst (no GEMINI_API_KEY)'}`);
  if (process.env.NODE_ENV !== 'production') {
    console.log('  Frontend : http://localhost:5173  (npm run dev)');
  }
  console.log('');
});

function shutdown(signal: string) {
  console.log(`\n  ${signal} received — closing ExamFlow AI.`);
  server.close(() => process.exit(0));
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
