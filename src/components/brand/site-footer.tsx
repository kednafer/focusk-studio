"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo, type LogoSrc } from "@/components/brand/logo";
import { env } from "@/lib/env";

const INSTAGRAM = "https://instagram.com/focusk.studio";

export function SiteFooter({ logoSrc }: { logoSrc: LogoSrc }) {
  const pathname = usePathname();
  const year = new Date().getFullYear();

  // Áreas privadas têm rodapé próprio — este é só do site público.
  if (pathname.startsWith("/cliente") || pathname.startsWith("/admin")) return null;

  return (
    <footer className="relative overflow-hidden bg-graphite text-white">
      {/* Marquee autoral */}
      <div className="border-y border-white/10 py-4">
        <div className="flex w-max animate-[marquee_38s_linear_infinite] gap-8 whitespace-nowrap will-change-transform">
          {Array.from({ length: 8 }).map((_, i) => (
            <span key={i} className="label-mono flex items-center gap-8 text-white/70">
              Identidade visual
              <span className="text-orange">✳</span>
              Embalagens
              <span className="text-orange">✳</span>
              Motion
              <span className="text-orange">✳</span>
              Social media
              <span className="text-orange">✳</span>
            </span>
          ))}
        </div>
      </div>

      <div className="container-page grid grid-cols-1 gap-12 py-16 md:grid-cols-12 md:py-24">
        <div className="md:col-span-5">
          <div className="inline-block rounded-2xl bg-orange p-4">
            <Logo src={logoSrc} width={168} />
          </div>
          <p className="mt-6 max-w-sm text-lede text-white/70">
            Estúdio criativo independente. Construímos marcas com{" "}
            <em className="font-[family-name:var(--font-serif)] italic text-orange">
              direção autoral
            </em>{" "}
            — do primeiro traço ao último arquivo entregue.
          </p>
        </div>

        <nav className="md:col-span-3" aria-label="Navegação do rodapé">
          <p className="label-mono mb-5 text-white/40">Navegar</p>
          <ul className="space-y-3">
            {[
              { href: "/#estudio", label: "Estúdio" },
              { href: "/portfolio", label: "Projetos" },
              { href: "/#cases", label: "Cases" },
              { href: "/#ferramentas", label: "Ferramentas" },
              { href: "/#contato", label: "Contato" },
              { href: "/cliente", label: "Área do cliente" },
            ].map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  className="group inline-flex items-center gap-2 text-white/80 transition-colors hover:text-orange"
                >
                  <span className="h-px w-0 bg-orange transition-all duration-500 group-hover:w-4" />
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="md:col-span-4">
          <p className="label-mono mb-5 text-white/40">Contato</p>
          <a
            href={INSTAGRAM}
            target="_blank"
            rel="noopener noreferrer"
            className="group block"
          >
            <span className="text-title block text-white transition-colors group-hover:text-orange">
              {env.instagram}
            </span>
            <span className="label-mono mt-2 block text-white/40">
              Instagram oficial · abre em nova aba
            </span>
          </a>

          <div className="mt-8 flex flex-wrap gap-2">
            <span className="chip border-white/20 text-white/70">Disponível para projetos</span>
            <span className="chip border-orange/50 text-orange">Atendimento remoto</span>
          </div>
        </div>
      </div>

      <div className="border-t border-white/10">
        <div className="container-page flex flex-col items-start justify-between gap-3 py-6 label-mono text-white/40 sm:flex-row sm:items-center">
          <span>
            © {year} {env.siteName} · todos os direitos reservados
          </span>
          <span className="flex items-center gap-4">
            <Link href="/privacidade" className="transition-colors hover:text-white">
              Privacidade
            </Link>
            <span className="text-white/20">/</span>
            <Link href="/termos" className="transition-colors hover:text-white">
              Termos
            </Link>
          </span>
        </div>
      </div>
    </footer>
  );
}
