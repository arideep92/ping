import assert from 'node:assert/strict';
import test from 'node:test';
import { createPostSchema } from './post.schemas';

test('createPostSchema accepts 1..280 characters and rejects empty/whitespace/281 chars', () => {
  assert.equal(createPostSchema.safeParse({ content: '' }).success, false);
  assert.equal(createPostSchema.safeParse({ content: '   \n\t  ' }).success, false);
  assert.equal(createPostSchema.safeParse({ content: 'a'.repeat(280) }).success, true);
  assert.equal(createPostSchema.safeParse({ content: 'a'.repeat(281) }).success, false);
});

test('createPostSchema validates media attachments and altText', () => {
  const valid = createPostSchema.safeParse({
    content: 'Hello Ping!',
    media: [
      {
        mediaUrl: 'https://example.com/photo.jpg',
        mediaType: 'IMAGE',
        altText: 'Sunset over the bay',
      },
    ],
  });
  assert.equal(valid.success, true);

  const badUrl = createPostSchema.safeParse({
    content: 'Hello',
    media: [{ mediaUrl: 'javascript:alert(1)', mediaType: 'IMAGE' }],
  });
  assert.equal(badUrl.success, false);
});

test('createPostSchema enforces combined 4-attachment limit across media, attachmentIds, and attachments', () => {
  const combinedOverLimit = createPostSchema.safeParse({
    content: 'Too many total attachments',
    media: [
      { mediaUrl: 'https://example.com/1.jpg', mediaType: 'IMAGE' },
      { mediaUrl: 'https://example.com/2.jpg', mediaType: 'IMAGE' },
    ],
    attachmentIds: ['att-1', 'att-2'],
    attachments: [{ id: 'att-3', altText: 'Extra' }],
  });
  assert.equal(combinedOverLimit.success, false);

  const combinedAtLimit = createPostSchema.safeParse({
    content: 'Exactly four attachments',
    media: [{ mediaUrl: 'https://example.com/1.jpg', mediaType: 'IMAGE' }],
    attachmentIds: ['att-1', 'att-2'],
    attachments: [{ id: 'att-3', altText: 'Fourth' }],
  });
  assert.equal(combinedAtLimit.success, true);
});
