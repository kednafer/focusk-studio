import Link from "next/link";
import { notFound } from "next/navigation";
import { AuditList } from "@/components/admin/audit-list";
import { ClientForm } from "@/components/admin/client-form";
import { DeleteButton } from "@/components/admin/delete-button";
import { formatDate, formatDateTime } from "@/components/admin/format";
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
import { getClientDetail, UNCONFIGURED_MESSAGE } from "@/lib/data/admin-queries";

export const dynamic = "force-dynamic";

export const metadata = { title: "Detalhe do cliente" };

type Params = Promise<{ id: string }>;

export default async function ClientDetailPage({ params }: { params: Params }) {
  await requireAdmin();
  const { id } = await params;

  const result = await getClientDetail(id);

  if (result.state === "missing") notFound();

  if (result.state === "unconfigured") {
    return (
      <div className="space-y-6">
        <PageHeader eyebrow="clientes" title="Cliente" />
        <Notice tone="warn" title="banco de dados não configurado">
          {UNCONFIGURED_MESSAGE}
        </Notice>
        <Link href="/admin/clientes" className="btn btn-ghost px-5 py-3">
          ← Voltar
        </Link>
      </div>
    );
  }

  if (result.state === "error") {
    return (
      <div className="space-y-6">
        <PageHeader eyebrow="clientes" title="Cliente" />
        <ErrorPanel message={result.message} />
        <Link href="/admin/clientes" className="btn btn-ghost px-5 py-3">
          ← Voltar
        </Link>
      </div>
    );
  }

  const { client, projects, files, audit } = result.data;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="cliente"
        title={client.name}
        description={client.email ?? "Sem e-mail cadastrado."}
        actions={
          <>
            <Link href="/admin/clientes" className="btn btn-ghost px-5 py-3">
              ← Clientes
            </Link>
            <ClientForm client={client} />
            <DeleteButton
              path={`/api/admin/clients/${client.id}`}
              label="Arquivar"
              message="Arquivar este cliente?"
              confirmLabel="Sim, arquivar"
            />
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <Panel title="Dados da conta" className="lg:col-span-1">
          <dl className="space-y-4 text-sm">
            <div>
              <dt className="label-mono text-graphite-400">situação</dt>
              <dd className="mt-1.5">
                <StatusChip value={client.status} />
              </dd>
            </div>
            <div>
              <dt className="label-mono text-graphite-400">telefone</dt>
              <dd className="mt-1.5">{client.phone || "—"}</dd>
            </div>
            <div>
              <dt className="label-mono text-graphite-400">slug</dt>
              <dd className="mt-1.5 font-mono text-xs">{client.slug}</dd>
            </div>
            <div>
              <dt className="label-mono text-graphite-400">criado em</dt>
              <dd className="mt-1.5">{formatDate(client.created_at)}</dd>
            </div>
            <div>
              <dt className="label-mono text-graphite-400">última alteração</dt>
              <dd className="mt-1.5">{formatDateTime(client.updated_at)}</dd>
            </div>
            <div>
              <dt className="label-mono text-graphite-400">observações internas</dt>
              <dd className="mt-1.5 whitespace-pre-wrap text-graphite-600">
                {client.notes || "—"}
              </dd>
            </div>
          </dl>
        </Panel>

        <Panel
          title="Histórico"
          description="Ações registradas neste cliente, seus projetos e arquivos."
          className="lg:col-span-2"
        >
          <AuditList rows={audit} />
        </Panel>
      </div>

      <Panel
        title={`Projetos (${projects.length})`}
        actions={
          <Link href="/admin/projetos" className="label-mono text-orange hover:underline">
            gerenciar projetos
          </Link>
        }
      >
        {projects.length === 0 ? (
          <Empty
            title="Nenhum projeto para este cliente"
            description="Crie um projeto e vincule a este cliente."
          />
        ) : (
          <Table head={["Projeto", "Status", "Publicado", "Atualizado", ""]}>
            {projects.map((project) => (
              <tr
                key={project.id}
                className="border-b border-graphite/10 transition-colors last:border-0 hover:bg-bone/70"
              >
                <Td>
                  <Link
                    href={`/admin/projetos/${project.id}`}
                    className="font-semibold transition-colors hover:text-orange"
                  >
                    {project.name}
                  </Link>
                  {project.summary && (
                    <p className="mt-0.5 max-w-md truncate text-xs text-graphite-500">
                      {project.summary}
                    </p>
                  )}
                </Td>
                <Td>
                  <StatusChip value={project.status} />
                </Td>
                <Td>
                  <span className={`chip ${project.published ? "" : "opacity-60"}`}>
                    {project.published ? "publicado" : "rascunho"}
                  </span>
                </Td>
                <Td className="hidden whitespace-nowrap text-graphite-500 sm:table-cell">
                  {formatDate(project.updated_at)}
                </Td>
                <Td className="text-right">
                  <Link href={`/admin/projetos/${project.id}`} className="chip hover:border-orange hover:text-orange">
                    abrir
                  </Link>
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>

      <Panel
        title={`Arquivos (${files.length})`}
        description="Somente os 200 mais recentes."
        actions={
          <Link
            href={`/admin/arquivos?client=${client.id}`}
            className="label-mono text-orange hover:underline"
          >
            abrir na área de arquivos
          </Link>
        }
      >
        {files.length === 0 ? (
          <Empty
            title="Nenhum arquivo enviado"
            description="Os arquivos enviados para os projetos deste cliente aparecem aqui."
          />
        ) : (
          <Table head={["Arquivo", "Projeto", "Situação", "Visível", "Enviado em"]}>
            {files.map((file) => (
              <tr
                key={file.id}
                className="border-b border-graphite/10 transition-colors last:border-0 hover:bg-bone/70"
              >
                <Td>
                  <span className="font-semibold">{file.name}</span>
                  <p className="mt-0.5 text-xs text-graphite-500">v{file.current_version}</p>
                </Td>
                <Td className="text-graphite-600">
                  <Link
                    href={`/admin/projetos/${file.project_id}`}
                    className="transition-colors hover:text-orange"
                  >
                    {file.project_name ?? "—"}
                  </Link>
                </Td>
                <Td>
                  <StatusChip value={file.status} />
                </Td>
                <Td>
                  <span className="chip">{file.is_visible_to_client ? "sim" : "não"}</span>
                </Td>
                <Td className="hidden whitespace-nowrap text-graphite-500 sm:table-cell">
                  {formatDate(file.created_at)}
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
    </div>
  );
}
