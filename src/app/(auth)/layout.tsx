import type { Metadata } from "next";
import Link from "next/link";
import { resolveLogoSrc } from "@/lib/logo-path";
import { Logo } from "@/components/brand/logo";

export const metadata: Metadata = {
  title: "Acesso",
  robots: { index: false, follow: false },
};

/**
 * Layout das páginas de autenticação.
 * Mantém a identidade visual do site, mas com navegação enxuta e foco na tarefa.
 */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  const logoSrc = resolveLogoSrc();

  return (
    <div className="relative min-h-[calc(100dvh-var(--header-h))] overflow-hidden bg-pink">
      {/* Elementos gráficos autorais */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-32 -top-24 h-[30rem] w-[30rem] rounded-full bg-orange/20 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-24 bottom-0 h-72 w-72 rounded-full bg-white/70 blur-2xl"
      />

      <div className="relative grid min-h-[calc(100dvh-var(--header-h))] items-center gap-10 px-5 py-14 lg:grid-cols-2 lg:px-12">
        {/* Coluna de marca */}
        <div className="hidden lg:block">
          <Link href="/" className="inline-block">
            <Logo src={logoSrc} width={180} />
          </Link>

          <h2 className="text-headline mt-10 max-w-md">
            Seu projeto,
            <br />
            <span className="text-orange">seus arquivos,</span>
            <br />
            <span className="text-outline">sem ruído.</span>
          </h2>

          <p className="mt-6 max-w-sm text-graphite-600">
            A área do cliente concentra versões, aprovações e entregas. Cada cliente acessa
            somente os próprios materiais.
          </p>

          <ul className="mt-10 space-y-3">
            {[
              "Arquivos organizados por projeto e pasta",
              "Versões com histórico e nota de alteração",
              "Aprovação registrada com data e responsável",
              "Acesso individual, isolado por cliente",
            ].map((item) => (
              <li key={item} className="flex items-start gap-3 text-sm text-graphite-700">
                <span className="mt-0.5 text-orange" aria-hidden="true">✳</span>
                {item}
              </li>
            ))}
          </ul>
        </div>

        {/* Coluna do formulário */}
        <div className="flex justify-center lg:justify-end">
          {children}
        </div>
      </div>
    </div>
  );
}
