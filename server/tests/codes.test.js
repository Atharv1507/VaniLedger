import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseNote, applyCorrection } from '../src/services/parser/index.js';
import { ctx, products, productId } from './fixtures.js';

const items = (d) => d.items.map((it) => [it.product.sku, it.quantity.value]);

test('item code with a count unit: exact product, unit quantity', () => {
  const d = parseNote('Ramesh ko AP-TRC-10L 5 bucket bhejo', ctx('en'));
  assert.equal(d.action.type, 'dispatch');
  assert.deepEqual(items(d), [['AP-TRC-10L', 5]]);
  assert.equal(d.product.confidence, 0.99);
  assert.equal(d.ready, true);
});

test('the pack size inside a code is not read as a quantity or size', () => {
  const d = parseNote('Ramesh ko AP-PRM-1L 12', ctx('en'));
  assert.deepEqual(items(d), [['AP-PRM-1L', 12]]);
  assert.equal(d.quantity.unit, 'box');
  assert.ok(d.quantity.confidence >= 0.85, 'a number beside a code is trusted');
});

for (const text of [
  '10 AP-PRM-1L aur 2 AP-PRM-4L',
  'AP-PRM-1L x 10, AP-PRM-4L x 2',
  '10 AP-PRM-1L 2 AP-PRM-4L',
  'AP-PRM-1L 10 AP-PRM-4L 2',
  '10x AP-PRM-1L, 2x AP-PRM-4L',
  '1. AP-PRM-1L qty 10\n2. AP-PRM-4L qty 2',
]) {
  test(`several codes in one message: ${JSON.stringify(text)}`, () => {
    const d = parseNote(`Ramesh\n${text}`, ctx('en'));
    assert.equal(d.action.type, 'dispatch');
    assert.deepEqual(items(d), [['AP-PRM-1L', 10], ['AP-PRM-4L', 2]]);
  });
}

for (const written of ['AP-PRM-1L', 'ap-prm-1l', 'APPRM1L', 'ap prm 1l', 'AP/PRM/1L', 'ap.prm.1l']) {
  test(`code spellings: ${written}`, () => {
    const d = parseNote(`Ramesh ko ${written} 3 box`, ctx('en'));
    assert.deepEqual(items(d), [['AP-PRM-1L', 3]]);
  });
}

test('rate question by code', () => {
  const d = parseNote('AP-PRM-4L ka rate kya hai', ctx('en', { hintCustomerId: 1, lockCustomer: true }));
  assert.equal(d.action.type, 'quote');
  assert.equal(d.product.id, productId('AP-PRM-4L'));
});

test('cancel by code', () => {
  const d = parseNote('AP-PRM-1L cancel karo', ctx('en', { hintCustomerId: 1, lockCustomer: true }));
  assert.equal(d.action.type, 'cancel');
  assert.equal(d.product.id, productId('AP-PRM-1L'));
});

test('correction by code: "product AP-PRM-4L"', () => {
  const c = ctx('en');
  const fixed = applyCorrection(parseNote('Ramesh ko 10 box primer', c), 'product AP-PRM-4L', c);
  assert.equal(fixed.product.id, productId('AP-PRM-4L'));
  assert.equal(fixed.quantity.value, 10);
});

// Codes that look like ordinary words must not swallow them.
const extra = [
  { id: 901, sku: 'BAG-20', name: 'Jute Bag 20', brand: null, unit: 'piece', price: 40, aliases: [] },
  { id: 902, sku: '1023', name: 'Masking Tape 1 inch', brand: null, unit: 'piece', price: 35, aliases: [] },
  { id: 903, sku: 'ROLLER', name: 'Foam Roller', brand: null, unit: 'piece', price: 120, aliases: [] },
];
const ctxExtra = (more = {}) => ({ ...ctx('en', more), products: [...products, ...extra] });

test('a two-part code is not matched across a space ("bag 20" is not BAG-20)', () => {
  const d = parseNote('Shinde ko cement bag 20 bhejo', ctxExtra());
  assert.ok(!d.items.some((it) => it.product.sku === 'BAG-20'));
  assert.deepEqual(items(parseNote('Shinde ko BAG-20 x 5', ctxExtra())), [['BAG-20', 5]]);
});

test('an all-digit code needs a marker ("code 1023", "#1023")', () => {
  assert.ok(!parseNote('Shinde ko 1023 bhejo', ctxExtra()).items.some((it) => it.product.sku === '1023'));
  assert.deepEqual(items(parseNote('Shinde ko code 1023 x 4', ctxExtra())), [['1023', 4]]);
  assert.deepEqual(items(parseNote('Shinde ko #1023 4', ctxExtra())), [['1023', 4]]);
});

test('a one-word code with no digits is never matched as a code', () => {
  const d = parseNote('Shinde ko roller 2', ctxExtra());
  assert.ok(!d.items.some((it) => it.product.byCode));
});

test('ordinary messages are unchanged when no code is present', () => {
  const d = parseNote('Suresh ko 5 bori putty kal', ctx('en'));
  assert.deepEqual(items(d), [['JK-PTY-20KG', 5]]);
  assert.ok(!d.product.byCode);
});
