import type { Metadata } from "next";
import { env } from "@/lib/env";

export const metadata: Metadata = {
  title: "Política de privacidade",
  robots: { index: true, follow: true },
};

export default function PrivacyPage() {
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
          <h1 className="text-headline">Política de privacidade</h1>
          <p className="mt-4 label-mono text-graphite-500">Atualizada em {updated}</p>
        </div>
      </header>

      <article className="container-page max-w-3xl py-14">
        <div className="space-y-10">
          <Section title="1. O que coletamos">
            <p>
              Coletamos apenas o necessário para operar o {env.siteName}: dados de contato
              enviados pelo formulário do site, dados da conta de clientes (nome, e-mail) e os
              registros de acesso à área privada.
            </p>
          </Section>

          <Section title="2. Para que usamos">
            <p>
              Para responder ao seu contato, autenticar o acesso à área de clientes, entregar os
              materiais contratados e manter a segurança da plataforma (registros de auditoria com
              data e responsável).
            </p>
          </Section>

          <Section title="3. O que NÃO fazemos">
            <ul className="list-disc space-y-2 pl-5">
              <li>Não vendemos nem alugamos seus dados.</li>
              <li>Não enviamos senhas em texto puro por e-mail.</li>
              <li>Não usamos dados reais de cliente em testes de demonstração.</li>
              <li>
                Não exibimos dados de um cliente para outro: cada acesso é isolado no banco de
                dados, não apenas escondido na interface.
              </li>
            </ul>
          </Section>

          <Section title="4. Compartilhamento">
            <p>
              Compartilhamos dados apenas com os serviços necessários para o funcionamento
              (hospedagem, banco de dados e e-mail transacional), sempre dentro das finalidades
              descritas aqui e mediante as mesmas obrigações de segurança.
            </p>
          </Section>

          <Section title="5. Cookies">
            <p>
              Usamos cookies estritamente necessários para manter você autenticado na área
              privada. Não usamos cookies de publicidade.
            </p>
          </Section>

          <Section title="6. Seus direitos">
            <p>
              Você pode solicitar acesso, correção ou exclusão dos seus dados a qualquer momento
              pelo Instagram{" "}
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

          <Section title="7. Segurança">
            <p>
              Aplicamos controle de acesso por função e por propriedade dos dados, com verificação
              no servidor e no banco. Nenhuma medida elimina risco por completo: em caso de
              incidente, notificamos os afetados.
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
