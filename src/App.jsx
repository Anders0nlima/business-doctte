import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { BusinessAuthProvider, useBusinessAuth } from './contexts/BusinessAuthContext';
import { BrandingProvider, useBranding } from './contexts/BrandingContext';

import BusinessLayout from './components/layout/BusinessLayout';
import DashboardPage from './pages/DashboardPage';
import UnifiedInboxPage from './pages/UnifiedInboxPage';
import MarketingHubPage from './pages/MarketingHubPage';
import MediaHubPage from './pages/MediaHubPage';
import FinancialDREPage from './pages/FinancialDREPage';
import CrossClinicHubPage from './pages/CrossClinicHubPage';
import VirtualQueueHubPage from './pages/VirtualQueueHubPage';
import SettingsAssetsPage from './pages/SettingsAssetsPage';
import SettingsMembersPage from './pages/SettingsMembersPage';
import SettingsWhitelabelPage from './pages/SettingsWhitelabelPage';
import SubscriptionsPage from './pages/SubscriptionsPage';
import OnboardingPage from './pages/OnboardingPage';
import LoginPage from './pages/LoginPage';
import LoadingSpinner from './components/common/LoadingSpinner';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 2,
      refetchOnWindowFocus: false,
    },
  },
});

function ProtectedRoute({ children }) {
  const { user, loading, loadingOrgs, organizations, isPasswordRecovery } = useBusinessAuth();
  const { branding, bootstrapping } = useBranding();

  if (bootstrapping || loading || (user && loadingOrgs && organizations.length === 0)) {
    const label = branding?.is_whitelabel
      ? `Carregando ${branding.brand_name}...`
      : 'Carregando Suite Business Doctte...';
    return (
      <div style={{ height: '100vh', width: '100vw', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'var(--bg-secondary)' }}>
        <LoadingSpinner message={label} />
      </div>
    );
  }

  if (isPasswordRecovery) {
    return <Navigate to="/login" replace />;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (organizations.length === 0 && window.location.pathname !== '/onboarding') {
    return <Navigate to="/onboarding" replace />;
  }

  return children;
}

const TOASTER_OPTIONS = {
  style: {
    background: '#ffffff',
    color: '#0f172a',
    border: '1px solid #e2e8f0',
    boxShadow: '0 10px 18px -4px rgba(15, 23, 42, 0.08)',
    fontSize: '0.8125rem',
  },
};

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BusinessAuthProvider>
        <BrandingProvider>
          <Toaster position="bottom-right" closeButton toastOptions={TOASTER_OPTIONS} />
          <BrowserRouter
            future={{
              v7_startTransition: true,
              v7_relativeSplatPath: true,
            }}
          >
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route
                path="/onboarding"
                element={
                  <ProtectedRoute>
                    <OnboardingPage />
                  </ProtectedRoute>
                }
              />

              <Route
                path="/"
                element={
                  <ProtectedRoute>
                    <BusinessLayout />
                  </ProtectedRoute>
                }
              >
                <Route index element={<DashboardPage />} />
                <Route path="inbox" element={<UnifiedInboxPage />} />
                <Route path="marketing" element={<MarketingHubPage />} />
                <Route path="media-hub" element={<MediaHubPage />} />
                <Route path="dre" element={<FinancialDREPage />} />
                <Route path="virtual-queue" element={<VirtualQueueHubPage />} />
                <Route path="cross-clinic" element={<CrossClinicHubPage />} />
                <Route path="settings/assets" element={<SettingsAssetsPage />} />
                <Route path="settings/members" element={<SettingsMembersPage />} />
                <Route path="settings/whitelabel" element={<SettingsWhitelabelPage />} />
                <Route path="subscriptions" element={<SubscriptionsPage />} />
              </Route>

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </BrandingProvider>
      </BusinessAuthProvider>
    </QueryClientProvider>
  );
}
