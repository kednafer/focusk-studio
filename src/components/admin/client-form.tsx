"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { Client } from "@/lib/types";
import { apiJson } from "./api-client";
import { FormShell } from "./form-shell";
import { Field, FormMessage } from "./ui";

const STATUS_OPTIONS = [
  { value: "active", label: "Ativo" },
  { value: "invited", label: "Convidado" },
  { value: "archived", label: "Arquivado" },
];

export function ClientForm({ client }: { client?: Client }) {
  const router = useRouter();
  const editing = Boolean(client);
  const [message, setMessage] = useState<{ text: string; tone: "error" | "success" } | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const data = new FormData(form);

    const body = {
      name: String(data.get("name") ?? "").trim(),
      email: String(data.get("email") ?? "").trim() || null,
      phone: String(data.get("phone") ?? "").trim() || null,
      status: String(data.get("status") ?? "invited"),
      notes: String(data.get("notes") ?? "").trim() || null,
    };

    setBusy(true);
    setMessage(null);

    const result = editing
      ? await apiJson(`/api/admin/clients/${client?.id ?? ""}`, "PATCH", body)
      : await apiJson("/api/admin/clients", "POST", body);

    setBusy(false);

    if (!result.ok) {
      setMessage({ text: result.message, tone: "error" });
      return;
    }

    setMessage({
      text: editing ? "Alterações salvas." : "Cliente criado.",
      tone: "success",
    });
    if (!editing) form.reset();
    router.refresh();
  }

  return (
    <FormShell
      triggerLabel={editing ? "Editar" : "Novo cliente"}
      title={editing ? `Editar ${client?.name ?? "cliente"}` : "Novo cliente"}
      description={
        editing
          ? "Alterações valem para o painel e para a área do cliente."
          : "O acesso da pessoa é criado depois, pelo convite por e-mail."
      }
      forceOpen={editing}
    >
      <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Nome *" htmlFor="client-name" className="sm:col-span-2">
          <input
            id="client-name"
            name="name"
            required
            minLength={2}
            maxLength={120}
            defaultValue={client?.name ?? ""}
            placeholder="Nome do cliente ou da marca"
            className="field"
          />
        </Field>

        <Field label="E-mail" htmlFor="client-email">
          <input
            id="client-email"
            name="email"
            type="email"
            maxLength={200}
            defaultValue={client?.email ?? ""}
            placeholder="contato@empresa.com"
            className="field"
          />
        </Field>

        <Field label="Telefone" htmlFor="client-phone">
          <input
            id="client-phone"
            name="phone"
            type="tel"
            maxLength={40}
            defaultValue={client?.phone ?? ""}
            placeholder="(11) 99999-0000"
            className="field"
          />
        </Field>

        <Field label="Situação" htmlFor="client-status">
          <select
            id="client-status"
            name="status"
            defaultValue={client?.status ?? "invited"}
            className="field"
          >
            {STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </Field>

        <Field
          label="Observações internas"
          htmlFor="client-notes"
          hint="Visível apenas para a equipe."
          className="sm:col-span-2"
        >
          <textarea
            id="client-notes"
            name="notes"
            rows={3}
            maxLength={2000}
            defaultValue={client?.notes ?? ""}
            placeholder="Contexto, preferências, contatos adicionais…"
            className="field resize-y"
          />
        </Field>

        <div className="flex flex-col gap-3 sm:col-span-2 sm:flex-row sm:items-center">
          <button type="submit" disabled={busy} className="btn btn-orange px-6 py-3.5 disabled:opacity-60">
            {busy ? "Salvando…" : editing ? "Salvar alterações" : "Criar cliente"}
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
