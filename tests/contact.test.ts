import assert from 'node:assert/strict';
import test from 'node:test';
import { MESSAGE_MAX, validateContact } from '../src/lib/contact.ts';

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
});
