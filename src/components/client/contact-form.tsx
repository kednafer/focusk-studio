"use client";

import { useState, type FormEvent } from "react";

type ContactResponse = { ok?: boolean; message?: string; data?: { message?: string } };

type Status = { kind: "idle" } | { kind: "busy" } | { kind: "ok"; msg: string } | { kind: "err"; msg: string };

/** Formulário de contato com o estúdio (mesmo endpoint do site público). */
export function ContactForm({ defaultName }: { defaultName: string }) {
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form).entries());

    setStatus({ kind: "busy" });

    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: String(data.name ?? "").trim(),
          contact: String(data.contact ?? "").trim(),
          message: String(data.message ?? "").trim(),
        }),
      });

      const payload = (await response.json().catch(() => null)) as ContactResponse | null;

      if (!response.ok || !payload?.ok) {
        setStatus({
          kind: "err",
          msg: payload?.message ?? "Não foi possível enviar agora. Tente novamente.",
        });
        return;
      }

      setStatus({ kind: "ok", msg: payload.data?.message ?? "Mensagem recebida." });
      form.reset();
    } catch {
      setStatus({ kind: "err", msg: "Falha de conexão. Tente novamente." });
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <label className="block">
        <span className="label-mono mb-2 block text-graphite-500">Seu nome</span>
        <input
          className="field"
          name="name"
          type="text"
          required
          minLength={2}
          maxLength={120}
          defaultValue={defaultName}
          autoComplete="name"
        />
      </label>

      <label className="block">
        <span className="label-mono mb-2 block text-graphite-500">Como te chamamos de volta?</span>
        <input
          className="field"
          name="contact"
          type="text"
          required
          minLength={3}
          maxLength={200}
          placeholder="e-mail, telefone ou @ Instagram"
        />
      </label>

      <label className="block">
        <span className="label-mono mb-2 block text-graphite-500">Mensagem</span>
        <textarea
          className="field min-h-36 resize-y"
          name="message"
          required
          minLength={10}
          maxLength={4000}
          placeholder="Conte o que você precisa — prazo, referências, dúvidas."
        />
      </label>

      <button
        type="submit"
        disabled={status.kind === "busy"}
        className="btn btn-orange w-full disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
      >
        {status.kind === "busy" ? "Enviando…" : "Enviar mensagem"}
        <span aria-hidden="true">→</span>
      </button>

      <p
        role="status"
        aria-live="polite"
        className={`min-h-5 text-sm ${
          status.kind === "err"
            ? "text-orange-600"
            : status.kind === "ok"
              ? "text-graphite-700"
              : "text-graphite-500"
        }`}
      >
        {status.kind === "err" || status.kind === "ok" ? status.msg : ""}
      </p>
    </form>
  );
}
