import "server-only";
import { env } from "@/lib/env";
import { log } from "@/lib/api";

export type SendEmailInput = {
  to: string;
  subject: string;
  text: string;
  html?: string;
};

/**
 * E-mail transacional.
 *
 * Provedores suportados (EMAIL_PROVIDER):
 *   - "resend"  → API REST do Resend (requer EMAIL_API_KEY)
 *   - "console" → apenas registra em log; NENHUM e-mail é enviado
 *   - indefinido → envio desativado
 *
 * Nunca envia senha em texto puro: os fluxos de autenticação usam links
 * mágicos do Supabase, não e-mails com credenciais.
 */
export async function sendEmail(input: SendEmailInput): Promise<{
  sent: boolean;
  reason?: string;
}> {
  const provider = env.emailProvider;

  if (!provider) {
    return { sent: false, reason: "EMAIL_PROVIDER não configurado." };
  }

  if (provider === "console") {
    log.info("email.console_mode", { to: input.to, subject: input.subject });
    return { sent: false, reason: "Modo console: e-mail apenas registrado em log." };
  }

  if (provider === "resend") {
    if (!env.emailApiKey) {
      return { sent: false, reason: "EMAIL_API_KEY ausente." };
    }

    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.emailApiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: env.emailFrom,
          to: [input.to],
          subject: input.subject,
          text: input.text,
          ...(input.html ? { html: input.html } : {}),
        }),
      });

      if (!response.ok) {
        const detail = await response.text().catch(() => "");
        log.error("email.send_failed", { status: response.status, detail: detail.slice(0, 300) });
        return { sent: false, reason: `Provedor respondeu ${response.status}.` };
      }

      log.info("email.sent", { to: input.to, subject: input.subject });
      return { sent: true };
    } catch (err) {
      log.error("email.exception", { error: err instanceof Error ? err.message : "unknown" });
      return { sent: false, reason: "Falha de conexão com o provedor." };
    }
  }

  return { sent: false, reason: `Provedor desconhecido: ${provider}.` };
}

/** Fila de notificações já gravadas no banco — usado pelo painel. */
export async function notify(params: {
  type: string;
  recipient: string;
  subject: string;
  body: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  try {
    const { supabaseAdmin } = await import("@/lib/supabase/admin");
    const admin = supabaseAdmin();

    await admin.from("notifications").insert({
      type: params.type,
      recipient: params.recipient,
      subject: params.subject,
      body: params.body,
      metadata: params.metadata ?? {},
      status: "queued",
    });

    const result = await sendEmail({
      to: params.recipient,
      subject: params.subject,
      text: params.body,
    });

    if (result.sent) {
      await admin
        .from("notifications")
        .update({ status: "sent", sent_at: new Date().toISOString() })
        .eq("recipient", params.recipient)
        .eq("subject", params.subject)
        .eq("status", "queued");
    } else if (result.reason) {
      log.warn("notify.not_sent", { reason: result.reason, type: params.type });
    }
  } catch (err) {
    log.error("notify.failed", { error: err instanceof Error ? err.message : "unknown" });
  }
}
