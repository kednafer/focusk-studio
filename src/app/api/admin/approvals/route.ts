import { fail, ok } from "@/lib/api";
import { adminGuard, failUnconfigured } from "@/lib/data/admin-api";
import { listApprovals } from "@/lib/data/admin-queries";

export const dynamic = "force-dynamic";

/** Fila de aprovações com filtro por situação e projeto. */
export async function GET(request: Request) {
  const guard = await adminGuard(request);
  if (!guard.ok) return guard.response;

  const url = new URL(request.url);
  const result = await listApprovals({
    status: url.searchParams.get("status") ?? undefined,
    projectId: url.searchParams.get("project") ?? undefined,
  });

  switch (result.state) {
    case "unconfigured":
      return failUnconfigured();
    case "error":
      return fail(result.message, 500);
    case "missing":
      return fail("Pedido não encontrado.", 404);
    case "ok":
      return ok({ approvals: result.data });
  }
}
