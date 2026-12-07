#!/usr/bin/env node
/**
 * backup-storage.mjs — baixa todos os arquivos do Supabase Storage para uma
 * pasta local com data/hora.
 *
 * USO (a partir da raiz do projeto):
 *   node scripts/backup-storage.mjs
 *   node scripts/backup-storage.mjs --buckets=portfolio,client-files
 *
 * REQUISITOS (em .env ou no ambiente):
 *   NEXT_PUBLIC_SUPABASE_URL
 *   SUPABASE_SERVICE_ROLE_KEY   (chave secreta; NUNCA sai do seu computador)
 *
 * SAÍDA:
 *   backups/storage/<AAAAMMDD-HHMMSS>/<bucket>/<caminho-do-arquivo>
 *
 * SEGURANÇA:
 *   - Não imprime a chave em log.
 *   - A pasta `backups/` está no .gitignore (dados de clientes, confidencial).
 */

import { readFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve, dirname, join } from "node:path";

function loadEnvFile() {
  const envPath = resolve(process.cwd(), ".env");
  if (!existsSync(envPath)) return {};
  const out = {};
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
    out[key] = value;
  }
  return out;
}

const envFile = loadEnvFile();
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || envFile.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY || envFile.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SERVICE_KEY || SERVICE_KEY.startsWith("cole-aqui")) {
  console.error(
    "Faltam NEXT_PUBLIC_SUPABASE_URL e/ou SUPABASE_SERVICE_ROLE_KEY no .env (ou no ambiente).",
  );
  process.exit(1);
}

const arg = process.argv.find((a) => a.startsWith("--buckets="));
const bucketsArg = arg ? arg.split("=")[1].split(",").map((s) => s.trim()).filter(Boolean) : null;

const stamp = new Date().toISOString().replace(/[:T]/g, "-").slice(0, 19);
const outRoot = join("backups", "storage", stamp);

const headers = {
  apikey: SERVICE_KEY,
  Authorization: `Bearer ${SERVICE_KEY}`,
};

async function api(path, options = {}) {
  const res = await fetch(`${SUPABASE_URL}${path}`, {
    ...options,
    headers: { ...headers, ...(options.headers ?? {}) },
  });
  if (!res.ok) {
    throw new Error(`${options.method ?? "GET"} ${path} → ${res.status} ${await res.text()}`);
  }
  return res;
}

async function listBuckets() {
  const res = await api("/storage/v1/bucket");
  return res.json();
}

async function listPrefix(bucket, prefix) {
  const entries = [];
  let offset = 0;
  const limit = 500;
  for (;;) {
    const res = await api(`/storage/v1/object/list/${bucket}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prefix, limit, offset, sortBy: { column: "name", order: "asc" } }),
    });
    const page = await res.json();
    entries.push(...page);
    if (page.length < limit) break;
    offset += limit;
  }
  return entries;
}

function encodePath(path) {
  return path
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
}

async function downloadFile(bucket, filePath) {
  const res = await api(`/storage/v1/object/${bucket}/${encodePath(filePath)}`);
  const buffer = Buffer.from(await res.arrayBuffer());
  const target = join(outRoot, bucket, ...filePath.split("/"));
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, buffer);
  return buffer.length;
}

async function walk(bucket, prefix, files, folders) {
  const entries = await listPrefix(bucket, prefix);
  for (const entry of entries) {
    const full = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.id === null && !entry.metadata) {
      folders.push(full);
      await walk(bucket, full, files, folders);
    } else {
      files.push(full);
    }
  }
}

async function copyBucket(bucket, concurrency = 4) {
  const files = [];
  const folders = [];
  await walk(bucket, "", files, folders);

  let done = 0;
  let bytes = 0;
  let failed = 0;

  const queue = [...files];
  async function worker() {
    for (;;) {
      const file = queue.shift();
      if (!file) return;
      try {
        bytes += await downloadFile(bucket, file);
      } catch (err) {
        failed++;
        console.warn(`  ! falha em ${file}: ${err.message}`);
      } finally {
        done++;
        if (done % 10 === 0 || done === files.length) {
          process.stdout.write(`  ${done}/${files.length} arquivos\r`);
        }
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, files.length || 1) }, worker));
  console.log(`  ${done}/${files.length} arquivos, ${(bytes / 1024 / 1024).toFixed(1)} MB, ${failed} falhas`);
  return { files: files.length, bytes, failed };
}

async function main() {
  console.log("Listando buckets...");
  const all = await listBuckets();
  const names = bucketsArg ?? all.map((b) => b.name);
  const targets = all.filter((b) => names.includes(b.name)).map((b) => b.name);

  if (!targets.length) {
    console.error("Nenhum bucket encontrado para copiar.");
    process.exit(1);
  }

  console.log(`Buckets: ${targets.join(", ")}`);
  console.log(`Destino: ${resolve(outRoot)}`);

  let total = 0;
  let failed = 0;
  for (const bucket of targets) {
    console.log(`\n[${bucket}]`);
    const { files, failed: f } = await copyBucket(bucket);
    total += files;
    failed += f;
  }

  console.log(`\nConcluído: ${total} arquivos, ${failed} falhas.`);
  console.log("Copie a pasta backups/ para fora do seu computador (backup 3-2-1).");
}

main().catch((err) => {
  console.error("Erro:", err.message);
  process.exit(1);
});
