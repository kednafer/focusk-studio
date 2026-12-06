/**
 * Acesso tipado às variáveis de ambiente.
 *
 * Regras:
 *  - Variáveis NEXT_PUBLIC_* são embutidas no bundle do navegador e jamais
 *    podem conter segredos.
 *  - Chaves de servidor (service role, IA, e-mail, pagamento) são lidas apenas
 *    em módulos server-only; importar este módulo em Client Component é erro.
 *  - Ausência de configuração NUNCA é mascarada: `configStatus()` relata
 *    exatamente o que falta, para o painel exibir "não configurado".
 */

const serverOnlyKeys = [
  "SUPABASE_SERVICE_ROLE_KEY",
  "AI_API_KEY",
  "EMAIL_API_KEY",
  "PAYMENTS_SECRET_KEY",
  "PAYMENTS_WEBHOOK_SECRET",
  "SENTRY_DSN",
] as const;

export type ServerOnlyKey = (typeof serverOnlyKeys)[number];

export type ServiceKey =
  | "supabase"
  | "ai"
  | "email"
  | "payments"
  | "monitoring";

function read(name: string): string | undefined {
  const value = process.env[name];
  if (value === undefined || value.trim() === "" || value.startsWith("cole-aqui") || value.startsWith("SEU-")) {
    return undefined;
  }
  return value;
}

export function optional(name: string): string | undefined {
  return read(name);
}

export function required(name: string): string {
  const value = read(name);
  if (!value) {
    throw new Error(
      `Variável de ambiente obrigatória ausente: ${name}. Consulte .env.example e a documentação de configuração.`,
    );
  }
  return value;
}

export const env = {
  // público
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
  siteName: process.env.NEXT_PUBLIC_SITE_NAME ?? "FOCUSK STUDIO",
  instagram: process.env.NEXT_PUBLIC_INSTAGRAM_HANDLE ?? "@focusk.studio",
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,

  // servidor
  serviceRoleKey: read("SUPABASE_SERVICE_ROLE_KEY"),
  aiProvider: read("AI_PROVIDER"),
  aiApiKey: read("AI_API_KEY"),
  aiModel: read("AI_MODEL"),
  aiBaseUrl: read("AI_BASE_URL"),
  aiMaxToolCalls: Number(process.env.AI_MAX_TOOL_CALLS_PER_RUN ?? 12),
  emailProvider: read("EMAIL_PROVIDER"),
  emailApiKey: read("EMAIL_API_KEY"),
  emailFrom: process.env.EMAIL_FROM ?? "FOCUSK STUDIO <noreply@localhost>",
  paymentsEnabled: process.env.PAYMENTS_ENABLED === "true",
  paymentsProvider: read("PAYMENTS_PROVIDER"),
  paymentsPublicKey: read("PAYMENTS_PUBLIC_KEY"),
  paymentsSecretKey: read("PAYMENTS_SECRET_KEY"),
  paymentsWebhookSecret: read("PAYMENTS_WEBHOOK_SECRET"),
  paymentsMode: process.env.PAYMENTS_MODE ?? "sandbox",
  sentryDsn: read("SENTRY_DSN"),
  logLevel: process.env.LOG_LEVEL ?? "info",
  adminEmails: (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean),
};

export type ConfigStatus = {
  service: ServiceKey;
  label: string;
  configured: boolean;
  /** O que falta, em linguagem clara, para configurar. */
  missing: string[];
  /** O que o sistema faz enquanto não estiver configurado. */
  fallback: string;
};

/**
 * Estado real de cada integração. Usado pelo painel administrativo para
 * mostrar "não configurado" em vez de fingir que está conectado.
 */
export function configStatus(): ConfigStatus[] {
  const supabaseMissing: string[] = [];
  if (!env.supabaseUrl) supabaseMissing.push("NEXT_PUBLIC_SUPABASE_URL");
  if (!env.supabaseAnonKey) supabaseMissing.push("NEXT_PUBLIC_SUPABASE_ANON_KEY");
  if (!env.serviceRoleKey) supabaseMissing.push("SUPABASE_SERVICE_ROLE_KEY");

  const aiMissing: string[] = [];
  if (!env.aiProvider) aiMissing.push("AI_PROVIDER");
  if (!env.aiApiKey) aiMissing.push("AI_API_KEY");
  if (!env.aiModel) aiMissing.push("AI_MODEL");

  const emailMissing: string[] = [];
  if (!env.emailProvider) emailMissing.push("EMAIL_PROVIDER");
  if (env.emailProvider !== "console" && !env.emailApiKey) emailMissing.push("EMAIL_API_KEY");

  const payMissing: string[] = [];
  if (!env.paymentsEnabled) payMissing.push("PAYMENTS_ENABLED=false");
  if (!env.paymentsProvider) payMissing.push("PAYMENTS_PROVIDER");
  if (!env.paymentsSecretKey) payMissing.push("PAYMENTS_SECRET_KEY");
  if (!env.paymentsWebhookSecret) payMissing.push("PAYMENTS_WEBHOOK_SECRET");

  const monitorMissing: string[] = [];
  if (!env.sentryDsn) monitorMissing.push("SENTRY_DSN");

  return [
    {
      service: "supabase",
      label: "Banco de dados e autenticação",
      configured: supabaseMissing.length === 0,
      missing: supabaseMissing,
      fallback: "Sem essas chaves o site roda apenas com conteúdo estático; login e área do cliente ficam indisponíveis.",
    },
    {
      service: "ai",
      label: "Agente de IA privado",
      configured: aiMissing.length === 0,
      missing: aiMissing,
      fallback: "O chat do painel fica em modo 'sem integração' e explica como configurar. Nenhuma resposta é simulada.",
    },
    {
      service: "email",
      label: "E-mail transacional",
      configured: emailMissing.length === 0,
      missing: emailMissing,
      fallback: env.emailProvider === "console"
        ? "Modo console: e-mails são apenas registrados em log, nenhum é enviado."
        : "Convites, recuperação de senha e avisos não são enviados.",
    },
    {
      service: "payments",
      label: "Pagamentos e assinaturas",
      configured: env.paymentsEnabled && payMissing.filter((m) => m !== "PAYMENTS_ENABLED=false").length === 0,
      missing: payMissing,
      fallback: "Módulo integrado porém DESATIVADO: nenhum checkout é criado e nenhuma cobrança é processada.",
    },
    {
      service: "monitoring",
      label: "Monitoramento de erros",
      configured: monitorMissing.length === 0,
      missing: monitorMissing,
      fallback: "Logs locais apenas (LOG_LEVEL). Sem envio centralizado de erros.",
    },
  ];
}

export function assertServerOnly(key: ServerOnlyKey): void {
  if (!(serverOnlyKeys as readonly string[]).includes(key)) {
    throw new Error(`Chave de servidor desconhecida: ${key}.`);
  }
  if (typeof window !== "undefined") {
    throw new Error(`Variável de servidor "${key}" acessada no navegador.`);
  }
}
