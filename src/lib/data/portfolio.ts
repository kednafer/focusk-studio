import "server-only";
import { env } from "@/lib/env";
import { portfolioPublicUrl } from "@/lib/storage-url";
import { DEMO_PROJECTS, type DemoProject } from "@/lib/content/demo";

export type ContentSource = "database" | "demo" | "empty";

export type PortfolioImage = {
  /** URL pública pronta para exibição. */
  url: string;
  /** Texto alternativo acessível. */
  alt: string;
};

export type PortfolioProject = {
  slug: string;
  client: string;
  name: string;
  summary: string;
  description: string | null;
  category: string | null;
  tags: string[];
  status: string;
  year: string;
  accent: string;
  coverUrl: string | null;
  /** Galeria visual do case (mockups, aplicações, detalhes). */
  images: PortfolioImage[];
  deliverables: string[];
  process: { step: string; title: string; text: string }[];
  published: boolean;
};

export type PortfolioResult = {
  projects: PortfolioProject[];
  source: ContentSource;
  /** Mensagem honesta exibida ao visitante quando não há banco configurado. */
  notice: string | null;
};

export function isSupabaseConfigured(): boolean {
  return Boolean(env.supabaseUrl && env.supabaseAnonKey);
}

/**
 * Projetos publicados no portfólio.
 *
 * - Com Supabase configurado: lê `projects` filtrando `published = true`
 *   (RLS garante que projetos não publicados jamais aparecem).
 * - Sem Supabase: usa o conteúdo fictício de demonstração, sempre com aviso
 *   visível. Nada é apresentado como projeto real.
 */
export async function getPublishedProjects(): Promise<PortfolioResult> {
  if (!isSupabaseConfigured()) {
    return {
      projects: DEMO_PROJECTS.map(fromDemo),
      source: "demo",
      notice:
        "Modo demonstração: o banco de dados ainda não foi configurado. " +
        "Os projetos abaixo são fictícios e servem apenas para visualizar o layout.",
    };
  }

  try {
    // Leitura pública acontece no servidor com service_role, filtrando
    // explicitamente `published = true` — o anon não tem policy (0002_rls.sql).
    const { supabaseAdmin } = await import("@/lib/supabase/admin");
    const supabase = supabaseAdmin();

    const { data, error } = await supabase
      .from("projects")
      .select("id, slug, name, summary, description, category, tags, status, accent_color, cover_url, published, created_at, delivered_at, clients(name)")
      .eq("published", true)
      .order("sort_order", { ascending: false });

    if (error) {
      console.warn("[FOCUSK] Falha ao ler projetos:", error.message);
      return {
        projects: [],
        source: "empty",
        notice: "Não foi possível carregar os projetos agora. Tente novamente em instantes.",
      };
    }

    const rows = data ?? [];

    // Galeria é opcional: se a migration 0009 ainda não foi aplicada, o site
    // continua funcionando com as capas procedurais em vez de quebrar.
    const imagesByProject = new Map<string, PortfolioImage[]>();
    const projectIds = rows.map((row) => row.id as string).filter(Boolean);
    if (projectIds.length > 0) {
      const imagesResult = await supabase
        .from("project_images")
        .select("project_id, storage_path, alt, sort_order")
        .in("project_id", projectIds)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true });

      if (imagesResult.error) {
        console.warn(
          "[FOCUSK] Galeria indisponível (rode a migration 0009):",
          imagesResult.error.message,
        );
      } else {
        for (const image of imagesResult.data ?? []) {
          const url = portfolioPublicUrl(image.storage_path as string);
          if (!url) continue;

          const projectId = image.project_id as string;
          const list = imagesByProject.get(projectId) ?? [];
          list.push({ url, alt: (image.alt as string | null) ?? "" });
          imagesByProject.set(projectId, list);
        }
      }
    }

    const projects = rows.map((row) => {
      // PostgREST devolve relação to-one como objeto ou array, dependendo da
      // configuração — normalizamos sem assumir forma.
      const relation = row.clients as unknown as
        | { name: string }
        | { name: string }[]
        | null;
      const client = Array.isArray(relation)
        ? (relation[0]?.name ?? "")
        : (relation?.name ?? "");

      const images = (imagesByProject.get(row.id as string) ?? []).map((image) => ({
        ...image,
        alt: image.alt || `Projeto ${row.name}`,
      }));

      return {
        slug: row.slug,
        client,
        name: row.name,
        summary: row.summary ?? "",
        description: row.description,
        category: row.category,
        tags: row.tags ?? [],
        status: row.status,
        year: String(row.delivered_at ?? row.created_at ?? "").slice(0, 4),
        accent: row.accent_color ?? "#F94B20",
        coverUrl: (row.cover_url as string | null) ?? images[0]?.url ?? null,
        images,
        deliverables: [],
        process: [],
        published: row.published,
      } satisfies PortfolioProject;
    });

    return {
      projects,
      source: projects.length ? "database" : "empty",
      notice: projects.length
        ? null
        : "Nenhum projeto publicado até o momento. Novos trabalhos entram aqui assim que forem liberados.",
    };
  } catch (err) {
    console.warn("[FOCUSK] Banco indisponível:", err instanceof Error ? err.message : err);
    return {
      projects: [],
      source: "empty",
      notice: "Não foi possível carregar os projetos agora. Tente novamente em instantes.",
    };
  }
}

/** Detalhe de um projeto pelo slug (público apenas se publicado). */
export async function getProject(slug: string): Promise<PortfolioProject | null> {
  const { projects } = await getPublishedProjects();
  return projects.find((p) => p.slug === slug) ?? null;
}

/**
 * Indicadores — SOMENTE dados reais cadastrados.
 * Sem banco configurado, retorna null e a seção é ocultada.
 */
export async function getStats(): Promise<{
  total: number;
  delivered: number;
  inProgress: number;
  categories: number;
  clients: number;
} | null> {
  if (!isSupabaseConfigured()) return null;

  try {
    const { supabaseAdmin } = await import("@/lib/supabase/admin");
    const supabase = supabaseAdmin();

    const [projects, clients] = await Promise.all([
      supabase
        .from("projects")
        .select("status, category, published")
        .eq("published", true),
      supabase.from("clients").select("id", { count: "exact", head: true }).eq("status", "active"),
    ]);

    if (projects.error) return null;

    const rows = projects.data ?? [];
    const categories = new Set(rows.map((r) => r.category).filter(Boolean));

    return {
      total: rows.length,
      delivered: rows.filter((r) => r.status === "delivered").length,
      inProgress: rows.filter((r) => r.status === "in_progress" || r.status === "review").length,
      categories: categories.size,
      clients: clients.count ?? 0,
    };
  } catch {
    return null;
  }
}

function fromDemo(d: DemoProject): PortfolioProject {
  return {
    slug: d.slug,
    client: d.client,
    name: d.name,
    summary: d.summary,
    description: d.description,
    category: d.category,
    tags: d.tags,
    status: d.status,
    year: d.year,
    accent: d.accent,
    coverUrl: null,
    images: [],
    deliverables: d.deliverables,
    process: d.process,
    published: true,
  };
}
