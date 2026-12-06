/**
 * Formatação compartilhada do painel. Pura e segura para servidor e navegador.
 */

const BYTES = ["B", "KB", "MB", "GB", "TB"];

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const index = Math.min(BYTES.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const value = bytes / 1024 ** index;
  const digits = index === 0 || value >= 10 ? 0 : 1;
  return `${value.toFixed(digits)} ${BYTES[index]}`;
}

const dateTimeFormatter = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
});

const dateFormatter = new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium" });

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return dateTimeFormatter.format(date);
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return dateFormatter.format(date);
}

/** Rótulos em pt-BR para os enums do banco. */
const LABELS: Record<string, string> = {
  active: "Ativo",
  invited: "Convidado",
  archived: "Arquivado",
  planning: "Planejamento",
  in_progress: "Em andamento",
  review: "Em revisão",
  delivered: "Entregue",
  internal: "Interno",
  pending: "Aguardando",
  approved: "Aprovado",
  released: "Liberado",
  changes_requested: "Pedir ajustes",
  proposed: "Proposta",
  confirmed: "Confirmada",
  executed: "Executada",
  failed: "Falhou",
  cancelled: "Cancelado",
  paid: "Pago",
  refunded: "Estornado",
  trialing: "Teste",
  past_due: "Em atraso",
  paused: "Pausado",
  queued: "Na fila",
  sent: "Enviado",
};

export function statusLabel(value: string): string {
  return LABELS[value] ?? value;
}

export type ChipTone = "ok" | "hot" | "muted" | "info";

const TONES: Record<string, ChipTone> = {
  active: "ok",
  approved: "ok",
  released: "ok",
  paid: "ok",
  delivered: "ok",
  executed: "ok",
  sent: "ok",
  pending: "hot",
  changes_requested: "hot",
  past_due: "hot",
  failed: "hot",
  invited: "info",
  planning: "info",
  in_progress: "info",
  review: "info",
  proposed: "info",
  confirmed: "info",
  queued: "info",
  trialing: "info",
  paused: "muted",
  archived: "muted",
  internal: "muted",
  cancelled: "muted",
  refunded: "muted",
};

export function statusTone(value: string): ChipTone {
  return TONES[value] ?? "muted";
}

export function plural(count: number, singular: string, pluralForm?: string): string {
  return count === 1 ? singular : (pluralForm ?? `${singular}s`);
}
