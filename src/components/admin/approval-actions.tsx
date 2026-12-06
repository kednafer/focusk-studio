"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ApprovalRow } from "@/lib/data/admin-queries";
import { apiJson } from "./api-client";
import { formatDateTime, statusLabel } from "./format";
import { FormMessage, StatusChip } from "./ui";

type Message = { text: string; tone: "error" | "success" };

/**
 * Decisão sobre uma aprovação. A API revalida que a fila ainda está pendente
 * (uma decisão duplicada recebe 409, não sobrescreve o histórico).
 */
export function ApprovalActions({ approval }: { approval: ApprovalRow }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);
  const [comment, setComment] = useState("");
  const [askingChanges, setAskingChanges] = useState(false);

  if (approval.status !== "pending") {
    return (
      <div className="space-y-2">
        <StatusChip value={approval.status} />
        <p className="text-xs text-graphite-500">
          {approval.decided_at ? `Decidido em ${formatDateTime(approval.decided_at)}` : null}
        </p>
        {approval.comment && (
          <p className="rounded-xl border border-graphite/15 bg-bone px-3 py-2 text-sm text-graphite-600">
            {approval.comment}
          </p>
        )}
      </div>
    );
  }

  async function decide(decision: "approved" | "changes_requested", text?: string) {
    if (busy) return;
    setBusy(true);
    setMessage(null);

    const result = await apiJson(`/api/admin/approvals/${approval.id}/decision`, "POST", {
      decision,
      comment: text?.trim() || null,
    });

    setBusy(false);

    if (!result.ok) {
      setMessage({ text: result.message, tone: "error" });
      return;
    }

    setMessage({
      text:
        decision === "approved"
          ? "Aprovação registrada."
          : "Pedido de ajustes registrado.",
      tone: "success",
    });
    setAskingChanges(false);
    setComment("");
    router.refresh();
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => void decide("approved")}
          className="btn btn-orange px-5 py-3 disabled:opacity-60"
        >
          {busy ? "Registrando…" : "Aprovar"}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => setAskingChanges((value) => !value)}
          aria-expanded={askingChanges}
          className="btn btn-ghost px-5 py-3 disabled:opacity-60"
        >
          Pedir ajustes
        </button>
      </div>

      {askingChanges && (
        <div className="space-y-3 rounded-2xl border border-graphite/15 bg-bone p-4">
          <label htmlFor={`comentario-${approval.id}`} className="label-mono block text-graphite-500">
            O que precisa mudar?
          </label>
          <textarea
            id={`comentario-${approval.id}`}
            value={comment}
            onChange={(event) => setComment(event.target.value)}
            rows={3}
            maxLength={1200}
            placeholder="Descreva os ajustes para o cliente e para a equipe."
            className="field resize-y"
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void decide("changes_requested", comment)}
              className="btn btn-primary px-5 py-3 disabled:opacity-60"
            >
              Enviar pedido
            </button>
            <button
              type="button"
              onClick={() => setAskingChanges(false)}
              className="btn btn-ghost px-5 py-3"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      {message && <FormMessage message={message.text} tone={message.tone} />}
      <p className="text-xs text-graphite-400">
        Situação atual: {statusLabel(approval.status)}
      </p>
    </div>
  );
}
