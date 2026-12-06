import type { Metadata } from "next";
import { AuthForms } from "@/components/auth/auth-forms";

export const metadata: Metadata = {
  title: "Nova senha",
  description: "Defina uma nova senha para sua conta.",
};

export default function ResetPasswordPage() {
  return <AuthForms mode="reset" />;
}
