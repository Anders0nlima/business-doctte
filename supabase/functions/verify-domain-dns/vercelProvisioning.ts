export interface VercelVerificationChallenge {
  type: string;
  domain: string;
  value: string;
  reason?: string;
}

export interface VercelProvisioningResult {
  enabled: boolean;
  configured: boolean;
  projectId: string | null;
  verified: boolean | null;
  misconfigured?: boolean | null;
  recommendedCname?: string | null;
  configuredBy?: string | null;
  conflict?: boolean;
  verification?: VercelVerificationChallenge[];
  reason?: string;
  missingVars?: string[];
  errorMessage?: string | null;
}

export interface SupabaseAuthSyncResult {
  enabled: boolean;
  synced: boolean;
  addedUrls?: string[];
  removedUrls?: string[];
  reason?: string;
  errorMessage?: string | null;
}

const SCOPE_PROJECT_ENV_MAP: Record<string, string> = {
  crm: "VERCEL_PROJECT_ID_CRM",
  booking_portal: "VERCEL_PROJECT_ID_CRM",
  business: "VERCEL_PROJECT_ID_BUSINESS",
  patient_app: "VERCEL_PROJECT_ID_PATIENT_APP",
};

const VERCEL_IP_PREFIXES = ["76.76.21.", "64.29.17.", "216.198.79.", "66.33.60."];

export function isAcceptedVercelCname(
  rawCname: string,
  expectedCname = "cname.vercel-dns.com"
): boolean {
  const normalized = String(rawCname || "").trim().toLowerCase().replace(/\.$/, "");
  if (!normalized) return false;
  const cleanExpected = String(expectedCname || "").trim().toLowerCase().replace(/\.$/, "");
  if (cleanExpected && normalized === cleanExpected) return true;
  return /^[a-z0-9-]+\.vercel-dns(?:-\d+)?\.com$/.test(normalized);
}

export function isAcceptedVercelIp(rawIp: string): boolean {
  const normalized = String(rawIp || "").trim();
  if (!normalized) return false;
  return VERCEL_IP_PREFIXES.some((prefix) => normalized.startsWith(prefix));
}

export function resolveVercelProjectConfig(appScope: string): {
  token: string;
  teamId: string;
  projectId: string;
  expectedEnvVar: string;
  missingVars: string[];
} {
  const token = (Deno.env.get("VERCEL_TOKEN") || "").trim();
  const teamId = (Deno.env.get("VERCEL_TEAM_ID") || "").trim();
  const expectedEnvVar = SCOPE_PROJECT_ENV_MAP[appScope] || "VERCEL_PROJECT_ID_CRM";
  const projectId = (Deno.env.get(expectedEnvVar) || "").trim();

  const missingVars: string[] = [];
  if (!token) missingVars.push("VERCEL_TOKEN");
  if (!teamId) missingVars.push("VERCEL_TEAM_ID");
  if (!projectId) missingVars.push(expectedEnvVar);

  return { token, teamId, projectId, expectedEnvVar, missingVars };
}

function buildVercelQuery(params: Record<string, string | undefined>): string {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value) qs.set(key, value);
  });
  const encoded = qs.toString();
  return encoded ? `?${encoded}` : "";
}

function buildTeamQuery(teamId: string): string {
  return buildVercelQuery({ teamId });
}

function buildVercelHeaders(token: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
    Accept: "application/json",
  };
}

function normalizeChallenges(raw: unknown): VercelVerificationChallenge[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => ({
      type: String(item?.type || ""),
      domain: String(item?.domain || ""),
      value: String(item?.value || ""),
      reason: item?.reason ? String(item.reason) : undefined,
    }))
    .filter((item) => item.type && item.domain && item.value);
}

interface VercelDomainConfigInfo {
  misconfigured: boolean | null;
  recommendedCname: string | null;
  configuredBy: string | null;
}

async function fetchVercelDomainConfig(
  hostname: string,
  token: string,
  teamId: string,
  projectId: string
): Promise<VercelDomainConfigInfo> {
  try {
    const query = buildVercelQuery({ teamId, projectIdOrName: projectId });
    const res = await fetch(
      `https://api.vercel.com/v6/domains/${encodeURIComponent(hostname)}/config${query}`,
      { headers: buildVercelHeaders(token) }
    );
    if (!res.ok) {
      return { misconfigured: null, recommendedCname: null, configuredBy: null };
    }
    const data = await res.json();
    const rawRec = Array.isArray(data?.recommendedCNAME) ? data.recommendedCNAME : [];
    const sortedRec = [...rawRec].sort(
      (a: { rank?: number }, b: { rank?: number }) => Number(a?.rank ?? 99) - Number(b?.rank ?? 99)
    );
    const recommendedCname = sortedRec[0]?.value
      ? String(sortedRec[0].value).trim().toLowerCase().replace(/\.$/, "")
      : null;

    return {
      misconfigured: typeof data?.misconfigured === "boolean" ? data.misconfigured : null,
      recommendedCname,
      configuredBy: typeof data?.configuredBy === "string" ? data.configuredBy : null,
    };
  } catch {
    return { misconfigured: null, recommendedCname: null, configuredBy: null };
  }
}

export async function provisionVercelDomain(
  hostname: string,
  appScope: string
): Promise<VercelProvisioningResult> {
  const { token, teamId, projectId, missingVars } = resolveVercelProjectConfig(appScope);
  if (missingVars.length > 0) {
    return {
      enabled: false,
      configured: false,
      projectId: projectId || null,
      verified: null,
      reason: "missing_vercel_secrets",
      missingVars,
    };
  }

  const teamQs = buildTeamQuery(teamId);
  const headers = buildVercelHeaders(token);
  const encodedHost = encodeURIComponent(hostname);

  try {
    const addRes = await fetch(
      `https://api.vercel.com/v10/projects/${encodeURIComponent(projectId)}/domains${teamQs}`,
      {
        method: "POST",
        headers,
        body: JSON.stringify({ name: hostname }),
      }
    );

    let domainData = await addRes.json().catch(() => ({}));

    if (!addRes.ok) {
      const errorCode = String(domainData?.error?.code || "").toLowerCase();
      if (addRes.status === 409 || errorCode === "domain_already_in_use" || errorCode === "domain_exists") {
        const inspectRes = await fetch(
          `https://api.vercel.com/v9/projects/${encodeURIComponent(projectId)}/domains/${encodedHost}${teamQs}`,
          { headers }
        );

        if (inspectRes.status === 404) {
          return {
            enabled: true,
            configured: true,
            projectId,
            verified: false,
            conflict: true,
            reason: "domain_in_another_vercel_project",
            errorMessage:
              "Este domínio já está vinculado a outro projeto ou conta na Vercel. Remova-o do projeto antigo antes de prosseguir.",
          };
        }

        if (!inspectRes.ok) {
          const inspectErr = await inspectRes.json().catch(() => ({}));
          return {
            enabled: true,
            configured: false,
            projectId,
            verified: false,
            errorMessage: inspectErr?.error?.message || "Falha ao consultar domínio existente na Vercel.",
          };
        }

        domainData = await inspectRes.json().catch(() => ({}));
      } else {
        return {
          enabled: true,
          configured: false,
          projectId,
          verified: false,
          errorMessage: domainData?.error?.message || `Vercel API retornou HTTP ${addRes.status}.`,
        };
      }
    }

    if (domainData && domainData.verified === false) {
      const verifyRes = await fetch(
        `https://api.vercel.com/v9/projects/${encodeURIComponent(projectId)}/domains/${encodedHost}/verify${teamQs}`,
        { method: "POST", headers }
      );
      if (verifyRes.ok) {
        const verifiedJson = await verifyRes.json().catch(() => null);
        if (verifiedJson) domainData = verifiedJson;
      }
    }

    const verified = Boolean(domainData?.verified);
    const verification = normalizeChallenges(domainData?.verification);
    const domainConfig = await fetchVercelDomainConfig(hostname, token, teamId, projectId);
    const misconfigured = verified ? domainConfig.misconfigured : true;

    let errorMessage: string | null = null;
    if (!verified) {
      if (verification.length > 0) {
        const firstChallenge = verification[0];
        errorMessage = `Vercel aguarda verificação adicional (${firstChallenge.type} em ${firstChallenge.domain}: ${firstChallenge.value}).`;
      } else {
        errorMessage = "Domínio adicionado na Vercel, aguardando validação de propriedade/SSL.";
      }
    } else if (misconfigured === true) {
      errorMessage = domainConfig.recommendedCname
        ? `Domínio vinculado na Vercel; aguardando propagação DNS na borda. Caso não conclua após propagação, aponte o CNAME para ${domainConfig.recommendedCname}.`
        : "Domínio vinculado na Vercel; aguardando propagação DNS e emissão do certificado SSL.";
    }

    return {
      enabled: true,
      configured: true,
      projectId,
      verified,
      misconfigured,
      recommendedCname: domainConfig.recommendedCname,
      configuredBy: domainConfig.configuredBy,
      verification,
      errorMessage,
    };
  } catch (err) {
    return {
      enabled: true,
      configured: false,
      projectId,
      verified: false,
      errorMessage: err instanceof Error ? err.message : "Erro ao comunicar com Vercel Domains API.",
    };
  }
}

export async function removeVercelDomain(
  hostname: string,
  appScope: string
): Promise<{ enabled: boolean; removed: boolean; reason?: string; errorMessage?: string | null }> {
  const { token, teamId, projectId, missingVars } = resolveVercelProjectConfig(appScope);
  if (missingVars.length > 0) {
    return {
      enabled: false,
      removed: false,
      reason: "missing_vercel_secrets",
    };
  }

  try {
    const res = await fetch(
      `https://api.vercel.com/v9/projects/${encodeURIComponent(projectId)}/domains/${encodeURIComponent(hostname)}${buildTeamQuery(teamId)}`,
      {
        method: "DELETE",
        headers: buildVercelHeaders(token),
      }
    );

    if (res.ok || res.status === 404) {
      return { enabled: true, removed: true };
    }

    const payload = await res.json().catch(() => ({}));
    return {
      enabled: true,
      removed: false,
      errorMessage: payload?.error?.message || `Vercel API DELETE HTTP ${res.status}`,
    };
  } catch (err) {
    return {
      enabled: true,
      removed: false,
      errorMessage: err instanceof Error ? err.message : "Erro ao remover domínio na Vercel.",
    };
  }
}

function extractProjectRef(supabaseUrl: string): string {
  const explicit = (Deno.env.get("SUPABASE_PROJECT_REF") || "").trim();
  if (explicit) return explicit;
  try {
    return new URL(supabaseUrl).hostname.split(".")[0] || "";
  } catch {
    return "";
  }
}

export async function syncSupabaseAuthRedirectUrl(
  hostname: string,
  mode: "add" | "remove",
  supabaseUrl: string
): Promise<SupabaseAuthSyncResult> {
  const managementToken = (Deno.env.get("SUPABASE_MANAGEMENT_TOKEN") || "").trim();
  if (!managementToken) {
    return {
      enabled: false,
      synced: false,
      reason: "missing_supabase_management_token",
    };
  }

  const projectRef = extractProjectRef(supabaseUrl);
  if (!projectRef) {
    return {
      enabled: true,
      synced: false,
      errorMessage: "SUPABASE_PROJECT_REF não identificado.",
    };
  }

  const endpoint = `https://api.supabase.com/v1/projects/${encodeURIComponent(projectRef)}/config/auth`;
  const headers = {
    Authorization: `Bearer ${managementToken}`,
    "Content-Type": "application/json",
    Accept: "application/json",
  };

  const targetWildcard = `https://${hostname.toLowerCase()}/**`;
  const targetExact = `https://${hostname.toLowerCase()}`;

  try {
    const getRes = await fetch(endpoint, { headers });
    if (!getRes.ok) {
      const errJson = await getRes.json().catch(() => ({}));
      return {
        enabled: true,
        synced: false,
        errorMessage: errJson?.message || `Supabase Auth Config GET HTTP ${getRes.status}`,
      };
    }

    const currentConfig = await getRes.json().catch(() => ({}));
    const existingList = String(currentConfig?.uri_allow_list || "")
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);

    let nextList = [...existingList];
    const addedUrls: string[] = [];
    const removedUrls: string[] = [];

    if (mode === "add") {
      for (const candidate of [targetWildcard, targetExact]) {
        if (!nextList.some((entry) => entry.toLowerCase() === candidate)) {
          nextList.push(candidate);
          addedUrls.push(candidate);
        }
      }
      if (addedUrls.length === 0) {
        return { enabled: true, synced: true, addedUrls: [] };
      }
    } else {
      const filtered = nextList.filter((entry) => {
        const lower = entry.toLowerCase();
        const match = lower === targetWildcard || lower === targetExact;
        if (match) removedUrls.push(entry);
        return !match;
      });
      if (removedUrls.length === 0) {
        return { enabled: true, synced: true, removedUrls: [] };
      }
      nextList = filtered;
    }

    const patchRes = await fetch(endpoint, {
      method: "PATCH",
      headers,
      body: JSON.stringify({ uri_allow_list: nextList.join(",") }),
    });

    if (!patchRes.ok) {
      const errJson = await patchRes.json().catch(() => ({}));
      return {
        enabled: true,
        synced: false,
        errorMessage: errJson?.message || `Supabase Auth Config PATCH HTTP ${patchRes.status}`,
      };
    }

    return {
      enabled: true,
      synced: true,
      addedUrls: addedUrls.length > 0 ? addedUrls : undefined,
      removedUrls: removedUrls.length > 0 ? removedUrls : undefined,
    };
  } catch (err) {
    return {
      enabled: true,
      synced: false,
      errorMessage: err instanceof Error ? err.message : "Erro ao sincronizar uri_allow_list no Supabase Auth.",
    };
  }
}
