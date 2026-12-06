import { z } from "zod";
import { requireClientApi } from "@/lib/auth";
import { audit, fail, log, ok, parseBody, rateLimit, serverError } from "@/lib/api";
import { createCheckout, paymentsConfigured } from "@/lib/payments/provider";
import { isSupabaseConfigured } from "@/lib/data/portfolio";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
  description: z.string().trim().min(3).max(200),
  amountCents: z.number().int().positive().max(100_000_000),
  projectId: z.string().uuid().optional(),
  idempotencyKey: z.string().uuid(),
});

/**
 * Cria uma sessão de checkout.
 *
 * MÓDULO DESATIVADO POR PADRÃO: enquanto `PAYMENTS_ENABLED` não for "true",
 * responde 403 com a razão exata. Nenhuma cobrança é criada e nenhum provedor
 * é contactado.
 */
export async function POST(request: Request) {
  const auth = await requireClientApi();
  if (!auth.ok) return fail(auth.message, auth.status);

  const config = paymentsConfigured();
  if (!config.enabled) {
    return fail(
      "Pagamentos desativados. Defina preços, planos, provedor e regras comerciais " +
        "e só então altere PAYMENTS_ENABLED=true.",
      403,
      { missing: config.missing, checkoutEnabled: false },
    );
  }

  const limit = rateLimit(`checkout:${auth.session.id}`, 10, 60_000);
  if (!limit.allowed) {
    return fail(`Aguarde ${limit.retryAfterSec}s antes de tentar novamente.`, 429, {
      retryAfter: limit.retryAfterSec,
    });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail("Corpo inválido.", 400);
  }

  const parsed = parseBody(schema, body);
  if (!parsed) return fail("Dados de checkout inválidos.", 422);

  if (!isSupabaseConfigured()) {
    return fail("Banco não configurado: não é possível registrar o pedido.", 503);
  }

  try {
    const { supabaseAdmin } = await import("@/lib/supabase/admin");
    const admin = supabaseAdmin();

    // Pedido é criado ANTES do checkout: o estado só muda após webhook válido.
    const { data: order, error } = await admin
      .from("orders")
      .insert({
        client_id: auth.session.clientId,
        project_id: parsed.projectId ?? null,
        description: parsed.description,
        amount_cents: parsed.amountCents,
        status: "pending",
        provider: config.provider,
        provider_ref: parsed.idempotencyKey,
        checkout_enabled: true,
      })
      .select("id")
      .single();

    if (error || !order) {
      log.error("checkout.order_failed", { error: error?.message });
      return serverError("Não foi possível registrar o pedido.");
    }

    const checkout = await createCheckout({
      description: parsed.description,
      amountCents: parsed.amountCents,
      clientId: auth.session.clientId,
      projectId: parsed.projectId ?? null,
      idempotencyKey: parsed.idempotencyKey,
    });

    if (!checkout.ok) {
      await admin.from("orders").update({ checkout_enabled: false }).eq("id", order.id);

      return fail(checkout.message, checkout.reason === "disabled" ? 403 : 502, {
        checkoutEnabled: false,
        reason: checkout.reason,
      });
    }

    await audit({
      actor: auth.session,
      action: "checkout_created",
      entityType: "orders",
      entityId: order.id,
      summary: `Checkout criado: ${parsed.description}`,
      metadata: { amountCents: parsed.amountCents, provider: checkout.provider },
    });

    return ok({ orderId: order.id, checkoutUrl: checkout.checkoutUrl, provider: checkout.provider });
  } catch (err) {
    log.error("checkout.failed", { error: err instanceof Error ? err.message : "unknown" });
    return serverError();
  }
}

/** Estado do módulo — usado pela UI para mostrar "desativado" sem fingir. */
export async function GET() {
  const config = paymentsConfigured();
  return ok({
    enabled: config.enabled,
    provider: config.provider,
    missing: config.missing,
    message: config.enabled
      ? "Pagamentos habilitados."
      : "Módulo de pagamentos integrado, porém desativado. Nenhuma cobrança é processada.",
  });
}
