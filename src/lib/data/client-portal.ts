import "server-only";

import { supabaseAdmin } from "@/lib/supabase/admin";
import { supabaseServer } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/data/portfolio";
import type { SessionUser } from "@/lib/auth";
import type { ApprovalStatus, FileStatus, ProjectStatus } from "@/lib/types";

/**
 * Camada de dados da área do cliente.
 *
 * Regras invariáveis:
 *  1. TODA consulta filtra por `client_id` do usuário logado — o RLS é a
 *     segunda barreira, nunca a única.
 *  2. Sem Supabase configurado, nada é inventado: as funções devolvem
 *     `{ ok: false, message }` com mensagem literal.
 *  3. Arquivos só aparecem quando `is_visible_to_client = true` e o status é
 *     `approved` ou `released`.
 */

export type ClientScope = { clientId: string };

export type QueryResult<T> = { ok: true; data: T } | { ok: false; message: string };

const NOT_CONFIGURED =
  "O banco de dados ainda não foi configurado. Copie .env.example para .env e preencha " +
  "NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY (guia em docs/configuracao.md).";

const LOAD_ERROR = "Não foi possível carregar os dados agora. Tente novamente em instantes.";

const SERVICE_ROLE_MISSING =
  "O servidor está sem SUPABASE_SERVICE_ROLE_KEY, necessária para ler aprovações pendentes " +
  "e emitir links de download. Preencha a chave em .env e reinicie o servidor.";

export const VISIBLE_FILE_STATUSES: readonly FileStatus[] = ["approved", "released"];

/** Escopo do cliente logado. `null` significa conta sem cliente vinculado. */
export function getClientScope(session: SessionUser): ClientScope | null {
  return session.clientId ? { clientId: session.clientId } : null;
}

function serviceRoleMessage(err: unknown): string {
  if (err instanceof Error && /SERVICE_ROLE/i.test(err.message)) return SERVICE_ROLE_MISSING;
  return LOAD_ERROR;
}

/** PostgREST devolve recursos to-one como objeto ou array — normalizamos. */
function toOne<T>(value: unknown): T | null {
  if (Array.isArray(value)) return (value[0] as T | undefined) ?? null;
  if (value && typeof value === "object") return value as T;
  return null;
}

/* ---------------------------------------------------------------------------
   Projetos
   ------------------------------------------------------------------------- */

export type ClientProjectView = {
  id: string;
  name: string;
  slug: string;
  summary: string | null;
  description: string | null;
  category: string | null;
  tags: string[];
  status: ProjectStatus;
  coverUrl: string | null;
  accentColor: string;
  startedAt: string | null;
  deliveredAt: string | null;
  updatedAt: string;
  fileCount: number;
};

type ProjectRow = {
  id: string;
  name: string;
  slug: string;
  summary: string | null;
  description: string | null;
  category: string | null;
  tags: string[] | null;
  status: ProjectStatus;
  cover_url: string | null;
  accent_color: string | null;
  started_at: string | null;
  delivered_at: string | null;
  updated_at: string;
};

const PROJECT_COLUMNS =
  "id, name, slug, summary, description, category, tags, status, cover_url, " +
  "accent_color, started_at, delivered_at, updated_at";

function mapProject(row: ProjectRow, fileCount: number): ClientProjectView {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    summary: row.summary,
    description: row.description,
    category: row.category,
    tags: row.tags ?? [],
    status: row.status,
    coverUrl: row.cover_url,
    accentColor: row.accent_color ?? "#F94B20",
    startedAt: row.started_at,
    deliveredAt: row.delivered_at,
    updatedAt: row.updated_at,
    fileCount,
  };
}

export async function getClientProjects(
  scope: ClientScope,
): Promise<QueryResult<ClientProjectView[]>> {
  if (!isSupabaseConfigured()) return { ok: false, message: NOT_CONFIGURED };

  try {
    const supabase = await supabaseServer();

    const [projectsRes, filesRes] = await Promise.all([
      supabase
        .from("projects")
        .select(PROJECT_COLUMNS)
        .eq("client_id", scope.clientId)
        .order("sort_order", { ascending: false })
        .order("created_at", { ascending: false }),
      supabase
        .from("files")
        .select("project_id")
        .eq("client_id", scope.clientId)
        .eq("is_visible_to_client", true)
        .in("status", [...VISIBLE_FILE_STATUSES]),
    ]);

    if (projectsRes.error) {
      return { ok: false, message: LOAD_ERROR };
    }

    const counts = new Map<string, number>();
    if (!filesRes.error) {
      const rows = (filesRes.data ?? []) as Array<{ project_id: string }>;
      for (const row of rows) {
        counts.set(row.project_id, (counts.get(row.project_id) ?? 0) + 1);
      }
    }

    const rows = (projectsRes.data ?? []) as unknown as ProjectRow[];
    return { ok: true, data: rows.map((row) => mapProject(row, counts.get(row.id) ?? 0)) };
  } catch {
    return { ok: false, message: LOAD_ERROR };
  }
}

export async function getClientProjectBySlug(
  scope: ClientScope,
  slug: string,
): Promise<QueryResult<ClientProjectView | null>> {
  if (!isSupabaseConfigured()) return { ok: false, message: NOT_CONFIGURED };

  try {
    const supabase = await supabaseServer();
    const { data, error } = await supabase
      .from("projects")
      .select(PROJECT_COLUMNS)
      .eq("client_id", scope.clientId)
      .eq("slug", slug)
      .maybeSingle();

    if (error) return { ok: false, message: LOAD_ERROR };
    if (!data) return { ok: true, data: null };

    const filesRes = await supabase
      .from("files")
      .select("id")
      .eq("client_id", scope.clientId)
      .eq("project_id", (data as unknown as ProjectRow).id)
      .eq("is_visible_to_client", true)
      .in("status", [...VISIBLE_FILE_STATUSES]);

    const count = filesRes.error ? 0 : (filesRes.data ?? []).length;
    return { ok: true, data: mapProject(data as unknown as ProjectRow, count) };
  } catch {
    return { ok: false, message: LOAD_ERROR };
  }
}

/* ---------------------------------------------------------------------------
   Pastas
   ------------------------------------------------------------------------- */

export type ClientFolderView = {
  id: string;
  projectId: string;
  parentId: string | null;
  name: string;
  path: string;
  sortOrder: number;
};

type FolderRow = {
  id: string;
  project_id: string;
  parent_id: string | null;
  name: string;
  path: string;
  sort_order: number;
};

function mapFolder(row: FolderRow): ClientFolderView {
  return {
    id: row.id,
    projectId: row.project_id,
    parentId: row.parent_id,
    name: row.name,
    path: row.path,
    sortOrder: row.sort_order,
  };
}

/** Pastas dos projetos informados (que já vieram filtrados pelo cliente). */
export async function getClientFolders(
  scope: ClientScope,
  projectIds: readonly string[],
): Promise<QueryResult<ClientFolderView[]>> {
  if (!isSupabaseConfigured()) return { ok: false, message: NOT_CONFIGURED };
  if (projectIds.length === 0) return { ok: true, data: [] };

  try {
    const supabase = await supabaseServer();
    const { data, error } = await supabase
      .from("folders")
      .select("id, project_id, parent_id, name, path, sort_order")
      .in("project_id", [...projectIds])
      .order("path", { ascending: true });

    if (error) return { ok: false, message: LOAD_ERROR };

    // Dupla checagem: só aceita pastas cujo projeto pertence ao cliente.
    const own = new Set(projectIds);
    const rows = ((data ?? []) as FolderRow[]).filter((row) => own.has(row.project_id));
    return { ok: true, data: rows.map(mapFolder) };
  } catch {
    return { ok: false, message: LOAD_ERROR };
  }
}

/* ---------------------------------------------------------------------------
   Arquivos
   ------------------------------------------------------------------------- */

export type ClientFileView = {
  id: string;
  projectId: string;
  folderId: string | null;
  name: string;
  description: string | null;
  category: string | null;
  mimeType: string | null;
  sizeBytes: number;
  currentVersion: number;
  status: FileStatus;
  createdAt: string;
  updatedAt: string;
  projectName: string;
  projectSlug: string;
  folderName: string | null;
  folderPath: string | null;
};

export type FileFilters = {
  projectId?: string | null;
  folderId?: string | null;
  category?: string | null;
  q?: string | null;
  limit?: number;
};

type FileRow = {
  id: string;
  project_id: string;
  folder_id: string | null;
  name: string;
  description: string | null;
  category: string | null;
  mime_type: string | null;
  size_bytes: number;
  current_version: number;
  status: FileStatus;
  created_at: string;
  updated_at: string;
  projects: unknown;
  folders: unknown;
};

function mapFile(row: FileRow): ClientFileView {
  const project = toOne<{ id: string; name: string; slug: string }>(row.projects);
  const folder = toOne<{ id: string; name: string; path: string }>(row.folders);

  return {
    id: row.id,
    projectId: row.project_id,
    folderId: row.folder_id,
    name: row.name,
    description: row.description,
    category: row.category,
    mimeType: row.mime_type,
    sizeBytes: row.size_bytes,
    currentVersion: row.current_version,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    projectName: project?.name ?? "Projeto",
    projectSlug: project?.slug ?? "",
    folderName: folder?.name ?? null,
    folderPath: folder?.path ?? null,
  };
}

const FILE_COLUMNS =
  "id, project_id, folder_id, name, description, category, mime_type, size_bytes, " +
  "current_version, status, created_at, updated_at, " +
  "projects:projects(id, name, slug), folders:folders(id, name, path)";

/** Remove caracteres que quebrariam o filtro `or=` do PostgREST. */
function sanitizeTerm(term: string): string {
  return term.replace(/[%,()]/g, " ").replace(/\s+/g, " ").trim().slice(0, 120);
}

export async function getClientFiles(
  scope: ClientScope,
  filters: FileFilters = {},
): Promise<QueryResult<ClientFileView[]>> {
  if (!isSupabaseConfigured()) return { ok: false, message: NOT_CONFIGURED };

  try {
    const supabase = await supabaseServer();

    let query = supabase
      .from("files")
      .select(FILE_COLUMNS)
      .eq("client_id", scope.clientId)
      .eq("is_visible_to_client", true)
      .in("status", [...VISIBLE_FILE_STATUSES]);

    if (filters.projectId) query = query.eq("project_id", filters.projectId);
    if (filters.folderId) query = query.eq("folder_id", filters.folderId);
    if (filters.category) query = query.eq("category", filters.category);

    const term = sanitizeTerm(filters.q ?? "");
    if (term) {
      query = query.or(`name.ilike.%${term}%,description.ilike.%${term}%`);
    }

    const { data, error } = await query
      .order("updated_at", { ascending: false })
      .limit(Math.min(Math.max(filters.limit ?? 200, 1), 500));

    if (error) return { ok: false, message: LOAD_ERROR };

    const rows = (data ?? []) as unknown as FileRow[];
    return { ok: true, data: rows.map(mapFile) };
  } catch {
    return { ok: false, message: LOAD_ERROR };
  }
}

/** Categorias distintas presentes nos arquivos liberados do cliente. */
export async function getFileCategories(scope: ClientScope): Promise<QueryResult<string[]>> {
  if (!isSupabaseConfigured()) return { ok: false, message: NOT_CONFIGURED };

  try {
    const supabase = await supabaseServer();
    const { data, error } = await supabase
      .from("files")
      .select("category")
      .eq("client_id", scope.clientId)
      .eq("is_visible_to_client", true)
      .in("status", [...VISIBLE_FILE_STATUSES]);

    if (error) return { ok: false, message: LOAD_ERROR };

    const rows = (data ?? []) as Array<{ category: string | null }>;
    const categories = new Set(rows.map((row) => row.category).filter(Boolean) as string[]);
    return { ok: true, data: [...categories].sort((a, b) => a.localeCompare(b, "pt-BR")) };
  } catch {
    return { ok: false, message: LOAD_ERROR };
  }
}

/* ---------------------------------------------------------------------------
   Aprovações
   ---------------------------------------------------------------------------
   Aprovações pendentes apontam para arquivos que o RLS esconde do cliente
   (status `pending`). Por isso a leitura usa o cliente administrativo COM
   filtro explícito de `client_id` — nunca escopo amplo.
   ------------------------------------------------------------------------- */

export type ClientApprovalView = {
  id: string;
  fileId: string;
  projectId: string;
  status: ApprovalStatus;
  comment: string | null;
  createdAt: string;
  decidedAt: string | null;
  fileName: string;
  fileDescription: string | null;
  fileSizeBytes: number;
  fileStatus: FileStatus;
  fileVisible: boolean;
  projectName: string;
  projectSlug: string;
};

type ApprovalRow = {
  id: string;
  file_id: string;
  project_id: string;
  status: ApprovalStatus;
  comment: string | null;
  created_at: string;
  decided_at: string | null;
  files: unknown;
  projects: unknown;
};

function mapApproval(row: ApprovalRow): ClientApprovalView {
  const file = toOne<{
    id: string;
    name: string;
    description: string | null;
    size_bytes: number;
    status: FileStatus;
    is_visible_to_client: boolean;
  }>(row.files);
  const project = toOne<{ name: string; slug: string }>(row.projects);

  return {
    id: row.id,
    fileId: row.file_id,
    projectId: row.project_id,
    status: row.status,
    comment: row.comment,
    createdAt: row.created_at,
    decidedAt: row.decided_at,
    fileName: file?.name ?? "Arquivo",
    fileDescription: file?.description ?? null,
    fileSizeBytes: file?.size_bytes ?? 0,
    fileStatus: file?.status ?? "pending",
    fileVisible: file?.is_visible_to_client ?? false,
    projectName: project?.name ?? "Projeto",
    projectSlug: project?.slug ?? "",
  };
}

export async function getClientPendingApprovals(
  scope: ClientScope,
  limit = 50,
): Promise<QueryResult<ClientApprovalView[]>> {
  if (!isSupabaseConfigured()) return { ok: false, message: NOT_CONFIGURED };

  try {
    const admin = supabaseAdmin();
    const { data, error } = await admin
      .from("approvals")
      .select(
        "id, file_id, project_id, status, comment, created_at, decided_at, " +
          "files(id, name, description, size_bytes, status, is_visible_to_client), " +
          "projects(name, slug)",
      )
      .eq("client_id", scope.clientId)
      .eq("status", "pending")
      .order("created_at", { ascending: false })
      .limit(Math.min(Math.max(limit, 1), 200));

    if (error) return { ok: false, message: LOAD_ERROR };

    const rows = (data ?? []) as unknown as ApprovalRow[];
    return { ok: true, data: rows.map(mapApproval) };
  } catch (err) {
    return { ok: false, message: serviceRoleMessage(err) };
  }
}

/** Contagem de aprovações pendentes — leitura simples, protegida por RLS. */
export async function getPendingApprovalsCount(scope: ClientScope): Promise<number | null> {
  if (!isSupabaseConfigured()) return null;

  try {
    const supabase = await supabaseServer();
    const { count, error } = await supabase
      .from("approvals")
      .select("id", { count: "exact", head: true })
      .eq("client_id", scope.clientId)
      .eq("status", "pending");

    if (error) return null;
    return count ?? 0;
  } catch {
    return null;
  }
}

/* ---------------------------------------------------------------------------
   Visão geral
   ------------------------------------------------------------------------- */

export type ClientOverview = {
  projectCount: number;
  releasedFileCount: number;
  pendingApprovalCount: number;
  projects: ClientProjectView[];
  pendingApprovals: ClientApprovalView[];
  /** Falha honesta na leitura de aprovações (ex.: service_role ausente). */
  pendingApprovalsError: string | null;
};

export async function getClientOverview(
  scope: ClientScope,
): Promise<QueryResult<ClientOverview>> {
  if (!isSupabaseConfigured()) return { ok: false, message: NOT_CONFIGURED };

  try {
    const [projects, releasedCount, pendingCount, pending] = await Promise.all([
      getClientProjects(scope),
      countReleasedFiles(scope),
      getPendingApprovalsCount(scope),
      getClientPendingApprovals(scope, 3),
    ]);

    if (!projects.ok) return projects;

    const files = releasedCount.ok ? releasedCount.data : 0;
    const approvals = pending.ok ? pending.data : [];

    return {
      ok: true,
      data: {
        projectCount: projects.data.length,
        releasedFileCount: files,
        pendingApprovalCount: pendingCount ?? approvals.length,
        projects: projects.data,
        pendingApprovals: approvals,
        pendingApprovalsError: pending.ok ? null : pending.message,
      },
    };
  } catch {
    return { ok: false, message: LOAD_ERROR };
  }
}

async function countReleasedFiles(scope: ClientScope): Promise<QueryResult<number>> {
  try {
    const supabase = await supabaseServer();
    const { count, error } = await supabase
      .from("files")
      .select("id", { count: "exact", head: true })
      .eq("client_id", scope.clientId)
      .eq("is_visible_to_client", true)
      .in("status", [...VISIBLE_FILE_STATUSES]);

    if (error) return { ok: false, message: LOAD_ERROR };
    return { ok: true, data: count ?? 0 };
  } catch {
    return { ok: false, message: LOAD_ERROR };
  }
}
