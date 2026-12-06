-- ============================================================================
-- FOCUSK STUDIO — Dados fictícios de demonstração
--
-- ATENÇÃO: todos os nomes, clientes e projetos abaixo são FICTÍCIOS.
-- Nenhum dado real de cliente foi usado. Estes registros servem apenas para
-- exercitar o portfólio, a área do cliente, o painel e o agente de IA.
--
-- A conta administradora NÃO é criada aqui (não nasce de cadastro público).
-- Ver `scripts/promote-admin.ts` na documentação.
-- ============================================================================

insert into public.categories (name, slug, kind, sort_order) values
  ('Identidade Visual', 'identidade-visual', 'project', 1),
  ('Embalagens',        'embalagens',        'project', 2),
  ('Motion',            'motion',            'project', 3),
  ('Social Media',      'social-media',      'project', 4),
  ('Web',               'web',               'project', 5)
on conflict do nothing;

insert into public.categories (name, slug, kind, sort_order) values
  ('Logo principal',    'logo-principal',    'file', 1),
  ('Aplicações',        'aplicacoes',        'file', 2),
  ('Arquivos finais',   'arquivos-finais',   'file', 3)
on conflict do nothing;

-- Clientes fictícios -------------------------------------------------------
insert into public.clients (name, slug, email, status, notes) values
  ('Brokados Burguer', 'brokados-burguer', 'contato@exemplo.com', 'active',  'Cliente fictício de demonstração.'),
  ('Casa Nuvem',       'casa-nuvem',       'contato@exemplo.com', 'active',  'Cliente fictício de demonstração.'),
  ('Ateliê Vert',      'atelie-vert',      'contato@exemplo.com', 'invited', 'Cliente fictício de demonstração.')
on conflict (slug) do nothing;

-- Projetos fictícios -------------------------------------------------------
insert into public.projects
  (client_id, name, slug, summary, description, category, tags, status, published, sort_order, accent_color)
select c.id, v.name, v.slug, v.summary, v.description, v.category, v.tags, v.status::public.project_status, v.published, v.sort_order, v.accent
from (values
  ('brokados-burguer', 'Brokados — Identidade Visual',
   'brokados-identidade-visual',
   'Sistema de marca completo para hamburgueria: logotipo, paleta, tipografia e aplicações.',
   'Projeto fictício de demonstração. Desenvolvemos o logotipo em letra redonda com contorno, '
   || 'uma paleta quente e um sistema de aplicações que vai do cardápio ao uniforme. '
   || 'O objetivo era uma marca com presença de rua e leitura rápida em delivery.',
   'Identidade Visual', array['logo','branding','food'], 'delivered', true, 1, '#F94B20'),
  ('brokados-burguer', 'Brokados — Embalagens',
   'brokados-embalagens',
   'Linha de embalagens primárias e secundárias com sistema de selos e avisos.',
   'Projeto fictício de demonstração. Papel de saco, xadrez americano, cupons e selos de fechamento, '
   || 'todos construídos sobre a mesma grade tipográfica da marca.',
   'Embalagens', array['packaging','print'], 'in_progress', true, 2, '#F94B20'),
  ('casa-nuvem', 'Casa Nuvem — Marca e Motion',
   'casa-nuvem-marca-motion',
   'Identidade visual assinada por movimento: aberturas, vinhetes e selos animados.',
   'Projeto fictício de demonstração. Um sistema de marca pensado para se mover: '
   || 'a marca nasce em movimento e se assenta em um frame de descanso.',
   'Motion', array['motion','branding'], 'review', true, 3, '#F94B20'),
  ('atelie-vert', 'Ateliê Vert — Social Media',
   'atelie-vert-social',
   'Grade editorial para feed e stories, com templates autorais.',
   'Projeto fictício de demonstração. Templates editáveis, hierarquia tipográfica '
   || 'e um sistema de molduras que assina a peça sem competir com o conteúdo.',
   'Social Media', array['social','editorial'], 'planning', false, 4, '#F94B20')
) as v(client_slug, name, slug, summary, description, category, tags, status, published, sort_order, accent)
join public.clients c on c.slug = v.client_slug
on conflict (slug) do nothing;

-- Pastas fictícias ---------------------------------------------------------
insert into public.folders (project_id, name, path, sort_order)
select p.id, f.name, f.path, f.sort_order
from (values
  ('brokados-identidade-visual', 'Logo principal', 'logo-principal', 1),
  ('brokados-identidade-visual', 'Aplicações',     'aplicacoes',     2),
  ('brokados-identidade-visual', 'Arquivos finais','arquivos-finais',3),
  ('brokados-embalagens',        'Embalagens',     'embalagens',     1),
  ('casa-nuvem-marca-motion',    'Motion',         'motion',         1)
) as v(project_slug, name, path, sort_order)
join public.projects p on p.slug = v.project_slug
on conflict (project_id, path) do nothing;

-- Arquivos fictícios (sem objeto real no storage) ---------------------------
insert into public.files
  (project_id, folder_id, client_id, name, description, category, storage_path,
   mime_type, size_bytes, status, is_visible_to_client)
select
  p.id,
  f.id,
  p.client_id,
  a.name,
  a.description,
  a.category,
  'demo/' || p.slug || '/' || a.path,
  'image/png',
  a.size,
  a.status::public.file_status,
  a.visible
from (values
  ('brokados-identidade-visual', 'logo-principal', 'brokados-logo-principal.png',
   'Logotipo principal em PNG com fundo transparente.', 'Logo principal', 1, 'released', true),
  ('brokados-identidade-visual', 'logo-principal', 'brokados-logo-vertical.png',
   'Versão vertical para uso em perfil e carimbo.', 'Logo principal', 1, 'released', true),
  ('brokados-identidade-visual', 'aplicacoes', 'brokados-aplicacao-uniforme.png',
   'Aplicação da marca em uniforme (fictício).', 'Aplicações', 1, 'approved', true),
  ('brokados-embalagens', 'embalagens', 'brokados-saco-xadrez.png',
   'Saco xadrez americano com selo da marca (fictício).', 'Aplicações', 2, 'pending', true),
  ('casa-nuvem-marca-motion', 'motion', 'casa-nuvem-vinheta-v1.mp4',
   'Vinheta de abertura — versão 1 (fictícia).', 'Arquivos finais', 1, 'internal', false)
) as a(project_slug, folder_path, name, description, category, version, status, visible)
join public.projects p on p.slug = a.project_slug
join public.folders f on f.project_id = p.id and f.path = a.folder_path
on conflict (project_id, storage_path) do nothing;

insert into public.file_versions (file_id, version, storage_path, mime_type, size_bytes, note)
select f.id, v.version, f.storage_path || '?v=' || v.version, f.mime_type, f.size_bytes, v.note
from public.files f
join (values
  ('brokados-logo-principal.png', 1, 'Versão inicial.'),
  ('brokados-saco-xadrez.png',    1, 'Versão inicial.'),
  ('casa-nuvem-vinheta-v1.mp4',   1, 'Versão inicial.')
) as v(name, version, note) on f.name = v.name
on conflict (file_id, version) do nothing;

insert into public.approvals (file_id, project_id, client_id, status, comment)
select f.id, f.project_id, f.client_id, 'pending', 'Aguardando aprovação do cliente (demonstração).'
from public.files f
where f.name = 'brokados-saco-xadrez.png'
on conflict do nothing;

insert into public.notifications (type, recipient, subject, body, status, sent_at)
values
  ('demo', 'contato@exemplo.com', 'Novo arquivo disponível',
   'Um novo arquivo foi liberado na sua área do cliente (demonstração).', 'sent', now())
on conflict do nothing;
