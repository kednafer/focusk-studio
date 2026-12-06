import { fail, ok } from "@/lib/api";
import { adminGuard, failUnconfigured } from "@/lib/data/admin-api";
import { getAdminStats } from "@/lib/data/admin-queries";

export const dynamic = "force-dynamic";

/** Indicadores reais do painel (nenhum número é simulado). */
export async function GET(request: Request) {
  const guard = await adminGuard(request);
  if (!guard.ok) return guard.response;

  const result = await getAdminStats();

  switch (result.state) {
    case "unconfigured":
      return failUnconfigured();
    case "error":
      return fail(result.message, 500);
    case "missing":
      return fail("Indicadores indisponíveis.", 404);
    case "ok":
      return ok({ stats: result.data });
  }
}
