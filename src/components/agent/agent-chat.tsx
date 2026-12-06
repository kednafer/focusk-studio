"use client";

import { useCallback, useEffect, useState } from "react";
import type { ActionDto, ConversationDto, MessageDto } from "@/lib/agent/types";
import type { AgentActionProposal } from "@/lib/types";
import { formatDateTime, pillGhost, pillPrimary } from "./styles";
import { ConversationsSidebar } from "./conversations-sidebar";
import { MessageThread } from "./message-thread";
import { NotConfigured } from "./not-configured";

/* ---------------------------------------------------------------------------
   Ações propostas — resumo exibido ANTES de executar
   ------------------------------------------------------------------------- */

const OPERATION_LABELS: Record<AgentActionProposal["operacao"], string> = {
  enviar: "Enviar / anexar arquivo",
  substituir: "Substituir versão",
  excluir: "Excluir arquivo",
  liberar: "Liberar ao cliente",
  criar_pasta: "Criar pasta",
  mover: "Mover / alterar arquivo",
  consulta: "Consulta (sem alteração)",
};

const STATUS_LABELS: Record<string, string> = {
  proposed: "aguardando confirmação",
  confirmed: "confirmada",
  executed: "executada",
  failed: "falhou",
  cancelled: "cancelada",
};

function resultSummary(action: ActionDto): string | null {
  const summary = action.result?.summary;
  return typeof summary === "string" && summary.trim() ? summary : null;
}

function ProposalSummary({ proposal }: { proposal: AgentActionProposal }) {
  const rows: Array<[string, string]> = [
    ["Cliente", proposal.cliente ?? "—"],
    ["Projeto", proposal.projeto ?? "—"],
    ["Pasta", proposal.pasta ?? "—"],
    ["Arquivo", proposal.arquivo ?? "—"],
  ];
  if (proposal.nome) rows.push(["Nome do arquivo", proposal.nome]);
  if (proposal.versao) rows.push(["Versão", proposal.versao]);
  if (proposal.descricao) rows.push(["Descrição", proposal.descricao]);
  if (proposal.categoria) rows.push(["Categoria", proposal.categoria]);
  rows.push([
    "Visibilidade",
    proposal.visivelAoCliente ? "Visível ao cliente" : "Não visível ao cliente (interno)",
  ]);
  rows.push(["Operação", OPERATION_LABELS[proposal.operacao] ?? proposal.operacao]);

  return (
    <dl className="mt-3 space-y-1.5 rounded-2xl border border-graphite/10 bg-bone px-4 py-3">
      {rows.map(([term, value]) => (
        <div key={term} className="flex flex-wrap gap-x-3 text-sm">
          <dt className="label-mono shrink-0 pt-0.5 text-graphite-400">{term}</dt>
          <dd className="min-w-0 font-medium text-graphite-700">{value}</dd>
        </div>
      ))}
      {proposal.justificativa ? (
        <p className="pt-1 text-xs leading-relaxed text-graphite-500">{proposal.justificativa}</p>
      ) : null}
    </dl>
  );
}

export function ActionsPanel({
  actions,
  loading,
  busyId,
  onConfirm,
  onCancel,
}: {
  actions: ActionDto[];
  loading: boolean;
  busyId: string | null;
  onConfirm: (id: string) => void;
  onCancel: (id: string) => void;
}) {
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  return (
    <section
      className="flex min-h-0 flex-col rounded-[1.5rem] border border-graphite/10 bg-white"
      aria-label="Ações propostas pelo agente"
    >
      <header className="border-b border-graphite/10 px-5 py-4">
        <p className="label-mono text-graphite-500">somente leitura até confirmar</p>
        <h2 className="mt-1 font-display text-base font-extrabold tracking-tight">
          Ações propostas
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-graphite-500">
          Nada é enviado, substituído, excluído ou liberado sem a sua confirmação.
        </p>
      </header>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4">
        {loading ? (
          <p className="text-sm text-graphite-500" role="status" aria-live="polite">
            Carregando ações…
          </p>
        ) : actions.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-graphite/20 bg-bone px-4 py-5 text-sm leading-relaxed text-graphite-500">
            Nenhuma ação proposta ainda. Quando o agente identificar uma operação, o resumo
            completo aparece aqui para você decidir.
          </p>
        ) : (
          actions.map((action) => {
            const busy = busyId === action.id;
            const summary = resultSummary(action);
            return (
              <article
                key={action.id}
                className="rounded-[1.25rem] border border-graphite/10 px-4 py-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="font-display text-sm font-extrabold tracking-tight">
                    {OPERATION_LABELS[action.proposal.operacao] ?? action.proposal.operacao}
                  </p>
                  <span
                    className={`chip ${
                      action.status === "executed"
                        ? "border-graphite bg-graphite text-white"
                        : action.status === "failed"
                          ? "border-orange bg-orange text-white"
                          : action.status === "proposed"
                            ? "border-orange/50 bg-orange-50 text-orange"
                            : "border-graphite/20 text-graphite-500"
                    }`}
                  >
                    {STATUS_LABELS[action.status] ?? action.status}
                  </span>
                </div>

                <ProposalSummary proposal={action.proposal} />

                {summary ? (
                  <p
                    className="mt-3 text-sm leading-relaxed text-graphite-600"
                    role="status"
                    aria-live="polite"
                  >
                    {summary}
                  </p>
                ) : null}

                <p className="label-mono mt-3 text-graphite-400">
                  {formatDateTime(action.created_at)}
                  {action.executed_at ? ` · executada em ${formatDateTime(action.executed_at)}` : ""}
                </p>

                {action.status === "proposed" ? (
                  confirmingId === action.id ? (
                    <div
                      className="mt-4 rounded-2xl border border-orange/40 bg-orange-50 px-4 py-3"
                      role="alertdialog"
                      aria-label="Confirmar execução da ação"
                    >
                      <p className="text-sm font-semibold text-graphite">
                        Executar esta operação agora?
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-graphite-600">
                        A ação roda pelo backend autenticado e o resultado só é exibido depois
                        que o sistema confirmar. Esta decisão fica registrada com data e
                        responsável.
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => onConfirm(action.id)}
                          className="btn btn-orange px-4 py-2.5 text-xs disabled:opacity-60"
                        >
                          {busy ? "Executando…" : "Sim, executar"}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setConfirmingId(null)}
                          className={`${pillGhost} disabled:opacity-60`}
                        >
                          Voltar
                        </button>
                      </div>
                    </div>
                  ) : cancellingId === action.id ? (
                    <div className="mt-4 rounded-2xl border border-graphite/15 bg-bone px-4 py-3">
                      <p className="text-sm font-semibold text-graphite">Cancelar esta proposta?</p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => onCancel(action.id)}
                          className={`${pillGhost} disabled:opacity-60`}
                        >
                          {busy ? "Cancelando…" : "Sim, cancelar"}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setCancellingId(null)}
                          className={`${pillPrimary} disabled:opacity-60`}
                        >
                          Manter proposta
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-4 flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setCancellingId(null);
                          setConfirmingId(action.id);
                        }}
                        className="btn btn-orange px-4 py-2.5 text-xs disabled:opacity-60"
                      >
                        Confirmar e executar
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setConfirmingId(null);
                          setCancellingId(action.id);
                        }}
                        className={`${pillGhost} disabled:opacity-60`}
                      >
                        Cancelar proposta
                      </button>
                    </div>
                  )
                ) : null}
              </article>
            );
          })
        )}
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------------------
   Chat completo do agente
   ------------------------------------------------------------------------- */

type ApiEnvelope<T> = { ok: boolean; data?: T; message?: string; code?: string; missing?: string[] };

async function apiCall<T>(path: string, init?: RequestInit): Promise<ApiEnvelope<T>> {
  const response = await fetch(path, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  return (await response.json()) as ApiEnvelope<T>;
}

type Props = {
  aiConfigured: boolean;
  aiMissing: string[];
  aiFallback: string;
  supabaseConfigured: boolean;
};

export function AgentChat({ aiConfigured, aiMissing, aiFallback, supabaseConfigured }: Props) {
  const [configured, setConfigured] = useState(aiConfigured);
  const [missing, setMissing] = useState(aiMissing);
  const [conversations, setConversations] = useState<ConversationDto[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<MessageDto[]>([]);
  const [actions, setActions] = useState<ActionDto[]>([]);
  const [loadingConvs, setLoadingConvs] = useState(configured && supabaseConfigured);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [loadingActions, setLoadingActions] = useState(configured && supabaseConfigured);
  const [sending, setSending] = useState(false);
  const [busyActionId, setBusyActionId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const activeTitle =
    conversations.find((c) => c.id === activeId)?.title ?? "Nova conversa";

  const canLoad = configured && supabaseConfigured;

  const loadActions = useCallback(async () => {
    try {
      const result = await apiCall<{ actions: ActionDto[] }>("/api/agent/actions");
      if (result.ok && result.data) {
        setActions(result.data.actions);
      } else if (result.message) {
        setError(result.message);
      }
    } catch {
      setError("Não foi possível carregar as ações propostas agora.");
    } finally {
      setLoadingActions(false);
    }
  }, []);

  // Carregamento inicial: as chamadas vivem dentro do efeito e os estados só
  // mudam quando as respostas chegam (nunca de forma síncrona no corpo).
  useEffect(() => {
    if (!canLoad) return;
    let cancelled = false;

    (async () => {
      const results = await Promise.all([
        apiCall<{ conversations: ConversationDto[] }>("/api/agent/conversations"),
        apiCall<{ actions: ActionDto[] }>("/api/agent/actions"),
      ]).catch(() => null);

      if (cancelled) return;
      setLoadingConvs(false);
      setLoadingActions(false);

      if (!results) {
        setError("Não foi possível carregar o histórico do agente agora.");
        return;
      }

      const [convResult, actResult] = results;
      if (convResult.ok && convResult.data) {
        setConversations(convResult.data.conversations);
      } else if (convResult.code === "not_configured") {
        setConfigured(false);
        setMissing(convResult.missing ?? []);
        return;
      } else if (convResult.message) {
        setError(convResult.message);
      }

      if (actResult.ok && actResult.data) {
        setActions(actResult.data.actions);
      } else if (actResult.message && !convResult.message) {
        setError(actResult.message);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [canLoad]);

  async function selectConversation(id: string) {
    setActiveId(id);
    setError(null);
    setNotice(null);
    setDrawerOpen(false);
    setLoadingMsgs(true);
    try {
      const result = await apiCall<{ messages: MessageDto[] }>(
        `/api/agent/conversations/${id}/messages`,
      );
      if (result.ok && result.data) {
        setMessages(result.data.messages);
      } else {
        setMessages([]);
        setError(result.message ?? "Não foi possível carregar esta conversa.");
      }
    } catch {
      setMessages([]);
      setError("Não foi possível carregar esta conversa agora.");
    } finally {
      setLoadingMsgs(false);
    }
  }

  async function createConversation(): Promise<string | null> {
    const result = await apiCall<{ conversation: ConversationDto }>("/api/agent/conversations", {
      method: "POST",
      body: JSON.stringify({}),
    });
    if (!result.ok || !result.data) {
      if (result.code === "not_configured") {
        setConfigured(false);
        setMissing(result.missing ?? []);
      }
      setError(result.message ?? "Não foi possível criar uma conversa nova.");
      return null;
    }
    const conversation = result.data.conversation;
    setConversations((prev) => [conversation, ...prev]);
    setActiveId(conversation.id);
    setMessages([]);
    return conversation.id;
  }

  async function handleNew() {
    setError(null);
    setNotice(null);
    setDraft("");
    setDrawerOpen(false);
    if (!canLoad) {
      setActiveId(null);
      setMessages([]);
      return;
    }
    await createConversation();
  }

  async function handleDelete(id: string) {
    const title = conversations.find((c) => c.id === id)?.title ?? "esta conversa";
    if (!window.confirm(`Excluir a conversa “${title}”? O histórico dela será removido.`)) return;

    const result = await apiCall<{ deleted: boolean }>(`/api/agent/conversations/${id}`, {
      method: "DELETE",
    });
    if (!result.ok) {
      setError(result.message ?? "Não foi possível excluir a conversa.");
      return;
    }
    setConversations((prev) => prev.filter((c) => c.id !== id));
    if (activeId === id) {
      setActiveId(null);
      setMessages([]);
    }
    setNotice("Conversa excluída.");
  }

  async function handleSend(text: string) {
    const content = text.trim();
    if (!content || sending || !canLoad) return;

    setError(null);
    setNotice(null);
    setSending(true);

    const tempUser: MessageDto = {
      id: `temp-${Date.now()}`,
      conversation_id: activeId ?? "",
      role: "user",
      content,
      tool_calls: [],
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, tempUser]);
    setDraft("");

    try {
      let conversationId = activeId;
      if (!conversationId) {
        conversationId = await createConversation();
        if (!conversationId) {
          setMessages((prev) => prev.filter((m) => m.id !== tempUser.id));
          return;
        }
      }

      const result = await apiCall<{
        conversation: ConversationDto;
        assistantMessage: MessageDto;
        proposals: ActionDto[];
      }>("/api/agent/messages", {
        method: "POST",
        body: JSON.stringify({ conversationId, content }),
      });

      if (!result.ok || !result.data) {
        setMessages((prev) => prev.filter((m) => m.id !== tempUser.id));
        if (result.code === "not_configured") {
          setConfigured(false);
          setMissing(result.missing ?? []);
          return;
        }
        setError(result.message ?? "O agente não conseguiu responder agora.");
        return;
      }

      const { conversation, assistantMessage, proposals } = result.data;
      setActiveId(conversation.id);
      setConversations((prev) => {
        const exists = prev.some((c) => c.id === conversation.id);
        return exists
          ? prev.map((c) => (c.id === conversation.id ? conversation : c))
          : [conversation, ...prev];
      });
      setMessages((prev) => [...prev, assistantMessage]);
      if (proposals.length > 0) {
        setNotice(
          `${proposals.length} ${proposals.length === 1 ? "ação proposta" : "ações propostas"} aguardando sua confirmação no painel ao lado. Nada foi executado ainda.`,
        );
        void loadActions();
      }
    } catch {
      setMessages((prev) => prev.filter((m) => m.id !== tempUser.id));
      setError("Não foi possível falar com o agente agora. Tente novamente.");
    } finally {
      setSending(false);
    }
  }

  async function handleConfirm(id: string) {
    setBusyActionId(id);
    setLoadingActions(true);
    setError(null);
    setNotice(null);
    try {
      const result = await apiCall<{ action: ActionDto }>(`/api/agent/actions/${id}/confirm`, {
        method: "POST",
      });
      if (!result.ok) {
        setError(result.message ?? "A ação não foi executada.");
        await loadActions();
        return;
      }
      // Resultado exibido somente após a confirmação do sistema (resposta da API).
      const summary = result.data?.action ? resultSummary(result.data.action) : null;
      setNotice(summary ?? "Ação executada e registrada.");
      await loadActions();
    } catch {
      setError("Não foi possível executar a ação agora. Verifique o painel de ações.");
    } finally {
      setBusyActionId(null);
    }
  }

  async function handleCancel(id: string) {
    setBusyActionId(id);
    setLoadingActions(true);
    setError(null);
    setNotice(null);
    try {
      const result = await apiCall<{ action: ActionDto }>(`/api/agent/actions/${id}/cancel`, {
        method: "POST",
      });
      if (!result.ok) {
        setError(result.message ?? "Não foi possível cancelar a proposta.");
      } else {
        setNotice("Proposta cancelada. Nenhuma alteração foi realizada.");
      }
      await loadActions();
    } catch {
      setError("Não foi possível cancelar a proposta agora.");
    } finally {
      setBusyActionId(null);
    }
  }

  if (!configured) {
    return <NotConfigured missing={missing} fallback={aiFallback} />;
  }

  return (
    <div className="space-y-4">
      {!supabaseConfigured ? (
        <div
          className="rounded-[1.25rem] border border-orange/40 bg-orange-50 px-5 py-4"
          role="status"
        >
          <p className="label-mono text-orange">banco de dados não configurado</p>
          <p className="mt-2 text-sm leading-relaxed text-graphite-700">
            O agente precisa do Supabase para salvar histórico e executar ações com auditoria.
            Copie <code className="font-mono text-xs">.env.example</code> para{" "}
            <code className="font-mono text-xs">.env</code> e preencha as variáveis do Supabase.
            Nenhuma conversa é simulada enquanto o banco estiver ausente.
          </p>
        </div>
      ) : null}

      {error ? (
        <p
          className="rounded-2xl border border-pink-400 bg-pink px-4 py-3 text-sm text-graphite-700"
          role="alert"
          aria-live="assertive"
        >
          {error}
        </p>
      ) : null}
      {notice ? (
        <p
          className="rounded-2xl border border-graphite/15 bg-white px-4 py-3 text-sm text-graphite-700"
          role="status"
          aria-live="polite"
        >
          {notice}
        </p>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-[17rem_minmax(0,1fr)_21rem]">
        {/* Histórico — sidebar no desktop, gaveta no mobile */}
        <aside className="hidden min-h-0 xl:block" aria-label="Histórico de conversas">
          <div className="h-full max-h-[42rem] rounded-[1.5rem] border border-graphite/10 bg-white">
            <ConversationsSidebar
              conversations={conversations}
              activeId={activeId}
              loading={loadingConvs}
              onSelect={(id) => void selectConversation(id)}
              onNew={() => void handleNew()}
              onDelete={(id) => void handleDelete(id)}
            />
          </div>
        </aside>

        {drawerOpen ? (
          <div className="fixed inset-0 z-50 xl:hidden" role="dialog" aria-modal="true" aria-label="Histórico de conversas">
            <button
              type="button"
              aria-label="Fechar histórico"
              className="absolute inset-0 bg-graphite/60 backdrop-blur-sm"
              onClick={() => setDrawerOpen(false)}
            />
            <div className="absolute inset-y-0 left-0 w-[19rem] max-w-[85vw] bg-white shadow-[var(--shadow-lift)]">
              <ConversationsSidebar
                conversations={conversations}
                activeId={activeId}
                loading={loadingConvs}
                onSelect={(id) => void selectConversation(id)}
                onNew={() => void handleNew()}
                onDelete={(id) => void handleDelete(id)}
                onNavigate={() => setDrawerOpen(false)}
              />
            </div>
          </div>
        ) : null}

        {/* Chat */}
        <section
          className="flex min-h-[34rem] flex-col rounded-[1.5rem] border border-graphite/10 bg-white xl:max-h-[42rem]"
          aria-label="Conversa com o agente"
        >
          <div className="flex items-center gap-2 border-b border-graphite/10 px-4 py-2.5 xl:hidden">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className={pillGhost}
              aria-haspopup="dialog"
            >
              Conversas
            </button>
            <button type="button" onClick={() => void handleNew()} className={pillPrimary}>
              Nova
            </button>
          </div>

          <MessageThread
            title={activeTitle}
            messages={messages}
            loading={loadingMsgs}
            sending={sending}
            configured={configured}
            onSuggestion={(text) => void handleSend(text)}
          />

          <form
            className="border-t border-graphite/10 px-4 py-4 sm:px-6"
            onSubmit={(event) => {
              event.preventDefault();
              void handleSend(draft);
            }}
          >
            <label htmlFor="agent-message" className="label-mono block text-graphite-500">
              Mensagem para o agente
            </label>
            <div className="mt-2 flex items-end gap-2">
              <textarea
                id="agent-message"
                className="field min-h-11 flex-1 resize-y"
                rows={2}
                maxLength={4000}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    void handleSend(draft);
                  }
                }}
                placeholder="Ex.: Quais arquivos estão pendentes no projeto X?"
                disabled={!canLoad || sending}
                aria-describedby="agent-message-hint"
              />
              <button
                type="submit"
                disabled={!canLoad || sending || !draft.trim()}
                className="btn btn-orange shrink-0 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {sending ? "Enviando…" : "Enviar"}
                <span aria-hidden="true">→</span>
              </button>
            </div>
            <p id="agent-message-hint" className="mt-2 text-xs leading-relaxed text-graphite-500">
              O agente nunca presume que um arquivo foi anexado. Se faltar cliente, projeto ou
              pasta, ele pergunta antes de propor qualquer ação.
            </p>
          </form>
        </section>

        {/* Ações propostas */}
        <div className="min-h-0 xl:max-h-[42rem]">
          <ActionsPanel
            actions={actions}
            loading={loadingActions}
            busyId={busyActionId}
            onConfirm={(id) => void handleConfirm(id)}
            onCancel={(id) => void handleCancel(id)}
          />
        </div>
      </div>
    </div>
  );
}
