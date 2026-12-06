"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Logo, type LogoSrc } from "@/components/brand/logo";
import { SESSION_EXPIRED_EVENT } from "./api-client";

/* ---------------------------------------------------------------------------
   Navegação do painel
   ------------------------------------------------------------------------- */

type NavItem = {
  href: string;
  label: string;
  /** Ícone em traço (24×24), sem preenchimento. */
  icon: string[];
};

const NAV: NavItem[] = [
  { href: "/admin", label: "Visão geral", icon: ["M4 4h6v6H4z", "M14 4h6v6h-6z", "M4 14h6v6H4z", "M14 14h6v6h-6z"] },
  { href: "/admin/clientes", label: "Clientes", icon: ["M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z", "M5 20c0-3.3 3.1-5.5 7-5.5s7 2.2 7 5.5"] },
  { href: "/admin/projetos", label: "Projetos", icon: ["M3 7.5A1.5 1.5 0 0 1 4.5 6h4L11 8.5h8.5A1.5 1.5 0 0 1 21 10v7.5A1.5 1.5 0 0 1 19.5 19h-15A1.5 1.5 0 0 1 3 17.5v-10Z"] },
  { href: "/admin/categorias", label: "Categorias", icon: ["M4 11.5V5.5A1.5 1.5 0 0 1 5.5 4h6l8 8-6 6-8-8Z", "M8.5 8.5h.01"] },
  { href: "/admin/arquivos", label: "Arquivos", icon: ["M13 3H7.5A1.5 1.5 0 0 0 6 4.5v15A1.5 1.5 0 0 0 7.5 21h9a1.5 1.5 0 0 0 1.5-1.5V8l-5-5Z", "M13 3v5h5"] },
  { href: "/admin/aprovacoes", label: "Aprovações", icon: ["M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z", "M8.5 12.2l2.4 2.4 4.6-5.2"] },
  { href: "/admin/auditoria", label: "Auditoria", icon: ["M3.5 12a8.5 8.5 0 1 0 2.6-6.1", "M3 4.5V10h5.5", "M12 8v4.5l3 1.8"] },
  { href: "/admin/agente", label: "Agente de IA", icon: ["m12 3.5 2.1 5.4 5.4 2.1-5.4 2.1L12 18.5l-2.1-5.4L4.5 11l5.4-2.1L12 3.5Z"] },
  { href: "/admin/integracoes", label: "Integrações", icon: ["M9 3.5v5", "M15 3.5v5", "M6.5 8.5h11v3.2a5.5 5.5 0 0 1-11 0V8.5Z", "M12 17.2v3.3"] },
];

function NavIcon({ paths }: { paths: string[] }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="shrink-0"
    >
      {paths.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

function isActive(pathname: string, href: string): boolean {
  if (href === "/admin") return pathname === "/admin";
  return pathname === href || pathname.startsWith(`${href}/`);
}

function NavList({
  pathname,
  onNavigate,
  variant,
}: {
  pathname: string;
  onNavigate?: () => void;
  variant: "sidebar" | "drawer";
}) {
  return (
    <ul className="space-y-1">
      {NAV.map((item) => {
        const active = isActive(pathname, item.href);
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={
                variant === "sidebar"
                  ? `flex items-center gap-3 rounded-2xl px-4 py-3 text-sm font-semibold transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                      active
                        ? "bg-white/10 text-white"
                        : "text-white/55 hover:bg-white/5 hover:text-white"
                    }`
                  : `flex items-center gap-3 rounded-2xl px-4 py-3.5 text-base font-semibold transition-colors ${
                      active ? "bg-graphite text-white" : "text-graphite-600 hover:bg-pink"
                    }`
              }
            >
              <span className={active ? "text-orange" : "opacity-70"}>
                <NavIcon paths={item.icon} />
              </span>
              <span className="truncate">{item.label}</span>
              {active && variant === "sidebar" && (
                <span aria-hidden="true" className="ml-auto h-1.5 w-1.5 rounded-full bg-orange" />
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/* ---------------------------------------------------------------------------
   Sair
   ------------------------------------------------------------------------- */

function LogoutButton({ variant = "sidebar" }: { variant?: "sidebar" | "header" }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function handleLogout() {
    if (busy) return;
    setBusy(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      // Sem conexão ainda assim seguimos para o login: o cookie é limpo no servidor.
    }
    router.push("/login");
    router.refresh();
  }

  if (variant === "header") {
    return (
      <button
        type="button"
        onClick={handleLogout}
        disabled={busy}
        className="btn btn-ghost px-4 py-2.5 text-[0.68rem]"
      >
        {busy ? "Saindo…" : "Sair"}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleLogout}
      disabled={busy}
      className="btn mt-4 w-full border border-white/25 bg-transparent px-4 py-3 text-white/80 transition-colors hover:border-orange hover:text-white"
    >
      {busy ? "Saindo…" : "Sair do painel"}
    </button>
  );
}

/* ---------------------------------------------------------------------------
   Shell
   ------------------------------------------------------------------------- */

export type AdminUser = { name: string; email: string };

export function AdminShell({
  user,
  logoSrc,
  children,
}: {
  user: AdminUser;
  logoSrc: LogoSrc;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);

  // Sessão expirada (401 da API do painel): volta ao login pelo router.
  useEffect(() => {
    const handler = () => router.push("/login");
    window.addEventListener(SESSION_EXPIRED_EVENT, handler);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, handler);
  }, [router]);

  // Fecha o menu ao navegar — ajuste de estado durante a render (padrão React),
  // sem efeito com setState síncrono em cascata.
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    if (open) setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open]);

  const section =
    [...NAV].reverse().find((item) => isActive(pathname, item.href))?.label ?? "Painel";

  return (
    <div className="min-h-screen bg-bone text-graphite">
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-full focus:bg-graphite focus:px-5 focus:py-3 focus:text-sm focus:text-white"
      >
        Pular para o conteúdo
      </a>

      {/* Barra lateral fixa (desktop) */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-72 flex-col overflow-y-auto bg-graphite text-white lg:flex">
        <div className="px-6 pb-5 pt-7">
          <Link
            href="/admin"
            aria-label="FOCUSK STUDIO — ir para a visão geral do painel"
            className="inline-flex rounded-2xl bg-white px-3 py-2.5 transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5"
          >
            <Logo src={logoSrc} width={108} />
          </Link>
          <p className="label-mono mt-4 text-white/40">painel administrativo</p>
        </div>

        <nav aria-label="Navegação do painel" className="flex-1 px-3 pb-4">
          <NavList pathname={pathname} variant="sidebar" />
        </nav>

        <div className="border-t border-white/10 px-6 py-5">
          <p className="truncate text-sm font-bold">{user.name}</p>
          <p className="truncate text-xs text-white/45">{user.email}</p>
          <p className="label-mono mt-2 text-orange">administradora</p>
          <LogoutButton />
        </div>
      </aside>

      {/* Gaveta móvel */}
      <div
        id="menu-painel"
        className={`fixed inset-0 z-50 lg:hidden ${open ? "visible" : "invisible"}`}
        aria-hidden={!open}
      >
        <button
          type="button"
          tabIndex={open ? 0 : -1}
          aria-label="Fechar menu"
          onClick={() => setOpen(false)}
          className={`absolute inset-0 bg-graphite/60 backdrop-blur-sm transition-opacity duration-300 ${
            open ? "opacity-100" : "opacity-0"
          }`}
        />
        <div
          className={`absolute inset-y-0 left-0 flex w-[19rem] max-w-[85vw] flex-col overflow-y-auto bg-bone px-4 pb-8 pt-6 shadow-[var(--shadow-lift)] transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${
            open ? "translate-x-0" : "-translate-x-full"
          }`}
          role="dialog"
          aria-modal="true"
          aria-label="Menu do painel"
        >
          <div className="mb-6 flex items-center justify-between gap-3 px-2">
            <span className="inline-flex rounded-xl bg-graphite px-3 py-2">
              <Logo src={logoSrc} width={96} />
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Fechar menu"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-graphite/15 bg-white text-graphite transition-colors hover:border-orange hover:text-orange"
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>

          <nav aria-label="Navegação do painel (móvel)" className="flex-1">
            <NavList pathname={pathname} variant="drawer" onNavigate={() => setOpen(false)} />
          </nav>

          <div className="mt-6 rounded-2xl border border-graphite/10 bg-white px-4 py-4">
            <p className="truncate text-sm font-bold">{user.name}</p>
            <p className="truncate text-xs text-graphite-500">{user.email}</p>
            <p className="label-mono mt-1 text-orange">administradora</p>
          </div>
        </div>
      </div>

      {/* Conteúdo */}
      <div className="lg:pl-72">
        <header className="sticky top-0 z-30 border-b border-graphite/10 bg-bone/90 backdrop-blur-xl">
          <div className="flex h-16 items-center gap-3 px-4 sm:px-6 lg:px-8">
            <button
              type="button"
              onClick={() => setOpen(true)}
              aria-expanded={open}
              aria-controls="menu-painel"
              aria-label="Abrir menu de navegação"
              className="flex h-11 w-11 items-center justify-center rounded-full border border-graphite/15 bg-white transition-colors hover:border-orange lg:hidden"
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                <path d="M4 7h16M4 12h16M4 17h16" />
              </svg>
            </button>

            <Link href="/admin" className="lg:hidden" aria-label="FOCUSK STUDIO — painel">
              <Logo src={logoSrc} width={92} />
            </Link>

            <span className="label-mono hidden text-graphite-400 lg:inline">
              painel / {section.toLowerCase()}
            </span>

            <div className="ml-auto flex items-center gap-3">
              <span className="hidden text-right sm:block">
                <span className="block truncate text-sm font-bold leading-tight">{user.name}</span>
                <span className="label-mono text-graphite-400">administradora</span>
              </span>
              <LogoutButton variant="header" />
            </div>
          </div>
        </header>

        <main id="conteudo" className="container-page pb-20 pt-8 lg:pt-12">
          {children}
        </main>

        <footer className="border-t border-graphite/10 px-4 py-6 text-center sm:px-6 lg:px-8">
          <p className="label-mono text-graphite-400">
            focusk studio · painel interno · {new Date().getFullYear()}
          </p>
        </footer>
      </div>
    </div>
  );
}
