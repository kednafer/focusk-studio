import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getProject, getPublishedProjects } from "@/lib/data/portfolio";
import { ProjectCover } from "@/components/portfolio/project-cover";
import { ProjectGallery } from "@/components/portfolio/project-gallery";
import { Reveal } from "@/components/motion/reveal";

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const project = await getProject(slug);
  if (!project) return { title: "Projeto não encontrado" };

  return {
    title: project.name,
    description: project.summary,
    openGraph: {
      title: `${project.name} · FOCUSK STUDIO`,
      description: project.summary,
      type: "article",
    },
  };
}

export default async function ProjectPage({ params }: Params) {
  const { slug } = await params;
  const project = await getProject(slug);
  if (!project) notFound();

  const { projects } = await getPublishedProjects();
  const index = projects.findIndex((p) => p.slug === project.slug);
  const next = projects[(index + 1) % projects.length];

  // A capa já aparece no topo; a galeria mostra os demais registros visuais.
  const galleryImages = project.images.filter((image) => image.url !== project.coverUrl);

  return (
    <article className="bg-bone">
      {/* Cabeçalho do case */}
      <header className="border-b border-graphite/10 bg-pink pt-16 pb-14 md:pt-24 md:pb-20">
        <div className="container-page">
          <Link
            href="/portfolio"
            className="label-mono group mb-8 inline-flex items-center gap-2 text-graphite-500 transition-colors hover:text-orange"
          >
            <span className="inline-block transition-transform duration-500 group-hover:-translate-x-1.5">
              ←
            </span>
            Todos os projetos
          </Link>

          <div className="grid-editorial">
            <div className="col-span-12 lg:col-span-8">
              <div className="mb-5 flex flex-wrap items-center gap-3 label-mono text-graphite-500">
                <span className="chip border-orange/50 bg-white text-orange">
                  {project.category ?? "Projeto"}
                </span>
                <span>{project.client}</span>
                <span className="text-graphite-300">/</span>
                <span>{project.year}</span>
              </div>

              <h1 className="text-headline">{project.name}</h1>
              <p className="mt-6 max-w-2xl text-lede text-graphite-700">{project.summary}</p>
            </div>

            <div className="col-span-12 mt-8 lg:col-span-4 lg:mt-0">
              <dl className="divide-y divide-graphite/10 rounded-[var(--radius-card)] border border-graphite/10 bg-white">
                <MetaItem label="Cliente" value={project.client || "—"} />
                <MetaItem label="Categoria" value={project.category ?? "—"} />
                <MetaItem label="Ano" value={project.year || "—"} />
                <MetaItem label="Tags" value={project.tags.join(", ") || "—"} />
              </dl>
            </div>
          </div>
        </div>
      </header>

      {/* Capa */}
      <section className="container-page -mt-8 md:-mt-12">
        <Reveal>
          <ProjectCover
            project={project}
            priority
            sizes="100vw"
            showMeta={false}
            className="aspect-[16/9] w-full"
          />
        </Reveal>
      </section>

      {/* Desenvolvimento */}
      <section className="container-page py-16 md:py-24">
        <div className="grid-editorial">
          <div className="col-span-12 lg:col-span-4">
            <Reveal>
              <p className="label-mono sticky top-32 flex items-center gap-3 text-graphite-500">
                <span className="h-px w-8 bg-orange" />
                Sobre o projeto
              </p>
            </Reveal>
          </div>

          <div className="col-span-12 lg:col-span-8">
            <Reveal>
              <p className="text-lede text-graphite-700">
                {project.description ?? project.summary}
              </p>
            </Reveal>

            {project.tags.length > 0 && (
              <Reveal delay={80}>
                <div className="mt-8 flex flex-wrap gap-2">
                  {project.tags.map((t) => (
                    <span key={t} className="chip bg-white">
                      {t}
                    </span>
                  ))}
                </div>
              </Reveal>
            )}
          </div>
        </div>

        {/* Galeria visual */}
        {galleryImages.length > 0 && (
          <div className="mt-16 border-t border-graphite/10 pt-12">
            <Reveal>
              <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
                <h2 className="text-title">Galeria</h2>
                <p className="label-mono text-graphite-500">
                  clique para ampliar
                </p>
              </div>
            </Reveal>
            <Reveal delay={80}>
              <ProjectGallery images={galleryImages} />
            </Reveal>
          </div>
        )}

        {/* Entregáveis */}
        {project.deliverables.length > 0 && (
          <div className="mt-16 border-t border-graphite/10 pt-12">
            <Reveal>
              <h2 className="text-title mb-8">Entregáveis</h2>
            </Reveal>
            <div className="grid gap-px overflow-hidden rounded-[var(--radius-card)] bg-graphite/10 sm:grid-cols-2 lg:grid-cols-4">
              {project.deliverables.map((d, i) => (
                <Reveal key={d} delay={i * 60}>
                  <div className="flex h-full flex-col justify-between gap-6 bg-white p-6">
                    <span className="label-mono text-orange">0{i + 1}</span>
                    <span className="font-[family-name:var(--font-display)] text-lg font-bold leading-snug">
                      {d}
                    </span>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        )}

        {/* Processo */}
        {project.process.length > 0 && (
          <div className="mt-16 border-t border-graphite/10 pt-12">
            <Reveal>
              <h2 className="text-title mb-8">Como foi feito</h2>
            </Reveal>
            <ol className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {project.process.map((step, i) => (
                <Reveal key={step.step} delay={i * 70}>
                  <li className="h-full rounded-[var(--radius-card)] border border-graphite/10 bg-white p-6 transition-colors duration-500 hover:border-orange">
                    <span className="label-mono text-orange">{step.step}</span>
                    <h3 className="mt-3 font-[family-name:var(--font-display)] text-lg font-bold">
                      {step.title}
                    </h3>
                    <p className="mt-2 text-sm text-graphite-600">{step.text}</p>
                  </li>
                </Reveal>
              ))}
            </ol>
          </div>
        )}
      </section>

      {/* Próximo projeto */}
      {next && next.slug !== project.slug && (
        <section className="bg-graphite py-16 text-white md:py-24">
          <div className="container-page">
            <p className="label-mono mb-6 text-white/50">Próximo projeto</p>
            <Link href={`/portfolio/${next.slug}`} className="group block">
              <h2 className="text-headline transition-colors duration-500 group-hover:text-orange">
                {next.name}
                <span
                  aria-hidden="true"
                  className="ml-4 inline-block transition-transform duration-700 group-hover:translate-x-4"
                >
                  →
                </span>
              </h2>
              <p className="mt-4 max-w-xl text-white/60">{next.summary}</p>
            </Link>
          </div>
        </section>
      )}
    </article>
  );
}

function MetaItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 px-5 py-4">
      <dt className="label-mono text-graphite-500">{label}</dt>
      <dd className="text-right text-sm font-medium">{value}</dd>
    </div>
  );
}
