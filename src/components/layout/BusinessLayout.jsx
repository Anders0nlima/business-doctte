import React, { useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import Sidebar from './Sidebar';
import Header from './Header';
import ConnectClinicModal from '../settings/ConnectClinicModal';
import RecurringPaymentBanner from '../subscriptions/RecurringPaymentBanner';
import { useBusinessAuth } from '../../contexts/BusinessAuthContext';
import { useBusinessSubscriptions } from '../../hooks/useBusinessSubscriptions';
import './BusinessLayout.css';

export default function BusinessLayout() {
  const [connectModalOpen, setConnectModalOpen] = useState(false);
  const [stripDismissed, setStripDismissed] = useState(false);
  const { currentOrg } = useBusinessAuth();
  const { recurringAlert } = useBusinessSubscriptions(currentOrg?.id);
  const location = useLocation();
  const navigate = useNavigate();

  const showRecurringStrip =
    !stripDismissed &&
    !location.pathname.startsWith('/subscriptions') &&
    Boolean(recurringAlert?.shouldShowStrip);

  return (
    <div className="business-layout">
      {/* Fixed Left Sidebar */}
      <Sidebar />

      {/* Main Content Area */}
      <div className="business-main-container">
        <Header onOpenConnectModal={() => setConnectModalOpen(true)} />
        {showRecurringStrip && (
          <RecurringPaymentBanner
            variant="strip"
            recurringAlert={recurringAlert}
            onConnectMethod={(method = 'credit_card') =>
              navigate(`/subscriptions?tab=holding&checkout=bind_holding&method=${method}`)
            }
            onViewUnits={() => navigate('/subscriptions?tab=units')}
            onDismiss={() => setStripDismissed(true)}
          />
        )}
        <main className="business-content-area">
          <div className="business-content-wrapper">
            <Outlet context={{ openConnectModal: () => setConnectModalOpen(true) }} />
          </div>
        </main>
      </div>

      {/* Global Connect Clinic Modal */}
      <ConnectClinicModal
        isOpen={connectModalOpen}
        onClose={() => setConnectModalOpen(false)}
      />
    </div>
  );
}
