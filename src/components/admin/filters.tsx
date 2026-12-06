import Link from "next/link";
import type { ReactNode } from "react";

/* ---------------------------------------------------------------------------
   Filtros — formulário GET puro (funciona sem JavaScript)
   ------------------------------------------------------------------------- */

export function FilterForm({
  action,
  keep = {},
  children,
}: {
  action: string;
  /** Parâmetros preservados que não estão entre os campos visíveis. */
  keep?: Record<string, string>;
  children: ReactNode;
}) {
  return (
    <form
      method="get"
      action={action}
      className="flex flex-wrap items-end gap-3 rounded-3xl border border-graphite/10 bg-white p-4 sm:p-5"
    >
      {Object.entries(keep).map(([name, value]) =>
        value ? <input key={name} type="hidden" name={name} value={value} /> : null,
      )}
      {children}
      <button type="submit" className="btn btn-primary px-5 py-3">
        Filtrar
      </button>
      <Link
        href={action}
        className="label-mono py-3 text-graphite-400 transition-colors hover:text-orange"
      >
        limpar
      </Link>
    </form>
  );
}

export function FilterInput({
  name,
  label,
  defaultValue = "",
  placeholder,
  type = "text",
  className = "",
}: {
  name: string;
  label: string;
  defaultValue?: string;
  placeholder?: string;
  type?: string;
  className?: string;
}) {
  return (
    <div className={`min-w-[11rem] flex-1 ${className}`}>
      <label htmlFor={`filtro-${name}`} className="label-mono mb-2 block text-graphite-500">
        {label}
      </label>
      <input
        id={`filtro-${name}`}
        name={name}
        type={type}
        defaultValue={defaultValue}
        placeholder={placeholder}
        className="field"
      />
    </div>
  );
}

export function FilterSelect({
  name,
  label,
  value = "",
  options,
  className = "",
}: {
  name: string;
  label: string;
  value?: string;
  options: Array<{ value: string; label: string }>;
  className?: string;
}) {
  return (
    <div className={`min-w-[11rem] flex-1 ${className}`}>
      <label htmlFor={`filtro-${name}`} className="label-mono mb-2 block text-graphite-500">
        {label}
      </label>
      <select id={`filtro-${name}`} name={name} defaultValue={value} className="field">
        <option value="">Todos</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

/* ---------------------------------------------------------------------------
   Paginação
   ------------------------------------------------------------------------- */

export function Pagination({
  page,
  pages,
  basePath,
  params = {},
}: {
  page: number;
  pages: number;
  basePath: string;
  params?: Record<string, string | undefined>;
}) {
  if (pages <= 1) return null;

  const href = (target: number) => {
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (value) search.set(key, value);
    }
    if (target > 1) search.set("page", String(target));
    else search.delete("page");
    const query = search.toString();
    return query ? `${basePath}?${query}` : basePath;
  };

  const linkClass =
    "label-mono rounded-full border border-graphite/20 bg-white px-4 py-2.5 transition-colors hover:border-orange hover:text-orange";
  const mutedClass =
    "label-mono cursor-not-allowed rounded-full border border-graphite/10 bg-bone px-4 py-2.5 text-graphite-300";

  return (
    <nav aria-label="Paginação" className="mt-5 flex flex-wrap items-center justify-between gap-3">
      {page > 1 ? (
        <Link href={href(page - 1)} className={linkClass}>
          ← Anterior
        </Link>
      ) : (
        <span className={mutedClass} aria-disabled="true">
          ← Anterior
        </span>
      )}

      <span className="label-mono text-graphite-400">
        página {page} de {pages}
      </span>

      {page < pages ? (
        <Link href={href(page + 1)} className={linkClass}>
          Próxima →
        </Link>
      ) : (
        <span className={mutedClass} aria-disabled="true">
          Próxima →
        </span>
      )}
    </nav>
  );
}
