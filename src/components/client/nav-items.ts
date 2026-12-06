/** Navegação da área do cliente — usada pelo shell (sidebar + gaveta móvel). */
export type ClientNavItem = {
  href: string;
  label: string;
  hint: string;
};

export const CLIENT_NAV: ClientNavItem[] = [
  { href: "/cliente", label: "Visão geral", hint: "Resumo da conta" },
  { href: "/cliente/projetos", label: "Meus projetos", hint: "Andamento e entregas" },
  { href: "/cliente/arquivos", label: "Arquivos", hint: "Materiais liberados" },
  { href: "/cliente/aprovacoes", label: "Aprovações", hint: "Aguardando seu parecer" },
  { href: "/cliente/contato", label: "Contato com o estúdio", hint: "Fale com a FOCUSK" },
];

/** Rota ativa: casa o item exato ou qualquer rota filha. */
export function isActivePath(pathname: string, href: string): boolean {
  if (href === "/cliente") return pathname === "/cliente";
  return pathname === href || pathname.startsWith(`${href}/`);
}
