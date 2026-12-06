import type { Metadata } from "next";
import { requireClient } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/data/portfolio";
import { env } from "@/lib/env";
import { Reveal } from "@/components/motion/reveal";
import { ContactForm } from "@/components/client/contact-form";
import {
  NoClientLinked,
  PageHeader,
  SupabaseNotConfigured,
} from "@/components/client/client-ui";

export const metadata: Metadata = { title: "Contato com o estúdio" };

/** Contato direto com a FOCUSK a partir da área do cliente. */
export default async function ClientContactPage() {
  if (!isSupabaseConfigured()) return <SupabaseNotConfigured />;

  const session = await requireClient();
  if (!session.clientId) return <NoClientLinked />;

  const displayName = session.profile.full_name?.trim() || session.email.split("@")[0] || "";
  const contactEmail = env.adminEmails[0];

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Contato com o estúdio"
        title="Fale com a FOCUSK"
        lede="Dúvida sobre prazo, ajustes ou entrega? Envie uma mensagem por aqui — ela chega na mesma fila do estúdio do formulário público do site."
      />

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <Reveal>
          <section className="rounded-[var(--radius-card)] border border-graphite/10 bg-pink p-6 md:p-8">
            <h2 className="text-title">Canais diretos</h2>
            <ul className="mt-6 space-y-5">
              <li>
                <p className="label-mono text-graphite-500">Instagram</p>
                <a
                  href="https://instagram.com/focusk.studio"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1 inline-block text-lede text-graphite underline-offset-4 transition-colors hover:text-orange hover:underline"
                >
                  {env.instagram}
                </a>
              </li>
              {contactEmail && (
                <li>
                  <p className="label-mono text-graphite-500">E-mail do estúdio</p>
                  <a
                    href={`mailto:${contactEmail}`}
                    className="mt-1 inline-block text-lede text-graphite underline-offset-4 transition-colors hover:text-orange hover:underline"
                  >
                    {contactEmail}
                  </a>
                </li>
              )}
              <li>
                <p className="label-mono text-graphite-500">Tempo de resposta</p>
                <p className="mt-1 text-graphite-700">Em até 1 dia útil, em dias úteis.</p>
              </li>
            </ul>

            <p className="mt-8 border-t border-graphite/10 pt-6 text-sm text-graphite-600">
              Sua mensagem é registrada com o seu contato. Não envie senhas nem dados de
              pagamento por aqui.
            </p>
          </section>
        </Reveal>

        <Reveal delay={80}>
          <section className="rounded-[var(--radius-card)] border border-graphite/10 bg-white p-6 md:p-8">
            <h2 className="text-title">Enviar mensagem</h2>
            <div className="mt-6">
              <ContactForm defaultName={displayName} />
            </div>
          </section>
        </Reveal>
      </div>
    </div>
  );
}
