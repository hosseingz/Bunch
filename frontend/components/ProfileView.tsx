'use client';

import React, { useState } from 'react';
import { AlertCircle, ArrowLeft, CheckCircle2 } from 'lucide-react';
import { AvatarBadge } from './AvatarBadge';
import { PRESET_AVATARS } from '@/lib/seed';
import { validateProfileForm } from '@/lib/domain';
import type { UserWithProfile } from '@/lib/types';

interface ProfileViewProps {
  currentUser: UserWithProfile;
  onBackToProjects: () => void;
  onSaveProfile: (payload: {
    fullName: string;
    jobTitle: string;
    email: string;
    avatarUrl: string;
  }) => Promise<void>;
}

export function ProfileView({
  currentUser,
  onBackToProjects,
  onSaveProfile,
}: ProfileViewProps) {
  const [fullName, setFullName] = useState(currentUser.fullName);
  const [jobTitle, setJobTitle] = useState(currentUser.jobTitle);
  const [email, setEmail] = useState(currentUser.email);
  const [avatarUrl, setAvatarUrl] = useState(currentUser.avatarUrl);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationErr = validateProfileForm({ fullName, jobTitle, email });
    if (validationErr) {
      setError(validationErr);
      setSavedNotice(false);
      return;
    }
    setError(null);
    await onSaveProfile({ fullName, jobTitle, email, avatarUrl });
    setSavedNotice(true);
  };

  return (
    <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-headline text-[28px] sm:text-[36px] leading-[32px] sm:leading-[40px] font-bold uppercase tracking-tight">
          MY PROFILE
        </h1>
        <button
          type="button"
          onClick={onBackToProjects}
          className="nb-btn nb-shadow-xs inline-flex items-center gap-1.5 bg-surface-white hover:bg-sunny-yellow-tint border-[3px] border-ink-black rounded-full px-4 py-1.5 font-label text-[12px] font-bold uppercase whitespace-nowrap cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5 stroke-[2.5]" aria-hidden="true" />
          <span>BACK TO PROJECTS</span>
        </button>
      </div>

      {/* Centered Two-Column Profile Layout (Strictly NO hourly rate) */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 sm:gap-8 items-start">
        {/* Card A: Profile Summary Card */}
        <section
          aria-label="Profile summary"
          className="md:col-span-5 nb-shadow bg-surface-white border-[3px] border-ink-black rounded-md overflow-hidden"
        >
          <div className="bg-hot-pink border-b-[3px] border-ink-black px-6 py-4 flex items-center justify-between gap-2">
            <span className="nb-shadow-xs bg-sunny-yellow border-2 border-ink-black rounded-full px-3 py-0.5 font-label text-[11px] font-bold uppercase">
              ACCOUNT
            </span>
            <span className="nb-shadow-xs bg-retro-teal border-2 border-ink-black rounded-full px-3 py-0.5 font-label text-[11px] font-bold uppercase">
              {currentUser.isActive ? 'ACTIVE' : 'INACTIVE'}
            </span>
          </div>

          <div className="p-6 flex flex-col items-center text-center gap-4">
            <AvatarBadge
              src={currentUser.avatarUrl}
              alt={currentUser.fullName}
              size="xl"
              className="border-[4px] nb-shadow-xs"
            />
            <div className="flex flex-col gap-1">
              <h2 className="font-headline text-[20px] font-bold uppercase text-on-surface">
                {currentUser.fullName}
              </h2>
              <p className="font-body text-[15px] text-on-surface">
                {currentUser.jobTitle}
              </p>
              <p className="font-body text-[14px] text-muted-ink">
                {currentUser.email}
              </p>
            </div>
          </div>
        </section>

        {/* Card B: EDIT PROFILE Form Card */}
        <section
          aria-label="Edit profile"
          className="md:col-span-7 nb-shadow bg-surface-white border-[3px] border-ink-black rounded-md overflow-hidden"
        >
          <div className="bg-retro-teal border-b-[3px] border-ink-black px-6 py-4">
            <h2 className="font-headline text-[20px] font-bold uppercase">
              EDIT PROFILE
            </h2>
          </div>

          <form onSubmit={handleSubmit} noValidate className="p-6 flex flex-col gap-4">
            {error && (
              <div
                role="alert"
                className="flex items-center gap-2 bg-error-red/20 border-[3px] border-ink-black rounded px-3.5 py-2.5 text-[13px] font-semibold"
              >
                <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            {savedNotice && (
              <div
                role="status"
                className="flex items-center gap-2 bg-retro-teal-tint border-[3px] border-ink-black rounded px-3.5 py-2.5 text-[13px] font-semibold"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Profile saved! Changes synced across your pods.</span>
              </div>
            )}

            <label className="flex flex-col gap-1.5">
              <span className="font-label text-[12px] font-bold uppercase tracking-[0.5px]">
                FULL NAME
              </span>
              <input
                type="text"
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                  setSavedNotice(false);
                }}
                className="nb-shadow-xs w-full bg-canvas-cream border-[3px] border-ink-black rounded px-3.5 py-2 font-body text-[14px] focus:outline-none focus:bg-sunny-yellow-tint"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="font-label text-[12px] font-bold uppercase tracking-[0.5px]">
                JOB TITLE
              </span>
              <input
                type="text"
                value={jobTitle}
                onChange={(e) => {
                  setJobTitle(e.target.value);
                  setSavedNotice(false);
                }}
                className="nb-shadow-xs w-full bg-canvas-cream border-[3px] border-ink-black rounded px-3.5 py-2 font-body text-[14px] focus:outline-none focus:bg-sunny-yellow-tint"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="font-label text-[12px] font-bold uppercase tracking-[0.5px]">
                EMAIL
              </span>
              <input
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setSavedNotice(false);
                }}
                className="nb-shadow-xs w-full bg-canvas-cream border-[3px] border-ink-black rounded px-3.5 py-2 font-body text-[14px] focus:outline-none focus:bg-sunny-yellow-tint"
              />
            </label>

            <div className="flex flex-col gap-2">
              <span className="font-label text-[12px] font-bold uppercase tracking-[0.5px]">
                AVATAR STICKER / URL
              </span>
              <div className="flex flex-wrap items-center gap-2.5">
                {PRESET_AVATARS.slice(0, 4).map((preset) => {
                  const selected = avatarUrl === preset.url;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        setAvatarUrl(preset.url);
                        setSavedNotice(false);
                      }}
                      aria-label={`Select ${preset.label}`}
                      aria-pressed={selected}
                      className={`rounded-full cursor-pointer transition-transform ${
                        selected
                          ? 'scale-105 ring-2 ring-ink-black ring-offset-2'
                          : 'opacity-75 hover:opacity-100'
                      }`}
                    >
                      <AvatarBadge src={preset.url} alt={preset.label} size="md" />
                    </button>
                  );
                })}
                <input
                  type="text"
                  value={avatarUrl}
                  onChange={(e) => {
                    setAvatarUrl(e.target.value);
                    setSavedNotice(false);
                  }}
                  aria-label="Avatar URL"
                  placeholder="/avatars/mina.png"
                  className="nb-shadow-xs flex-1 min-w-[160px] bg-canvas-cream border-[3px] border-ink-black rounded px-3 py-1.5 font-body text-[14px] focus:outline-none focus:bg-sunny-yellow-tint"
                />
              </div>
            </div>

            <button
              type="submit"
              className="nb-btn nb-shadow-sm mt-2 bg-sunny-yellow border-[3px] border-ink-black rounded px-5 py-2.5 font-label text-[13px] font-bold uppercase tracking-[0.5px] cursor-pointer"
            >
              SAVE CHANGES
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}
