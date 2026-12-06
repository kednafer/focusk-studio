"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { Category } from "@/lib/types";
import { apiJson } from "./api-client";
import { FormShell } from "./form-shell";
import { Field, FormMessage } from "./ui";

export function CategoryForm({
  category,
  clients = [],
}: {
  category?: Category;
  clients?: Array<{ id: string; name: string }>;
}) {
  const router = useRouter();
  const editing = Boolean(category);
  const [message, setMessage] = useState<{ text: string; tone: "error" | "success" } | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const data = new FormData(form);

    const clientId = String(data.get("client_id") ?? "");
    const body = {
      name: String(data.get("name") ?? "").trim(),
      kind: String(data.get("kind") ?? "project"),
      color: String(data.get("color") ?? "").trim() || null,
      sort_order: Number(data.get("sort_order") ?? 0),
      client_id: clientId || null,
    };

    setBusy(true);
    setMessage(null);

    const result = editing
      ? await apiJson(`/api/admin/categories/${category?.id ?? ""}`, "PATCH", body)
      : await apiJson("/api/admin/categories", "POST", body);

    setBusy(false);

    if (!result.ok) {
      setMessage({ text: result.message, tone: "error" });
      return;
    }

    setMessage({ text: editing ? "Alterações salvas." : "Categoria criada.", tone: "success" });
    if (!editing) form.reset();
    router.refresh();
  }

  return (
    <FormShell
      triggerLabel={editing ? "Editar" : "Nova categoria"}
      title={editing ? `Editar “${category?.name ?? ""}”` : "Nova categoria"}
      description="Categorias organizam projetos e arquivos na área do cliente."
      forceOpen={editing}
    >
      <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Nome *" htmlFor="category-name">
          <input
            id="category-name"
            name="name"
            required
            minLength={2}
            maxLength={60}
            defaultValue={category?.name ?? ""}
            placeholder="Ex.: Identidade visual"
            className="field"
          />
        </Field>

        <Field label="Tipo" htmlFor="category-kind" hint="Projeto ou arquivo.">
          <select
            id="category-kind"
            name="kind"
            defaultValue={category?.kind ?? "project"}
            className="field"
          >
            <option value="project">Projeto</option>
            <option value="file">Arquivo</option>
          </select>
        </Field>

        <Field label="Cor" htmlFor="category-color" hint="Usada como marcador na lista.">
          <input
            id="category-color"
            name="color"
            type="color"
            defaultValue={category?.color ?? "#F94B20"}
            className="field h-[3.1rem] p-1.5"
          />
        </Field>

        <Field label="Ordem" htmlFor="category-sort">
          <input
            id="category-sort"
            name="sort_order"
            type="number"
            min={0}
            max={999}
            defaultValue={category?.sort_order ?? 0}
            className="field"
          />
        </Field>

        <Field
          label="Escopo"
          htmlFor="category-client"
          hint="Global (todos os clientes) ou de um cliente específico."
          className="sm:col-span-2"
        >
          <select
            id="category-client"
            name="client_id"
            defaultValue={category?.client_id ?? ""}
            className="field"
          >
            <option value="">Global — todos os clientes</option>
            {clients.map((client) => (
              <option key={client.id} value={client.id}>
                {client.name}
              </option>
            ))}
          </select>
        </Field>

        <div className="flex flex-col gap-3 sm:col-span-2 sm:flex-row sm:items-center">
          <button type="submit" disabled={busy} className="btn btn-orange px-6 py-3.5 disabled:opacity-60">
            {busy ? "Salvando…" : editing ? "Salvar alterações" : "Criar categoria"}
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
