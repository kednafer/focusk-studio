import Image from "next/image";
import Link from "next/link";

/**
 * LOGO OFICIAL DO FOCUSK STUDIO
 * ----------------------------------------------------------------------------
 * A logo é a identidade visual oficial e NUNCA deve ser redesenhada,
 * distorcida ou substituída.
 *
 * O arquivo enviado (`logo-focusk.png`) é um post 4:5 com margens vazias em
 * volta da arte. Para exibi-la sem "tampões" e sem distorção, usamos o recorte
 * fiel da arte (`logo-focusk-mark.png`), gerado a partir do original — o
 * desenho é o mesmo, só as margens vazias foram removidas.
 *
 * Este módulo é seguro para Client e Server Components — o caminho do arquivo
 * é resolvido no servidor por `@/lib/logo-path` e passado como propriedade.
 */

export type LogoSrc = string | null;

/** Dimensões reais do recorte `logo-focusk-mark.png` (996 × 886). */
const MARK_WIDTH = 996;
const MARK_HEIGHT = 886;

export function Logo({
  src,
  className = "",
  priority = false,
  withWordmark = false,
  height,
  rounded = true,
}: {
  src: LogoSrc;
  className?: string;
  priority?: boolean;
  /** Exibe rótulo ao lado da marca. */
  withWordmark?: boolean;
  /** Altura em px. Sem valor, a altura vem das classes (`h-10`, etc.). */
  height?: number;
  rounded?: boolean;
}) {
  if (!src) {
    return <ProvisionalMark className={className} withWordmark={withWordmark} />;
  }

  const image = (
    <Image
      src={src}
      alt="FOCUSK STUDIO"
      width={MARK_WIDTH}
      height={MARK_HEIGHT}
      priority={priority}
      style={height ? { height, width: "auto" } : undefined}
      className={`block w-auto max-w-none object-contain ${
        rounded ? "rounded-[22%]" : ""
      } ${className}`}
      sizes={
        height
          ? `${Math.round((height * MARK_WIDTH) / MARK_HEIGHT)}px`
          : "(max-width: 768px) 44px, 64px"
      }
    />
  );

  if (withWordmark) {
    return (
      <span className="flex items-center gap-3">
        {image}
        <span className="label-mono hidden text-white/60 sm:inline">estúdio criativo</span>
      </span>
    );
  }

  return image;
}

export function LogoLink({
  src,
  priority = false,
  className = "",
  height = 44,
}: {
  src: LogoSrc;
  priority?: boolean;
  className?: string;
  height?: number;
}) {
  return (
    <Link
      href="/"
      aria-label="FOCUSK STUDIO — página inicial"
      className={`group relative inline-flex shrink-0 items-center ${className}`}
    >
      <span className="pointer-events-none absolute -inset-2 rounded-[22%] bg-orange/0 transition-colors duration-500 group-hover:bg-orange/10" />
      <span className="relative">
        <Logo src={src} priority={priority} height={height} />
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
      className={`inline-flex items-baseline gap-1.5 rounded-xl bg-white px-3 py-2 font-[family-name:var(--font-display)] font-extrabold tracking-tight shadow-sm ring-1 ring-black/5 ${className}`}
      aria-label="FOCUSK STUDIO"
      title={title}
    >
      <span className="text-[1.35rem] leading-none text-orange">focusk</span>
      <span className="text-[1.35rem] leading-none text-graphite">studio</span>
      {withWordmark && <span className="sr-only"> (marca provisória)</span>}
    </span>
  );
}
