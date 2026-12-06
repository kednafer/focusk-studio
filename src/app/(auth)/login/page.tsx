import type { Metadata } from "next";
import { AuthForms } from "@/components/auth/auth-forms";

export const metadata: Metadata = {
  title: "Entrar",
  description: "Acesso à área de clientes e ao painel administrativo do FOCUSK STUDIO.",
};

export default function LoginPage() {
  return <AuthForms mode="login" />;
}
