"use client";

import { useEffect, useRef } from "react";
import type { MessageDto } from "@/lib/agent/types";
import { formatDateTime } from "./styles";

type Props = {
  title: string;
  messages: MessageDto[];
  loading: boolean;
  sending: boolean;
  configured: boolean;
  onSuggestion: (text: string) => void;
};

const SUGGESTIONS = [
  "Listar os clientes",
  "Quais arquivos estão pendentes?",
  "Quero criar uma pasta nova",
];

export function MessageThread({
  title,
  messages,
  loading,
  sending,
  configured,
  onSuggestion,
}: Props) {
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    endRef.current?.scrollIntoView({
      behavior: reduced ? "auto" : "smooth",
      block: "end",
    });
  }, [messages.length, sending]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex items-center justify-between gap-3 border-b border-graphite/10 px-4 py-3 sm:px-6">
        <div className="min-w-0">
          <p className="label-mono text-graphite-500">Conversa atual</p>
          <h2 className="mt-0.5 truncate font-display text-base font-extrabold tracking-tight">
            {title}
          </h2>
        </div>
        {configured ? (
          <span className="chip shrink-0 border-graphite/20 text-graphite-500">
            privado
          </span>
        ) : (
          <span className="chip shrink-0 border-orange/50 bg-orange-50 text-orange">
            sem integração
          </span>
        )}
      </header>

      <div
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-5 sm:px-6"
        aria-live="polite"
        aria-busy={sending || loading}
      >
        {loading ? (
          <p className="text-sm text-graphite-500" role="status">
            Carregando mensagens…
          </p>
        ) : messages.length === 0 ? (
          <Onboarding configured={configured} onSuggestion={onSuggestion} />
        ) : (
          <ol className="flex flex-col gap-4">
            {messages.map((message) => (
              <MessageBubble key={message.id} message={message} />
            ))}
          </ol>
        )}

        {sending ? (
          <div
            className="mt-4 inline-flex items-center gap-2 rounded-2xl border border-graphite/10 bg-bone px-4 py-2.5"
            role="status"
          >
            <span className="flex gap-1" aria-hidden="true">
              <span className="size-1.5 animate-pulse rounded-full bg-orange" />
              <span className="size-1.5 animate-pulse rounded-full bg-orange [animation-delay:150ms]" />
              <span className="size-1.5 animate-pulse rounded-full bg-orange [animation-delay:300ms]" />
            </span>
            <span className="label-mono text-graphite-600">Pensando…</span>
          </div>
        ) : null}

        <div ref={endRef} />
      </div>
    </div>
  );
}

function MessageBubble({ message }: { message: MessageDto }) {
  const isUser = message.role === "user";

  return (
    <li className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
      <article
        className={`max-w-[88%] rounded-[1.25rem] px-4 py-3 sm:max-w-[78%] ${
          isUser
            ? "bg-graphite text-white"
            : "border border-graphite/10 bg-bone text-graphite"
        }`}
      >
        <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">
          {message.content}
        </p>

        {message.tool_calls.length > 0 ? (
          <ul className="mt-2.5 flex flex-wrap gap-1.5">
            {message.tool_calls.map((call, index) => (
              <li
                key={`${call.name}-${index}`}
                className={`chip ${
                  isUser
                    ? "border-white/30 text-white/80"
                    : "border-graphite/20 bg-white text-graphite-600"
                }`}
                title={call.args}
              >
                {call.name}
              </li>
            ))}
          </ul>
        ) : null}

        <time
          dateTime={message.created_at}
          className={`label-mono mt-2 block text-[0.58rem] ${
            isUser ? "text-white/55" : "text-graphite-400"
          }`}
        >
          {formatDateTime(message.created_at)}
        </time>
      </article>
    </li>
  );
}

function Onboarding({
  configured,
  onSuggestion,
}: {
  configured: boolean;
  onSuggestion: (text: string) => void;
}) {
  return (
    <div className="mx-auto max-w-lg rounded-[1.25rem] border border-graphite/10 bg-bone p-5">
      <p className="label-mono text-graphite-500">Como começar</p>
      <h3 className="mt-2 font-display text-lg font-extrabold tracking-tight">
        Pergunte ou peça uma ação
      </h3>
      <ul className="mt-3 space-y-2 text-sm leading-relaxed text-graphite-700">
        <li>• Consultar clientes, projetos, pastas e arquivos.</li>
        <li>
          • Proponha criar pastas, anexar arquivos, substituir versões, mudar
          categorias, liberar ao cliente ou excluir — nada executa sem sua
          confirmação.
        </li>
        <li>• Se faltar alguma informação, o agente responde com uma pergunta curta.</li>
      </ul>

      {configured ? (
        <div className="mt-4">
          <p className="label-mono text-graphite-500">Sugestões</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {SUGGESTIONS.map((text) => (
              <button
                key={text}
                type="button"
                onClick={() => onSuggestion(text)}
                className="chip transition hover:border-orange hover:text-orange focus-visible:outline-2 focus-visible:outline-orange"
              >
                {text}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
