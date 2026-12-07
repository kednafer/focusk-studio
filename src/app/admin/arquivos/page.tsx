import Link from "next/link";
import { FileActions } from "@/components/admin/file-actions";
import { formatDate, formatBytes } from "@/components/admin/format";
import { FilterForm, FilterInput, FilterSelect } from "@/components/admin/filters";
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
import { MAX_UPLOAD_LABEL } from "@/lib/upload-limits";
import {
  listCategories,
  listFiles,
  listProjectOptions,
  UNCONFIGURED_MESSAGE,
} from "@/lib/data/admin-queries";

export const dynamic = "force-dynamic";

export const metadata = { title: "Arquivos" };

type Search = Promise<Record<string, string | string[] | undefined>>;

function first(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

const STATUS_OPTIONS = [
  { value: "internal", label: "Interno" },
  { value: "pending", label: "Aguardando aprovação" },
  { value: "approved", label: "Aprovado" },
  { value: "released", label: "Liberado" },
];

export default async function FilesPage({ searchParams }: { searchParams: Search }) {
  await requireAdmin();

  const params = await searchParams;
  const q = first(params.q);
  const status = first(params.status);
  const projectId = first(params.project);
  const clientId = first(params.client);

  const [result, projects, categories] = await Promise.all([
    listFiles({ q, status, projectId, clientId }),
    listProjectOptions(),
    listCategories("file"),
  ]);

  const projectList = projects.state === "ok" ? projects.data : [];

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="arquivos"
        title="Arquivos"
        description={`Envie entregas, substitua por uma nova versão, libere ao cliente ou exclua. Qualquer tipo de arquivo, até ${MAX_UPLOAD_LABEL} (sujeito ao limite do projeto Supabase).`}
        actions={
          <Link href="/admin/aprovacoes" className="btn btn-ghost px-5 py-3">
            Aprovações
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
          <section aria-label="Enviar novo arquivo" className="space-y-4">
            <h2 className="text-lg font-extrabold tracking-tight">Enviar arquivo</h2>
            <UploadForm
              projects={projectList}
              categories={categories.state === "ok" ? categories.data.map((entry) => entry.name) : []}
            />
          </section>

          <FilterForm action="/admin/arquivos" keep={{ client: clientId }}>
            <FilterInput name="q" label="Buscar" defaultValue={q} placeholder="Nome ou descrição" />
            <FilterSelect
              name="project"
              label="Projeto"
              value={projectId}
              options={projectList.map((project) => ({
                value: project.id,
                label: project.client_name ? `${project.name} — ${project.client_name}` : project.name,
              }))}
            />
            <FilterSelect name="status" label="Situação" value={status} options={STATUS_OPTIONS} />
          </FilterForm>

          <Panel
            title={`${result.data.length} ${result.data.length === 1 ? "arquivo" : "arquivos"}`}
            description="Use “Gerenciar” na linha para alterar situação, liberar, substituir ou excluir."
          >
            {result.data.length === 0 ? (
              <Empty
                title={
                  q || status || projectId
                    ? "Nenhum arquivo com esses filtros"
                    : "Nenhum arquivo enviado"
                }
                description={
                  q || status || projectId
                    ? "Ajuste a busca ou limpe os filtros."
                    : "Envie o primeiro arquivo a partir do formulário acima."
                }
              />
            ) : (
              <Table head={["Arquivo", "Projeto", "Situação", "Visível", "Tamanho", "Ações"]} minWidth="56rem">
                {result.data.map((file) => (
                  <tr
                    key={file.id}
                    className="border-b border-graphite/10 transition-colors last:border-0 hover:bg-bone/70"
                  >
                    <Td>
                      <span className="font-semibold">{file.name}</span>
                      <p className="mt-0.5 text-xs text-graphite-500">
                        v{file.current_version}
                        {file.folder_name ? ` · ${file.folder_name}` : " · raiz"}
                        {file.category ? ` · ${file.category}` : ""}
                      </p>
                    </Td>
                    <Td className="text-graphite-600">
                      <Link
                        href={`/admin/projetos/${file.project_id}`}
                        className="transition-colors hover:text-orange"
                      >
                        {file.project_name ?? "—"}
                      </Link>
                      {file.client_name && (
                        <p className="mt-0.5 text-xs text-graphite-400">{file.client_name}</p>
                      )}
                    </Td>
                    <Td>
                      <StatusChip value={file.status} />
                    </Td>
                    <Td>
                      <span className="chip">
                        {file.is_visible_to_client ? "sim" : "não"}
                      </span>
                    </Td>
                    <Td className="whitespace-nowrap text-graphite-500">
                      {formatBytes(file.size_bytes)}
                      <p className="mt-0.5 text-xs">{formatDate(file.updated_at)}</p>
                    </Td>
                    <Td>
                      <FileActions file={file} />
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
