/**
 * Tipos do banco de dados (espelham supabase/migrations/*.sql).
 * Quando o Supabase gerar os tipos automaticamente, este arquivo pode ser
 * substituído por `Database` gerado — mantendo os mesmos nomes de tabela.
 */

export type UserRole = "admin" | "client";
export type ClientStatus = "active" | "invited" | "archived";
export type ProjectStatus = "planning" | "in_progress" | "review" | "delivered" | "archived";
export type FileStatus = "internal" | "pending" | "approved" | "released";
export type ApprovalStatus = "pending" | "approved" | "changes_requested";
export type AgentActionStatus = "proposed" | "confirmed" | "executed" | "failed" | "cancelled";
export type OrderStatus = "pending" | "paid" | "failed" | "refunded" | "cancelled";
export type SubscriptionStatus = "trialing" | "active" | "past_due" | "cancelled" | "paused";

export interface Client {
  id: string;
  name: string;
  slug: string;
  email: string | null;
  phone: string | null;
  status: ClientStatus;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface Profile {
  id: string;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
  role: UserRole;
  client_id: string | null;
  is_active: boolean;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  kind: "project" | "file";
  client_id: string | null;
  color: string | null;
  sort_order: number;
  created_at: string;
}

export interface Project {
  id: string;
  client_id: string | null;
  name: string;
  slug: string;
  summary: string | null;
  description: string | null;
  category: string | null;
  tags: string[];
  status: ProjectStatus;
  cover_url: string | null;
  accent_color: string | null;
  published: boolean;
  sort_order: number;
  started_at: string | null;
  delivered_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProjectImage {
  id: string;
  project_id: string;
  storage_path: string;
  alt: string | null;
  sort_order: number;
  created_by: string | null;
  created_at: string;
}

export interface Folder {
  id: string;
  project_id: string;
  parent_id: string | null;
  name: string;
  path: string;
  sort_order: number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface FileRecord {
  id: string;
  project_id: string;
  folder_id: string | null;
  client_id: string | null;
  name: string;
  description: string | null;
  category: string | null;
  storage_bucket: string;
  storage_path: string;
  mime_type: string | null;
  size_bytes: number;
  checksum: string | null;
  current_version: number;
  status: FileStatus;
  is_visible_to_client: boolean;
  uploaded_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface FileVersion {
  id: string;
  file_id: string;
  version: number;
  storage_path: string;
  mime_type: string | null;
  size_bytes: number;
  note: string | null;
  created_by: string | null;
  created_at: string;
}

export interface Approval {
  id: string;
  file_id: string;
  project_id: string;
  client_id: string | null;
  status: ApprovalStatus;
  comment: string | null;
  requested_by: string | null;
  decided_by: string | null;
  decided_at: string | null;
  created_at: string;
}

export interface AuditLog {
  id: number;
  actor_id: string | null;
  actor_role: UserRole | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  summary: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface AgentConversation {
  id: string;
  admin_id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

export interface AgentMessage {
  id: string;
  conversation_id: string;
  role: "user" | "assistant" | "tool" | "system";
  content: string;
  tool_calls: unknown[];
  created_at: string;
}

export interface AgentAction {
  id: string;
  conversation_id: string | null;
  message_id: string | null;
  admin_id: string | null;
  action_type: string;
  status: AgentActionStatus;
  proposal: AgentActionProposal;
  result: Record<string, unknown> | null;
  client_id: string | null;
  project_id: string | null;
  created_at: string;
  confirmed_at: string | null;
  executed_at: string | null;
}

/** Resumo exibido à administradora antes de qualquer execução. */
export interface AgentActionProposal {
  cliente: string | null;
  projeto: string | null;
  pasta: string | null;
  arquivo: string | null;
  versao?: string | null;
  nome?: string | null;
  descricao?: string | null;
  categoria?: string | null;
  visivelAoCliente: boolean;
  operacao: "enviar" | "substituir" | "excluir" | "liberar" | "criar_pasta" | "mover" | "consulta";
  justificativa?: string;
}

export interface Order {
  id: string;
  client_id: string | null;
  project_id: string | null;
  description: string;
  amount_cents: number;
  currency: string;
  status: OrderStatus;
  provider: string | null;
  provider_ref: string | null;
  checkout_enabled: boolean;
  created_at: string;
  updated_at: string;
}

export interface Subscription {
  id: string;
  client_id: string;
  plan_code: string;
  status: SubscriptionStatus;
  provider: string | null;
  provider_ref: string | null;
  current_period_start: string | null;
  current_period_end: string | null;
  trial_ends_at: string | null;
  access_on_past_due: boolean;
  cancel_at_period_end: boolean;
  created_at: string;
  updated_at: string;
}

export interface WebhookEvent {
  id: string;
  provider: string;
  event_id: string;
  type: string;
  payload: Record<string, unknown>;
  signature_ok: boolean;
  processed_at: string | null;
  error: string | null;
  received_at: string;
}

export interface Notification {
  id: string;
  type: string;
  recipient: string;
  subject: string;
  body: string;
  metadata: Record<string, unknown>;
  status: "queued" | "sent" | "failed";
  provider_ref: string | null;
  error: string | null;
  created_at: string;
  sent_at: string | null;
}
