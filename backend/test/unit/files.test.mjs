import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dist } from './helpers.mjs';

process.env.FILES_SECRET = 'unit-test-secret';
const { signFileId, parseFileRef, fileSignature } = dist('files/file-signature');

test('signed file refs round-trip', () => {
  const id = '65f0c0ffee0000000000abcd';
  const ref = signFileId(id);
  assert.equal(ref, `${id}.${fileSignature(id)}`);
  assert.deepEqual(parseFileRef(ref), { id, signed: true });
});

test('unsigned, forged or swapped refs are not signed', () => {
  const id = '65f0c0ffee0000000000abcd';
  const other = '65f0c0ffee0000000000abce';
  assert.equal(parseFileRef(id).signed, false);
  assert.equal(parseFileRef(`${id}.AAAAAAAAAAAAAAAAAAAAAA`).signed, false);
  assert.equal(parseFileRef(`${other}.${fileSignature(id)}`).signed, false);
  assert.equal(parseFileRef(`${id}.short`).signed, false);
});

test('empty ids stay empty', () => {
  assert.equal(signFileId(undefined), undefined);
  assert.equal(signFileId(null), null);
  assert.equal(signFileId(''), '');
});
