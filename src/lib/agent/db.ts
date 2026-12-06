/**
 * Consultas de leitura compartilhadas pelo agente (ferramentas e executor).
 *
 * Todas exigem ID explícito e verificam existência — nada é presumido.
 * `supabaseAdmin()` só é chamado depois que a API verificou o papel admin.
 */

import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";

export type Admin = ReturnType<typeof supabaseAdmin>;

export type ClientInfo = { id: string; name: string };
export type ProjectInfo = { id: string; name: string; client_id: string | null };
export type FolderInfo = {
  id: string;
  name: string;
  project_id: string;
  path: string;
  parent_id: string | null;
};
export type FileInfo = {
  id: string;
  name: string;
  project_id: string;
  folder_id: string | null;
  client_id: string | null;
  status: string;
  is_visible_to_client: boolean;
  current_version: number;
  category: string | null;
};

export async function findClient(
  admin: Admin,
  clientId: string,
): Promise<ClientInfo | null> {
  const { data, error } = await admin
    .from("clients")
    .select("id, name")
    .eq("id", clientId)
    .maybeSingle();
  if (error) throw new Error(`Falha ao consultar o cliente: ${error.message}`);
  return (data as ClientInfo | null) ?? null;
}

export async function findProject(
  admin: Admin,
  projectId: string,
): Promise<ProjectInfo | null> {
  const { data, error } = await admin
    .from("projects")
    .select("id, name, client_id")
    .eq("id", projectId)
    .maybeSingle();
  if (error) throw new Error(`Falha ao consultar o projeto: ${error.message}`);
  return (data as ProjectInfo | null) ?? null;
}

export async function findFolder(
  admin: Admin,
  folderId: string,
): Promise<FolderInfo | null> {
  const { data, error } = await admin
    .from("folders")
    .select("id, name, project_id, path, parent_id")
    .eq("id", folderId)
    .maybeSingle();
  if (error) throw new Error(`Falha ao consultar a pasta: ${error.message}`);
  return (data as FolderInfo | null) ?? null;
}

export async function findFile(
  admin: Admin,
  fileId: string,
): Promise<FileInfo | null> {
  const { data, error } = await admin
    .from("files")
    .select(
      "id, name, project_id, folder_id, client_id, status, is_visible_to_client, current_version, category",
    )
    .eq("id", fileId)
    .maybeSingle();
  if (error) throw new Error(`Falha ao consultar o arquivo: ${error.message}`);
  return (data as FileInfo | null) ?? null;
}

/** Projeto + cliente dono (nomes exibidos na proposta). */
export async function projectContext(
  admin: Admin,
  projectId: string,
): Promise<{ project: ProjectInfo; client: ClientInfo | null } | null> {
  const project = await findProject(admin, projectId);
  if (!project) return null;
  const client = project.client_id
    ? await findClient(admin, project.client_id)
    : null;
  return { project, client };
}

/** Nome de pasta sem barras (o caminho é derivado dele). */
export function safeFolderName(name: string): string {
  return name.replace(/[\\/]+/g, "-").replace(/\s+/g, " ").trim().slice(0, 60);
}

/** Caminho da pasta: raiz `/Nome`, filha `<pai>/Nome` (único por projeto). */
export function folderPath(parentPath: string | null, name: string): string {
  const safe = safeFolderName(name);
  return parentPath ? `${parentPath}/${safe}` : `/${safe}`;
}
