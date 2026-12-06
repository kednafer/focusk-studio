"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { apiJson } from "./api-client";

/** Publica/despublica um projeto no portfólio, com estado de carregamento. */
export function PublishToggle({ projectId, published }: { projectId: string; published: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle() {
    if (busy) return;
    setBusy(true);
    setError(null);

    const result = await apiJson(`/api/admin/projects/${projectId}/publish`, "PATCH", {
      published: !published,
    });

    setBusy(false);

    if (!result.ok) {
      setError(result.message);
      return;
    }
    router.refresh();
  }

  return (
    <span className="inline-flex flex-col items-start gap-2">
      <button
        type="button"
        onClick={toggle}
        disabled={busy}
        aria-pressed={published}
        className={
          published
            ? "btn border border-graphite/25 bg-white px-5 py-3 text-graphite transition-colors hover:border-orange hover:text-orange disabled:opacity-60"
            : "btn btn-orange px-5 py-3 disabled:opacity-60"
        }
      >
        {busy
          ? "Atualizando…"
          : published
            ? "Publicado — despublicar"
            : "Não publicado — publicar"}
      </button>
      {error && (
        <span role="alert" className="text-xs text-orange">
          {error}
        </span>
      )}
    </span>
  );
}
