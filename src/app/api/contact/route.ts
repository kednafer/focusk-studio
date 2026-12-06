import { z } from "zod";
import { isSupabaseConfigured } from "@/lib/data/portfolio";
import { env } from "@/lib/env";
import { audit, clientIp, fail, log, ok, parseBody, rateLimit, serverError } from "@/lib/api";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { sendEmail } from "@/lib/email";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
  name: z.string().trim().min(2, "Informe seu nome.").max(120),
  contact: z.string().trim().min(3, "Informe um contato válido.").max(200),
  message: z.string().trim().min(10, "Conte um pouco mais sobre o projeto.").max(4000),
});

/**
 * Formulário de contato público.
 *
 * - Valida a entrada com zod.
 * - Limita requisições por IP.
 * - Registra a mensagem como notificação pendente.
 * - Envia e-mail SOMENTE se o provedor estiver configurado; caso contrário
 *   responde com honestidade em vez de fingir que enviou.
 */
export async function POST(request: Request) {
  const ip = clientIp(request);
  const limit = rateLimit(`contact:${ip}`, 5, 60_000);

  if (!limit.allowed) {
    return fail(
      `Muitas tentativas. Tente novamente em ${limit.retryAfterSec}s.`,
      429,
      { retryAfter: limit.retryAfterSec },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail("Corpo da requisição inválido.", 400);
  }

  const parsed = parseBody(schema, body);
  if (!parsed) return fail("Revise os campos e envie novamente.", 422);

  const emailConfigured = Boolean(env.emailProvider && env.emailApiKey);

  try {
    if (isSupabaseConfigured()) {
      const admin = supabaseAdmin();
      const { error } = await admin.from("notifications").insert({
        type: "contact",
        recipient: parsed.contact,
        subject: `Novo contato — ${parsed.name}`,
        body: parsed.message,
        metadata: { name: parsed.name, source: "site" },
        status: "queued",
      });

      if (error) {
        log.error("contact.insert_failed", { error: error.message });
      }
    }

    if (emailConfigured) {
      await sendEmail({
        to: env.adminEmails[0] ?? parsed.contact,
        subject: `Novo contato no site — ${parsed.name}`,
        text: `Nome: ${parsed.name}\nContato: ${parsed.contact}\n\n${parsed.message}`,
      });
    }

    await audit({
      action: "contact_message",
      entityType: "notifications",
      summary: `Mensagem de contato recebida de ${parsed.name}`,
      metadata: { name: parsed.name, emailConfigured },
    });

    log.info("contact.received", { name: parsed.name, emailConfigured });

    return ok({
      delivered: emailConfigured,
      message: emailConfigured
        ? "Mensagem recebida. Retornamos pelo contato informado."
        : "Mensagem registrada. O e-mail ainda não está configurado, então " +
          "preferimos não prometer envio — fale também pelo Instagram @focusk.studio.",
    });
  } catch (err) {
    log.error("contact.failed", { error: err instanceof Error ? err.message : "unknown" });
    return serverError();
  }
}
