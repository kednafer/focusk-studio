import Link from "next/link";
import { notFound } from "next/navigation";
import { DeleteButton } from "@/components/admin/delete-button";
import { FileActions } from "@/components/admin/file-actions";
import { FolderForm } from "@/components/admin/folder-form";
import { formatDate, formatDateTime } from "@/components/admin/format";
import { ProjectForm } from "@/components/admin/project-form";
import { ProjectGalleryManager } from "@/components/admin/project-gallery-manager";
import { PublishToggle } from "@/components/admin/publish-toggle";
import { UploadForm } from "@/components/admin/upload-form";
import {
  Empty,
  ErrorPanel,
  Notice,
  PageHeader,
  Panel,
  StatusChip,
  Table,
  Td,
} from "@/components/admin/ui";
import { requireAdmin } from "@/lib/auth";
import {
  getProjectDetail,
  listCategories,
  listClientOptions,
  UNCONFIGURED_MESSAGE,
} from "@/lib/data/admin-queries";

export const dynamic = "force-dynamic";

export const metadata = { title: "Detalhe do projeto" };

type Params = Promise<{ id: string }>;

export default async function ProjectDetailPage({ params }: { params: Params }) {
  await requireAdmin();
  const { id } = await params;

  const result = await getProjectDetail(id);

  if (result.state === "missing") notFound();

  if (result.state === "unconfigured") {
    return (
      <div className="space-y-6">
        <PageHeader eyebrow="projetos" title="Projeto" />
        <Notice tone="warn" title="banco de dados não configurado">
          {UNCONFIGURED_MESSAGE}
        </Notice>
        <Link href="/admin/projetos" className="btn btn-ghost px-5 py-3">
          ← Voltar
        </Link>
      </div>
    );
  }

  if (result.state === "error") {
    return (
      <div className="space-y-6">
        <PageHeader eyebrow="projetos" title="Projeto" />
        <ErrorPanel message={result.message} />
        <Link href="/admin/projetos" className="btn btn-ghost px-5 py-3">
          ← Voltar
        </Link>
      </div>
    );
  }

  const { project, client, folders, files, approvals, images, galleryReady } = result.data;
  const pendingApprovals = approvals.filter((approval) => approval.status === "pending");

  const [clientOptions, categoryOptions] = await Promise.all([
    listClientOptions(),
    listCategories("project"),
  ]);

  const clients =
    clientOptions.state === "ok" ? [...clientOptions.data] : [];
  if (project.client_id && !clients.some((option) => option.id === project.client_id)) {
    clients.push({ id: project.client_id, name: client?.name ?? "Cliente vinculado" });
  }
  const categories =
    categoryOptions.state === "ok" ? categoryOptions.data.map((entry) => entry.name) : [];

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="projeto"
        title={project.name}
        description={project.summary || project.description?.slice(0, 160) || "Sem resumo."}
        actions={
          <>
            <Link href="/admin/projetos" className="btn btn-ghost px-5 py-3">
              ← Projetos
            </Link>
            <PublishToggle projectId={project.id} published={project.published} />
            <DeleteButton
              path={`/api/admin/projects/${project.id}`}
              label="Arquivar"
              message="Arquivar este projeto? (nada é apagado)"
              confirmLabel="Sim, arquivar"
            />
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <StatusChip value={project.status} />
        <span className="chip">{project.published ? "publicado" : "rascunho"}</span>
        {project.category && <span className="chip">{project.category}</span>}
        {project.tags.map((tag) => (
          <span key={tag} className="chip">
            {tag}
          </span>
        ))}
        {pendingApprovals.length > 0 && (
          <Link href="/admin/aprovacoes" className="chip border-orange/45 bg-orange-50 text-orange">
            {pendingApprovals.length} aprovação(ões) pendente(s)
          </Link>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <ProjectForm project={project} clients={clients} categories={categories} />
        </div>

        <Panel title="Ficha">
          <dl className="space-y-4 text-sm">
            <div>
              <dt className="label-mono text-graphite-400">cliente</dt>
              <dd className="mt-1.5">
                {client ? (
                  <Link
                    href={`/admin/clientes/${client.id}`}
                    className="font-semibold transition-colors hover:text-orange"
                  >
                    {client.name}
                  </Link>
                ) : (
                  <span className="text-graphite-400">projeto interno</span>
                )}
              </dd>
            </div>
            <div>
              <dt className="label-mono text-graphite-400">slug</dt>
              <dd className="mt-1.5 font-mono text-xs">{project.slug}</dd>
            </div>
            <div>
              <dt className="label-mono text-graphite-400">início / entrega</dt>
              <dd className="mt-1.5">
                {formatDate(project.started_at)} → {formatDate(project.delivered_at)}
              </dd>
            </div>
            <div>
              <dt className="label-mono text-graphite-400">criado em</dt>
              <dd className="mt-1.5">{formatDateTime(project.created_at)}</dd>
            </div>
            <div>
              <dt className="label-mono text-graphite-400">última alteração</dt>
              <dd className="mt-1.5">{formatDateTime(project.updated_at)}</dd>
            </div>
          </dl>
          {project.description && (
            <p className="mt-5 whitespace-pre-wrap border-t border-graphite/10 pt-4 text-sm text-graphite-600">
              {project.description}
            </p>
          )}
        </Panel>
      </div>

      <Panel
        title={`Galeria visual (${images.length})`}
        description="Estas imagens montam o portfólio público do projeto. A capa aparece na home, na listagem e no topo do case."
      >
        <ProjectGalleryManager
          projectId={project.id}
          projectName={project.name}
          images={images.map((image) => ({
            id: image.id,
            path: image.storage_path,
            url: image.url,
            alt: image.alt,
            sort_order: image.sort_order,
          }))}
          coverUrl={project.cover_url}
          ready={galleryReady}
        />
      </Panel>

      <Panel
        title={`Pastas (${folders.length})`}
        description="Organizam os arquivos dentro do projeto. Pastas com arquivos não podem ser excluídas."
      >
        <div className="mb-5">
          <FolderForm
            projectId={project.id}
            folders={folders.map((folder) => ({ id: folder.id, name: folder.name, path: folder.path }))}
          />
        </div>

        {folders.length === 0 ? (
          <Empty
            title="Nenhuma pasta"
            description="Crie pastas para separar rascunhos, entregas finais e materiais de apoio."
          />
        ) : (
          <Table head={["Pasta", "Caminho", "Arquivos", "Criada em", ""]}>
            {folders.map((folder) => (
              <tr
                key={folder.id}
                className="border-b border-graphite/10 transition-colors last:border-0 hover:bg-bone/70"
              >
                <Td className="font-semibold">{folder.name}</Td>
                <Td className="font-mono text-xs text-graphite-500">{folder.path}</Td>
                <Td className="tabular-nums">{folder.file_count}</Td>
                <Td className="hidden whitespace-nowrap text-graphite-500 sm:table-cell">
                  {formatDate(folder.created_at)}
                </Td>
                <Td className="text-right">
                  <DeleteButton
                    path={`/api/admin/folders/${folder.id}`}
                    label="Excluir"
                    message="Excluir pasta vazia?"
                    confirmLabel="Sim, excluir"
                  />
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>

      <Panel
        title={`Arquivos (${files.length})`}
        description="Envie, substitua (nova versão), libere ao cliente ou exclua."
      >
        <div className="mb-6">
          <UploadForm
            projects={[
              {
                id: project.id,
                name: project.name,
                client_name: client?.name ?? null,
              },
            ]}
            folders={folders.map((folder) => ({
              id: folder.id,
              name: folder.name,
              path: folder.path,
            }))}
            presetProjectId={project.id}
          />
        </div>

        {files.length === 0 ? (
          <Empty
            title="Nenhum arquivo neste projeto"
            description="O primeiro envio já aparece aqui com versão, situação e ações."
          />
        ) : (
          <ul className="space-y-4">
            {files.map((file) => (
              <li
                key={file.id}
                className="rounded-3xl border border-graphite/10 bg-white p-5 transition-colors hover:border-orange/40"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{file.name}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <StatusChip value={file.status} />
                      <span className="chip">v{file.current_version}</span>
                      <span className="chip">
                        {file.is_visible_to_client ? "visível ao cliente" : "equipe apenas"}
                      </span>
                      {file.folder_name && <span className="chip">{file.folder_name}</span>}
                      {file.category && <span className="chip">{file.category}</span>}
                    </div>
                    {file.description && (
                      <p className="mt-2 max-w-2xl text-sm text-graphite-500">{file.description}</p>
                    )}
                  </div>
                </div>

                <div className="mt-4 border-t border-graphite/10 pt-4">
                  <FileActions file={file} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
