import type { Metadata } from "next";
import { requireClient } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/data/portfolio";
import { resolveLogoSrc } from "@/lib/logo-path";
import { getClientScope, getPendingApprovalsCount } from "@/lib/data/client-portal";
import { Logo } from "@/components/brand/logo";
import { ClientShell } from "@/components/client/client-shell";

export const metadata: Metadata = {
  title: "Área do cliente",
  robots: { index: false, follow: false },
};

/**
 * Shell da área do cliente.
 *
 * - Server Component: busca sessão, nome do cliente e contagem real de
 *   aprovações pendentes antes de renderizar.
 * - Sem Supabase configurado NÃO finge funcionar: exibe aviso literal e as
 *   páginas filhas mostram o que falta configurar.
 */
export default async function ClienteLayout({ children }: { children: React.ReactNode }) {
  const logoSrc = resolveLogoSrc();

  if (!isSupabaseConfigured()) {
    return (
      <div className="-mt-[var(--header-h)] min-h-dvh bg-bone">
        <header className="border-b border-graphite/10 bg-bone/90 backdrop-blur-xl">
          <div className="container-page flex h-[var(--header-h)] items-center gap-3">
            <Logo src={logoSrc} priority height={40} />
            <span className="label-mono text-graphite-500">área do cliente</span>
          </div>
        </header>
        <div className="container-page py-10">
          <p role="status" className="label-mono mb-6 text-orange-600">
            Banco de dados não configurado — área do cliente indisponível.
          </p>
          {children}
        </div>
      </div>
    );
  }

  const session = await requireClient();
  const scope = getClientScope(session);
  const pendingApprovals = scope ? ((await getPendingApprovalsCount(scope)) ?? 0) : 0;

  const fullName = session.profile.full_name?.trim();
  const userName = fullName || session.email.split("@")[0] || "cliente";

  return (
    <ClientShell
      logoSrc={logoSrc}
      userName={userName}
      userEmail={session.email}
      pendingApprovals={pendingApprovals}
    >
      {children}
    </ClientShell>
  );
}
