import Image from "next/image";
import type { PortfolioProject } from "@/lib/data/portfolio";

/**
 * Capa visual dos projetos.
 *
 * Quando o projeto tem uma imagem real cadastrada (galeria do painel), ela é
 * exibida com recorte editorial. Sem imagem, o projeto recebe uma composição
 * autoral gerada a partir do próprio slug — sem fotos fictícias e sem simular
 * trabalho que não existe.
 */

function hash(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

const PALETTES = [
  { bg: "#191717", fg: "#FFF0F4", accent: "#F94B20" },
  { bg: "#FFF0F4", fg: "#191717", accent: "#F94B20" },
  { bg: "#F94B20", fg: "#FFF0F4", accent: "#191717" },
  { bg: "#FFFFFF", fg: "#191717", accent: "#F94B20" },
  { bg: "#191717", fg: "#F94B20", accent: "#FFF0F4" },
] as const;

export function ProjectCover({
  project,
  priority = false,
  sizes = "(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw",
  showMeta = true,
  className = "",
}: {
  project: PortfolioProject;
  /** true = imagem principal (LCP) da página. */
  priority?: boolean;
  /** Dica de tamanho para o otimizador de imagem do Next. */
  sizes?: string;
  /** Exibe categoria/ano sobre a imagem (desligue quando houver overlay próprio). */
  showMeta?: boolean;
  className?: string;
}) {
  const hasOwnAspect = /(^|\s)aspect-/.test(className);
  const frame = `relative w-full overflow-hidden rounded-[var(--radius-card)] ${
    hasOwnAspect ? "" : "aspect-[4/3]"
  } ${className}`;

  if (project.coverUrl) {
    return (
      <div className={frame}>
        <Image
          src={project.coverUrl}
          alt={`Capa do projeto ${project.name}`}
          fill
          sizes={sizes}
          className="object-cover"
          preload={priority}
        />
        {showMeta && (
          <>
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-graphite/75 via-graphite/10 to-transparent"
            />
            <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 p-5 text-white">
              <span className="label-mono rounded-full bg-orange px-3 py-1.5">
                {project.category ?? "Projeto"}
              </span>
              <span className="label-mono text-white/80">{project.year}</span>
            </div>
          </>
        )}
      </div>
    );
  }

  const seed = hash(project.slug);
  const palette = PALETTES[seed % PALETTES.length];
  const variant = seed % 3;
  const initials = project.name
    .replace(/[^A-Za-zÀ-ÿ\s]/g, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");

  return (
    <div
      className={frame}
      style={{ backgroundColor: palette.bg, color: palette.fg }}
      role="img"
      aria-label={`Capa do projeto ${project.name}`}
      data-priority={priority ? "true" : undefined}
    >
      {/* Grade editorial de fundo */}
      <svg
        className="absolute inset-0 h-full w-full opacity-25"
        aria-hidden="true"
        preserveAspectRatio="none"
        viewBox="0 0 400 300"
      >
        <defs>
          <pattern id={`grid-${seed}`} width="25" height="25" patternUnits="userSpaceOnUse">
            <path d="M25 0H0V25" fill="none" stroke={palette.fg} strokeWidth="0.5" />
          </pattern>
        </defs>
        <rect width="400" height="300" fill={`url(#grid-${seed})`} />
      </svg>

      {/* Elemento geométrico autoral */}
      {variant === 0 && (
        <svg className="absolute -right-16 -top-16 h-[70%] w-[70%]" viewBox="0 0 200 200" aria-hidden="true">
          <circle
            cx="100"
            cy="100"
            r="80"
            fill="none"
            stroke={palette.accent}
            strokeWidth="2"
            strokeDasharray="6 10"
          />
          <circle cx="100" cy="100" r="52" fill={palette.accent} opacity="0.9" />
          <circle cx="100" cy="100" r="22" fill={palette.bg} />
        </svg>
      )}
      {variant === 1 && (
        <svg className="absolute -bottom-20 -left-10 h-[85%] w-[85%]" viewBox="0 0 200 200" aria-hidden="true">
          <rect x="20" y="20" width="160" height="160" rx="40" fill="none" stroke={palette.accent} strokeWidth="3" />
          <rect x="55" y="55" width="90" height="90" rx="24" fill={palette.accent} opacity="0.85" />
          <path d="M20 100H180M100 20V180" stroke={palette.bg} strokeWidth="1.5" opacity="0.5" />
        </svg>
      )}
      {variant === 2 && (
        <svg className="absolute right-6 top-1/2 h-[60%] w-[45%] -translate-y-1/2" viewBox="0 0 160 160" aria-hidden="true">
          {Array.from({ length: 7 }).map((_, i) => (
            <rect
              key={i}
              x={10 + i * 20}
              y={20 + ((seed >> i) % 5) * 8}
              width="12"
              height={120 - ((seed >> i) % 5) * 14}
              rx="6"
              fill={i % 2 ? palette.accent : palette.fg}
              opacity={i % 2 ? 0.95 : 0.35}
            />
          ))}
        </svg>
      )}

      {/* Marcas de corte — sotaque editorial */}
      <svg className="absolute inset-4 h-[calc(100%-2rem)] w-[calc(100%-2rem)]" aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">
        <path d="M0 6V0H6M94 0H100V6M100 94V100H94M6 100H0V94" fill="none" stroke={palette.fg} strokeWidth="0.4" opacity="0.6" />
      </svg>

      {/* Iniciais */}
      <div className="absolute inset-0 flex items-center justify-center">
        <span
          className="select-none font-[family-name:var(--font-display)] font-extrabold leading-none"
          style={{
            fontSize: "clamp(5rem, 18vw, 12rem)",
            letterSpacing: "-0.06em",
            opacity: 0.14,
          }}
          aria-hidden="true"
        >
          {initials}
        </span>
      </div>

      {/* Rodapé da capa */}
      {showMeta && (
        <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 p-5">
          <span
            className="label-mono rounded-full px-3 py-1.5"
            style={{ backgroundColor: palette.accent, color: "#FFFFFF" }}
          >
            {project.category ?? "Projeto"}
          </span>
          <span className="label-mono" style={{ opacity: 0.7 }}>
            {project.year}
          </span>
        </div>
      )}
    </div>
  );
}
