# Monitoramento e backup

Como observar o sistema em produção e como proteger (e **restaurar**) os dados. Estado atual (07/12/2026): site em produção, Supabase configurado, monitoramento **parcial** (Sentry pendente) e rotina de backup **manual pronta** (`scripts/backup.ps1`) — execução e teste de restauração ainda pendentes.

---

## 1. Health check — `GET /api/health`

Endpoint sem autenticação que **não expõe segredos**, apenas presença/ausência de configuração:

```json
{
  "status": "ok",
  "time": "2026-12-05T12:00:00.000Z",
  "version": "0.1.0",
  "environment": "production",
  "checks": {
    "database": "configured",
    "ai": "not_configured",
    "email": "not_configured",
    "payments": "disabled",
    "monitoring": "not_configured"
  },
  "integrations": [{ "service": "supabase", "configured": true, "missing": [] }]
}
```

- **Uso:** monitor externo (ex.: UptimeRobot — **não verificado/contratado**) chamando a cada 1–5 minutos.
- `payments: "disabled"` é o **estado esperado**.
- `Cache-Control: no-store` — sempre resposta fresca.
- **Estado: configurado no código**; a checagem em produção só pode ser feita **após deploy** (pendente).

## 2. Logs estruturados

Implementado em `src/lib/api.ts` → `log.*`:

```json
{ "level": "error", "msg": "contact.insert_failed", "time": "2026-12-05T12:00:00.000Z", "meta": { "error": "..." } }
```

- Nível controlado por `LOG_LEVEL` (`debug|info|warn|error|silent`; padrão `info`).
- **Sanitização automática:** `sanitize()` oculta recursivamente campos com nomes como `password`, `senha`, `token`, `secret`, `key`, `authorization`, `cookie`, `service_role`.
- Onde os logs vivem: console do provedor de deploy (painel Vercel/Render — **fluxo não verificado** até o deploy existir).
- Logs **não** são retidos em banco (exceto `audit_logs`).

## 3. Trilha de auditoria (`audit_logs`)

- Preenchida pela API (`audit()`) e por gatilhos do banco (`0002_rls.sql`).
- Registra **data, responsável (ator + papel), ação, entidade e resultado** — nunca senhas ou tokens.
- Consultável pelo painel admin em `/admin/auditoria` (API `GET /api/admin/audit` — [`api.md`](api.md)).
- Falha ao gravar auditoria **nunca derruba** a operação principal, mas é logada em `console.error` (sinal para investigar).

## 4. Erros de produção — Sentry (pendente)

- **Estado: pendente** — `SENTRY_DSN` vazio; `configStatus()` reporta `monitoring: not_configured`.
- Custo estimado (05/12/2026, aproximado, fonte secundária): **Free US$ 0** (1 usuário, 5.000 erros/mês); **Team US$ 29/mês**.
- **Para configurar:** criar conta → copiar DSN → variável `SENTRY_DSN` no provedor de deploy → forçar um erro de teste → confirmar alerta por e-mail.
- Enquanto pendente: os `log.error` acima são a única telemetria — **não** há alerta automático.

## 5. Rate limit e limites de custo

| Proteção | Onde | Valor | Limitação |
| --- | --- | --- | --- |
| Rate limit por IP | `/api/contact` e demais rotas via `rateLimit()` | 5/min no contato | **Em memória por instância** — em serverless não é distribuído (contém abuso pontual, não é anti-DDoS) |
| Teto de execuções do agente | `AI_MAX_TOOL_CALLS_PER_RUN` | 12 por rodada | Protege custo de IA localmente |
| Limites do gateway/ provedores | painéis externos | — | Configurar alertas de uso nos painéis (**não verificado**) |

## 6. Backup

### O que proteger
1. **Banco Postgres** — todos os dados (clientes, projetos, metadados de arquivos, aprovações, auditoria).
2. **Storage** — arquivos dos buckets `portfolio`, `brand`, `client-files`.
3. **Segredos** — variáveis da Vercel e chaves do Supabase (no gerenciador de senhas).

### Estado atual
- Supabase configurado e em uso; plano **Free não possui backup automático** (e pausa o projeto após ~1 semana sem atividade).
- **Rotina manual implementada**: [`scripts/backup.ps1`](../scripts/backup.ps1) gera dump comprimido com data/hora e aplica retenção.
- Nenhum agendamento automático foi criado ainda (é uma ação local/sua).
- **Decisão pendente:** Supabase Pro (backups diários de 7 dias, a partir de ~US$ 25/mês) **ou** dump manual agendado (custo R$ 0).

### 6.1 Backup do banco (custo R$ 0) — já pronto

Pré-requisitos:
1. `pg_dump` disponível. Opção sem administrador (já executada nesta máquina):
   ```powershell
   ./scripts/setup-backup-tools.ps1   # instala em %LOCALAPPDATA%\focusk-tools e ajusta o PATH
   ```
   Alternativa: `winget install PostgreSQL.PostgreSQL` e reabrir o terminal.
2. `DATABASE_URL` com a connection string do Supabase:
   **Project Settings → Database → Connection string → URI** (modo *Session pooler*, porta 5432; troque `[YOUR-PASSWORD]` pela senha do banco).

```powershell
# a partir da raiz do projeto
$env:DATABASE_URL = "postgresql://postgres.SEUREF:SENHA@aws-0-sa-east-1.pooler.supabase.com:5432/postgres"
./scripts/backup.ps1
```

O script:
- grava `backups/focusk-AAAAMMDD-HHMMSS.dump` (formato custom, comprimido);
- remove dumps com mais de **30 dias**;
- imprime o comando de restauração.

> `backups/` e `*.dump` estão no `.gitignore` — o dump **nunca** vai para o Git.

### 6.2 Backup do Storage — script pronto

Pré-requisito: `.env` com `NEXT_PUBLIC_SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY`.

```powershell
node scripts/backup-storage.mjs
# ou apenas alguns buckets
node scripts/backup-storage.mjs --buckets=portfolio,client-files
```

- Baixa recursivamente todos os arquivos para `backups/storage/<AAAAMMDD-HHMMSS>/<bucket>/...`.
- Frequência sugerida: **semanal** (ou após cada entrega importante).
- Preserve os caminhos: a tabela `files.storage_path` aponta para o caminho dentro do bucket.
- Alternativa manual: Supabase → **Storage** → baixar cada bucket.

### 6.3 Agendamento

| Opção | Custo | Observação |
| --- | --- | --- |
| Lembrete semanal + `backup.ps1` manual | R$ 0 | simples e confiável para o volume atual |
| Agendador de Tarefas do Windows | R$ 0 | rodar semanalmente com `DATABASE_URL` no ambiente |
| Supabase Pro | ~US$ 25/mês | backup diário automático + retenção de 7 dias |

### 6.4 Teste de restauração (obrigatório — ainda NÃO realizado)

Backup não testado não é backup. Procedimento detalhado em [`recuperacao.md`](recuperacao.md):
1. Restaurar o dump em um projeto Supabase **descartável** (ou Postgres local).
2. Conferir tabelas, contagens e login de um usuário de teste.
3. Registrar data do teste e resultado em `recuperacao.md`.

### 6.5 Regra 3-2-1

Mantenha **3** cópias, em **2** mídias diferentes, com **1** fora da nuvem do Supabase
(ex.: disco local + nuvem pessoal com versionamento). Backup só no Supabase não conta.

## 7. Resumo de estados

| Item | Estado |
| --- | --- |
| `/api/health` em produção | ✅ configurado e verificado (`database: configured`) |
| Supabase (banco + RLS) | ✅ configurado |
| Logs estruturados + sanitização | ✅ configurado |
| Auditoria `audit_logs` | ✅ configurado |
| Rate limit (por instância) | ✅ configurado com limitação documentada |
| Backup manual do banco (`scripts/backup.ps1`) | ✅ pronto para uso |
| Backup automático do banco | ⏳ pendente (agendamento ou Supabase Pro) |
| Backup dos arquivos do storage | ⏳ manual; rotina pendente |
| Restauração testada | ⏳ pendente (obrigatória) |
| Sentry / alertas de erro | ⏳ pendente |
| Monitor de uptime externo | ⏳ pendente |
