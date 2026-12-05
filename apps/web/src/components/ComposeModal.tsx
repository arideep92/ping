'use client';

import type { AuthUserDto, PostDto } from '@ping/shared';
import { X } from 'lucide-react';
import { useEffect } from 'react';
import { PostComposer } from './PostComposer';

interface ComposeModalProps {
  open: boolean;
  user: AuthUserDto;
  onClose: () => void;
  onCreated: (post: PostDto) => void;
}

export function ComposeModal({ open, user, onClose, onCreated }: ComposeModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="compose-modal-title"
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/65 p-4 pt-16 backdrop-blur-sm sm:pt-24"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="animate-fade-up w-full max-w-lg overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-3.5">
          <h2
            id="compose-modal-title"
            className="font-display text-sm font-semibold tracking-tight text-[var(--text-primary)]"
          >
            New Ping
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close composer"
            className="rounded-lg p-1.5 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <PostComposer
          user={user}
          autoFocus
          onCreated={(post) => {
            onCreated(post);
            onClose();
          }}
        />
      </div>
    </div>
  );
}
