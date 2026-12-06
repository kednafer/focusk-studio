import { Reveal } from "@/components/motion/reveal";
import { TOOLS, SPECIALTIES } from "@/lib/content/demo";

export type Stats = {
  total: number;
  delivered: number;
  inProgress: number;
  categories: number;
  clients: number;
};

/**
 * Indicadores — exibidos APENAS quando há dados reais cadastrados.
 * Sem banco configurado, `stats` é null e a seção inteira não é renderizada.
 */
export function StatsSection({ stats }: { stats: Stats | null }) {
  if (!stats) return null;

  const items = [
    { value: stats.total, label: "Projetos publicados", suffix: "" },
    { value: stats.delivered, label: "Entregues", suffix: "" },
    { value: stats.inProgress, label: "Em produção", suffix: "" },
    { value: stats.categories, label: "Categorias de trabalho", suffix: "" },
    { value: stats.clients, label: "Clientes ativos", suffix: "" },
  ];

  return (
    <section id="indicadores" className="bg-orange py-16 text-white md:py-20">
      <div className="container-page">
        <div className="mb-8 flex items-center justify-between gap-4 border-b border-white/25 pb-4">
          <p className="label-mono flex items-center gap-3">
            <span className="h-px w-8 bg-white" />
            05 — Indicadores reais
          </p>
          <span className="label-mono hidden text-white/70 sm:block">
            dados cadastrados na plataforma
          </span>
        </div>

        <dl className="grid grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-5">
          {items.map((item, i) => (
            <Reveal key={item.label} delay={i * 70}>
              <div className="border-l border-white/30 pl-4">
                <dt className="sr-only">{item.label}</dt>
                <dd>
                  <span
                    className="block font-[family-name:var(--font-display)] font-extrabold leading-none tracking-tighter"
                    style={{ fontSize: "clamp(2.75rem, 6vw, 4.5rem)" }}
                  >
                    {item.value}
                    {item.suffix}
                  </span>
                  <span className="label-mono mt-3 block text-white/80">{item.label}</span>
                </dd>
              </div>
            </Reveal>
          ))}
        </dl>
      </div>
    </section>
  );
}

export function ToolsSection() {
  return (
    <section id="ferramentas" className="bg-pink py-20 md:py-32">
      <div className="container-page">
        <div className="grid-editorial">
          <div className="col-span-12 md:col-span-4">
            <Reveal>
              <p className="label-mono mb-4 flex items-center gap-3 text-graphite-500">
                <span className="h-px w-8 bg-orange" />
                06 — Ferramentas
              </p>
              <h2 className="text-headline">
                Onde o
                <br />
                <span className="text-orange">trabalho</span>
                <br />
                acontece
              </h2>
              <p className="mt-6 max-w-sm text-graphite-600">
                A ferramenta é meio. O que importa é a decisão — mas escolhemos cada uma para o
                que ela faz de melhor.
              </p>
            </Reveal>
          </div>

          <div className="col-span-12 md:col-span-8">
            <Reveal delay={100}>
              <ul className="grid gap-px overflow-hidden rounded-[var(--radius-card)] bg-graphite/10 sm:grid-cols-2 lg:grid-cols-4">
                {TOOLS.map((tool) => (
                  <li
                    key={tool.name}
                    className="group flex min-h-32 flex-col justify-between bg-white p-5 transition-colors duration-500 hover:bg-orange"
                  >
                    <span className="label-mono text-graphite-400 transition-colors group-hover:text-white/70">
                      {tool.field}
                    </span>
                    <span className="font-[family-name:var(--font-display)] text-xl font-bold transition-colors group-hover:text-white">
                      {tool.name}
                    </span>
                  </li>
                ))}
              </ul>
            </Reveal>

            <Reveal delay={180}>
              <div className="mt-8">
                <p className="label-mono mb-4 text-graphite-500">Especialidades</p>
                <div className="flex flex-wrap gap-2">
                  {SPECIALTIES.map((s) => (
                    <span
                      key={s}
                      className="chip bg-white transition-colors duration-300 hover:border-orange hover:text-orange"
                    >
                      {s}
                    </span>
                  ))}
                </div>
              </div>
            </Reveal>
          </div>
        </div>
      </div>
    </section>
  );
}
