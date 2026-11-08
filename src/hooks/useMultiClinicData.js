import { useState, useEffect, useRef, useCallback } from 'react';
import { multiClinicService } from '../services/multiClinicAnalyticsService';

/**
 * Hook customizado com deduplicação de requisições em voo (useRef(new Map()))
 * e pausa automática quando a aba está oculta (document.visibilityState === 'hidden').
 */
export function useMultiClinicData(selectedClinicIds = []) {
  const [data, setData] = useState({
    appointments: [],
    transactions: [],
    leads: [],
    marketingIntegrations: [],
    queueEntries: [],
    professionals: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const inFlightRequests = useRef(new Map());
  const cacheKey = selectedClinicIds.slice().sort().join(',');

  const fetchData = useCallback(async () => {
    // Zero polling ou requests quando a aba estiver minimizada / oculta
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      return;
    }

    if (!selectedClinicIds || selectedClinicIds.length === 0) {
      setData({
        appointments: [],
        transactions: [],
        leads: [],
        marketingIntegrations: [],
        queueEntries: [],
        professionals: [],
      });
      setLoading(false);
      return;
    }

    // Se já houver uma requisição idêntica em andamento, reaproveita a Promise
    if (inFlightRequests.current.has(cacheKey)) {
      try {
        const cachedResult = await inFlightRequests.current.get(cacheKey);
        setData(cachedResult);
      } catch (err) {
        setError(err.message);
      }
      return;
    }

    setLoading(true);
    const requestPromise = multiClinicService.fetchMultiClinicData(selectedClinicIds);
    inFlightRequests.current.set(cacheKey, requestPromise);

    try {
      const result = await requestPromise;
      setData(result);
      setError(null);
    } catch (err) {
      console.error('[useMultiClinicData] Erro ao buscar dados:', err);
      setError(err.message || 'Erro ao carregar dados multi-clínica');
    } finally {
      inFlightRequests.current.delete(cacheKey);
      setLoading(false);
    }
  }, [cacheKey, selectedClinicIds]);

  useEffect(() => {
    fetchData();

    // Listener para retomar fetch automaticamente quando a aba voltar a ficar visível
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        fetchData();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [fetchData]);

  return {
    data,
    loading,
    error,
    refetch: fetchData,
  };
}
