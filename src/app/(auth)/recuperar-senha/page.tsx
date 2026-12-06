import type { Metadata } from "next";
import { AuthForms } from "@/components/auth/auth-forms";

export const metadata: Metadata = {
  title: "Recuperar senha",
  description: "Solicite um link seguro de recuperação de senha.",
};

export default function ForgotPasswordPage() {
  return <AuthForms mode="forgot" />;
}
