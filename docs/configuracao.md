# Configuração

Referência de **todas** as variáveis de ambiente do projeto. Os valores abaixo são **fictícios** (copiados de `.env.example`). O arquivo real `.env` é ignorado pelo Git.

> **Regra:** nada de chaves reais em `.env.example`, commits, CI ou documentação.

---

## 1. Servidor / banco (Supabase)

| Variável | Origem | Uso | Exemplo fictício | Estado |
| --- | --- | --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase Dashboard → Project Settings → API | cliente browser/server de leituras públicas | `https://SEU-PROJETO.supabase.co` | **pendente** (projeto Supabase não criado) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | idem | chave pública, sujeita ao RLS | `cole-aqui-a-anon-key-ficticia` | **pendente** |
| `SUPABASE_SERVICE_ROLE_KEY` | idem | ignora o RLS; lida **somente** em servidor (`src/lib/supabase/admin.ts`); nunca com prefixo `NEXT_PUBLIC_` | `cole-aqui-a-service-role-ficticia` | **pendente** |

Sem essas três, `supabaseServer()`/`supabaseAdmin()` lançam erro explicando o que falta, e o portfólio cai para conteúdo fictício de demonstração.

## 2. Aplicação

| Variável | Uso | Exemplo fictício | Estado |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_SITE_URL` | URL canônica, links e redirecionamentos | `http://localhost:3000` | configurado para dev; produção **pendente** (domínio aguardando aprovação) |
| `NEXT_PUBLIC_SITE_NAME` | nome exibido na UI | `FOCUSK STUDIO` | configurado |
| `NEXT_PUBLIC_INSTAGRAM_HANDLE` | link social no rodapé | `@focusk.studio` | configurado (ajustar ao perfil real) |
| `NEXT_PUBLIC_MAX_UPLOAD_MB` | teto amigável de upload (MB) validado no navegador/servidor; o limite real é o do projeto Supabase | `500` | opcional (padrão 500) |

## 3. Agente de IA (somente servidor)

| Variável | Uso | Valores válidos | Estado |
| --- | --- | --- | --- |
| `AI_PROVIDER` | provedor | `openai` \| `anthropic` \| `google` (vazio = desativado) | **pendente** (exige cadastro + chave de API) |
| `AI_API_KEY` | chave do provedor | — | **pendente** |
| `AI_MODEL` | modelo específico | conforme provedor | **pendente** |
| `AI_BASE_URL` | override de endpoint (opcional) | URL | vazio |
| `AI_MAX_TOOL_CALLS_PER_RUN` | teto de execuções por rodada (proteção de custo) | inteiro, ex.: `12` | configurado (12) |

Sem chave, o painel **informa** que não há integração configurada — o agente **não** simula respostas. Detalhes em [`agente-ia.md`](agente-ia.md).

## 4. E-mail transacional (somente servidor)

| Variável | Uso | Valores válidos | Estado |
| --- | --- | --- | --- |
| `EMAIL_PROVIDER` | provedor | `resend` \| `smtp` \| `console` (console = só log, envia 0 e-mails) | **pendente** (resend exige cadastro e domínio verificado) |
| `EMAIL_API_KEY` | chave do provedor | — | **pendente** |
| `EMAIL_FROM` | remetente | `FOCUSK STUDIO <noreply@seudominio.com>` | **pendente** (domínio pendente; exige SPF/DKIM/DMARC) |

## 5. Pagamentos — **MÓDULO DESATIVADO**

| Variável | Uso | Valores válidos | Estado |
| --- | --- | --- | --- |
| `PAYMENTS_ENABLED` | chave mestra do checkout | `false` (padrão) \| `true` | **configurado como `false`** — checkout desativado |
| `PAYMENTS_PROVIDER` | gateway | `mercadopago` \| `stripe` \| `asaas` | **aguardando aprovação** (escolha comercial) |
| `PAYMENTS_PUBLIC_KEY` / `PAYMENTS_SECRET_KEY` | chaves do gateway | — | **aguardando aprovação** (exige conta no gateway) |
| `PAYMENTS_WEBHOOK_SECRET` | assinatura do webhook — obrigatória antes de aceitar eventos em produção | — | **aguardando aprovação** |
| `PAYMENTS_MODE` | ambiente | `sandbox` \| `production` | `sandbox` |

Enquanto `PAYMENTS_ENABLED=false`, nenhum checkout é criado. Nunca ative sem seguir [`pagamentos.md`](pagamentos.md) (webhook idempotente, assinaturas com `access_on_past_due=true`).

## 6. Monitoramento e logs

| Variável | Uso | Valores válidos | Estado |
| --- | --- | --- | --- |
| `SENTRY_DSN` | DSN do Sentry para erros de produção | URL | **pendente** (exige cadastro) |
| `LOG_LEVEL` | nível dos logs sanitizados | `debug` \| `info` \| `warn` \| `error` \| `silent` | configurado (`info`) |

## 7. Conta administradora

| Variável | Uso | Estado |
| --- | --- | --- |
| `ADMIN_EMAILS` | lista de e-mails administradores (guia de provisionamento) | vazio — **pendente** |

> **Atenção — divergência conhecida:** o comentário no `.env.example` (linha 71) menciona `npm run admin:create -- --email=...`, mas **esse script não existe** em `package.json`. O mecanismo real é o script interativo `scripts/promote-admin.ts` executado com `npx tsx`. Não foi possível editar `.env.example` nesta entrega; a correção do comentário é uma pendência documentada em [`scripts/README.md`](../scripts/README.md).

---

## Checklist de configuração por ambiente

**Local (mínimo para desenvolver):**
- [ ] `.env` criado a partir de `.env.example`
- [ ] `NEXT_PUBLIC_SITE_URL=http://localhost:3000`

**Local com banco:**
- [ ] Conta e projeto Supabase criados (pendente — exige cadastro)
- [ ] As 3 variáveis Supabase preenchidas
- [ ] `npm run db:migrate` executado com sucesso

**Produção (todos pendentes / aguardando aprovação):**
- [ ] Domínio próprio registrado (aguardando aprovação explícita)
- [ ] Variáveis de produção no provedor de deploy (nunca no repositório)
- [ ] `EMAIL_PROVIDER` + domínio com SPF/DKIM/DMARC
- [ ] `SENTRY_DSN`
- [ ] Pagamentos: **manter `PAYMENTS_ENABLED=false`** até aprovação e follow-up de [`pagamentos.md`](pagamentos.md)
