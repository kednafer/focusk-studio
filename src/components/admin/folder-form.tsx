"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { FolderOption } from "@/lib/data/admin-queries";
import { apiJson } from "./api-client";
import { FormShell } from "./form-shell";
import { Field, FormMessage } from "./ui";

export function FolderForm({
  projectId,
  folders = [],
  parentId,
}: {
  projectId: string;
  folders?: FolderOption[];
  /** Quando definido, a nova pasta nasce dentro desta. */
  parentId?: string | null;
}) {
  const router = useRouter();
  const [message, setMessage] = useState<{ text: string; tone: "error" | "success" } | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const data = new FormData(form);

    const parent = String(data.get("parent_id") ?? "");
    const body = {
      project_id: projectId,
      name: String(data.get("name") ?? "").trim(),
      parent_id: parent || parentId || null,
    };

    setBusy(true);
    setMessage(null);

    const result = await apiJson("/api/admin/folders", "POST", body);
    setBusy(false);

    if (!result.ok) {
      setMessage({ text: result.message, tone: "error" });
      return;
    }

    setMessage({ text: "Pasta criada.", tone: "success" });
    form.reset();
    router.refresh();
  }

  return (
    <FormShell triggerLabel="Nova pasta" title="Nova pasta" description="Organiza os arquivos do projeto.">
      <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Nome *" htmlFor="folder-name">
          <input
            id="folder-name"
            name="name"
            required
            minLength={1}
            maxLength={80}
            placeholder="Ex.: Entregas finais"
            className="field"
          />
        </Field>

        <Field label="Dentro de" htmlFor="folder-parent" hint="Deixe em branco para a raiz.">
          <select
            id="folder-parent"
            name="parent_id"
            defaultValue={parentId ?? ""}
            disabled={Boolean(parentId)}
            className="field disabled:opacity-60"
          >
            <option value="">Raiz do projeto</option>
            {folders.map((folder) => (
              <option key={folder.id} value={folder.id}>
                {folder.path}
              </option>
            ))}
          </select>
        </Field>

        <div className="flex flex-col gap-3 sm:col-span-2 sm:flex-row sm:items-center">
          <button type="submit" disabled={busy} className="btn btn-orange px-6 py-3.5 disabled:opacity-60">
            {busy ? "Criando…" : "Criar pasta"}
          </button>
          {message && (
            <div className="min-w-0 flex-1">
              <FormMessage message={message.text} tone={message.tone} />
            </div>
          )}
        </div>
      </form>
    </FormShell>
  );
}
