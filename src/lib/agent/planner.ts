/**
 * Interpretador determinístico da instrução em linguagem natural.
 *
 * Antes de chamar o modelo, este módulo identifica a OPERAÇÃO pretendida e
 * resolve cliente, projeto, pasta, arquivo e categoria contra o banco.
 *
 * Regra inegociável: quando falta informação ou o nome é ambíguo, a resposta
 * é UMA pergunta curta — nunca uma ação, nunca um chute.
 */

import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";
import type { AgentActionProposal } from "@/lib/types";

export type PlannedOperation = AgentActionProposal["operacao"];

export type NamedRef = { id: string; name: string };

export type PlanResolution = {
  operation: PlannedOperation;
  client: NamedRef | null;
  project: NamedRef | null;
  folder: NamedRef | null;
  file: NamedRef | null;
  category: NamedRef | null;
  /** Nome da pasta a criar (só para `criar_pasta`). */
  folderName: string | null;
};

export type PlanResult =
  | { kind: "question"; question: string }
  | { kind: "chat" }
  | { kind: "plan"; resolution: PlanResolution };

type ClientRow = { id: string; name: string };
type ProjectRow = { id: string; name: string; client_id: string | null };
type FileRow = { id: string; name: string; project_id: string };
type FolderRow = { id: string; name: string; project_id: string };
type CategoryRow = { id: string; name: string };

/** Operações que só avançam com um arquivo EXPLICITAMENTE localizado. */
const FILE_OPERATIONS: readonly PlannedOperation[] = [
  "enviar",
  "substituir",
  "excluir",
  "liberar",
];

const ASK_FILE: Record<string, string> = {
  enviar: "Nenhum arquivo localizado. Qual arquivo devo usar?",
  substituir: "Nenhum arquivo localizado. Qual arquivo devo substituir?",
  excluir: "Nenhum arquivo localizado. Qual arquivo devo excluir?",
  liberar: "Nenhum arquivo localizado. Qual arquivo devo liberar ao cliente?",
};

/**
 * Ordem importa: pistas mais específicas são testadas antes das genéricas.
 * Padrões rodam sobre o texto NORMALIZADO (sem acentos, minúsculas).
 */
const RULES: ReadonlyArray<readonly [PlannedOperation, RegExp]> = [
  [
    "criar_pasta",
    /\b(criar|crie|criamos|adicionar|adicione|nova|novo)\b[\s\S]{0,20}\bpasta\b|\bpasta\b[\s\S]{0,15}\b(chamada|nomeada)\b/,
  ],
  [
    "excluir",
    /\b(excluir|exclua|exclui|apagar|apague|deletar|delete|remover|remova|remove)\b/,
  ],
  [
    "substituir",
    /\b(substituir|substitua|substitui|trocar|troque|atualizar|atualize|replace|reenviar|reenvie|nova versao)\b/,
  ],
  [
    "liberar",
    /\b(liberar|libere|libera|disponibilizar|disponibilize|publicar|publique|publica)\b|\bdeixar\s+visivel\b|\b(para|pro|p)\s+o\s+cliente\b|\bao\s+cliente\b|\b(entregar|entregue|entrega)\s+(ao|para|pro)\s+cliente\b/,
  ],
  ["mover", /\b(mover|mova|move|mudar|mude|muda)\b/],
  [
    "enviar",
    /\b(enviar|envie|envia|anexar|anexe|anexa|subir|suba|mandar|mande|attach|upload)\b/,
  ],
];

/** Perguntas de procedimento são conversa, não uma operação a executar. */
const PROCEDURAL_QUESTION =
  /^(como|o que|oque|quando|por que|porque|qual a diferen|qual a forma|qual e a|posso|existe|existem|quem |onde |quais (sao|os|as)|devo |sera |seria |vale a pena)/;

/* ---------------------------------------------------------------------------
   Normalização e correspondência
   ------------------------------------------------------------------------- */

function normalize(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** O nome (normalizado) aparece como palavra inteira no texto? */
function phraseMatch(haystack: string, needle: string): boolean {
  const term = normalize(needle);
  if (term.length < 2) return false;
  const pattern = new RegExp(
    `(^|[^a-z0-9])${escapeRegExp(term)}([^a-z0-9]|$)`,
    "u",
  );
  return pattern.test(haystack);
}

function extractUuids(value: string): string[] {
  const matches = value.match(
    /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi,
  );
  return matches ? matches.map((id) => id.toLowerCase()) : [];
}

function byMention<T extends { id: string; name: string }>(
  haystack: string,
  uuids: string[],
  rows: T[],
): T[] {
  return rows.filter(
    (row) => phraseMatch(haystack, row.name) || uuids.includes(row.id.toLowerCase()),
  );
}

function listNames(refs: NamedRef[], max = 3): string {
  const names = refs.slice(0, max).map((ref) => `«${ref.name}»`);
  const rest = refs.length - names.length;
  const base = names.join(", ");
  return rest > 0 ? `${base} e mais ${rest}` : base;
}

function question(text: string): PlanResult {
  return { kind: "question", question: text };
}

function detectOperation(norm: string): PlannedOperation | null {
  for (const [operation, pattern] of RULES) {
    if (pattern.test(norm)) return operation;
  }
  return null;
}

/**
 * Extrai o nome da pasta a criar: aspas primeiro, depois o que vem após
 * "pasta". Retorna null quando nada utilizável foi encontrado — o chamador
 * pergunta o nome em vez de inventar um.
 */
function extractFolderName(raw: string): string | null {
  const quoted = raw.match(/[“"'«]([^”"'»]{1,60})[”"'»]/);
  if (quoted?.[1]) return cleanName(quoted[1]);

  const match = raw.match(
    /\bpasta\s+(?:chamada|nomeada|de nome)?\s*[:\-–]?\s*([^\.,;!?\n]{2,60})/i,
  );
  if (!match?.[1]) return null;

  const beforeContext = match[1].split(/\s+(?:no|na|em|para|do|da|com|e|neste|nesta)\s+/i)[0];
  return cleanName(beforeContext ?? match[1]);
}

function cleanName(value: string): string | null {
  const cleaned = value
    .replace(/^(uma|o|a|chamada|nomeada)\s+/i, "")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.length >= 2 ? cleaned.slice(0, 60) : null;
}

/* ---------------------------------------------------------------------------
   Planejamento
   ------------------------------------------------------------------------- */

export async function planInstruction(text: string): Promise<PlanResult> {
  const norm = normalize(text);

  if (PROCEDURAL_QUESTION.test(norm)) return { kind: "chat" };

  const operation = detectOperation(norm);
  if (!operation) return { kind: "chat" };

  const admin = supabaseAdmin();
  const [clientsR, projectsR, filesR, foldersR, categoriesR] = await Promise.all([
    admin.from("clients").select("id, name"),
    admin.from("projects").select("id, name, client_id"),
    admin.from("files").select("id, name, project_id"),
    admin.from("folders").select("id, name, project_id"),
    admin.from("categories").select("id, name").eq("kind", "file"),
  ]);

  for (const result of [clientsR, projectsR, filesR, foldersR, categoriesR]) {
    if (result.error) {
      throw new Error(
        `Não consegui consultar o banco para interpretar o pedido (${result.error.message}).`,
      );
    }
  }

  const clients = (clientsR.data ?? []) as ClientRow[];
  const projects = (projectsR.data ?? []) as ProjectRow[];
  const files = (filesR.data ?? []) as FileRow[];
  const folders = (foldersR.data ?? []) as FolderRow[];
  const categories = (categoriesR.data ?? []) as CategoryRow[];

  const uuids = extractUuids(norm);

  // 1. Cliente citado explicitamente.
  const mentionedClients = byMention(norm, uuids, clients);
  if (mentionedClients.length > 1) {
    return question(
      `Qual cliente devo usar — ${listNames(mentionedClients)}?`,
    );
  }
  let client: NamedRef | null = mentionedClients[0] ?? null;

  // 2. Projeto citado (restringido ao cliente, quando já conhecido).
  const projectPool = client
    ? projects.filter((row) => row.client_id === client?.id)
    : projects;
  const mentionedProjects = byMention(norm, uuids, projectPool);
  if (mentionedProjects.length > 1) {
    return question(`Qual projeto devo usar — ${listNames(mentionedProjects)}?`);
  }
  let project: NamedRef | null = mentionedProjects[0] ?? null;

  // 3. Projetos e clientes se derivam mutuamente quando só um foi citado.
  if (!client && project) {
    const projectRow = projects.find((row) => row.id === project?.id);
    const owner = clients.find((row) => row.id === projectRow?.client_id);
    if (owner) client = { id: owner.id, name: owner.name };
  }
  if (!client && clients.length === 1 && clients[0]) {
    client = { id: clients[0].id, name: clients[0].name };
  }

  if (client && !project) {
    const own = projects.filter((row) => row.client_id === client?.id);
    if (own.length === 1 && own[0]) {
      project = { id: own[0].id, name: own[0].name };
    } else if (own.length > 1) {
      return question(
        `Qual projeto do cliente ${client.name} — ${listNames(
          own.map((row) => ({ id: row.id, name: row.name })),
        )}?`,
      );
    } else if (own.length === 0) {
      return question(
        `O cliente ${client.name} ainda não tem projetos. Qual projeto devo usar?`,
      );
    }
  }

  if (!client) return question("Qual cliente devo usar?");
  if (!project) return question("Qual projeto devo usar?");

  const resolution: PlanResolution = {
    operation,
    client,
    project,
    folder: null,
    file: null,
    category: null,
    folderName: null,
  };

  // 4. Pasta citada (exibição) — opcional, nunca bloqueia.
  const projectFolders = folders.filter((row) => row.project_id === project?.id);
  const mentionedFolders = byMention(norm, uuids, projectFolders);
  if (mentionedFolders.length === 1 && mentionedFolders[0]) {
    resolution.folder = {
      id: mentionedFolders[0].id,
      name: mentionedFolders[0].name,
    };
  }

  // 5. Criar pasta: o NOME é obrigatório e nunca é inventado.
  if (operation === "criar_pasta") {
    const folderName = extractFolderName(text);
    if (!folderName) return question("Qual nome a pasta deve ter?");
    resolution.folderName = folderName;
    return { kind: "plan", resolution };
  }

  // 6. Operações com arquivo: exigem arquivo localizado de forma explícita.
  if (operation === "mover" || FILE_OPERATIONS.includes(operation)) {
    const projectFiles = files.filter((row) => row.project_id === project?.id);
    const mentionedFiles = byMention(norm, uuids, projectFiles);

    if (mentionedFiles.length > 1) {
      return question(`Qual arquivo devo usar — ${listNames(mentionedFiles)}?`);
    }
    if (mentionedFiles.length === 0 || !mentionedFiles[0]) {
      return question(
        ASK_FILE[operation] ?? "Nenhum arquivo localizado. Qual arquivo devo usar?",
      );
    }

    resolution.file = {
      id: mentionedFiles[0].id,
      name: mentionedFiles[0].name,
    };

    if (operation === "mover") {
      const mentionedCategories = byMention(norm, uuids, categories);
      if (mentionedCategories.length > 1) {
        return question(
          `Qual categoria devo aplicar — ${listNames(mentionedCategories)}?`,
        );
      }
      if (mentionedCategories.length === 0 || !mentionedCategories[0]) {
        return question("Qual categoria devo aplicar?");
      }
      resolution.category = {
        id: mentionedCategories[0].id,
        name: mentionedCategories[0].name,
      };
    }

    return { kind: "plan", resolution };
  }

  return { kind: "plan", resolution };
}
