import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { supabase } from '../lib/supabase';
import { multiClinicService } from '../services/multiClinicAnalyticsService';
import { shouldRehydrateSession } from '../utils/authSessionHelpers';
import { toast } from 'sonner';

const BusinessAuthContext = createContext(null);

export function BusinessAuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false);

  const [organizations, setOrganizations] = useState([]);
  const [loadingOrgs, setLoadingOrgs] = useState(true);
  const [currentOrg, setCurrentOrg] = useState(null);
  const [connectedClinics, setConnectedClinics] = useState([]);
  const [loadingClinics, setLoadingClinics] = useState(false);
  const [selectedClinicIds, setSelectedClinicIds] = useState([]);

  const activeUserIdRef = useRef(null);
  const userIdRef = useRef(null);
  const hydratingUserIdRef = useRef(null);
  const authReadyRef = useRef(false);
  const loadedOrgsUserIdRef = useRef(null);

  const clearAuthEntities = useCallback(() => {
    setOrganizations([]);
    setCurrentOrg(null);
    setConnectedClinics([]);
    setSelectedClinicIds([]);
  }, []);

  // Inicializa sessão do Supabase ignorando eventos redundantes no foco da aba
  useEffect(() => {
    let mounted = true;

    supabase.auth.getSession().then(({ data: { session: initialSession } }) => {
      if (!mounted) return;
      if (authReadyRef.current) return;

      const nextUser = initialSession?.user ?? null;
      const nextUserId = nextUser?.id ?? null;
      activeUserIdRef.current = nextUserId;
      userIdRef.current = nextUserId;
      authReadyRef.current = true;

      setSession(initialSession);
      setUser((prev) => (prev?.id && prev.id === nextUserId ? prev : nextUser));
      setLoading(false);
      if (!nextUserId) {
        loadedOrgsUserIdRef.current = null;
        setLoadingOrgs(false);
      }
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!mounted) return;

      if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecovery(true);
      }

      if (event === 'TOKEN_REFRESHED' && !nextSession) {
        activeUserIdRef.current = null;
        userIdRef.current = null;
        hydratingUserIdRef.current = null;
        loadedOrgsUserIdRef.current = null;
        setSession(null);
        setUser(null);
        clearAuthEntities();
        setLoading(false);
        setLoadingOrgs(false);
        return;
      }

      if (event === 'SIGNED_OUT') {
        activeUserIdRef.current = null;
        userIdRef.current = null;
        hydratingUserIdRef.current = null;
        loadedOrgsUserIdRef.current = null;
        setIsPasswordRecovery(false);
        setSession(null);
        setUser(null);
        clearAuthEntities();
        setLoading(false);
        setLoadingOrgs(false);
        return;
      }

      const incomingUser = nextSession?.user ?? null;
      const incomingUserId = incomingUser?.id ?? null;

      setSession(nextSession);

      if (
        !shouldRehydrateSession({
          event,
          sessionUserId: incomingUserId,
          activeUserId: activeUserIdRef.current,
          isAuthReady: authReadyRef.current,
          isHydrating: Boolean(hydratingUserIdRef.current && hydratingUserIdRef.current === incomingUserId),
        }) &&
        event !== 'PASSWORD_RECOVERY'
      ) {
        if (incomingUser) {
          setUser((prev) => (prev?.id === incomingUserId ? prev : incomingUser));
        }
        return;
      }

      activeUserIdRef.current = incomingUserId;
      userIdRef.current = incomingUserId;
      authReadyRef.current = true;
      setUser((prev) => (prev?.id && prev.id === incomingUserId ? prev : incomingUser));
      setLoading(false);
      if (!incomingUserId) {
        loadedOrgsUserIdRef.current = null;
        setLoadingOrgs(false);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [clearAuthEntities]);

  // Seleciona organização ativa com persistência no localStorage
  const handleSelectOrg = useCallback((org) => {
    setCurrentOrg(org);
    if (org?.id) {
      try {
        localStorage.setItem('business_doctte_active_org_id', org.id);
      } catch (err) {
        console.debug('Erro ao persistir organização ativa:', err);
      }
    }
  }, []);

  // Carrega lista de organizações quando o usuário estiver autenticado (sem bloquear UI em refresh silencioso)
  const refreshOrganizations = useCallback(async (explicitUser = null, { silent = false } = {}) => {
    const targetUserId = explicitUser?.id || userIdRef.current;
    if (!targetUserId) {
      loadedOrgsUserIdRef.current = null;
      setOrganizations([]);
      setCurrentOrg(null);
      setLoadingOrgs(false);
      return [];
    }

    const alreadyLoadedForUser = loadedOrgsUserIdRef.current === targetUserId;
    if (!silent && !alreadyLoadedForUser) {
      setLoadingOrgs(true);
    }

    hydratingUserIdRef.current = targetUserId;
    try {
      const orgs = await multiClinicService.getOrganizations();
      setOrganizations(orgs);
      if (orgs.length > 0) {
        let savedOrgId = null;
        try {
          savedOrgId = localStorage.getItem('business_doctte_active_org_id');
        } catch (e) {
          console.debug('Erro ao carregar org do storage:', e);
        }
        const matched = savedOrgId ? orgs.find((o) => o.id === savedOrgId) : null;
        setCurrentOrg((prev) => (prev && orgs.some((o) => o.id === prev.id) ? prev : (matched || orgs[0])));
      } else {
        setCurrentOrg(null);
      }
      loadedOrgsUserIdRef.current = targetUserId;
      return orgs;
    } catch (err) {
      console.error('Erro ao carregar organizações:', err);
      if (!alreadyLoadedForUser) {
        setOrganizations([]);
        setCurrentOrg(null);
      }
      return [];
    } finally {
      if (hydratingUserIdRef.current === targetUserId) {
        hydratingUserIdRef.current = null;
      }
      setLoadingOrgs(false);
    }
  }, []);

  const userId = user?.id || null;

  useEffect(() => {
    if (userId) {
      const alreadyLoaded = loadedOrgsUserIdRef.current === userId;
      refreshOrganizations({ id: userId }, { silent: alreadyLoaded });
    } else {
      loadedOrgsUserIdRef.current = null;
      setOrganizations([]);
      setCurrentOrg(null);
      setLoadingOrgs(false);
    }
  }, [userId, refreshOrganizations]);

  // Carrega clínicas conectadas ao mudar a organização ativa com persistência de seleção
  const refreshAssets = useCallback(async () => {
    if (!currentOrg?.id) {
      setConnectedClinics([]);
      setSelectedClinicIds([]);
      return;
    }
    setLoadingClinics(true);
    try {
      const assets = await multiClinicService.getClinicAssets(currentOrg.id);
      setConnectedClinics(assets);

      const activeIds = assets
        .filter((a) => a.connection_status === 'active')
        .map((a) => a.clinic_id);

      let initialSelected = activeIds;
      try {
        const stored = localStorage.getItem(`business_doctte_selected_clinics_${currentOrg.id}`);
        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed)) {
            const valid = parsed.filter((id) => activeIds.includes(id));
            if (valid.length > 0) {
              initialSelected = valid;
            }
          }
        }
      } catch (e) {
        console.debug('Erro ao carregar clínicas salvas:', e);
      }

      setSelectedClinicIds(initialSelected);
    } catch (err) {
      console.error('Erro ao carregar ativos da organização:', err);
    } finally {
      setLoadingClinics(false);
    }
  }, [currentOrg?.id]);

  useEffect(() => {
    refreshAssets();
  }, [refreshAssets]);

  // Seletor de clínicas
  const allActiveClinics = useMemo(() => {
    return connectedClinics.filter((c) => c.connection_status === 'active');
  }, [connectedClinics]);

  const allClinicsSelected = useMemo(() => {
    return (
      allActiveClinics.length > 0 &&
      allActiveClinics.every((c) => selectedClinicIds.includes(c.clinic_id))
    );
  }, [allActiveClinics, selectedClinicIds]);

  const updateSelectedClinicIds = useCallback((updater) => {
    setSelectedClinicIds((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      if (currentOrg?.id) {
        try {
          localStorage.setItem(`business_doctte_selected_clinics_${currentOrg.id}`, JSON.stringify(next));
        } catch (e) {
          console.debug('Erro ao persistir clínicas salvas:', e);
        }
      }
      return next;
    });
  }, [currentOrg?.id]);

  const toggleClinicSelection = useCallback((clinicId) => {
    updateSelectedClinicIds((prev) => {
      if (prev.includes(clinicId)) {
        // Não deixa desmarcar a última para não ficar sem escopo
        if (prev.length <= 1) return prev;
        return prev.filter((id) => id !== clinicId);
      } else {
        return [...prev, clinicId];
      }
    });
  }, [updateSelectedClinicIds]);

  const selectAllClinics = useCallback(() => {
    updateSelectedClinicIds(allActiveClinics.map((c) => c.clinic_id));
  }, [allActiveClinics, updateSelectedClinicIds]);

  // Conectar clínica por ID
  const connectClinic = useCallback(
    async ({ identifier, pin, aliasName, regionGroup }) => {
      if (!currentOrg?.id) throw new Error('Nenhuma organização ativa selecionada.');
      const res = await multiClinicService.connectClinicById({
        businessId: currentOrg.id,
        identifier,
        pin,
        aliasName,
        regionGroup,
      });
      await refreshAssets();
      return res;
    },
    [currentOrg?.id, refreshAssets]
  );

  // Criar nova organização
  const createOrganization = useCallback(
    async (payload) => {
      const newOrg = await multiClinicService.createOrganization(payload);
      toast.success('Portfólio empresarial criado com sucesso!');
      await refreshOrganizations();
      handleSelectOrg(newOrg);
      return newOrg;
    },
    [refreshOrganizations, handleSelectOrg]
  );

  const clearPasswordRecovery = useCallback(() => {
    setIsPasswordRecovery(false);
  }, []);

  const signOut = useCallback(async () => {
    activeUserIdRef.current = null;
    userIdRef.current = null;
    hydratingUserIdRef.current = null;
    loadedOrgsUserIdRef.current = null;
    setIsPasswordRecovery(false);
    setUser(null);
    setSession(null);
    clearAuthEntities();
    await supabase.auth.signOut();
  }, [clearAuthEntities]);

  const value = {
    session,
    user,
    loading,
    loadingOrgs,
    isPasswordRecovery,
    clearPasswordRecovery,
    organizations,
    currentOrg,
    setCurrentOrg: handleSelectOrg,
    connectedClinics,
    loadingClinics,
    selectedClinicIds,
    setSelectedClinicIds: updateSelectedClinicIds,
    allClinicsSelected,
    toggleClinicSelection,
    selectAllClinics,
    refreshAssets,
    refreshOrganizations,
    connectClinic,
    createOrganization,
    signOut,
  };

  return (
    <BusinessAuthContext.Provider value={value}>
      {children}
    </BusinessAuthContext.Provider>
  );
}

export function useBusinessAuth() {
  const context = useContext(BusinessAuthContext);
  if (!context) {
    throw new Error('useBusinessAuth deve ser usado dentro de um BusinessAuthProvider');
  }
  return context;
}
