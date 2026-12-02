import React from 'react';
import AssetSwitcher from './AssetSwitcher';
import { Plus, RefreshCw } from 'lucide-react';
import { useBusinessAuth } from '../../contexts/BusinessAuthContext';
import './Header.css';

export default function Header({ onOpenConnectModal }) {
  const { refreshAssets, loadingClinics } = useBusinessAuth();

  return (
    <header className="business-header">
      <div className="flex items-center gap-4">
        <AssetSwitcher onOpenConnectModal={onOpenConnectModal} />
      </div>

      <div className="flex items-center gap-3">
        {/* Sync / Live Status */}
        <div className="header-status-indicator">
          <span className="status-dot-emerald"></span>
          <span>Sincronizado (Supabase)</span>
        </div>

        {/* Refresh Button */}
        <button
          type="button"
          onClick={refreshAssets}
          disabled={loadingClinics}
          title="Atualizar dados das clínicas"
          className="btn btn-secondary"
          style={{ padding: '6px 10px' }}
        >
          <RefreshCw
            style={{ width: 14, height: 14 }}
            className={loadingClinics ? 'animate-spin' : ''}
          />
        </button>

        {/* Quick Connect Clinic Button */}
        <button
          type="button"
          onClick={onOpenConnectModal}
          className="btn btn-primary"
        >
          <Plus style={{ width: 14, height: 14 }} />
          <span>Conectar Clínica</span>
        </button>
      </div>
    </header>
  );
}
