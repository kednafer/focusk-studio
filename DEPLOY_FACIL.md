# Deploy Fácil — FOCUSK STUDIO (subdomínio grátis)

Este é o caminho mais simples. Não precisa de skill, não precisa de cartão, não paga nada.

## O que você vai fazer (3 passos)

1. Salvar a logo (1 arquivo)
2. Subir o código para o GitHub (1 comando)
3. Conectar na Vercel (1 clique)

---

## Passo 1: Salvar a logo

Salve a imagem da logo FOCUSK que você enviou aqui:

```
public/brand/logo-focusk.png
```

Se não salvar agora, o site funciona com um texto provisório. Você pode adicionar depois.

---

## Passo 2: Subir para o GitHub

Abra o PowerShell na pasta do projeto e rode:

```powershell
git remote add origin https://github.com/SEU-USUARIO/focusk-studio.git
git branch -M main
git push -u origin main
```

*Substitua `SEU-USUARIO` pelo seu usuário do GitHub.*

Se ainda não tem o repositório no GitHub, crie em [github.com/new](https://github.com/new) com o nome `focusk-studio` (público ou privado).

---

## Passo 3: Conectar na Vercel

1. Acesse [vercel.com](https://vercel.com) e faça login
2. Clique em **"Add New Project" → Import Git Repository**
3. Escolha o repositório `focusk-studio`
4. Clique em **Deploy**

Pronto. O site entra no ar em um endereço tipo:

```
https://focusk-studio-xyz.vercel.app
```

---

## Opcional: colocar as chaves do Supabase (depois)

Se quiser ativar login e área de clientes, depois do deploy vá em:

**Vercel → Project Settings → Environment Variables**

E adicione:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`

Sem isso, o site ainda roda (modo demonstração), mas login e área de cliente ficam indisponíveis.

---

## Preço

- Subdomínio `vercel.app`: **grátis**
- Hospedagem: **grátis**
- Domínio próprio `.com.br`: não é necessário agora

Não será cobrado nada a menos que você decida comprar um domínio próprio depois.
