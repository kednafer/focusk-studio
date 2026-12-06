"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";

type DecisionResponse = {
  ok?: boolean;
  message?: string;
  data?: { message?: string };
};

type Status = { kind: "ok" | "err"; msg: string } | null;

/**
 * Ações de aprovação: "Aprovar" e "Pedir ajustes" (com comentário).
 * A decisão é registrada no servidor com data e responsável.
 */
export function ApprovalActions({ approvalId }: { approvalId: string }) {
  const router = useRouter();
  const commentId = useId();
  const [mode, setMode] = useState<"idle" | "comment">("idle");
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState<"approve" | "request" | null>(null);
  const [status, setStatus] = useState<Status>(null);

  async function submit(decision: "approved" | "changes_requested") {
    if (busy) return;

    const trimmed = comment.trim();
    if (decision === "changes_requested" && trimmed.length < 5) {
      setStatus({ kind: "err", msg: "Conte um pouco mais sobre o ajuste que você precisa." });
      return;
    }

    setBusy(decision === "approved" ? "approve" : "request");
    setStatus(null);

    try {
      const response = await fetch(`/api/client/approvals/${approvalId}/decision`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision,
          ...(decision === "changes_requested" ? { comment: trimmed } : {}),
        }),
      });

      const payload = (await response.json().catch(() => null)) as DecisionResponse | null;

      if (!response.ok || !payload?.ok) {
        setStatus({
          kind: "err",
          msg: payload?.message ?? "Não foi possível registrar sua decisão.",
        });
        return;
      }

      setStatus({
        kind: "ok",
        msg: payload.data?.message ?? "Decisão registrada.",
      });
      setMode("idle");
      setComment("");
      router.refresh();
    } catch {
      setStatus({ kind: "err", msg: "Falha de conexão. Tente novamente." });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => submit("approved")}
          disabled={busy !== null}
          aria-busy={busy === "approve"}
          className="btn btn-orange disabled:cursor-not-allowed disabled:opacity-60"
        >
          {busy === "approve" ? "Registrando…" : "Aprovar"}
          <span aria-hidden="true">✓</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setMode((value) => (value === "comment" ? "idle" : "comment"));
            setStatus(null);
          }}
          disabled={busy !== null}
          aria-expanded={mode === "comment"}
          aria-controls={commentId}
          className="btn btn-ghost disabled:cursor-not-allowed disabled:opacity-60"
        >
          Pedir ajustes
          <span aria-hidden="true">✎</span>
        </button>
      </div>

      {mode === "comment" && (
        <div id={commentId} className="rounded-2xl border border-graphite/15 bg-white p-4">
          <label className="block">
            <span className="label-mono mb-2 block text-graphite-500">
              O que precisa ser ajustado?
            </span>
            <textarea
              className="field min-h-28 resize-y"
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              maxLength={2000}
              required
              placeholder="Ex.: cor do fundo mais clara, texto da capa trocado…"
            />
          </label>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => submit("changes_requested")}
              disabled={busy !== null}
              aria-busy={busy === "request"}
              className="btn btn-primary disabled:cursor-not-allowed disabled:opacity-60"
            >
              {busy === "request" ? "Enviando…" : "Enviar pedido"}
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("idle");
                setStatus(null);
              }}
              disabled={busy !== null}
              className="btn btn-ghost px-5 py-2.5 text-[0.68rem]"
            >
              Cancelar
            </button>
            <span className="label-mono ml-auto text-graphite-400">
              {comment.trim().length}/2000
            </span>
          </div>
        </div>
      )}

      <p
        role="status"
        aria-live="polite"
        className={`min-h-5 text-sm ${
          status?.kind === "err"
            ? "text-orange-600"
            : status?.kind === "ok"
              ? "text-graphite-700"
              : "text-graphite-500"
        }`}
      >
        {status?.msg ?? ""}
      </p>
    </div>
  );
}
