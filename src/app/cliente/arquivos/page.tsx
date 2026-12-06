import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { requireClient } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/data/portfolio";
import {
  getClientFiles,
  getClientFolders,
  getClientProjects,
  getClientScope,
  getFileCategories,
} from "@/lib/data/client-portal";
import { Reveal } from "@/components/motion/reveal";
import { formatBytes, formatDate } from "@/components/client/format";
import { DownloadButton } from "@/components/client/download-button";
import { FileFilters, type ActiveFilters } from "@/components/client/file-filters";
import {
  EmptyState,
  ErrorState,
  NoClientLinked,
  PageHeader,
  StatusChip,
  SupabaseNotConfigured,
} from "@/components/client/client-ui";

export const metadata: Metadata = { title: "Arquivos" };

const uuidSchema = z.uuid();

type SearchParams = { [key: string]: string | string[] | undefined };

/** Parâmetros repetidos chegam como array — usamos o primeiro valor. */
function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function readUuid(value: string | string[] | undefined): string | undefined {
  const raw = firstValue(value);
  if (!raw) return undefined;
  return uuidSchema.safeParse(raw).success ? raw : undefined;
}

/** Todos os arquivos liberados do cliente, com filtro e busca. */
export default async function ClientFilesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  if (!isSupabaseConfigured()) return <SupabaseNotConfigured />;

  const raw = await searchParams;
  const current: ActiveFilters = {
    projectId: readUuid(raw.projectId),
    folderId: readUuid(raw.folderId),
    category: firstValue(raw.category)?.trim().slice(0, 120) || undefined,
    q: firstValue(raw.q)?.trim().slice(0, 200) || undefined,
  };

  const session = await requireClient();
  const scope = getClientScope(session);
  if (!scope) return <NoClientLinked />;

  const [projects, files, categories] = await Promise.all([
    getClientProjects(scope),
    getClientFiles(scope, current),
    getFileCategories(scope),
  ]);

  if (!projects.ok) return <ErrorState message={projects.message} />;
  if (!files.ok) return <ErrorState message={files.message} />;

  const folders = await getClientFolders(
    scope,
    projects.data.map((project) => project.id),
  );

  const folderOptions = (folders.ok ? folders.data : []).map((folder) => ({
    id: folder.id,
    label: folder.path,
    projectId: folder.projectId,
  }));

  const projectOptions = projects.data.map((project) => ({
    id: project.id,
    label: project.name,
  }));

  const hasFilters = Boolean(
    current.projectId || current.folderId || current.category || current.q,
  );

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Arquivos"
        title="Materiais liberados para você"
        lede="Somente arquivos aprovados e visíveis para a sua conta aparecem aqui. O download gera um link válido por 5 minutos."
        meta={
          <span className="label-mono text-graphite-400">
            {files.data.length} {files.data.length === 1 ? "arquivo" : "arquivos"}
          </span>
        }
      />

      <Reveal>
        <FileFilters
          projects={projectOptions}
          folders={folderOptions}
          categories={categories.ok ? categories.data : []}
          current={current}
          total={files.data.length}
        />
      </Reveal>

      {!categories.ok && (
        <p role="alert" className="text-sm text-orange-600">
          {categories.message}
        </p>
      )}

      {files.data.length === 0 ? (
        <EmptyState
          title={hasFilters ? "Nada com esses filtros" : "Nenhum arquivo liberado ainda"}
          description={
            hasFilters
              ? "Ajuste ou limpe os filtros para ver todos os materiais disponíveis na sua conta."
              : "Assim que o estúdio liberar materiais, eles aparecem aqui com projeto, pasta e categoria."
          }
          action={
            hasFilters ? (
              <Link href="/cliente/arquivos" className="btn btn-ghost">
                Limpar filtros
              </Link>
            ) : (
              <Link href="/cliente/contato" className="btn btn-ghost">
                Falar com o estúdio
              </Link>
            )
          }
        />
      ) : (
        <ul className="space-y-3">
          {files.data.map((file, index) => (
            <Reveal key={file.id} delay={Math.min(index, 6) * 50}>
              <li className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-graphite/10 bg-white p-5 transition-colors hover:border-orange/40">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-graphite">{file.name}</p>
                  {file.description && (
                    <p className="mt-1 truncate text-sm text-graphite-500">{file.description}</p>
                  )}
                  <p className="mt-2 label-mono text-graphite-400">
                    <Link
                      href={`/cliente/projetos/${file.projectSlug}`}
                      className="text-orange-600 hover:underline"
                    >
                      {file.projectName}
                    </Link>
                    {file.folderPath ? ` · ${file.folderPath}` : ""}
                    {" · "}
                    {file.category ? `${file.category} · ` : ""}
                    {formatBytes(file.sizeBytes)} · {formatDate(file.updatedAt)}
                  </p>
                </div>
                <StatusChip kind="file" status={file.status} />
                <DownloadButton fileId={file.id} fileName={file.name} compact />
              </li>
            </Reveal>
          ))}
        </ul>
      )}
    </div>
  );
}
