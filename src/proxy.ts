import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

type ProtectedRule = {
  prefix: string;
  roles: Array<"admin" | "client">;
  login: string;
};

const PROTECTED: ProtectedRule[] = [
  { prefix: "/admin", roles: ["admin"], login: "/login?next=/admin" },
  { prefix: "/cliente", roles: ["admin", "client"], login: "/login?next=/cliente" },
];

/**
 * Proxy (antes "middleware"):
 *  1. Renova a sessão do Supabase nos cookies.
 *  2. Bloqueia rotas privadas ANTES de qualquer render (camada extra ao RLS).
 *
 * A autorização real acontece no banco (RLS) e na API; aqui é a primeira
 * barreira, não a única.
 *
 * No Next 16 o convencional é `proxy.ts` exportando `proxy` — o arquivo
 * `middleware.ts` está obsoleto.
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  let response = NextResponse.next({ request });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  // Sem Supabase configurado, rotas privadas não têm como validar sessão.
  if (!supabaseUrl || !supabaseAnonKey) {
    const rule = PROTECTED.find((r) => pathname.startsWith(r.prefix));
    if (rule) {
      const url = request.nextUrl.clone();
      url.pathname = "/login";
      url.searchParams.set("reason", "sem-banco");
      return NextResponse.redirect(url);
    }
    return response;
  }

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const rule = PROTECTED.find((r) => pathname.startsWith(r.prefix));

  if (rule) {
    if (!user) {
      const url = request.nextUrl.clone();
      url.pathname = "/login";
      url.search = "";
      url.searchParams.set("next", pathname);
      return NextResponse.redirect(url);
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("role, is_active, client_id")
      .eq("id", user.id)
      .single();

    if (!profile || !profile.is_active) {
      const url = request.nextUrl.clone();
      url.pathname = "/login";
      url.search = "";
      url.searchParams.set("reason", "inativo");
      return NextResponse.redirect(url);
    }

    const allowed =
      profile.role === "admin" ||
      (rule.roles.includes("client") && Boolean(profile.client_id));

    if (!allowed) {
      const url = request.nextUrl.clone();
      url.pathname = profile.role === "admin" ? "/admin" : "/login";
      url.search = "";
      url.searchParams.set("reason", "sem-acesso");
      return NextResponse.redirect(url);
    }

    // Cliente não entra no painel administrativo.
    if (pathname.startsWith("/admin") && profile.role !== "admin") {
      const url = request.nextUrl.clone();
      url.pathname = "/cliente";
      url.search = "";
      return NextResponse.redirect(url);
    }
  }

  return response;
}

export const config = {
  matcher: [
    "/admin/:path*",
    "/cliente/:path*",
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
