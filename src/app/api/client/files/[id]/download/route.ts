import { NextResponse } from "next/server";
import { z } from "zod";
import { audit, fail, log, ok } from "@/lib/api";
import { supabaseServer } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { forbiddenResource, guardClientApi, scopeOrForbidden } from "../../../_shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Duração curta do link assinado — 5 minutos. */
const SIGNED_URL_TTL_SECONDS = 300;

const paramsSchema = z.object({
  id: z.uuid("Identificador de arquivo inválido."),
});

type FileRow = {
  id: string;
  client_id: string | null;
  is_visible_to_client: boolean;
  status: string;
  storage_bucket: string;
  storage_path: string;
  name: string;
  mime_type: string | null;
};

/**
 * GET /api/client/files/[id]/download
 *
 * Emite uma URL ASSINADA de curta duração (300s) após confirmar no banco que:
 *   - o arquivo pertence ao `client_id` do usuário logado;
 *   - `is_visible_to_client = true`;
 *   - `status in ('approved','released')`.
 *
 * A chave service_role nunca sai do servidor: só a URL assinada é devolvida.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await guardClientApi(request, { scope: "download", limit: 30, windowMs: 60_000 });
  if (!guard.ok) return guard.response;

  const scope = scopeOrForbidden(guard.session);
  if (scope instanceof NextResponse) return scope;

  const { id } = await params;
  const parsedId = paramsSchema.safeParse({ id });
  if (!parsedId.success) return forbiddenResource();

  try {
    const supabase = await supabaseServer();
    const { data, error } = await supabase
      .from("files")
      .select(
        "id, client_id, is_visible_to_client, status, storage_bucket, storage_path, name, mime_type",
      )
      .eq("id", parsedId.data.id)
      .eq("client_id", scope.clientId)
      .maybeSingle();

    if (error) {
      log.error("client.download.lookup_failed", { error: error.message });
      return fail("Não foi possível consultar o arquivo agora.", 500);
    }

    // "não existe" e "não é seu" respondem igual: 403 sem vazar existência.
    if (!data) return forbiddenResource();

    const file = data as FileRow;

    if (!file.is_visible_to_client) return forbiddenResource();
    if (file.status !== "approved" && file.status !== "released") return forbiddenResource();

    let signedUrl: string;
    try {
      const admin = supabaseAdmin();
      // `download` força Content-Disposition: attachment. Assim qualquer tipo
      // (HTML, SVG, executável…) é baixado como arquivo, nunca renderizado.
      const { data: signed, error: signError } = await admin.storage
        .from(file.storage_bucket)
        .createSignedUrl(file.storage_path, SIGNED_URL_TTL_SECONDS, {
          download: file.name,
        });

      if (signError || !signed?.signedUrl) {
        log.warn("client.download.sign_failed", { error: signError?.message ?? "sem URL" });
        return fail("Não foi possível gerar o link de download agora. Tente novamente.", 500);
      }
      signedUrl = signed.signedUrl;
    } catch (err) {
      const message = err instanceof Error ? err.message : "";
      const missingKey = /SERVICE_ROLE/i.test(message);
      log.error("client.download.admin_unavailable", { error: message || "unknown" });
      return fail(
        missingKey
          ? "Download indisponível: o servidor está sem SUPABASE_SERVICE_ROLE_KEY, necessária para emitir links assinados."
          : "Download indisponível no momento. Tente novamente em instantes.",
        503,
      );
    }

    await audit({
      actor: guard.session,
      action: "client_download",
      entityType: "files",
      entityId: file.id,
      summary: `Download solicitado: ${file.name}`,
      metadata: {
        bucket: file.storage_bucket,
        status: file.status,
        expiresInSeconds: SIGNED_URL_TTL_SECONDS,
      },
    });

    log.info("client.download.issued", { fileId: file.id, status: file.status });

    return ok({
      url: signedUrl,
      expiresInSeconds: SIGNED_URL_TTL_SECONDS,
      fileName: file.name,
      mimeType: file.mime_type,
    });
  } catch (err) {
    log.error("client.download.exception", {
      error: err instanceof Error ? err.message : "unknown",
    });
    return fail("Erro interno ao emitir o link de download.", 500);
  }
}
