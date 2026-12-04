"use client";

import type { RefObject } from "react";
import type { ViewTab } from "@/types/console";

export interface FilterOption {
  id: string;
  label: string;
}

export function getFilterOptionsForTab(tab: ViewTab): FilterOption[] {
  if (tab === "vercel") {
    return [
      { id: "all", label: "ทั้งหมด" },
      { id: "error", label: "Error" },
      { id: "drift", label: "SHA Drift" },
      { id: "preview", label: "มี Preview" },
    ];
  }
  if (tab === "github") {
    return [
      { id: "all", label: "ทั้งหมด" },
      { id: "linked", label: "Linked" },
      { id: "unlinked", label: "Unlinked" },
      { id: "ci-fail", label: "CI Fail" },
    ];
  }
  if (tab === "neon") {
    return [
      { id: "all", label: "ทั้งหมด" },
      { id: "active", label: "Active" },
      { id: "idle", label: "Idle" },
    ];
  }
  return [
    { id: "all", label: "ทั้งหมด" },
    { id: "issues", label: "มีปัญหา / Drift" },
    { id: "pinned", label: "ปักหมุด" },
    { id: "ready", label: "ปกติ" },
  ];
}

interface ToolbarProps {
  activeTab: ViewTab;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  activeFilter: string;
  onFilterChange: (f: string) => void;
  searchInputRef: RefObject<HTMLInputElement | null>;
}

export function Toolbar({
  activeTab,
  searchQuery,
  onSearchChange,
  activeFilter,
  onFilterChange,
  searchInputRef,
}: ToolbarProps) {
  if (
    activeTab === "dashboard" ||
    activeTab === "profile" ||
    activeTab === "admin"
  ) {
    return null;
  }

  const options = getFilterOptionsForTab(activeTab);

  return (
    <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
      <div className="relative flex-1 max-w-sm">
        <svg
          className="w-3.5 h-3.5 text-[var(--muted-foreground)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <circle cx="11" cy="11" r="8" />
          <line x1="21" y1="21" x2="16.65" y2="16.65" />
        </svg>
        <input
          ref={searchInputRef}
          type="text"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="ค้นหาโปรเจกต์, domain, repo, sha, db..."
          className="w-full h-8 pl-8 pr-8 text-xs rounded-[2px] bg-[var(--card)] border border-[var(--border)] text-[var(--foreground)] placeholder:text-[var(--placeholder)] ring-focus"
        />
        <kbd className="hidden sm:inline-block absolute right-2 top-1/2 -translate-y-1/2 px-1.5 py-0.5 text-xs font-mono text-[var(--muted-foreground)] border border-[var(--border)] rounded-[2px] pointer-events-none">
          /
        </kbd>
      </div>

      <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
        {options.map((opt) => {
          const active = opt.id === activeFilter;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onFilterChange(opt.id)}
              className={`shrink-0 h-8 px-2.5 rounded-[3px] text-xs font-medium border transition-colors cursor-pointer ${
                active
                  ? "surface-paper font-semibold"
                  : "border-[var(--border)] bg-[var(--card)] text-[var(--muted-foreground)] hover:text-[var(--foreground)] surface-hover"
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </section>
  );
}
