import type { ReactNode } from "react";
import Link from "next/link";
import { Reveal } from "@/components/motion/reveal";
import { isSupabaseReady, supabaseMissingHint } from "@/lib/supabase/status";
import type { ApprovalStatus, FileStatus, ProjectStatus } from "@/lib/types";

/* ---------------------------------------------------------------------------
   Estados de sistema — honestidade antes de qualquer dado
   ------------------------------------------------------------------------- */

/** Banco não configurado: diz exatamente o que falta, sem fingir funcionar. */
export function SupabaseNotConfigured({ area = "área do cliente" }: { area?: string }) {
  return (
    <div
      role="alert"
      className="rounded-[var(--radius-card)] border border-orange/40 bg-orange-50 p-7 md:p-10"
    >
      <p className="label-mono text-orange-600">Banco de dados não configurado</p>
      <h2 className="text-title mt-3">Esta {area} precisa do Supabase para funcionar</h2>
      <p className="mt-4 max-w-2xl text-graphite-700">{supabaseMissingHint}</p>
      <p className="mt-3 max-w-2xl text-sm text-graphite-600">
        Enquanto isso nada é exibido como se fosse real: sem banco não há projetos, arquivos
        nem aprovações para mostrar.
        {!isSupabaseReady && (
          <span>
            {" "}
            Variáveis ausentes:{" "}
            <code className="font-mono text-graphite-800">NEXT_PUBLIC_SUPABASE_URL</code> e{" "}
            <code className="font-mono text-graphite-800">NEXT_PUBLIC_SUPABASE_ANON_KEY</code>.
          </span>
        )}
      </p>
      <Link href="/" className="btn btn-ghost mt-6">
        Voltar ao site
      </Link>
    </div>
  );
}

/** Conta logada sem cliente vinculado (ex.: administradora sem projeto). */
export function NoClientLinked() {
  return (
    <div className="rounded-[var(--radius-card)] border border-dashed border-graphite/25 bg-white p-8 md:p-12">
      <p className="label-mono text-graphite-500">Sem vínculo</p>
      <h2 className="text-title mt-3">Sua conta não está vinculada a um cliente</h2>
      <p className="mt-4 max-w-xl text-graphite-600">
        A área do cliente mostra os projetos de uma conta de cliente vinculada. Se você é da
        equipe do estúdio, use o painel administrativo.
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Link href="/admin" className="btn btn-primary">
          Painel administrativo
        </Link>
        <Link href="/" className="btn btn-ghost">
          Voltar ao site
        </Link>
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-[var(--radius-card)] border border-dashed border-graphite/25 bg-white p-8 text-center md:p-12">
      <span className="text-outline-orange text-title" aria-hidden="true">
        0
      </span>
      <p className="text-title mt-2">{title}</p>
      <p className="mx-auto mt-3 max-w-md text-graphite-600">{description}</p>
      {action && <div className="mt-6 flex justify-center">{action}</div>}
    </div>
  );
}

export function ErrorState({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="rounded-[var(--radius-card)] border border-orange/40 bg-orange-50 p-7"
    >
      <p className="label-mono text-orange-600">Não foi possível carregar</p>
      <p className="mt-3 text-graphite-700">{message}</p>
    </div>
  );
}

export function Notice({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: "neutral" | "accent";
}) {
  return (
    <p
      role="status"
      className={`rounded-2xl px-5 py-4 text-sm ${
        tone === "accent"
          ? "bg-orange-50 text-orange-600"
          : "border border-graphite/10 bg-white text-graphite-600"
      }`}
    >
      {children}
    </p>
  );
}

/* ---------------------------------------------------------------------------
   Cabeçalho de página
   ------------------------------------------------------------------------- */

export function PageHeader({
  eyebrow,
  title,
  lede,
  meta,
}: {
  eyebrow: string;
  title: ReactNode;
  lede?: string;
  meta?: ReactNode;
}) {
  return (
    <Reveal>
      <header className="border-b border-graphite/10 pb-8">
        <p className="label-mono mb-4 flex items-center gap-3 text-graphite-500">
          <span className="h-px w-8 bg-orange" aria-hidden="true" />
          {eyebrow}
        </p>
        <div className="flex flex-wrap items-end justify-between gap-5">
          <h1 className="text-title max-w-3xl">{title}</h1>
          {meta}
        </div>
        {lede && <p className="mt-4 max-w-2xl text-graphite-600">{lede}</p>}
      </header>
    </Reveal>
  );
}

/* ---------------------------------------------------------------------------
   Indicadores e etiquetas
   ------------------------------------------------------------------------- */

export function StatCard({
  label,
  value,
  hint,
  href,
}: {
  label: string;
  value: number | string;
  hint: string;
  href?: string;
}) {
  const body = (
    <>
      <span className="label-mono text-graphite-500">{label}</span>
      <span className="text-title mt-3 block tabular-nums transition-colors group-hover:text-orange">
        {value}
      </span>
      <span className="mt-2 block text-sm text-graphite-500">{hint}</span>
    </>
  );

  if (href) {
    return (
      <Link
        href={href}
        className="card group block p-6 focus-visible:border-orange"
        aria-label={`${label}: ${value}. ${hint}`}
      >
        {body}
      </Link>
    );
  }

  return <div className="card group p-6">{body}</div>;
}

const PROJECT_STATUS: Record<ProjectStatus, string> = {
  planning: "Em planejamento",
  in_progress: "Em produção",
  review: "Em revisão",
  delivered: "Entregue",
  archived: "Arquivado",
};

const FILE_STATUS: Record<FileStatus, string> = {
  internal: "Interno",
  pending: "Aguardando aprovação",
  approved: "Aprovado",
  released: "Liberado",
};

const APPROVAL_STATUS: Record<ApprovalStatus, string> = {
  pending: "Pendente",
  approved: "Aprovado",
  changes_requested: "Ajustes pedidos",
};

export function StatusChip({
  kind,
  status,
}: {
  kind: "project" | "file" | "approval";
  status: string;
}) {
  const label =
    kind === "project"
      ? (PROJECT_STATUS[status as ProjectStatus] ?? status)
      : kind === "file"
        ? (FILE_STATUS[status as FileStatus] ?? status)
        : (APPROVAL_STATUS[status as ApprovalStatus] ?? status);

  const accent =
    status === "delivered" || status === "released" || status === "approved"
      ? "border-orange/50 bg-orange-50 text-orange-600"
      : status === "pending" || status === "review"
        ? "border-graphite/25 bg-pink text-graphite-700"
        : "border-graphite/15 bg-white text-graphite-600";

  return <span className={`chip ${accent}`}>{label}</span>;
}
