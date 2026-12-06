import { AuditList } from "@/components/admin/audit-list";
import { FilterForm, FilterInput, FilterSelect } from "@/components/admin/filters";
import {
  ErrorPanel,
  Notice,
  PageHeader,
  Panel,
} from "@/components/admin/ui";
import { requireAdmin } from "@/lib/auth";
import { listAudit, UNCONFIGURED_MESSAGE } from "@/lib/data/admin-queries";

export const dynamic = "force-dynamic";

export const metadata = { title: "Auditoria" };

type Search = Promise<Record<string, string | string[] | undefined>>;

function first(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

const ACTION_OPTIONS = [
  { value: "create", label: "Criação" },
  { value: "update", label: "Atualização" },
  { value: "delete", label: "Exclusão" },
  { value: "archive", label: "Arquivamento" },
  { value: "publish", label: "Publicação" },
  { value: "upload", label: "Upload" },
  { value: "approve", label: "Aprovação" },
  { value: "reject", label: "Rejeição" },
  { value: "release", label: "Liberação" },
  { value: "login", label: "Acesso" },
];

export default async function AuditPage({ searchParams }: { searchParams: Search }) {
  await requireAdmin();

  const params = await searchParams;
  const q = first(params.q);
  const action = first(params.action);
  const entityType = first(params.entity);

  const result = await listAudit({ q, action, entityType });

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="auditoria"
        title="Auditoria"
        description="Registro cronológico de toda alteração feita no painel: data, responsável, ação e resultado."
      />

      {result.state === "unconfigured" && (
        <Notice tone="warn" title="banco de dados não configurado">
          {UNCONFIGURED_MESSAGE}
        </Notice>
      )}
      {result.state === "error" && <ErrorPanel message={result.message} />}

      {result.state === "ok" && (
        <>
          <FilterForm action="/admin/auditoria">
            <FilterInput
              name="q"
              label="Buscar"
              defaultValue={q}
              placeholder="Resumo ou identificador"
            />
            <FilterSelect name="action" label="Ação" value={action} options={ACTION_OPTIONS} />
            <FilterInput
              name="entity"
              label="Entidade"
              defaultValue={entityType}
              placeholder="client, project, file…"
            />
          </FilterForm>

          <Panel
            title={`${result.data.total} ${result.data.total === 1 ? "registro" : "registros"}`}
            description={`Página ${result.data.page} de ${result.data.pages} · os registros mais recentes aparecem primeiro.`}
          >
            <AuditList
              rows={result.data.rows}
              emptyTitle="Nenhum registro com esses filtros"
              emptyDescription="Ajuste a busca ou limpe os filtros para ver mais ações."
            />
          </Panel>
        </>
      )}
    </div>
  );
}
