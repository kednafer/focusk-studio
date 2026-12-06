"use client";

import { useEffect, useState, type ReactNode } from "react";

/**
 * Exclusão com confirmação em duas etapas (nada é apagado no primeiro clique).
 * O painel some sozinho em 8 s para não deixar a interface em estado armado.
 */
export function ConfirmButton({
  label = "Excluir",
  message = "Confirmar exclusão?",
  confirmLabel = "Sim, excluir",
  cancelLabel = "Cancelar",
  onConfirm,
  disabled = false,
  busyLabel = "Processando…",
  className = "",
  children,
}: {
  label?: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => Promise<void> | void;
  disabled?: boolean;
  busyLabel?: string;
  className?: string;
  children?: ReactNode;
}) {
  const [armed, setArmed] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!armed) return;
    const timer = window.setTimeout(() => setArmed(false), 8000);
    return () => window.clearTimeout(timer);
  }, [armed]);

  async function handleClick() {
    if (busy || disabled) return;
    if (!armed) {
      setArmed(true);
      return;
    }
    setBusy(true);
    try {
      await onConfirm();
    } finally {
      setBusy(false);
      setArmed(false);
    }
  }

  if (!armed) {
    return (
      <button
        type="button"
        onClick={handleClick}
        disabled={disabled || busy}
        className={`inline-flex items-center gap-2 rounded-full border border-graphite/20 bg-white px-3.5 py-2 font-[family-name:var(--font-mono)] text-[0.68rem] uppercase tracking-[0.12em] text-graphite-600 transition-colors hover:border-orange hover:text-orange disabled:opacity-50 ${className}`}
      >
        {children ?? label}
      </button>
    );
  }

  return (
    <span
      role="group"
      aria-label={message}
      className="inline-flex flex-wrap items-center gap-2 rounded-full border border-orange/45 bg-orange-50 px-3 py-1.5"
    >
      <span role="status" className="font-[family-name:var(--font-mono)] text-[0.66rem] uppercase tracking-[0.1em] text-orange">
        {message}
      </span>
      <button
        type="button"
        onClick={handleClick}
        disabled={busy}
        className="rounded-full bg-orange px-3.5 py-1.5 font-[family-name:var(--font-mono)] text-[0.66rem] uppercase tracking-[0.12em] text-white transition-colors hover:bg-graphite disabled:opacity-60"
      >
        {busy ? busyLabel : confirmLabel}
      </button>
      <button
        type="button"
        onClick={() => setArmed(false)}
        disabled={busy}
        className="rounded-full px-3 py-1.5 font-[family-name:var(--font-mono)] text-[0.66rem] uppercase tracking-[0.12em] text-graphite-500 transition-colors hover:text-graphite"
      >
        {cancelLabel}
      </button>
    </span>
  );
}
