import "server-only";
import { NextResponse } from "next/server";
import { ZodError, type ZodType } from "zod";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/data/portfolio";
import type { SessionUser } from "@/lib/auth";

/* ---------------------------------------------------------------------------
   Respostas
   ------------------------------------------------------------------------- */

export function ok<T>(data: T, init?: ResponseInit) {
  return NextResponse.json({ ok: true, data }, { status: 200, ...init });
}

export function fail(message: string, status = 400, extra?: Record<string, unknown>) {
  return NextResponse.json({ ok: false, message, ...extra }, { status });
}

export function serverError(message = "Erro interno. Tente novamente.") {
  return NextResponse.json({ ok: false, message }, { status: 500 });
}

/* ---------------------------------------------------------------------------
   Validação de entrada
   ------------------------------------------------------------------------- */

export function parseBody<T>(schema: ZodType<T>, body: unknown): T | null {
  try {
    return schema.parse(body);
  } catch {
    return null;
  }
}

export function zodMessage(error: unknown): string {
  if (error instanceof ZodError) {
    const first = error.issues[0];
    if (!first) return "Dados inválidos.";
    return first.path.length
      ? `${first.path.join(".")}: ${first.message}`
      : first.message;
  }
  return "Dados inválidos.";
}

/* ---------------------------------------------------------------------------
   Limite de requisições
   ---------------------------------------------------------------------------
   Janela deslizante em memória. Em ambiente serverless cada instância tem o
   seu próprio contador — suficiente para conter abuso pontual, não substitui
   um rate limit distribuído (documentado em docs/infraestrutura.md).
   ------------------------------------------------------------------------- */

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

export function rateLimit(
  key: string,
  limit = 30,
  windowMs = 60_000,
): { allowed: boolean; remaining: number; retryAfterSec: number } {
  const now = Date.now();
  const bucket = buckets.get(key);

  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, remaining: limit - 1, retryAfterSec: Math.ceil(windowMs / 1000) };
  }

  if (bucket.count >= limit) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSec: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
    };
  }

  bucket.count += 1;
  return { allowed: true, remaining: limit - bucket.count, retryAfterSec: 0 };
}

/** Limpa entradas expiradas — chamado oportunisticamente. */
export function pruneRateLimits(): void {
  const now = Date.now();
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}

export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]!.trim();
  return request.headers.get("x-real-ip") ?? "unknown";
}

/* ---------------------------------------------------------------------------
   Auditoria
   ---------------------------------------------------------------------------
   Registra data, responsável e resultado. NUNCA grava senhas, tokens ou
   conteúdo privado desnecessário.
   ------------------------------------------------------------------------- */

export type AuditEntry = {
  actor?: SessionUser | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  summary: string;
  metadata?: Record<string, unknown>;
};

const SENSITIVE_KEYS = /(password|senha|token|secret|key|authorization|cookie|service_role)/i;

export function sanitize(metadata: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(metadata)) {
    if (SENSITIVE_KEYS.test(k)) {
      out[k] = "[ocultado]";
      continue;
    }
    if (v && typeof v === "object" && !Array.isArray(v)) {
      out[k] = sanitize(v as Record<string, unknown>);
    } else {
      out[k] = v;
    }
  }
  return out;
}

export async function audit(entry: AuditEntry): Promise<void> {
  // Sem Supabase não há onde gravar — não é um erro, é o estado de
  // demonstração. Não poluímos o log com stack trace.
  if (!isSupabaseConfigured()) {
    log.debug("audit.skipped_no_database", { action: entry.action });
    return;
  }

  try {
    const admin = supabaseAdmin();
    await admin.from("audit_logs").insert({
      actor_id: entry.actor?.id ?? null,
      actor_role: entry.actor?.role ?? null,
      action: entry.action,
      entity_type: entry.entityType,
      entity_id: entry.entityId ?? null,
      summary: entry.summary,
      metadata: sanitize(entry.metadata ?? {}),
    });
  } catch (err) {
    // Auditoria nunca derruba a operação principal, mas o falha é logado.
    console.error("[FOCUSK] Falha ao gravar auditoria:", err);
  }
}

/* ---------------------------------------------------------------------------
   Logs estruturados (monitoramento)
   ------------------------------------------------------------------------- */

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40, silent: 99 } as const;
type Level = keyof typeof LEVELS;

function currentLevel(): number {
  const raw = (process.env.LOG_LEVEL ?? "info") as Level;
  return LEVELS[raw] ?? LEVELS.info;
}

export const log = {
  debug: (msg: string, meta?: Record<string, unknown>) => emit("debug", msg, meta),
  info: (msg: string, meta?: Record<string, unknown>) => emit("info", msg, meta),
  warn: (msg: string, meta?: Record<string, unknown>) => emit("warn", msg, meta),
  error: (msg: string, meta?: Record<string, unknown>) => emit("error", msg, meta),
};

function emit(level: Level, msg: string, meta?: Record<string, unknown>) {
  if (LEVELS[level] < currentLevel()) return;
  const line = JSON.stringify({
    level,
    msg,
    time: new Date().toISOString(),
    ...(meta ? { meta: sanitize(meta) } : {}),
  });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}
