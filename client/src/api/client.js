export class ApiError extends Error {
  constructor(message, status, code, data) {
    super(message);
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

async function request(path, { method = 'GET', body, form } = {}) {
  const init = { method, headers: {} };
  if (form) init.body = form;
  else if (body !== undefined) {
    init.headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(body);
  }
  let res;
  try {
    res = await fetch(`/api${path}`, init);
  } catch {
    throw new ApiError('Cannot reach the server. Check your connection.', 0, 'NETWORK');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error || `Request failed (${res.status})`, res.status, data.code, data);
  return data;
}

const json = (method) => (path, body) => request(path, { method, body });
const post = json('POST');
const patch = json('PATCH');

export const api = {
  dashboard: () => request('/dashboard'),
  activity: () => request('/activity'),
  customers: () => request('/customers'),
  customer: (id) => request(`/customers/${id}`),
  createCustomer: (body) => post('/customers', body),
  importContacts: (contacts) => post('/customers/import', { contacts }),
  mergeCustomers: (keepId, dropId) => post('/customers/merge', { keepId, dropId }),
  dismissDuplicate: (aId, bId) => post('/customers/dismiss-duplicate', { aId, bId }),
  deleteCustomer: (id) => request(`/customers/${id}`, { method: 'DELETE' }),
  contacts: () => request('/contacts'),

  voiceStatus: (force) => request(`/voice/status${force ? '?force=1' : ''}`),
  transcribe(wavBlob, language) {
    const form = new FormData();
    form.append('audio', wavBlob, 'note.wav');
    form.append('language', language);
    return request('/voice/transcribe', { method: 'POST', form });
  },
  parse: (body) => post('/voice/parse', body),
  correct: (body) => post('/voice/correct', body),
  patchDraft: (body) => post('/voice/patch', body),
  confirm: (body) => post('/voice/confirm', body),

  decisions: () => request('/decisions'),
  decisionCount: () => request('/decisions/count'),
  previewDecision: (draft) => post('/decisions/preview', { draft }),
  confirmDecision: (id, draft) => post(`/decisions/${id}/confirm`, { draft }),
  dismissDecision: (id) => post(`/decisions/${id}/dismiss`, {}),

  whatsapp: (payload) => post('/whatsapp/webhook', payload),
  ignoredLog: () => request('/whatsapp/ignored'),

  catalog: (q = '') => request(`/catalog${q ? `?q=${encodeURIComponent(q)}` : ''}`),
  previewCsv(file) {
    const form = new FormData();
    form.append('file', file);
    return request('/catalog/preview', { method: 'POST', form });
  },
  importCsv(file) {
    const form = new FormData();
    form.append('file', file);
    return request('/catalog/import', { method: 'POST', form });
  },
  updateAliases: (id, aliases) => patch(`/catalog/${id}`, { aliases }),

  updateOrder: (id, body) => patch(`/orders/${id}`, body),
  updateGroup: (groupId, body) => patch(`/order-groups/${groupId}`, body),
  addGroupItem: (groupId, body) => post(`/order-groups/${groupId}/items`, body),
  updatePayment: (id, body) => patch(`/payments/${id}`, body),
  updateFollowup: (id, body) => patch(`/followups/${id}`, body),

  settings: () => request('/settings'),
  updateSettings: (body) => patch('/settings', body),
  resetDemo: (keepOnboarding = true) => post('/demo/reset', { keepOnboarding }),
  logCall: (customerId, durationSec) => post('/demo/call', { customerId, durationSec }),
};
