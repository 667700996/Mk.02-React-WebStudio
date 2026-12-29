import assert from 'node:assert/strict';
import test from 'node:test';
import { contactMessage, LINE_MAX, MESSAGE_MAX, validateContact } from '../src/lib/contact.ts';

const valid = { name: 'Ada', email: 'ada@example.com', company: '', reason: 'Project', message: 'A long enough message.' };

test('accepts a complete message', () => {
  assert.deepEqual(validateContact(valid), {});
});

test('treats malformed request bodies as missing fields instead of throwing', () => {
  for (const body of [null, undefined, 'text', 42, [], { name: 1, email: {}, message: [] }]) {
    assert.deepEqual(Object.keys(validateContact(body)), ['name', 'email', 'message']);
  }
});

test('rejects incomplete emails, unknown reasons, and messages out of range', () => {
  assert.ok(validateContact({ ...valid, email: 'ada@example' }).email);
  assert.ok(validateContact({ ...valid, reason: 'Spam' }).reason);
  assert.ok(validateContact({ ...valid, message: '   short   ' }).message);
  assert.ok(validateContact({ ...valid, message: 'x'.repeat(MESSAGE_MAX + 1) }).message);
  for (const field of ['name', 'company'] as const) assert.ok(validateContact({ ...valid, [field]: 'x'.repeat(LINE_MAX + 1) })[field]);
  assert.ok(validateContact({ ...valid, email: `${'x'.repeat(LINE_MAX)}@example.com` }).email);
});

test('passes on the known fields of a message, trimmed, and nothing else', () => {
  assert.deepEqual(contactMessage({ ...valid, name: ' Ada ', admin: true, reason: undefined }), { ...valid, reason: 'Opportunity' });
});
