/**
 * Cliente do provedor de IA (sem SDK — apenas `fetch` nativo).
 *
 * Lê `AI_PROVIDER` (openai | anthropic | google), `AI_API_KEY`, `AI_MODEL`,
 * `AI_BASE_URL` e `AI_MAX_TOOL_CALLS_PER_RUN` via `src/lib/env.ts`.
 *
 * Regras:
 *  - Sem chave configurada, `getAIConfig()` devolve `ok:false` com a lista do
 *    que falta. `requireAIConfig()` lança `NotConfiguredError` — a interface
 *    mostra instruções de configuração. NADA é simulado.
 *  - Nenhuma chave é logada ou devolvida em erro; mensagens de erro do
 *    provedor são higienizadas antes de sair deste módulo.
 */

import "server-only";
import { log } from "@/lib/api";
import { env } from "@/lib/env";

export type AIProvider = "openai" | "anthropic" | "google";

export type AIConfig = {
  provider: AIProvider;
  apiKey: string;
  model: string;
  baseUrl: string;
  maxToolCalls: number;
};

export type GetAIConfigResult =
  | { ok: true; config: AIConfig }
  | { ok: false; missing: string[] };

const PROVIDERS: readonly AIProvider[] = ["openai", "anthropic", "google"];

const DEFAULT_BASE_URL: Record<AIProvider, string> = {
  openai: "https://api.openai.com/v1",
  anthropic: "https://api.anthropic.com",
  google: "https://generativelanguage.googleapis.com/v1beta",
};

/** Erro tipado: integração de IA não configurada. A UI mostra como configurar. */
export class NotConfiguredError extends Error {
  readonly code = "not_configured" as const;
  readonly missing: string[];

  constructor(missing: string[]) {
    super("Agente de IA não configurado.");
    this.name = "NotConfiguredError";
    this.missing = missing;
  }
}

/** Erro do provedor (rede, status HTTP, resposta inválida). Sem segredos. */
export class AIProviderError extends Error {
  readonly code = "provider_error" as const;
  readonly provider: AIProvider;
  readonly status: number;

  constructor(provider: AIProvider, status: number, detail: string) {
    super(detail);
    this.name = "AIProviderError";
    this.provider = provider;
    this.status = status;
  }
}

/** Estado honesto da integração: o que falta, sem expor valores. */
export function getAIConfig(): GetAIConfigResult {
  const missing: string[] = [];

  if (!env.aiProvider) {
    missing.push("AI_PROVIDER");
  } else if (!PROVIDERS.includes(env.aiProvider as AIProvider)) {
    missing.push("AI_PROVIDER (use openai, anthropic ou google)");
  }

  if (!env.aiApiKey) missing.push("AI_API_KEY");
  if (!env.aiModel) missing.push("AI_MODEL");

  if (missing.length > 0) return { ok: false, missing };

  const provider = env.aiProvider as AIProvider;
  const rawMax = Number(env.aiMaxToolCalls);
  const maxToolCalls =
    Number.isFinite(rawMax) && rawMax >= 1 ? Math.min(Math.floor(rawMax), 50) : 12;

  return {
    ok: true,
    config: {
      provider,
      apiKey: env.aiApiKey as string,
      model: env.aiModel as string,
      baseUrl: (env.aiBaseUrl ?? DEFAULT_BASE_URL[provider]).replace(/\/+$/, ""),
      maxToolCalls,
    },
  };
}

/** Lança `NotConfiguredError` quando a integração não está pronta. */
export function requireAIConfig(): AIConfig {
  const result = getAIConfig();
  if (!result.ok) throw new NotConfiguredError(result.missing);
  return result.config;
}

/* ---------------------------------------------------------------------------
   Modelo interno de conversa (independente do provedor)
   ------------------------------------------------------------------------- */

export type LlmToolSpec = {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
};

export type LlmToolCall = {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
};

export type LlmMessage =
  | { role: "user"; content: string }
  | { role: "assistant"; content: string; toolCalls: LlmToolCall[] }
  | { role: "tool"; callId: string; name: string; content: string };

export type ChatResult = {
  text: string;
  toolCalls: Array<{ name: string; args: string }>;
};

export type RunChatInput = {
  config: AIConfig;
  system: string;
  messages: LlmMessage[];
  tools: LlmToolSpec[];
  executeTool: (call: LlmToolCall) => Promise<string>;
};

const LIMIT_MESSAGE =
  "Atingi o limite de chamadas de ferramentas desta execução. " +
  "Posso continuar na próxima mensagem — ou confirme as propostas pendentes.";

const EMPTY_MESSAGE =
  "O provedor de IA não devolveu texto nesta execução. Tente novamente.";

function truncate(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, max)}…` : value;
}

/**
 * Loop de conversa com ferramentas: chama o provedor, executa as ferramentas
 * solicitadas e repete até a resposta final ou até `config.maxToolCalls`.
 */
export async function runChat(input: RunChatInput): Promise<ChatResult> {
  const { config, system, messages, tools, executeTool } = input;
  const history: LlmMessage[] = [...messages];
  const executed: Array<{ name: string; args: string }> = [];

  for (;;) {
    const response = await requestChat(config, system, history, tools);

    if (response.toolCalls.length === 0) {
      return {
        text: response.text.trim() || EMPTY_MESSAGE,
        toolCalls: executed,
      };
    }

    if (executed.length >= config.maxToolCalls) {
      return { text: response.text.trim() || LIMIT_MESSAGE, toolCalls: executed };
    }

    history.push({
      role: "assistant",
      content: response.text,
      toolCalls: response.toolCalls,
    });

    for (const call of response.toolCalls) {
      let result: string;
      try {
        result = await executeTool(call);
      } catch (err) {
        result = `A ferramenta ${call.name} falhou: ${
          err instanceof Error ? err.message : "erro desconhecido"
        }`;
      }

      executed.push({
        name: call.name,
        args: truncate(JSON.stringify(call.arguments ?? {}), 600),
      });

      history.push({
        role: "tool",
        callId: call.id,
        name: call.name,
        content: truncate(result, 6000),
      });
    }
  }
}

type ProviderResponse = { text: string; toolCalls: LlmToolCall[] };

async function requestChat(
  config: AIConfig,
  system: string,
  messages: LlmMessage[],
  tools: LlmToolSpec[],
): Promise<ProviderResponse> {
  switch (config.provider) {
    case "openai":
      return callOpenAI(config, system, messages, tools);
    case "anthropic":
      return callAnthropic(config, system, messages, tools);
    case "google":
      return callGoogle(config, system, messages, tools);
  }
}

/* ---------------------------------------------------------------------------
   Transporte comum
   ------------------------------------------------------------------------- */

function sanitizeBody(raw: string, apiKey: string): string {
  let text = raw;
  if (apiKey) text = text.split(apiKey).join("[ocultado]");
  text = text.replace(/sk-[A-Za-z0-9_-]{8,}/g, "[ocultado]");
  return truncate(text.replace(/\s+/g, " ").trim(), 300) || "sem detalhes";
}

async function postJSON(
  provider: AIConfig,
  url: string,
  headers: Record<string, string>,
  body: unknown,
): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(60_000),
    });
  } catch {
    log.warn("agent.llm_network_error", { provider: provider.provider });
    throw new AIProviderError(
      provider.provider,
      0,
      `Não consegui me conectar ao provedor de IA (${provider.provider}). Verifique a rede e o AI_BASE_URL.`,
    );
  }

  const raw = await response.text();

  if (!response.ok) {
    log.warn("agent.llm_http_error", {
      provider: provider.provider,
      status: response.status,
    });
    throw new AIProviderError(
      provider.provider,
      response.status,
      `O provedor de IA (${provider.provider}) respondeu ${response.status}: ${sanitizeBody(
        raw,
        provider.apiKey,
      )}`,
    );
  }

  try {
    return JSON.parse(raw) as unknown;
  } catch {
    throw new AIProviderError(
      provider.provider,
      response.status,
      "O provedor de IA devolveu uma resposta inválida.",
    );
  }
}

/* ---------------------------------------------------------------------------
   openai — POST {base}/chat/completions
   ------------------------------------------------------------------------- */

type OpenAIMessage = Record<string, unknown>;

function toOpenAIMessages(messages: LlmMessage[]): OpenAIMessage[] {
  return messages.map((message) => {
    if (message.role === "user") {
      return { role: "user", content: message.content };
    }
    if (message.role === "tool") {
      return {
        role: "tool",
        tool_call_id: message.callId,
        content: message.content,
      };
    }

    const out: OpenAIMessage = {
      role: "assistant",
      content: message.content || null,
    };
    if (message.toolCalls.length > 0) {
      out.tool_calls = message.toolCalls.map((call) => ({
        id: call.id,
        type: "function",
        function: {
          name: call.name,
          arguments: JSON.stringify(call.arguments ?? {}),
        },
      }));
    }
    return out;
  });
}

async function callOpenAI(
  config: AIConfig,
  system: string,
  messages: LlmMessage[],
  tools: LlmToolSpec[],
): Promise<ProviderResponse> {
  const body = await postJSON(
    config,
    `${config.baseUrl}/chat/completions`,
    { authorization: `Bearer ${config.apiKey}` },
    {
      model: config.model,
      messages: [{ role: "system", content: system }, ...toOpenAIMessages(messages)],
      tools: tools.map((tool) => ({
        type: "function",
        function: {
          name: tool.name,
          description: tool.description,
          parameters: tool.parameters,
        },
      })),
    },
  );

  const record = asRecord(body);
  const choices = Array.isArray(record?.choices) ? record.choices : [];
  const first = asRecord(choices[0]);
  const message = asRecord(first?.message);

  const content = typeof message?.content === "string" ? message.content : "";
  const rawCalls = Array.isArray(message?.tool_calls) ? message.tool_calls : [];

  const toolCalls: LlmToolCall[] = [];
  for (const raw of rawCalls) {
    const call = asRecord(raw);
    const fn = asRecord(call?.function);
    if (typeof fn?.name !== "string") continue;
    toolCalls.push({
      id: typeof call?.id === "string" ? call.id : `call_${toolCalls.length}`,
      name: fn.name,
      arguments: parseArguments(fn.arguments),
    });
  }

  return { text: content, toolCalls };
}

/* ---------------------------------------------------------------------------
   anthropic — POST {base}/v1/messages
   ------------------------------------------------------------------------- */

type AnthropicBlock = Record<string, unknown>;

function toAnthropicMessages(
  messages: LlmMessage[],
): Array<{ role: "user" | "assistant"; content: AnthropicBlock[] }> {
  const out: Array<{ role: "user" | "assistant"; content: AnthropicBlock[] }> = [];

  for (const message of messages) {
    let role: "user" | "assistant";
    let blocks: AnthropicBlock[];

    if (message.role === "user") {
      role = "user";
      blocks = [{ type: "text", text: message.content }];
    } else if (message.role === "assistant") {
      role = "assistant";
      blocks = [];
      if (message.content) blocks.push({ type: "text", text: message.content });
      for (const call of message.toolCalls) {
        blocks.push({
          type: "tool_use",
          id: call.id,
          name: call.name,
          input: call.arguments ?? {},
        });
      }
    } else {
      role = "user";
      blocks = [
        { type: "tool_result", tool_use_id: message.callId, content: message.content },
      ];
    }

    if (blocks.length === 0) continue;

    const previous = out[out.length - 1];
    if (previous && previous.role === role) {
      previous.content.push(...blocks);
    } else {
      out.push({ role, content: blocks });
    }
  }

  return out;
}

async function callAnthropic(
  config: AIConfig,
  system: string,
  messages: LlmMessage[],
  tools: LlmToolSpec[],
): Promise<ProviderResponse> {
  const body = await postJSON(
    config,
    `${config.baseUrl}/v1/messages`,
    {
      "x-api-key": config.apiKey,
      "anthropic-version": "2023-06-01",
    },
    {
      model: config.model,
      max_tokens: 2048,
      system,
      messages: toAnthropicMessages(messages),
      tools: tools.map((tool) => ({
        name: tool.name,
        description: tool.description,
        input_schema: tool.parameters,
      })),
    },
  );

  const record = asRecord(body);
  const content = Array.isArray(record?.content) ? record.content : [];

  let text = "";
  const toolCalls: LlmToolCall[] = [];

  for (const rawBlock of content) {
    const block = asRecord(rawBlock);
    if (block?.type === "text" && typeof block.text === "string") {
      text += block.text;
    } else if (block?.type === "tool_use" && typeof block.name === "string") {
      toolCalls.push({
        id: typeof block.id === "string" ? block.id : `tool_${toolCalls.length}`,
        name: block.name,
        arguments: asRecord(block.input) ?? {},
      });
    }
  }

  return { text, toolCalls };
}

/* ---------------------------------------------------------------------------
   google — POST {base}/models/{model}:generateContent
   ------------------------------------------------------------------------- */

type GoogleContent = { role: "user" | "model"; parts: Record<string, unknown>[] };

function toGoogleContents(messages: LlmMessage[]): GoogleContent[] {
  const out: GoogleContent[] = [];

  for (const message of messages) {
    let role: "user" | "model";
    let parts: Record<string, unknown>[];

    if (message.role === "user") {
      role = "user";
      parts = [{ text: message.content }];
    } else if (message.role === "assistant") {
      role = "model";
      parts = [];
      if (message.content) parts.push({ text: message.content });
      for (const call of message.toolCalls) {
        parts.push({ functionCall: { name: call.name, args: call.arguments ?? {} } });
      }
    } else {
      role = "user";
      parts = [
        {
          functionResponse: {
            name: message.name,
            response: { output: message.content },
          },
        },
      ];
    }

    if (parts.length === 0) continue;

    const previous = out[out.length - 1];
    if (previous && previous.role === role) {
      previous.parts.push(...parts);
    } else {
      out.push({ role, parts });
    }
  }

  return out;
}

async function callGoogle(
  config: AIConfig,
  system: string,
  messages: LlmMessage[],
  tools: LlmToolSpec[],
): Promise<ProviderResponse> {
  const url = `${config.baseUrl}/models/${encodeURIComponent(
    config.model,
  )}:generateContent`;

  const body = await postJSON(
    config,
    url,
    { "x-goog-api-key": config.apiKey },
    {
      systemInstruction: { parts: [{ text: system }] },
      contents: toGoogleContents(messages),
      tools: [{ functionDeclarations: tools.map(toGoogleDeclaration) }],
    },
  );

  const record = asRecord(body);
  const candidates = Array.isArray(record?.candidates) ? record.candidates : [];
  const candidate = asRecord(candidates[0]);
  const content = asRecord(candidate?.content);
  const parts = Array.isArray(content?.parts) ? content.parts : [];

  let text = "";
  const toolCalls: LlmToolCall[] = [];

  for (const rawPart of parts) {
    const part = asRecord(rawPart);
    if (typeof part?.text === "string") {
      text += part.text;
    } else {
      const call = asRecord(part?.functionCall);
      if (call && typeof call.name === "string") {
        toolCalls.push({
          id: `g_${toolCalls.length}_${Date.now()}`,
          name: call.name,
          arguments: asRecord(call.args) ?? {},
        });
      }
    }
  }

  if (text === "" && toolCalls.length === 0) {
    const feedback = asRecord(record?.promptFeedback);
    const blockReason = feedback?.blockReason;
    if (typeof blockReason === "string" && blockReason) {
      throw new AIProviderError(
        config.provider,
        200,
        `O provedor bloqueou a resposta (${blockReason}). Reformule o pedido.`,
      );
    }
  }

  return { text, toolCalls };
}

/**
 * Google espera `parameters` como Schema proto-JSON: `type` em MAIÚSCULAS e
 * apenas campos suportados. Converte o JSON Schema draft-07 gerado pelo zod.
 */
function toGoogleDeclaration(tool: LlmToolSpec): Record<string, unknown> {
  return {
    name: tool.name,
    description: tool.description,
    parameters: toGoogleSchema(tool.parameters),
  };
}

const GOOGLE_TYPE_MAP: Record<string, string> = {
  object: "OBJECT",
  array: "ARRAY",
  string: "STRING",
  number: "NUMBER",
  integer: "INTEGER",
  boolean: "BOOLEAN",
  null: "NULL",
};

const GOOGLE_SCHEMA_KEYS = new Set([
  "type",
  "format",
  "title",
  "description",
  "nullable",
  "enum",
  "properties",
  "required",
  "items",
  "minItems",
  "maxItems",
]);

function toGoogleSchema(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(toGoogleSchema);
  if (!node || typeof node !== "object") return node;

  const source = node as Record<string, unknown>;
  const out: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(source)) {
    if (!GOOGLE_SCHEMA_KEYS.has(key)) continue;

    if (key === "type" && typeof value === "string") {
      out.type = GOOGLE_TYPE_MAP[value] ?? value.toUpperCase();
    } else if (key === "properties" && value && typeof value === "object") {
      const props = value as Record<string, unknown>;
      const mapped: Record<string, unknown> = {};
      for (const [propName, propValue] of Object.entries(props)) {
        mapped[propName] = toGoogleSchema(propValue);
      }
      out.properties = mapped;
    } else if (key === "items") {
      out.items = toGoogleSchema(value);
    } else {
      out[key] = value;
    }
  }

  return out;
}

/* ---------------------------------------------------------------------------
   Utilitários
   ------------------------------------------------------------------------- */

function asRecord(value: unknown): Record<string, unknown> | undefined {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return undefined;
}

function parseArguments(raw: unknown): Record<string, unknown> {
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }
  if (typeof raw === "string" && raw.trim() !== "") {
    try {
      const parsed: unknown = JSON.parse(raw);
      const record = asRecord(parsed);
      return record ?? {};
    } catch {
      return {};
    }
  }
  return {};
}
