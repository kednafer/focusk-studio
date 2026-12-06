"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { apiJson } from "./api-client";
import { ConfirmButton } from "./confirm";

/**
 * Botão de exclusão que:
 *   1. pede confirmação antes de qualquer requisição;
 *   2. chama a API administrativa (que valida papel e registro);
 *   3. mostra o erro vindo do servidor, sem fingir sucesso.
 */
export function DeleteButton({
  path,
  label = "Excluir",
  message = "Confirmar exclusão?",
  confirmLabel = "Sim, excluir",
  body,
  onDone,
  className = "",
}: {
  path: string;
  label?: string;
  message?: string;
  confirmLabel?: string;
  body?: unknown;
  onDone?: () => void;
  className?: string;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  async function handleConfirm() {
    setError(null);
    const result = await apiJson(path, "DELETE", body);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    if (onDone) onDone();
    router.refresh();
  }

  return (
    <span className="inline-flex flex-col items-start gap-2">
      <ConfirmButton
        label={label}
        message={message}
        confirmLabel={confirmLabel}
        onConfirm={handleConfirm}
        className={className}
      />
      {error && (
        <span role="alert" className="text-xs text-orange">
          {error}
        </span>
      )}
    </span>
  );
}
