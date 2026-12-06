import type { AuditRow } from "@/lib/data/admin-queries";
import { formatDateTime } from "./format";
import { Empty } from "./ui";

/** Histórico de ações (auditoria) — data, responsável e resultado. */
export function AuditList({
  rows,
  emptyTitle = "Nenhuma ação registrada",
  emptyDescription = "Toda alteração feita no painel aparece aqui.",
  limit,
}: {
  rows: AuditRow[];
  emptyTitle?: string;
  emptyDescription?: string;
  limit?: number;
}) {
  const visible = limit ? rows.slice(0, limit) : rows;

  if (visible.length === 0) {
    return <Empty title={emptyTitle} description={emptyDescription} />;
  }

  return (
    <ul className="divide-y divide-graphite/10">
      {visible.map((row) => (
        <li
          key={row.id}
          className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3"
        >
          <div className="min-w-0">
            <p className="text-sm font-semibold">{row.summary || row.action}</p>
            <p className="label-mono mt-1 text-graphite-400">
              {row.action} · {row.entity_type}
              {row.entity_id ? ` · ${row.entity_id.slice(0, 8)}` : ""}
            </p>
          </div>
          <div className="shrink-0 text-right">
            <p className="text-xs text-graphite-600">
              {row.actor_name || row.actor_email || "sistema"}
            </p>
            <p className="label-mono mt-1 text-graphite-400">
              {formatDateTime(row.created_at)}
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
}
