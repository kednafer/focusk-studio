import Link from "next/link";
import type { ReactNode } from "react";
import { statusLabel, statusTone, type ChipTone } from "./format";

/* ---------------------------------------------------------------------------
   Cabeçalho de página
   ------------------------------------------------------------------------- */

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="mb-8 flex flex-col gap-5 border-b border-graphite/10 pb-7 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0">
        {eyebrow && <p className="label-mono mb-3 text-orange">{eyebrow}</p>}
        <h1 className="text-title">{title}</h1>
        {description && (
          <p className="text-lede mt-3 max-w-2xl text-graphite-600">{description}</p>
        )}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-3">{actions}</div>}
    </header>
  );
}

/* ---------------------------------------------------------------------------
   Painéis
   ------------------------------------------------------------------------- */

export function Panel({
  title,
  description,
  actions,
  children,
  className = "",
  id,
}: {
  title?: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <section
      id={id}
      className={`rounded-3xl border border-graphite/10 bg-white p-5 sm:p-7 ${className}`}
    >
      {(title || actions) && (
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            {title && <h2 className="text-lg font-extrabold tracking-tight">{title}</h2>}
            {description && <p className="mt-1 text-sm text-graphite-500">{description}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

const NOTICE_TONES: Record<string, string> = {
  info: "border-graphite/15 bg-white",
  warn: "border-orange/40 bg-orange-50",
  danger: "border-pink-400 bg-pink",
};

export function Notice({
  tone = "info",
  title,
  children,
  action,
}: {
  tone?: "info" | "warn" | "danger";
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={`flex flex-col gap-3 rounded-2xl border px-5 py-4 sm:flex-row sm:items-center sm:justify-between ${NOTICE_TONES[tone]}`}
    >
      <div className="min-w-0">
        <p className="label-mono text-graphite-500">{title}</p>
        {children && <div className="mt-2 text-sm text-graphite-600">{children}</div>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

/* ---------------------------------------------------------------------------
   Estados de lista
   ------------------------------------------------------------------------- */

export function Empty({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-graphite/25 bg-bone px-6 py-12 text-center">
      <p className="label-mono text-graphite-400">sem registros</p>
      <p className="mt-3 text-lg font-extrabold tracking-tight">{title}</p>
      {description && (
        <p className="mx-auto mt-2 max-w-md text-sm text-graphite-500">{description}</p>
      )}
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}

export function ErrorPanel({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="rounded-2xl border border-pink-400 bg-pink px-5 py-6 text-sm text-graphite-700"
    >
      <p className="label-mono text-graphite-500">erro ao carregar</p>
      <p className="mt-2">{message}</p>
    </div>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`block animate-pulse rounded-lg bg-graphite/10 ${className}`}
    />
  );
}

/* ---------------------------------------------------------------------------
   Indicadores
   ------------------------------------------------------------------------- */

export function StatCard({
  label,
  value,
  hint,
  href,
}: {
  label: string;
  value: number | string;
  hint?: string;
  href?: string;
}) {
  const body = (
    <>
      <p className="label-mono text-graphite-400">{label}</p>
      <p className="mt-3 font-[family-name:var(--font-display)] text-5xl font-extrabold leading-none tracking-tight">
        {value}
      </p>
      {hint && <p className="mt-3 text-xs text-graphite-500">{hint}</p>}
    </>
  );

  const className =
    "block rounded-3xl border border-graphite/10 bg-white p-5 transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-1.5 hover:border-orange/45 hover:shadow-[var(--shadow-lift)]";

  if (href) {
    return (
      <Link href={href} className={className}>
        {body}
      </Link>
    );
  }
  return <div className={className}>{body}</div>;
}

const CHIP_TONES: Record<ChipTone, string> = {
  ok: "border-graphite bg-graphite text-white",
  hot: "border-orange/45 bg-orange-50 text-orange",
  muted: "border-graphite/15 bg-bone text-graphite-500",
  info: "border-pink-400 bg-pink text-graphite-700",
};

export function StatusChip({ value, children }: { value: string; children?: ReactNode }) {
  return (
    <span className={`chip ${CHIP_TONES[statusTone(value)]}`}>
      {children ?? statusLabel(value)}
    </span>
  );
}

/* ---------------------------------------------------------------------------
   Tabela responsiva
   ------------------------------------------------------------------------- */

export function Table({
  head,
  children,
  minWidth = "44rem",
}: {
  head: ReactNode[];
  children: ReactNode;
  minWidth?: string;
}) {
  return (
    <div className="-mx-1 overflow-x-auto px-1 pb-1">
      <table className="w-full border-collapse text-left text-sm" style={{ minWidth }}>
        <thead>
          <tr className="border-b border-graphite/15">
            {head.map((cell, index) => (
              <th
                key={index}
                scope="col"
                className="label-mono whitespace-nowrap py-3 pr-4 font-normal text-graphite-400 last:pr-0"
              >
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function Td({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return <td className={`py-3 pr-4 align-middle last:pr-0 ${className}`}>{children}</td>;
}

/* ---------------------------------------------------------------------------
   Campos de formulário
   ------------------------------------------------------------------------- */

export function Field({
  label,
  hint,
  htmlFor,
  children,
  className = "",
}: {
  label: string;
  hint?: string;
  htmlFor?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <label htmlFor={htmlFor} className="label-mono mb-2 block text-graphite-500">
        {label}
      </label>
      {children}
      {hint && <p className="mt-1.5 text-xs text-graphite-400">{hint}</p>}
    </div>
  );
}

export function FormMessage({
  message,
  tone = "info",
}: {
  message: string | null;
  tone?: "info" | "error" | "success";
}) {
  if (!message) return null;
  const styles = {
    info: "border-graphite/15 bg-bone text-graphite-600",
    error: "border-pink-400 bg-pink text-graphite-700",
    success: "border-orange/40 bg-orange-50 text-graphite-700",
  } as const;
  return (
    <p role="status" className={`rounded-xl border px-4 py-2.5 text-sm ${styles[tone]}`}>
      {message}
    </p>
  );
}
