import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AdminShell } from "@/components/admin/admin-shell";
import { requireAdmin } from "@/lib/auth";
import { resolveLogoSrc } from "@/lib/logo-path";

export const metadata: Metadata = {
  title: {
    default: "Painel — FOCUSK STUDIO",
    template: "%s — Painel FOCUSK STUDIO",
  },
  robots: { index: false, follow: false },
};

/**
 * Shell do painel administrativo.
 *
 * `requireAdmin()` garante papel de administradora no servidor; o `proxy.ts`
 * é a primeira barreira e o RLS do banco é a última.
 */
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const admin = await requireAdmin();
  const logoSrc = resolveLogoSrc();
  const name = admin.profile.full_name?.trim() || admin.email;

  return (
    <AdminShell user={{ name, email: admin.email }} logoSrc={logoSrc}>
      {children}
    </AdminShell>
  );
}
