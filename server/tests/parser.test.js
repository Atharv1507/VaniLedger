import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseNote, applyCorrection } from '../src/services/parser/index.js';
import { transliterate } from '../src/services/parser/transliterate.js';
import { ctx, productId } from './fixtures.js';

const cases = [
  // [language, transcript, expected]
  ['en', 'Ramesh Traders ko 10 box Asian Paints primer bhejna hai Friday tak, aur 5,000 balance pending hai',
    { customer: 1, sku: 'AP-PRM-1L', qty: 10, unit: 'box', date: '2026-12-04', amount: 5000, action: 'dispatch' }],
  ['hi', 'रमेश ट्रेडर्स को 10 बॉक्स प्राइमर भेजना है फ्राइडे तक, 5000 पेंडिंग',
    { customer: 1, sku: 'AP-PRM-1L', qty: 10, date: '2026-12-04', amount: 5000 }],
  ['hi', 'सुरेश को पांच बोरी पुट्टी कल भेजो', { customer: 2, sku: 'JK-PTY-20KG', qty: 5, unit: 'bag', date: '2026-11-28' }],
  ['mr', 'शिंदे यांना पन्नास पिशवी सिमेंट उद्या पाठवा, दहा हजार बाकी',
    { customer: 5, sku: 'UT-CEM-50KG', qty: 50, unit: 'bag', date: '2026-11-28', amount: 10000 }],
  ['gu', 'ગૌડા ને બે ડોલ ટ્રેક્ટર આજે મોકલવાના છે', { customer: 7, sku: 'AP-TRC-10L', qty: 2, unit: 'bucket', date: '2026-11-27' }],
  ['ta', 'முருகனுக்கு பத்து பெட்டி பிரைமர் வெள்ளிக்கிழமை அனுப்பு, ஐந்தாயிரம் பாக்கி',
    { customer: 6, qty: 10, unit: 'box', date: '2026-12-04', amount: 5000, ambiguousProduct: true }],
  ['kn', 'ಗೌಡ ಅವರಿಗೆ ಹತ್ತು ಬಕೆಟ್ ಟ್ರ್ಯಾಕ್ಟರ್ ನಾಳೆ ಕಳಿಸು, ಐದು ಸಾವಿರ ಬಾಕಿ',
    { customer: 7, sku: 'AP-TRC-10L', qty: 10, unit: 'bucket', date: '2026-11-28', amount: 5000 }],
  ['en', 'send 4 bucket weathercoat to murugan next week, 2.5 lakh due',
    { customer: 6, sku: 'BG-WCO-10L', qty: 4, date: '2026-12-04', amount: 250000 }],
  ['en', 'Khan Contractors se 12,500 rupaye lene hai, kal call karna',
    { customer: 8, amount: 12500, action: 'collect', date: '2026-11-28', callback: true }],
  ['en', 'Khan bhai ne 3000 advance diya', { customer: 8, amount: 3000, amountKind: 'received', action: 'received' }],
  ['en', 'Suresh ko paanch dabba enamel 15 tarikh tak', { customer: 2, qty: 5, unit: 'box', date: '2026-12-15', ambiguousProduct: true }],
  ['en', 'Gowda ko 2 dozen chota brush agle somvar', { customer: 7, sku: 'GN-BRS-2IN', qty: 2, unit: 'dozen', date: '2026-11-30' }],
  ['en', 'Shinde ko apex ke 3 bucket 3 din mein', { customer: 5, sku: 'AP-APX-20L', qty: 3, date: '2026-11-30' }],
  ['en', 'Murugan anna ko 20 tin luxol, dhai hazaar baaki', { customer: 6, sku: 'BG-ENM-1L', qty: 20, unit: 'tin', amount: 2500 }],
  ['en', 'Patel ko 5 bucket apex', { ambiguousCustomer: true, sku: 'AP-APX-20L', qty: 5 }],
];

for (const [lang, text, exp] of cases) {
  test(`[${lang}] ${text}`, () => {
    const d = parseNote(text, ctx(lang));
    if (exp.customer) assert.equal(d.customer.id, exp.customer, `customer: got ${d.customer.name}`);
    if (exp.ambiguousCustomer) assert.ok(d.customer.ambiguous && d.issues.includes('AMBIGUOUS_CUSTOMER'));
    if (exp.sku) assert.equal(d.product.id, productId(exp.sku), `product: got ${d.product.name} (${JSON.stringify(d.product.candidates)})`);
    if (exp.ambiguousProduct) {
      assert.ok(d.product.ambiguous, 'product should be ambiguous');
      assert.equal(d.product.candidates.length, 3, 'top-3 candidates offered');
      assert.ok(d.issues.includes('AMBIGUOUS_PRODUCT'));
    }
    if (exp.qty !== undefined) assert.equal(d.quantity.value, exp.qty);
    if (exp.unit) assert.equal(d.quantity.unit, exp.unit);
    if (exp.date) assert.equal(d.deliveryDate.value, exp.date);
    if (exp.amount !== undefined) assert.equal(d.amount.value, exp.amount);
    if (exp.amountKind) assert.equal(d.amount.kind, exp.amountKind);
    if (exp.action) assert.equal(d.action.type, exp.action);
    if (exp.callback) assert.equal(d.action.callback, true);
  });
}

test('noisy audio withholds numbers and SKU instead of guessing', () => {
  const d = parseNote('Ramesh ko 10 box primer, 5000 pending', ctx('en', { sttConfidence: 0.52 }));
  assert.ok(d.issues.includes('NOISY_AUDIO'));
  assert.equal(d.quantity.value, null);
  assert.equal(d.amount.value, null);
  assert.equal(d.product.id, null);
});

test('a bare number without a unit is flagged low-confidence', () => {
  const d = parseNote('Suresh ko 7 tractor', ctx('en'));
  assert.equal(d.quantity.value, 7);
  assert.ok(d.issues.includes('LOW_CONFIDENCE_QTY'));
});

test('partial corrections change one field only', () => {
  const base = parseNote('Ramesh ko 10 box chota primer Friday tak, 5000 pending', ctx('en'));
  const q = applyCorrection(base, 'change quantity to 15', ctx('en'));
  assert.equal(q.quantity.value, 15);
  assert.equal(q.deliveryDate.value, base.deliveryDate.value);
  assert.equal(q.amount.value, 5000);
  assert.equal(applyCorrection(base, 'quantity pandrah karo', ctx('en')).quantity.value, 15);
  assert.equal(applyCorrection(base, 'date Monday kar do', ctx('en')).deliveryDate.value, '2026-11-30');
  assert.equal(applyCorrection(base, 'pending 3000', ctx('en')).amount.value, 3000);
  assert.equal(applyCorrection(base, 'product tractor', ctx('en')).product.id, productId('AP-TRC-10L'));
  assert.equal(applyCorrection(base, '20 box kar do', ctx('en')).quantity.value, 20);
  assert.equal(applyCorrection(base, 'मात्रा 12 करो', ctx('hi')).quantity.value, 12);
});

test('transliterator romanises all four scripts', () => {
  assert.equal(transliterate('रमेश'), 'ramesh');
  assert.equal(transliterate('பத்து'), 'pattu');
  assert.equal(transliterate('ಹತ್ತು'), 'hattu');
  assert.equal(transliterate('દસ'), 'das');
  assert.equal(transliterate('५०००'), '5000');
});

test('an exact full name wins over a look-alike customer', () => {
  const withDup = ctx('en');
  withDup.customers = [...withDup.customers, { id: 9, name: 'Ramesh Bhai Traders', aliases: [] }];
  assert.equal(parseNote('Ramesh Traders ko 10 box primer', withDup).customer.id, 1);
  assert.equal(parseNote('Ramesh Bhai Traders ko 10 box primer', withDup).customer.id, 9);
  assert.ok(parseNote('Ramesh ko 10 box primer', withDup).customer.ambiguous);
});

test('names that look like weekdays are not read as dates', () => {
  const d = parseNote('Shinde ko 5 bag cement', ctx('mr'));
  assert.equal(d.deliveryDate.value, null);
  assert.equal(d.customer.id, 5);
});

test('fluent nonsense from very noisy audio is treated as noisy', () => {
  const d = parseNote("Ramiul's Tata's Good Emboss, Trinobejme, Hydeeta, or 5,000 Ten Din Hai", ctx('en', { sttConfidence: 1 }));
  assert.ok(d.issues.includes('NOISY_AUDIO'));
  assert.equal(d.amount.value, null);
});

test('a clean Whisper transcript is not flagged', () => {
  const d = parseNote('Ramesh Traders Go 10 box primer, Bejna Hai Friday Tark, Aur 5000 Pending Hai', ctx('en', { sttConfidence: 1 }));
  assert.deepEqual(d.issues, []);
  assert.equal(d.product.id, 1);
  assert.equal(d.quantity.value, 10);
});

test('audio that yields only numbers and no known customer or item is noisy', () => {
  const d = parseNote('3255-2500,', ctx('hi', { sttConfidence: 1 }));
  assert.ok(d.issues.includes('NOISY_AUDIO'));
  assert.equal(d.amount.value, null);
});

test('a Sarvam transcript (no confidence score) still gets the noise check', () => {
  const garbage = parseNote('ramiul tatas good emboss trinobejme 5000', ctx('en', { fromAudio: true }));
  assert.ok(garbage.issues.includes('NOISY_AUDIO'));
  const clean = parseNote('रमेश ट्रेडर्स को 10 box primer भेजना है Friday तक, 5000 pending', ctx('hi', { fromAudio: true }));
  assert.deepEqual(clean.issues, []);
  assert.equal(clean.quantity.value, 10);
});

test('accented Latin from the speech engine is normalised', () => {
  const d = parseNote('Suresh Koo Paanch Bori Putti Kal Bhéjo, aath hazaar baaki.', ctx('hi', { fromAudio: true }));
  assert.equal(d.customer.id, 2);
  assert.equal(d.quantity.value, 5);
  assert.equal(d.amount.value, 8000);
  assert.deepEqual(d.issues, []);
});

test('Indian trade units are recognised as quantities', () => {
  const cases = [
    ['Shinde ko 50 katta cement kal', 50, 'bag'],
    ['Shinde ko pachas bora cement', 50, 'bag'],
    ['Suresh ko 4 gaddi chota brush', 4, 'bundle'],
    ['Khan ko 12 carton fevicol', 12, 'carton'],
    ['Gowda ko 2 darjan roller', 2, 'dozen'],
    ['Murugan ko 3 peepa nc thinner', 3, 'drum'],
    ['Ramesh ko 10 khokha primer', 10, 'khokha'], // unknown word between number and item → kept as the unit
  ];
  for (const [text, qty, unit] of cases) {
    const d = parseNote(text, ctx('en'));
    assert.equal(d.quantity.value, qty, text);
    assert.equal(d.quantity.unit, unit, text);
    assert.ok(!d.issues.includes('LOW_CONFIDENCE_QTY') && !d.issues.includes('MISSING_QTY'), `${text}: ${d.issues}`);
  }
});

test('intent: change requests keep the NEW value and remember the old one', () => {
  for (const [text, oldQty, qty] of [
    ['30 bag ki jagah 25 bag cement, 50 kg wala', 30, 25],
    ['Primer 10 nahi 12 box kar dena', 10, 12],
    ['change 30 to 25 bag cement', 30, 25],
    ['25 bag instead of 30 bag cement', 30, 25],
    ['30 se 25 bag kar do cement', 30, 25],
  ]) {
    const d = parseNote(text, ctx('en', { hintCustomerId: 8 }));
    assert.equal(d.action.type, 'revise', text);
    assert.equal(d.revision.oldQty, oldQty, text);
    assert.equal(d.quantity.value, qty, text);
  }
  const date = parseNote('kal ki jagah parso bhejna', ctx('en', { hintCustomerId: 8 }));
  assert.equal(date.action.type, 'revise');
  assert.equal(date.deliveryDate.value, '2026-11-29');
});

test('intent: cancellations in several phrasings', () => {
  for (const text of ['Khan ka cement order cancel kar do', 'cement mat bhejna', 'apex nahi chahiye ab', 'order rehne do']) {
    assert.equal(parseNote(text, ctx('en', { hintCustomerId: 8 })).action.type, 'cancel', text);
  }
});

test('a category word ("cement") never silently picks one SKU for a customer with no history', () => {
  const d = parseNote('Murugan ko 50 bag cement', ctx('en'));
  assert.ok(d.product.ambiguous);
  assert.ok(d.issues.includes('AMBIGUOUS_PRODUCT'));
  // …but a customer's own history settles it
  assert.equal(parseNote('Shinde ko 50 bag cement', ctx('en')).product.id, productId('UT-CEM-50KG'));
});

test('multi-item: several products in one note become one order with many items', () => {
  const d = parseNote('Ramesh ko 10 box primer aur 5 bucket tractor Friday tak, 5000 pending', ctx('en'));
  assert.equal(d.items.length, 2);
  assert.deepEqual(d.items.map((i) => [i.product.id, i.quantity.value, i.quantity.unit]),
    [[productId('AP-PRM-1L'), 10, 'box'], [productId('AP-TRC-10L'), 5, 'bucket']]);
  assert.equal(d.deliveryDate.value, '2026-12-04');
  assert.equal(d.amount.value, 5000);
  assert.equal(d.action.type, 'dispatch');
});

test('multi-item: a WhatsApp list with bullets and new lines', () => {
  const msg = 'Bhai ye maal bhej do kal:\n1. Apex 4 bucket\n2. putty 10 bori\n3) chota roller 6 piece\n- 2 dabba chota primer';
  const d = parseNote(msg, ctx('en', { hintCustomerId: 2 }));
  assert.deepEqual(d.items.map((i) => [i.product.id, i.quantity.value]), [
    [productId('AP-APX-20L'), 4], [productId('JK-PTY-20KG'), 10], [productId('GN-ROL-4IN'), 6], [productId('AP-PRM-1L'), 2],
  ]);
  assert.equal(d.deliveryDate.value, '2026-11-28');
  assert.deepEqual(d.issues, []);
});

test('multi-item: comma list, and an unclear item is flagged without losing the others', () => {
  const d = parseNote('Murugan ko primer 10 box, tractor 5 bucket, 20 tin enamel', ctx('en'));
  assert.equal(d.items.length, 3);
  assert.equal(d.items[1].product.id, productId('AP-TRC-10L'));
  assert.ok(d.items[2].product.ambiguous); // which enamel?
  assert.ok(d.issues.includes('AMBIGUOUS_PRODUCT'));
});

test('multi-item: speech-engine commas inside one item do not split it', () => {
  const d = parseNote('Ramesh Traders, 10 box, primer, Shukravar, 5000 baaki', ctx('en', { fromAudio: true }));
  assert.equal(d.items.length, 1);
  assert.equal(d.items[0].quantity.value, 10);
  assert.equal(d.items[0].product.id, productId('AP-PRM-1L'));
  assert.equal(d.amount.value, 5000);
});

test('multi-item: a correction that names an item changes only that item', () => {
  const base = parseNote('Ramesh ko 10 box chota primer aur 5 bucket tractor', ctx('en'));
  const fixed = applyCorrection(base, 'tractor 8 bucket karo', ctx('en'));
  assert.equal(fixed.items[0].quantity.value, 10);
  assert.equal(fixed.items[1].quantity.value, 8);
});

test('filler words never match a product ("wala" is not WallMaxx)', () => {
  const d = parseNote('kal wala order cancel kar do', ctx('en', { hintCustomerId: 7 }));
  assert.equal(d.action.type, 'cancel');
  assert.equal(d.items.length, 0);
  assert.equal(d.deliveryDate.value, '2026-11-28');
});

test('an item that is not in the catalog is kept as a NEW item, not thrown away', () => {
  const d = parseNote('Khan ko 20 bag river sand aur 10 box primer bhejo kal', ctx('en'));
  assert.equal(d.items.length, 2);
  assert.equal(d.items[0].product.id, null);
  assert.equal(d.items[0].product.newItem.name, 'River Sand');
  assert.equal(d.items[0].quantity.value, 20);
  assert.equal(d.items[0].quantity.unit, 'bag');
  assert.ok(d.issues.includes('NEW_ITEM'));
  assert.ok(!d.issues.includes('UNKNOWN_PRODUCT'));
});

test('a word that only sounds like a customer name is not taken as the customer', () => {
  const d = parseNote('20 bag river sand aur 10 box chota primer bhejo kal', ctx('en', { hintCustomerId: 8 }));
  assert.equal(d.customer.id, 8);
  assert.equal(d.items[0].product.newItem.name, 'River Sand');
});

test('items listed without "aur" become separate lines; "kal tak" misheard as "paltak" is still tomorrow', () => {
  const r = parseNote('Gauda ko chaar bucket tractor do darjan chhota brush aur bis bag riversani paltak.', ctx());
  assert.equal(r.customer.name, 'Gowda Interiors');
  assert.deepEqual(r.items.map((it) => [it.quantity.value, it.quantity.unit]), [[4, 'bucket'], [2, 'dozen'], [20, 'bag']]);
  assert.match(r.items[0].product.name, /Tractor/);
  assert.match(r.items[1].product.name, /Brush/);
  assert.ok(r.items[2].product.newItem);
  assert.equal(r.deliveryDate.value, '2026-11-28');
});

test('sizes and changes never split an item, and "maal tak" is not a date', () => {
  assert.equal(parseNote('Suresh ko 10 bag cement 50 kg wala kal bhejna', ctx()).items.length, 1);
  assert.equal(parseNote('30 bag ki jagah 25 bag cement, 50 kg wala', ctx()).items.length, 1);
  assert.equal(parseNote('Khan ko maal tak 5 bag cement', ctx()).deliveryDate.value, null);
});

test('speech-engine spellings of trade words still parse (Apex transcripts)', () => {
  const a = parseNote('Gauda ko chaar bucket tractor, do darjan chhota brush aur bis bad river se end kal tak.', ctx());
  assert.deepEqual(a.items.map((it) => [it.quantity.value, it.quantity.unit]), [[4, 'bucket'], [2, 'dozen'], [20, 'bag']]);
  assert.equal(a.items[2].product.newItem.name, 'River Sand');
  const b = parseNote('Suresh ko paanch dabae naamil kal bhejna.', ctx());
  assert.equal(b.items[0].quantity.unit, 'box');
  assert.ok(b.items[0].product.candidates.every((c) => /Enamel/.test(c.name)));
});

test('vowel-mangled trade words still find the product ("innaamal", "animal" → enamel)', () => {
  for (const heard of ['innaamal', 'animal', 'naamil', 'inamel']) {
    const r = parseNote(`Suresh ko paanch tappa ${heard} bhejna hai kalta.`, ctx());
    assert.equal(r.items.length, 1, heard);
    assert.ok(r.items[0].product.candidates.length && r.items[0].product.candidates.every((c) => /Enamel/.test(c.name)), heard);
    assert.equal(r.deliveryDate.value, '2026-11-28', heard);
  }
});
