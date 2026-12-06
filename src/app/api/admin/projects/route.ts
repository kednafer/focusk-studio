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
import { listProjects } from "@/lib/data/admin-queries";

export const dynamic = "force-dynamic";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

const projectFields = {
  name: z.string().trim().min(2).max(120),
  client_id: z.uuid().nullable().optional(),
  summary: z.string().trim().max(200).nullable().optional(),
  description: z.string().trim().max(4000).nullable().optional(),
  category: z.string().trim().max(60).nullable().optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(12).optional(),
  status: z
    .enum(["planning", "in_progress", "review", "delivered", "archived"])
    .optional(),
  accent_color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, "Cor inválida.")
    .nullable()
    .optional(),
  sort_order: z.number().int().min(0).max(999).optional(),
  started_at: z.string().regex(DATE, "Data inválida.").nullable().optional(),
  delivered_at: z.string().regex(DATE, "Data inválida.").nullable().optional(),
  published: z.boolean().optional(),
  slug: z.string().trim().max(80).optional(),
};

const createSchema = z.object(projectFields);

/** Lista de projetos com filtros (busca, status, cliente e publicação). */
export async function GET(request: Request) {
  const guard = await adminGuard(request);
  if (!guard.ok) return guard.response;

  const url = new URL(request.url);
  const result = await listProjects({
    q: url.searchParams.get("q") ?? undefined,
    status: url.searchParams.get("status") ?? undefined,
    clientId: url.searchParams.get("client") ?? undefined,
    published: url.searchParams.get("published") ?? undefined,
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
      return fail("Projeto não encontrado.", 404);
    case "ok":
      return ok({ projects: result.data });
  }
}

/** Cria um projeto (rascunho por padrão, a menos que publicado). */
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
    if (client.error) return crash(client.error, "projects.create");
    if (!client.data) return fail("Cliente informado não existe.", 422);
  }

  const slug = await uniqueSlug(db, "projects", data.slug || data.name);

  try {
    const { data: row, error } = await db
      .from("projects")
      .insert({
        name: data.name,
        slug,
        client_id: data.client_id ?? null,
        summary: data.summary ?? null,
        description: data.description ?? null,
        category: data.category ?? null,
        tags: data.tags ?? [],
        status: data.status ?? "planning",
        accent_color: data.accent_color ?? "#F94B20",
        published: data.published ?? false,
        sort_order: data.sort_order ?? 0,
        started_at: data.started_at ?? null,
        delivered_at: data.delivered_at ?? null,
      })
      .select()
      .single();

    if (error) {
      if (error.code === "23505") {
        return fail("Já existe um projeto com esse nome ou slug.", 409);
      }
      return crash(error, "projects.create");
    }

    await audit({
      actor: guard.session,
      action: "create",
      entityType: "project",
      entityId: row.id as string,
      summary: `Projeto “${data.name}” criado.`,
      metadata: { published: data.published ?? false },
    });

    return ok({ project: row }, { status: 201 });
  } catch (err) {
    return crash(err, "projects.create");
  }
}
