import assert from 'node:assert/strict';
import test from 'node:test';
import { isLetterKey } from '../src/lib/keyboard.ts';

test('matches by character on Latin layouts, regardless of key position', () => {
  assert.ok(isLetterKey({ key: 'g', code: 'KeyG' }, 'g'));
  assert.ok(isLetterKey({ key: 'G', code: 'KeyG' }, 'g'));
  // Dvorak: the physical G key types "i".
  assert.ok(!isLetterKey({ key: 'i', code: 'KeyG' }, 'g'));
});

test('falls back to the physical key on non-Latin layouts', () => {
  assert.ok(isLetterKey({ key: 'ㅎ', code: 'KeyG' }, 'g'));
  assert.ok(!isLetterKey({ key: 'ㅎ', code: 'KeyG' }, 'p'));
  assert.ok(!isLetterKey({ key: 'Enter', code: 'Enter' }, 'g'));
});
