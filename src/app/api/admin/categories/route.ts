import { z } from "zod";
import { audit, fail, ok } from "@/lib/api";
import {
  adminGuard,
  crash,
  dbGuard,
  readJson,
  uniqueSlug,
  validate,
} from "@/lib/data/admin-api";
import { listCategories } from "@/lib/data/admin-queries";

export const dynamic = "force-dynamic";

const createSchema = z.object({
  name: z.string().trim().min(2).max(60),
  kind: z.enum(["project", "file"]).optional(),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, "Cor inválida.")
    .nullable()
    .optional(),
  sort_order: z.number().int().min(0).max(999).optional(),
  client_id: z.uuid().nullable().optional(),
});

/** Lista categorias (opcionalmente filtradas por tipo). */
export async function GET(request: Request) {
  const guard = await adminGuard(request);
  if (!guard.ok) return guard.response;

  const url = new URL(request.url);
  const rawKind = url.searchParams.get("kind");
  const kind = rawKind === "project" || rawKind === "file" ? rawKind : undefined;

  const result = await listCategories(kind);

  switch (result.state) {
    case "unconfigured":
      return fail(
        "Banco de dados não configurado. Preencha as variáveis do Supabase antes de usar o painel.",
        503,
      );
    case "error":
      return fail(result.message, 500);
    case "missing":
      return fail("Categoria não encontrada.", 404);
    case "ok":
      return ok({ categories: result.data });
  }
}

/** Cria uma categoria global ou de um cliente específico. */
export async function POST(request: Request) {
  const guard = await adminGuard(request);
  if (!guard.ok) return guard.response;

  const dbResult = await dbGuard();
  if (!dbResult.ok) return dbResult.response;

  const body = await readJson(request);
  if (!body.ok) return body.response;

  const parsed = validate(createSchema, body.body);
  if (!parsed.ok) return parsed.response;

  const db = dbResult.db;
  const data = parsed.data;

  if (data.client_id) {
    const client = await db
      .from("clients")
      .select("id")
      .eq("id", data.client_id)
      .maybeSingle();
    if (client.error) return crash(client.error, "categories.create");
    if (!client.data) return fail("Cliente informado não existe.", 422);
  }

  const slug = await uniqueSlug(db, "categories", data.name);

  try {
    const { data: row, error } = await db
      .from("categories")
      .insert({
        name: data.name,
        slug,
        kind: data.kind ?? "project",
        color: data.color ?? null,
        sort_order: data.sort_order ?? 0,
        client_id: data.client_id ?? null,
      })
      .select()
      .single();

    if (error) {
      if (error.code === "23505") {
        return fail("Já existe uma categoria com esse nome neste escopo.", 409);
      }
      return crash(error, "categories.create");
    }

    await audit({
      actor: guard.session,
      action: "create",
      entityType: "category",
      entityId: row.id as string,
      summary: `Categoria “${data.name}” criada.`,
      metadata: { kind: data.kind ?? "project" },
    });

    return ok({ category: row }, { status: 201 });
  } catch (err) {
    return crash(err, "categories.create");
  }
}
