"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Logo, type LogoSrc } from "@/components/brand/logo";
import { LogoutButton } from "@/components/client/logout-button";
import { CLIENT_NAV, isActivePath } from "@/components/client/nav-items";

/**
 * Shell da área do cliente:
 *  - cabeçalho próprio (logo + usuário + sair);
 *  - menu lateral fixo no desktop;
 *  - gaveta acessível no mobile (Esc fecha, foco gerenciado).
 *
 * O `-mt-[var(--header-h)]` compensa o padding que o layout raiz aplica em
 * `<main>` (o SiteHeader fica oculto nestas rotas).
 */
export function ClientShell({
  logoSrc,
  userName,
  userEmail,
  pendingApprovals,
  children,
}: {
  logoSrc: LogoSrc;
  userName: string;
  userEmail: string;
  pendingApprovals: number;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const overlayRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    overlayRef.current?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open]);

  return (
    <div className="-mt-[var(--header-h)] flex min-h-dvh flex-col bg-bone">
      <header className="sticky top-0 z-40 border-b border-graphite/10 bg-bone/90 backdrop-blur-xl">
        <div className="container-page flex h-[var(--header-h)] items-center justify-between gap-4">
          <Link
            href="/cliente"
            className="group inline-flex items-center gap-3"
            aria-label="Área do cliente — visão geral"
          >
            <Logo src={logoSrc} priority height={40} />
            <span className="label-mono hidden text-graphite-500 transition-colors group-hover:text-orange md:inline">
              área do cliente
            </span>
          </Link>

          <div className="flex items-center gap-3">
            <span className="hidden text-right leading-tight sm:block">
              <span className="block text-sm font-semibold text-graphite">{userName}</span>
              <span className="block text-xs text-graphite-500">{userEmail}</span>
            </span>

            <LogoutButton />

            <button
              type="button"
              onClick={() => setOpen((value) => !value)}
              aria-expanded={open}
              aria-controls="menu-cliente"
              aria-label={open ? "Fechar menu" : "Abrir menu"}
              className="flex h-11 w-11 flex-col items-center justify-center gap-1.5 rounded-full border border-graphite/15 bg-white transition-colors hover:border-orange lg:hidden"
            >
              <span
                className={`block h-px w-5 bg-graphite transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                  open ? "translate-y-[3.5px] rotate-45" : ""
                }`}
              />
              <span
                className={`block h-px w-5 bg-graphite transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                  open ? "-translate-y-[3.5px] -rotate-45" : ""
                }`}
              />
            </button>
          </div>
        </div>
      </header>

      <div className="container-page grid flex-1 grid-cols-1 gap-8 py-8 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-10 lg:py-12">
        <aside className="hidden lg:block">
          <nav
            aria-label="Navegação da área do cliente"
            className="sticky top-[calc(var(--header-h)+2rem)]"
          >
            <ul className="space-y-1.5">
              {CLIENT_NAV.map((item) => {
                const active = isActivePath(pathname, item.href);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className={`flex items-center justify-between gap-3 rounded-full px-4 py-3 text-sm transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                        active
                          ? "bg-graphite text-white shadow-[var(--shadow-lift)]"
                          : "text-graphite-600 hover:bg-white hover:text-graphite"
                      }`}
                    >
                      <span className="truncate">{item.label}</span>
                      {item.href === "/cliente/aprovacoes" && pendingApprovals > 0 && (
                        <span
                          className={`label-mono rounded-full px-2 py-0.5 text-[0.6rem] ${
                            active ? "bg-orange text-white" : "bg-orange-50 text-orange-600"
                          }`}
                        >
                          {pendingApprovals}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>

            <p className="label-mono mt-8 border-t border-graphite/10 pt-6 text-graphite-400">
              acesso individual
            </p>
          </nav>
        </aside>

        <main className="min-w-0">{children}</main>
      </div>

      {/* Gaveta móvel */}
      <div
        id="menu-cliente"
        inert={!open}
        className={`fixed inset-0 z-50 lg:hidden ${
          open ? "visible" : "invisible"
        }`}
        aria-hidden={!open}
      >
        <button
          type="button"
          tabIndex={open ? 0 : -1}
          onClick={() => setOpen(false)}
          aria-label="Fechar menu"
          className={`absolute inset-0 bg-graphite/40 backdrop-blur-sm transition-opacity duration-500 ${
            open ? "opacity-100" : "opacity-0"
          }`}
        />
        <div
          className={`absolute inset-y-0 left-0 flex w-[min(20rem,85vw)] flex-col justify-between bg-pink px-6 pb-8 pt-[calc(var(--header-h)+1.5rem)] shadow-[var(--shadow-lift)] transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${
            open ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          <nav aria-label="Menu da área do cliente">
            <p className="label-mono mb-5 text-graphite-500">Navegar</p>
            <ul className="space-y-1">
              {CLIENT_NAV.map((item, index) => {
                const active = isActivePath(pathname, item.href);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      tabIndex={open ? 0 : -1}
                      onClick={() => setOpen(false)}
                      aria-current={active ? "page" : undefined}
                      className={`flex items-baseline gap-3 border-b border-graphite/10 py-3 transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                        open ? "translate-y-0 opacity-100" : "translate-y-3 opacity-0"
                      }`}
                      style={{ transitionDelay: open ? `${index * 50}ms` : "0ms" }}
                    >
                      <span className="label-mono text-orange" aria-hidden="true">
                        0{index + 1}
                      </span>
                      <span
                        className={`text-title ${active ? "text-orange" : "text-graphite"}`}
                      >
                        {item.label}
                      </span>
                      {item.href === "/cliente/aprovacoes" && pendingApprovals > 0 && (
                        <span className="label-mono ml-auto rounded-full bg-graphite px-2 py-0.5 text-white">
                          {pendingApprovals}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>

          <div className="space-y-2">
            <p className="label-mono text-graphite-500">{userEmail}</p>
            <LogoutButton fullWidth />
          </div>
        </div>
      </div>
    </div>
  );
}
