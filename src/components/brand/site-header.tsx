"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { LogoLink, type LogoSrc } from "@/components/brand/logo";

const NAV = [
  { href: "/#estudio", label: "Estúdio" },
  { href: "/portfolio", label: "Projetos" },
  { href: "/#cases", label: "Cases" },
  { href: "/#ferramentas", label: "Ferramentas" },
  { href: "/#contato", label: "Contato" },
] as const;

export function SiteHeader({ logoSrc }: { logoSrc: LogoSrc }) {
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  // Fecha o menu ao navegar — ajuste de estado durante a render (padrão React),
  // sem efeito secundário em cascata.
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    if (open) setOpen(false);
  }

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  const isHiddenRoute = pathname.startsWith("/cliente") || pathname.startsWith("/admin");

  if (isHiddenRoute) return null;

  return (
    <header className="fixed inset-x-0 top-0 z-50">
      {/* Barra de status — hierarquia emprestada da referência, cor própria */}
      <div className="hidden bg-graphite text-white md:block">
        <div className="container-page flex h-8 items-center justify-between label-mono">
          <span className="flex items-center gap-2">
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-orange opacity-75" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-orange" />
            </span>
            Estúdio criativo independente
          </span>
          <span className="text-graphite-300">São Paulo · remoto · {new Date().getFullYear()}</span>
        </div>
      </div>

      <div
        className={`border-b transition-all duration-500 ${
          scrolled
            ? "border-graphite/10 bg-bone/85 backdrop-blur-xl"
            : "border-transparent bg-transparent"
        }`}
      >
        <div className="container-page flex h-[var(--header-h)] items-center justify-between gap-6">
          <LogoLink src={logoSrc} priority bg="transparent" />

          <nav className="hidden items-center gap-7 lg:flex" aria-label="Principal">
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="group relative label-mono text-graphite-700 transition-colors hover:text-graphite"
              >
                {item.label}
                <span className="absolute -bottom-1.5 left-0 h-px w-0 bg-orange transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:w-full" />
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <Link
              href="https://instagram.com/focusk.studio"
              target="_blank"
              rel="noopener noreferrer"
              className="hidden label-mono text-graphite-500 transition-colors hover:text-orange sm:inline"
            >
              @focusk.studio
            </Link>

            <Link href="/cliente" className="btn btn-primary hidden sm:inline-flex">
              Área do cliente
            </Link>

            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
              aria-controls="menu-mobile"
              aria-label={open ? "Fechar menu" : "Abrir menu"}
              className="flex h-11 w-11 flex-col items-center justify-center gap-1.5 rounded-full border border-graphite/15 bg-white/70 backdrop-blur transition-colors hover:border-orange lg:hidden"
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
      </div>

      {/* Menu mobile */}
      <div
        id="menu-mobile"
        className={`fixed inset-0 z-40 bg-pink transition-[opacity,visibility] duration-500 lg:hidden ${
          open ? "visible opacity-100" : "invisible opacity-0"
        }`}
      >
        <div className="flex h-full flex-col justify-between px-6 pb-10 pt-[calc(var(--header-h)+2rem)]">
          <nav className="flex flex-col gap-1" aria-label="Menu móvel">
            {NAV.map((item, i) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                style={{ transitionDelay: `${i * 60}ms` }}
                className={`text-headline border-b border-graphite/10 py-3 transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                  open ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"
                }`}
              >
                <span className="label-mono mr-3 align-middle text-orange">
                  0{i + 1}
                </span>
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="flex flex-col gap-3">
            <Link href="/cliente" className="btn btn-orange w-full" onClick={() => setOpen(false)}>
              Área do cliente
            </Link>
            <a
              href="https://instagram.com/focusk.studio"
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-ghost w-full"
            >
              @focusk.studio
            </a>
          </div>
        </div>
      </div>
    </header>
  );
}
