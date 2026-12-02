'use client';

import React, { useState } from 'react';
import Image from 'next/image';

interface AvatarBadgeProps {
  src: string;
  alt: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_MAP = {
  xs: { px: 28, cls: 'w-7 h-7 text-[11px]' },
  sm: { px: 32, cls: 'w-8 h-8 text-xs' },
  md: { px: 36, cls: 'w-9 h-9 text-xs' },
  lg: { px: 40, cls: 'w-10 h-10 text-sm' },
  xl: { px: 96, cls: 'w-24 h-24 text-2xl' },
} as const;

export function AvatarBadge({ src, alt, size = 'sm', className = '' }: AvatarBadgeProps) {
  const [failed, setFailed] = useState(false);
  const { px, cls } = SIZE_MAP[size];

  const initials = alt
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

  const isLocalAsset = src.startsWith('/avatars/') || src.startsWith('/assets/');

  if (failed || !src) {
    return (
      <span
        aria-label={alt}
        className={`${cls} rounded-full border-2 border-ink-black bg-sunny-yellow inline-flex items-center justify-center font-headline font-bold uppercase text-ink-black shrink-0 select-none ${className}`}
      >
        {initials || 'PP'}
      </span>
    );
  }

  if (isLocalAsset) {
    return (
      <span
        className={`${cls} relative rounded-full border-2 border-ink-black overflow-hidden inline-block shrink-0 bg-canvas-cream ${className}`}
      >
        <Image
          src={src}
          alt={alt}
          width={px}
          height={px}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
          onError={() => setFailed(true)}
        />
      </span>
    );
  }

  // User-entered external URL fallback
  return (
    <span
      className={`${cls} relative rounded-full border-2 border-ink-black overflow-hidden inline-block shrink-0 bg-canvas-cream ${className}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        className="w-full h-full object-cover"
        onError={() => setFailed(true)}
      />
    </span>
  );
}
