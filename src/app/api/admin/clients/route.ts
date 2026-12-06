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
import { listClients } from "@/lib/data/admin-queries";

export const dynamic = "force-dynamic";

const createSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.union([z.email(), z.literal(""), z.null()]).optional(),
  phone: z.string().trim().max(40).nullable().optional(),
  status: z.enum(["active", "invited", "archived"]).optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
});

/** Lista de clientes com filtros simples (busca e situação). */
export async function GET(request: Request) {
  const guard = await adminGuard(request);
  if (!guard.ok) return guard.response;

  const url = new URL(request.url);
  const result = await listClients({
    q: url.searchParams.get("q") ?? undefined,
    status: url.searchParams.get("status") ?? undefined,
  });

  switch (result.state) {
    case "unconfigured":
      return fail(
        "Banco de dados não configurado. Preencha as variáveis do Supabase antes de usar o painel.",
        503,
      );
    case "error":
      return fail(result.message, 500);
    case "missing":
      return fail("Cliente não encontrado.", 404);
    case "ok":
      return ok({ clients: result.data });
  }
}

/** Cria um cliente (o acesso da pessoa vem depois, por convite). */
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
  const slug = await uniqueSlug(db, "clients", data.name);

  try {
    const { data: row, error } = await db
      .from("clients")
      .insert({
        name: data.name,
        slug,
        email: data.email ?? null,
        phone: data.phone ?? null,
        status: data.status ?? "invited",
        notes: data.notes ?? null,
      })
      .select()
      .single();

    if (error) {
      if (error.code === "23505") return conflictResponse();
      return crash(error, "clients.create");
    }

    await audit({
      actor: guard.session,
      action: "create",
      entityType: "client",
      entityId: row.id as string,
      summary: `Cliente “${data.name}” criado.`,
    });

    return ok({ client: row }, { status: 201 });
  } catch (err) {
    return crash(err, "clients.create");
  }
}

function conflictResponse() {
  return fail("Já existe um cliente com esse nome.", 409);
}
