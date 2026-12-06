import { NextResponse } from "next/server";
import { audit, ok, serverError } from "@/lib/api";
import { getClientProjects } from "@/lib/data/client-portal";
import { guardClientApi, scopeOrForbidden } from "../_shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/client/projects
 * Lista os projetos DO CLIENTE logado, com contagem de arquivos liberados.
 * Isolamento: filtro explícito de `client_id` + RLS.
 */
export async function GET(request: Request) {
  const guard = await guardClientApi(request, { scope: "projects", limit: 60 });
  if (!guard.ok) return guard.response;

  const scope = scopeOrForbidden(guard.session);
  if (scope instanceof NextResponse) return scope;

  try {
    const result = await getClientProjects(scope);
    if (!result.ok) return serverError(result.message);

    await audit({
      actor: guard.session,
      action: "client_projects_list",
      entityType: "projects",
      summary: "Lista de projetos consultada na área do cliente",
      metadata: { count: result.data.length },
    });

    return ok({ projects: result.data });
  } catch {
    return serverError();
  }
}
