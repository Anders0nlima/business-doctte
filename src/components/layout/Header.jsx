import React from 'react';
import AssetSwitcher from './AssetSwitcher';
import { Plus, RefreshCw, Radio } from 'lucide-react';
import { useBusinessAuth } from '../../contexts/BusinessAuthContext';

export default function Header({ onOpenConnectModal }) {
  const { refreshAssets, loadingClinics } = useBusinessAuth();

  return (
    <header className="h-14 bg-white border-b border-slate-200 px-6 flex items-center justify-between shrink-0">
      <div className="flex items-center gap-4">
        <AssetSwitcher onOpenConnectModal={onOpenConnectModal} />
      </div>

      <div className="flex items-center gap-3">
        {/* Sync / Live Status */}
        <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium border border-slate-200 px-2 py-1 rounded bg-slate-50">
          <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
          <span>Sincronizado (Supabase)</span>
        </div>

        {/* Refresh Button */}
        <button
          type="button"
          onClick={refreshAssets}
          disabled={loadingClinics}
          title="Atualizar dados das clínicas"
          className="p-1.5 text-slate-500 hover:text-slate-800 border border-slate-200 rounded hover:bg-slate-50 transition-colors disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loadingClinics ? 'animate-spin' : ''}`} />
        </button>

        {/* Quick Connect Clinic Button */}
        <button
          type="button"
          onClick={onOpenConnectModal}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded hover:bg-slate-800 transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Conectar Clínica</span>
        </button>
      </div>
    </header>
  );
}
