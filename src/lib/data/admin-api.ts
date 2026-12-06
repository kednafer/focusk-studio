import "server-only";
import type { NextResponse } from "next/server";
import type { ZodType } from "zod";
import { z } from "zod";
import { clientIp, fail, log, rateLimit, serverError, zodMessage } from "@/lib/api";
import { requireAdminApi, type SessionUser } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/data/portfolio";
import { supabaseServer } from "@/lib/supabase/server";

/** Tipo do cliente Supabase usado nas rotas administrativas. */
export type AdminRouteDb = Awaited<ReturnType<typeof supabaseServer>>;

export const DB_NOT_CONFIGURED_MESSAGE =
  "Banco de dados não configurado. Preencha as variáveis do Supabase (.env.example) antes de usar o painel.";

/* ---------------------------------------------------------------------------
   Guardas de rota
   ------------------------------------------------------------------------- */

export type GuardResult =
  | { ok: true; session: SessionUser }
  | { ok: false; response: NextResponse };

/**
 * Autorização + limite de requisições. A ordem importa: primeiro papel
 * (nunca devolver 429 para quem nem deveria acessar), depois cota.
 */
export async function adminGuard(request: Request): Promise<GuardResult> {
  const auth = await requireAdminApi();
  if (!auth.ok) return { ok: false, response: fail(auth.message, auth.status) };

  const limit = rateLimit(`admin:${auth.session.id}:${clientIp(request)}`, 90, 60_000);
  if (!limit.allowed) {
    return {
      ok: false,
      response: fail(
        `Muitas requisições. Tente novamente em ${limit.retryAfterSec}s.`,
        429,
        { retryAfter: limit.retryAfterSec },
      ),
    };
  }

  return { ok: true, session: auth.session };
}

export type DbResult =
  | { ok: true; db: AdminRouteDb }
  | { ok: false; response: NextResponse };

/**
 * Cliente de banco para as rotas. Usa o cliente de sessão (RLS aplicada);
 * sem Supabase configurado responde 503 com mensagem honesta.
 */
export async function dbGuard(): Promise<DbResult> {
  if (!isSupabaseConfigured()) {
    return { ok: false, response: fail(DB_NOT_CONFIGURED_MESSAGE, 503) };
  }
  try {
    return { ok: true, db: await supabaseServer() };
  } catch {
    return { ok: false, response: fail("Banco de dados indisponível no momento.", 503) };
  }
}

/* ---------------------------------------------------------------------------
   Entrada
   ------------------------------------------------------------------------- */

export async function readJson(
  request: Request,
): Promise<{ ok: true; body: unknown } | { ok: false; response: NextResponse }> {
  try {
    return { ok: true, body: await request.json() };
  } catch {
    return { ok: false, response: fail("Corpo da requisição inválido.", 400) };
  }
}

export function validate<T>(
  schema: ZodType<T>,
  body: unknown,
): { ok: true; data: T } | { ok: false; response: NextResponse } {
  const parsed = schema.safeParse(body);
  if (!parsed.success) return { ok: false, response: fail(zodMessage(parsed.error), 422) };
  return { ok: true, data: parsed.data };
}

export async function readId(
  params: Promise<{ id: string }>,
): Promise<{ ok: true; id: string } | { ok: false; response: NextResponse }> {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) {
    return { ok: false, response: fail("Identificador inválido.", 400) };
  }
  return { ok: true, id };
}

export function notFound(entity: string): NextResponse {
  return fail(`${entity} não encontrado.`, 404);
}

export function conflict(message: string): NextResponse {
  return fail(message, 409);
}

/** Resposta honesta quando o Supabase não está configurado no ambiente. */
export function failUnconfigured(): NextResponse {
  return fail(DB_NOT_CONFIGURED_MESSAGE, 503);
}

/** Erro inesperado: registra no log estruturado e devolve 500 genérico. */
export function crash(err: unknown, context: string): NextResponse {
  log.error(context, { error: err instanceof Error ? err.message : "unknown" });
  return serverError();
}

/* ---------------------------------------------------------------------------
   Slugs
   ------------------------------------------------------------------------- */

export function slugify(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+/, "")
    .replace(/-+$/, "")
    .slice(0, 72)
    .replace(/-+$/, "");
}

/** Garante slug único dentro da tabela (evita erro 23505 na inserção). */
export async function uniqueSlug(
  db: AdminRouteDb,
  table: "clients" | "projects" | "categories",
  base: string,
  excludeId?: string,
): Promise<string> {
  const root = slugify(base) || "registro";
  const { data, error } = await db.from(table).select("id, slug").like("slug", `${root}%`);
  if (error) {
    log.warn("slug.lookup_failed", { table, error: error.message });
    return root;
  }

  const taken = new Set(
    ((data ?? []) as Array<{ id: string; slug: string }>)
      .filter((row) => row.id !== excludeId)
      .map((row) => row.slug),
  );

  if (!taken.has(root)) return root;

  let attempt = 2;
  while (taken.has(`${root}-${attempt}`)) attempt += 1;
  return `${root}-${attempt}`;
}
