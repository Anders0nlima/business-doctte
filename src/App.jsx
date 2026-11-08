import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BusinessAuthProvider, useBusinessAuth } from './contexts/BusinessAuthContext';

import BusinessLayout from './components/layout/BusinessLayout';
import DashboardPage from './pages/DashboardPage';
import UnifiedInboxPage from './pages/UnifiedInboxPage';
import MarketingHubPage from './pages/MarketingHubPage';
import FinancialDREPage from './pages/FinancialDREPage';
import CrossClinicHubPage from './pages/CrossClinicHubPage';
import SettingsAssetsPage from './pages/SettingsAssetsPage';
import SettingsMembersPage from './pages/SettingsMembersPage';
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
  const { user, loading, organizations } = useBusinessAuth();

  if (loading) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-slate-50">
        <LoadingSpinner message="Carregando Suite Business Doctte..." />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (organizations.length === 0 && window.location.pathname !== '/onboarding') {
    return <Navigate to="/onboarding" replace />;
  }

  return children;
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BusinessAuthProvider>
        <BrowserRouter>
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
              <Route path="dre" element={<FinancialDREPage />} />
              <Route path="cross-clinic" element={<CrossClinicHubPage />} />
              <Route path="settings/assets" element={<SettingsAssetsPage />} />
              <Route path="settings/members" element={<SettingsMembersPage />} />
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </BusinessAuthProvider>
    </QueryClientProvider>
  );
}
