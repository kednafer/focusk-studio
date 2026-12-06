import Image from "next/image";
import Link from "next/link";

/**
 * LOGO OFICIAL DO FOCUSK STUDIO
 * ----------------------------------------------------------------------------
 * A logo é a identidade visual oficial e NUNCA deve ser redesenhada,
 * distorcida ou substituída.
 *
 * Este módulo é seguro para Client e Server Components — o caminho do arquivo
 * é resolvido no servidor por `@/lib/logo-path` e passado como propriedade.
 */

export type LogoSrc = string | null;

export function Logo({
  src,
  className = "",
  priority = false,
  withWordmark = false,
  width = 132,
  bg = "white",
}: {
  src: LogoSrc;
  className?: string;
  priority?: boolean;
  /** Exibe rótulo ao lado da marca (usado no rodapé). */
  withWordmark?: boolean;
  width?: number;
  /** Cor de fundo do container da logo (padrão: branco). Use "transparent" se a logo já tiver fundo. */
  bg?: string;
}) {
  if (!src) {
    return <ProvisionalMark className={className} withWordmark={withWordmark} />;
  }

  const bgColors: Record<string, string> = {
    white: "bg-white",
    graphite: "bg-graphite",
    orange: "bg-orange",
    pink: "bg-pink-50",
    transparent: "bg-transparent",
  };

  const image = (
    <Image
      src={src}
      alt="FOCUSK STUDIO"
      width={width}
      height={Math.round((width * 44) / 132)}
      priority={priority}
      className={`h-auto w-auto object-contain ${className}`}
      sizes={`${width}px`}
    />
  );

  const container = (
    <span
      className={`inline-flex items-center justify-center rounded-xl px-3 py-2 ${bgColors[bg] ?? bgColors.white} shadow-sm border border-white/20`}
    >
      {image}
    </span>
  );

  if (withWordmark) {
    return (
      <span className="flex items-center gap-3">
        {container}
        <span className="label-mono hidden text-white/60 sm:inline">estúdio criativo</span>
      </span>
    );
  }

  return container;
}

export function LogoLink({
  src,
  priority = false,
  className = "",
}: {
  src: LogoSrc;
  priority?: boolean;
  className?: string;
}) {
  return (
    <Link
      href="/"
      aria-label="FOCUSK STUDIO — página inicial"
      className={`group relative inline-flex items-center ${className}`}
    >
      <span className="absolute -inset-3 rounded-full transition-colors duration-500 group-hover:bg-orange/10" />
      <span className="relative">
        <Logo src={src} priority={priority} />
      </span>
    </Link>
  );
}

/**
 * Marca provisória — NÃO é a logo oficial.
 * Some automaticamente assim que o arquivo for adicionado.
 */
export function ProvisionalMark({
  className = "",
  withWordmark = false,
  title = "Marca provisória — aguardando arquivo da logo oficial",
}: {
  className?: string;
  withWordmark?: boolean;
  title?: string;
}) {
  return (
    <span
      className={`inline-flex items-baseline gap-1.5 rounded-xl bg-white px-3 py-2 shadow-sm border border-white/20 font-[family-name:var(--font-display)] font-extrabold tracking-tight ${className}`}
      aria-label="FOCUSK STUDIO"
      title={title}
    >
      <span className="text-[1.35rem] leading-none text-orange">focusk</span>
      <span className="text-[1.35rem] leading-none text-current">studio</span>
      {withWordmark && <span className="sr-only"> (marca provisória)</span>}
    </span>
  );
}
