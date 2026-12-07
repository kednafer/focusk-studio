import "server-only";
import { adminDb, type AdminDb } from "@/lib/data/admin-db";
import { portfolioPublicUrl } from "@/lib/storage-url";
import type {
  Approval,
  AuditLog,
  Category,
  Client,
  FileRecord,
  Folder,
  Project,
} from "@/lib/types";

/* ---------------------------------------------------------------------------
   Resultado honesto: ok / sem banco / registro ausente / erro
   ------------------------------------------------------------------------- */

export type QueryResult<T> =
  | { state: "ok"; data: T }
  | { state: "unconfigured" }
  | { state: "missing" }
  | { state: "error"; message: string };

export const UNCONFIGURED_MESSAGE =
  "Banco de dados não configurado. Copie .env.example para .env e preencha NEXT_PUBLIC_SUPABASE_URL, " +
  "NEXT_PUBLIC_SUPABASE_ANON_KEY e SUPABASE_SERVICE_ROLE_KEY (guia em docs/configuracao.md).";

export const LOAD_ERROR_MESSAGE =
  "Não foi possível carregar os dados agora. Tente novamente em instantes.";

export async function withDb<T>(
  fn: (db: AdminDb) => Promise<QueryResult<T>>,
): Promise<QueryResult<T>> {
  const db = await adminDb();
  if (!db) return { state: "unconfigured" };
  try {
    return await fn(db);
  } catch {
    return { state: "error", message: LOAD_ERROR_MESSAGE };
  }
}

/** Termo de busca seguro para filtros `ilike` do PostgREST. */
export function searchTerm(value: string | undefined | null): string | null {
  if (!value) return null;
  const cleaned = value.replace(/[%,()"'\\]/g, " ").replace(/\s+/g, " ").trim();
  return cleaned ? `%${cleaned}%` : null;
}

/** Relação to-one devolvida como objeto ou array — normaliza sem assumir forma. */
function relationName(value: unknown): string | null {
  if (Array.isArray(value)) {
    const first = value[0] as { name?: unknown } | undefined;
    return typeof first?.name === "string" ? first.name : null;
  }
  if (value && typeof value === "object") {
    const name = (value as { name?: unknown }).name;
    return typeof name === "string" ? name : null;
  }
  return null;
}

/** Campo numérico de uma relação to-one — normaliza objeto/array. */
function relationNumber(value: unknown, field: string): number | null {
  const pick = (obj: unknown): number | null => {
    if (!obj || typeof obj !== "object") return null;
    const result = (obj as Record<string, unknown>)[field];
    return typeof result === "number" && Number.isFinite(result) ? result : null;
  };
  return Array.isArray(value) ? pick(value[0]) : pick(value);
}

/* ---------------------------------------------------------------------------
   Tipos com junções
   ------------------------------------------------------------------------- */

export type AuditRow = AuditLog & {
  actor_email: string | null;
  actor_name: string | null;
};

export type ClientRow = Client & { project_count: number };

export type ProjectRow = Project & { client_name: string | null };

export type FileRow = FileRecord & {
  project_name: string | null;
  folder_name: string | null;
  client_name: string | null;
};

export type ApprovalRow = Approval & {
  file_name: string | null;
  /** Versão atual do arquivo (`files.current_version`), quando disponível. */
  current_version: number | null;
  project_name: string | null;
  client_name: string | null;
};

export type FolderRow = Folder & { file_count: number };

export type ProjectOption = { id: string; name: string; client_name: string | null };
export type FolderOption = { id: string; name: string; path: string };
export type ClientOption = { id: string; name: string };
export type CategoryOption = { id: string; name: string; slug: string; kind: "project" | "file" };

/* ---------------------------------------------------------------------------
   Indicadores do painel
   ------------------------------------------------------------------------- */

export type AdminStats = {
  clients: number;
  clientsActive: number;
  projects: number;
  projectsPublished: number;
  files: number;
  filesPending: number;
  approvalsPending: number;
  recentAudit: AuditRow[];
};

type CountResponse = { count: number | null; error: { message: string } | null };

export async function getAdminStats(): Promise<QueryResult<AdminStats>> {
  return withDb(async (db) => {
    const [clients, clientsActive, projects, published, files, filesPending, approvals, recent] =
      await Promise.all([
        db.from("clients").select("id", { count: "exact", head: true }),
        db.from("clients").select("id", { count: "exact", head: true }).eq("status", "active"),
        db.from("projects").select("id", { count: "exact", head: true }),
        db.from("projects").select("id", { count: "exact", head: true }).eq("published", true),
        db.from("files").select("id", { count: "exact", head: true }),
        db.from("files").select("id", { count: "exact", head: true }).eq("status", "pending"),
        db.from("approvals").select("id", { count: "exact", head: true }).eq("status", "pending"),
        db
          .from("audit_logs")
          .select("*, profiles(email, full_name)")
          .order("created_at", { ascending: false })
          .limit(8),
      ]);

    const counts = [clients, clientsActive, projects, published, files, filesPending, approvals];
    const failed = counts.find((c: CountResponse) => c.error);
    if (failed?.error) return { state: "error", message: LOAD_ERROR_MESSAGE };
    if (recent.error) return { state: "error", message: LOAD_ERROR_MESSAGE };

    const rows = (recent.data ?? []) as Array<
      AuditLog & { profiles: { email: string; full_name: string | null } | null }
    >;

    return {
      state: "ok",
      data: {
        clients: clients.count ?? 0,
        clientsActive: clientsActive.count ?? 0,
        projects: projects.count ?? 0,
        projectsPublished: published.count ?? 0,
        files: files.count ?? 0,
        filesPending: filesPending.count ?? 0,
        approvalsPending: approvals.count ?? 0,
        recentAudit: rows.map((row) => ({
          ...row,
          actor_email: row.profiles?.email ?? null,
          actor_name: row.profiles?.full_name ?? null,
        })),
      },
    };
  });
}

/* ---------------------------------------------------------------------------
   Clientes
   ------------------------------------------------------------------------- */

export async function listClients(
  filters: { q?: string; status?: string } = {},
): Promise<QueryResult<ClientRow[]>> {
  return withDb(async (db) => {
    const q = searchTerm(filters.q);

    let query = db.from("clients").select("*");
    if (q) query = query.or(`name.ilike.${q},email.ilike.${q}`);
    if (filters.status) query = query.eq("status", filters.status);

    const { data, error } = await query.order("name");
    if (error) return { state: "error", message: LOAD_ERROR_MESSAGE };

    const clients = (data ?? []) as Client[];
    if (clients.length === 0) return { state: "ok", data: [] };

    const projects = await db
      .from("projects")
      .select("client_id")
      .in("client_id", clients.map((c) => c.id));
    if (projects.error) return { state: "error", message: LOAD_ERROR_MESSAGE };

    const counts = new Map<string, number>();
    for (const row of (projects.data ?? []) as Array<{ client_id: string | null }>) {
      if (!row.client_id) continue;
      counts.set(row.client_id, (counts.get(row.client_id) ?? 0) + 1);
    }

    return {
      state: "ok",
      data: clients.map((client) => ({
        ...client,
        project_count: counts.get(client.id) ?? 0,
      })),
    };
  });
}

export type ClientDetail = {
  client: Client;
  projects: ProjectRow[];
  files: FileRow[];
  audit: AuditRow[];
};

export async function getClientDetail(id: string): Promise<QueryResult<ClientDetail>> {
  return withDb(async (db): Promise<QueryResult<ClientDetail>> => {
    const clientResult = await db.from("clients").select("*").eq("id", id).maybeSingle();
    if (clientResult.error) return { state: "error", message: LOAD_ERROR_MESSAGE };
    if (!clientResult.data) return { state: "missing" };
    const client = clientResult.data as Client;

    const [projectsResult, filesResult] = await Promise.all([
      db.from("projects").select("*, clients(name)").eq("client_id", id).order("created_at", { ascending: false }),
      db
        .from("files")
        .select("*, projects(name), folders(name), clients(name)")
        .eq("client_id", id)
        .order("created_at", { ascending: false })
        .limit(200),
    ]);

    if (projectsResult.error || filesResult.error) {
      return { state: "error", message: LOAD_ERROR_MESSAGE };
    }

    const projects = ((projectsResult.data ?? []) as Array<Project & { clients: unknown }>).map(
      (row) => ({ ...row, client_name: relationName(row.clients) }),
    );
    const files = (
      (filesResult.data ?? []) as Array<
        FileRecord & { projects: unknown; folders: unknown; clients: unknown }
      >
    ).map((row) => ({
      ...row,
      project_name: relationName(row.projects),
      folder_name: relationName(row.folders),
      client_name: relationName(row.clients),
    }));

    const entityIds = [client.id, ...projects.map((p) => p.id), ...files.map((f) => f.id)];
    const audit = await fetchAuditForEntities(db, entityIds);

    return { state: "ok", data: { client, projects, files, audit } };
  });
}

async function fetchAuditForEntities(db: AdminDb, entityIds: string[]): Promise<AuditRow[]> {
  if (entityIds.length === 0) return [];
  const { data, error } = await db
    .from("audit_logs")
    .select("*, profiles(email, full_name)")
    .or(`entity_id.in.(${entityIds.join(",")})`)
    .order("created_at", { ascending: false })
    .limit(40);

  if (error || !data) return [];

  const rows = data as Array<
    AuditLog & { profiles: { email: string; full_name: string | null } | null }
  >;
  return rows.map((row) => ({
    ...row,
    actor_email: row.profiles?.email ?? null,
    actor_name: row.profiles?.full_name ?? null,
  }));
}

/* ---------------------------------------------------------------------------
   Projetos
   ------------------------------------------------------------------------- */

export async function listProjects(
  filters: { q?: string; status?: string; clientId?: string; published?: string } = {},
): Promise<QueryResult<ProjectRow[]>> {
  return withDb(async (db) => {
    const q = searchTerm(filters.q);

    let query = db.from("projects").select("*, clients(name)");
    if (q) query = query.or(`name.ilike.${q},summary.ilike.${q}`);
    if (filters.status) query = query.eq("status", filters.status);
    if (filters.clientId) query = query.eq("client_id", filters.clientId);
    if (filters.published === "true") query = query.eq("published", true);
    if (filters.published === "false") query = query.eq("published", false);

    const { data, error } = await query.order("sort_order", { ascending: false }).order("name");
    if (error) return { state: "error", message: LOAD_ERROR_MESSAGE };

    const rows = (data ?? []) as Array<Project & { clients: unknown }>;
    return {
      state: "ok",
      data: rows.map((row) => ({ ...row, client_name: relationName(row.clients) })),
    };
  });
}

export type ProjectDetail = {
  project: Project;
  client: Client | null;
  folders: FolderRow[];
  files: FileRow[];
  approvals: ApprovalRow[];
  images: ProjectImageRow[];
  /** false quando a migration 0009 ainda não foi aplicada. */
  galleryReady: boolean;
};

export type ProjectImageRow = {
  id: string;
  project_id: string;
  storage_path: string;
  alt: string | null;
  sort_order: number;
  created_at: string;
  /** URL pública; null se o Supabase não estiver configurado no ambiente. */
  url: string | null;
};

export async function getProjectDetail(id: string): Promise<QueryResult<ProjectDetail>> {
  return withDb(async (db): Promise<QueryResult<ProjectDetail>> => {
    const projectResult = await db
      .from("projects")
      .select("*, clients(*)")
      .eq("id", id)
      .maybeSingle();

    if (projectResult.error) return { state: "error", message: LOAD_ERROR_MESSAGE };
    if (!projectResult.data) return { state: "missing" };

    const raw = projectResult.data as Project & { clients: Record<string, unknown> | null };
    const relation = raw.clients;
    const client: Client | null =
      relation && typeof relation === "object" && "id" in relation
        ? (relation as unknown as Client)
        : null;

    const [foldersResult, filesResult, approvalsResult] = await Promise.all([
      db.from("folders").select("*").eq("project_id", id).order("path"),
      db
        .from("files")
        .select("*, projects(name), folders(name), clients(name)")
        .eq("project_id", id)
        .order("created_at", { ascending: false })
        .limit(300),
      db
        .from("approvals")
        .select("*, files(name, current_version), projects(name), clients(name)")
        .eq("project_id", id)
        .order("created_at", { ascending: false })
        .limit(100),
    ]);

    if (foldersResult.error || filesResult.error || approvalsResult.error) {
      return { state: "error", message: LOAD_ERROR_MESSAGE };
    }

    const folders = (foldersResult.data ?? []) as Folder[];
    const files = (
      (filesResult.data ?? []) as Array<
        FileRecord & { projects: unknown; folders: unknown; clients: unknown }
      >
    ).map((row) => ({
      ...row,
      project_name: relationName(row.projects),
      folder_name: relationName(row.folders),
      client_name: relationName(row.clients),
    }));

    const counts = new Map<string, number>();
    for (const file of files) {
      if (!file.folder_id) continue;
      counts.set(file.folder_id, (counts.get(file.folder_id) ?? 0) + 1);
    }

    const approvals = (
      (approvalsResult.data ?? []) as Array<
        Approval & { files: unknown; projects: unknown; clients: unknown }
      >
    ).map((row) => ({
      ...row,
      file_name: relationName(row.files),
      current_version: relationNumber(row.files, "current_version"),
      project_name: relationName(row.projects),
      client_name: relationName(row.clients),
    }));

    const { clients: _ignored, ...project } = raw;
    void _ignored;

    // Galeria (migration 0009). Ausência da tabela não derruba a página.
    const imagesResult = await db
      .from("project_images")
      .select("id, project_id, storage_path, alt, sort_order, created_at")
      .eq("project_id", id)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true });

    if (imagesResult.error && imagesResult.error.code !== "42P01") {
      console.warn("[FOCUSK] Falha ao ler a galeria:", imagesResult.error.message);
    }

    const images = ((imagesResult.data ?? []) as Array<Record<string, unknown>>).map(
      (image) => ({
        id: image.id as string,
        project_id: image.project_id as string,
        storage_path: image.storage_path as string,
        alt: (image.alt as string | null) ?? null,
        sort_order: (image.sort_order as number) ?? 0,
        created_at: image.created_at as string,
        url: portfolioPublicUrl(image.storage_path as string),
      }),
    );

    return {
      state: "ok",
      data: {
        project: project as Project,
        client,
        folders: folders.map((folder) => ({
          ...folder,
          file_count: counts.get(folder.id) ?? 0,
        })),
        files,
        approvals,
        images,
        galleryReady: !imagesResult.error,
      },
    };
  });
}

/* ---------------------------------------------------------------------------
   Categorias, pastas e opções para selects
   ------------------------------------------------------------------------- */

export async function listCategories(kind?: "project" | "file"): Promise<QueryResult<Category[]>> {
  return withDb(async (db) => {
    let query = db.from("categories").select("*");
    if (kind) query = query.eq("kind", kind);
    const { data, error } = await query.order("kind").order("sort_order").order("name");
    if (error) return { state: "error", message: LOAD_ERROR_MESSAGE };
    return { state: "ok", data: (data ?? []) as Category[] };
  });
}

export async function listClientOptions(): Promise<QueryResult<ClientOption[]>> {
  return withDb(async (db) => {
    const { data, error } = await db.from("clients").select("id, name").order("name");
    if (error) return { state: "error", message: LOAD_ERROR_MESSAGE };
    return { state: "ok", data: (data ?? []) as ClientOption[] };
  });
}

export async function listProjectOptions(): Promise<QueryResult<ProjectOption[]>> {
  return withDb(async (db) => {
    const { data, error } = await db
      .from("projects")
      .select("id, name, clients(name)")
      .order("name");
    if (error) return { state: "error", message: LOAD_ERROR_MESSAGE };
    const rows = (data ?? []) as Array<{ id: string; name: string; clients: unknown }>;
    return {
      state: "ok",
      data: rows.map((row) => ({
        id: row.id,
        name: row.name,
        client_name: relationName(row.clients),
      })),
    };
  });
}

export async function listFolderOptions(
  projectId: string,
): Promise<QueryResult<FolderOption[]>> {
  return withDb(async (db) => {
    const { data, error } = await db
      .from("folders")
      .select("id, name, path")
      .eq("project_id", projectId)
      .order("path");
    if (error) return { state: "error", message: LOAD_ERROR_MESSAGE };
    return { state: "ok", data: (data ?? []) as FolderOption[] };
  });
}

/* ---------------------------------------------------------------------------
   Arquivos
   ------------------------------------------------------------------------- */

export async function listFiles(
  filters: { projectId?: string; folderId?: string; status?: string; clientId?: string; q?: string } = {},
): Promise<QueryResult<FileRow[]>> {
  return withDb(async (db) => {
    const q = searchTerm(filters.q);

    let query = db.from("files").select("*, projects(name), folders(name), clients(name)");
    if (q) query = query.or(`name.ilike.${q},description.ilike.${q}`);
    if (filters.projectId) query = query.eq("project_id", filters.projectId);
    if (filters.folderId) query = query.eq("folder_id", filters.folderId);
    if (filters.status) query = query.eq("status", filters.status);
    if (filters.clientId) query = query.eq("client_id", filters.clientId);

    const { data, error } = await query.order("created_at", { ascending: false }).limit(300);
    if (error) return { state: "error", message: LOAD_ERROR_MESSAGE };

    const rows = (data ?? []) as Array<
      FileRecord & { projects: unknown; folders: unknown; clients: unknown }
    >;
    return {
      state: "ok",
      data: rows.map((row) => ({
        ...row,
        project_name: relationName(row.projects),
        folder_name: relationName(row.folders),
        client_name: relationName(row.clients),
      })),
    };
  });
}

/* ---------------------------------------------------------------------------
   Aprovações
   ------------------------------------------------------------------------- */

export async function listApprovals(
  filters: { status?: string; projectId?: string } = {},
): Promise<QueryResult<ApprovalRow[]>> {
  return withDb(async (db) => {
    let query = db.from("approvals").select("*, files(name, current_version), projects(name), clients(name)");
    if (filters.status) query = query.eq("status", filters.status);
    if (filters.projectId) query = query.eq("project_id", filters.projectId);

    const { data, error } = await query
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) return { state: "error", message: LOAD_ERROR_MESSAGE };

    const rows = (data ?? []) as Array<
      Approval & { files: unknown; projects: unknown; clients: unknown }
    >;
    return {
      state: "ok",
      data: rows.map((row) => ({
        ...row,
        file_name: relationName(row.files),
        current_version: relationNumber(row.files, "current_version"),
        project_name: relationName(row.projects),
        client_name: relationName(row.clients),
      })),
    };
  });
}

/* ---------------------------------------------------------------------------
   Auditoria
   ------------------------------------------------------------------------- */

export type AuditFilters = {
  /** Busca livre em resumo/identificador. */
  q?: string;
  action?: string;
  actor?: string;
  entityType?: string;
  from?: string;
  to?: string;
  page?: number;
  pageSize?: number;
};

export type AuditPage = {
  rows: AuditRow[];
  actions: string[];
  total: number;
  page: number;
  pageSize: number;
  pages: number;
};

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export async function listAudit(filters: AuditFilters = {}): Promise<QueryResult<AuditPage>> {
  return withDb(async (db) => {
    const page = Math.max(1, filters.page ?? 1);
    const pageSize = Math.min(100, Math.max(10, filters.pageSize ?? 50));
    const actor = searchTerm(filters.actor);
    const action = searchTerm(filters.action);
    const q = searchTerm(filters.q);

    let query = db
      .from("audit_logs")
      .select(actor ? "*, profiles!inner(email, full_name)" : "*, profiles(email, full_name)", {
        count: "exact",
      });

    if (actor) query = query.ilike("profiles.email", actor);
    if (action) query = query.ilike("action", action);
    if (q) query = query.or(`summary.ilike.${q},entity_id.ilike.${q}`);
    if (filters.entityType) query = query.eq("entity_type", filters.entityType);
    if (filters.from && ISO_DATE.test(filters.from)) query = query.gte("created_at", filters.from);
    if (filters.to && ISO_DATE.test(filters.to)) {
      query = query.lte("created_at", `${filters.to}T23:59:59.999`);
    }

    const from = (page - 1) * pageSize;
    const { data, error, count } = await query
      .order("created_at", { ascending: false })
      .range(from, from + pageSize - 1);

    if (error) return { state: "error", message: LOAD_ERROR_MESSAGE };

    const actionsResult = await db
      .from("audit_logs")
      .select("action")
      .order("action")
      .limit(500);
    if (actionsResult.error) return { state: "error", message: LOAD_ERROR_MESSAGE };

    const rows = (data ?? []) as Array<
      AuditLog & { profiles: { email: string; full_name: string | null } | null }
    >;
    const actions = Array.from(
      new Set((actionsResult.data ?? []).map((row) => row.action)),
    ).sort();

    const total = count ?? rows.length;
    return {
      state: "ok",
      data: {
        rows: rows.map((row) => ({
          ...row,
          actor_email: row.profiles?.email ?? null,
          actor_name: row.profiles?.full_name ?? null,
        })),
        actions,
        total,
        page,
        pageSize,
        pages: Math.max(1, Math.ceil(total / pageSize)),
      },
    };
  });
}
