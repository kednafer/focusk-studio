import Link from "next/link";
import { ProjectForm } from "@/components/admin/project-form";
import { PublishToggle } from "@/components/admin/publish-toggle";
import { formatDate } from "@/components/admin/format";
import { FilterForm, FilterInput, FilterSelect } from "@/components/admin/filters";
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
  listCategories,
  listClientOptions,
  listProjects,
  UNCONFIGURED_MESSAGE,
} from "@/lib/data/admin-queries";

export const dynamic = "force-dynamic";

export const metadata = { title: "Projetos" };

type Search = Promise<Record<string, string | string[] | undefined>>;

function first(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

const STATUS_OPTIONS = [
  { value: "planning", label: "Planejamento" },
  { value: "in_progress", label: "Em andamento" },
  { value: "review", label: "Em revisão" },
  { value: "delivered", label: "Entregue" },
  { value: "archived", label: "Arquivado" },
];

export default async function ProjectsPage({ searchParams }: { searchParams: Search }) {
  await requireAdmin();

  const params = await searchParams;
  const q = first(params.q);
  const status = first(params.status);
  const clientId = first(params.client);
  const published = first(params.published);

  const [result, clients, categories] = await Promise.all([
    listProjects({ q, status, clientId, published }),
    listClientOptions(),
    listCategories("project"),
  ]);

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="projetos"
        title="Projetos"
        description="Crie, edite, publique no portfólio e organize pastas e arquivos de cada projeto."
        actions={
          <Link href="/admin/arquivos" className="btn btn-ghost px-5 py-3">
            Arquivos
          </Link>
        }
      />

      {result.state === "unconfigured" && (
        <Notice tone="warn" title="banco de dados não configurado">
          {UNCONFIGURED_MESSAGE}
        </Notice>
      )}
      {result.state === "error" && <ErrorPanel message={result.message} />}

      {result.state === "ok" && (
        <>
          <div className="flex flex-wrap items-start gap-4">
            <div className="min-w-[20rem] flex-1">
              <ProjectForm
                clients={clients.state === "ok" ? clients.data : []}
                categories={categories.state === "ok" ? categories.data.map((c) => c.name) : []}
              />
            </div>
          </div>

          <FilterForm action="/admin/projetos" keep={{ client: clientId, published }}>
            <FilterInput name="q" label="Buscar" defaultValue={q} placeholder="Nome ou resumo" />
            <FilterSelect name="status" label="Status" value={status} options={STATUS_OPTIONS} />
            <FilterSelect
              name="client"
              label="Cliente"
              value={clientId}
              options={
                clients.state === "ok"
                  ? clients.data.map((client) => ({ value: client.id, label: client.name }))
                  : []
              }
            />
            <FilterSelect
              name="published"
              label="Publicação"
              value={published}
              options={[
                { value: "true", label: "Publicados" },
                { value: "false", label: "Rascunhos" },
              ]}
            />
          </FilterForm>

          <Panel
            title={`${result.data.length} ${result.data.length === 1 ? "projeto" : "projetos"}`}
            description="A publicação é aplicada assim que o botão é acionado."
          >
            {result.data.length === 0 ? (
              <Empty
                title={q || status || clientId ? "Nenhum projeto com esses filtros" : "Nenhum projeto ainda"}
                description={
                  q || status || clientId
                    ? "Ajuste a busca ou limpe os filtros."
                    : "Crie o primeiro projeto para organizar entregas e aprovações."
                }
              />
            ) : (
              <Table head={["Projeto", "Cliente", "Status", "Portfólio", "Atualizado", ""]}>
                {result.data.map((project) => (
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
                        <p className="mt-0.5 max-w-xs truncate text-xs text-graphite-500">
                          {project.summary}
                        </p>
                      )}
                    </Td>
                    <Td className="text-graphite-600">
                      {project.client_id ? (
                        <Link
                          href={`/admin/clientes/${project.client_id}`}
                          className="transition-colors hover:text-orange"
                        >
                          {project.client_name ?? "—"}
                        </Link>
                      ) : (
                        <span className="text-graphite-400">interno</span>
                      )}
                    </Td>
                    <Td>
                      <StatusChip value={project.status} />
                    </Td>
                    <Td>
                      <PublishToggle projectId={project.id} published={project.published} />
                    </Td>
                    <Td className="hidden whitespace-nowrap text-graphite-500 sm:table-cell">
                      {formatDate(project.updated_at)}
                    </Td>
                    <Td className="text-right">
                      <Link
                        href={`/admin/projetos/${project.id}`}
                        className="chip hover:border-orange hover:text-orange"
                      >
                        abrir
                      </Link>
                    </Td>
                  </tr>
                ))}
              </Table>
            )}
          </Panel>
        </>
      )}
    </div>
  );
}
