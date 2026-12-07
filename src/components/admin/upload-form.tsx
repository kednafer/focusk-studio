"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { FolderOption, ProjectOption } from "@/lib/data/admin-queries";
import { MAX_UPLOAD_BYTES, MAX_UPLOAD_LABEL } from "@/lib/upload-limits";
import { uploadDirect } from "./direct-upload";
import { Field, FormMessage } from "./ui";

type Message = { text: string; tone: "error" | "success" };

export function UploadForm({
  projects,
  categories = [],
  folders: initialFolders = [],
  presetProjectId,
}: {
  projects: ProjectOption[];
  categories?: string[];
  folders?: FolderOption[];
  /** Quando definido (detalhe do projeto), o projeto fica fixo. */
  presetProjectId?: string;
}) {
  const router = useRouter();
  const [projectId, setProjectId] = useState(presetProjectId ?? "");
  const [folders, setFolders] = useState<FolderOption[]>(initialFolders);
  const [foldersLoading, setFoldersLoading] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleProjectChange(value: string) {
    setProjectId(value);
    setMessage(null);
    if (!value || value === presetProjectId) {
      if (value === presetProjectId) setFolders(initialFolders);
      else setFolders([]);
      return;
    }

    setFoldersLoading(true);
    try {
      const res = await fetch(`/api/admin/folders?project_id=${encodeURIComponent(value)}`, {
        cache: "no-store",
      });
      const payload = (await res.json().catch(() => null)) as {
        ok?: boolean;
        data?: { folders?: FolderOption[] };
      } | null;
      if (payload?.ok && payload.data) setFolders(payload.data.folders ?? []);
      else setFolders([]);
    } catch {
      setMessage({ text: "Não foi possível carregar as pastas do projeto.", tone: "error" });
    } finally {
      setFoldersLoading(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    const form = event.currentTarget;
    const data = new FormData(form);
    const file = data.get("file");

    if (!(file instanceof File) || file.size === 0) {
      setMessage({ text: "Selecione um arquivo.", tone: "error" });
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setMessage({ text: `Arquivo acima de ${MAX_UPLOAD_LABEL}.`, tone: "error" });
      return;
    }

    const projectIdValue = String(data.get("project_id") ?? "").trim();
    if (!projectIdValue) {
      setMessage({ text: "Selecione um projeto.", tone: "error" });
      return;
    }

    const folderRaw = String(data.get("folder_id") ?? "").trim();
    const displayName = String(data.get("name") ?? "").trim();
    const description = String(data.get("description") ?? "").trim();
    const category = String(data.get("category") ?? "").trim();
    const status = String(data.get("status") ?? "internal");
    const visible = data.get("visible") !== null;

    setBusy(true);
    setMessage(null);

    const result = await uploadDirect({
      file,
      projectId: projectIdValue,
      folderId: folderRaw || null,
      metadata: {
        name: displayName || file.name,
        description: description || null,
        category: category || null,
        status: status as "internal" | "pending" | "approved" | "released",
        visible,
      },
    });

    setBusy(false);

    if (!result.ok) {
      setMessage({ text: result.message, tone: "error" });
      return;
    }

    setMessage({ text: "Arquivo enviado com sucesso.", tone: "success" });
    form.reset();
    router.refresh();
  }

  if (projects.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed border-graphite/25 bg-bone px-5 py-6 text-sm text-graphite-500">
        Crie um projeto antes de enviar arquivos.
      </p>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="grid gap-4 rounded-3xl border border-graphite/10 bg-white p-5 sm:p-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Projeto *" htmlFor="upload-project">
          <select
            id="upload-project"
            name="project_id"
            value={projectId}
            required
            disabled={Boolean(presetProjectId)}
            onChange={(event) => void handleProjectChange(event.target.value)}
            className="field disabled:opacity-60"
          >
            <option value="">Selecione…</option>
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
                {project.client_name ? ` — ${project.client_name}` : ""}
              </option>
            ))}
          </select>
        </Field>

        <Field
          label="Pasta"
          htmlFor="upload-folder"
          hint={foldersLoading ? "Carregando pastas…" : "Raiz = pasta do projeto."}
        >
          <select
            id="upload-folder"
            name="folder_id"
            className="field"
            disabled={foldersLoading || (!folders.length && !projectId)}
          >
            <option value="">Raiz do projeto</option>
            {folders.map((folder) => (
              <option key={folder.id} value={folder.id}>
                {folder.path}
              </option>
            ))}
          </select>
        </Field>

        <Field
          label="Arquivo *"
          htmlFor="upload-file"
          hint={`Até ${MAX_UPLOAD_LABEL}. Qualquer tipo de arquivo. O limite final é o do projeto Supabase (Free: 50 MB).`}
          className="sm:col-span-2"
        >
          <input
            id="upload-file"
            name="file"
            type="file"
            required
            className="file:mr-3 file:cursor-pointer file:rounded-full file:border-0 file:bg-graphite file:px-4 file:py-2 file:font-[family-name:var(--font-mono)] file:text-[0.68rem] file:uppercase file:tracking-[0.12em] file:text-white hover:file:bg-orange"
          />
        </Field>

        <Field label="Nome exibido (opcional)" htmlFor="upload-name">
          <input
            id="upload-name"
            name="name"
            maxLength={160}
            placeholder="Padrão: nome do arquivo"
            className="field"
          />
        </Field>

        <Field label="Categoria" htmlFor="upload-category">
          <input
            id="upload-category"
            name="category"
            list="file-categories"
            maxLength={60}
            placeholder="Ex.: Social"
            className="field"
          />
          <datalist id="file-categories">
            {categories.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
        </Field>

        <Field label="Descrição" htmlFor="upload-description" className="sm:col-span-2">
          <textarea
            id="upload-description"
            name="description"
            rows={2}
            maxLength={1000}
            placeholder="Contexto para a equipe e para o cliente"
            className="field resize-y"
          />
        </Field>

        <Field label="Situação inicial" htmlFor="upload-status">
          <select id="upload-status" name="status" defaultValue="internal" className="field">
            <option value="internal">Interno — não aparece para o cliente</option>
            <option value="pending">Aguardando aprovação</option>
            <option value="approved">Aprovado</option>
            <option value="released">Liberado</option>
          </select>
        </Field>

        <label className="flex items-center gap-3 self-end rounded-2xl border border-graphite/15 bg-bone px-4 py-3 text-sm">
          <input type="checkbox" name="visible" defaultChecked className="h-4 w-4 accent-[#F94B20]" />
          <span>
            Visível para o cliente
            <span className="mt-0.5 block text-xs text-graphite-500">
              Só aparece quando também está aprovado ou liberado.
            </span>
          </span>
        </label>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <button
          type="submit"
          disabled={busy || !projectId}
          className="btn btn-orange px-6 py-3.5 disabled:opacity-60"
        >
          {busy ? "Enviando…" : "Enviar arquivo"}
        </button>
        {message && (
          <div className="min-w-0 flex-1">
            <FormMessage message={message.text} tone={message.tone} />
          </div>
        )}
      </div>
    </form>
  );
}
