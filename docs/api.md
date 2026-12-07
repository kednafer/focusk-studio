# API

Referência da API HTTP do FOCUSK STUDIO. Todos os endpoints respondem JSON com o envelope padronizado definido em `src/lib/api.ts`:

- **Sucesso:** `{ "ok": true, "data": ... }` → HTTP 200
- **Erro:** `{ "ok": false, "message": "...", ... }` → HTTP 4xx/5xx

Todas as rotas `/api/*` enviam `Cache-Control: no-store` (definido em `next.config.ts`) e rodam em `runtime = "nodejs"`.

---

## 1. Endpoints existentes (verificados no código)

### `POST /api/contact`
Formulário de contato público (`src/app/api/contact/route.ts`).

- **Rate limit:** 5 requisições por IP a cada 60 s.
- **Corpo (JSON, zod):**

| Campo | Regras |
| --- | --- |
| `name` | string, 2–120 chars (trim) |
| `contact` | string, 3–200 chars — e-mail ou telefone para retorno |
| `message` | string, 10–4000 chars |

- **Comportamento:** grava em `notifications` (via service_role) se o Supabase estiver configurado; envia e-mail **somente** se `EMAIL_PROVIDER` + `EMAIL_API_KEY` existirem; registra auditoria (`contact_message`) e log sanitizado.
- **Resposta 200:**
```json
{ "ok": true, "data": { "delivered": false, "message": "Mensagem registrada. O e-mail ainda não está configurado, então preferimos não prometer envio — fale também pelo Instagram @focusk.studio." } }
```
> A mensagem muda conforme o e-mail está configurado: a API **nunca** promete envio que não vai acontecer.
- **Erros:** `400` corpo JSON inválido · `422` validação zod · `429` rate limit (`retryAfter`) · `500` falha interna.

### `GET /api/health`
Health check para monitoramento (`src/app/api/health/route.ts`). Não expõe segredos — apenas presença/ausência de configuração.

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
- `payments: "disabled"` é o estado esperado (`PAYMENTS_ENABLED=false`).
- **Erros:** nenhum previsto (sempre 200 enquanto a aplicação sobe).

### `POST /api/auth/logout`
Encerra a sessão do Supabase Auth e limpa os cookies (`src/app/api/auth/logout/route.ts`).
- **Erros:** `500` se a sessão não puder ser encerrada.

### `POST /api/payments/checkout` — **DESATIVADO**
Cria sessão de checkout (`src/app/api/payments/checkout/route.ts`). Exige sessão (`requireClientApi`).
- **Corpo (JSON, zod):** `description` (3–200) · `amountCents` (inteiro > 0) · `projectId?` (uuid) · `idempotencyKey` (uuid).
- **Estado atual:** com `PAYMENTS_ENABLED=false` responde **`403`** com `{ ok: false, message, missing: [...], checkoutEnabled: false }` — **nenhuma cobrança é criada e nenhum provedor é contactado**.
- **Rate limit:** 10/min por sessão.
- **Erros:** `401` sem sessão · `403` desativado · `422` validação · `429` rate limit · `502` falha do provedor · `503` sem banco.

### `GET /api/payments/checkout`
Devolve o estado honesto do módulo (`enabled`, `provider`, `missing`, `message`) para a UI exibir "desativado" sem fingir.

### `POST /api/payments/webhook`
Recebe eventos do gateway (`src/app/api/payments/webhook/route.ts`).
- **Fluxo fixo:** corpo bruto → **validação HMAC** (`x-signature` Mercado Pago · `stripe-signature` Stripe · token na query Asaas) → gravação em `webhook_events` (UNIQUE `provider`+`event_id`, idempotência) → só então altera `orders`/`subscriptions`.
- **Respostas:** `200` processado (ou `{ duplicate: true }`) · `400` payload inválido · `401` assinatura inválida · `403` módulo desativado · `500` falha ao processar.
- **Regra:** falha de pagamento **não bloqueia nem apaga** a área do cliente (vira `past_due`, decisão é humana).

---

## 2. Endpoints autenticados (implementados no código)

> Os grupos `/api/client/**`, `/api/admin/**` e `/api/agent/**` estão **implementados no código** e verificados por `typecheck`/`lint`/`build` (rotas presentes no build de produção). A execução funcional depende do Supabase configurado — sem ele, as rotas respondem erro honesto em vez de simular dados. Estado por componente na [matriz de implantação](matriz-implantacao.md).

### Convenções
- **Autenticação:** cookies de sessão Supabase (mesmos do site). Nunca token no corpo.
- **RBAC:** `requireClientApi()` para `/api/client/**`; `requireAdminApi()` para `/api/admin/**`.
- **Validação:** sempre zod via `parseBody`.
- **Rate limit:** por sessão/IP via `rateLimit`.
- **Auditoria:** toda mutação chama `audit()` com ator, ação, entidade e resultado.
- **Idempotência de webhook:** gravação em `webhook_events` com UNIQUE `(provider, event_id)` — evento repetido retorna sucesso sem reprocessar.

### `/api/client/**` — área do cliente (papel `client` ou `admin`)

| Método | Rota | Finalidade | Erros típicos |
| --- | --- | --- | --- |
| GET | `/api/client/projects` | projetos do cliente autenticado (isolado por `client_id`) | 401, 403, 503 |
| GET | `/api/client/files` | arquivos liberados, com filtros `projectId`, `folderId`, `category`, `q` | 401, 403, 422, 503 |
| GET | `/api/client/files/[id]/download` | **URL assinada de curta duração (300 s)** — só após revalidar no banco `client_id` + `is_visible_to_client` + status `approved`/`released` | 401, 403, 404, 503 |
| POST | `/api/client/approvals/[id]/decision` | aprovar ou pedir ajustes (`{decision, comment?}`); grava `decided_by`/`decided_at` e atualiza o status do arquivo | 401, 403, 404, 409, 422, 503 |

> **Regra inegociável:** a área do cliente **nunca** é bloqueada ou apagada por falha de pagamento (`subscriptions.access_on_past_due = true`). Ver [`pagamentos.md`](pagamentos.md).

### `/api/admin/**` — painel administrativo (papel `admin`)

| Método | Rota | Finalidade | Erros típicos |
| --- | --- | --- | --- |
| GET/POST | `/api/admin/clients` (+ `PATCH`/`DELETE` em `[id]`) | CRUD de clientes (DELETE arquiva) | 401, 403, 409, 422 |
| GET/POST | `/api/admin/projects` (+ `PATCH`/`DELETE` em `[id]`; `PATCH [id]/publish`) | CRUD e publicação de projetos | 401, 403, 404, 409, 422 |
| POST | `/api/admin/projects/[id]/images/upload-url` | URL assinada para enviar imagem da galeria direto ao bucket público `portfolio` | 401, 403, 404, 413, 415, 422 |
| POST | `/api/admin/projects/[id]/images` | confere a imagem enviada, grava em `project_images` e define a capa inicial | 401, 403, 404, 415, 422 |
| PATCH/DELETE | `/api/admin/projects/[id]/images/[imageId]` | definir capa, texto alternativo ou remover imagem (apaga do Storage) | 401, 403, 404, 422 |
| GET/POST | `/api/admin/categories` (+ `PATCH`/`DELETE` em `[id]`) | categorias de projeto e de arquivo | 401, 403, 404, 422 |
| GET/POST | `/api/admin/folders` (+ `DELETE` em `[id]`) | pastas de projeto | 401, 403, 404, 422 |
| GET | `/api/admin/files` | lista arquivos com filtros (busca, projeto, situação, cliente) | 401, 403 |
| POST | `/api/admin/files` (legado, `FormData`) | upload pequeno pelo servidor — a UI usa o fluxo direto abaixo | 401, 403, 413, 422 |
| POST | `/api/admin/files/upload-url` | valida projeto/pasta e devolve URL assinada (2 h) para envio **direto** ao Storage | 401, 403, 404, 413, 422 |
| POST | `/api/admin/files/complete` | confere o objeto no Storage e grava `files` + `file_versions` (+ aprovação) | 401, 403, 404, 409, 422 |
| PATCH/DELETE | `/api/admin/files/[id]` | status/visibilidade/categoria; exclusão com auditoria | 401, 403, 404, 422 |
| POST | `/api/admin/files/[id]/new-version` (legado, `FormData`) | nova versão pelo servidor — a UI usa `upload-url` + `complete` | 401, 403, 404, 413 |
| GET | `/api/admin/approvals` | fila de aprovações | 401, 403 |
| POST | `/api/admin/approvals/[id]/decision` | decisão da administradora sobre a aprovação | 401, 403, 404, 409, 422 |
| GET | `/api/admin/audit` | trilha de auditoria com filtros e paginação | 401, 403 |
| GET | `/api/admin/stats` | indicadores reais do painel | 401, 403 |

> Não há rota `/api/admin/status`: o estado das integrações é lido no servidor a partir de `configStatus()` (`src/lib/env.ts`) e exibido em `/admin/integracoes`.

> **Upload de arquivos:** o painel usa `upload-url` → envio direto do navegador ao Supabase Storage → `complete`. Isso aceita **qualquer tipo** e arquivos grandes, sem o limite de ~4,5 MB de corpo das funções serverless da Vercel. O teto amigável é `NEXT_PUBLIC_MAX_UPLOAD_MB` (padrão 500) e o limite real é o do projeto Supabase (Project Settings → Storage).

> **Galeria do portfólio:** imagens de projeto usam o mesmo envio direto, mas no bucket **público** `portfolio` e com caminho `projects/{project_id}/{nome-unico}`. A capa é `projects.cover_url`; a galeria é a tabela `project_images` (migration `0009`). O site público lê esses dados no servidor e exibe capa + galeria com lightbox.

### `/api/agent/**` — agente de IA (papel `admin`; ver [`agente-ia.md`](agente-ia.md))

| Método | Rota | Finalidade | Erros típicos |
| --- | --- | --- | --- |
| GET/POST | `/api/agent/conversations` | histórico e criação de conversas da administradora logada | 401, 403, 422, 429 |
| DELETE | `/api/agent/conversations/[id]` | excluir conversa (a existência de conversas alheias não é revelada: 404) | 401, 403, 404, 429 |
| GET | `/api/agent/conversations/[id]/messages` | mensagens persistidas de uma conversa | 401, 403, 404, 429 |
| POST | `/api/agent/messages` | `{conversationId, content}` → resposta do assistente + ações **propostas** (nada executado). Sem chave de IA: **503 `code: "not_configured"`** com `missing` | 401, 403, 404, 422, 429, 502, 503 |
| GET | `/api/agent/actions` | ações propostas/confirmadas/executadas (filtro opcional `?status=`) | 401, 403, 429 |
| POST | `/api/agent/actions/[id]/confirm` | **confirmação explícita** → executa pelo backend e devolve o resultado confirmado pelo sistema | 401, 403, 404, 409, 429 |
| POST | `/api/agent/actions/[id]/cancel` | cancela proposta ainda não confirmada | 401, 403, 404, 409, 429 |

> Sem `AI_API_KEY`, `/api/agent/**` (e a tela `/admin/agente`) responde indicando integração não configurada — **nunca** simula resposta de IA. Não há rota `/api/agent/status`: o estado vem de `configStatus()` no servidor.

---

## 3. Códigos de erro (contrato comum)

| Código | Quando | Exemplo de `message` |
| --- | --- | --- |
| **401** | sem sessão ou sessão expirada | "Faça login para continuar." |
| **403** | autenticado, papel errado (ex.: cliente em rota admin) | "Acesso negado." |
| **404** | recurso inexistente ou que não pertence ao usuário | "Registro não encontrado." |
| **409** | conflito (registro duplicado, operação já concluída, evento webhook repetido) | "Este registro já existe." |
| **413** | corpo/upload acima do limite | "Arquivo muito grande." |
| **415** | `Content-Type` não suportado | "Tipo de conteúdo não suportado." |
| **422** | falha de validação zod | "Revise os campos e envie novamente." + campo |
| **429** | rate limit excedido | "Muitas tentativas. Tente novamente em Xs." + `retryAfter` |
| **500** | erro interno (mensagem genérica, detalhe só no log) | "Erro interno. Tente novamente." |
| 400 | JSON malformado (usado no `/api/contact`) | "Corpo da requisição inválido." |

### Exemplo de erro
```json
{ "ok": false, "message": "Muitas tentativas. Tente novamente em 42s.", "retryAfter": 42 }
```

---

## 4. Segurança transversal

- **Sanitização:** `sanitize()` oculta campos cujo nome casa com `password|senha|token|secret|key|authorization|cookie|service_role` em logs e auditoria — recursivamente.
- **Logs:** JSON estruturado com nível (`LOG_LEVEL`), nunca corpo completo de senha/token.
- **Auditoria:** inserida via service_role; falha ao gravar auditoria **não** derruba a operação, mas é logada em `console.error`.
- **Rate limit:** janela deslizante **em memória** por instância — contém abuso pontual, mas em serverless não é distribuído (limitação documentada em [`infraestrutura.md`](infraestrutura.md)).
- **Segredos:** nenhum é retornado por `/api/health` ou exibido em `/admin/integracoes`; apenas `configured`/`missing`.
