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
  const stt = await sttStatus();
  console.log(stt.state === 'ready'
    ? `Speech engine: Sarvam ${stt.model}`
    : 'Speech engine: off. Set SARVAM_API_KEY to turn on voice notes (typing still works).');
});
