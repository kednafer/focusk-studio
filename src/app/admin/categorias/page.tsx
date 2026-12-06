import { CategoryForm } from "@/components/admin/category-form";
import { DeleteButton } from "@/components/admin/delete-button";
import { formatDate } from "@/components/admin/format";
import {
  Empty,
  ErrorPanel,
  Notice,
  PageHeader,
  Panel,
  Table,
  Td,
} from "@/components/admin/ui";
import { requireAdmin } from "@/lib/auth";
import {
  listCategories,
  listClientOptions,
  UNCONFIGURED_MESSAGE,
} from "@/lib/data/admin-queries";
import type { Category } from "@/lib/types";

export const dynamic = "force-dynamic";

export const metadata = { title: "Categorias" };

function CategoryTable({
  categories,
  clients,
  kind,
}: {
  categories: Category[];
  clients: Array<{ id: string; name: string }>;
  kind: "project" | "file";
}) {
  const clientName = (id: string | null) =>
    id ? (clients.find((client) => client.id === id)?.name ?? "cliente removido") : "global";

  if (categories.length === 0) {
    return (
      <Empty
        title={kind === "project" ? "Nenhuma categoria de projeto" : "Nenhuma categoria de arquivo"}
        description="Categorias ajudam a organizar a listagem na área do cliente."
      />
    );
  }

  return (
    <Table head={["Nome", "Escopo", "Cor", "Ordem", "Criada em", "Ações"]}>
      {categories.map((category) => (
        <tr
          key={category.id}
          className="border-b border-graphite/10 transition-colors last:border-0 hover:bg-bone/70"
        >
          <Td className="font-semibold">{category.name}</Td>
          <Td className="text-graphite-600">{clientName(category.client_id)}</Td>
          <Td>
            <span className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="inline-block h-4 w-4 rounded-full border border-graphite/15"
                style={{ backgroundColor: category.color ?? "#F94B20" }}
              />
              <span className="font-mono text-xs text-graphite-500">
                {category.color ?? "—"}
              </span>
            </span>
          </Td>
          <Td className="tabular-nums">{category.sort_order}</Td>
          <Td className="hidden whitespace-nowrap text-graphite-500 sm:table-cell">
            {formatDate(category.created_at)}
          </Td>
          <Td>
            <span className="flex flex-wrap items-center justify-end gap-2">
              <CategoryForm category={category} clients={clients} />
              <DeleteButton
                path={`/api/admin/categories/${category.id}`}
                label="Excluir"
                message="Excluir esta categoria?"
                confirmLabel="Sim, excluir"
              />
            </span>
          </Td>
        </tr>
      ))}
    </Table>
  );
}

export default async function CategoriesPage() {
  await requireAdmin();

  const [categories, clients] = await Promise.all([
    listCategories(),
    listClientOptions(),
  ]);

  if (categories.state === "unconfigured") {
    return (
      <div className="space-y-6">
        <PageHeader eyebrow="categorias" title="Categorias" />
        <Notice tone="warn" title="banco de dados não configurado">
          {UNCONFIGURED_MESSAGE}
        </Notice>
      </div>
    );
  }

  if (categories.state === "error") {
    return (
      <div className="space-y-6">
        <PageHeader eyebrow="categorias" title="Categorias" />
        <ErrorPanel message={categories.message} />
      </div>
    );
  }

  // "missing"/"unconfigured" já tratados acima; este guarda restante existe
  // para o narrowing do TypeScript (state === "ok" abaixo).
  if (categories.state !== "ok") {
    return (
      <div className="space-y-6">
        <PageHeader eyebrow="categorias" title="Categorias" />
        <Empty
          title="Categorias não encontradas"
          description="Nenhuma categoria foi retornada pelo banco neste momento."
        />
      </div>
    );
  }

  const clientList = clients.state === "ok" ? clients.data : [];
  const projectCategories = categories.data.filter((entry) => entry.kind === "project");
  const fileCategories = categories.data.filter((entry) => entry.kind === "file");

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="categorias"
        title="Categorias"
        description="Organizam projetos e arquivos. Categorias globais aparecem para todos os clientes."
        actions={<CategoryForm clients={clientList} />}
      />

      <div className="grid gap-6 xl:grid-cols-2">
        <Panel
          title="Categorias de projeto"
          description={`${projectCategories.length} registrada(s).`}
        >
          <CategoryTable categories={projectCategories} clients={clientList} kind="project" />
        </Panel>

        <Panel title="Categorias de arquivo" description={`${fileCategories.length} registrada(s).`}>
          <CategoryTable categories={fileCategories} clients={clientList} kind="file" />
        </Panel>
      </div>
    </div>
  );
}
