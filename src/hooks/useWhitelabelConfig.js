import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { CRM_APP_URL } from '../lib/supabase';
import { brandingService } from '../services/brandingService';
import { generatePwaIconBundle, validateBrandImageFile } from '../utils/imageResizeHelpers';
import {
  readUnsavedWhitelabelDraft,
  syncUnsavedWhitelabelDraft,
} from '../utils/authSessionHelpers';

function buildDraftFromRow(row, fallbackName = 'Minha Rede') {
  return {
    brand_name: row?.brand_name || fallbackName,
    short_name: row?.short_name || fallbackName.slice(0, 24),
    tagline: row?.tagline ?? 'Gestão Clínica Inteligente',
    logo_light_url: row?.logo_light_url || null,
    logo_dark_url: row?.logo_dark_url || null,
    favicon_url: row?.favicon_url || null,
    pwa_icon_192_url: row?.pwa_icon_192_url || null,
    pwa_icon_512_url: row?.pwa_icon_512_url || null,
    color_mode: row?.color_mode === 'dual' ? 'dual' : 'single',
    primary_color: row?.primary_color || '#0071e3',
    secondary_color: row?.secondary_color || '#0f172a',
    header_style: row?.header_style || 'brand_solid',
    login_bg_mode: row?.login_bg_mode || 'time_of_day',
    login_bg_custom_url: row?.login_bg_custom_url || null,
    login_hero_title: row?.login_hero_title || '',
    login_hero_subtitle: row?.login_hero_subtitle || '',
    allow_public_signup: Boolean(row?.allow_public_signup),
    powered_by_visible: row?.powered_by_visible ?? true,
    support_mode: row?.support_mode || 'doctte',
    support_whatsapp: row?.support_whatsapp || '',
    support_email: row?.support_email || '',
    support_url: row?.support_url || '',
    terms_url: row?.terms_url || '',
    privacy_url: row?.privacy_url || '',
    email_sender_name: row?.email_sender_name || '',
    email_reply_to: row?.email_reply_to || '',
    pdf_footer_text: row?.pdf_footer_text || '',
    patient_invite_code: row?.patient_invite_code || '',
    patient_restrict_directory: row?.patient_restrict_directory ?? true,
    patient_allow_mode_switch: row?.patient_allow_mode_switch ?? true,
  };
}

export function useWhitelabelConfig(currentOrg, { onPublished } = {}) {
  const businessId = currentOrg?.id || null;
  const queryClient = useQueryClient();

  const [draft, setDraft] = useState(() => buildDraftFromRow(null, currentOrg?.name || 'Minha Rede'));
  const [savedBaseline, setSavedBaseline] = useState(null);
  const [savingDraft, setSavingDraft] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [uploadingSlot, setUploadingSlot] = useState(null);
  const [verifyingDomainId, setVerifyingDomainId] = useState(null);
  const [verifyTelemetryByDomain, setVerifyTelemetryByDomain] = useState({});
  const hydratedOrgIdRef = useRef(null);
  const draftRef = useRef(draft);
  const savedBaselineRef = useRef(savedBaseline);

  useEffect(() => {
    draftRef.current = draft;
  }, [draft]);

  useEffect(() => {
    savedBaselineRef.current = savedBaseline;
  }, [savedBaseline]);

  const query = useQuery({
    queryKey: ['whitelabel-config', businessId],
    queryFn: () => brandingService.getWhitelabelConfig(businessId),
    enabled: Boolean(businessId),
    staleTime: 1000 * 60 * 3,
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    if (!businessId || !query.data?.branding) return;

    const next = buildDraftFromRow(query.data.branding, currentOrg?.name || 'Minha Rede');
    const nextBaseline = JSON.stringify(next);
    const switchedOrg = hydratedOrgIdRef.current !== businessId;
    const currentlyDirty =
      Boolean(savedBaselineRef.current) &&
      JSON.stringify(draftRef.current) !== savedBaselineRef.current;

    if (switchedOrg) {
      hydratedOrgIdRef.current = businessId;
      const storedDraft = readUnsavedWhitelabelDraft(businessId);
      setDraft(storedDraft ? { ...next, ...storedDraft } : next);
      setSavedBaseline(nextBaseline);
      return;
    }

    if (!currentlyDirty) {
      setDraft(next);
      setSavedBaseline(nextBaseline);
    } else {
      setSavedBaseline(nextBaseline);
    }
  }, [businessId, query.data?.branding, currentOrg?.name]);

  const isDirty = useMemo(() => {
    if (!savedBaseline) return false;
    return JSON.stringify(draft) !== savedBaseline;
  }, [draft, savedBaseline]);

  useEffect(() => {
    if (!businessId || !savedBaseline) return;
    syncUnsavedWhitelabelDraft(businessId, draft, isDirty);
  }, [businessId, draft, isDirty, savedBaseline]);

  const hasUnpublishedChanges = useMemo(() => {
    const row = query.data?.branding;
    if (!row) return false;
    if (!row.is_published || !row.published_snapshot) return true;
    const snap = row.published_snapshot;
    const keysToCheck = [
      'brand_name',
      'short_name',
      'tagline',
      'logo_light_url',
      'logo_dark_url',
      'favicon_url',
      'pwa_icon_192_url',
      'pwa_icon_512_url',
      'color_mode',
      'primary_color',
      'secondary_color',
      'header_style',
      'login_bg_mode',
      'login_bg_custom_url',
      'login_hero_title',
      'login_hero_subtitle',
      'allow_public_signup',
      'powered_by_visible',
      'support_mode',
      'support_whatsapp',
      'support_email',
      'support_url',
      'terms_url',
      'privacy_url',
      'email_sender_name',
      'email_reply_to',
      'pdf_footer_text',
      'patient_invite_code',
      'patient_restrict_directory',
      'patient_allow_mode_switch',
    ];
    return isDirty || keysToCheck.some((k) => (draft[k] ?? null) !== (snap[k] ?? null));
  }, [draft, isDirty, query.data?.branding]);

  const updateField = useCallback((field, value) => {
    setDraft((prev) => ({ ...prev, [field]: value }));
  }, []);

  const invalidateAll = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: ['whitelabel-config', businessId] });
  }, [businessId, queryClient]);

  const saveDraft = useCallback(async (overrideDraft = null) => {
    if (!businessId) return null;
    const payload = overrideDraft || draft;
    setSavingDraft(true);
    try {
      const updated = await brandingService.saveBrandingDraft(businessId, payload);
      const next = buildDraftFromRow(updated, currentOrg?.name || 'Minha Rede');
      setDraft(next);
      setSavedBaseline(JSON.stringify(next));
      syncUnsavedWhitelabelDraft(businessId, null, false);
      await invalidateAll();
      toast.success('Rascunho salvo com sucesso.');
      return updated;
    } catch (err) {
      toast.error(err.message || 'Falha ao salvar rascunho.');
      return null;
    } finally {
      setSavingDraft(false);
    }
  }, [businessId, currentOrg?.name, draft, invalidateAll]);

  const publish = useCallback(async () => {
    if (!businessId) return false;
    setPublishing(true);
    try {
      if (isDirty) {
        await brandingService.saveBrandingDraft(businessId, draft);
      }
      const res = await brandingService.publishBranding(businessId);
      setSavedBaseline(JSON.stringify(draft));
      syncUnsavedWhitelabelDraft(businessId, null, false);
      await invalidateAll();
      if (typeof onPublished === 'function') {
        await onPublished();
      }
      toast.success(`Alterações publicadas (versão ${res?.version || 1})!`);
      return true;
    } catch (err) {
      toast.error(err.message || 'Falha ao publicar identidade White-Label.');
      return false;
    } finally {
      setPublishing(false);
    }
  }, [businessId, draft, invalidateAll, isDirty, onPublished]);

  const uploadSingleImage = useCallback(async (slot, fieldName, file) => {
    if (!businessId) return;
    const check = validateBrandImageFile(file);
    if (!check.valid) {
      toast.error(check.error);
      return;
    }
    setUploadingSlot(slot);
    try {
      const ext = file.name?.split('.').pop()?.toLowerCase() || 'png';
      const url = await brandingService.uploadBrandAsset({
        businessId,
        slot,
        fileOrBlob: file,
        extension: ext,
        contentType: file.type,
      });
      setDraft((prev) => ({ ...prev, [fieldName]: url }));
      toast.success('Imagem enviada! Clique em Salvar ou Publicar para aplicar.');
    } catch (err) {
      toast.error(err.message || 'Falha no upload da imagem.');
    } finally {
      setUploadingSlot(null);
    }
  }, [businessId]);

  const uploadAppIconBundle = useCallback(async (file) => {
    if (!businessId) return;
    const check = validateBrandImageFile(file);
    if (!check.valid) {
      toast.error(check.error);
      return;
    }
    setUploadingSlot('app_icon_bundle');
    try {
      const { icon512Blob, icon192Blob, faviconBlob } = await generatePwaIconBundle(file);
      const [url512, url192, urlFav] = await Promise.all([
        brandingService.uploadBrandAsset({ businessId, slot: 'pwa-512', fileOrBlob: icon512Blob, extension: 'png' }),
        brandingService.uploadBrandAsset({ businessId, slot: 'pwa-192', fileOrBlob: icon192Blob, extension: 'png' }),
        brandingService.uploadBrandAsset({ businessId, slot: 'favicon', fileOrBlob: faviconBlob, extension: 'png' }),
      ]);
      setDraft((prev) => ({
        ...prev,
        pwa_icon_512_url: url512,
        pwa_icon_192_url: url192,
        favicon_url: urlFav,
      }));
      toast.success('Ícones PWA (512px, 192px) e Favicon gerados e enviados!');
    } catch (err) {
      toast.error(err.message || 'Erro ao processar pacote de ícones.');
    } finally {
      setUploadingSlot(null);
    }
  }, [businessId]);

  const addDomain = useCallback(async (payload) => {
    if (!businessId) return null;
    try {
      const row = await brandingService.addCustomDomain({ businessId, ...payload });
      await invalidateAll();
      toast.success(`Domínio ${row.hostname} adicionado! Configure o CNAME e TXT abaixo.`);
      return row;
    } catch (err) {
      toast.error(err.message || 'Erro ao adicionar domínio.');
      return null;
    }
  }, [businessId, invalidateAll]);

  const verifyDomain = useCallback(async (domainId) => {
    setVerifyingDomainId(domainId);
    try {
      const res = await brandingService.verifyDomainDns(domainId);
      setVerifyTelemetryByDomain((prev) => ({ ...prev, [domainId]: res }));
      await invalidateAll();
      if (res?.domain?.dns_status === 'active') {
        const vp = res?.vercelProvisioning;
        if (vp?.enabled && vp?.misconfigured === false) {
          toast.success(`Domínio ${res.domain.hostname} ativo e provisionado automaticamente na Vercel!`);
        } else if (vp?.enabled) {
          toast.success(`Domínio ${res.domain.hostname} verificado na Vercel! Certificado SSL em finalização.`);
        } else {
          toast.success(`Domínio ${res.domain.hostname} verificado e ativo!`);
        }
      } else {
        toast.info(res?.domain?.dns_error_message || 'DNS ainda não propagou completamente.');
      }
      return res;
    } catch (err) {
      toast.error(err.message || 'Erro ao consultar DNS.');
      return null;
    } finally {
      setVerifyingDomainId(null);
    }
  }, [invalidateAll]);

  const setPrimaryDomain = useCallback(async (domainId) => {
    try {
      await brandingService.setPrimaryDomain(domainId);
      await invalidateAll();
      toast.success('Domínio principal atualizado.');
    } catch (err) {
      toast.error(err.message || 'Falha ao definir domínio principal.');
    }
  }, [invalidateAll]);

  const removeDomain = useCallback(async (domainId) => {
    try {
      await brandingService.deleteCustomDomain(domainId);
      await invalidateAll();
      toast.success('Domínio removido.');
    } catch (err) {
      toast.error(err.message || 'Falha ao remover domínio.');
    }
  }, [invalidateAll]);

  const updateUnitGovernance = useCallback(async (assetId, useNetworkBranding, brandingOverrideMode) => {
    try {
      await brandingService.updateClinicBrandingGovernance({
        assetId,
        useNetworkBranding,
        brandingOverrideMode,
      });
      toast.success('Política de marca da unidade atualizada.');
      return true;
    } catch (err) {
      toast.error(err.message || 'Erro ao atualizar unidade.');
      return false;
    }
  }, []);

  const openCrmPreview = useCallback(async (crmOriginUrl) => {
    if (!businessId) return;
    try {
      if (isDirty) {
        await brandingService.saveBrandingDraft(businessId, draft);
        setSavedBaseline(JSON.stringify(draft));
        syncUnsavedWhitelabelDraft(businessId, null, false);
      }
      const res = await brandingService.createPreviewToken(businessId);
      if (res?.token) {
        const base = crmOriginUrl || CRM_APP_URL;
        window.open(`${base}?wl_preview=${encodeURIComponent(res.token)}`, '_blank', 'noopener,noreferrer');
      }
    } catch (err) {
      toast.error(err.message || 'Não foi possível abrir o preview no CRM.');
    }
  }, [businessId, draft, isDirty]);

  return {
    loading: query.isLoading,
    entitlements: query.data?.entitlements || null,
    brandingRow: query.data?.branding || null,
    domains: query.data?.domains || [],
    draft,
    isDirty,
    hasUnpublishedChanges,
    savingDraft,
    publishing,
    uploadingSlot,
    verifyingDomainId,
    verifyTelemetryByDomain,
    updateField,
    saveDraft,
    publish,
    uploadSingleImage,
    uploadAppIconBundle,
    addDomain,
    verifyDomain,
    setPrimaryDomain,
    removeDomain,
    updateUnitGovernance,
    openCrmPreview,
    refetch: invalidateAll,
  };
}
