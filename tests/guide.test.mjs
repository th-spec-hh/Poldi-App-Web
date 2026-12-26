import test from 'node:test';
import assert from 'node:assert/strict';
import { NEWS_VERSION, pendingGuide } from '../js/guide.js';

test('Neue Nutzer sehen die Einführung, alle anderen einmal die Neuerungen', () => {
  assert.equal(pendingGuide(0, false), 'intro');
  assert.equal(pendingGuide(0, true), 'news');
  assert.equal(pendingGuide(NEWS_VERSION - 1, false), 'news');
  assert.equal(pendingGuide(NEWS_VERSION, true), null);
});
