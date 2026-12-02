import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react';
import { brandingService } from '../services/brandingService';
import {
  DEFAULT_DOCTTE_BRANDING,
  applyBrandToDocument,
  isOfficialDoctteHost,
  normalizeHostname,
} from '../utils/brandingThemeHelpers';
import { useBusinessAuth } from './BusinessAuthContext';
import { CRM_APP_URL } from '../lib/supabase';

const BrandingContext = createContext(null);

function getHostCacheKey(hostname) {
  return `business_doctte_wl_host_v1:${hostname}`;
}

function readCachedHostBranding(hostname) {
  if (!hostname || isOfficialDoctteHost(hostname)) return null;
  try {
    const raw = localStorage.getItem(getHostCacheKey(hostname));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.is_whitelabel) return parsed;
  } catch {
    // ignore storage errors
  }
  return null;
}

function writeCachedHostBranding(hostname, branding) {
  if (!hostname || isOfficialDoctteHost(hostname)) return;
  try {
    if (branding?.is_whitelabel) {
      localStorage.setItem(getHostCacheKey(hostname), JSON.stringify(branding));
    } else {
      localStorage.removeItem(getHostCacheKey(hostname));
    }
  } catch {
    // ignore storage errors
  }
}

export function BrandingProvider({ children }) {
  const { currentOrg } = useBusinessAuth();
  const hostname = typeof window !== 'undefined' ? normalizeHostname(window.location.hostname) : '';
  const isCustomDomain = Boolean(hostname) && !isOfficialDoctteHost(hostname);

  const [hostBranding, setHostBranding] = useState(() => {
    const cached = readCachedHostBranding(hostname);
    return cached || { ...DEFAULT_DOCTTE_BRANDING, app_scope: 'business' };
  });
  const [orgBranding, setOrgBranding] = useState(null);
  const [bootstrapping, setBootstrapping] = useState(() => isCustomDomain && !readCachedHostBranding(hostname));

  // 1. Bootstrap inicial por hostname (antes do login em domínios customizados)
  useEffect(() => {
    let mounted = true;
    async function bootstrapHost() {
      if (!isCustomDomain) {
        setBootstrapping(false);
        return;
      }
      const resolved = await brandingService.getPublicBrandingByHost(hostname, 'business');
      if (!mounted) return;
      const next = resolved?.is_whitelabel
        ? { ...DEFAULT_DOCTTE_BRANDING, ...resolved, app_scope: 'business' }
        : { ...DEFAULT_DOCTTE_BRANDING, app_scope: 'business' };
      setHostBranding(next);
      writeCachedHostBranding(hostname, next);
      setBootstrapping(false);
    }
    bootstrapHost();
    return () => {
      mounted = false;
    };
  }, [hostname, isCustomDomain]);

  // 2. Quando logado no domínio padrão da Doctte, aplica branding publicado da Holding ativa (se habilitado)
  const refreshOrgBranding = useCallback(async () => {
    if (!currentOrg?.id) {
      setOrgBranding(null);
      return;
    }
    try {
      const cfg = await brandingService.getWhitelabelConfig(currentOrg.id);
      if (
        cfg?.entitlements?.whitelabel_enabled &&
        cfg?.branding?.is_published &&
        cfg?.branding?.published_snapshot
      ) {
        const crmDomain = (cfg.domains || []).find((d) => d.app_scope === 'crm' && d.dns_status === 'active');
        const bizDomain = (cfg.domains || []).find((d) => d.app_scope === 'business' && d.dns_status === 'active');
        setOrgBranding({
          ...DEFAULT_DOCTTE_BRANDING,
          ...cfg.branding.published_snapshot,
          is_whitelabel: true,
          business_id: currentOrg.id,
          app_scope: 'business',
          version: cfg.branding.version,
          hide_crm_billing_ui: cfg.entitlements.hide_crm_billing_ui,
          crm_origin: crmDomain ? `https://${crmDomain.hostname}` : null,
          business_origin: bizDomain ? `https://${bizDomain.hostname}` : null,
        });
      } else {
        setOrgBranding(null);
      }
    } catch (err) {
      console.warn('[BrandingContext] Erro ao carregar branding da organização:', err?.message);
      setOrgBranding(null);
    }
  }, [currentOrg?.id]);

  useEffect(() => {
    refreshOrgBranding();
  }, [refreshOrgBranding]);

  const branding = useMemo(() => {
    if (isCustomDomain && hostBranding?.is_whitelabel) {
      return hostBranding;
    }
    if (orgBranding?.is_whitelabel) {
      return orgBranding;
    }
    return { ...DEFAULT_DOCTTE_BRANDING, app_scope: 'business' };
  }, [hostBranding, isCustomDomain, orgBranding]);

  useEffect(() => {
    applyBrandToDocument(branding);
  }, [branding]);

  const effectiveCrmOrigin = branding?.crm_origin || CRM_APP_URL;

  const value = {
    branding,
    bootstrapping,
    isCustomDomain,
    effectiveCrmOrigin,
    refreshOrgBranding,
  };

  return (
    <BrandingContext.Provider value={value}>
      {children}
    </BrandingContext.Provider>
  );
}

export function useBranding() {
  const ctx = useContext(BrandingContext);
  if (!ctx) {
    throw new Error('useBranding deve ser usado dentro de um BrandingProvider');
  }
  return ctx;
}
