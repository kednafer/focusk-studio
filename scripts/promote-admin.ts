#!/usr/bin/env node
/**
 * promote-admin.ts — Promove um usuário EXISTENTE ao papel de administradora.
 *
 * USO (a partir da raiz do projeto):
 *   npx tsx scripts/promote-admin.ts                       # pergunta o e-mail interativamente
 *   npx tsx scripts/promote-admin.ts --email=voce@dom.com  # informa o e-mail na chamada
 *
 * REQUISITOS:
 *   - .env (ou variáveis de processo) com NEXT_PUBLIC_SUPABASE_URL e
 *     SUPABASE_SERVICE_ROLE_KEY — a chave de service_role é necessária porque
 *     a operação ignora o RLS por definição.
 *   - O usuário JÁ precisa existir no Supabase Auth (ter se cadastrado antes).
 *
 * O QUE ESTE SCRIPT NÃO FAZ (regra de segurança do projeto):
 *   - NUNCA cria conta administradora por cadastro público: o gatilho de
 *     signup (0002_rls.sql) sempre cria o perfil com papel 'client'.
 *   - NUNCA cria, reenvia ou redefine senha.
 *   - NUNCA grava senhas, chaves ou tokens em log.
 *
 * Confirmação interativa é OBRIGATÓRIA: sem responder exatamente "promover",
 * o script aborta sem alterar nada.
 *
 * Execução recomendada: npx tsx scripts/promote-admin.ts
 */

import { createClient } from "@supabase/supabase-js";
import { createInterface } from "node:readline/promises";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

/* -----------------------------------------------------------------------
   Carregamento mínimo de .env (sem dependências externas).
   process.env tem prioridade sobre o arquivo.
   --------------------------------------------------------------------- */
function loadEnvFile(): void {
  const envPath = resolve(process.cwd(), ".env");
  if (!existsSync(envPath)) return;
  for (const rawLine of readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = value;
  }
}

function argValue(flag: string): string | undefined {
  const prefix = `${flag}=`;
  const found = process.argv.find((a) => a.startsWith(prefix));
  return found ? found.slice(prefix.length).trim() : undefined;
}

async function main(): Promise<void> {
  loadEnvFile();

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    console.error(
      "[ERRO] Falta NEXT_PUBLIC_SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY.\n" +
        "       Copie .env.example para .env e preencha as credenciais do Supabase.",
    );
    process.exitCode = 1;
    return;
  }

  // Cliente service_role: ignora o RLS — uso restrito a este script.
  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });

  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    // 1. E-mail do usuário a promover ---------------------------------
    let email = argValue("--email") ?? "";
    if (!email) {
      email = (await rl.question("E-mail do usuário a promover a admin: ")).trim();
    }
    if (!email || !email.includes("@")) {
      console.error("[ERRO] E-mail inválido.");
      process.exitCode = 1;
      return;
    }

    // 2. Usuário precisa EXISTIR (nada de criar conta aqui) -------------
    console.log(`\nProcurando usuário "${email}" no Supabase Auth...`);
    const { data: listData, error: listError } = await admin.auth.admin.listUsers({
      page: 1,
      perPage: 1000,
    });
    if (listError) {
      console.error(`[ERRO] Falha ao listar usuários: ${listError.message}`);
      process.exitCode = 1;
      return;
    }
    const user = listData.users.find(
      (u) => u.email?.toLowerCase() === email.toLowerCase(),
    );
    if (!user) {
      console.error(
        `[ERRO] Nenhum usuário com e-mail "${email}".\n` +
          "       Este script NÃO cria contas. Cadastre-se normalmente pela\n" +
          "       página do site (o perfil nascerá com papel 'client') e\n" +
          "       execute o script novamente para promover.",
      );
      process.exitCode = 1;
      return;
    }

    // 3. Estado atual do papel ----------------------------------------
    const { data: profile, error: profileError } = await admin
      .from("profiles")
      .select("id, role")
      .eq("id", user.id)
      .maybeSingle();
    if (profileError) {
      console.error(`[ERRO] Falha ao ler profiles: ${profileError.message}`);
      process.exitCode = 1;
      return;
    }
    if (!profile) {
      console.error(
        "[ERRO] Usuário existe mas não tem perfil em 'profiles'.\n" +
          "       Verifique o gatilho de criação de perfil (0002_rls.sql).",
      );
      process.exitCode = 1;
      return;
    }
    if (profile.role === "admin") {
      console.log(`\n✔ "${email}" já é administradora. Nada a fazer.`);
      return;
    }

    // 4. Confirmação interativa OBRIGATÓRIA ----------------------------
    console.log("\n--- RESUMO DA OPERAÇÃO -------------------------------");
    console.log(`  Usuário : ${email} (id ${user.id})`);
    console.log(`  Papel   : ${profile.role} -> admin`);
    console.log("  Efeito  : acesso total ao painel /admin e a todos os dados");
    console.log("            (RLS é ignorado para o papel admin).");
    console.log("------------------------------------------------------");
    const answer = await rl.question(
      'Digite "promover" para confirmar (ou qualquer outra coisa para cancelar): ',
    );
    if (answer.trim().toLowerCase() !== "promover") {
      console.log("Cancelado. Nenhuma alteração foi feita.");
      return;
    }

    // 5. Promoção (somente profiles.role — não toca em auth) -----------
    const { error: updateError } = await admin
      .from("profiles")
      .update({ role: "admin", updated_at: new Date().toISOString() })
      .eq("id", user.id);
    if (updateError) {
      console.error(`[ERRO] Falha ao atualizar papel: ${updateError.message}`);
      process.exitCode = 1;
      return;
    }

    // 6. Trilha de auditoria ------------------------------------------
    await admin.from("audit_logs").insert({
      actor_id: null,
      actor_role: "system",
      action: "promote_admin",
      entity_type: "profiles",
      entity_id: user.id,
      summary: `Papel de ${email} promovido para admin via script interativo`,
      metadata: { script: "scripts/promote-admin.ts", previous_role: profile.role },
    });

    console.log(`\n✔ "${email}" agora é administradora.`);
    console.log(
      "  Próximos passos:\n" +
        "  - O usuário pode fazer login em /admin normalmente.\n" +
        "  - Adicione o e-mail também em ADMIN_EMAILS no painel de env do deploy\n" +
        "    (variável de guia em .env.example), se aplicável.",
    );
  } finally {
    rl.close();
  }
}

main().catch((err) => {
  console.error("[ERRO] Falha inesperada:", err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
