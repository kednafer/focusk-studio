"use client";

import { useState } from "react";
import { Reveal } from "@/components/motion/reveal";

const INSTAGRAM_URL = "https://instagram.com/focusk.studio";
const INSTAGRAM_HANDLE = "@focusk.studio";

type State =
  | { kind: "idle" }
  | { kind: "sending" }
  | { kind: "ok"; message: string }
  | { kind: "error"; message: string };

export function ContactSection() {
  const [state, setState] = useState<State>({ kind: "idle" });

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form).entries());

    setState({ kind: "sending" });

    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });

      const body = (await res.json().catch(() => ({}))) as {
        message?: string;
        delivered?: boolean;
      };

      if (!res.ok) {
        setState({
          kind: "error",
          message: body.message ?? "Não foi possível enviar agora. Tente novamente.",
        });
        return;
      }

      form.reset();
      setState({
        kind: "ok",
        message: body.message ?? "Mensagem registrada. Retornamos pelo contato informado.",
      });
    } catch {
      setState({
        kind: "error",
        message: "Falha de conexão. Se preferir, fale pelo Instagram.",
      });
    }
  }

  return (
    <section id="contato" className="relative overflow-hidden bg-bone py-20 md:py-32">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-32 top-10 h-[28rem] w-[28rem] animate-[blob_16s_cubic-bezier(0.83,0,0.17,1)_infinite] rounded-full bg-orange/15 blur-3xl"
      />

      <div className="container-page relative">
        <div className="grid-editorial">
          <div className="col-span-12 lg:col-span-7">
            <Reveal>
              <p className="label-mono mb-4 flex items-center gap-3 text-graphite-500">
                <span className="h-px w-8 bg-orange" />
                07 — Contato
              </p>
              <h2 className="text-headline">
                Vamos dar
                <br />
                <span className="text-orange">foco</span> no seu
                <br />
                <span className="text-outline">projeto?</span>
              </h2>
              <p className="mt-6 max-w-lg text-lede text-graphite-700">
                Conte o que você precisa. Respondemos pelo canal que você preferir — sem
                formulário corporativo e sem script.
              </p>
            </Reveal>

            <Reveal delay={120}>
              <form onSubmit={onSubmit} className="mt-10 max-w-xl space-y-4" noValidate>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block">
                    <span className="label-mono mb-2 block text-graphite-500">Nome</span>
                    <input
                      className="field"
                      name="name"
                      type="text"
                      autoComplete="name"
                      required
                      placeholder="Como te chamamos?"
                    />
                  </label>
                  <label className="block">
                    <span className="label-mono mb-2 block text-graphite-500">E-mail ou WhatsApp</span>
                    <input
                      className="field"
                      name="contact"
                      type="text"
                      autoComplete="email"
                      required
                      placeholder="para responder"
                    />
                  </label>
                </div>

                <label className="block">
                  <span className="label-mono mb-2 block text-graphite-500">Sobre o projeto</span>
                  <textarea
                    className="field min-h-36 resize-y"
                    name="message"
                    required
                    placeholder="Marca, prazo, o que precisa ser feito..."
                  />
                </label>

                <div className="flex flex-wrap items-center gap-4">
                  <button
                    type="submit"
                    disabled={state.kind === "sending"}
                    className="btn btn-orange disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {state.kind === "sending" ? "Enviando..." : "Enviar mensagem"}
                    <span aria-hidden="true">→</span>
                  </button>

                  {state.kind === "ok" && (
                    <p role="status" className="text-sm text-graphite-600">
                      {state.message}
                    </p>
                  )}
                  {state.kind === "error" && (
                    <p role="alert" className="text-sm text-orange-600">
                      {state.message}
                    </p>
                  )}
                </div>

                <p className="label-mono text-graphite-400">
                  Seus dados são usados apenas para responder este contato.
                </p>
              </form>
            </Reveal>
          </div>

          {/* Instagram em destaque */}
          <div className="col-span-12 mt-14 lg:col-span-5 lg:mt-0 lg:pl-6">
            <Reveal delay={180}>
              <a
                href={INSTAGRAM_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="group relative block overflow-hidden rounded-[var(--radius-card)] bg-orange p-8 text-white transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-2"
              >
                <div className="flex items-start justify-between">
                  <span className="label-mono text-white/80">Instagram oficial</span>
                  <span
                    aria-hidden="true"
                    className="text-3xl transition-transform duration-700 group-hover:rotate-45"
                  >
                    ↗
                  </span>
                </div>

                <p className="mt-16 font-[family-name:var(--font-display)] text-4xl font-extrabold leading-none tracking-tight sm:text-5xl">
                  focusk
                  <br />
                  studio
                </p>

                <p className="mt-6 max-w-xs text-white/85">
                  Bastidores, processos e trabalhos que ainda não entraram no portfólio.
                </p>

                <div className="mt-10 flex items-center justify-between border-t border-white/30 pt-5 label-mono">
                  <span>{INSTAGRAM_HANDLE}</span>
                  <span className="text-white/70">abre em nova aba</span>
                </div>

                {/* Elemento gráfico autoral */}
                <svg
                  aria-hidden="true"
                  className="absolute -right-10 -top-10 h-44 w-44 opacity-30 transition-transform duration-[900ms] group-hover:rotate-90"
                  viewBox="0 0 100 100"
                >
                  <circle cx="50" cy="50" r="46" fill="none" stroke="#fff" strokeWidth="1.5" strokeDasharray="4 8" />
                  <circle cx="50" cy="50" r="30" fill="none" stroke="#fff" strokeWidth="1.5" />
                  <path d="M50 4V96M4 50H96" stroke="#fff" strokeWidth="1" />
                </svg>
              </a>
            </Reveal>

            <Reveal delay={260}>
              <div className="mt-6 grid gap-3">
                <ContactRow label="Projetos novos" value="Pelo Instagram ou formulário" />
                <ContactRow label="Clientes ativos" value="Acesso pela área do cliente" />
                <ContactRow label="Atendimento" value="Remoto, todo o Brasil" />
              </div>
            </Reveal>
          </div>
        </div>
      </div>
    </section>
  );
}

function ContactRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 rounded-2xl border border-graphite/10 bg-white px-5 py-4">
      <span className="label-mono text-graphite-500">{label}</span>
      <span className="text-right text-sm font-medium">{value}</span>
    </div>
  );
}
