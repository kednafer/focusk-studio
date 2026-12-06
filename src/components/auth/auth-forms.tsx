"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, Suspense } from "react";
import { supabaseBrowser } from "@/lib/supabase/browser";
import { isSupabaseReady } from "@/lib/supabase/status";

type Status = { kind: "idle" } | { kind: "busy" } | { kind: "ok"; msg: string } | { kind: "err"; msg: string };

function safeNext(value: string | null): string {
  if (!value) return "/cliente";
  // Só aceita caminhos internos — evita redirecionamento aberto.
  if (!value.startsWith("/") || value.startsWith("//")) return "/cliente";
  return value;
}

/* ---------------------------------- Login --------------------------------- */

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  const reason = searchParams.get("reason");
  const next = safeNext(searchParams.get("next"));

  const reasonMessage: Record<string, string> = {
    "sem-banco": "O banco de dados ainda não foi configurado. Login indisponível.",
    inativo: "Esta conta está inativa. Fale com a administradora.",
    "sem-acesso": "Sua conta não tem acesso a esta área.",
    "sem-projeto": "Sua conta ainda não está vinculada a um projeto.",
  };

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form).entries());

    setStatus({ kind: "busy" });

    try {
      const supabase = supabaseBrowser();
      const { error } = await supabase.auth.signInWithPassword({
        email: String(data.email ?? "").trim(),
        password: String(data.password ?? ""),
      });

      if (error) {
        setStatus({
          kind: "err",
          msg:
            error.code === "invalid_credentials"
              ? "E-mail ou senha incorretos."
              : error.message,
        });
        return;
      }

      setStatus({ kind: "ok", msg: "Acesso liberado. Redirecionando..." });
      router.push(next);
      router.refresh();
    } catch (err) {
      setStatus({
        kind: "err",
        msg: err instanceof Error ? err.message : "Não foi possível entrar agora.",
      });
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      {(reason && reasonMessage[reason]) && (
        <p role="alert" className="rounded-xl bg-orange-50 px-4 py-3 text-sm text-orange-600">
          {reasonMessage[reason]}
        </p>
      )}

      <label className="block">
        <span className="label-mono mb-2 block text-graphite-500">E-mail</span>
        <input
          className="field"
          type="email"
          name="email"
          autoComplete="email"
          required
          placeholder="voce@exemplo.com"
        />
      </label>

      <label className="block">
        <span className="label-mono mb-2 block text-graphite-500">Senha</span>
        <input
          className="field"
          type="password"
          name="password"
          autoComplete="current-password"
          required
          minLength={8}
          placeholder="••••••••"
        />
      </label>

      <div className="flex items-center justify-between gap-4">
        <Link href="/recuperar-senha" className="text-sm text-graphite-500 underline-offset-4 hover:text-orange hover:underline">
          Esqueci a senha
        </Link>
        <span className="label-mono text-graphite-400">acesso restrito</span>
      </div>

      <button
        type="submit"
        disabled={status.kind === "busy" || !isSupabaseReady}
        className="btn btn-orange w-full disabled:cursor-not-allowed disabled:opacity-60"
      >
        {status.kind === "busy" ? "Verificando..." : "Entrar"}
        <span aria-hidden="true">→</span>
      </button>

      {status.kind === "err" && (
        <p role="alert" className="text-sm text-orange-600">{status.msg}</p>
      )}
      {status.kind === "ok" && (
        <p role="status" className="text-sm text-graphite-600">{status.msg}</p>
      )}
    </form>
  );
}

/* --------------------------- Recuperar senha ------------------------------ */

function ForgotForm() {
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const email = String(new FormData(form).get("email") ?? "").trim();

    setStatus({ kind: "busy" });

    try {
      const supabase = supabaseBrowser();
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/redefinir-senha`,
      });

      if (error) {
        setStatus({ kind: "err", msg: error.message });
        return;
      }

      // Resposta idêntica exista ou não a conta — não revela quem está cadastrado.
      setStatus({
        kind: "ok",
        msg: "Se este e-mail estiver cadastrado, você receberá um link de recuperação.",
      });
      form.reset();
    } catch (err) {
      setStatus({
        kind: "err",
        msg: err instanceof Error ? err.message : "Não foi possível enviar agora.",
      });
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <label className="block">
        <span className="label-mono mb-2 block text-graphite-500">E-mail cadastrado</span>
        <input className="field" type="email" name="email" autoComplete="email" required placeholder="voce@exemplo.com" />
      </label>

      <button
        type="submit"
        disabled={status.kind === "busy" || !isSupabaseReady}
        className="btn btn-orange w-full disabled:cursor-not-allowed disabled:opacity-60"
      >
        {status.kind === "busy" ? "Enviando..." : "Enviar link de recuperação"}
      </button>

      {status.kind === "err" && <p role="alert" className="text-sm text-orange-600">{status.msg}</p>}
      {status.kind === "ok" && <p role="status" className="text-sm text-graphite-600">{status.msg}</p>}
    </form>
  );
}

/* ---------------------------- Redefinir senha ---------------------------- */

function ResetForm() {
  const router = useRouter();
  const [status, setStatus] = useState<Status>({ kind: "busy" });

  // Confirma a sessão vinda do link de e-mail antes de permitir trocar a senha.
  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const supabase = supabaseBrowser();
        const { data, error } = await supabase.auth.getSession();

        if (!cancelled) {
          if (error || !data.session) {
            setStatus({
              kind: "err",
              msg: "Link inválido ou expirado. Solicite uma nova recuperação de senha.",
            });
          } else {
            setStatus({ kind: "idle" });
          }
        }
      } catch {
        if (!cancelled) setStatus({ kind: "idle" });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget).entries());
    const password = String(data.password ?? "");
    const confirm = String(data.confirm ?? "");

    if (password.length < 8) {
      setStatus({ kind: "err", msg: "A senha precisa ter pelo menos 8 caracteres." });
      return;
    }
    if (password !== confirm) {
      setStatus({ kind: "err", msg: "As senhas não conferem." });
      return;
    }

    setStatus({ kind: "busy" });

    try {
      const supabase = supabaseBrowser();
      const { error } = await supabase.auth.updateUser({ password });

      if (error) {
        setStatus({ kind: "err", msg: error.message });
        return;
      }

      setStatus({ kind: "ok", msg: "Senha atualizada. Redirecionando..." });
      router.push("/login");
      router.refresh();
    } catch (err) {
      setStatus({
        kind: "err",
        msg: err instanceof Error ? err.message : "Não foi possível atualizar agora.",
      });
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <label className="block">
        <span className="label-mono mb-2 block text-graphite-500">Nova senha</span>
        <input className="field" type="password" name="password" autoComplete="new-password" required minLength={8} placeholder="mínimo 8 caracteres" />
      </label>
      <label className="block">
        <span className="label-mono mb-2 block text-graphite-500">Confirmar nova senha</span>
        <input className="field" type="password" name="confirm" autoComplete="new-password" required minLength={8} placeholder="repita a senha" />
      </label>

      <button
        type="submit"
        disabled={status.kind === "busy"}
        className="btn btn-orange w-full disabled:cursor-not-allowed disabled:opacity-60"
      >
        {status.kind === "busy" ? "Salvando..." : "Salvar nova senha"}
      </button>

      {status.kind === "err" && <p role="alert" className="text-sm text-orange-600">{status.msg}</p>}
      {status.kind === "ok" && <p role="status" className="text-sm text-graphite-600">{status.msg}</p>}
    </form>
  );
}

/* --------------------------- Wrapper com Suspense ------------------------- */

export function AuthForms({ mode }: { mode: "login" | "forgot" | "reset" }) {
  const titles = {
    login: { title: "Entrar", sub: "Acesso à área de clientes e ao painel." },
    forgot: { title: "Recuperar senha", sub: "Enviaremos um link seguro para o seu e-mail." },
    reset: { title: "Nova senha", sub: "Escolha uma senha que você não use em outro lugar." },
  } as const;

  return (
    <div className="w-full max-w-md">
      <div className="mb-8">
        <p className="label-mono mb-3 text-orange">{mode === "login" ? "Acesso privado" : "Segurança"}</p>
        <h1 className="text-title">{titles[mode].title}</h1>
        <p className="mt-2 text-graphite-600">{titles[mode].sub}</p>
      </div>

      <div className="rounded-[var(--radius-card)] border border-graphite/10 bg-white p-6 shadow-lift sm:p-8">
        <Suspense fallback={<p className="text-sm text-graphite-500">Carregando...</p>}>
          {mode === "login" && <LoginForm />}
          {mode === "forgot" && <ForgotForm />}
          {mode === "reset" && <ResetForm />}
        </Suspense>
      </div>

      <p className="mt-6 text-sm text-graphite-500">
        {mode === "login" ? (
          <>
            Não tem acesso?{" "}
            <Link href="/" className="text-orange underline-offset-4 hover:underline">
              Fale com o estúdio
            </Link>
          </>
        ) : (
          <Link href="/login" className="text-orange underline-offset-4 hover:underline">
            ← Voltar para o login
          </Link>
        )}
      </p>
    </div>
  );
}
