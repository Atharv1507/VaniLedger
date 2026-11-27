import Contact from '../models/Contact.js';

/** Simulated device address book (desktop / iPhone fallback for the Contact Picker API). */
export function listContacts(req, res) {
  res.json({ contacts: Contact.all() });
}
