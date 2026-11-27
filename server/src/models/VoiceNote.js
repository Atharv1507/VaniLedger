import { getDb } from '../db/connection.js';

/** Only the transcript and extracted fields are kept – never the audio. */
const VoiceNote = {
  create({ customerId, transcript, language, fields }) {
    const info = getDb().prepare('INSERT INTO voice_notes (customer_id, transcript, language, fields) VALUES (?, ?, ?, ?)')
      .run(customerId, transcript, language, JSON.stringify(fields || {}));
    return info.lastInsertRowid;
  },
};

export default VoiceNote;
