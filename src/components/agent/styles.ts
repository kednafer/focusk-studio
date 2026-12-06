/**
 * Classes e formatadores compartilhados da interface do agente.
 * (Arquivo de cliente: apenas strings — nenhum servidor, nenhuma chave.)
 */

/** Pílula compacta de ação secundária. */
export const pillGhost =
  "inline-flex items-center justify-center gap-2 rounded-full border border-graphite/25 px-4 py-2 " +
  "font-mono text-[0.66rem] uppercase tracking-[0.14em] text-graphite transition " +
  "hover:border-orange hover:text-orange focus-visible:outline-2 focus-visible:outline-orange";

/** Pílula compacta de ação principal. */
export const pillPrimary =
  "inline-flex items-center justify-center gap-2 rounded-full bg-graphite px-4 py-2 " +
  "font-mono text-[0.66rem] uppercase tracking-[0.14em] text-white transition " +
  "hover:bg-orange focus-visible:outline-2 focus-visible:outline-orange disabled:opacity-50";

/** Botão de envio do chat (utilitário do design system). */
export const sendButton =
  "btn btn-orange shrink-0 disabled:cursor-not-allowed disabled:opacity-50";

export const panelClass =
  "rounded-[1.5rem] border border-graphite/10 bg-white";

export const scrollArea =
  "min-h-0 flex-1 overflow-y-auto overscroll-contain";

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}
