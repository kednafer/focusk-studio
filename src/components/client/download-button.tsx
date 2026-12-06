"use client";

import { useState } from "react";

type DownloadPayload = {
  ok?: boolean;
  message?: string;
  data?: { url: string; expiresInSeconds: number; fileName: string };
};

/**
 * Botão de download: pede uma URL ASSINADA ao servidor (5 min) e só então
 * dispara o download. Nenhum caminho de storage ou chave chega ao navegador.
 */
export function DownloadButton({
  fileId,
  fileName,
  compact = false,
}: {
  fileId: string;
  fileName: string;
  compact?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleDownload() {
    if (busy) return;
    setBusy(true);
    setError(null);

    try {
      const response = await fetch(`/api/client/files/${fileId}/download`);
      const payload = (await response.json().catch(() => null)) as DownloadPayload | null;

      if (!response.ok || !payload?.ok || !payload.data?.url) {
        setError(payload?.message ?? "Não foi possível gerar o link agora.");
        setBusy(false);
        return;
      }

      const anchor = document.createElement("a");
      anchor.href = payload.data.url;
      anchor.rel = "noopener noreferrer";
      anchor.download = payload.data.fileName || fileName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
    } catch {
      setError("Falha de conexão. Tente novamente.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="inline-flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={handleDownload}
        disabled={busy}
        aria-busy={busy}
        className={`btn btn-primary disabled:cursor-not-allowed disabled:opacity-60 ${
          compact ? "px-4 py-2 text-[0.68rem]" : ""
        }`}
      >
        {busy ? "Gerando link…" : "Baixar"}
        <span aria-hidden="true">↓</span>
      </button>
      <span role="status" aria-live="polite" className="max-w-[16rem] text-right text-xs text-orange-600">
        {error}
      </span>
    </span>
  );
}
