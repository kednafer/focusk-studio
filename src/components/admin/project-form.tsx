"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { Project } from "@/lib/types";
import type { ClientOption } from "@/lib/data/admin-queries";
import { apiJson } from "./api-client";
import { FormShell } from "./form-shell";
import { Field, FormMessage } from "./ui";

const STATUS_OPTIONS = [
  { value: "planning", label: "Planejamento" },
  { value: "in_progress", label: "Em andamento" },
  { value: "review", label: "Em revisão" },
  { value: "delivered", label: "Entregue" },
  { value: "archived", label: "Arquivado" },
];

export function ProjectForm({
  project,
  clients,
  categories = [],
}: {
  project?: Project;
  clients: ClientOption[];
  categories?: string[];
}) {
  const router = useRouter();
  const editing = Boolean(project);
  const [message, setMessage] = useState<{ text: string; tone: "error" | "success" } | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const data = new FormData(form);

    const clientId = String(data.get("client_id") ?? "");
    const tags = String(data.get("tags") ?? "")
      .split(",")
      .map((tag) => tag.trim())
      .filter(Boolean)
      .slice(0, 12);

    const body: Record<string, unknown> = {
      name: String(data.get("name") ?? "").trim(),
      client_id: clientId || null,
      summary: String(data.get("summary") ?? "").trim() || null,
      description: String(data.get("description") ?? "").trim() || null,
      category: String(data.get("category") ?? "").trim() || null,
      tags,
      status: String(data.get("status") ?? "planning"),
      accent_color: String(data.get("accent_color") ?? "#F94B20"),
      sort_order: Number(data.get("sort_order") ?? 0),
      started_at: String(data.get("started_at") ?? "") || null,
      delivered_at: String(data.get("delivered_at") ?? "") || null,
    };

    if (!editing) {
      body.published = data.get("published") === "on";
      body.slug = String(data.get("slug") ?? "").trim() || undefined;
    }

    setBusy(true);
    setMessage(null);

    const result = editing
      ? await apiJson(`/api/admin/projects/${project?.id ?? ""}`, "PATCH", body)
      : await apiJson("/api/admin/projects", "POST", body);

    setBusy(false);

    if (!result.ok) {
      setMessage({ text: result.message, tone: "error" });
      return;
    }

    setMessage({ text: editing ? "Alterações salvas." : "Projeto criado.", tone: "success" });
    if (!editing) form.reset();
    router.refresh();
  }

  return (
    <FormShell
      triggerLabel={editing ? "Editar projeto" : "Novo projeto"}
      title={editing ? `Editar “${project?.name ?? ""}”` : "Novo projeto"}
      description="Nome, cliente, status e identidade visual do projeto."
      forceOpen={editing}
    >
      <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Nome *" htmlFor="project-name" className="sm:col-span-2">
          <input
            id="project-name"
            name="name"
            required
            minLength={2}
            maxLength={120}
            defaultValue={project?.name ?? ""}
            placeholder="Ex.: Reposicionamento Aurora"
            className="field"
          />
        </Field>

        {!editing && (
          <Field label="Slug (opcional)" htmlFor="project-slug" hint="Gerado a partir do nome.">
            <input
              id="project-slug"
              name="slug"
              maxLength={80}
              placeholder="reposicionamento-aurora"
              className="field"
            />
          </Field>
        )}

        <Field label="Cliente" htmlFor="project-client">
          <select
            id="project-client"
            name="client_id"
            defaultValue={project?.client_id ?? ""}
            className="field"
          >
            <option value="">Sem cliente (projeto interno)</option>
            {clients.map((client) => (
              <option key={client.id} value={client.id}>
                {client.name}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Resumo" htmlFor="project-summary" className="sm:col-span-2">
          <input
            id="project-summary"
            name="summary"
            maxLength={200}
            defaultValue={project?.summary ?? ""}
            placeholder="Uma linha que contextualiza o trabalho"
            className="field"
          />
        </Field>

        <Field label="Descrição" htmlFor="project-description" className="sm:col-span-2">
          <textarea
            id="project-description"
            name="description"
            rows={4}
            maxLength={4000}
            defaultValue={project?.description ?? ""}
            placeholder="Escopo, entregas e contexto do projeto"
            className="field resize-y"
          />
        </Field>

        <Field label="Categoria" htmlFor="project-category">
          <input
            id="project-category"
            name="category"
            list="project-categories"
            maxLength={60}
            defaultValue={project?.category ?? ""}
            placeholder="Ex.: Branding"
            className="field"
          />
          <datalist id="project-categories">
            {categories.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
        </Field>

        <Field label="Status" htmlFor="project-status">
          <select
            id="project-status"
            name="status"
            defaultValue={project?.status ?? "planning"}
            className="field"
          >
            {STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Tags (separadas por vírgula)" htmlFor="project-tags" className="sm:col-span-2">
          <input
            id="project-tags"
            name="tags"
            maxLength={200}
            defaultValue={project?.tags.join(", ")}
            placeholder="branding, social, motion"
            className="field"
          />
        </Field>

        <Field label="Cor de destaque" htmlFor="project-accent">
          <input
            id="project-accent"
            name="accent_color"
            type="color"
            defaultValue={project?.accent_color ?? "#F94B20"}
            className="field h-[3.1rem] p-1.5"
          />
        </Field>

        <Field label="Ordem" htmlFor="project-sort">
          <input
            id="project-sort"
            name="sort_order"
            type="number"
            min={0}
            max={999}
            defaultValue={project?.sort_order ?? 0}
            className="field"
          />
        </Field>

        <Field label="Início" htmlFor="project-started">
          <input
            id="project-started"
            name="started_at"
            type="date"
            defaultValue={project?.started_at ?? ""}
            className="field"
          />
        </Field>

        <Field label="Entrega" htmlFor="project-delivered">
          <input
            id="project-delivered"
            name="delivered_at"
            type="date"
            defaultValue={project?.delivered_at ?? ""}
            className="field"
          />
        </Field>

        {!editing && (
          <label className="flex items-center gap-3 rounded-2xl border border-graphite/15 bg-bone px-4 py-3 text-sm sm:col-span-2">
            <input type="checkbox" name="published" className="h-4 w-4 accent-[#F94B20]" />
            <span>
              Publicar no portfólio
              <span className="mt-0.5 block text-xs text-graphite-500">
                Projetos não publicados ficam visíveis apenas no painel.
              </span>
            </span>
          </label>
        )}

        <div className="flex flex-col gap-3 sm:col-span-2 sm:flex-row sm:items-center">
          <button type="submit" disabled={busy} className="btn btn-orange px-6 py-3.5 disabled:opacity-60">
            {busy ? "Salvando…" : editing ? "Salvar alterações" : "Criar projeto"}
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
