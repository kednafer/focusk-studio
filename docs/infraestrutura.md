# Infraestrutura

Este documento descreve os **14 componentes obrigatórios do briefing** (mapeamento na tabela abaixo), mais as seções adicionais que os sustentam, o que cada um faz, quem o fornece, o estado atual e as regras que valem para todos eles.

> **Data das consultas de preço: 05/12/2026.** Todos os valores são **aproximados**, sujeitos a alteração sem aviso e devem ser reconfirmados no site oficial antes de qualquer contratação. Onde não foi possível confirmar, está escrito **"não verificado"**.

---

## Componentes

### Mapeamento para os 14 componentes obrigatórios do briefing

Nenhum componente do briefing é omitido. Alguns seções abaixo cobrem mais de um
item e alguns itens ganham seção própria — a tabela deixa o mapeamento explícito:

| # do briefing | Componente obrigatório | Seção deste documento |
| --- | --- | --- |
| 1 | Servidor | 5. Hospedagem / deploy |
| 2 | Domínio | 6. Domínio e DNS + SSL |
| 3 | Banco de dados | 1. Banco de dados |
| 4 | Login | 2. Autenticação |
| 5 | Permissões | 15. Permissões (RBAC + RLS) |
| 6 | API | 16. API |
| 7 | Pagamento | 8. Gateway de pagamento — DESATIVADO |
| 8 | Webhook | 17. Webhook |
| 9 | Assinatura | 18. Assinatura (recorrência) |
| 10 | E-mail | 7. E-mail transacional |
| 11 | GitHub | 12. CI/CD (GitHub Actions) |
| 12 | Variáveis de ambiente | 14. Gestão de segredos e variáveis de ambiente |
| 13 | Monitoramento | 9. Monitoramento de erros + 10. Logs/health/auditoria |
| 14 | Backup | 11. Backup e recuperação |

Seções adicionais que sustentam o escopo: 3. Armazenamento, 4. Aplicação web,
13. Agente de IA.

### 1. Banco de dados (Supabase Postgres)
- **Finalidade:** 16 tabelas do domínio (clientes, projetos, arquivos, aprovações, auditoria, agente, pedidos, assinaturas, webhooks, notificações) com RLS ativo.
- **Serviço escolhido:** Supabase Postgres (gerenciado).
- **Estado:** **pendente** — migrations existem (`supabase/migrations/`) mas o projeto em nuvem ainda não foi criado.
- **Custo estimado (05/12/2026, aproximado):** plano **Free**: 500 MB de banco, 5 GB de transferência, 1 GB de storage, 2 projetos; pausa automática após ~1 semana de inatividade; **sem backups automáticos**. Plano **Pro: US$ 25/mês** com backups de 7 dias.
- **Credenciais necessárias:** conta Supabase; `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`.
- **Testes realizados:** migrations e RLS revisados no código local; **execução em nuvem não testada**.
- **Próximo passo:** criar conta/projeto (aprovação da administradora) → `npx supabase link` → `npm run db:migrate`.

### 2. Autenticação (Supabase Auth)
- **Finalidade:** login e-mail/senha, recuperação/redefinição de senha, sessões em cookies (`@supabase/ssr`).
- **Estado:** **pendente** — código completo e revisado (`src/components/auth/auth-forms.tsx`, `src/lib/auth.ts`, `src/proxy.ts`), mas depende do componente 1.
- **Custo:** incluso no Supabase Free/Pro.
- **Credenciais:** mesmas do componente 1 + configuração de SMTP do Supabase Auth para e-mails de senha (**não verificado** — exige configuração no painel).
- **Testes:** fluxo não executado em nuvem (bloqueado pelo componente 1).
- **Próximo passo:** após criar o projeto Supabase, testar login, recuperação e redefinição de senha.

### 3. Armazenamento de arquivos (Supabase Storage)
- **Finalidade:** buckets `portfolio` (público), `brand` (público) e `client-files` (privado, só admin; cliente baixa por URL assinada).
- **Estado:** **pendente** — `0003_storage.sql` pronto; bucket em nuvem não criado.
- **Custo:** Supabase Free inclui 1 GB de storage; excedente é cobrado pelo plano Pro (**valor do excedente: não verificado**).
- **Testes:** política de buckets não executada em nuvem.
- **Próximo passo:** aplicar migrations e testar upload/leitura com usuário `admin` e `client`.

### 4. Aplicação web (Next.js 16)
- **Finalidade:** App Router, páginas públicas, rotas API, proxy de proteção, headers de segurança.
- **Estado:** **configurado** — código no repositório; `npm run typecheck`, `lint` e `build` são os gateways locais.
- **Custo:** R$ 0 (open source).
- **Próximo passo:** manter `typecheck`/`lint`/`build` verdes antes de cada deploy.

### 5. Hospedagem / deploy da aplicação
- **Finalidade:** executar o Next.js em produção (serverless ou servidor gerenciado).
- **Serviço candidato:** **Vercel** (recomendado para Next.js) — alternativas: Render, Railway, Fly.io.
- **Estado:** **aguardando aprovação** — nenhuma conta criada.
- **Custo estimado (05/12/2026, aproximado):**
  - **Vercel Hobby:** US$ 0 — uso **não comercial**; 100 GB de transferência, 1M de invocações de função/mês. **Pro: US$ 20/mês** (uso comercial). ⚠️ um site de estúdio com clientes é uso comercial: o plano **Pro provavelmente é obrigatório** — confirmar com a Vercel.
  - **Render:** plano Free para web services com limitações (hibernação de instância ociosa; **não usar em produção**); planos pagos **não verificados**.
  - **Fly.io:** plano Free dá US$ 5/mês de uso (até 3 Machines, 1 usuário, cartão de crédito obrigatório).
  - **Railway:** **não verificado**.
- **Credenciais:** repositório Git + variáveis de produção (nunca no repositório).
- **Testes:** deploy de produção **não realizado**.
- **Próximo passo:** escolher provedor (decisão da administradora) → criar conta → conectar repositório → configurar env vars.

### 6. Domínio e DNS + SSL
- **Finalidade:** endereço próprio (`seudominio.com.br`), HTTPS e e-mails.
- **Estado:** **aguardando aprovação** — **nenhum domínio será registrado sem aprovação explícita da administradora**.
- **Custo estimado (05/12/2026, aproximado):** Registro.br — **.com.br R$ 40,00/ano** (pagável até 10 anos). Domínios `.com` internacionais: **não verificado**.
- **Credenciais:** conta no registrar + acesso ao DNS.
- **Testes:** nenhum (domínio inexistente).
- **Próximo passo:** aprovação da administradora → registro → apontar DNS para o provedor de deploy (SSL automático na Vercel/Render).

### 7. E-mail transacional (ex.: Resend)
- **Finalidade:** notificação de novos contatos (`/api/contact`), e-mails de autenticação, alertas operacionais.
- **Estado:** **pendente** — código suporta `resend` | `smtp` | `console`; hoje `console` (envia 0 e-mails, apenas log).
- **Custo estimado (05/12/2026, aproximado):** Resend **Free: 3.000 e-mails/mês, 100/dia, 3 domínios**; **Pro US$ 20/mês** com 50.000 e-mails. SMTP alternativo: **não verificado**.
- **Credenciais:** `EMAIL_PROVIDER`, `EMAIL_API_KEY`, `EMAIL_FROM` + SPF/DKIM/DMARC no domínio (domínio pendente — componente 6).
- **Testes:** envio real **não testado** (sem chave/domínio).
- **Próximo passo:** após domínio → cadastro Resend → verificar domínio → preencher env vars → enviar e-mail de teste.

### 8. Gateway de pagamento — **MÓDULO DESATIVADO**
- **Finalidade:** checkout, cobrança pontual e assinaturas recorrentes.
- **Estado:** **aguardando aprovação** — **`PAYMENTS_ENABLED=false`**; nenhum checkout é criado.
- **Custo:** taxa por transação, sem mensalidade nos candidatos (detalhamento e comparativo em [`pagamentos.md`](pagamentos.md)).
- **Testes:** módulo integrado no código, **não habilitado e não testado em sandbox**.
- **Próximo passo:** escolha comercial da administradora → conta no gateway → sandbox → seguir o guia de [`pagamentos.md`](pagamentos.md) (webhook idempotente, `access_on_past_due=true`) → só então considerar `PAYMENTS_ENABLED=true`.

### 9. Monitoramento de erros (Sentry)
- **Finalidade:** capturar exceções de produção com stack trace e alertas.
- **Estado:** **pendente** — `SENTRY_DSN` vazio; `configStatus()` reporta `not_configured`.
- **Custo estimado (05/12/2026, aproximado, fonte secundária):** plano **Free (Developer): US$ 0** — 1 usuário, 5.000 erros/mês, 5M spans, 50 replays. **Team: US$ 29/mês** (US$ 26 anual) — ilimitado em usuários, 50.000 erros/mês. Reconfirmar no site oficial.
- **Credenciais:** `SENTRY_DSN`.
- **Testes:** não configurado.
- **Próximo passo:** criar conta → copiar DSN → configurar no provedor de deploy → forçar um erro de teste e confirmar o alerta.

### 10. Logs, health check e auditoria
- **Finalidade:** logs JSON estruturados (`LOG_LEVEL`), `GET /api/health` e trilha `audit_logs`.
- **Estado:** **configurado** — implementado em `src/lib/api.ts`, `src/app/api/health/route.ts` e gatilhos do banco.
- **Custo:** R$ 0.
- **Limitação conhecida:** rate limit é **em memória por instância** (não distribuído em serverless) e logs dependem do coletor do provedor de deploy (fluxo de logs da Vercel/Render: **não verificado**).
- **Próximo passo:** após deploy, confirmar que `/api/health` responde e que os logs chegam ao painel do provedor.

### 11. Backup e recuperação
- **Finalidade:** proteger banco (dados, RLS, auditoria) e arquivos dos buckets contra perda.
- **Estado:** **pendente** — Supabase Free **não tem backup automático**; nenhum backup manual configurado.
- **Custo:** R$ 0 para backup manual via `pg_dump`/`supabase db dump`; automático exigiria Supabase Pro (US$ 25/mês, backups 7 dias) — **decisão pendente**.
- **Testes:** restauração **não testada**.
- **Próximo passo:** definir frequência → automatizar dump → **testar restauração real** (procedimento em [`recuperacao.md`](recuperacao.md)).

### 12. CI/CD (GitHub Actions) sem segredos
- **Finalidade:** `typecheck` + `lint` + `build` automático a cada push; deploy opcional.
- **Estado:** **pendente** — repositório GitHub e workflows não criados nesta entrega.
- **Custo estimado (05/12/2026, aproximado):** GitHub **Free** com repositório privado inclui **US$ 12/mês** de compute para Actions (padrão Linux US$ 0,006/min — suficiente para dezenas de execuções/mês); repositório público: **gratuito**.
- **Regra:** **nenhum segredo em repositório ou CI** — usar secrets do GitHub Actions; `.env` é ignorado pelo Git.
- **Próximo passo:** criar repositório privado → workflow de CI (sem deploy automático no início) → secrets apenas no painel do GitHub.

### 13. Agente de IA (provedor externo)
- **Finalidade:** assistente privado do painel com ferramentas sobre o projeto (detalhes em [`agente-ia.md`](agente-ia.md)).
- **Estado:** **pendente** — `AI_PROVIDER`/`AI_API_KEY` vazios; sem chave o painel informa ausência e **não** simula respostas.
- **Custo:** por uso do provedor (OpenAI/Anthropic/Google) — **não verificado**; limite diário local `AI_MAX_TOOL_CALLS_PER_RUN=12` já protege contra estouro.
- **Próximo passo:** aprovação de orçamento → criar chave → preencher env vars → testar sem chave primeiro (estado honesto) e depois com chave.

### 14. Gestão de segredos e variáveis de ambiente
- **Finalidade:** manter chaves fora do código — `.env` local (ignorado pelo Git), env vars do provedor de deploy e secrets do CI.
- **Estado:** **configurado** (mecanismo) — `.env.example` com valores fictícios, `.gitignore` cobrindo `.env`, `service_role` restrita a servidor.
- **Custo:** R$ 0.
- **Regra:** nunca commitar `.env`, chaves reais, `service_role` com prefixo `NEXT_PUBLIC_` ou credenciais em documentação.
- **Próximo passo:** ao criar o provedor de deploy, replicar as env vars de produção pelo painel (não por arquivo no Git).

### 15. Permissões (RBAC + RLS)
- **Finalidade:** decidir quem vê o quê. Duas camadas obrigatórias:
  1. **RLS no banco** (`supabase/migrations/0002_rls.sql`): papel `admin` tem acesso administrativo; `client` só lê as próprias linhas via `current_client_id()`; `anon` só lê projetos publicados e buckets públicos.
  2. **Guard na aplicação**: `src/proxy.ts` bloqueia `/admin` e `/cliente` antes do render; `requireAdminApi()`/`requireClientApi()` revalidam em toda rota; `files.is_visible_to_client` decide liberação.
- **Estado:** **configurado** (código + migrations); **não testado em nuvem** — bloqueado pelo componente 3.
- **Reforço:** `0005_security_hardening.sql` impede elevação de privilégio (papel/cliente/status/e-mail não mudam pelo usuário autenticado), revoga `INSERT/DELETE` onde não fazem sentido e torna `audit_logs` *append-only*.
- **Custo:** R$ 0.
- **Próximo passo:** após criar o Supabase, executar as migrations e testar: cliente A não lê dados de cliente B; cliente não lê `/admin`; usuário não altera o próprio papel.

### 16. API
- **Finalidade:** superfície de dados autenticada. Rotas: `/api/contact`, `/api/health`, `/api/auth/logout`, `/api/client/**` (projetos, arquivos, download por URL assinada, aprovações), `/api/admin/**` (clientes, projetos, categorias, pastas, arquivos, versões, aprovações, auditoria, estatísticas), `/api/agent/**`, `/api/payments/**`.
- **Padrões aplicados em toda rota:** validação **zod**, **rate limit** por IP/usuário, **auditoria** em mutação, resposta com `{ok, message|data}`, autorização revalidada no servidor. Upload: **qualquer tipo** de arquivo, enviado direto do navegador ao Storage por URL assinada; tamanho validado por `NEXT_PUBLIC_MAX_UPLOAD_MB` (padrão 500 MB, acima → 413) e limitado pelo projeto Supabase. O backend confirma o objeto e grava `files`/`file_versions` em `complete`.
- **Estado:** **configurado** (código); **testado parcialmente** — `/api/health` e `/api/contact` responderam em execução local; rotas privadas exigem Supabase (pendente).
- **Custo:** R$ 0 (invocações contam no plano do hospedeiro — ver componente 5).
- **Limitação conhecida:** rate limit é em memória por instância; em serverless não é distribuído (documentado, não é substituto de WAF).
- **Próximo passo:** após deploy, validar 401/403/422/429 em produção e registrar em [`api.md`](api.md).

### 17. Webhook
- **Finalidade:** receber eventos do gateway de pagamento e refletir o estado em `orders`/`subscriptions`.
- **Implementação:** `src/app/api/payments/webhook/route.ts` — fluxo fixo: **ler corpo bruto → validar assinatura HMAC → gravar em `webhook_events` com UNIQUE `(provider, event_id)` (idempotência) → só então alterar estado**. Assinatura inválida → 401 e nada é processado. Sem `PAYMENTS_WEBHOOK_SECRET` o endpoint recusa tudo.
- **Estado:** **configurado** no código · **aguardando aprovação** para ativação (depende do componente 8).
- **Testes realizados:** verificação de assinatura revisada no código; **nenhum evento recebido de provedor real** (módulo desativado).
- **Custo:** R$ 0.
- **Próximo passo:** escolha do gateway → conta → segredo do webhook → apontar a URL no painel do provedor → testar em sandbox → conferir linha em `webhook_events`.

### 18. Assinatura (recorrência)
- **Finalidade:** modelar cobrança recorrente quando o plano comercial existir (tabelas `subscriptions` e `orders` já no schema).
- **Estado:** **aguardando aprovação** — nenhum plano, preço ou ciclo definido; **nenhuma cobrança é criada** (`PAYMENTS_ENABLED=false`).
- **Regra inegociável:** falha de pagamento **não bloqueia nem apaga** a área de arquivos do cliente. O estado vira `past_due` e, se `subscriptions.access_on_past_due` for `false`, apenas sinaliza para decisão humana — nunca é decisão automática.
- **Testes:** nenhuma recorrência testada (sem provedor, sem plano).
- **Próximo passo:** definição comercial (planos, preços, ciclo, política de acesso) → ativação conforme [`pagamentos.md`](pagamentos.md).

---

## REGRAS DE IMPLEMENTAÇÃO

1. **Honestidade acima de tudo.** Nunca afirmar em código, docs ou respostas que um serviço está ativo, configurado ou testado se isso não for verdade. Estado real sempre na [matriz de implantação](matriz-implantacao.md).
2. **Nenhum domínio registrado sem aprovação explícita** da administradora (componente 6).
3. **Nenhum segredo no repositório ou na CI.** `.env` fora do Git; secrets só em painel do provedor/GitHub. `.env.example` só com valores fictícios.
4. **Pagamentos permanecem DESATIVADOS** (`PAYMENTS_ENABLED=false`) até aprovação comercial e implementação conforme [`pagamentos.md`](pagamentos.md).
5. **A área do cliente nunca é bloqueada nem apagada por falha de pagamento** (`subscriptions.access_on_past_due = true`).
6. **Webhooks idempotentes:** sempre gravar em `webhook_events` com UNIQUE `(provider, event_id)` antes de processar.
7. **Conta admin nunca nasce de cadastro público** — papel sempre `client` no gatilho; promoção apenas via `scripts/promote-admin.ts` com confirmação interativa.
8. **Autorização em duas camadas:** RLS no banco **e** guard na API. Não remover nenhuma.
9. **Auditoria em toda mutação sensível** (criar/editar/apagar clientes, projetos, arquivos, aprovações, ações do agente), com ator, data e resultado — sem gravar senhas/tokens.
10. **Validação zod + rate limit em toda rota pública ou mutável.**
11. **Preços datados e rotulados:** toda citação de custo leva a data da consulta; aproximações marcadas; o que não se confirmou escrever **"não verificado"** — nunca inventar valor.
12. **Gate de qualidade:** `npm run typecheck && npm run lint && npm run build` verdes antes de qualquer deploy.
13. **Backup com restauração testada.** Backup não testado não é backup.
14. **Tratamento honesto de estados degradados:** sem Supabase → conteúdo fictício rotulado; sem e-mail → resposta dizendo que não enviou; sem chave de IA → aviso de integração ausente, nunca simulação.
