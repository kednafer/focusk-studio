import { fail, ok } from "@/lib/api";
import { adminGuard, failUnconfigured } from "@/lib/data/admin-api";
import { listAudit } from "@/lib/data/admin-queries";

export const dynamic = "force-dynamic";

/** Histórico de auditoria com filtros e paginação. */
export async function GET(request: Request) {
  const guard = await adminGuard(request);
  if (!guard.ok) return guard.response;

  const url = new URL(request.url);
  const rawPage = Number(url.searchParams.get("page") ?? "1");

  const result = await listAudit({
    q: url.searchParams.get("q") ?? undefined,
    action: url.searchParams.get("action") ?? undefined,
    entityType: url.searchParams.get("entity") ?? undefined,
    actor: url.searchParams.get("actor") ?? undefined,
    from: url.searchParams.get("from") ?? undefined,
    to: url.searchParams.get("to") ?? undefined,
    page: Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1,
  });

  switch (result.state) {
    case "unconfigured":
      return failUnconfigured();
    case "error":
      return fail(result.message, 500);
    case "missing":
      return fail("Registro não encontrado.", 404);
    case "ok":
      return ok({ audit: result.data });
  }
}
