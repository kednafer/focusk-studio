import type { Metadata } from "next";
import Link from "next/link";
import { AgentChat } from "@/components/agent/agent-chat";
import { PageHeader } from "@/components/admin/ui";
import { requireAdmin } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/data/portfolio";
import { configStatus } from "@/lib/env";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Agente de IA" };

/**
 * Agente de IA privado — acessível somente à administradora.
 *
 * A autorização é verificada aqui (`requireAdmin`), no `proxy.ts`, nas rotas
 * `/api/agent/**` e no RLS. O estado da integração é lido no servidor a cada
 * request: sem chave de IA, a tela mostra como configurar em vez de simular
 * respostas. Nenhuma chave é enviada ao navegador.
 */
export default async function AgentPage() {
  await requireAdmin();

  const ai = configStatus().find((service) => service.service === "ai");

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="privado · somente administradora"
        title="Agente de IA"
        description="Assistente restrito ao painel. Ele consulta clientes, projetos, pastas e arquivos; qualquer alteração só acontece depois do resumo e da sua confirmação explícita."
        actions={
          <Link href="/admin/arquivos" className="btn btn-ghost px-5 py-3">
            Gerenciar arquivos
          </Link>
        }
      />

      <AgentChat
        aiConfigured={ai?.configured ?? false}
        aiMissing={ai?.missing ?? []}
        aiFallback={ai?.fallback ?? ""}
        supabaseConfigured={isSupabaseConfigured()}
      />

      <p className="text-xs leading-relaxed text-graphite-500">
        Toda solicitação, proposta, confirmação e execução fica registrada em{" "}
        <code className="font-mono">agent_actions</code> e em{" "}
        <code className="font-mono">audit_logs</code>, com data e responsável. O agente não
        contorna o RLS, não expõe credenciais e não inventa arquivos anexados.
      </p>
    </div>
  );
}
