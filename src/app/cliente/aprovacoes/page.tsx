import type { Metadata } from "next";
import Link from "next/link";
import { requireClient } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/data/portfolio";
import { getClientPendingApprovals, getClientScope } from "@/lib/data/client-portal";
import { Reveal } from "@/components/motion/reveal";
import { formatBytes, formatDateTime } from "@/components/client/format";
import { ApprovalActions } from "@/components/client/approval-actions";
import {
  EmptyState,
  ErrorState,
  NoClientLinked,
  Notice,
  PageHeader,
  SupabaseNotConfigured,
} from "@/components/client/client-ui";

export const metadata: Metadata = { title: "Aprovações" };

/** Pendências de aprovação da conta, com ações registradas no servidor. */
export default async function ClientApprovalsPage() {
  if (!isSupabaseConfigured()) return <SupabaseNotConfigured />;

  const session = await requireClient();
  const scope = getClientScope(session);
  if (!scope) return <NoClientLinked />;

  const approvals = await getClientPendingApprovals(scope);
  if (!approvals.ok) return <ErrorState message={approvals.message} />;

  const list = approvals.data;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Aprovações"
        title="Aguardando seu parecer"
        lede="Aprove o material ou peça ajustes com um comentário. Sua decisão fica registrada com data e responsável."
        meta={
          <span className="label-mono text-graphite-400">
            {list.length} {list.length === 1 ? "pendência" : "pendências"}
          </span>
        }
      />

      <Notice>
        O download fica disponível depois que o arquivo é aprovado. Até lá, confira nome,
        projeto e descrição — qualquer dúvida, peça ajustes com um comentário.
      </Notice>

      {list.length === 0 ? (
        <EmptyState
          title="Nada aguardando seu parecer"
          description="Quando o estúdio enviar um material para aprovação, ele aparece nesta lista com prazo e responsável."
          action={
            <Link href="/cliente/arquivos" className="btn btn-ghost">
              Ver arquivos liberados
            </Link>
          }
        />
      ) : (
        <ul className="space-y-5">
          {list.map((approval, index) => (
            <Reveal key={approval.id} delay={Math.min(index, 5) * 60}>
              <li className="rounded-[var(--radius-card)] border border-graphite/10 bg-white p-6">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-graphite/10 pb-4">
                  <div className="min-w-0">
                    <p className="label-mono text-orange">
                      {approval.projectName}
                    </p>
                    <h2 className="text-title mt-2 break-words">{approval.fileName}</h2>
                    {approval.fileDescription && (
                      <p className="mt-2 max-w-2xl text-sm text-graphite-600">
                        {approval.fileDescription}
                      </p>
                    )}
                  </div>
                  <span className="chip border-orange/40 bg-orange-50 text-orange-600">
                    pendente
                  </span>
                </div>

                <dl className="mt-4 grid gap-3 sm:grid-cols-3">
                  <div>
                    <dt className="label-mono text-graphite-400">Enviado em</dt>
                    <dd className="mt-1 text-sm text-graphite-700">
                      {formatDateTime(approval.createdAt)}
                    </dd>
                  </div>
                  <div>
                    <dt className="label-mono text-graphite-400">Tamanho</dt>
                    <dd className="mt-1 text-sm text-graphite-700">
                      {formatBytes(approval.fileSizeBytes)}
                    </dd>
                  </div>
                  <div>
                    <dt className="label-mono text-graphite-400">Status do arquivo</dt>
                    <dd className="mt-1 text-sm text-graphite-700">
                      {approval.fileStatus === "pending"
                        ? "aguardando aprovação"
                        : approval.fileStatus}
                    </dd>
                  </div>
                </dl>

                <div className="mt-6 border-t border-graphite/10 pt-5">
                  <ApprovalActions approvalId={approval.id} />
                </div>
              </li>
            </Reveal>
          ))}
        </ul>
      )}
    </div>
  );
}
