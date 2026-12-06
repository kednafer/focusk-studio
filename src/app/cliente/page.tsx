import type { Metadata } from "next";
import Link from "next/link";
import { requireClient } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/data/portfolio";
import { getClientOverview, getClientScope } from "@/lib/data/client-portal";
import { Reveal } from "@/components/motion/reveal";
import { formatBytes, formatDate } from "@/components/client/format";
import {
  EmptyState,
  ErrorState,
  NoClientLinked,
  PageHeader,
  StatCard,
  StatusChip,
  SupabaseNotConfigured,
} from "@/components/client/client-ui";

export const metadata: Metadata = { title: "Visão geral" };

/**
 * Visão geral da área do cliente.
 * Todos os indicadores são contagens reais do banco — nada é estimado.
 */
export default async function ClienteHomePage() {
  if (!isSupabaseConfigured()) return <SupabaseNotConfigured />;

  const session = await requireClient();
  const scope = getClientScope(session);
  if (!scope) return <NoClientLinked />;

  const overview = await getClientOverview(scope);
  if (!overview.ok) return <ErrorState message={overview.message} />;

  const data = overview.data;
  const firstName =
    session.profile.full_name?.trim().split(" ")[0] || session.email.split("@")[0] || "cliente";

  const today = new Intl.DateTimeFormat("pt-BR", { dateStyle: "full" }).format(new Date());

  return (
    <div className="space-y-12">
      <PageHeader
        eyebrow="Visão geral"
        title={
          <>
            Olá, <span className="text-orange">{firstName}</span>.
          </>
        }
        lede="Aqui ficam seus projetos, arquivos liberados e o que aguarda o seu parecer. Tudo isolado na sua conta — ninguém de outro projeto enxerga estes materiais."
        meta={
          <span className="label-mono text-graphite-400" suppressHydrationWarning>
            {today}
          </span>
        }
      />

      {/* Indicadores reais */}
      <Reveal>
        <section aria-label="Indicadores" className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <StatCard
            label="Projetos"
            value={data.projectCount}
            hint={data.projectCount === 1 ? "projeto ativo na conta" : "projetos na conta"}
            href="/cliente/projetos"
          />
          <StatCard
            label="Arquivos liberados"
            value={data.releasedFileCount}
            hint="prontos para download"
            href="/cliente/arquivos"
          />
          <StatCard
            label="Aprovações pendentes"
            value={data.pendingApprovalCount}
            hint={
              data.pendingApprovalCount === 0
                ? "nada aguardando seu parecer"
                : "aguardando sua decisão"
            }
            href="/cliente/aprovacoes"
          />
        </section>
      </Reveal>

      {/* Avisos honestos */}
      <div className="space-y-3">
        {data.pendingApprovalCount > 0 && (
          <Reveal>
            <p
              role="status"
              className="rounded-2xl border border-orange/40 bg-orange-50 px-5 py-4 text-sm text-orange-600"
            >
              Você tem {data.pendingApprovalCount}{" "}
              {data.pendingApprovalCount === 1 ? "arquivo aguardando" : "arquivos aguardando"} seu
              parecer.{" "}
              <Link
                href="/cliente/aprovacoes"
                className="font-semibold underline underline-offset-4 hover:text-graphite"
              >
                Revisar agora
              </Link>
            </p>
          </Reveal>
        )}

        {data.pendingApprovalsError && (
          <Reveal>
            <p role="alert" className="rounded-2xl border border-graphite/15 bg-white px-5 py-4 text-sm text-graphite-600">
              {data.pendingApprovalsError}
            </p>
          </Reveal>
        )}
      </div>

      {/* Projetos */}
      <section aria-labelledby="projetos-titulo">
        <Reveal>
          <div className="mb-6 flex items-end justify-between gap-4 border-b border-graphite/10 pb-4">
            <h2 id="projetos-titulo" className="text-title">
              Seus projetos
            </h2>
            <Link
              href="/cliente/projetos"
              className="label-mono text-orange-600 underline-offset-4 hover:underline"
            >
              ver todos
            </Link>
          </div>
        </Reveal>

        {data.projects.length === 0 ? (
          <EmptyState
            title="Nenhum projeto vinculado ainda"
            description="Assim que o estúdio vincular um projeto à sua conta, ele aparece aqui com pastas, arquivos e prazos."
          />
        ) : (
          <ul className="grid gap-5 md:grid-cols-2">
            {data.projects.slice(0, 4).map((project, index) => (
              <Reveal key={project.id} delay={index * 70}>
                <li>
                  <Link
                    href={`/cliente/projetos/${project.slug}`}
                    className="card group flex h-full flex-col p-6"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="label-mono text-orange">{project.category || "projeto"}</span>
                      <StatusChip kind="project" status={project.status} />
                    </div>
                    <h3 className="text-title mt-4 transition-colors group-hover:text-orange">
                      {project.name}
                    </h3>
                    {project.summary && (
                      <p className="mt-2 text-sm text-graphite-600">{project.summary}</p>
                    )}
                    <div className="mt-auto flex items-center justify-between gap-3 pt-5 label-mono text-graphite-400">
                      <span>{project.fileCount} arquivos liberados</span>
                      <span aria-hidden="true" className="text-orange transition-transform duration-500 group-hover:translate-x-1">
                        →
                      </span>
                    </div>
                  </Link>
                </li>
              </Reveal>
            ))}
          </ul>
        )}
      </section>

      {/* Aprovações pendentes */}
      <section aria-labelledby="aprovacoes-titulo">
        <Reveal>
          <div className="mb-6 flex items-end justify-between gap-4 border-b border-graphite/10 pb-4">
            <h2 id="aprovacoes-titulo" className="text-title">
              Aguardando seu parecer
            </h2>
            <Link
              href="/cliente/aprovacoes"
              className="label-mono text-orange-600 underline-offset-4 hover:underline"
            >
              ir para aprovações
            </Link>
          </div>
        </Reveal>

        {data.pendingApprovals.length === 0 ? (
          <EmptyState
            title="Tudo aprovado por aqui"
            description="Não há arquivos aguardando seu parecer. Novos envios aparecem nesta lista com data e responsável."
          />
        ) : (
          <ul className="space-y-3">
            {data.pendingApprovals.map((approval, index) => (
              <Reveal key={approval.id} delay={index * 60}>
                <li className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-graphite/10 bg-white p-5">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-graphite">{approval.fileName}</p>
                    <p className="mt-1 label-mono text-graphite-400">
                      {approval.projectName} · {formatBytes(approval.fileSizeBytes)} · enviado em{" "}
                      {formatDate(approval.createdAt)}
                    </p>
                  </div>
                  <StatusChip kind="approval" status={approval.status} />
                </li>
              </Reveal>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
