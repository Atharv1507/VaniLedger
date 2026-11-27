import config from './config/index.js';
import { getDb } from './db/connection.js';
import { seedDatabase } from './db/seed.js';
import { createApp } from './app.js';
import { sttStatus } from './services/stt/index.js';

getDb();
const { seeded } = seedDatabase();
if (seeded) console.log('Seeded demo merchant data.');

const app = createApp();
app.listen(config.port, '0.0.0.0', async () => {
  console.log(`VaniLedger running on http://localhost:${config.port}`);
  const stt = await sttStatus({ force: true });
  console.log(stt.provider === 'sarvam'
    ? `Speech engine: Sarvam ${stt.model} (Whisper backup: ${stt.fallback})`
    : `Speech engine: self-hosted Whisper at ${config.whisperUrl}: ${stt.state} (set SARVAM_API_KEY for Sarvam)`);
});
