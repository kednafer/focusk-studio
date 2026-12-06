import { configStatus, env } from "@/lib/env";
import { isSupabaseConfigured } from "@/lib/data/portfolio";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Health check para monitoramento de disponibilidade.
 * Não expõe segredos: apenas presença/ausência de configuração.
 */
export async function GET() {
  const status = configStatus();

  const body = {
    status: "ok" as const,
    time: new Date().toISOString(),
    version: process.env.npm_package_version ?? "0.1.0",
    environment: process.env.NODE_ENV,
    checks: {
      database: isSupabaseConfigured() ? "configured" : "not_configured",
      ai: env.aiProvider && env.aiApiKey ? "configured" : "not_configured",
      email: env.emailProvider ? "configured" : "not_configured",
      payments: env.paymentsEnabled ? "enabled" : "disabled",
      monitoring: env.sentryDsn ? "configured" : "not_configured",
    },
    integrations: status.map((s) => ({
      service: s.service,
      configured: s.configured,
      missing: s.missing,
    })),
  };

  return Response.json(body, {
    status: 200,
    headers: { "Cache-Control": "no-store" },
  });
}
