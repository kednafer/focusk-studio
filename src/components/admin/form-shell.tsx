"use client";

import { useState, type ReactNode } from "react";

/**
 * Caixa de formulário com gatilho: os formulários de criação começam fechados
 * para não poluir a lista; os de edição podem nascer abertos (`forceOpen`).
 */
export function FormShell({
  triggerLabel,
  title,
  description,
  forceOpen = false,
  children,
  className = "",
}: {
  triggerLabel: string;
  title: string;
  description?: string;
  forceOpen?: boolean;
  children: ReactNode;
  className?: string;
}) {
  const [open, setOpen] = useState(forceOpen);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="btn btn-ghost px-5 py-3"
      >
        {triggerLabel}
      </button>
    );
  }

  return (
    <div
      role="group"
      aria-label={title}
      className={`rounded-3xl border border-graphite/15 bg-white p-5 sm:p-6 ${className}`}
    >
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-base font-extrabold tracking-tight">{title}</h3>
          {description && <p className="mt-1 text-sm text-graphite-500">{description}</p>}
        </div>
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label="Fechar formulário"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-graphite/15 bg-bone text-graphite-500 transition-colors hover:border-orange hover:text-orange"
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>
      {children}
    </div>
  );
}
