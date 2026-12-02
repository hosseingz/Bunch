'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, LogOut, Search, User } from 'lucide-react';
import { PeaPodBrandBadge } from './PeaPodBrandBadge';
import { AvatarBadge } from './AvatarBadge';
import type { AppView, UserWithProfile } from '@/lib/types';

interface GlobalHeaderProps {
  activeView: AppView;
  currentUser: UserWithProfile;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onNavigate: (view: 'projects' | 'analytics' | 'profile') => void;
  onLogout: () => void;
}

export function GlobalHeader({
  activeView,
  currentUser,
  searchQuery,
  onSearchChange,
  onNavigate,
  onLogout,
}: GlobalHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  const firstName = currentUser.fullName.split(' ')[0] || currentUser.fullName;
  const isProjectsActive = activeView === 'projects';
  const isAnalyticsActive = activeView === 'analytics';
  const isProfileActive = activeView === 'profile';

  return (
    <header className="bg-canvas-cream border-b-[3px] border-ink-black sm:sticky sm:top-0 z-30">
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-3 sm:py-4 flex flex-wrap items-center justify-between gap-3 sm:gap-4">
        {/* Left: PEAPOD Logo Badge with Twin-Pea Icon */}
        <PeaPodBrandBadge onClick={() => onNavigate('projects')} />

        {/* Center: ONLY 2 Navigation Tabs — PROJECTS and SQL ANALYTICS */}
        <nav aria-label="Primary navigation" className="flex items-center gap-2 sm:gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('projects')}
            aria-current={isProjectsActive ? 'page' : undefined}
            className={`nb-btn border-[3px] border-ink-black rounded-full px-3.5 sm:px-4 py-1.5 font-label text-[12px] sm:text-[13px] leading-[18px] font-bold uppercase tracking-[0.5px] whitespace-nowrap shrink-0 cursor-pointer ${
              isProjectsActive
                ? 'nb-shadow-sm bg-sunny-yellow text-on-surface'
                : 'bg-surface-white hover:bg-sunny-yellow-tint text-on-surface'
            }`}
          >
            PROJECTS
          </button>
          <button
            type="button"
            onClick={() => onNavigate('analytics')}
            aria-current={isAnalyticsActive ? 'page' : undefined}
            className={`nb-btn border-[3px] border-ink-black rounded-full px-3.5 sm:px-4 py-1.5 font-label text-[12px] sm:text-[13px] leading-[18px] font-bold uppercase tracking-[0.5px] whitespace-nowrap shrink-0 cursor-pointer ${
              isAnalyticsActive
                ? 'nb-shadow-sm bg-sunny-yellow text-on-surface'
                : 'bg-surface-white hover:bg-sunny-yellow-tint text-on-surface'
            }`}
          >
            SQL ANALYTICS
          </button>
        </nav>

        {/* Right: Global Search Input + User Dropdown Pill */}
        <div className="flex items-center gap-2.5 sm:gap-3 w-full sm:w-auto justify-between sm:justify-end">
          <label className="nb-shadow-sm flex items-center gap-2 bg-surface-white border-[3px] border-ink-black rounded-full px-3.5 py-1.5 flex-1 sm:flex-initial sm:w-52">
            <Search className="w-4 h-4 text-on-surface shrink-0" aria-hidden="true" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search pods..."
              aria-label="Search PeaPod"
              className="w-full bg-transparent border-0 p-0 font-body text-[14px] text-on-surface placeholder:text-muted-ink focus:outline-none focus:ring-0"
            />
          </label>

          <div className="relative shrink-0" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              aria-label={`Account menu for ${currentUser.fullName}`}
              className={`nb-btn nb-shadow-sm inline-flex items-center gap-2 border-[3px] border-ink-black rounded-full pl-1.5 pr-3 py-1 whitespace-nowrap shrink-0 cursor-pointer ${
                isProfileActive ? 'bg-sunny-yellow' : 'bg-hot-pink-tint'
              }`}
            >
              <AvatarBadge src={currentUser.avatarUrl} alt={currentUser.fullName} size="xs" />
              <span className="font-label text-[12px] leading-[16px] font-bold uppercase tracking-[0.5px] text-on-surface">
                {firstName} • {currentUser.primaryRole}
              </span>
              <ChevronDown className="w-4 h-4 text-on-surface shrink-0" aria-hidden="true" />
            </button>

            {menuOpen && (
              <div
                role="menu"
                aria-label="User account actions"
                className="absolute right-0 mt-2 w-48 nb-shadow bg-canvas-cream border-[3px] border-ink-black rounded-md overflow-hidden z-40"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onNavigate('profile');
                  }}
                  className={`w-full flex items-center gap-2.5 px-4 py-2.5 font-label text-[12px] font-bold uppercase tracking-[0.5px] text-on-surface border-b-2 border-ink-black cursor-pointer transition-colors ${
                    isProfileActive ? 'bg-sunny-yellow' : 'hover:bg-sunny-yellow'
                  }`}
                >
                  <User className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>MY PROFILE</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onLogout();
                  }}
                  className="w-full flex items-center gap-2.5 px-4 py-2.5 font-label text-[12px] font-bold uppercase tracking-[0.5px] text-on-surface hover:bg-electric-orange cursor-pointer transition-colors"
                >
                  <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>LOG OUT</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
