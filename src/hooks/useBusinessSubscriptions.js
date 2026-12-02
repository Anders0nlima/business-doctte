import { useCallback, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { businessSubscriptionService } from '../services/businessSubscriptionService';
import {
  resolveHoldingEntitlementLimits,
  summarizeConsolidatedUnitsBilling,
  evaluateBusinessRecurringAlertState,
} from '../utils/businessSubscriptionHelpers';

export function useBusinessSubscriptions(businessId) {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ['business-subscriptions-bundle', businessId],
    queryFn: () => businessSubscriptionService.fetchHoldingBillingBundle(businessId),
    enabled: Boolean(businessId),
    staleTime: 1000 * 60 * 2,
    refetchOnWindowFocus: false,
  });

  const refresh = useCallback(async () => {
    if (!businessId) return;
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['business-subscriptions-bundle', businessId] }),
      queryClient.invalidateQueries({ queryKey: ['whitelabel-config', businessId] }),
      queryClient.invalidateQueries({ queryKey: ['business-entitlements', businessId] }),
    ]);
  }, [businessId, queryClient]);

  const data = query.data || null;

  const limits = useMemo(
    () =>
      resolveHoldingEntitlementLimits({
        subscription: data?.subscription,
        entitlements: data?.entitlements,
      }),
    [data?.subscription, data?.entitlements]
  );

  const unitSummary = useMemo(
    () =>
      summarizeConsolidatedUnitsBilling({
        assets: data?.assets,
        subscriptionsByClinic: data?.subscriptionsByClinic,
        invoicesByClinic: data?.invoicesByClinic,
        holdingSubscription: data?.subscription,
        holdingInvoices: data?.holdingInvoices,
      }),
    [data?.assets, data?.subscriptionsByClinic, data?.invoicesByClinic, data?.subscription, data?.holdingInvoices]
  );

  const recurringAlert = useMemo(
    () =>
      evaluateBusinessRecurringAlertState({
        subscription: data?.subscription,
        paymentMethods: data?.paymentMethods,
        assets: data?.assets,
        subscriptionsByClinic: data?.subscriptionsByClinic,
        paymentMethodsByClinic: data?.paymentMethodsByClinic,
      }),
    [
      data?.subscription,
      data?.paymentMethods,
      data?.assets,
      data?.subscriptionsByClinic,
      data?.paymentMethodsByClinic,
    ]
  );

  return {
    bundle: data,
    limits,
    unitSummary,
    recurringAlert,
    loading: query.isLoading,
    fetching: query.isFetching,
    error: query.error,
    refresh,
  };
}
