import assert from 'node:assert/strict';
import test from 'node:test';
import { createStoredFlag } from '../src/lib/storedFlag.ts';

function browser(initial: Record<string, string> = {}, { blocked = false } = {}) {
  const store = new Map(Object.entries(initial));
  const refuse = () => {
    throw new Error('SecurityError');
  };
  const localStorage = blocked
    ? { getItem: refuse, setItem: refuse, removeItem: refuse }
    : {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => void store.set(key, value),
        removeItem: (key: string) => void store.delete(key),
      };
  const window = new EventTarget();
  Object.assign(globalThis, { localStorage, window });
  /** What this tab sees when another one writes. */
  const fromAnotherTab = (key: string, value: string | null) => {
    if (value === null) store.delete(key);
    else store.set(key, value);
    window.dispatchEvent(Object.assign(new Event('storage'), { key }));
  };
  return { store, fromAnotherTab };
}

test('a choice is stored, applied and announced; undoing it leaves nothing behind', () => {
  const { store } = browser();
  const applied: boolean[] = [];
  let heard = 0;
  const flag = createStoredFlag('motion', 'paused', (on) => applied.push(on));
  flag.subscribe(() => heard++);

  assert.equal(flag.get(), false);
  flag.set(true);
  assert.equal(flag.get(), true);
  assert.equal(store.get('motion'), 'paused');
  flag.set(false);
  assert.equal(store.has('motion'), false);
  assert.deepEqual(applied, [true, false]);
  assert.equal(heard, 2);
});

test('a stored choice survives a reload and follows the other tabs', () => {
  const { fromAnotherTab } = browser({ motion: 'paused' });
  const flag = createStoredFlag('motion', 'paused');
  const unsubscribe = flag.subscribe(() => {});
  assert.equal(flag.get(), true);
  fromAnotherTab('theme', 'dark');
  assert.equal(flag.get(), true);
  fromAnotherTab('motion', null);
  assert.equal(flag.get(), false);
  unsubscribe();
});

test('without storage the choice still holds for the page view', () => {
  browser({}, { blocked: true });
  const flag = createStoredFlag('single-key-shortcuts', 'off');
  assert.equal(flag.get(), false);
  flag.set(true);
  assert.equal(flag.get(), true);
});
