import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { supabase } from '../lib/supabase';
import { multiClinicService } from '../services/multiClinicAnalyticsService';
import { toast } from 'sonner';

const BusinessAuthContext = createContext(null);

export function BusinessAuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const [organizations, setOrganizations] = useState([]);
  const [currentOrg, setCurrentOrg] = useState(null);
  const [connectedClinics, setConnectedClinics] = useState([]);
  const [loadingClinics, setLoadingClinics] = useState(false);
  const [selectedClinicIds, setSelectedClinicIds] = useState([]);

  // Inicializa sessão do Supabase
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setUser(session?.user ?? null);
      setLoading(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      setUser(session?.user ?? null);
      setLoading(false);
    });

    return () => subscription.unsubscribe();
  }, []);

  // Carrega lista de organizações quando o usuário estiver autenticado
  const refreshOrganizations = useCallback(async () => {
    if (!user) {
      setOrganizations([]);
      setCurrentOrg(null);
      return;
    }
    const orgs = await multiClinicService.getOrganizations();
    setOrganizations(orgs);
    if (orgs.length > 0) {
      // Mantém a atual ou seleciona a primeira
      setCurrentOrg((prev) => (prev && orgs.some((o) => o.id === prev.id) ? prev : orgs[0]));
    } else {
      setCurrentOrg(null);
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      refreshOrganizations();
    }
  }, [user, refreshOrganizations]);

  // Carrega clínicas conectadas ao mudar a organização ativa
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
      // Por padrão, seleciona todas as clínicas ativas
      const activeIds = assets
        .filter((a) => a.connection_status === 'active')
        .map((a) => a.clinic_id);
      setSelectedClinicIds(activeIds);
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

  const toggleClinicSelection = useCallback((clinicId) => {
    setSelectedClinicIds((prev) => {
      if (prev.includes(clinicId)) {
        // Não deixa desmarcar a última para não ficar sem escopo
        if (prev.length <= 1) return prev;
        return prev.filter((id) => id !== clinicId);
      } else {
        return [...prev, clinicId];
      }
    });
  }, []);

  const selectAllClinics = useCallback(() => {
    setSelectedClinicIds(allActiveClinics.map((c) => c.clinic_id));
  }, [allActiveClinics]);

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
      setCurrentOrg(newOrg);
      return newOrg;
    },
    [refreshOrganizations]
  );

  const signOut = useCallback(async () => {
    setUser(null);
    setSession(null);
    await supabase.auth.signOut();
  }, []);

  const value = {
    session,
    user,
    loading,
    organizations,
    currentOrg,
    setCurrentOrg,
    connectedClinics,
    loadingClinics,
    selectedClinicIds,
    setSelectedClinicIds,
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
