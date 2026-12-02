import { useQuery } from '@tanstack/react-query';
import { useBusinessAuth } from '../contexts/BusinessAuthContext';
import { multiClinicService } from '../services/multiClinicAnalyticsService';

const EMPTY_MULTI_CLINIC_DATA = {
  appointments: [],
  transactions: [],
  leads: [],
  conversations: [],
  marketingIntegrations: [],
  queueEntries: [],
  professionals: [],
};

/**
 * Hook compartilhado baseado em React Query para consolidar dados multi-clínica.
 * Deduplica automaticamente chamadas entre abas (Dashboard, DRE, Inbox, Marketing, Cross-Clinic)
 * e respeita a política de zero polling em segundo plano.
 */
export function useMultiClinicData(selectedClinicIds = [], { daysBack = 180, businessId: explicitBusinessId = null } = {}) {
  const { currentOrg } = useBusinessAuth();
  const businessId = explicitBusinessId || currentOrg?.id || null;

  const sortedIds = Array.isArray(selectedClinicIds)
    ? [...selectedClinicIds].filter(Boolean).sort()
    : [];
  const cacheKey = sortedIds.join(',');

  const query = useQuery({
    queryKey: ['multi-clinic-data', businessId, cacheKey, daysBack],
    queryFn: () => multiClinicService.fetchMultiClinicData(sortedIds, { daysBack, businessId }),
    enabled: sortedIds.length > 0,
    staleTime: 1000 * 60 * 2,
    gcTime: 1000 * 60 * 10,
    refetchOnWindowFocus: false,
    retry: 1,
  });

  return {
    data: sortedIds.length > 0 ? (query.data || EMPTY_MULTI_CLINIC_DATA) : EMPTY_MULTI_CLINIC_DATA,
    loading: sortedIds.length > 0 ? query.isLoading : false,
    isFetching: query.isFetching,
    error: query.error ? query.error.message || 'Erro ao carregar dados multi-clínica' : null,
    refetch: query.refetch,
  };
}
