import { useSyncExternalStore } from 'react';
import { createStoredFlag } from '@/lib/storedFlag';

/**
 * Single-key shortcuts (/, P, G) can fire by accident under speech input, so they can be turned
 * off (WCAG 2.1.4). ⌘K and Ctrl+K always work, which keeps the command that turns them back on in reach.
 */
export const singleKeysOff = createStoredFlag('single-key-shortcuts', 'off');

export const useSingleKeysOff = () => useSyncExternalStore(singleKeysOff.subscribe, singleKeysOff.get, () => false);
