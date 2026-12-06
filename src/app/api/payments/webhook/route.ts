import { NextResponse } from "next/server";
import { log } from "@/lib/api";
import { paymentsConfigured } from "@/lib/payments/provider";
import { verifyAsaas, verifyMercadoPago, verifyStripe } from "@/lib/payments/webhook";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Webhook de pagamentos — o "comprovante".
 *
 * Fluxo obrigatório:
 *   1. Lê o corpo BRUTO (necessário para HMAC).
 *   2. Valida a assinatura do provedor. Inválida → 401 e nada é gravado como
 *      processado.
 *   3. Grava o evento em `webhook_events` com `unique(provider, event_id)` —
 *      a violação de unicidade significa evento repetido e é ignorado
 *      (idempotência).
 *   4. Só depois altera o estado do pedido/assinatura.
 *
 * Sem `PAYMENTS_WEBHOOK_SECRET` o endpoint recusa tudo: não existe aceitação
 * "por segurança alternativa".
 */
export async function POST(request: Request) {
  const status = paymentsConfigured();

  if (!status.enabled) {
    return NextResponse.json(
      {
        ok: false,
        message:
          "Pagamentos desativados. Nenhum evento é aceito enquanto PAYMENTS_ENABLED não for true.",
      },
      { status: 403 },
    );
  }

  const raw = await request.text();

  let signatureValid = false;
  let signatureReason = "Provedor não reconhecido.";

  if (status.provider === "mercadopago") {
    const result = verifyMercadoPago(request, raw);
    signatureValid = result.valid;
    signatureReason = result.valid ? "" : result.reason;
  } else if (status.provider === "stripe") {
    const result = verifyStripe(request, raw);
    signatureValid = result.valid;
    signatureReason = result.valid ? "" : result.reason;
  } else if (status.provider === "asaas") {
    const result = verifyAsaas(request);
    signatureValid = result.valid;
    signatureReason = result.valid ? "" : result.reason;
  }

  if (!signatureValid) {
    log.warn("webhook.signature_invalid", { provider: status.provider, reason: signatureReason });
    return NextResponse.json(
      { ok: false, message: `Assinatura inválida: ${signatureReason}` },
      { status: 401 },
    );
  }

  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, message: "Corpo inválido." }, { status: 400 });
  }

  const { eventId, type } = extractEvent(status.provider!, payload);

  if (!eventId || !type) {
    log.warn("webhook.unrecognized_payload", { provider: status.provider });
    return NextResponse.json(
      { ok: false, message: "Payload não reconhecido." },
      { status: 400 },
    );
  }

  const { supabaseAdmin } = await import("@/lib/supabase/admin");
  const admin = supabaseAdmin();

  // Idempotência: a unicidade (provider, event_id) decide se já processamos.
  const { error: insertError } = await admin.from("webhook_events").insert({
    provider: status.provider,
    event_id: eventId,
    type,
    payload,
    signature_ok: true,
  });

  if (insertError) {
    if (insertError.code === "23505") {
      log.info("webhook.duplicate_ignored", { provider: status.provider, eventId, type });
      return NextResponse.json({ ok: true, data: { duplicate: true } });
    }

    log.error("webhook.insert_failed", { error: insertError.message });
    return NextResponse.json({ ok: false, message: "Falha ao registrar o evento." }, { status: 500 });
  }

  try {
    const outcome = await applyEvent(admin, status.provider!, type, payload);

    await admin
      .from("webhook_events")
      .update({
        processed_at: new Date().toISOString(),
        error: outcome.note ?? null,
      })
      .eq("provider", status.provider)
      .eq("event_id", eventId);

    log.info("webhook.processed", { provider: status.provider, type, outcome: outcome.summary });

    return NextResponse.json({ ok: true, data: { outcome: outcome.summary } });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Falha ao processar o evento.";

    await admin
      .from("webhook_events")
      .update({ error: message.slice(0, 500) })
      .eq("provider", status.provider)
      .eq("event_id", eventId);

    log.error("webhook.process_failed", { provider: status.provider, type, error: message });
    return NextResponse.json({ ok: false, message: "Falha ao processar o evento." }, { status: 500 });
  }
}

function extractEvent(
  provider: string,
  payload: Record<string, unknown>,
): { eventId: string | null; type: string | null } {
  if (provider === "stripe") {
    return {
      eventId: typeof payload.id === "string" ? payload.id : null,
      type: typeof payload.type === "string" ? payload.type : null,
    };
  }

  if (provider === "mercadopago") {
    const data = payload.data as { id?: unknown } | undefined;
    const id = typeof data?.id === "string" || typeof data?.id === "number" ? String(data.id) : null;
    const topic = typeof payload.type === "string" ? payload.type : (payload.topic as string | undefined);
    return { eventId: id ? `${topic ?? "unknown"}:${id}` : null, type: topic ?? null };
  }

  // Asaas
  return {
    eventId: typeof payload.event === "string" ? payload.event : null,
    type: typeof payload.event === "string" ? payload.event : null,
  };
}

type AdminClient = Awaited<ReturnType<typeof import("@/lib/supabase/admin").supabaseAdmin>>;

/**
 * Atualiza o estado do pedido/assinatura SOMENTE após assinatura válida.
 * Regra de ouro: falha de cobrança NÃO bloqueia nem apaga a área de arquivos
 * do cliente — apenas muda o status da assinatura para `past_due` e, se
 * `access_on_past_due` for falso, sinaliza para a administradora decidir.
 */
async function applyEvent(
  admin: AdminClient,
  provider: string,
  type: string,
  payload: Record<string, unknown>,
): Promise<{ summary: string; note?: string }> {
  const normalized = type.toLowerCase();

  if (normalized.includes("payment") && (normalized.includes("approved") || normalized.includes("succeeded") || normalized.includes("paid"))) {
    const ref = extractReference(provider, payload);
    const { data } = ref
      ? await admin.from("orders").update({ status: "paid" }).eq("provider", provider).eq("provider_ref", ref).select("id")
      : { data: [] };

    return {
      summary: data && data.length ? "Pedido marcado como pago." : "Pagamento aprovado, sem pedido correspondente.",
      note: data && data.length ? undefined : "Nenhum pedido com este provider_ref.",
    };
  }

  if (normalized.includes("payment") && (normalized.includes("rejected") || normalized.includes("failed") || normalized.includes("canceled"))) {
    const ref = extractReference(provider, payload);
    if (ref) {
      await admin
        .from("orders")
        .update({ status: "failed" })
        .eq("provider", provider)
        .eq("provider_ref", ref);
    }

    await markSubscriptionPastDue(admin, provider, ref);
    return { summary: "Pagamento recusado; assinatura sinalizada como past_due." };
  }

  if (normalized.includes("refund")) {
    const ref = extractReference(provider, payload);
    if (ref) {
      await admin
        .from("orders")
        .update({ status: "refunded" })
        .eq("provider", provider)
        .eq("provider_ref", ref);
    }
    return { summary: "Pedido marcado como reembolsado." };
  }

  if (normalized.includes("subscription") && (normalized.includes("cancel") || normalized.includes("deleted"))) {
    const ref = extractReference(provider, payload);
    if (ref) {
      await admin
        .from("subscriptions")
        .update({ status: "cancelled" })
        .eq("provider", provider)
        .eq("provider_ref", ref);
    }
    return {
      summary:
        "Assinatura cancelada. A área de arquivos do cliente NÃO foi bloqueada nem apagada.",
    };
  }

  if (normalized.includes("subscription") && (normalized.includes("activated") || normalized.includes("updated") || normalized.includes("renewed"))) {
    const ref = extractReference(provider, payload);
    if (ref) {
      await admin
        .from("subscriptions")
        .update({ status: "active", updated_at: new Date().toISOString() })
        .eq("provider", provider)
        .eq("provider_ref", ref);
    }
    return { summary: "Assinatura atualizada para ativa." };
  }

  if (normalized.includes("chargeback")) {
    return { summary: "Estorno contestado registrado — requer análise manual.", note: "manual_review" };
  }

  return { summary: `Evento ${type} registrado sem alteração de estado.` };
}

function extractReference(provider: string, payload: Record<string, unknown>): string | null {
  if (provider === "stripe") {
    const obj = payload.data as { object?: { id?: unknown; metadata?: { order?: unknown } } } | undefined;
    return typeof obj?.object?.id === "string" ? obj.object.id : null;
  }
  if (provider === "mercadopago") {
    const data = payload.data as { id?: unknown } | undefined;
    return data?.id !== undefined && data?.id !== null ? String(data.id) : null;
  }
  const payment = payload.payment as { id?: unknown } | undefined;
  return typeof payment?.id === "string" ? payment.id : null;
}

async function markSubscriptionPastDue(
  admin: AdminClient,
  provider: string,
  ref: string | null,
): Promise<void> {
  if (!ref) return;

  const { data } = await admin
    .from("subscriptions")
    .update({ status: "past_due" })
    .eq("provider", provider)
    .eq("provider_ref", ref)
    .select("id, client_id, access_on_past_due");

  // Nunca bloqueamos a área de arquivos aqui. Se `access_on_past_due` for
  // falso, apenas sinalizamos para decisão humana.
  if (data && data.length && data[0] && !data[0].access_on_past_due) {
    log.warn("subscription.past_due_requires_decision", {
      subscriptionId: data[0].id,
      note: "Regra configurável: administradora decide sobre o acesso. Nada é bloqueado automaticamente.",
    });
  }
}
