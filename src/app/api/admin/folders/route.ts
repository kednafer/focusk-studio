import { z } from "zod";
import { audit, fail, ok } from "@/lib/api";
import {
  adminGuard,
  crash,
  dbGuard,
  readJson,
  slugify,
  validate,
} from "@/lib/data/admin-api";

export const dynamic = "force-dynamic";

const createSchema = z.object({
  project_id: z.uuid(),
  name: z.string().trim().min(1).max(80),
  parent_id: z.uuid().nullable().optional(),
});

function pathPart(name: string): string {
  return slugify(name).slice(0, 40) || "pasta";
}

/** Pastas de um projeto (usado pelo seletor do formulário de upload). */
export async function GET(request: Request) {
  const guard = await adminGuard(request);
  if (!guard.ok) return guard.response;

  const dbResult = await dbGuard();
  if (!dbResult.ok) return dbResult.response;

  const url = new URL(request.url);
  const projectId = url.searchParams.get("project_id");
  if (!projectId || !z.uuid().safeParse(projectId).success) {
    return fail("Informe um projeto válido (project_id).", 422);
  }

  const db = dbResult.db;
  try {
    const { data, error } = await db
      .from("folders")
      .select("id, name, path")
      .eq("project_id", projectId)
      .order("path");

    if (error) return crash(error, "folders.list");
    return ok({ folders: data ?? [] });
  } catch (err) {
    return crash(err, "folders.list");
  }
}

/** Cria uma pasta (na raiz ou dentro de outra pasta do mesmo projeto). */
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

  try {
    const project = await db
      .from("projects")
      .select("id")
      .eq("id", data.project_id)
      .maybeSingle();
    if (project.error) return crash(project.error, "folders.create");
    if (!project.data) return fail("Projeto não encontrado.", 404);

    let parentPath = "";
    if (data.parent_id) {
      const parent = await db
        .from("folders")
        .select("id, path")
        .eq("id", data.parent_id)
        .eq("project_id", data.project_id)
        .maybeSingle();
      if (parent.error) return crash(parent.error, "folders.create");
      if (!parent.data) return fail("Pasta pai não pertence a este projeto.", 422);
      parentPath = `${parent.data.path as string}/`;
    }

    const base = `${parentPath}${pathPart(data.name)}`;
    let path = base;

    // Evita colisão de caminho único (project_id, path).
    for (let attempt = 2; attempt <= 100; attempt += 1) {
      const clash = await db
        .from("folders")
        .select("id")
        .eq("project_id", data.project_id)
        .eq("path", path)
        .maybeSingle();
      if (clash.error) return crash(clash.error, "folders.create");
      if (!clash.data) break;
      path = `${base}-${attempt}`;
    }

    const { data: row, error } = await db
      .from("folders")
      .insert({
        project_id: data.project_id,
        parent_id: data.parent_id ?? null,
        name: data.name,
        path,
        created_by: guard.session.id,
      })
      .select()
      .single();

    if (error) {
      if (error.code === "23505") return fail("Já existe uma pasta com esse nome.", 409);
      return crash(error, "folders.create");
    }

    await audit({
      actor: guard.session,
      action: "create",
      entityType: "folder",
      entityId: row.id as string,
      summary: `Pasta “${data.name}” criada em ${path}.`,
      metadata: { project_id: data.project_id },
    });

    return ok({ folder: row }, { status: 201 });
  } catch (err) {
    return crash(err, "folders.create");
  }
}
