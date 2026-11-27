import { test } from 'node:test';
import assert from 'node:assert/strict';
import { phoneKey, isValidIndianMobile } from '../src/services/phone.js';
import { nameSimilarity, findDuplicateCustomers, findOrderMergeCandidate } from '../src/services/dedupe.js';
import { parseCatalogCsv } from '../src/services/catalogImport.js';

test('phone numbers in every format collapse to one key', () => {
  for (const raw of ['+91 98260 41001', '098260-41001', '9826041001', '91 9826041001', '(+91) 98260 41001']) {
    assert.equal(phoneKey(raw), '9826041001');
  }
  assert.ok(isValidIndianMobile('+91 98260 41001'));
  assert.ok(!isValidIndianMobile('12345'));
});

test('similar names with different numbers are flagged, unrelated ones are not', () => {
  assert.ok(nameSimilarity('Ramesh Traders', 'Ramesh Bhai Traders') >= 0.8);
  assert.ok(nameSimilarity('Patel Paint House', 'Patel Paints House') >= 0.8);
  assert.ok(nameSimilarity('Ramesh Traders', 'Suresh Traders') < 0.8);
  const dups = findDuplicateCustomers([
    { id: 1, name: 'Ramesh Traders' }, { id: 2, name: 'Suresh Hardware' }, { id: 3, name: 'Ramesh Bhai Traders' },
  ]);
  assert.equal(dups.length, 1);
  assert.deepEqual([dups[0].a.id, dups[0].b.id], [1, 3]);
  assert.equal(findDuplicateCustomers([{ id: 1, name: 'Ramesh Traders' }, { id: 3, name: 'Ramesh Bhai Traders' }], new Set(['1:3'])).length, 0);
});

test('voice note is matched to the latest WhatsApp quote for the same item', () => {
  const draft = { customer: { id: 1 }, product: { id: 7 } };
  const msgs = [
    { id: 1, product_id: 7, direction: 'in', kind: 'quote', ts: '2026-11-20T10:00:00Z', body: 'old' },
    { id: 2, product_id: 7, direction: 'in', kind: 'quote', ts: '2026-11-27T09:00:00Z', body: 'today' },
    { id: 3, product_id: 9, direction: 'in', kind: 'order', ts: '2026-11-27T10:00:00Z', body: 'other item' },
    { id: 4, product_id: 7, direction: 'out', kind: 'quote', ts: '2026-11-27T11:00:00Z', body: 'our reply' },
  ];
  assert.equal(findOrderMergeCandidate(draft, msgs).messageId, 2);
  assert.equal(findOrderMergeCandidate({ customer: { id: 1 }, product: { id: 99 } }, msgs), null);
});

test('catalog CSV: valid rows import, bad rows are reported with reasons', () => {
  const csv = 'SKU,Name,Brand,Unit,Price,Aliases\nA1,Primer 1L,Asian Paints,box,"1,850",chota primer|primer\n,No sku,,,,\nA1,Dup,,box,1,\nB2,Thing,,weird,10,\nC3,Bad,,box,abc,\n';
  const { rows, errors } = parseCatalogCsv(csv);
  assert.equal(rows.length, 2);
  assert.deepEqual(rows[0].aliases, ['chota primer', 'primer']);
  assert.equal(rows[0].price, 1850);
  assert.equal(rows[1].unit, 'piece');
  assert.deepEqual(errors.map((e) => e.row), [3, 4, 5, 6]);
  assert.equal(parseCatalogCsv('foo,bar\n1,2\n').rows.length, 0);
});
