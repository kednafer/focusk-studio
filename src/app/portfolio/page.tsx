import type { Metadata } from "next";
import Link from "next/link";
import { getPublishedProjects } from "@/lib/data/portfolio";
import { ProjectCover } from "@/components/portfolio/project-cover";
import { Reveal } from "@/components/motion/reveal";

export const metadata: Metadata = {
  title: "Projetos",
  description:
    "Portfólio do FOCUSK STUDIO: identidade visual, embalagens, motion e social media.",
};

const STATUS_LABEL: Record<string, string> = {
  planning: "Em planejamento",
  in_progress: "Em produção",
  review: "Em revisão",
  delivered: "Entregue",
  archived: "Arquivado",
};

export default async function PortfolioPage({
  searchParams,
}: {
  searchParams?: Promise<{ categoria?: string | string[] }>;
}) {
  const params = searchParams ? await searchParams : {};
  const rawCategory = Array.isArray(params.categoria)
    ? params.categoria[0]
    : params.categoria;
  const selectedCategory = rawCategory?.trim() || null;

  const { projects: allProjects, notice, source } = await getPublishedProjects();

  const categories = Array.from(
    new Set(allProjects.map((p) => p.category).filter(Boolean)),
  ) as string[];

  const projects = selectedCategory
    ? allProjects.filter((project) => project.category === selectedCategory)
    : allProjects;

  return (
    <div className="bg-bone">
      {source === "demo" && notice && (
        <div role="status" className="border-b border-orange/30 bg-orange-50 px-4 py-2.5 text-center label-mono text-orange-600">
          {notice}
        </div>
      )}

      <header className="border-b border-graphite/10 bg-pink pt-16 pb-14 md:pt-24 md:pb-20">
        <div className="container-page">
          <p className="label-mono mb-5 flex items-center gap-3 text-graphite-500">
            <span className="h-px w-8 bg-orange" />
            Portfólio
          </p>
          <div className="flex flex-wrap items-end justify-between gap-6">
            <h1 className="text-display max-w-4xl">
              Projetos
              <br />
              <span className="text-orange">selecionados</span>
            </h1>
            <p className="max-w-sm text-graphite-600">
              {notice ?? "Trabalhos publicados pelo estúdio, organizados por categoria."}
            </p>
          </div>

          {categories.length > 0 && (
            <ul className="mt-10 flex flex-wrap gap-2">
              <li>
                <Link
                  href="/portfolio"
                  aria-current={selectedCategory ? undefined : "page"}
                  className={`chip transition-colors ${
                    selectedCategory
                      ? "bg-white hover:bg-graphite/10"
                      : "bg-graphite text-white"
                  }`}
                >
                  Todos
                </Link>
              </li>
              {categories.map((c) => (
                <li key={c}>
                  <Link
                    href={`/portfolio?categoria=${encodeURIComponent(c)}`}
                    aria-current={selectedCategory === c ? "page" : undefined}
                    className={`chip transition-colors ${
                      selectedCategory === c
                        ? "bg-graphite text-white"
                        : "bg-white hover:bg-graphite/10"
                    }`}
                  >
                    {c}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </header>

      <section className="py-14 md:py-20">
        <div className="container-page">
          {projects.length === 0 ? (
            <div className="rounded-[var(--radius-card)] border border-dashed border-graphite/25 bg-white p-14 text-center">
              <p className="text-title">
                {selectedCategory ? "Nada nesta categoria" : "Nenhum projeto publicado"}
              </p>
              <p className="mx-auto mt-3 max-w-md text-graphite-600">
                {selectedCategory
                  ? "Ainda não há trabalhos publicados nesta categoria. Veja todos os projetos."
                  : "Assim que um projeto for liberado para publicação, ele aparece aqui."}
              </p>
              <Link
                href={selectedCategory ? "/portfolio" : "/"}
                className="btn btn-ghost mt-7"
              >
                {selectedCategory ? "Ver todos os projetos" : "Voltar ao início"}
              </Link>
            </div>
          ) : (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {projects.map((project, i) => (
                <Reveal key={project.slug} delay={(i % 3) * 80}>
                  <Link
                    href={`/portfolio/${project.slug}`}
                    className="card group flex h-full flex-col overflow-hidden bg-white"
                  >
                    <div className="overflow-hidden">
                      <div className="transition-transform duration-[900ms] ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-105">
                        <ProjectCover project={project} />
                      </div>
                    </div>

                    <div className="flex flex-1 flex-col gap-3 p-6">
                      <div className="flex items-center justify-between gap-3 label-mono text-graphite-500">
                        <span className="text-orange">{project.client || "FOCUSK"}</span>
                        <span>{STATUS_LABEL[project.status] ?? project.status}</span>
                      </div>

                      <h2 className="text-title transition-colors group-hover:text-orange">
                        {project.name}
                      </h2>
                      <p className="text-sm text-graphite-600">{project.summary}</p>

                      <div className="mt-auto flex flex-wrap gap-1.5 pt-3">
                        {project.tags.slice(0, 3).map((t) => (
                          <span key={t} className="chip">
                            {t}
                          </span>
                        ))}
                      </div>
                    </div>
                  </Link>
                </Reveal>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
