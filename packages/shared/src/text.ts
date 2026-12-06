export interface RichTextSegment {
  type: 'text' | 'hashtag' | 'mention';
  text: string;
  value: string;
}

const TOKEN_REGEX = /(^|[^a-zA-Z0-9_])(#([a-zA-Z0-9_]{1,50})|@([a-zA-Z0-9_]{1,30}))/g;

export function normalizeHashtag(raw: string): string {
  return raw.trim().replace(/^#+/, '').toLowerCase();
}

export function normalizeMention(raw: string): string {
  return raw.trim().replace(/^@+/, '').toLowerCase();
}

export function extractHashtags(text: string): string[] {
  const seen = new Set<string>();
  const regex = new RegExp(TOKEN_REGEX.source, 'g');
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const tag = match[3];
    if (tag) {
      seen.add(tag.toLowerCase());
    }
  }
  return Array.from(seen);
}

export function extractMentions(text: string): string[] {
  const seen = new Set<string>();
  const regex = new RegExp(TOKEN_REGEX.source, 'g');
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const handle = match[4];
    if (handle) {
      seen.add(handle.toLowerCase());
    }
  }
  return Array.from(seen);
}

export function parseRichTextSegments(text: string): RichTextSegment[] {
  if (!text) return [];
  const segments: RichTextSegment[] = [];
  const regex = new RegExp(TOKEN_REGEX.source, 'g');
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    const prefix = match[1] ?? '';
    const token = match[2] ?? '';
    const hashtag = match[3];
    const mention = match[4];
    const tokenStart = match.index + prefix.length;

    if (tokenStart > lastIndex) {
      segments.push({
        type: 'text',
        text: text.slice(lastIndex, tokenStart),
        value: text.slice(lastIndex, tokenStart),
      });
    }

    if (hashtag) {
      segments.push({
        type: 'hashtag',
        text: token,
        value: hashtag.toLowerCase(),
      });
    } else if (mention) {
      segments.push({
        type: 'mention',
        text: token,
        value: mention.toLowerCase(),
      });
    }

    lastIndex = tokenStart + token.length;
  }

  if (lastIndex < text.length) {
    segments.push({
      type: 'text',
      text: text.slice(lastIndex),
      value: text.slice(lastIndex),
    });
  }

  return segments;
}
