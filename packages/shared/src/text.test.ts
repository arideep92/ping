import assert from 'node:assert/strict';
import test from 'node:test';
import {
  extractHashtags,
  extractMentions,
  normalizeHashtag,
  normalizeMention,
  parseRichTextSegments,
} from './text';

test('normalizeHashtag and normalizeMention strip prefixes and lowercase', () => {
  assert.equal(normalizeHashtag('  #TypeScript '), 'typescript');
  assert.equal(normalizeHashtag('##React_Native'), 'react_native');
  assert.equal(normalizeMention('  @Ada_Lovelace '), 'ada_lovelace');
});

test('extractHashtags and extractMentions deduplicate and respect token boundaries', () => {
  const text =
    'Hello @Ada_Lovelace and @ada_lovelace! Check #PingApp #pingapp and https://a.com#hash';
  assert.deepEqual(extractHashtags(text), ['pingapp']);
  assert.deepEqual(extractMentions(text), ['ada_lovelace']);
});

test('parseRichTextSegments splits plain text, hashtags, and mentions accurately', () => {
  const segments = parseRichTextSegments('Hi @alice, welcome to #Ping!');
  assert.deepEqual(segments, [
    { type: 'text', text: 'Hi ', value: 'Hi ' },
    { type: 'mention', text: '@alice', value: 'alice' },
    { type: 'text', text: ', welcome to ', value: ', welcome to ' },
    { type: 'hashtag', text: '#Ping', value: 'ping' },
    { type: 'text', text: '!', value: '!' },
  ]);
});
