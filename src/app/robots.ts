import type { MetadataRoute } from "next";
import { env } from "@/lib/env";

const siteUrl = env.siteUrl.replace(/\/$/, "");

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/admin", "/cliente", "/api", "/login", "/recuperar-senha", "/redefinir-senha"],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
    host: siteUrl,
  };
}
