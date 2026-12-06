/**
 * Ferramentas do agente de IA — escopo MÍNIMO de operações administrativas.
 *
 * Regras de segurança aplicadas em todas as ferramentas:
 *  - argumentos validados com zod (IDs explícitos, nada implícito);
 *  - existência e pertencimento (cliente/projeto/pasta) verificados antes de
 *    qualquer proposta;
 *  - ferramentas de escrita NÃO executam: criam uma proposta com status
 *    `proposed` em `agent_actions`, executada só após confirmação da
 *    administradora (`executor.ts`);
 *  - nenhum arquivo é presumido: sem arquivo anexado/selecionado a resposta
 *    é "nenhum arquivo localizado" + pergunta qual usar;
 *  - sem contorno de RLS, sem credenciais, sem dados fora do escopo admin.
 */

import "server-only";
import { z } from "zod";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { createProposal } from "@/lib/agent/proposal";
import {
  findClient,
  findFile,
  findFolder,
  findProject,
  folderPath,
  projectContext,
  safeFolderName,
  type FolderInfo,
} from "@/lib/agent/db";
import type { PlanResolution } from "@/lib/agent/planner";
import type { AgentActionRow, StoredProposal } from "@/lib/agent/types";

export type ToolContext = {
  adminId: string;
  conversationId: string;
  plan: PlanResolution | null;
};

export type ToolOutcome = {
  content: string;
  proposalId?: string;
};

export type AgentTool = {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  run: (rawArgs: unknown, ctx: ToolContext) => Promise<ToolOutcome>;
};

const OPERATION_LABEL: Record<StoredProposal["operacao"], string> = {
  enviar: "enviar/anexar arquivo",
  substituir: "substituir versão do arquivo",
  excluir: "excluir arquivo",
  liberar: "liberar arquivo ao cliente",
  criar_pasta: "criar pasta",
  mover: "mover/reenquadrar arquivo",
  consulta: "consulta (sem alteração)",
};

/* ---------------------------------------------------------------------------
   Utilitários
   ------------------------------------------------------------------------- */

const uuidSchema = z.uuid("Informe um ID válido (UUID).");

function firstIssue(error: z.ZodError): string {
  const issue = error.issues[0];
  if (!issue) return "revise os parâmetros.";
  return issue.path.length
    ? `${issue.path.join(".")}: ${issue.message}`
    : issue.message;
}

function params(schema: z.ZodType): Record<string, unknown> {
  const raw = z.toJSONSchema(schema, {
    target: "draft-07",
  }) as unknown as Record<string, unknown>;
  const out: Record<string, unknown> = { ...raw };
  delete out["$schema"];
  return out;
}

function normalize(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function createdContent(action: AgentActionRow): string {
  const proposal = action.proposal;
  const details = [
    `cliente ${proposal.cliente ?? "—"}`,
    `projeto ${proposal.projeto ?? "—"}`,
    proposal.pasta ? `pasta ${proposal.pasta}` : null,
    proposal.arquivo ? `arquivo ${proposal.arquivo}` : null,
    proposal.categoria ? `categoria ${proposal.categoria}` : null,
    proposal.versao ? `versão ${proposal.versao}` : null,
    proposal.visivelAoCliente ? "visível ao cliente" : "não visível ao cliente",
  ]
    .filter((part): part is string => part !== null)
    .join(" · ");

  return [
    `Proposta registrada (ação ${action.id}) — NADA foi executado ainda.`,
    `Operação: ${OPERATION_LABEL[proposal.operacao]}. Resumo: ${details}.`,
    proposal.justificativa ? `Justificativa: ${proposal.justificativa}` : null,
    "A operação só será executada depois da sua confirmação explícita em “Ações propostas”.",
  ]
    .filter((part): part is string => part !== null)
    .join("\n");
}

/* ---------------------------------------------------------------------------
   Ferramentas de leitura
   ------------------------------------------------------------------------- */

const listClients: AgentTool = {
  name: "list_clients",
  description:
    "Lista os clientes cadastrados com id e nome. Use para obter o ID explícito antes de qualquer operação.",
  parameters: params(z.object({})),
  run: async () => {
    const admin = supabaseAdmin();
    const { data, error } = await admin
      .from("clients")
      .select("id, name, status")
      .order("name", { ascending: true })
      .limit(100);
    if (error) return { content: `Falha ao listar clientes: ${error.message}` };

    const rows = (data ?? []) as Array<{ id: string; name: string; status: string }>;
    if (rows.length === 0) return { content: "Nenhum cliente cadastrado." };

    return {
      content: rows
        .map((row) => `- ${row.name} (id: ${row.id}, status: ${row.status})`)
        .join("\n"),
    };
  },
};

const listProjects: AgentTool = {
  name: "list_projects",
  description:
    "Lista projetos. Se informar clientId, lista só os projetos daquele cliente. Sem clientId, usa o cliente já resolvido no contexto quando houver.",
  parameters: params(
    z.object({
      clientId: uuidSchema.optional().describe("ID do cliente (UUID)"),
    }),
  ),
  run: async (rawArgs, ctx) => {
    const parsed = z
      .object({ clientId: uuidSchema.optional() })
      .safeParse(rawArgs ?? {});
    if (!parsed.success) return { content: `Argumentos inválidos: ${firstIssue(parsed.error)}` };

    const admin = supabaseAdmin();
    const clientId = parsed.data.clientId ?? ctx.plan?.client?.id;

    let query = admin
      .from("projects")
      .select("id, name, client_id, status")
      .order("name", { ascending: true })
      .limit(100);

    if (clientId) {
      const client = await findClient(admin, clientId);
      if (!client) return { content: "Cliente não encontrado. Use list_clients para ver os IDs válidos." };
      query = admin
        .from("projects")
        .select("id, name, client_id, status")
        .eq("client_id", clientId)
        .order("name", { ascending: true })
        .limit(100);
    }

    const { data, error } = await query;
    if (error) return { content: `Falha ao listar projetos: ${error.message}` };

    const rows = (data ?? []) as Array<{
      id: string;
      name: string;
      client_id: string | null;
      status: string;
    }>;
    if (rows.length === 0) return { content: "Nenhum projeto encontrado para esse escopo." };

    return {
      content: rows
        .map((row) => `- ${row.name} (id: ${row.id}, status: ${row.status})`)
        .join("\n"),
    };
  },
};

const listFolders: AgentTool = {
  name: "list_folders",
  description:
    "Lista as pastas de um projeto com id, nome e caminho. Obrigatório informar projectId.",
  parameters: params(
    z.object({
      projectId: uuidSchema.describe("ID do projeto (UUID)"),
    }),
  ),
  run: async (rawArgs) => {
    const parsed = z.object({ projectId: uuidSchema }).safeParse(rawArgs ?? {});
    if (!parsed.success) return { content: `Argumentos inválidos: ${firstIssue(parsed.error)}` };

    const admin = supabaseAdmin();
    const project = await findProject(admin, parsed.data.projectId);
    if (!project) return { content: "Projeto não encontrado. Use list_projects para ver os IDs válidos." };

    const { data, error } = await admin
      .from("folders")
      .select("id, name, path, parent_id")
      .eq("project_id", project.id)
      .order("path", { ascending: true })
      .limit(200);
    if (error) return { content: `Falha ao listar pastas: ${error.message}` };

    const rows = (data ?? []) as Array<{ id: string; name: string; path: string }>;
    if (rows.length === 0) {
      return { content: `O projeto ${project.name} ainda não tem pastas.` };
    }
    return {
      content: rows
        .map((row) => `- ${row.path} (id: ${row.id})`)
        .join("\n"),
    };
  },
};

const listFiles: AgentTool = {
  name: "list_files",
  description:
    "Lista arquivos de um projeto (opcionalmente de uma pasta ou com um status específico). Retorna IDs explícitos.",
  parameters: params(
    z.object({
      projectId: uuidSchema.describe("ID do projeto (UUID)"),
      folderId: uuidSchema.optional().describe("ID da pasta (UUID)"),
      status: z
        .enum(["internal", "pending", "approved", "released"])
        .optional()
        .describe("Filtro de status do arquivo"),
    }),
  ),
  run: async (rawArgs) => {
    const parsed = z
      .object({
        projectId: uuidSchema,
        folderId: uuidSchema.optional(),
        status: z.enum(["internal", "pending", "approved", "released"]).optional(),
      })
      .safeParse(rawArgs ?? {});
    if (!parsed.success) return { content: `Argumentos inválidos: ${firstIssue(parsed.error)}` };

    const admin = supabaseAdmin();
    const project = await findProject(admin, parsed.data.projectId);
    if (!project) return { content: "Projeto não encontrado. Use list_projects para ver os IDs válidos." };

    if (parsed.data.folderId) {
      const folder = await findFolder(admin, parsed.data.folderId);
      if (!folder || folder.project_id !== project.id) {
        return { content: "A pasta informada não pertence a esse projeto." };
      }
    }

    let query = admin
      .from("files")
      .select(
        "id, name, folder_id, status, is_visible_to_client, current_version, category",
      )
      .eq("project_id", project.id)
      .order("name", { ascending: true })
      .limit(200);

    if (parsed.data.folderId) query = query.eq("folder_id", parsed.data.folderId);
    if (parsed.data.status) query = query.eq("status", parsed.data.status);

    const { data, error } = await query;
    if (error) return { content: `Falha ao listar arquivos: ${error.message}` };

    const rows = (data ?? []) as Array<{
      id: string;
      name: string;
      status: string;
      is_visible_to_client: boolean;
      current_version: number;
      category: string | null;
    }>;
    if (rows.length === 0) return { content: "Nenhum arquivo encontrado para esse escopo." };

    return {
      content: rows
        .map((row) => {
          const category = row.category ? `, categoria ${row.category}` : "";
          return (
            `- ${row.name} (id: ${row.id}, status: ${row.status}, versão ${row.current_version}, ` +
            `${row.is_visible_to_client ? "visível ao cliente" : "interno"}${category})`
          );
        })
        .join("\n"),
    };
  },
};

const findFileTool: AgentTool = {
  name: "find_file",
  description:
    "Procura arquivos por nome e/ou escopo (projeto ou cliente). Se nada for localizado, a resposta será 'nenhum arquivo localizado' — pergunte qual arquivo usar em vez de inventar.",
  parameters: params(
    z.object({
      name: z.string().trim().min(1).max(120).describe("Trecho do nome do arquivo"),
      projectId: uuidSchema.optional().describe("Restringe a um projeto (UUID)"),
      clientId: uuidSchema.optional().describe("Restringe a um cliente (UUID)"),
    }),
  ),
  run: async (rawArgs) => {
    const parsed = z
      .object({
        name: z.string().trim().min(1).max(120),
        projectId: uuidSchema.optional(),
        clientId: uuidSchema.optional(),
      })
      .safeParse(rawArgs ?? {});
    if (!parsed.success) return { content: `Argumentos inválidos: ${firstIssue(parsed.error)}` };

    const admin = supabaseAdmin();
    let query = admin
      .from("files")
      .select("id, name, project_id, status, is_visible_to_client, current_version")
      .order("updated_at", { ascending: false })
      .limit(200);

    if (parsed.data.projectId) {
      const project = await findProject(admin, parsed.data.projectId);
      if (!project) return { content: "Projeto não encontrado. Use list_projects para ver os IDs válidos." };
      query = query.eq("project_id", project.id);
    }
    if (parsed.data.clientId) {
      const client = await findClient(admin, parsed.data.clientId);
      if (!client) return { content: "Cliente não encontrado. Use list_clients para ver os IDs válidos." };
      query = query.eq("client_id", client.id);
    }

    const { data, error } = await query;
    if (error) return { content: `Falha ao buscar arquivos: ${error.message}` };

    const needle = normalize(parsed.data.name);
    const rows = ((data ?? []) as Array<{
      id: string;
      name: string;
      status: string;
      is_visible_to_client: boolean;
      current_version: number;
    }>).filter((row) => normalize(row.name).includes(needle));

    if (rows.length === 0) {
      return {
        content:
          "Nenhum arquivo localizado com esse critério. Não vou inventar um arquivo — qual arquivo devo usar?",
      };
    }

    if (rows.length > 10) {
      return {
        content: `${rows.length} arquivos localizados. Seja mais específico no nome. Primeiros: \n${rows
          .slice(0, 10)
          .map((row) => `- ${row.name} (id: ${row.id}, status: ${row.status})`)
          .join("\n")}`,
      };
    }

    return {
      content: rows
        .map(
          (row) =>
            `- ${row.name} (id: ${row.id}, status: ${row.status}, versão ${row.current_version}, ` +
            `${row.is_visible_to_client ? "visível ao cliente" : "interno"})`,
        )
        .join("\n"),
    };
  },
};

const queryPending: AgentTool = {
  name: "query_pending",
  description:
    "Lista arquivos com status 'pending' (aguardando aprovação/liberação), opcionalmente limitados a um projeto ou cliente.",
  parameters: params(
    z.object({
      projectId: uuidSchema.optional().describe("ID do projeto (UUID)"),
      clientId: uuidSchema.optional().describe("ID do cliente (UUID)"),
    }),
  ),
  run: async (rawArgs) => runStatusQuery(rawArgs, "pending", "pendente"),
};

const queryDelivered: AgentTool = {
  name: "query_delivered",
  description:
    "Lista arquivos com status 'released' (já liberados ao cliente), opcionalmente limitados a um projeto ou cliente.",
  parameters: params(
    z.object({
      projectId: uuidSchema.optional().describe("ID do projeto (UUID)"),
      clientId: uuidSchema.optional().describe("ID do cliente (UUID)"),
    }),
  ),
  run: async (rawArgs) => runStatusQuery(rawArgs, "released", "liberado"),
};

async function runStatusQuery(
  rawArgs: unknown,
  status: "pending" | "released",
  label: string,
): Promise<ToolOutcome> {
  const parsed = z
    .object({ projectId: uuidSchema.optional(), clientId: uuidSchema.optional() })
    .safeParse(rawArgs ?? {});
  if (!parsed.success) return { content: `Argumentos inválidos: ${firstIssue(parsed.error)}` };

  const admin = supabaseAdmin();
  let query = admin
    .from("files")
    .select("id, name, project_id, status, is_visible_to_client, updated_at")
    .eq("status", status)
    .order("updated_at", { ascending: false })
    .limit(100);

  if (parsed.data.projectId) {
    const project = await findProject(admin, parsed.data.projectId);
    if (!project) return { content: "Projeto não encontrado. Use list_projects para ver os IDs válidos." };
    query = query.eq("project_id", project.id);
  }
  if (parsed.data.clientId) {
    const client = await findClient(admin, parsed.data.clientId);
    if (!client) return { content: "Cliente não encontrado. Use list_clients para ver os IDs válidos." };
    const projects = await admin
      .from("projects")
      .select("id")
      .eq("client_id", client.id)
      .limit(100);
    if (projects.error) return { content: `Falha ao consultar projetos: ${projects.error.message}` };
    const ids = ((projects.data ?? []) as Array<{ id: string }>).map((row) => row.id);
    if (ids.length === 0) return { content: `O cliente ${client.name} não tem projetos.` };
    query = query.in("project_id", ids);
  }

  const { data, error } = await query;
  if (error) return { content: `Falha na consulta: ${error.message}` };

  const rows = (data ?? []) as Array<{
    id: string;
    name: string;
    is_visible_to_client: boolean;
  }>;
  if (rows.length === 0) return { content: `Nenhum arquivo ${label} encontrado.` };

  return {
    content: rows
      .map(
        (row) =>
          `- ${row.name} (id: ${row.id}, ${row.is_visible_to_client ? "visível ao cliente" : "não visível"})`,
      )
      .join("\n"),
  };
}

/* ---------------------------------------------------------------------------
   Ferramentas de escrita → criam PROPOSTA, nunca executam
   ------------------------------------------------------------------------- */

const createFolder: AgentTool = {
  name: "create_folder",
  description:
    "Propõe criar uma pasta em um projeto. NÃO cria nada: registra uma proposta que depende de confirmação da administradora.",
  parameters: params(
    z.object({
      projectId: uuidSchema.describe("ID do projeto (UUID)"),
      name: z.string().trim().min(1).max(60).describe("Nome da pasta"),
      parentFolderId: uuidSchema
        .optional()
        .describe("ID da pasta pai (UUID); omitir para raiz do projeto"),
    }),
  ),
  run: async (rawArgs, ctx) => {
    const parsed = z
      .object({
        projectId: uuidSchema,
        name: z.string().trim().min(1).max(60),
        parentFolderId: uuidSchema.optional(),
      })
      .safeParse(rawArgs ?? {});
    if (!parsed.success) return { content: `Argumentos inválidos: ${firstIssue(parsed.error)}` };

    const admin = supabaseAdmin();
    const context = await projectContext(admin, parsed.data.projectId);
    if (!context) {
      return { content: "Projeto não encontrado. Use list_projects para obter um ID válido." };
    }

    let parent: FolderInfo | null = null;
    if (parsed.data.parentFolderId) {
      parent = await findFolder(admin, parsed.data.parentFolderId);
      if (!parent || parent.project_id !== context.project.id) {
        return { content: "A pasta pai não pertence a esse projeto. Use list_folders para ver os IDs válidos." };
      }
    }

    const path = folderPath(parent?.path ?? null, parsed.data.name);
    const { data: duplicate, error: dupError } = await admin
      .from("folders")
      .select("id")
      .eq("project_id", context.project.id)
      .eq("path", path)
      .maybeSingle();
    if (dupError) return { content: `Falha ao verificar pastas existentes: ${dupError.message}` };
    if (duplicate) {
      return { content: `Já existe uma pasta com esse caminho (${path}) neste projeto. Nada foi criado.` };
    }

    const proposal: StoredProposal = {
      cliente: context.client?.name ?? null,
      projeto: context.project.name,
      pasta: safeFolderName(parsed.data.name),
      arquivo: null,
      nome: safeFolderName(parsed.data.name),
      visivelAoCliente: false,
      operacao: "criar_pasta",
      justificativa: `Criar a pasta “${safeFolderName(parsed.data.name)}” ${
        parent ? `dentro de “${parent.name}”` : "na raiz"
      } do projeto ${context.project.name}.`,
      refs: {
        clientId: context.client?.id ?? null,
        projectId: context.project.id,
        parentFolderId: parent?.id ?? null,
      },
    };

    const action = await createProposal({
      conversationId: ctx.conversationId,
      adminId: ctx.adminId,
      actionType: "create_folder",
      proposal,
      clientId: context.client?.id ?? null,
      projectId: context.project.id,
    });

    return { content: createdContent(action), proposalId: action.id };
  },
};

const uploadOrAttachFile: AgentTool = {
  name: "upload_or_attach_file",
  description:
    "Propõe enviar/anexar um arquivo a um projeto (arquivo existente via fileId, ou novo registro via storagePath + name). NÃO executa. Sem fileId nem storagePath, responde que nenhum arquivo foi localizado e pergunta qual usar — nunca invente um arquivo.",
  parameters: params(
    z.object({
      projectId: uuidSchema.describe("ID do projeto (UUID)"),
      fileId: uuidSchema
        .optional()
        .describe("ID de um arquivo já existente no sistema (UUID)"),
      folderId: uuidSchema.optional().describe("ID da pasta de destino (UUID)"),
      name: z
        .string()
        .trim()
        .min(1)
        .max(160)
        .optional()
        .describe("Nome do arquivo (obrigatório junto com storagePath)"),
      storagePath: z
        .string()
        .trim()
        .min(3)
        .max(400)
        .optional()
        .describe("Caminho no storage do novo arquivo (obrigatório sem fileId)"),
      mimeType: z.string().trim().min(3).max(120).optional(),
      description: z.string().trim().max(500).optional(),
      categoria: z.string().trim().max(60).optional(),
    }),
  ),
  run: async (rawArgs, ctx) => {
    const parsed = z
      .object({
        projectId: uuidSchema,
        fileId: uuidSchema.optional(),
        folderId: uuidSchema.optional(),
        name: z.string().trim().min(1).max(160).optional(),
        storagePath: z.string().trim().min(3).max(400).optional(),
        mimeType: z.string().trim().min(3).max(120).optional(),
        description: z.string().trim().max(500).optional(),
        categoria: z.string().trim().max(60).optional(),
      })
      .safeParse(rawArgs ?? {});
    if (!parsed.success) return { content: `Argumentos inválidos: ${firstIssue(parsed.error)}` };

    const admin = supabaseAdmin();
    const context = await projectContext(admin, parsed.data.projectId);
    if (!context) {
      return { content: "Projeto não encontrado. Use list_projects para obter um ID válido." };
    }

    let folder: FolderInfo | null = null;
    if (parsed.data.folderId) {
      folder = await findFolder(admin, parsed.data.folderId);
      if (!folder || folder.project_id !== context.project.id) {
        return { content: "A pasta informada não pertence a esse projeto. Use list_folders para ver os IDs válidos." };
      }
    }

    // Caminho 1: arquivo EXISTENTE selecionado explicitamente.
    if (parsed.data.fileId) {
      const file = await findFile(admin, parsed.data.fileId);
      if (!file) {
        return {
          content:
            "Nenhum arquivo localizado com esse ID. Qual arquivo devo usar? (use find_file ou list_files)",
        };
      }
      if (file.project_id !== context.project.id) {
        return { content: `O arquivo “${file.name}” pertence a outro projeto. Informe um arquivo deste projeto.` };
      }

      const proposal: StoredProposal = {
        cliente: context.client?.name ?? null,
        projeto: context.project.name,
        pasta: folder?.name ?? null,
        arquivo: file.name,
        nome: file.name,
        descricao: parsed.data.description ?? null,
        categoria: parsed.data.categoria ?? file.category,
        visivelAoCliente: parsed.data.categoria ? false : file.is_visible_to_client,
        operacao: "enviar",
        justificativa: `Anexar o arquivo “${file.name}”${
          folder ? ` na pasta “${folder.name}”` : " no projeto"
        } ${context.project.name}.`,
        refs: {
          clientId: context.client?.id ?? file.client_id ?? null,
          projectId: context.project.id,
          fileId: file.id,
          targetFolderId: folder?.id ?? null,
        },
      };

      const action = await createProposal({
        conversationId: ctx.conversationId,
        adminId: ctx.adminId,
        actionType: "attach_file",
        proposal,
        clientId: proposal.refs.clientId ?? null,
        projectId: context.project.id,
      });

      return { content: createdContent(action), proposalId: action.id };
    }

    // Caminho 2: NOVO arquivo com caminho explícito informado pela administradora.
    if (parsed.data.storagePath && parsed.data.name) {
      const proposal: StoredProposal = {
        cliente: context.client?.name ?? null,
        projeto: context.project.name,
        pasta: folder?.name ?? null,
        arquivo: parsed.data.name,
        nome: parsed.data.name,
        descricao: parsed.data.description ?? null,
        categoria: parsed.data.categoria ?? null,
        visivelAoCliente: false,
        operacao: "enviar",
        justificativa: `Registrar o novo arquivo “${parsed.data.name}”${
          folder ? ` na pasta “${folder.name}”` : " no projeto"
        } ${context.project.name}.`,
        refs: {
          clientId: context.client?.id ?? null,
          projectId: context.project.id,
          folderId: folder?.id ?? null,
          storagePath: parsed.data.storagePath,
          mimeType: parsed.data.mimeType ?? null,
        },
      };

      const action = await createProposal({
        conversationId: ctx.conversationId,
        adminId: ctx.adminId,
        actionType: "upload_file",
        proposal,
        clientId: context.client?.id ?? null,
        projectId: context.project.id,
      });

      return { content: createdContent(action), proposalId: action.id };
    }

    // Sem arquivo anexado/selecionado: nunca inventar um envio.
    return {
      content:
        "Nenhum arquivo localizado. Não recebi nem um arquivo existente (fileId) nem um caminho de envio (storagePath + name). " +
        "Qual arquivo devo usar?",
    };
  },
};

const replaceFileVersion: AgentTool = {
  name: "replace_file_version",
  description:
    "Propõe substituir a versão atual de um arquivo por um novo conteúdo (storagePath). NÃO executa: registra proposta para confirmação. Sem o caminho do novo arquivo, pergunta qual usar.",
  parameters: params(
    z.object({
      fileId: uuidSchema.describe("ID do arquivo existente (UUID)"),
      storagePath: z
        .string()
        .trim()
        .min(3)
        .max(400)
        .optional()
        .describe("Caminho no storage do arquivo novo"),
      note: z.string().trim().max(300).optional().describe("Observação da versão"),
      mimeType: z.string().trim().min(3).max(120).optional(),
    }),
  ),
  run: async (rawArgs, ctx) => {
    const parsed = z
      .object({
        fileId: uuidSchema,
        storagePath: z.string().trim().min(3).max(400).optional(),
        note: z.string().trim().max(300).optional(),
        mimeType: z.string().trim().min(3).max(120).optional(),
      })
      .safeParse(rawArgs ?? {});
    if (!parsed.success) return { content: `Argumentos inválidos: ${firstIssue(parsed.error)}` };

    const admin = supabaseAdmin();
    const file = await findFile(admin, parsed.data.fileId);
    if (!file) {
      return {
        content: "Nenhum arquivo localizado com esse ID. Qual arquivo devo substituir?",
      };
    }

    if (!parsed.data.storagePath) {
      return {
        content: `Preciso do caminho do novo conteúdo (storagePath) para substituir “${file.name}”. Qual arquivo devo usar?`,
      };
    }

    const context = await projectContext(admin, file.project_id);
    const nextVersion = file.current_version + 1;

    const proposal: StoredProposal = {
      cliente: context?.client?.name ?? null,
      projeto: context?.project.name ?? null,
      pasta: null,
      arquivo: file.name,
      versao: `v${file.current_version} → v${nextVersion}`,
      nome: file.name,
      descricao: parsed.data.note ?? null,
      categoria: file.category,
      visivelAoCliente: file.is_visible_to_client,
      operacao: "substituir",
      justificativa: `Substituir a versão v${file.current_version} de “${file.name}” pela v${nextVersion}.`,
      refs: {
        fileId: file.id,
        projectId: file.project_id,
        clientId: file.client_id ?? context?.client?.id ?? null,
        storagePath: parsed.data.storagePath,
        mimeType: parsed.data.mimeType ?? null,
        note: parsed.data.note ?? null,
      },
    };

    const action = await createProposal({
      conversationId: ctx.conversationId,
      adminId: ctx.adminId,
      actionType: "replace_file_version",
      proposal,
      clientId: proposal.refs.clientId ?? null,
      projectId: file.project_id,
    });

    return { content: createdContent(action), proposalId: action.id };
  },
};

const setFileCategory: AgentTool = {
  name: "set_file_category",
  description:
    "Propõe mudar a categoria de um arquivo. NÃO executa: registra proposta para confirmação.",
  parameters: params(
    z.object({
      fileId: uuidSchema.describe("ID do arquivo (UUID)"),
      categoria: z.string().trim().min(1).max(60).describe("Nova categoria"),
    }),
  ),
  run: async (rawArgs, ctx) => {
    const parsed = z
      .object({ fileId: uuidSchema, categoria: z.string().trim().min(1).max(60) })
      .safeParse(rawArgs ?? {});
    if (!parsed.success) return { content: `Argumentos inválidos: ${firstIssue(parsed.error)}` };

    const admin = supabaseAdmin();
    const file = await findFile(admin, parsed.data.fileId);
    if (!file) {
      return { content: "Nenhum arquivo localizado com esse ID. Qual arquivo devo usar?" };
    }

    const context = await projectContext(admin, file.project_id);

    const proposal: StoredProposal = {
      cliente: context?.client?.name ?? null,
      projeto: context?.project.name ?? null,
      pasta: null,
      arquivo: file.name,
      categoria: parsed.data.categoria,
      nome: file.name,
      visivelAoCliente: file.is_visible_to_client,
      operacao: "mover",
      justificativa: `Mudar a categoria de “${file.name}” de ${file.category ?? "sem categoria"} para “${parsed.data.categoria}”.`,
      refs: {
        fileId: file.id,
        projectId: file.project_id,
        clientId: file.client_id ?? context?.client?.id ?? null,
      },
    };

    const action = await createProposal({
      conversationId: ctx.conversationId,
      adminId: ctx.adminId,
      actionType: "set_file_category",
      proposal,
      clientId: proposal.refs.clientId ?? null,
      projectId: file.project_id,
    });

    return { content: createdContent(action), proposalId: action.id };
  },
};

const releaseFileToClient: AgentTool = {
  name: "release_file_to_client",
  description:
    "Propõe liberar um arquivo para o cliente (visível na área do cliente). NÃO executa: registra proposta para confirmação.",
  parameters: params(
    z.object({
      fileId: uuidSchema.describe("ID do arquivo (UUID)"),
      visivel: z
        .boolean()
        .optional()
        .describe("Se ficará visível ao cliente (padrão: true)"),
    }),
  ),
  run: async (rawArgs, ctx) => {
    const parsed = z
      .object({ fileId: uuidSchema, visivel: z.boolean().optional() })
      .safeParse(rawArgs ?? {});
    if (!parsed.success) return { content: `Argumentos inválidos: ${firstIssue(parsed.error)}` };

    const admin = supabaseAdmin();
    const file = await findFile(admin, parsed.data.fileId);
    if (!file) {
      return {
        content: "Nenhum arquivo localizado com esse ID. Qual arquivo devo liberar?",
      };
    }

    const visible = parsed.data.visivel ?? true;
    const context = await projectContext(admin, file.project_id);

    const proposal: StoredProposal = {
      cliente: context?.client?.name ?? null,
      projeto: context?.project.name ?? null,
      pasta: null,
      arquivo: file.name,
      nome: file.name,
      categoria: file.category,
      visivelAoCliente: visible,
      operacao: "liberar",
      justificativa: `Liberar “${file.name}” ${visible ? "com visibilidade para o cliente" : "sem mudar a visibilidade"} no projeto ${context?.project.name ?? ""}.`.trim(),
      refs: {
        fileId: file.id,
        projectId: file.project_id,
        clientId: file.client_id ?? context?.client?.id ?? null,
      },
    };

    const action = await createProposal({
      conversationId: ctx.conversationId,
      adminId: ctx.adminId,
      actionType: "release_file",
      proposal,
      clientId: proposal.refs.clientId ?? null,
      projectId: file.project_id,
    });

    return { content: createdContent(action), proposalId: action.id };
  },
};

const deleteFile: AgentTool = {
  name: "delete_file",
  description:
    "Propõe excluir um arquivo (registro e versões). NUNCA executa sozinho: registra proposta para confirmação explícita da administradora.",
  parameters: params(
    z.object({
      fileId: uuidSchema.describe("ID do arquivo (UUID)"),
    }),
  ),
  run: async (rawArgs, ctx) => {
    const parsed = z.object({ fileId: uuidSchema }).safeParse(rawArgs ?? {});
    if (!parsed.success) return { content: `Argumentos inválidos: ${firstIssue(parsed.error)}` };

    const admin = supabaseAdmin();
    const file = await findFile(admin, parsed.data.fileId);
    if (!file) {
      return { content: "Nenhum arquivo localizado com esse ID. Qual arquivo devo excluir?" };
    }

    const context = await projectContext(admin, file.project_id);

    const proposal: StoredProposal = {
      cliente: context?.client?.name ?? null,
      projeto: context?.project.name ?? null,
      pasta: null,
      arquivo: file.name,
      nome: file.name,
      categoria: file.category,
      visivelAoCliente: false,
      operacao: "excluir",
      justificativa: `Excluir o arquivo “${file.name}”${file.is_visible_to_client ? " (está visível ao cliente)" : ""} do projeto ${context?.project.name ?? ""}.`.trim(),
      refs: {
        fileId: file.id,
        projectId: file.project_id,
        clientId: file.client_id ?? context?.client?.id ?? null,
      },
    };

    const action = await createProposal({
      conversationId: ctx.conversationId,
      adminId: ctx.adminId,
      actionType: "delete_file",
      proposal,
      clientId: proposal.refs.clientId ?? null,
      projectId: file.project_id,
    });

    return { content: createdContent(action), proposalId: action.id };
  },
};

/* ---------------------------------------------------------------------------
   Registro
   ------------------------------------------------------------------------- */

export const agentTools: readonly AgentTool[] = [
  listClients,
  listProjects,
  listFolders,
  listFiles,
  findFileTool,
  queryPending,
  queryDelivered,
  createFolder,
  uploadOrAttachFile,
  replaceFileVersion,
  setFileCategory,
  releaseFileToClient,
  deleteFile,
];

export function getTool(name: string): AgentTool | undefined {
  return agentTools.find((tool) => tool.name === name);
}
