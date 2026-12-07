import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const serverRoot = path.resolve(here, '../..');

// Every setting has a safe default so the app starts with no .env file.
const config = {
  port: Number(process.env.PORT) || 3000,
  dbPath: process.env.DB_PATH || path.join(serverRoot, 'data', 'vaniledger.db'),
  // Speech-to-text: Sarvam (Indian speech AI). Voice notes need SARVAM_API_KEY.
  sarvamApiKey: (process.env.SARVAM_API_KEY || '').trim(),
  sarvamModel: process.env.SARVAM_MODEL || 'saaras:v4',
  sarvamMode: process.env.SARVAM_MODE || 'codemix',
  sarvamUrl: process.env.SARVAM_URL || 'https://api.sarvam.ai/speech-to-text',
  clientDist: process.env.CLIENT_DIST || path.resolve(serverRoot, '..', 'client', 'dist'),
  timezone: process.env.TZ || 'Asia/Kolkata',
  seedDir: path.join(serverRoot, 'src', 'db', 'seed'),
  // Below this confidence we never trust a number or SKU (brief: "never guess numbers").
  confidenceThreshold: 0.75,
};

export default config;
