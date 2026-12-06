import "server-only";
import crypto from "node:crypto";
import { env } from "@/lib/env";

/**
 * Validação de assinatura de webhooks.
 *
 * Nenhum evento é processado antes da assinatura ser confirmada.
 * Cada provedor tem um esquema próprio; todos usam HMAC-SHA256 com a
 * `PAYMENTS_WEBHOOK_SECRET`.
 */

export type SignatureCheck =
  | { valid: true }
  | { valid: false; reason: string };

/** Mercado Pago: header `x-signature` no formato `ts=...;v1=...`. */
export function verifyMercadoPago(request: Request, body: string): SignatureCheck {
  const secret = env.paymentsWebhookSecret;
  if (!secret) return { valid: false, reason: "PAYMENTS_WEBHOOK_SECRET ausente." };

  const signature = request.headers.get("x-signature");
  if (!signature) return { valid: false, reason: "Header x-signature ausente." };

  const requestId = request.headers.get("x-request-id") ?? "";

  const parts = new Map(
    signature.split(",").map((piece) => {
      const [k, v] = piece.split("=");
      return [(k ?? "").trim(), (v ?? "").trim()] as const;
    }),
  );

  const ts = parts.get("ts");
  const v1 = parts.get("v1");
  if (!ts || !v1) return { valid: false, reason: "Assinatura malformada." };

  // O manifest inclui o id do evento quando o corpo foi enviado como query.
  // Quando o provedor envia o id no corpo, ele também entra no manifest.
  const queryId = new URL(request.url).searchParams.get("data.id") ?? "";
  let bodyId = "";
  if (!queryId && body) {
    try {
      const parsed = JSON.parse(body) as { data?: { id?: unknown } };
      const id = parsed?.data?.id;
      if (typeof id === "string" || typeof id === "number") bodyId = String(id);
    } catch {
      bodyId = "";
    }
  }
  const dataId = queryId || bodyId;
  const manifest = dataId
    ? `id:${dataId};request-id:${requestId};ts:${ts};`
    : `request-id:${requestId};ts:${ts};`;

  const expected = crypto
    .createHmac("sha256", secret)
    .update(manifest)
    .digest("hex");

  return constantTimeEqual(expected, v1)
    ? { valid: true }
    : { valid: false, reason: "Assinatura não confere." };
}

/** Stripe: header `stripe-signature` com `t=...;v1=...` e payload bruto. */
export function verifyStripe(request: Request, body: string): SignatureCheck {
  const secret = env.paymentsWebhookSecret;
  if (!secret) return { valid: false, reason: "PAYMENTS_WEBHOOK_SECRET ausente." };

  const header = request.headers.get("stripe-signature");
  if (!header) return { valid: false, reason: "Header stripe-signature ausente." };

  const parts = new Map(
    header.split(",").map((piece) => {
      const [k, v] = piece.split("=");
      return [(k ?? "").trim(), (v ?? "").trim()] as const;
    }),
  );

  const timestamp = parts.get("t");
  const v1 = parts.get("v1");
  if (!timestamp || !v1) return { valid: false, reason: "Assinatura malformada." };

  // Tolerância de 5 minutos contra replay.
  const age = Math.abs(Date.now() / 1000 - Number(timestamp));
  if (!Number.isFinite(age) || age > 300) {
    return { valid: false, reason: "Assinatura fora da janela de 5 minutos." };
  }

  const expected = crypto
    .createHmac("sha256", secret)
    .update(`${timestamp}.${body}`)
    .digest("hex");

  return constantTimeEqual(expected, v1)
    ? { valid: true }
    : { valid: false, reason: "Assinatura não confere." };
}

/**
 * Asaas: não emite assinatura HMAC nativa — recomendamos um token secreto na
 * URL do webhook (`/api/payments/webhook?token=...`) como autenticação.
 */
export function verifyAsaas(request: Request): SignatureCheck {
  const secret = env.paymentsWebhookSecret;
  if (!secret) return { valid: false, reason: "PAYMENTS_WEBHOOK_SECRET ausente." };

  const token = new URL(request.url).searchParams.get("token");
  if (!token) return { valid: false, reason: "Token do webhook ausente." };

  return constantTimeEqual(secret, token)
    ? { valid: true }
    : { valid: false, reason: "Token do webhook inválido." };
}

function constantTimeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}
