"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

export type FilterOption = { id: string; label: string };
export type FolderOption = FilterOption & { projectId: string };

export type ActiveFilters = {
  projectId?: string;
  folderId?: string;
  category?: string;
  q?: string;
};

/**
 * Filtros da lista de arquivos: projeto, pasta, categoria e busca.
 * Os filtros viram query string (URL compartilhável e voltar/avançar funciona).
 */
export function FileFilters({
  projects,
  folders,
  categories,
  current,
  total,
}: {
  projects: FilterOption[];
  folders: FolderOption[];
  categories: string[];
  current: ActiveFilters;
  total: number;
}) {
  const router = useRouter();
  const [term, setTerm] = useState(current.q ?? "");

  const visibleFolders = current.projectId
    ? folders.filter((folder) => folder.projectId === current.projectId)
    : folders;

  function push(next: ActiveFilters) {
    const params = new URLSearchParams();
    if (next.projectId) params.set("projectId", next.projectId);
    if (next.folderId) params.set("folderId", next.folderId);
    if (next.category) params.set("category", next.category);
    if (next.q) params.set("q", next.q);
    const query = params.toString();
    router.push(query ? `/cliente/arquivos?${query}` : "/cliente/arquivos");
  }

  function onSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    push({ ...current, q: term.trim() || undefined });
  }

  const hasFilters = Boolean(
    current.projectId || current.folderId || current.category || current.q,
  );

  return (
    <div className="rounded-[var(--radius-card)] border border-graphite/10 bg-white p-5 md:p-6">
      <form onSubmit={onSearch} className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <label className="block">
          <span className="label-mono mb-2 block text-graphite-500">Projeto</span>
          <select
            className="field"
            value={current.projectId ?? ""}
            onChange={(event) =>
              push({
                ...current,
                projectId: event.target.value || undefined,
                folderId: undefined,
              })
            }
          >
            <option value="">Todos os projetos</option>
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.label}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="label-mono mb-2 block text-graphite-500">Pasta</span>
          <select
            className="field disabled:cursor-not-allowed disabled:opacity-60"
            value={current.folderId ?? ""}
            disabled={projects.length === 0}
            onChange={(event) =>
              push({ ...current, folderId: event.target.value || undefined })
            }
          >
            <option value="">Todas as pastas</option>
            {visibleFolders.map((folder) => (
              <option key={folder.id} value={folder.id}>
                {folder.label}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="label-mono mb-2 block text-graphite-500">Categoria</span>
          <select
            className="field"
            value={current.category ?? ""}
            onChange={(event) =>
              push({ ...current, category: event.target.value || undefined })
            }
          >
            <option value="">Todas as categorias</option>
            {categories.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="label-mono mb-2 block text-graphite-500">Buscar</span>
          <span className="flex gap-2">
            <input
              type="search"
              className="field"
              value={term}
              onChange={(event) => setTerm(event.target.value)}
              placeholder="nome do arquivo…"
              maxLength={200}
            />
            <button type="submit" className="btn btn-primary shrink-0 px-5">
              Ir
            </button>
          </span>
        </label>
      </form>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-graphite/10 pt-4">
        <p role="status" aria-live="polite" className="label-mono text-graphite-500">
          {total} {total === 1 ? "arquivo encontrado" : "arquivos encontrados"}
        </p>
        {hasFilters && (
          <button
            type="button"
            onClick={() => {
              setTerm("");
              push({});
            }}
            className="label-mono text-orange-600 underline-offset-4 transition-colors hover:text-graphite hover:underline"
          >
            limpar filtros
          </button>
        )}
      </div>
    </div>
  );
}
