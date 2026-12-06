/**
 * Conteúdo fictício de demonstração.
 *
 * Usado em dois lugares, sempre identificado como demonstração:
 *  1. `supabase/migrations/0004_seed_demo.sql` carrega o mesmo material no banco.
 *  2. Fallback do portfólio enquanto o Supabase não está configurado.
 *
 * Nenhum dado real de cliente está aqui.
 */

export type DemoProject = {
  slug: string;
  client: string;
  name: string;
  summary: string;
  description: string;
  category: string;
  tags: string[];
  status: "planning" | "in_progress" | "review" | "delivered" | "archived";
  year: string;
  accent: string;
  deliverables: string[];
  process: { step: string; title: string; text: string }[];
};

export const DEMO_PROJECTS: DemoProject[] = [
  {
    slug: "brokados-identidade-visual",
    client: "Brokados Burguer",
    name: "Brokados — Identidade Visual",
    summary:
      "Sistema de marca completo para hamburgueria: logotipo, paleta, tipografia e aplicações.",
    description:
      "Projeto fictício de demonstração. Desenvolvemos um logotipo em letra redonda com contorno, " +
      "uma paleta quente e um sistema de aplicações que vai do cardápio ao uniforme. " +
      "O objetivo era uma marca com presença de rua e leitura rápida em delivery.",
    category: "Identidade Visual",
    tags: ["logo", "branding", "food"],
    status: "delivered",
    year: "2026",
    accent: "#F94B20",
    deliverables: [
      "Logotipo principal e versões",
      "Manual de marca (28 páginas)",
      "Paleta e tipografia",
      "Aplicações: uniforme, cardápio, fachada",
    ],
    process: [
      {
        step: "01",
        title: "Imersão",
        text: "Mapeamos o tom de voz, a concorrência local e os pontos de contato de maior circulação.",
      },
      {
        step: "02",
        title: "Traço",
        text: "Construção da letra redonda com contorno, calibrada para leitura em fachada e em ícone de app.",
      },
      {
        step: "03",
        title: "Sistema",
        text: "Paleta, grade e regras de aplicação que sustentam o material sem depender do designer.",
      },
      {
        step: "04",
        title: "Entrega",
        text: "Arquivos finais, manual e organização por pastas na área do cliente.",
      },
    ],
  },
  {
    slug: "brokados-embalagens",
    client: "Brokados Burguer",
    name: "Brokados — Embalagens",
    summary: "Linha de embalagens primárias e secundárias com sistema de selos e avisos.",
    description:
      "Projeto fictício de demonstração. Papel de saco, xadrez americano, cupons e selos de fechamento, " +
      "todos construídos sobre a mesma grade tipográfica da marca.",
    category: "Embalagens",
    tags: ["packaging", "print"],
    status: "in_progress",
    year: "2026",
    accent: "#F94B20",
    deliverables: [
      "Saco kraft com selo",
      "Xadrez americano",
      "Cupom promocional",
      "Selo de fechamento",
    ],
    process: [
      { step: "01", title: "Inventário", text: "Levantamento de todas as embalagens em uso e seus volumes." },
      { step: "02", title: "Grade", text: "Um único sistema tipográfico para seis peças de formatos diferentes." },
      { step: "03", title: "Prova", text: "Testes de impressão em papel e temperatura de fechamento." },
      { step: "04", title: "Produção", text: "Arquivos de fábrica, especificação de material e aprovação final." },
    ],
  },
  {
    slug: "casa-nuvem-marca-motion",
    client: "Casa Nuvem",
    name: "Casa Nuvem — Marca e Motion",
    summary: "Identidade visual assinada por movimento: aberturas, vinhetes e selos animados.",
    description:
      "Projeto fictício de demonstração. Um sistema de marca pensado para se mover: " +
      "a marca nasce em movimento e se assenta em um frame de descanso.",
    category: "Motion",
    tags: ["motion", "branding"],
    status: "review",
    year: "2026",
    accent: "#F94B20",
    deliverables: [
      "Vinheta de abertura (15s / 5s / 1s)",
      "Selo animado de rodapé",
      "Transições de cena",
      "Pacote de textos animados",
    ],
    process: [
      { step: "01", title: "Ritmo", text: "Definição da curva de movimento antes de qualquer quadro." },
      { step: "02", title: "Construção", text: "Tipografia e forma animadas em timeline, com easing autorais." },
      { step: "03", title: "Revisão", text: "Rodadas de ajuste com a cliente em quadro a quadro." },
      { step: "04", title: "Entrega", text: "Render em múltiplos formatos e pastas organizadas por uso." },
    ],
  },
  {
    slug: "atelie-vert-social",
    client: "Ateliê Vert",
    name: "Ateliê Vert — Social Media",
    summary: "Grade editorial para feed e stories, com templates autorais.",
    description:
      "Projeto fictício de demonstração. Templates editáveis, hierarquia tipográfica " +
      "e um sistema de molduras que assina a peça sem competir com o conteúdo.",
    category: "Social Media",
    tags: ["social", "editorial"],
    status: "planning",
    year: "2026",
    accent: "#F94B20",
    deliverables: [
      "24 templates de feed",
      "12 templates de stories",
      "Grade editorial",
      "Guia de uso",
    ],
    process: [
      { step: "01", title: "Leitura", text: "Análise do conteúdo existente e da frequência de publicação." },
      { step: "02", title: "Grade", text: "Sistema modular que aceita foto, texto longo e destaque de preço." },
      { step: "03", title: "Templates", text: "Peças prontas para edição sem quebrar a hierarquia." },
      { step: "04", title: "Handoff", text: "Arquivo editável e guia curto para quem publica." },
    ],
  },
];

export const DEMO_STATS = {
  projects: DEMO_PROJECTS.length,
  delivered: DEMO_PROJECTS.filter((p) => p.status === "delivered").length,
  inProgress: DEMO_PROJECTS.filter(
    (p) => p.status === "in_progress" || p.status === "review",
  ).length,
  categories: new Set(DEMO_PROJECTS.map((p) => p.category)).size,
};

export const TOOLS = [
  { name: "Figma", field: "Interface e design system" },
  { name: "Illustrator", field: "Logotipo e vetor" },
  { name: "Photoshop", field: "Tratamento de imagem" },
  { name: "After Effects", field: "Motion e vinhetes" },
  { name: "Premiere", field: "Edição e corte" },
  { name: "Blender", field: "3D e produto" },
  { name: "DaVinci", field: "Cor e finalização" },
  { name: "Webflow", field: "Prototipagem web" },
] as const;

export const SPECIALTIES = [
  "Identidade visual",
  "Sistemas de marca",
  "Embalagens",
  "Motion design",
  "Social media",
  "Direção de arte",
  "Tipografia",
  "3D e produto",
] as const;
