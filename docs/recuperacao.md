# Recuperação

Procedimentos para restaurar dados após perda e para responder a incidentes. **Estado (07/12/2026):** rotina manual de backup pronta (`scripts/backup.ps1`), porém **nenhum backup agendado** e **nenhuma restauração testada** ainda ([`monitoramento-e-backup.md`](monitoramento-e-backup.md)).

> **Princípio:** backup não testado não é backup. Este guia só pode ser marcado como "configurado" após um teste real de restauração.

---

## 1. Inventario do que restaurar

| Ativo | Onde vive | Como se perde | Rotina de backup (proposta) |
| --- | --- | --- | --- |
| Banco (16 tabelas, RLS, auditoria) | Supabase Postgres | exclusão, erro de migration, ataque, pausa do plano Free | dump diário (`supabase db dump`) |
| Arquivos dos buckets | Supabase Storage | exclusão acidental, falha de política | download semanal dos buckets |
| Código | repositório Git | — | Git (remoto privado — **pendente**) |
| Variáveis de ambiente | painel do provedor + `.env` local | — | exportação segura do painel (**não verificado** — procedimento do provedor) |

## 2. Restauração do banco

```powershell
# 1. Dump gerado pelo scripts/backup.ps1 (formato custom, comprimido)
pg_restore --dbname "$DATABASE_URL" --no-owner --no-privileges "backups/focusk-AAAAMMDD-HHMMSS.dump"

# 2. Se o dump estiver em SQL puro (.sql)
psql "$DATABASE_URL" -f "backups/focusk-AAAAMMDD.sql"

# 3. Estrutura (schema) em projeto novo: aplicar migrations pela CLI
npx supabase db push   # aplica 0001→0008; para dados, usar o restore acima
```

**Após restaurar, verificar:**
1. Número de tabelas = 16.
2. Contagem de linhas nas tabelas críticas (`clients`, `projects`, `files`, `audit_logs`, `subscriptions`, `webhook_events`).
3. Login de um usuário `admin` e um `client` de teste.
4. RLS ativo (`relrowsecurity = true` em todas as tabelas).
5. Buckets `portfolio`, `brand`, `client-files` presentes com as políticas corretas.

**Cuidados:**
- O dump contém **dados reais de clientes** — tratar como confidencial; nunca commitar.
- `webhook_events` deve ser restaurado **por completo** (perder a UNIQUE `(provider, event_id)` permitiria reprocessar cobranças duplicadas).
- Após restore em produção, considerar **rotacionar segredos** (service_role, webhook secret) se a causa foi comprometimento.

## 3. Restauração de arquivos (Storage)

Método exato **não verificado** (depende da conta Supabase criada). Plano:
1. Baixar backup semanal dos buckets (ferramenta CLI/API do Supabase — a confirmar).
2. Recriar buckets conforme `0003_storage.sql` (já idempotente para políticas).
3. Reenviar arquivos preservando caminhos — `files` (banco) referencia o caminho no bucket; manter consistência banco↔arquivo.

## 4. Perda total do projeto Supabase

Se a conta/projeto sumir:
1. Criar novo projeto → `npx supabase link --project-ref <novo>`.
2. `npm run db:migrate` (aplica 0001→0008 — **sem** seed de demonstração em produção).
3. Restaurar dump de dados (seção 2).
4. Recriar buckets (0003) e restaurar arquivos (seção 3).
5. Atualizar as 3 env vars no provedor de deploy.
6. Validar `GET /api/health` → `database: "configured"`.

## 5. Códigos de incidente e primeira resposta

| Sintoma | Suspeita | Primeira ação |
| --- | --- | --- |
| `/api/health` com `database: not_configured` | env vars perdidas/erradas | verificar painel do provedor de deploy |
| Erro 500 generalizado no banco | migration quebrada / conexão | `log.error` no painel; se migration recente, reavaliar (rollback via restore do dump anterior) |
| Site fora do ar com hibernação (Render Free) | instância ociosa | upgrade de plano ou ping periódico (**solução temporária**) |
| E-mails não saem | `EMAIL_PROVIDER` vazio ou chave inválida | `/api/health` → `checks.email`; verificar domínio SPF/DKIM |
| Suspeita de vazamento de `service_role` | segredo exposto | **rotacionar chaves no Supabase** → atualizar env vars → auditar `audit_logs` |
| Webhook duplicado / cobrança repetida | UNIQUE `(provider, event_id)` violada | investigar `webhook_events`; pagamentos devem estar `PAYMENTS_ENABLED=false` |

### Ordem de resposta a incidentes
1. **Conter** (desativar a parte afetada; em pagamentos: manter `false`).
2. **Registrar** (data, sintoma, ação) — usar `audit_logs`/logs.
3. **Restaurar** (seção 2/3 conforme o ativo).
4. **Validar** (`/api/health` + checklist pós-deploy de [`deploy.md`](deploy.md)).
5. **Aprender** (causa raiz; se backup falhou, corrigir rotina antes de encerrar).

## 6. Teste de restauração — checklist (AINDA PENDENTE)

- [ ] Dump gerado com data e gravado **fora** do Supabase
- [ ] Restauração executada em banco **descartável**
- [ ] 16 tabelas + RLS + buckets conferidos
- [ ] Login admin e client validados
- [ ] Data do teste e resultado registrados nesta seção

**Resultado do último teste:** nenhum — restauração ainda não realizada.
