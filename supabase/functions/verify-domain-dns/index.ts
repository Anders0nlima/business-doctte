import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.42.0";
import {
  isAcceptedVercelCname,
  isAcceptedVercelIp,
  provisionVercelDomain,
  removeVercelDomain,
  syncSupabaseAuthRedirectUrl,
  type SupabaseAuthSyncResult,
  type VercelProvisioningResult,
} from "./vercelProvisioning.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const STATIC_ALLOWED_HOSTS = new Set([
  "doctte.com",
  "www.doctte.com",
  "app.doctte.com",
  "business.doctte.com",
  "doctte.com.br",
  "app.doctte.com.br",
  "business.doctte.com.br",
]);

function isAllowedOrigin(origin: string): boolean {
  if (!origin) return false;
  try {
    const parsed = new URL(origin);
    const host = parsed.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host.endsWith(".doctte.com") ||
      host.endsWith(".doctte.com.br") ||
      host.endsWith(".vercel.app") ||
      STATIC_ALLOWED_HOSTS.has(host)
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

function buildCorsHeaders(origin: string) {
  return {
    "Access-Control-Allow-Origin": origin || "https://business.doctte.com",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

function jsonResponse(body: Record<string, unknown>, status: number, corsHeaders: Record<string, string>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function queryDnsRecords(name: string, type: "CNAME" | "A" | "TXT"): Promise<string[]> {
  const endpoints = [
    `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=${type}`,
    `https://dns.google/resolve?name=${encodeURIComponent(name)}&type=${type}`,
  ];

  for (const url of endpoints) {
    try {
      const res = await fetch(url, {
        headers: { Accept: "application/dns-json" },
      });
      if (!res.ok) continue;
      const json = await res.json();
      const answers = Array.isArray(json?.Answer) ? json.Answer : [];
      const values = answers
        .map((a: { data?: string }) => String(a?.data || "").trim().replace(/^"|"$/g, "").replace(/\.$/, ""))
        .filter(Boolean);
      if (values.length > 0) return values;
    } catch {
      // fallback to next DoH provider
    }
  }

  return [];
}

serve(async (req: Request) => {
  const origin = req.headers.get("origin") || "";
  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
  });

  let corsOrigin = isAllowedOrigin(origin) ? origin : "https://business.doctte.com";
  if (!isAllowedOrigin(origin) && origin) {
    try {
      const originHost = new URL(origin).hostname.toLowerCase();
      const { data: activeOriginDomain } = await supabase
        .from("business_domains")
        .select("id")
        .eq("hostname", originHost)
        .eq("dns_status", "active")
        .maybeSingle();
      if (activeOriginDomain) {
        corsOrigin = origin;
      }
    } catch {
      // ignore invalid origin
    }
  }

  const corsHeaders = buildCorsHeaders(corsOrigin);

  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ success: false, error: "Método não permitido." }, 405, corsHeaders);
  }

  const authHeader = req.headers.get("authorization") || "";
  const token = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!token) {
    return jsonResponse({ success: false, error: "Token de autenticação ausente." }, 401, corsHeaders);
  }

  const { data: authData, error: authErr } = await supabase.auth.getUser(token);
  if (authErr || !authData?.user) {
    return jsonResponse({ success: false, error: "Sessão inválida ou expirada." }, 401, corsHeaders);
  }

  let body: { domainId?: string; action?: string };
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ success: false, error: "Payload JSON inválido." }, 400, corsHeaders);
  }

  const domainId = String(body?.domainId || "").trim();
  const action = body?.action === "remove" ? "remove" : "verify";
  if (!domainId) {
    return jsonResponse({ success: false, error: "Informe o ID do domínio." }, 400, corsHeaders);
  }

  const { data: domainRow, error: domErr } = await supabase
    .from("business_domains")
    .select("*")
    .eq("id", domainId)
    .maybeSingle();

  if (domErr || !domainRow) {
    return jsonResponse({ success: false, error: "Domínio não encontrado." }, 404, corsHeaders);
  }

  const userId = authData.user.id;
  const [{ data: orgRow }, { data: memberRow }, { data: entRow }] = await Promise.all([
    supabase
      .from("business_organizations")
      .select("owner_user_id")
      .eq("id", domainRow.business_id)
      .maybeSingle(),
    supabase
      .from("business_members")
      .select("business_role, is_active")
      .eq("business_id", domainRow.business_id)
      .eq("user_id", userId)
      .maybeSingle(),
    supabase
      .from("business_entitlements")
      .select("whitelabel_enabled")
      .eq("business_id", domainRow.business_id)
      .maybeSingle(),
  ]);

  const isAdmin =
    orgRow?.owner_user_id === userId ||
    (memberRow?.is_active && ["business_owner", "business_admin"].includes(memberRow.business_role));

  if (!isAdmin) {
    return jsonResponse({ success: false, error: "Sem permissão administrativa neste portfólio." }, 403, corsHeaders);
  }

  const hostname = String(domainRow.hostname).toLowerCase();

  if (action === "remove") {
    const [vercelRemoval, authRemoval] = await Promise.all([
      removeVercelDomain(hostname, String(domainRow.app_scope || "crm")),
      syncSupabaseAuthRedirectUrl(hostname, "remove", SUPABASE_URL),
    ]);

    const { error: delErr } = await supabase
      .from("business_domains")
      .delete()
      .eq("id", domainRow.id);

    if (delErr) {
      return jsonResponse({ success: false, error: delErr.message }, 500, corsHeaders);
    }

    return jsonResponse(
      {
        success: true,
        deletedId: domainRow.id,
        hostname,
        vercelRemoval,
        authRemoval,
      },
      200,
      corsHeaders
    );
  }

  if (!entRow?.whitelabel_enabled) {
    return jsonResponse({ success: false, error: "White-Label não habilitado para este portfólio." }, 403, corsHeaders);
  }

  const expectedCname = String(domainRow.cname_target || "cname.vercel-dns.com").toLowerCase().replace(/\.$/, "");
  const expectedToken = String(domainRow.verification_token || "");

  const [cnameValues, aValues, txtSubValues, txtRootValues] = await Promise.all([
    queryDnsRecords(hostname, "CNAME"),
    queryDnsRecords(hostname, "A"),
    queryDnsRecords(`_doctte-verify.${hostname}`, "TXT"),
    queryDnsRecords(hostname, "TXT"),
  ]);

  const cnameOk =
    cnameValues.some((c) => isAcceptedVercelCname(c, expectedCname)) ||
    aValues.some((ip) => isAcceptedVercelIp(ip));

  const allTxt = [...txtSubValues, ...txtRootValues];
  const txtOk = Boolean(expectedToken) && allTxt.some((v) => v.includes(expectedToken));

  let nextStatus = "pending_dns";
  let errorMessage: string | null = null;
  let verifiedAt = domainRow.verified_at;
  let vercelProvisioning: VercelProvisioningResult | null = null;
  let authProvisioning: SupabaseAuthSyncResult | null = null;

  if (cnameOk && txtOk) {
    vercelProvisioning = await provisionVercelDomain(hostname, String(domainRow.app_scope || "crm"));

    if (!vercelProvisioning.enabled) {
      nextStatus = "verifying";
      errorMessage = `DNS válido, aguardando secrets na Edge Function (${
        vercelProvisioning.missingVars?.join(", ") || "VERCEL_TOKEN"
      }) para vincular na Vercel.`;
    } else if (vercelProvisioning.conflict) {
      nextStatus = "ssl_error";
      errorMessage = vercelProvisioning.errorMessage || "Domínio em conflito em outro projeto Vercel.";
    } else if (vercelProvisioning.verified && vercelProvisioning.misconfigured === true) {
      nextStatus = "verifying";
      errorMessage =
        vercelProvisioning.errorMessage ||
        "Domínio vinculado na Vercel; aguardando propagação DNS e emissão do certificado SSL.";
    } else if (vercelProvisioning.verified) {
      nextStatus = "active";
      verifiedAt = verifiedAt || new Date().toISOString();
      errorMessage = null;
    } else {
      nextStatus = vercelProvisioning.configured ? "verifying" : "ssl_error";
      errorMessage = vercelProvisioning.errorMessage || "Aguardando validação do domínio e certificado SSL na Vercel.";
    }

    if (nextStatus === "active") {
      authProvisioning = await syncSupabaseAuthRedirectUrl(hostname, "add", SUPABASE_URL);
    }
  } else if (cnameOk && !txtOk) {
    nextStatus = "verifying";
    errorMessage = `CNAME detectado, aguardando registro TXT em _doctte-verify.${hostname}.`;
  } else if (!cnameOk && txtOk) {
    nextStatus = "verifying";
    errorMessage = `Propriedade confirmada via TXT, aguardando CNAME apontar para ${expectedCname}.`;
  } else {
    nextStatus = "pending_dns";
    errorMessage = `Registros CNAME (${expectedCname}) e TXT (_doctte-verify.${hostname}) ainda não detectados.`;
  }

  const nowIso = new Date().toISOString();
  const { data: updatedDomain, error: updErr } = await supabase
    .from("business_domains")
    .update({
      dns_status: nextStatus,
      dns_error_message: errorMessage,
      last_checked_at: nowIso,
      verified_at: verifiedAt,
      updated_at: nowIso,
    })
    .eq("id", domainRow.id)
    .select("*")
    .single();

  if (updErr) {
    return jsonResponse({ success: false, error: updErr.message }, 500, corsHeaders);
  }

  return jsonResponse(
    {
      success: true,
      domain: updatedDomain,
      diagnostics: {
        cnameOk,
        txtOk,
        foundCname: cnameValues,
        foundA: aValues,
        foundTxt: allTxt,
      },
      vercelProvisioning,
      authProvisioning,
    },
    200,
    corsHeaders
  );
});
