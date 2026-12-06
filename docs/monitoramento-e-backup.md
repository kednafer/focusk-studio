# Monitoramento e backup

Como observar o sistema em produção e como proteger (e **restaurar**) os dados. Estado atual: monitoramento **parcialmente configurado** (código pronto, Sentry pendente); backup **pendente**.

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
1. **Banco Postgres** — todos os dados (clientes, projetos, arquivos metadados, auditoria, assinaturas).
2. **Storage** — arquivos dos buckets `portfolio`, `brand`, `client-files`.

### Estado atual: PENDENTE
- Supabase **Free não possui backup automático** (e pausa o projeto após ~1 semana de inatividade).
- Nenhum agendamento de dump foi configurado nesta entrega.
- **Decisão pendente:** pagar Supabase Pro (US$/mês, backups de 7 dias, aprox.) **ou** automatizar dumps manuais (custo R$ 0).

### Rotina proposta (custo R$ 0)

```powershell
# Dump do banco (exemplo — executar em ambiente com Supabase CLI autenticada)
npx supabase db dump --db-url "$DATABASE_URL" --file "backups/focusk-$(Get-Date -Format yyyyMMdd).sql"
```

- **Frequência sugerida:** diária (banco) e semanal (arquivos do storage, via `supabase storage`/API de download — método exato **não verificado** até conta criada).
- **Retenção:** 30 dias de dumps + 1 mensal.
- **Destino:** fora do Supabase (ex.: pasta criptografada em disco local / provedor de objetos com versionamento). **Nunca** deixar backup só na mesma nuvem dos dados.
- **Segredos do dump:** o dump contém dados reais de clientes — tratar como **material confidencial** (nunca commitar).

### Teste de restauração (obrigatório — ainda NÃO realizado)

Backup não testado não é backup. Procedimento detalhado em [`recuperacao.md`](recuperacao.md):
1. Restaurar dump em um projeto Supabase **descartável** (ou banco local).
2. Conferir contagem de tabelas/linhas e login de um usuário de teste.
3. Registrar data do teste e resultado.

## 7. Resumo de estados

| Item | Estado |
| --- | --- |
| `/api/health` no código | configurado |
| Logs estruturados + sanitização | configurado |
| Auditoria `audit_logs` | configurado |
| Rate limit (por instância) | configurado com limitação documentada |
| Sentry / alertas de erro | pendente |
| Monitor de uptime externo | pendente |
| Backup automático do banco | pendente |
| Backup dos arquivos do storage | pendente |
| Restauração testada | pendente |
