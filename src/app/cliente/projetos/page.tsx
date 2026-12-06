import type { Metadata } from "next";
import Link from "next/link";
import { requireClient } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/data/portfolio";
import { getClientProjects, getClientScope } from "@/lib/data/client-portal";
import { Reveal } from "@/components/motion/reveal";
import { formatDate } from "@/components/client/format";
import {
  EmptyState,
  ErrorState,
  NoClientLinked,
  PageHeader,
  StatusChip,
  SupabaseNotConfigured,
} from "@/components/client/client-ui";

export const metadata: Metadata = { title: "Meus projetos" };

export default async function ClientProjectsPage() {
  if (!isSupabaseConfigured()) return <SupabaseNotConfigured />;

  const session = await requireClient();
  const scope = getClientScope(session);
  if (!scope) return <NoClientLinked />;

  const projects = await getClientProjects(scope);
  if (!projects.ok) return <ErrorState message={projects.message} />;

  return (
    <div className="space-y-10">
      <PageHeader
        eyebrow="Meus projetos"
        title="Projetos da sua conta"
        lede="Cada projeto reúne pastas, versões e arquivos liberados. O que está aqui foi liberado para a sua conta."
        meta={
          <span className="label-mono text-graphite-400">
            {projects.data.length} {projects.data.length === 1 ? "projeto" : "projetos"}
          </span>
        }
      />

      {projects.data.length === 0 ? (
        <EmptyState
          title="Nenhum projeto por aqui ainda"
          description="Quando o estúdio vincular um projeto à sua conta, ele aparece nesta lista com andamento, capa e arquivos."
          action={
            <Link href="/cliente/contato" className="btn btn-ghost">
              Falar com o estúdio
            </Link>
          }
        />
      ) : (
        <ul className="grid gap-6 md:grid-cols-2">
          {projects.data.map((project, index) => (
            <Reveal key={project.id} delay={(index % 2) * 80}>
              <li>
                <Link
                  href={`/cliente/projetos/${project.slug}`}
                  className="card group flex h-full flex-col overflow-hidden"
                >
                  <div
                    aria-hidden="true"
                    className="h-2 w-full transition-all duration-500 group-hover:h-3"
                    style={{ backgroundColor: project.accentColor }}
                  />
                  <div className="flex flex-1 flex-col p-6">
                    <div className="flex items-start justify-between gap-3">
                      <span className="label-mono text-graphite-500">
                        {project.category || "sem categoria"}
                      </span>
                      <StatusChip kind="project" status={project.status} />
                    </div>

                    <h2 className="text-title mt-4 transition-colors group-hover:text-orange">
                      {project.name}
                    </h2>

                    {project.summary && (
                      <p className="mt-3 text-sm text-graphite-600">{project.summary}</p>
                    )}

                    {project.tags.length > 0 && (
                      <ul className="mt-4 flex flex-wrap gap-1.5">
                        {project.tags.slice(0, 4).map((tag) => (
                          <li key={tag} className="chip">
                            {tag}
                          </li>
                        ))}
                      </ul>
                    )}

                    <div className="mt-auto grid grid-cols-2 gap-3 border-t border-graphite/10 pt-5 label-mono text-graphite-400">
                      <span>{project.fileCount} arquivos</span>
                      <span className="text-right">
                        {project.deliveredAt
                          ? `entrega ${formatDate(project.deliveredAt)}`
                          : `atualizado ${formatDate(project.updatedAt)}`}
                      </span>
                    </div>
                  </div>
                </Link>
              </li>
            </Reveal>
          ))}
        </ul>
      )}
    </div>
  );
}
