# Arquitetura

Visão geral do FOCUSK STUDIO: camadas, modelo de dados, autenticação, controle de acesso e as decisões por trás da autorização **dupla** (banco + API).

---

## 1. Camadas

```
Navegador
   │
   ├─ src/proxy.ts  (Next.js 16 proxy/middleware)
   │     • renova sessão
   │     • /admin  → exige papel "admin"
   │     • /cliente → exige papel "client" ou "admin"
   │     ← primeira barreira, antes de qualquer render
   │
   ├─ Páginas (Server/Client Components)
   │     • /, /portfolio, /portfolio/[slug]   (públicas)
   │     • /(auth)/login|recuperar-senha|redefinir-senha
   │     • /cliente/**, /admin/** (incl. /admin/agente — agente de IA privado)
   │
   └─ Route Handlers  /api/**
         • validação zod (parseBody)
         • rate limit por IP (rateLimit)
         • RBAC (requireAdmin / requireClient — versões API)
         • resposta padronizada ok/fail (src/lib/api.ts)
         • auditoria (audit) + logs sanitizados (log)
              │
              ▼
        Supabase
        ├─ Auth        (sessões em cookies, via @supabase/ssr)
        ├─ Postgres    (RLS ativo em todas as tabelas)
        ├─ Storage     (buckets portfolio / brand / client-files)
        └─ service_role (só em servidor; ignora RLS — src/lib/supabase/admin.ts)
```

### Bibliotecas-chave

| Módulo | Papel |
| --- | --- |
| `src/lib/env.ts` | leitura tipada das env vars + `configStatus()` (o que está configurado / falta) |
| `src/lib/api.ts` | `ok`, `fail`, `parseBody`, `rateLimit`, `audit`, `log`, `sanitize` |
| `src/lib/auth.ts` | `getSession`, `requireAdmin`, `requireClient` + variantes `*Api` para Route Handlers |
| `src/lib/email.ts` | e-mail transacional: `resend` \| `smtp` \| `console` |
| `src/lib/types.ts` | tipos TypeScript que espelham as migrations |
| `src/lib/supabase/*` | clientes `browser`, `server`, `admin` (service_role), `status` |

---

## 2. Modelo de dados (16 tabelas — `0001_init.sql`)

### Identidade e acesso
| Tabela | Conteúdo |
| --- | --- |
| `profiles` | 1:1 com `auth.users`. Coluna `role` com CHECK (`admin` \| `client`) — **papel nasce sempre `client`** via gatilho de cadastro |
| `clients` | cadastro comercial do cliente (empresa, contato) |

### Portfólio
| Tabela | Conteúdo |
| --- | --- |
| `categories` | categorias de projetos |
| `projects` | projetos (com `published` para o portfólio público, `client_id` para o dono) |
| `folders` | estrutura de pastas por projeto |
| `files` / `file_versions` | arquivos entregues + histórico de versões |
| `approvals` | aprovações de entregas pelo cliente |

### Operação
| Tabela | Conteúdo |
| --- | --- |
| `audit_logs` | trilha de auditoria (ação, ator, contexto), preenchida por gatilhos e pela API |
| `agent_conversations` / `agent_messages` / `agent_actions` | conversas, mensagens e **ações propostas** do agente de IA |
| `orders` / `subscriptions` | pedidos e assinaturas de pagamento |
| `webhook_events` | imutabilidade/idempotência de webhooks: **UNIQUE `(provider, event_id)`** |
| `notifications` | notificações internas |

### Integridade
- `updated_at` mantido por gatilho em todas as tabelas relevantes.
- índices em chaves estrangeiras e campos de consulta frequentes.
- `subscriptions.access_on_past_due` com **`DEFAULT true`** — atraso de pagamento **nunca** bloqueia nem apaga a área do cliente (ver [`pagamentos.md`](pagamentos.md)).

## 3. Segurança em camadas

| Camada | Mecanismo | Arquivo |
| --- | --- | --- |
| 1. Roteamento | proxy nega `/admin` a não-admins e `/cliente` a não clientes antes do render | `src/proxy.ts` |
| 2. Banco | **RLS em todas as tabelas** (0002): admin vê tudo; cliente vê só o que é do `current_client_id()` | `0002_rls.sql` |
| 3. API | `requireAdminApi` / `requireClientApi` + rate limit + validação zod + corpo com tamanho máximo | `src/lib/auth.ts`, `src/lib/api.ts` |
| 4. Storage | bucket `client-files` é privado: cliente acessa só por **URL assinada** emitida pela API; buckets públicos (`portfolio`, `brand`) são somente leitura para o cliente | `0003_storage.sql` |
| 5. Cadastro | gatilho cria perfil sempre com `role='client'` — **não existe caminho** para virar admin por signup | `0002_rls.sql` |
| 6. Segredos | `service_role` só em servidor; `.env` fora do Git; headers de segurança em `next.config.ts` | infra |

### Por que autorização no banco **e** na API?

- **RLS no banco** protege mesmo que uma rota nova esqueça de checar papel — o dado simplesmente não é retornado.
- **Guard na API** devolve o código HTTP correto (401/403), controla rate limit e auditoria, e evita depender de erro do banco para negar acesso.
- Remover qualquer uma das camadas cria falha: sem RLS, um vazamento de `service_role` ou rota mal escrita expõe tudo; sem guard de API, o cliente recebe 500 em vez de 403 e não há trilha de auditoria.

## 4. Fluxo de autenticação

1. Login em `/(auth)/login` → Supabase Auth (`signInWithPassword`) → cookies de sessão.
2. `src/proxy.ts` lê a sessão em cada navegação, renova tokens expirados e aplica as regras de rota.
3. Server Components/Route Handlers usam `supabaseServer()` (cookies) — o RLS vale com o papel do usuário.
4. Tarefas administrativas do servidor usam `supabaseAdmin()` (service_role) **deliberadamente**, com auditoria registrada.
5. Logout: `POST /api/auth/logout` limpa a sessão.

## 5. Fluxo de conteúdo do portfólio

1. Admin publica projeto (`published = true`) no painel.
2. `src/lib/data/portfolio.ts` lê do banco via cliente servidor.
3. **Fallback:** sem Supabase configurado ou sem dados, o site serve conteúdo fictício de demonstração rotulado como tal — nunca finge que dados reais existem.

## 6. Estados degradados (comportamento honesto)

`configStatus()` em `src/lib/env.ts` expõe, por serviço (supabase, ai, email, payments, monitoring), o que está configurado e o que falta. Exemplos:

- **payments:** "Módulo integrado porém DESATIVADO" enquanto `PAYMENTS_ENABLED=false`.
- **email:** `console` → apenas log local, envia 0 e-mails.
- **ai:** sem chave → painel informa ausência de integração; **não** simula respostas.

Nenhuma dessas condições é mascarada como "pronto".
