import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { resolveLogoSrc } from "@/lib/logo-path";

const LINES = [
  { text: "ONDE TEM", outline: false },
  { text: "MUITO RUÍDO,", outline: false },
  { text: "A GENTE", outline: true },
  { text: "DÁ FOCO.", outline: false },
] as const;

export function Hero() {
  const logoSrc = resolveLogoSrc();

  return (
    <section className="relative overflow-hidden bg-pink pt-10 pb-16 md:pt-16 md:pb-24">
      {/* Mancha gráfica autoral */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-40 top-1/4 h-[36rem] w-[36rem] animate-[blob_16s_cubic-bezier(0.83,0,0.17,1)_infinite] rounded-full bg-orange/25 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-32 bottom-0 h-72 w-72 rounded-full bg-white/70 blur-2xl"
      />

      <div className="container-page relative">
        {/* Linha de abertura assimétrica */}
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4 label-mono text-graphite-500 md:mb-14">
          <span className="flex items-center gap-3">
            <span className="h-px w-10 bg-orange" />
            Estúdio criativo independente
          </span>
          <span className="text-right">Identidade · Embalagens · Motion · Social</span>
        </div>

        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-6">
          {/* Tipografia de impacto */}
          <div className="lg:col-span-8">
            <h1 className="text-display" aria-label="Onde tem muito ruído, a gente dá foco.">
              {LINES.map((line, i) => (
                <span
                  key={line.text}
                  className="block animate-[rise_0.9s_cubic-bezier(0.16,1,0.3,1)_both]"
                  style={{ animationDelay: `${120 + i * 110}ms` }}
                >
                  <span
                    className={
                      line.outline
                        ? "text-outline-orange"
                        : i === 3
                          ? "text-orange"
                          : "text-graphite"
                    }
                  >
                    {line.text}
                  </span>
                </span>
              ))}
            </h1>

            <div className="mt-8 max-w-xl animate-[fade_0.7s_cubic-bezier(0.16,1,0.3,1)_both] md:mt-12" style={{ animationDelay: "620ms" }}>
              <p className="text-lede text-graphite-700">
                O <strong className="font-semibold">FOCUSK STUDIO</strong> constrói identidades
                visuais, embalagens e peças em movimento para marcas que precisam ser lembradas —
                com direção autoral do primeiro traço ao arquivo final.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link href="/portfolio" className="btn btn-primary">
                  Ver projetos
                  <span aria-hidden="true">→</span>
                </Link>
                <a
                  href="https://instagram.com/focusk.studio"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-ghost"
                >
                  @focusk.studio
                </a>
              </div>
            </div>
          </div>

          {/* Coluna lateral: insígnia + espécime tipográfico */}
          <div className="flex flex-col items-start gap-8 lg:col-span-4 lg:items-end">
            <div className="relative h-36 w-36 shrink-0 animate-[spin_14s_linear_infinite]">
              <svg viewBox="0 0 140 140" className="h-full w-full" aria-hidden="true">
                <defs>
                  <path
                    id="orbit"
                    d="M70,70 m-52,0 a52,52 0 1,1 104,0 a52,52 0 1,1 -104,0"
                    fill="none"
                  />
                </defs>
                <circle cx="70" cy="70" r="64" fill="none" stroke="#191717" strokeWidth="1" opacity="0.25" />
                <text
                  fill="#191717"
                  fontFamily="var(--font-mono)"
                  fontSize="10.5"
                  letterSpacing="3.1"
                  style={{ textTransform: "uppercase" }}
                >
                  <textPath href="#orbit" startOffset="0">
                    foco · forma · movimento · direção autoral ·
                  </textPath>
                </text>
              </svg>
              <span className="absolute inset-0 flex items-center justify-center text-2xl text-orange" aria-hidden="true">
                ✳
              </span>
            </div>

            {/* Espécime tipográfico */}
            <div className="w-full max-w-xs rounded-[var(--radius-card)] border border-graphite/10 bg-white p-6 shadow-lift">
              <p className="label-mono mb-4 text-graphite-400">Espécime</p>
              <p className="font-[family-name:var(--font-display)] text-6xl font-extrabold leading-none tracking-tighter text-graphite">
                Aa
              </p>
              <div className="mt-4 space-y-1.5 label-mono text-graphite-500">
                <p className="flex justify-between">
                  <span>Display</span>
                  <span className="text-orange">800</span>
                </p>
                <p className="flex justify-between">
                  <span>Corpo</span>
                  <span className="text-orange">400</span>
                </p>
                <p className="flex justify-between">
                  <span>Marca</span>
                  <span className="text-orange">#F94B20</span>
                </p>
              </div>
              <div className="mt-5 flex gap-2">
                <span className="h-6 w-6 rounded-full bg-orange" title="#F94B20" />
                <span className="h-6 w-6 rounded-full bg-pink ring-1 ring-graphite/15" title="#FFF0F4" />
                <span className="h-6 w-6 rounded-full bg-graphite" title="#191717" />
                <span className="h-6 w-6 rounded-full bg-white ring-1 ring-graphite/15" title="#FFFFFF" />
              </div>
            </div>

            <div className="hidden lg:block">
              <Logo src={logoSrc} height={56} />
            </div>
          </div>
        </div>

        {/* Indicador de rolagem */}
        <div className="mt-16 flex items-center justify-between border-t border-graphite/10 pt-6 label-mono text-graphite-500 md:mt-24">
          <span className="flex items-center gap-3">
            <span className="relative block h-10 w-px overflow-hidden bg-graphite/20">
              <span className="absolute inset-x-0 top-0 h-4 animate-[marquee_2.2s_linear_infinite] bg-orange" />
            </span>
            Role para descobrir
          </span>
          <span className="hidden sm:block">01 — Apresentação</span>
        </div>
      </div>
    </section>
  );
}
