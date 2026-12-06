'use client';

import { parseRichTextSegments } from '@ping/shared';
import Link from 'next/link';
import { useMemo } from 'react';

interface RichPostTextProps {
  text: string;
  className?: string;
}

export function RichPostText({ text, className = '' }: RichPostTextProps) {
  const segments = useMemo(() => parseRichTextSegments(text), [text]);

  return (
    <p
      className={`whitespace-pre-wrap break-words text-[15px] leading-[1.58] text-[var(--text-primary)] ${className}`}
    >
      {segments.map((seg, idx) => {
        if (seg.type === 'hashtag') {
          return (
            <Link
              key={`tag-${idx}-${seg.value}`}
              href={`/explore?q=${encodeURIComponent(`#${seg.value}`)}&type=tags`}
              onClick={(e) => e.stopPropagation()}
              className="font-semibold text-sky-600 transition-colors hover:underline dark:text-sky-400"
            >
              {seg.text}
            </Link>
          );
        }

        if (seg.type === 'mention') {
          return (
            <Link
              key={`mention-${idx}-${seg.value}`}
              href={`/${encodeURIComponent(seg.value)}`}
              onClick={(e) => e.stopPropagation()}
              className="font-semibold text-purple-600 transition-colors hover:underline dark:text-purple-400"
            >
              {seg.text}
            </Link>
          );
        }

        return <span key={`txt-${idx}`}>{seg.text}</span>;
      })}
    </p>
  );
}
