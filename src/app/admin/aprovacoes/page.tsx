import Link from "next/link";
import { ApprovalActions } from "@/components/admin/approval-actions";
import { formatDate } from "@/components/admin/format";
import { FilterForm, FilterSelect } from "@/components/admin/filters";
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
import { listApprovals, UNCONFIGURED_MESSAGE } from "@/lib/data/admin-queries";

export const dynamic = "force-dynamic";

export const metadata = { title: "Aprovações" };

type Search = Promise<Record<string, string | string[] | undefined>>;

function first(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

const STATUS_OPTIONS = [
  { value: "pending", label: "Pendente" },
  { value: "approved", label: "Aprovado" },
  { value: "changes_requested", label: "Ajustes solicitados" },
];

export default async function ApprovalsPage({ searchParams }: { searchParams: Search }) {
  await requireAdmin();

  const params = await searchParams;
  const status = first(params.status);

  const result = await listApprovals({ status });

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="aprovações"
        title="Aprovações"
        description="Decisões sobre arquivos liberados ao cliente. A aprovação registra data e responsável."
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
          <FilterForm action="/admin/aprovacoes">
            <FilterSelect
              name="status"
              label="Situação"
              value={status}
              options={STATUS_OPTIONS}
            />
          </FilterForm>

          <Panel
            title={`${result.data.length} ${result.data.length === 1 ? "pedido" : "pedidos"}`}
            description="Aprovar ou rejeitar é definitivo para a versão atual do arquivo."
          >
            {result.data.length === 0 ? (
              <Empty
                title={status ? "Nenhum pedido com esse filtro" : "Nenhum pedido de aprovação"}
                description={
                  status
                    ? "Ajuste o filtro para ver outros pedidos."
                    : "Quando um arquivo visível ao cliente receber nova versão, o pedido aparece aqui."
                }
              />
            ) : (
              <Table
                head={["Arquivo", "Projeto", "Cliente", "Situação", "Criado em", "Ações"]}
                minWidth="64rem"
              >
                {result.data.map((approval) => (
                  <tr
                    key={approval.id}
                    className="border-b border-graphite/10 transition-colors last:border-0 hover:bg-bone/70"
                  >
                    <Td>
                      <span className="font-semibold">{approval.file_name ?? "Arquivo"}</span>
                      <p className="mt-0.5 text-xs text-graphite-500">
                        {approval.current_version ? `versão ${approval.current_version}` : "versão atual"}
                        {approval.comment ? ` · ${approval.comment}` : ""}
                      </p>
                    </Td>
                    <Td className="text-graphite-600">
                      <Link
                        href={`/admin/projetos/${approval.project_id}`}
                        className="transition-colors hover:text-orange"
                      >
                        {approval.project_name ?? "—"}
                      </Link>
                    </Td>
                    <Td className="text-graphite-600">
                      {approval.client_name ?? "sistema"}
                    </Td>
                    <Td>
                      <StatusChip value={approval.status} />
                    </Td>
                    <Td className="hidden whitespace-nowrap text-graphite-500 sm:table-cell">
                      {formatDate(approval.created_at)}
                    </Td>
                    <Td>
                      <ApprovalActions approval={approval} />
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
