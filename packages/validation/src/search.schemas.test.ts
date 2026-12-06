import assert from 'node:assert/strict';
import test from 'node:test';
import { searchQuerySchema, trendingTagsQuerySchema } from './search.schemas';

test('searchQuerySchema validates query, type, cursor, and limit bounds', () => {
  const defaults = searchQuerySchema.safeParse({});
  assert.equal(defaults.success, true);
  if (defaults.success) {
    assert.equal(defaults.data.q, '');
    assert.equal(defaults.data.type, 'posts');
    assert.equal(defaults.data.limit, 20);
  }

  const tagsQuery = searchQuerySchema.safeParse({
    q: '  #TypeScript ',
    type: 'tags',
    limit: '15',
  });
  assert.equal(tagsQuery.success, true);
  if (tagsQuery.success) {
    assert.equal(tagsQuery.data.q, '#TypeScript');
    assert.equal(tagsQuery.data.type, 'tags');
    assert.equal(tagsQuery.data.limit, 15);
  }

  assert.equal(searchQuerySchema.safeParse({ type: 'invalid' }).success, false);
  assert.equal(searchQuerySchema.safeParse({ limit: 51 }).success, false);
});

test('trendingTagsQuerySchema validates prefix and limit', () => {
  const valid = trendingTagsQuerySchema.safeParse({ prefix: 'pi', limit: '8' });
  assert.equal(valid.success, true);
  if (valid.success) {
    assert.equal(valid.data.prefix, 'pi');
    assert.equal(valid.data.limit, 8);
  }
  assert.equal(trendingTagsQuerySchema.safeParse({ limit: 0 }).success, false);
});
