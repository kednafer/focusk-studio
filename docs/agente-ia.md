# Agente de IA

Assistente privado do painel administrativo (`/admin/agente`, chat com histórico e painel de ações propostas). **Estado: pendente** — o código está implementado e compila (`typecheck`/`lint`/`build` verdes), mas sem `AI_PROVIDER`/`AI_API_KEY`/`AI_MODEL` o painel informa que não há integração configurada e o agente **não simula respostas**. O fluxo completo (conversa real → proposta → confirmação → execução) **ainda não foi testado** porque exige chave de IA e Supabase configurados.

> Acesso restrito ao papel `admin` (rota `/admin` protegida por `src/proxy.ts`; APIs `/api/agent/**` exigem `requireAdminApi`). Clientes **nunca** acessam o agente.

---

## 1. Componentes no banco (`0001_init.sql`)

| Tabela | Papel |
| --- | --- |
| `agent_conversations` | conversas (pertencem a um usuário/admin) |
| `agent_messages` | mensagens alternadas (papel `user`/`assistant`), metadados de uso/tokens |
| `agent_actions` | **ações propostas** pelo agente, com status (`proposed` → `confirmed` → `executed`/`failed`, ou `cancelled`) e a proposta estruturada (resumo exibido à administradora + referências internas de execução) |

Todas com RLS (admin vê tudo; cliente não vê nada dessas tabelas).

## 2. Configuração (env vars — somente servidor)

| Variável | Valores | Estado |
| --- | --- | --- |
| `AI_PROVIDER` | `openai` \| `anthropic` \| `google` (vazio = desativado) | **pendente** (exige cadastro + chave — decisão de orçamento **aguardando aprovação**) |
| `AI_API_KEY` | chave do provedor | **pendente** |
| `AI_MODEL` | modelo específico do provedor | **pendente** |
| `AI_BASE_URL` | endpoint alternativo (opcional) | vazio |
| `AI_MAX_TOOL_CALLS_PER_RUN` | inteiro, padrão `12` | configurado — **teto de custo por rodada** |

- Sem chave: o painel mostra "integração não configurada". **Nunca** há resposta fake de IA.
- A chave **nunca** chega ao browser — chamadas são feitas em servidor (Route Handlers).

## 3. Ferramentas (implementadas em `src/lib/agent/tools.ts`)

O agente atua sobre os dados do projeto por ferramentas controladas, cada uma validada com zod e com verificação de existência/pertencimento antes de agir:

| Ferramenta | O que faz | Exige confirmação? |
| --- | --- | --- |
| `list_clients`, `list_projects`, `list_folders`, `list_files`, `find_file` | consultas de leitura (a `find_file` **nunca** presume arquivo anexado: sem correspondência, responde que nada foi localizado e pergunta qual usar) | não (leitura) |
| `query_pending`, `query_delivered` | pendências e entregas | não (leitura) |
| `create_folder` | cria pasta em cliente/projeto identificados | **sim — proposta** |
| `upload_or_attach_file` | anexa/registra arquivo em cliente/projeto/pasta, com nome, descrição, categoria e versão sugeridos | **sim — proposta** |
| `replace_file_version` | substitui a versão atual de um arquivo existente | **sim — proposta** |
| `set_file_category` | altera a categoria de um arquivo | **sim — proposta** |
| `release_file_to_client` | libera arquivo ao cliente (`is_visible_to_client`) | **sim — proposta** |
| `delete_file` | exclui arquivo, registro e versões | **sim — proposta** |

**Princípio:** leitura é livre dentro das permissões administrativas; **mutação sempre vira `agent_actions` com status `proposed`** e só executa após confirmação explícita (`POST /api/agent/actions/[id]/confirm`). Se cliente/projeto/pasta estiverem ambíguos, o agente responde com **uma pergunta curta** (`src/lib/agent/planner.ts`) em vez de propor ação. Auditoria (`audit()`) em toda ação executada, com data e responsável.

## 4. Fluxo proposta → confirmação → execução

```
Admin digita mensagem (chat em /admin/agente)
   → POST /api/agent/messages  {conversationId, content}
   → planner determinístico: ambiguidade vira UMA pergunta curta (sem chamar o modelo)
   → servidor chama o provedor (AI_PROVIDER) com teto AI_MAX_TOOL_CALLS_PER_RUN
   → modelo responde ou propõe ferramenta
        ├─ leitura: resposta direta (dentro das permissões administrativas)
        └─ mutação: grava agent_actions (status=proposed) — nada executa ainda
                    → painel mostra o resumo (cliente, projeto, pasta, arquivo,
                      nome, descrição, categoria, versão, visibilidade)
                    → administradora confirma explicitamente
                    → POST /api/agent/actions/[id]/confirm
                    → execução pelo backend + audit() → status=executed/failed
                    → resultado exibido SOMENTE após a confirmação do sistema
```

- **Cancelar:** `POST /api/agent/actions/[id]/cancel` (somente propostas; nenhuma alteração é realizada).
- **Rate limit** nas rotas do agente (429) evita disparo acidental de custo.
- **Idempotência:** confirmar uma ação que já saiu de `proposed` retorna conflito (409), não executa duas vezes.
- Logs de erro do provedor entram em `log.error` sanitizado (sem vazar a chave).
- A execução usa `supabaseAdmin()` **depois** da confirmação explícita e da revalidação do papel — o agente nunca contorna o RLS por conta própria, nunca expõe credenciais e nunca executa a partir do navegador.

## 5. Custos e proteção

- **Preço por uso do provedor: não verificado** (varia por modelo/tokens; confirmar nas tabelas oficiais de OpenAI/Anthropic/Google antes de liberar a chave).
- Proteções já no código: teto de 12 chamadas de ferramenta por rodada (`AI_MAX_TOOL_CALLS_PER_RUN`), rate limit por rota, e **chave só em servidor**.
- **Recomendação:** definir limite de gasto mensal no painel do provedor de IA (configuração externa — **não verificada**) e testar primeiro com modelo barato/limitado.

## 6. Próximo passo

1. **Aprovação de orçamento** da administradora (provedor + limite mensal).
2. Criar chave → preencher `AI_PROVIDER`, `AI_API_KEY`, `AI_MODEL` no servidor (nunca no repositório).
3. Testar: (a) estado sem chave → aviso honesto; (b) conversa de leitura; (c) proposta de mutação → aprovação → auditoria gravada.
4. Marcar componente 17 da [matriz de implantação](matriz-implantacao.md) como `configurado` **somente após** o teste real.
