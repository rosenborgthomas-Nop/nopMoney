import test from 'node:test';
import assert from 'node:assert/strict';
import { parseBookText, bookFilePayload, emptyBook, isSafeBookName } from '../js/book-format.js';
import { revisionToken, revisionsMatch } from '../js/revision.js';
import { validateClientId } from '../js/drive-store.js';

test('läser kuvertet hemekonomi-book', () => {
  const parsed = parseBookText(JSON.stringify({
    format: 'hemekonomi-book',
    version: 1,
    name: 'Prov',
    savedAt: 1,
    book: { order: ['Kassa'], accounts: { Kassa: { rows: [{ payee: 'Öppningsbalans', total: 10, balance: 10 }] } } }
  }));
  assert.equal(parsed.name, 'Prov');
  assert.equal(parsed.book.accounts.Kassa.rows[0].balance, undefined);
});

test('läser äldre rå bok', () => {
  const parsed = parseBookText(JSON.stringify({
    order: ['Kassa'],
    accounts: { Kassa: { rows: [] } }
  }));
  assert.equal(parsed.book.order[0], 'Kassa');
});

test('oläsbar fil blir aldrig tom bok', () => {
  assert.throws(() => parseBookText('{'), /skadat/);
  assert.throws(() => parseBookText('{"hello":true}'), /bokföring/);
});

test('tom bok är giltig när den faktiskt är en bok', () => {
  const payload = bookFilePayload(emptyBook(), 'Ny');
  const parsed = parseBookText(JSON.stringify(payload));
  assert.deepEqual(parsed.book.order, []);
});

test('boknamn måste vara Windows-säkra', () => {
  assert.equal(isSafeBookName('Vår ekonomi'), true);
  assert.equal(isSafeBookName('fel:namn'), false);
  assert.equal(isSafeBookName('slut.'), false);
});

test('e-post godtas inte som Client ID', () => {
  assert.throws(() => validateClientId('namn@example.com'), /e-postadress/);
  assert.equal(
    validateClientId('123-abc.apps.googleusercontent.com'),
    '123-abc.apps.googleusercontent.com'
  );
});

test('revision jämför md5 först', () => {
  const a = { md5Checksum: 'aaa', version: '1' };
  const b = { md5Checksum: 'aaa', version: '2' };
  const c = { md5Checksum: 'bbb', version: '1' };
  assert.equal(revisionToken(a), 'md5:aaa');
  assert.equal(revisionsMatch(a, b), true);
  assert.equal(revisionsMatch(a, c), false);
});
