"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { FileRow } from "@/lib/data/admin-queries";
import { MAX_UPLOAD_BYTES, MAX_UPLOAD_LABEL } from "@/lib/upload-limits";
import { apiJson } from "./api-client";
import { ConfirmButton } from "./confirm";
import { uploadDirect } from "./direct-upload";
import { formatBytes, formatDateTime, statusLabel } from "./format";
import { FormMessage } from "./ui";

type Message = { text: string; tone: "error" | "success" };

const STATUS_OPTIONS = [
  { value: "internal", label: "Interno" },
  { value: "pending", label: "Aguardando aprovação" },
  { value: "approved", label: "Aprovado" },
  { value: "released", label: "Liberado" },
];

/**
 * Ações de um arquivo: situação, liberação ao cliente, nova versão e exclusão.
 * Cada ação mostra o resultado real vindo da API — nada é otimista sem confirmação.
 */
export function FileActions({ file }: { file: FileRow }) {
  const router = useRouter();
  const [message, setMessage] = useState<Message | null>(null);
  const [busy, setBusy] = useState(false);
  const [override, setOverride] = useState<{ status?: FileRow["status"] }>({});

  const status = override.status ?? file.status;

  async function patch(body: Record<string, unknown>, successText: string) {
    if (busy) return;
    setBusy(true);
    setMessage(null);

    const result = await apiJson(`/api/admin/files/${file.id}`, "PATCH", body);

    setBusy(false);

    if (!result.ok) {
      setOverride({});
      setMessage({ text: result.message, tone: "error" });
      return;
    }

    setMessage({ text: successText, tone: "success" });
    router.refresh();
  }

  async function handleNewVersion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    const form = event.currentTarget;
    const data = new FormData(form);
    const fileEntry = data.get("file");

    if (!(fileEntry instanceof File) || fileEntry.size === 0) {
      setMessage({ text: "Selecione o novo arquivo.", tone: "error" });
      return;
    }
    if (fileEntry.size > MAX_UPLOAD_BYTES) {
      setMessage({ text: `Arquivo acima de ${MAX_UPLOAD_LABEL}.`, tone: "error" });
      return;
    }

    const note = String(data.get("note") ?? "").trim();

    setBusy(true);
    setMessage(null);

    const result = await uploadDirect({
      file: fileEntry,
      fileId: file.id,
      metadata: { name: fileEntry.name, note: note || null },
    });

    setBusy(false);

    if (!result.ok) {
      setMessage({ text: result.message, tone: "error" });
      return;
    }

    setMessage({ text: "Nova versão registrada.", tone: "success" });
    form.reset();
    router.refresh();
  }

  return (
    <details className="group w-full min-w-[17rem]">
      <summary className="label-mono cursor-pointer list-none rounded-full border border-graphite/20 bg-white px-3.5 py-2 text-graphite-600 transition-colors hover:border-orange hover:text-orange [&::-webkit-details-marker]:hidden">
        Gerenciar
      </summary>

      <div className="mt-3 space-y-4 rounded-2xl border border-graphite/15 bg-bone p-4">
        <div className="flex flex-wrap items-center gap-2 text-xs text-graphite-500">
          <span className="chip">{formatBytes(file.size_bytes)}</span>
          <span className="chip">v{file.current_version}</span>
          <span className="chip">{formatDateTime(file.updated_at)}</span>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor={`status-${file.id}`} className="label-mono mb-2 block text-graphite-500">
              Situação
            </label>
            <select
              id={`status-${file.id}`}
              value={status}
              disabled={busy}
              onChange={(event) => {
                const next = event.target.value as FileRow["status"];
                setOverride({ status: next });
                void patch({ status: next }, `Situação alterada para “${statusLabel(next)}”.`);
              }}
              className="field"
            >
              {STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col justify-end gap-2">
            {file.is_visible_to_client ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => void patch({ is_visible_to_client: false }, "Oculto do cliente.")}
                className="btn btn-ghost px-4 py-3 disabled:opacity-60"
              >
                Ocultar do cliente
              </button>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => void patch({ release: true }, "Liberado para o cliente.")}
                className="btn btn-orange px-4 py-3 disabled:opacity-60"
              >
                Liberar ao cliente
              </button>
            )}
            <span className="text-[0.7rem] text-graphite-400">
              {file.is_visible_to_client ? "Visível agora para o cliente" : "Visível apenas para a equipe"}
            </span>
          </div>
        </div>

        <form onSubmit={handleNewVersion} className="space-y-3 border-t border-graphite/10 pt-4">
          <p className="label-mono text-graphite-500">nova versão (substitui o arquivo atual)</p>
          <p className="text-[0.7rem] text-graphite-400">
            Até {MAX_UPLOAD_LABEL}. Qualquer tipo. O limite final é o do projeto Supabase.
          </p>
          <input
            name="file"
            type="file"
            required
            disabled={busy}
            aria-label="Arquivo da nova versão"
            className="file:mr-3 file:cursor-pointer file:rounded-full file:border-0 file:bg-graphite file:px-4 file:py-2 file:font-[family-name:var(--font-mono)] file:text-[0.68rem] file:uppercase file:tracking-[0.12em] file:text-white hover:file:bg-orange disabled:opacity-60"
          />
          <input
            name="note"
            maxLength={300}
            placeholder="Observação sobre a versão (opcional)"
            aria-label="Observação da versão"
            className="field"
          />
          <button type="submit" disabled={busy} className="btn btn-primary px-5 py-3 disabled:opacity-60">
            {busy ? "Enviando…" : "Enviar nova versão"}
          </button>
        </form>

        <div className="border-t border-graphite/10 pt-4">
          <ConfirmButton
            label="Excluir arquivo"
            message="Excluir e apagar do storage?"
            confirmLabel="Sim, excluir"
            disabled={busy}
            onConfirm={async () => {
              setMessage(null);
              const result = await apiJson(`/api/admin/files/${file.id}`, "DELETE");
              if (!result.ok) {
                setMessage({ text: result.message, tone: "error" });
                return;
              }
              setMessage({ text: "Arquivo excluído.", tone: "success" });
              router.refresh();
            }}
          />
        </div>

        {message && <FormMessage message={message.text} tone={message.tone} />}
      </div>
    </details>
  );
}
