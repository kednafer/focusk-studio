import { Notice, PageHeader, Panel } from "@/components/admin/ui";
import { requireAdmin } from "@/lib/auth";
import { configStatus } from "@/lib/env";

export const dynamic = "force-dynamic";

export const metadata = { title: "Integrações" };

/** Contexto curto de cada serviço — não contém nenhum valor de configuração. */
const DESCRIPTIONS: Record<string, string> = {
  supabase: "Banco de dados, autenticação e storage dos arquivos de clientes.",
  ai: "Agente de IA privado do estúdio.",
  email: "Convites, recuperação de senha e avisos por e-mail.",
  payments: "Checkout, assinaturas e cobranças.",
  monitoring: "Envio centralizado de erros e exceções.",
};

/**
 * Integrações do estúdio.
 *
 * Regra de segurança: exibimos apenas presença ou ausência de configuração —
 * nenhum valor de segredo (URL, chave, token) é lido para a tela ou devolvido
 * ao cliente.
 */
export default async function IntegrationsPage() {
  await requireAdmin();

  const services = configStatus();

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="integrações"
        title="Integrações"
        description="Estado de cada serviço conectado ao FOCUSK STUDIO. Apenas presença ou ausência de configuração é exibida."
      />

      <Notice tone="info" title="segredos nunca aparecem aqui">
        Nenhuma chave, token ou URL de serviço é exibido neste painel. Se um serviço estiver
        configurado, ele funciona; se não estiver, o sistema informa o que falta — sem expor
        valores.
      </Notice>

      <div className="grid gap-4 lg:grid-cols-2">
        {services.map((service) => (
          <Panel
            key={service.service}
            title={service.label}
            description={DESCRIPTIONS[service.service]}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span
                className={`chip ${
                  service.configured
                    ? "border-graphite bg-graphite text-white"
                    : "border-orange/45 bg-orange-50 text-orange"
                }`}
              >
                {service.configured ? "configurado" : "não configurado"}
              </span>
              <span className="label-mono text-graphite-400">{service.service}</span>
            </div>

            {service.missing.length > 0 && (
              <p className="mt-4 break-words rounded-2xl border border-orange/30 bg-orange-50 px-4 py-3 text-sm text-orange">
                falta configurar: {service.missing.join(" · ")}
              </p>
            )}

            {!service.configured && (
              <p className="mt-4 text-sm text-graphite-500">{service.fallback}</p>
            )}

            {service.configured && (
              <p className="mt-4 text-sm text-graphite-500">
                Todos os valores necessários estão presentes no ambiente.
              </p>
            )}
          </Panel>
        ))}
      </div>
    </div>
  );
}
