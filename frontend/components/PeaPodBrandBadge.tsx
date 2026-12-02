'use client';

import React from 'react';

interface PeaPodBrandBadgeProps {
  onClick?: () => void;
  size?: 'header' | 'auth';
}

export function PeaPodBrandBadge({ onClick, size = 'header' }: PeaPodBrandBadgeProps) {
  const paddingClass = size === 'auth' ? 'px-5 py-2' : 'px-4 py-1.5';

  const content = (
    <>
      <span
        aria-hidden="true"
        className="inline-flex items-center justify-center w-7 h-5 rounded-full bg-sunny-yellow border-2 border-ink-black relative shrink-0"
      >
        <span className="inline-flex items-center gap-0.5">
          <span className="w-2.5 h-2.5 rounded-full bg-hot-pink border-[1.5px] border-ink-black inline-flex items-center justify-center gap-[1px]">
            <span className="w-[2px] h-[2px] rounded-full bg-ink-black" />
            <span className="w-[2px] h-[2px] rounded-full bg-ink-black" />
          </span>
          <span className="w-2.5 h-2.5 rounded-full bg-electric-orange border-[1.5px] border-ink-black inline-flex items-center justify-center gap-[1px]">
            <span className="w-[2px] h-[2px] rounded-full bg-ink-black" />
            <span className="w-[2px] h-[2px] rounded-full bg-ink-black" />
          </span>
        </span>
      </span>
      <span className="font-headline text-[20px] leading-[24px] font-bold uppercase tracking-tight text-on-surface whitespace-nowrap">
        PEAPOD
      </span>
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label="PeaPod Home — Go to Projects"
        className={`nb-btn nb-shadow-sm inline-flex items-center gap-2.5 bg-retro-teal border-[3px] border-ink-black rounded-full ${paddingClass} shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-black`}
      >
        {content}
      </button>
    );
  }

  return (
    <div
      className={`nb-shadow-sm inline-flex items-center gap-2.5 bg-retro-teal border-[3px] border-ink-black rounded-full ${paddingClass} shrink-0`}
    >
      {content}
    </div>
  );
}
