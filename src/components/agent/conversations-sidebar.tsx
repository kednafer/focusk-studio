"use client";

import type { ConversationDto } from "@/lib/agent/types";
import { formatDateTime, pillGhost, pillPrimary } from "./styles";

type Props = {
  conversations: ConversationDto[];
  activeId: string | null;
  loading: boolean;
  onSelect: (id: string) => void;
  onNew: () => void;
  onDelete: (id: string) => void;
  /** Fecha o drawer no mobile após alguma ação. */
  onNavigate?: () => void;
};

export function ConversationsSidebar({
  conversations,
  activeId,
  loading,
  onSelect,
  onNew,
  onDelete,
  onNavigate,
}: Props) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center justify-between gap-3 px-4 pt-4">
        <div>
          <p className="label-mono text-graphite-500">Histórico</p>
          <h2 className="mt-1 font-display text-base font-extrabold tracking-tight">
            Conversas
          </h2>
        </div>
        <button
          type="button"
          onClick={onNew}
          className={pillPrimary}
          aria-label="Iniciar uma conversa nova"
        >
          Nova
        </button>
      </div>

      <div className="mt-3 min-h-0 flex-1 overflow-y-auto px-3 pb-4">
        {loading ? (
          <p
            className="px-1 py-3 text-sm text-graphite-500"
            role="status"
            aria-live="polite"
          >
            Carregando conversas…
          </p>
        ) : conversations.length === 0 ? (
          <p className="px-1 py-3 text-sm leading-relaxed text-graphite-500">
            Nenhuma conversa ainda. Comece uma nova — o histórico fica salvo
            aqui.
          </p>
        ) : (
          <ul className="space-y-1.5">
            {conversations.map((conversation) => {
              const active = conversation.id === activeId;
              return (
                <li key={conversation.id}>
                  <div
                    className={`group flex items-stretch gap-1 rounded-2xl border transition ${
                      active
                        ? "border-orange bg-orange-50"
                        : "border-transparent hover:border-graphite/15 hover:bg-bone"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelect(conversation.id);
                        onNavigate?.();
                      }}
                      aria-current={active ? "true" : undefined}
                      className="min-w-0 flex-1 rounded-2xl px-3 py-2.5 text-left focus-visible:outline-2 focus-visible:outline-orange"
                    >
                      <span className="block truncate text-sm font-semibold text-graphite">
                        {conversation.title}
                      </span>
                      <span className="label-mono mt-0.5 block text-[0.6rem] text-graphite-400">
                        {formatDateTime(conversation.updated_at)}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(conversation.id)}
                      aria-label={`Excluir a conversa ${conversation.title}`}
                      className="shrink-0 rounded-2xl px-2.5 text-graphite-400 transition hover:text-orange focus-visible:outline-2 focus-visible:outline-orange"
                    >
                      <span aria-hidden="true">✕</span>
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="border-t border-graphite/10 px-4 py-3">
        <p className="text-xs leading-relaxed text-graphite-500">
          Operações que alteram dados nunca executam sozinhas: elas aparecem em
          <span className="font-semibold text-graphite"> Ações propostas</span>{" "}
          para você confirmar.
        </p>
        <button type="button" onClick={onNew} className={`${pillGhost} mt-3 w-full`}>
          Nova conversa
        </button>
      </div>
    </div>
  );
}
