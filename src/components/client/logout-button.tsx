"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type LogoutResponse = { ok?: boolean; message?: string };

/** Encerra a sessão pela API e leva o usuário para /login. */
export function LogoutButton({ fullWidth = false }: { fullWidth?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleLogout() {
    if (busy) return;
    setBusy(true);
    setError(null);

    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      const payload = (await response.json().catch(() => null)) as LogoutResponse | null;

      if (!response.ok || !payload?.ok) {
        setError(payload?.message ?? "Não foi possível encerrar a sessão.");
        setBusy(false);
        return;
      }

      router.push("/login");
      router.refresh();
    } catch {
      setError("Falha de conexão ao sair. Tente novamente.");
      setBusy(false);
    }
  }

  return (
    <span className="inline-flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={handleLogout}
        disabled={busy}
        aria-busy={busy}
        className={`btn btn-ghost px-4 py-2 text-[0.68rem] disabled:cursor-not-allowed disabled:opacity-60 ${
          fullWidth ? "w-full" : ""
        }`}
      >
        {busy ? "Saindo…" : "Sair"}
      </button>
      <span role="status" aria-live="polite" className="min-h-4 text-xs text-orange-600">
        {error}
      </span>
    </span>
  );
}
