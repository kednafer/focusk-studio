import { NextResponse } from "next/server";
import { z } from "zod";
import { fail, ok, parseBody, audit, serverError } from "@/lib/api";
import { getClientFiles } from "@/lib/data/client-portal";
import { guardClientApi, scopeOrForbidden } from "../_shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const querySchema = z.object({
  projectId: z.uuid("projectId inválido.").optional(),
  folderId: z.uuid("folderId inválido.").optional(),
  category: z.string().trim().min(1).max(120).optional(),
  q: z.string().trim().min(1).max(200).optional(),
  limit: z
    .string()
    .regex(/^\d{1,3}$/, "limit inválido.")
    .optional(),
});

/**
 * GET /api/client/files?projectId=&folderId=&category=&q=&limit=
 * Arquivos liberados do cliente (`is_visible_to_client` + status aprovado/liberado).
 */
export async function GET(request: Request) {
  const guard = await guardClientApi(request, { scope: "files", limit: 90 });
  if (!guard.ok) return guard.response;

  const scope = scopeOrForbidden(guard.session);
  if (scope instanceof NextResponse) return scope;

  const raw = Object.fromEntries(new URL(request.url).searchParams.entries());
  const parsed = parseBody(querySchema, raw);
  if (!parsed) return fail("Revise os parâmetros de filtro e tente novamente.", 422);

  try {
    const result = await getClientFiles(scope, {
      projectId: parsed.projectId ?? null,
      folderId: parsed.folderId ?? null,
      category: parsed.category ?? null,
      q: parsed.q ?? null,
      limit: parsed.limit ? Number(parsed.limit) : 200,
    });

    if (!result.ok) return serverError(result.message);

    await audit({
      actor: guard.session,
      action: "client_files_list",
      entityType: "files",
      summary: "Lista de arquivos consultada na área do cliente",
      metadata: {
        total: result.data.length,
        projectId: parsed.projectId ?? null,
        folderId: parsed.folderId ?? null,
        category: parsed.category ?? null,
        hasSearch: Boolean(parsed.q),
      },
    });

    return ok({ files: result.data, total: result.data.length });
  } catch {
    return serverError();
  }
}
