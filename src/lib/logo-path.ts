import "server-only";
import fs from "node:fs";
import path from "node:path";
import { cache } from "react";

/**
 * Resolve o arquivo da logo oficial.
 *
 * COLOQUE A LOGO ENVIADA EM:
 *     public/brand/logo-focusk.png
 * (ou logo-focusk.svg)
 *
 * Enquanto não existir, retorna null e o site exibe um wordmark PROVISÓRIO,
 * claramente identificado como tal. Nada de redesenhar a marca.
 */
export const resolveLogoSrc = cache((): string | null => {
  const dir = path.join(process.cwd(), "public", "brand");
  const png = path.join(dir, "logo-focusk.png");
  const svg = path.join(dir, "logo-focusk.svg");

  if (fs.existsSync(png)) return "/brand/logo-focusk.png";
  if (fs.existsSync(svg)) return "/brand/logo-focusk.svg";

  if (process.env.NODE_ENV === "production") {
    console.warn(
      "[FOCUSK] Logo oficial ausente em public/brand/logo-focusk.png — " +
        "exibindo wordmark provisório. Adicione o arquivo para usar a identidade oficial.",
    );
  }
  return null;
});
