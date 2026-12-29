import assert from 'node:assert/strict';
import test from 'node:test';
import {
  FORM_DRAFT_STORAGE_KEY,
  clearFormDraft,
  hasMeaningfulDraftContent,
  loadFormDraft,
  saveFormDraft,
} from './formDraft';
import { createEmptyFormData } from './registrationLogic';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? (map.get(key) as string) : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
}

const SCOPE = { eventName: 'Mega Job Fair', eventDate: '28 December 2026' };

test('saveFormDraft and loadFormDraft round-trip fields and exclude honeypot website', () => {
  const storage = createMemoryStorage();
  const draft = {
    ...createEmptyFormData(),
    candidateName: 'Rahul Sharma',
    mobile: '9876543210',
    qualification: 'ITI',
    streamTrade: 'Electrician',
    institutionName: 'Govt. ITI Hansi',
    website: 'http://spam.example',
  };

  saveFormDraft(SCOPE, draft, storage);
  const restored = loadFormDraft(
    { eventName: '  mega job fair ', eventDate: '28 december 2026' },
    storage,
  );

  assert.ok(restored);
  assert.equal(restored.candidateName, 'Rahul Sharma');
  assert.equal(restored.mobile, '9876543210');
  assert.equal(restored.qualification, 'ITI');
  assert.equal(restored.streamTrade, 'Electrician');
  assert.equal(restored.institutionName, 'Govt. ITI Hansi');
  assert.equal(restored.website, '');
  assert.ok(!storage.getItem(FORM_DRAFT_STORAGE_KEY)?.includes('spam.example'));
});

test('loadFormDraft rejects drafts from a different event and sanitizes invalid qualification', () => {
  const storage = createMemoryStorage();
  const draft = {
    ...createEmptyFormData(),
    candidateName: 'Priya Devi',
    qualification: 'ITI',
    streamTrade: 'COPA',
  };
  saveFormDraft(SCOPE, draft, storage);

  assert.equal(
    loadFormDraft({ eventName: 'Apprenticeship Mela', eventDate: '28 December 2026' }, storage),
    null,
  );

  const raw = JSON.parse(storage.getItem(FORM_DRAFT_STORAGE_KEY) || '{}');
  raw.data.qualification = 'UnknownDegree';
  storage.setItem(FORM_DRAFT_STORAGE_KEY, JSON.stringify(raw));

  const restored = loadFormDraft(SCOPE, storage);
  assert.ok(restored);
  assert.equal(restored.candidateName, 'Priya Devi');
  assert.equal(restored.qualification, '');
  assert.equal(restored.streamTrade, '');
});

test('empty form removes draft, clearFormDraft deletes it, and broken storage never throws', () => {
  const storage = createMemoryStorage();
  const empty = createEmptyFormData();
  assert.equal(hasMeaningfulDraftContent(empty), false);

  saveFormDraft(SCOPE, { ...empty, candidateName: 'Amit' }, storage);
  assert.ok(storage.getItem(FORM_DRAFT_STORAGE_KEY));

  // Clearing all inputs removes stored draft
  saveFormDraft(SCOPE, empty, storage);
  assert.equal(storage.getItem(FORM_DRAFT_STORAGE_KEY), null);

  saveFormDraft(SCOPE, { ...empty, candidateName: 'Amit' }, storage);
  clearFormDraft(storage);
  assert.equal(storage.getItem(FORM_DRAFT_STORAGE_KEY), null);

  // Corrupt JSON
  storage.setItem(FORM_DRAFT_STORAGE_KEY, '{invalid-json');
  assert.equal(loadFormDraft(SCOPE, storage), null);

  // Throwing storage (private/restricted mobile browsers)
  const brokenStorage: Storage = {
    length: 0,
    clear() {
      throw new Error('blocked');
    },
    getItem() {
      throw new Error('blocked');
    },
    key() {
      return null;
    },
    removeItem() {
      throw new Error('blocked');
    },
    setItem() {
      throw new Error('quota exceeded');
    },
  };
  assert.doesNotThrow(() => saveFormDraft(SCOPE, { ...empty, candidateName: 'Amit' }, brokenStorage));
  assert.equal(loadFormDraft(SCOPE, brokenStorage), null);
  assert.doesNotThrow(() => clearFormDraft(brokenStorage));
});
