import "server-only";
import { env } from "@/lib/env";

/**
 * MÓDULO DE PAGAMENTOS — INTEGRADO, MAS DESATIVADO.
 * ----------------------------------------------------------------------------
 * Nenhuma cobrança é criada enquanto `PAYMENTS_ENABLED` não for "true".
 * A administradora ainda precisa definir preços, planos, provedor e regras
 * comerciais antes de qualquer ativação.
 *
 * Este arquivo não fala com nenhum provedor enquanto o módulo estiver
 * desativado — não há simulação de conexão.
 */

export type PaymentProvider = "mercadopago" | "stripe" | "asaas";

export type CheckoutInput = {
  description: string;
  amountCents: number;
  clientId?: string | null;
  projectId?: string | null;
  /** Idempotência: evita criar dois checkouts para o mesmo pedido. */
  idempotencyKey: string;
};

export type CheckoutResult =
  | { ok: true; checkoutUrl: string; providerRef: string; provider: PaymentProvider }
  | { ok: false; reason: "disabled" | "not_configured" | "provider_error"; message: string };

export function paymentsConfigured(): {
  enabled: boolean;
  provider: PaymentProvider | null;
  missing: string[];
} {
  const missing: string[] = [];

  if (!env.paymentsEnabled) missing.push("PAYMENTS_ENABLED=false");
  if (!env.paymentsProvider) missing.push("PAYMENTS_PROVIDER");
  if (!env.paymentsSecretKey) missing.push("PAYMENTS_SECRET_KEY");
  if (!env.paymentsWebhookSecret) missing.push("PAYMENTS_WEBHOOK_SECRET");

  const provider =
    env.paymentsProvider === "mercadopago" ||
    env.paymentsProvider === "stripe" ||
    env.paymentsProvider === "asaas"
      ? env.paymentsProvider
      : null;

  if (env.paymentsEnabled && !provider && env.paymentsProvider) {
    missing.push(`PAYMENTS_PROVIDER inválido: ${env.paymentsProvider}`);
  }

  const configured =
    env.paymentsEnabled && provider !== null && Boolean(env.paymentsSecretKey) && Boolean(env.paymentsWebhookSecret);

  return { enabled: env.paymentsEnabled, provider: configured ? provider : null, missing };
}

/**
 * Cria uma sessão de checkout.
 * Enquanto o módulo estiver desativado, devolve `disabled` — a rota responde
 * 403 com instruções, sem tocar em nenhum provedor.
 */
export async function createCheckout(input: CheckoutInput): Promise<CheckoutResult> {
  const status = paymentsConfigured();

  if (!status.enabled) {
    return {
      ok: false,
      reason: "disabled",
      message:
        "Pagamentos desativados. Nenhuma cobrança foi criada. " +
        "Ative apenas depois de definir preços, planos, provedor e regras comerciais.",
    };
  }

  if (!status.provider) {
    return {
      ok: false,
      reason: "not_configured",
      message: `Integração de pagamento incompleta. Falta: ${status.missing.join(", ")}.`,
    };
  }

  if (input.amountCents <= 0) {
    return { ok: false, reason: "provider_error", message: "Valor inválido." };
  }

  try {
    if (status.provider === "mercadopago") return await createMercadoPagoCheckout(input);
    if (status.provider === "stripe") return await createStripeCheckout(input);
    return await createAsaasCheckout(input);
  } catch (err) {
    return {
      ok: false,
      reason: "provider_error",
      message: err instanceof Error ? err.message : "Falha ao criar o checkout.",
    };
  }
}

/* --------------------------- Mercado Pago ------------------------------- */

async function createMercadoPagoCheckout(input: CheckoutInput): Promise<CheckoutResult> {
  const response = await fetch("https://api.mercadopago.com/checkout/preferences", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.paymentsSecretKey}`,
      "Content-Type": "application/json",
      "X-Idempotency-Key": input.idempotencyKey,
    },
    body: JSON.stringify({
      items: [
        {
          title: input.description,
          quantity: 1,
          unit_price: input.amountCents / 100,
          currency_id: "BRL",
        },
      ],
      external_reference: input.idempotencyKey,
      notification_url: `${env.siteUrl}/api/payments/webhook`,
      metadata: {
        client_id: input.clientId ?? null,
        project_id: input.projectId ?? null,
      },
      back_urls: {
        success: `${env.siteUrl}/cliente`,
        failure: `${env.siteUrl}/cliente`,
        pending: `${env.siteUrl}/cliente`,
      },
      auto_return: "approved",
    }),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`Mercado Pago respondeu ${response.status}. ${detail.slice(0, 200)}`);
  }

  const data = (await response.json()) as { id: string; init_point: string };

  return {
    ok: true,
    provider: "mercadopago",
    providerRef: String(data.id),
    checkoutUrl: data.init_point,
  };
}

/* -------------------------------- Stripe ------------------------------- */

async function createStripeCheckout(input: CheckoutInput): Promise<CheckoutResult> {
  const params = new URLSearchParams();
  params.set("mode", "payment");
  params.set("success_url", `${env.siteUrl}/cliente?checkout=success`);
  params.set("cancel_url", `${env.siteUrl}/cliente?checkout=cancelled`);
  params.set("client_reference_id", input.idempotencyKey);
  params.append("line_items[0][quantity]", "1");
  params.append("line_items[0][price_data][currency]", "BRL");
  params.append("line_items[0][price_data][unit_amount]", String(input.amountCents));
  params.append("line_items[0][price_data][product_data][name]", input.description);

  const response = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.paymentsSecretKey}`,
      "Content-Type": "application/x-www-form-urlencoded",
      "Idempotency-Key": input.idempotencyKey,
    },
    body: params.toString(),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`Stripe respondeu ${response.status}. ${detail.slice(0, 200)}`);
  }

  const data = (await response.json()) as { id: string; url: string };

  return { ok: true, provider: "stripe", providerRef: data.id, checkoutUrl: data.url };
}

/* -------------------------------- Asaas -------------------------------- */

async function createAsaasCheckout(input: CheckoutInput): Promise<CheckoutResult> {
  const response = await fetch("https://api.asaas.com/v3/checkout", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.paymentsSecretKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      name: input.description,
      description: input.description,
      amount: input.amountCents / 100,
      expiresInMinutes: 60 * 24,
      maxInstallments: 1,
      paymentMethods: ["PIX", "BOLETO", "CREDIT_CARD"],
      callback: { success: `${env.siteUrl}/cliente`, autoRedirect: true },
    }),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`Asaas respondeu ${response.status}. ${detail.slice(0, 200)}`);
  }

  const data = (await response.json()) as { id: string; url: string };

  return { ok: true, provider: "asaas", providerRef: data.id, checkoutUrl: data.url };
}
