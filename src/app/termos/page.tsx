import type { Metadata } from "next";
import { env } from "@/lib/env";

export const metadata: Metadata = {
  title: "Termos de uso",
  robots: { index: true, follow: true },
};

export default function TermsPage() {
  const updated = new Date().toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });

  return (
    <div className="bg-bone">
      <header className="border-b border-graphite/10 bg-pink pt-16 pb-12 md:pt-24">
        <div className="container-page">
          <p className="label-mono mb-4 text-graphite-500">Legal</p>
          <h1 className="text-headline">Termos de uso</h1>
          <p className="mt-4 label-mono text-graphite-500">Atualizados em {updated}</p>
        </div>
      </header>

      <article className="container-page max-w-3xl py-14">
        <div className="space-y-10">
          <Section title="1. Sobre o site">
            <p>
              Este é o portfólio e a plataforma de atendimento do {env.siteName}. Ao navegar,
              você concorda com estas condições; para clientes, o contrato de prestação de
              serviços prevalece sobre este documento.
            </p>
          </Section>

          <Section title="2. Propriedade intelectual">
            <p>
              Todo o conteúdo do portfólio — textos, peças, movimentos e identidades — é de
              propriedade do {env.siteName} ou de seus clientes, conforme o caso. Reprodução
              comercial sem autorização é proibida. A marca FOCUSK STUDIO e sua logo não podem ser
              redesenhadas, distorcidas ou substituídas.
            </p>
          </Section>

          <Section title="3. Área do cliente">
            <ul className="list-disc space-y-2 pl-5">
              <li>O acesso é pessoal e intransferível.</li>
              <li>Cada cliente visualiza apenas os próprios materiais liberados.</li>
              <li>
                É vedado compartilhar credenciais ou tentar acessar arquivos de outros clientes.
              </li>
              <li>
                Materiais não liberados permanecem internos até a aprovação correspondente.
              </li>
            </ul>
          </Section>

          <Section title="4. Pagamentos">
            <p>
              O módulo de checkout e cobrança está, no momento, integrado porém{" "}
              <strong>desativado</strong>. Nenhuma cobrança é processada até que preços, planos,
              provedor e regras comerciais sejam definidos e comunicados formalmente.
            </p>
          </Section>

          <Section title="5. Disponibilidade">
            <p>
              Trabalhamos para manter a plataforma disponível, mas podemos realizar manutenção
              programada com aviso prévio. Não respondemos por interrupções causadas por
              serviços terceiros de hospedagem.
            </p>
          </Section>

          <Section title="6. Cancelamento e acesso">
            <p>
              Uma falha de pagamento não bloqueia nem apaga automaticamente a área de arquivos do
              cliente. Essa regra é configurável e depende de decisão da administradora, sempre
              comunicada antes de qualquer mudança de acesso.
            </p>
          </Section>

          <Section title="7. Contato">
            <p>
              Dúvidas sobre estes termos pelo Instagram{" "}
              <a
                href="https://instagram.com/focusk.studio"
                target="_blank"
                rel="noopener noreferrer"
                className="text-orange underline-offset-4 hover:underline"
              >
                {env.instagram}
              </a>
              .
            </p>
          </Section>
        </div>
      </article>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="text-title mb-3">{title}</h2>
      <div className="text-graphite-700">{children}</div>
    </section>
  );
}
