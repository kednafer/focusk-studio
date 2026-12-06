import Link from "next/link";
import { formatDateTime } from "@/components/admin/format";
import { Reveal } from "@/components/motion/reveal";
import {
  Empty,
  ErrorPanel,
  Notice,
  PageHeader,
  Panel,
  StatCard,
} from "@/components/admin/ui";
import {
  getAdminStats,
  UNCONFIGURED_MESSAGE,
} from "@/lib/data/admin-queries";
import { configStatus } from "@/lib/env";
import { isSupabaseConfigured } from "@/lib/data/portfolio";
import { requireAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function AdminOverviewPage() {
  await requireAdmin();

  const stats = await getAdminStats();
  const configured = isSupabaseConfigured();
  const integrations = configStatus();

  return (
    <div className="space-y-10">
      <PageHeader
        eyebrow="painel"
        title="Visão geral"
        description="Indicadores reais do estúdio, últimas ações registradas e o estado de cada integração."
        actions={
          <>
            <Link href="/admin/clientes" className="btn btn-ghost px-5 py-3">
              Clientes
            </Link>
            <Link href="/admin/arquivos" className="btn btn-orange px-5 py-3">
              Enviar arquivo
            </Link>
          </>
        }
      />

      {stats.state === "unconfigured" && (
        <Notice tone="warn" title="banco de dados não configurado">
          {UNCONFIGURED_MESSAGE}
          <Link href="/admin/integracoes" className="ml-1 font-semibold text-orange underline">
            Ver integrações
          </Link>
        </Notice>
      )}

      {stats.state === "error" && <ErrorPanel message={stats.message} />}

      {stats.state === "ok" && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Reveal>
              <StatCard
                label="clientes"
                value={stats.data.clients}
                hint={`${stats.data.clientsActive} ativos`}
                href="/admin/clientes"
              />
            </Reveal>
            <Reveal delay={70}>
              <StatCard
                label="projetos"
                value={stats.data.projects}
                hint={`${stats.data.projectsPublished} publicados no portfólio`}
                href="/admin/projetos"
              />
            </Reveal>
            <Reveal delay={140}>
              <StatCard
                label="arquivos pendentes"
                value={stats.data.filesPending}
                hint={`${stats.data.files} arquivos no total`}
                href="/admin/arquivos"
              />
            </Reveal>
            <Reveal delay={210}>
              <StatCard
                label="aprovações pendentes"
                value={stats.data.approvalsPending}
                hint="aguardando decisão"
                href="/admin/aprovacoes"
              />
            </Reveal>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Panel
              title="Últimas ações"
              description="Data, responsável e resultado — registro de auditoria."
              actions={
                <Link href="/admin/auditoria" className="label-mono text-orange hover:underline">
                  ver tudo
                </Link>
              }
            >
              {stats.data.recentAudit.length === 0 ? (
                <Empty
                  title="Nenhuma ação registrada"
                  description="Toda alteração feita no painel aparece aqui."
                />
              ) : (
                <ul className="divide-y divide-graphite/10">
                  {stats.data.recentAudit.map((row) => (
                    <li
                      key={row.id}
                      className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">
                          {row.summary || row.action}
                        </p>
                        <p className="label-mono mt-1 text-graphite-400">
                          {row.action} · {row.entity_type}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-xs text-graphite-600">
                          {row.actor_name || row.actor_email || "sistema"}
                        </p>
                        <p className="label-mono mt-1 text-graphite-400">
                          {formatDateTime(row.created_at)}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>

            <Panel
              title="Status das integrações"
              description="Somente presença ou ausência de configuração — nenhum valor de segredo é exibido."
              actions={
                <Link href="/admin/integracoes" className="label-mono text-orange hover:underline">
                  detalhes
                </Link>
              }
            >
              <ul className="space-y-3">
                {integrations.map((service) => (
                  <li
                    key={service.service}
                    className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-graphite/10 bg-bone px-4 py-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold">{service.label}</p>
                      {service.missing.length > 0 && (
                        <p className="label-mono mt-1.5 break-words text-graphite-400">
                          falta: {service.missing.join(" · ")}
                        </p>
                      )}
                      {!service.configured && (
                        <p className="mt-1.5 text-xs text-graphite-500">{service.fallback}</p>
                      )}
                    </div>
                    <span
                      className={`chip shrink-0 ${
                        service.configured
                          ? "border-graphite bg-graphite text-white"
                          : "border-orange/45 bg-orange-50 text-orange"
                      }`}
                    >
                      {service.configured ? "configurado" : "não configurado"}
                    </span>
                  </li>
                ))}
              </ul>
              {!configured && (
                <p className="mt-4 text-xs text-graphite-500">
                  Enquanto o Supabase não estiver configurado, os indicadores acima ficam
                  indisponíveis — nenhum número é simulado.
                </p>
              )}
            </Panel>
          </div>
        </>
      )}
    </div>
  );
}
