/**
 * Cliente HTTP mínimo do painel. Não guarda estado de sessão: a autorização
 * acontece sempre no servidor (cookie de sessão + requireAdminApi).
 */

export type ApiResult = { ok: true; data?: unknown } | { ok: false; message: string };

/** Evento disparado quando a API responde 401; o shell do painel escuta e navega. */
export const SESSION_EXPIRED_EVENT = "focusk:session-expired";

type Payload = { ok?: boolean; message?: string; data?: unknown };

async function read(res: Response): Promise<ApiResult> {
  if (res.status === 401) {
    // Quem navega é o shell do painel (tem acesso ao router do Next).
    window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
    return { ok: false, message: "Sessão expirada. Entre novamente." };
  }

  const payload = (await res.json().catch(() => null)) as Payload | null;
  if (!payload) return { ok: false, message: "Resposta inválida do servidor." };
  if (payload.ok) return { ok: true, data: payload.data };
  return { ok: false, message: payload.message ?? "Não foi possível concluir a operação." };
}

export async function apiJson(
  path: string,
  method: "POST" | "PATCH" | "DELETE",
  body?: unknown,
): Promise<ApiResult> {
  try {
    const res = await fetch(path, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
    });
    return await read(res);
  } catch {
    return { ok: false, message: "Falha de conexão. Tente novamente." };
  }
}

export async function apiForm(
  path: string,
  formData: FormData,
  method: "POST" | "PATCH" = "POST",
): Promise<ApiResult> {
  try {
    const res = await fetch(path, { method, body: formData, cache: "no-store" });
    return await read(res);
  } catch {
    return { ok: false, message: "Falha de conexão. Tente novamente." };
  }
}
