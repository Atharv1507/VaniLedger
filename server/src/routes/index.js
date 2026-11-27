import { Router } from 'express';
import * as dashboard from '../controllers/dashboardController.js';
import * as customers from '../controllers/customerController.js';
import * as contacts from '../controllers/contactController.js';
import * as voice from '../controllers/voiceController.js';
import * as whatsapp from '../controllers/whatsappController.js';
import * as catalog from '../controllers/catalogController.js';
import * as queue from '../controllers/queueController.js';
import * as settings from '../controllers/settingsController.js';
import * as demo from '../controllers/demoController.js';
import * as decisions from '../controllers/decisionController.js';
import { audioUpload, csvUpload } from '../middleware/upload.js';

const router = Router();

router.get('/health', (req, res) => res.json({ ok: true }));
router.get('/dashboard', dashboard.getDashboard);
router.get('/activity', dashboard.getActivity);

router.get('/customers', customers.listCustomers);
router.post('/customers', customers.createCustomer);
router.post('/customers/import', customers.importContacts);
router.post('/customers/merge', customers.mergeCustomers);
router.post('/customers/dismiss-duplicate', customers.dismissDuplicate);
router.get('/customers/:id', customers.getCustomer);
router.patch('/customers/:id', customers.updateCustomer);
router.delete('/customers/:id', customers.deleteCustomer);

router.get('/contacts', contacts.listContacts);

router.get('/voice/status', voice.getStatus);
router.post('/voice/transcribe', audioUpload.single('audio'), voice.transcribeAudio);
router.post('/voice/parse', voice.parseTranscript);
router.post('/voice/correct', voice.correctDraft);
router.post('/voice/patch', voice.patchDraft);
router.post('/voice/confirm', voice.confirm);

router.get('/decisions', decisions.listDecisions);
router.get('/decisions/count', decisions.countDecisions);
router.post('/decisions/preview', decisions.previewDecision);
router.post('/decisions/:id/confirm', decisions.confirmDecision);
router.post('/decisions/:id/dismiss', decisions.dismissDecision);

router.post('/whatsapp/webhook', whatsapp.receiveWebhook);
router.get('/whatsapp/ignored', whatsapp.ignoredLog);

router.get('/catalog', catalog.listCatalog);
router.get('/catalog/sample.csv', catalog.sampleCsv);
router.post('/catalog/preview', csvUpload.single('file'), catalog.previewCsv);
router.post('/catalog/import', csvUpload.single('file'), catalog.importCsv);
router.patch('/catalog/:id', catalog.updateAliases);

router.patch('/orders/:id', queue.updateOrder);
router.patch('/order-groups/:groupId', queue.updateGroup);
router.post('/order-groups/:groupId/items', queue.addGroupItem);
router.patch('/payments/:id', queue.updatePayment);
router.patch('/followups/:id', queue.updateFollowup);

router.get('/settings', settings.getSettings);
router.patch('/settings', settings.updateSettings);
router.get('/settings/export', settings.exportData);

router.post('/demo/reset', demo.resetDemo);
router.post('/demo/call', demo.logCall);

export default router;
