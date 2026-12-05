'use client';

import type { AuthUserDto } from '@ping/shared';
import { X } from 'lucide-react';
import { useEffect } from 'react';
import { EditProfileForm } from './EditProfileForm';

interface EditProfileModalProps {
  open?: boolean;
  user: AuthUserDto;
  onClose: () => void;
  onSaved: (updated: AuthUserDto) => void;
}

export function EditProfileModal({ open = true, user, onClose, onSaved }: EditProfileModalProps) {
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
      aria-labelledby="edit-profile-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="animate-fade-up max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-6 shadow-2xl">
        <div className="mb-5 flex items-center justify-between border-b border-[var(--border-subtle)] pb-4">
          <h2
            id="edit-profile-modal-title"
            className="font-display text-lg font-bold text-[var(--text-primary)]"
          >
            Edit profile
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <EditProfileForm user={user} onSaved={onSaved} onCancel={onClose} />
      </div>
    </div>
  );
}
