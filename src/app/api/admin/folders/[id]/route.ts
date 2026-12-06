import { audit, fail, ok } from "@/lib/api";
import {
  adminGuard,
  crash,
  dbGuard,
  notFound,
  readId,
} from "@/lib/data/admin-api";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/**
 * Exclui uma pasta vazia. Pastas com arquivos ou subpastas são recusadas
 * (409) para nunca apagar conteúdo junto sem um passo explícito.
 */
export async function DELETE(request: Request, ctx: Ctx) {
  const guard = await adminGuard(request);
  if (!guard.ok) return guard.response;

  const idResult = await readId(ctx.params);
  if (!idResult.ok) return idResult.response;

  const dbResult = await dbGuard();
  if (!dbResult.ok) return dbResult.response;

  const db = dbResult.db;

  try {
    const folder = await db
      .from("folders")
      .select("id, name, path, project_id")
      .eq("id", idResult.id)
      .maybeSingle();
    if (folder.error) return crash(folder.error, "folders.delete");
    if (!folder.data) return notFound("Pasta");

    const [files, children] = await Promise.all([
      db
        .from("files")
        .select("id", { count: "exact", head: true })
        .eq("folder_id", idResult.id),
      db
        .from("folders")
        .select("id", { count: "exact", head: true })
        .eq("parent_id", idResult.id),
    ]);
    if (files.error) return crash(files.error, "folders.delete");
    if (children.error) return crash(children.error, "folders.delete");

    const fileCount = files.count ?? 0;
    const childCount = children.count ?? 0;

    if (fileCount > 0) {
      return fail(
        `Esta pasta contém ${fileCount} arquivo(s). Mova ou exclua os arquivos antes de apagar a pasta.`,
        409,
      );
    }
    if (childCount > 0) {
      return fail(
        `Esta pasta contém ${childCount} subpasta(s). Exclua as subpastas antes dela.`,
        409,
      );
    }

    const { data: row, error } = await db
      .from("folders")
      .delete()
      .eq("id", idResult.id)
      .select()
      .maybeSingle();

    if (error) return crash(error, "folders.delete");
    if (!row) return notFound("Pasta");

    await audit({
      actor: guard.session,
      action: "delete",
      entityType: "folder",
      entityId: idResult.id,
      summary: `Pasta “${row.name as string}” (${row.path as string}) excluída.`,
      metadata: { project_id: row.project_id as string },
    });

    return ok({ deleted: true });
  } catch (err) {
    return crash(err, "folders.delete");
  }
}
