import Link from "next/link";
import { ClientForm } from "@/components/admin/client-form";
import { DeleteButton } from "@/components/admin/delete-button";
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
import { listClients, UNCONFIGURED_MESSAGE } from "@/lib/data/admin-queries";

export const dynamic = "force-dynamic";

export const metadata = { title: "Clientes" };

type Search = Promise<Record<string, string | string[] | undefined>>;

function first(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

const STATUS_OPTIONS = [
  { value: "active", label: "Ativo" },
  { value: "invited", label: "Convidado" },
  { value: "archived", label: "Arquivado" },
];

export default async function ClientsPage({ searchParams }: { searchParams: Search }) {
  await requireAdmin();

  const params = await searchParams;
  const q = first(params.q);
  const status = first(params.status);

  const result = await listClients({ q, status });

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="clientes"
        title="Clientes"
        description="Contas que acessam a área privada. Arquivar preserva o histórico e retira o acesso."
        actions={<ClientForm />}
      />

      {result.state === "unconfigured" && (
        <Notice tone="warn" title="banco de dados não configurado">
          {UNCONFIGURED_MESSAGE}
        </Notice>
      )}
      {result.state === "error" && <ErrorPanel message={result.message} />}

      {result.state === "ok" && (
        <>
          <FilterForm action="/admin/clientes">
            <FilterInput
              name="q"
              label="Buscar"
              defaultValue={q}
              placeholder="Nome ou e-mail"
            />
            <FilterSelect name="status" label="Situação" value={status} options={STATUS_OPTIONS} />
          </FilterForm>

          <Panel
            title={`${result.data.length} ${result.data.length === 1 ? "cliente" : "clientes"}`}
            description="Clique no nome para abrir o detalhe com projetos, arquivos e histórico."
          >
            {result.data.length === 0 ? (
              <Empty
                title={q || status ? "Nenhum cliente com esses filtros" : "Nenhum cliente ainda"}
                description={
                  q || status
                    ? "Ajuste a busca ou limpe os filtros."
                    : "Cadastre o primeiro cliente para começar a organizar projetos e arquivos."
                }
              />
            ) : (
              <Table head={["Cliente", "Situação", "Projetos", "Criado em", "Ações"]}>
                {result.data.map((client) => (
                  <tr
                    key={client.id}
                    className="border-b border-graphite/10 transition-colors last:border-0 hover:bg-bone/70"
                  >
                    <Td>
                      <Link
                        href={`/admin/clientes/${client.id}`}
                        className="font-semibold transition-colors hover:text-orange"
                      >
                        {client.name}
                      </Link>
                      <p className="mt-0.5 text-xs text-graphite-500">
                        {client.email ?? "sem e-mail cadastrado"}
                      </p>
                    </Td>
                    <Td>
                      <StatusChip value={client.status} />
                    </Td>
                    <Td className="tabular-nums">{client.project_count}</Td>
                    <Td className="hidden whitespace-nowrap text-graphite-500 sm:table-cell">
                      {formatDate(client.created_at)}
                    </Td>
                    <Td>
                      <span className="flex flex-wrap items-center justify-end gap-2">
                        <Link href={`/admin/clientes/${client.id}`} className="chip hover:border-orange hover:text-orange">
                          abrir
                        </Link>
                        <DeleteButton
                          path={`/api/admin/clients/${client.id}`}
                          label="Arquivar"
                          message="Arquivar este cliente?"
                          confirmLabel="Sim, arquivar"
                        />
                      </span>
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
