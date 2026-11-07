import React, { useState } from 'react';
import { Outlet } from 'react-router-dom';
import Sidebar from './Sidebar';
import Header from './Header';
import ConnectClinicModal from '../settings/ConnectClinicModal';
import { Toaster } from 'sonner';

export default function BusinessLayout() {
  const [connectModalOpen, setConnectModalOpen] = useState(false);

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-slate-50">
      <Toaster position="top-right" richColors closeButton />
      {/* Fixed Left Sidebar */}
      <Sidebar />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <Header onOpenConnectModal={() => setConnectModalOpen(true)} />
        <main className="flex-1 overflow-y-auto p-6">
          <div className="max-w-7xl mx-auto">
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
