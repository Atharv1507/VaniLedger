import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const serverRoot = path.resolve(here, '../..');

// Every setting has a safe default so the app starts with no .env file.
const config = {
  port: Number(process.env.PORT) || 3000,
  dbPath: process.env.DB_PATH || path.join(serverRoot, 'data', 'vaniledger.db'),
  whisperUrl: (process.env.WHISPER_URL || 'http://localhost:8080').replace(/\/$/, ''),
  whisperMultiUrl: (process.env.WHISPER_MULTI_URL || process.env.WHISPER_URL || 'http://localhost:8080').replace(/\/$/, ''),
  whisperApexUrl: (process.env.WHISPER_APEX_URL || 'http://localhost:8082').replace(/\/$/, ''),
  whisperModel: process.env.WHISPER_MODEL || 'small-q5_1',
  // Sarvam (Indian speech AI) is used when a key is present; otherwise self-hosted Whisper.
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
