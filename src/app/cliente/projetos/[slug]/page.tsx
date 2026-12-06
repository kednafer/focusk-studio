import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireClient } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/data/portfolio";
import {
  getClientFiles,
  getClientFolders,
  getClientProjectBySlug,
  getClientScope,
} from "@/lib/data/client-portal";
import { Reveal } from "@/components/motion/reveal";
import { formatBytes, formatDate } from "@/components/client/format";
import { DownloadButton } from "@/components/client/download-button";
import {
  EmptyState,
  ErrorState,
  NoClientLinked,
  StatusChip,
  SupabaseNotConfigured,
} from "@/components/client/client-ui";

export const metadata: Metadata = { title: "Projeto" };

type Params = { slug: string };

export default async function ClientProjectPage({
  params,
}: {
  params: Promise<Params>;
}) {
  if (!isSupabaseConfigured()) return <SupabaseNotConfigured />;

  const { slug } = await params;
  const session = await requireClient();
  const scope = getClientScope(session);
  if (!scope) return <NoClientLinked />;

  const project = await getClientProjectBySlug(scope, slug);
  if (!project.ok) return <ErrorState message={project.message} />;
  if (!project.data) notFound();

  const current = project.data;

  const [folders, files] = await Promise.all([
    getClientFolders(scope, [current.id]),
    getClientFiles(scope, { projectId: current.id }),
  ]);

  if (!files.ok) return <ErrorState message={files.message} />;

  const folderList = folders.ok ? folders.data : [];
  const fileList = files.data;

  const byFolder = new Map<string, typeof fileList>();
  for (const file of fileList) {
    const key = file.folderId ?? "__sem_pasta__";
    const bucket = byFolder.get(key);
    if (bucket) bucket.push(file);
    else byFolder.set(key, [file]);
  }

  const sections = [
    ...folderList
      .filter((folder) => byFolder.has(folder.id))
      .map((folder) => ({
        key: folder.id,
        title: folder.name,
        path: folder.path,
        files: byFolder.get(folder.id) ?? [],
      })),
    ...(byFolder.has("__sem_pasta__")
      ? [
          {
            key: "__sem_pasta__",
            title: "Arquivos soltos",
            path: "sem pasta",
            files: byFolder.get("__sem_pasta__") ?? [],
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-10">
      <nav aria-label="Navegação estrutural" className="label-mono text-graphite-400">
        <Link href="/cliente/projetos" className="hover:text-orange">
          Meus projetos
        </Link>
        <span aria-hidden="true"> / </span>
        <span className="text-graphite-600">{current.name}</span>
      </nav>

      <Reveal>
        <header className="border-b border-graphite/10 pb-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="label-mono text-orange">{current.category || "projeto"}</p>
            <StatusChip kind="project" status={current.status} />
          </div>
          <h1 className="text-title mt-4 max-w-3xl">{current.name}</h1>
          {current.summary && <p className="mt-4 max-w-2xl text-lede text-graphite-600">{current.summary}</p>}
          {current.description && (
            <p className="mt-4 max-w-3xl whitespace-pre-line text-graphite-700">
              {current.description}
            </p>
          )}

          <dl className="mt-8 grid gap-4 sm:grid-cols-3">
            <div>
              <dt className="label-mono text-graphite-400">Início</dt>
              <dd className="mt-1 text-sm text-graphite-700">{formatDate(current.startedAt)}</dd>
            </div>
            <div>
              <dt className="label-mono text-graphite-400">Entrega prevista</dt>
              <dd className="mt-1 text-sm text-graphite-700">{formatDate(current.deliveredAt)}</dd>
            </div>
            <div>
              <dt className="label-mono text-graphite-400">Arquivos liberados</dt>
              <dd className="mt-1 text-sm text-graphite-700">{current.fileCount}</dd>
            </div>
          </dl>
        </header>
      </Reveal>

      {fileList.length === 0 ? (
        <EmptyState
          title="Nenhum arquivo liberado neste projeto"
          description="Assim que o estúdio liberar materiais para a sua conta, eles aparecem aqui organizados por pasta."
          action={
            <Link href="/cliente/contato" className="btn btn-ghost">
              Falar com o estúdio
            </Link>
          }
        />
      ) : (
        <div className="space-y-10">
          {sections.map((section, sectionIndex) => (
            <Reveal key={section.key} delay={sectionIndex * 60}>
              <section aria-labelledby={`pasta-${section.key}`}>
                <div className="mb-4 flex flex-wrap items-baseline justify-between gap-3 border-b border-graphite/10 pb-3">
                  <h2 id={`pasta-${section.key}`} className="text-title">
                    {section.title}
                  </h2>
                  <span className="label-mono text-graphite-400">
                    {section.path} · {section.files.length}{" "}
                    {section.files.length === 1 ? "arquivo" : "arquivos"}
                  </span>
                </div>

                <ul className="space-y-3">
                  {section.files.map((file) => (
                    <li
                      key={file.id}
                      className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-graphite/10 bg-white p-5 transition-colors hover:border-orange/40"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold text-graphite">{file.name}</p>
                        {file.description && (
                          <p className="mt-1 truncate text-sm text-graphite-500">
                            {file.description}
                          </p>
                        )}
                        <p className="mt-2 label-mono text-graphite-400">
                          {file.category ? `${file.category} · ` : ""}
                          v{file.currentVersion} · {formatBytes(file.sizeBytes)} · atualizado em{" "}
                          {formatDate(file.updatedAt)}
                        </p>
                      </div>
                      <StatusChip kind="file" status={file.status} />
                      <DownloadButton fileId={file.id} fileName={file.name} compact />
                    </li>
                  ))}
                </ul>
              </section>
            </Reveal>
          ))}
        </div>
      )}
    </div>
  );
}
