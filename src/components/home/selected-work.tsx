import Link from "next/link";
import { Reveal } from "@/components/motion/reveal";
import { ProjectCover } from "@/components/portfolio/project-cover";
import type { PortfolioProject } from "@/lib/data/portfolio";

const STATUS_LABEL: Record<string, string> = {
  planning: "Em planejamento",
  in_progress: "Em produção",
  review: "Em revisão",
  delivered: "Entregue",
  archived: "Arquivado",
};

export function SelectedWork({
  projects,
  notice,
}: {
  projects: PortfolioProject[];
  notice: string | null;
}) {
  const [hero, ...rest] = projects;

  return (
    <section id="projetos" className="relative bg-white py-20 md:py-32">
      <div className="container-page">
        <div className="mb-10 flex flex-wrap items-end justify-between gap-6 border-b border-graphite/10 pb-6">
          <Reveal>
            <div>
              <p className="label-mono mb-3 flex items-center gap-3 text-graphite-500">
                <span className="h-px w-8 bg-orange" />
                03 — Projetos selecionados
              </p>
              <h2 className="text-headline">
                Trabalho
                <br />
                <span className="text-outline">recente</span>
              </h2>
            </div>
          </Reveal>

          <Reveal delay={100}>
            <div className="max-w-sm text-right">
              <p className="text-graphite-600">
                {notice ?? "Uma seleção do que saiu do estúdio nos últimos ciclos."}
              </p>
              <Link href="/portfolio" className="btn btn-ghost mt-5">
                Ver portfólio completo
                <span aria-hidden="true">→</span>
              </Link>
            </div>
          </Reveal>
        </div>

        {projects.length === 0 && (
          <div className="rounded-[var(--radius-card)] border border-dashed border-graphite/25 bg-bone p-12 text-center">
            <p className="text-title">Nada por aqui ainda</p>
            <p className="mx-auto mt-3 max-w-md text-graphite-600">
              Quando um projeto for publicado, ele aparece aqui automaticamente.
            </p>
          </div>
        )}

        {hero && (
          <Reveal>
            <Link
              href={`/portfolio/${hero.slug}`}
              className="group mb-6 block overflow-hidden rounded-[var(--radius-card)]"
            >
              <div className="relative">
                <div className="transition-transform duration-[900ms] ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.03]">
                  <ProjectCover
                    project={hero}
                    priority
                    sizes="(max-width: 1024px) 100vw, 1200px"
                    showMeta={false}
                  />
                </div>
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-graphite/80 via-graphite/10 to-transparent opacity-90" />
                <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-4 p-6 md:p-10">
                  <div>
                    <p className="label-mono mb-2 text-orange">
                      {hero.client} · {hero.category ?? "Projeto"}
                    </p>
                    <h3 className="text-title max-w-2xl text-white">{hero.name}</h3>
                    <p className="mt-3 max-w-xl text-white/75">{hero.summary}</p>
                  </div>
                  <span className="btn btn-orange shrink-0">
                    Abrir case
                    <span aria-hidden="true">↗</span>
                  </span>
                </div>
              </div>
            </Link>
          </Reveal>
        )}

        {rest.length > 0 && (
          <div className="grid gap-6 sm:grid-cols-2">
            {rest.map((project, i) => (
              <Reveal key={project.slug} delay={(i % 2) * 90}>
                <Link
                  href={`/portfolio/${project.slug}`}
                  className="card group block h-full overflow-hidden bg-bone"
                >
                  <div className="overflow-hidden">
                    <div className="transition-transform duration-[900ms] ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.04]">
                      <ProjectCover project={project} />
                    </div>
                  </div>
                  <div className="flex flex-col gap-3 p-6">
                    <div className="flex items-center justify-between gap-3 label-mono text-graphite-500">
                      <span className="text-orange">{project.client}</span>
                      <span>{STATUS_LABEL[project.status] ?? project.status}</span>
                    </div>
                    <h3 className="text-title transition-colors group-hover:text-orange">
                      {project.name}
                    </h3>
                    <p className="text-sm text-graphite-600">{project.summary}</p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {project.tags.slice(0, 3).map((t) => (
                        <span key={t} className="chip">
                          {t}
                        </span>
                      ))}
                    </div>
                    <span className="label-mono mt-2 inline-flex items-center gap-2 text-graphite">
                      Ver case
                      <span className="inline-block transition-transform duration-500 group-hover:translate-x-1.5">
                        →
                      </span>
                    </span>
                  </div>
                </Link>
              </Reveal>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

export function IdentityCases({ projects }: { projects: PortfolioProject[] }) {
  const cases = projects.filter(
    (p) => p.category === "Identidade Visual" || p.category === "Branding",
  );

  if (cases.length === 0) return null;

  return (
    <section id="cases" className="relative overflow-hidden bg-graphite py-20 text-white md:py-32">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-40 top-1/3 h-[30rem] w-[30rem] rounded-full bg-orange/20 blur-3xl"
      />

      <div className="container-page relative">
        <div className="mb-12 flex flex-wrap items-end justify-between gap-6 border-b border-white/15 pb-6">
          <Reveal>
            <div>
              <p className="label-mono mb-3 flex items-center gap-3 text-white/50">
                <span className="h-px w-8 bg-orange" />
                04 — Cases de identidade visual
              </p>
              <h2 className="text-headline">
                Marcas que
                <br />
                <span className="text-orange">ganharam forma</span>
              </h2>
            </div>
          </Reveal>
          <Reveal delay={100}>
            <p className="max-w-md text-white/70">
              Cada case reúne o problema, a construção do traço e o sistema que sustenta a marca
              no dia a dia.
            </p>
          </Reveal>
        </div>

        <div className="space-y-6">
          {cases.map((project, i) => (
            <Reveal key={project.slug} delay={i * 80}>
              <Link
                href={`/portfolio/${project.slug}`}
                className="group grid gap-6 overflow-hidden rounded-[var(--radius-card)] border border-white/12 bg-white/5 p-6 transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] hover:border-orange/60 hover:bg-white/10 md:grid-cols-12 md:items-center md:p-8"
              >
                <div className="md:col-span-5">
                  <div className="overflow-hidden rounded-2xl">
                    <div className="transition-transform duration-[900ms] ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-105">
                      <ProjectCover project={project} />
                    </div>
                  </div>
                </div>

                <div className="md:col-span-7">
                  <div className="flex flex-wrap items-center gap-3 label-mono text-white/50">
                    <span className="chip border-orange/50 text-orange">
                      {project.category ?? "Identidade"}
                    </span>
                    <span>{project.year}</span>
                    <span className="text-white/25">/</span>
                    <span>{project.client}</span>
                  </div>

                  <h3 className="text-title mt-4 transition-colors group-hover:text-orange">
                    {project.name}
                  </h3>
                  <p className="mt-3 max-w-xl text-white/70">{project.summary}</p>

                  {project.deliverables.length > 0 && (
                    <ul className="mt-5 grid gap-2 sm:grid-cols-2">
                      {project.deliverables.slice(0, 4).map((d) => (
                        <li key={d} className="flex items-start gap-2 text-sm text-white/60">
                          <span className="mt-1 text-orange" aria-hidden="true">
                            ✳
                          </span>
                          {d}
                        </li>
                      ))}
                    </ul>
                  )}

                  <span className="label-mono mt-6 inline-flex items-center gap-2 text-white">
                    Abrir case completo
                    <span className="inline-block transition-transform duration-500 group-hover:translate-x-1.5">
                      →
                    </span>
                  </span>
                </div>
              </Link>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
