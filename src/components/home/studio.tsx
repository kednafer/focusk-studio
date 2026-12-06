import { Reveal } from "@/components/motion/reveal";

const SERVICES = [
  {
    n: "01",
    title: "Identidade visual",
    text: "Logotipo, sistema de marca, manual e aplicações. Uma marca que funciona na fachada e no ícone.",
    tags: ["Logo", "Sistema", "Manual"],
  },
  {
    n: "02",
    title: "Embalagens",
    text: "Estrutura, grade e arte final para produção. Do primário ao secundário, com arquivo de fábrica.",
    tags: ["Print", "Arte final", "Prova"],
  },
  {
    n: "03",
    title: "Motion",
    text: "Vinhetes, selos e transições com curva própria. A marca aprende a se mover antes de se assentar.",
    tags: ["Abertura", "Selo", "Transição"],
  },
  {
    n: "04",
    title: "Social media",
    text: "Grade editorial e templates editáveis que assinam a peça sem competir com o conteúdo.",
    tags: ["Feed", "Stories", "Template"],
  },
] as const;

export function StudioSection() {
  return (
    <section id="estudio" className="relative bg-bone py-20 md:py-32">
      <div className="container-page">
        <div className="grid-editorial">
          {/* Cabeçalho assimétrico */}
          <div className="col-span-12 md:col-span-3">
            <Reveal>
              <p className="label-mono sticky top-32 flex items-center gap-3 text-graphite-500">
                <span className="h-px w-8 bg-orange" />
                02 — O estúdio
              </p>
            </Reveal>
          </div>

          <div className="col-span-12 md:col-span-9">
            <Reveal>
              <h2 className="text-headline text-graphite">
                Somos um estúdio pequeno
                <br />
                por{" "}
                <em className="font-[family-name:var(--font-serif)] font-normal italic text-orange">
                  escolha
                </em>
                .
              </h2>
            </Reveal>

            <div className="mt-10 grid gap-8 sm:grid-cols-2">
              <Reveal delay={80}>
                <p className="text-lede text-graphite-700">
                  Poucos projetos por vez, atenção integral em cada um. Isso significa conversa
                  direta com quem decide, prazos honestos e um processo que você acompanha do
                  começo ao fim.
                </p>
              </Reveal>
              <Reveal delay={160}>
                <p className="text-lede text-graphite-700">
                  Trabalhamos com marcas de comida, serviços, varejo e criadores. O porte muda —
                  o cuidado com a forma, a tipografia e o detalhe não.
                </p>
              </Reveal>
            </div>

            {/* Faixa de princípios */}
            <Reveal delay={220}>
              <div className="mt-12 grid gap-px overflow-hidden rounded-[var(--radius-card)] bg-graphite/10 sm:grid-cols-3">
                {[
                  { k: "Direção", v: "Autoral, não template" },
                  { k: "Processo", v: "Aberto e documentado" },
                  { k: "Entrega", v: "Organizada por pastas" },
                ].map((item) => (
                  <div key={item.k} className="bg-white p-6">
                    <p className="label-mono text-orange">{item.k}</p>
                    <p className="mt-2 font-[family-name:var(--font-display)] text-lg font-bold">
                      {item.v}
                    </p>
                  </div>
                ))}
              </div>
            </Reveal>
          </div>
        </div>

        {/* Serviços */}
        <div className="mt-20 md:mt-28">
          <div className="mb-8 flex items-end justify-between gap-4 border-b border-graphite/10 pb-4">
            <h3 className="text-title">O que fazemos</h3>
            <span className="label-mono hidden text-graphite-500 sm:block">04 frentes</span>
          </div>

          <ul className="divide-y divide-graphite/10">
            {SERVICES.map((s, i) => (
              <li key={s.n}>
                <Reveal delay={i * 70}>
                  <div className="group grid grid-cols-1 items-baseline gap-3 py-7 transition-colors duration-500 hover:bg-pink/60 sm:grid-cols-12 sm:gap-6 sm:px-3">
                    <span className="label-mono text-orange sm:col-span-1">{s.n}</span>
                    <h4 className="text-title transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-2 sm:col-span-4">
                      {s.title}
                    </h4>
                    <p className="text-graphite-600 sm:col-span-5">{s.text}</p>
                    <div className="flex flex-wrap gap-1.5 sm:col-span-2 sm:justify-end">
                      {s.tags.map((t) => (
                        <span key={t} className="chip">
                          {t}
                        </span>
                      ))}
                    </div>
                  </div>
                </Reveal>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
