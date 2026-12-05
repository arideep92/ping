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
