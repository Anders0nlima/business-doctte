import React from 'react';
import AssetSwitcher from './AssetSwitcher';
import { Menu, Plus, RefreshCw } from 'lucide-react';
import { useBusinessAuth } from '../../contexts/BusinessAuthContext';
import './Header.css';

export default function Header({ onOpenConnectModal, onOpenMobileMenu }) {
  const { refreshAssets, loadingClinics } = useBusinessAuth();

  return (
    <header className="business-header">
      <div className="business-header-left">
        <button
          type="button"
          className="header-menu-btn"
          onClick={onOpenMobileMenu}
          aria-label="Abrir menu de navegação"
        >
          <Menu size={18} />
        </button>
        <AssetSwitcher onOpenConnectModal={onOpenConnectModal} />
      </div>

      <div className="business-header-right">
        <button
          type="button"
          onClick={refreshAssets}
          disabled={loadingClinics}
          title="Atualizar dados das clínicas"
          aria-label="Atualizar dados das clínicas"
          className="btn btn-secondary header-refresh-btn"
        >
          <RefreshCw
            size={14}
            className={loadingClinics ? 'animate-spin' : ''}
          />
        </button>

        <button
          type="button"
          onClick={onOpenConnectModal}
          className="btn btn-primary"
        >
          <Plus size={14} />
          <span className="header-connect-label">Conectar Clínica</span>
        </button>
      </div>
    </header>
  );
}
