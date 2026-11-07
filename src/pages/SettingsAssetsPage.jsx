import React from 'react';
import { useBusinessAuth } from '../contexts/BusinessAuthContext';
import { useOutletContext } from 'react-router-dom';
import { getCrmDeepLink } from '../lib/supabase';
import {
  Building2,
  Plus,
  ExternalLink,
  ShieldCheck,
  CheckCircle2,
  Clock,
  AlertTriangle,
} from 'lucide-react';

export default function SettingsAssetsPage() {
  const { connectedClinics, currentOrg, loadingClinics } = useBusinessAuth();
  const { openConnectModal } = useOutletContext() || {};

  const getStatusBadge = (status) => {
    switch (status) {
      case 'active':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
            Conectada (Ativa)
          </span>
        );
      case 'pending_approval':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
            <Clock className="w-3 h-3 text-amber-600" />
            Aguardando Aprovação
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
            <AlertTriangle className="w-3 h-3" />
            {status}
          </span>
        );
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Ativos Empresariais — Clínicas Conectadas
          </h1>
          <p className="text-xs text-slate-500">
            Gerenciamento de unidades vinculadas ao portfólio {currentOrg?.name}
          </p>
        </div>

        <button
          type="button"
          onClick={openConnectModal}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded hover:bg-slate-800 transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>+ Adicionar Clínica por ID</span>
        </button>
      </div>

      {/* Asset Table */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
            Unidades Vinculadas ({connectedClinics.length})
          </h3>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 uppercase tracking-wider text-[10px]">
                <th className="py-2 px-3 font-semibold">Unidade / Apelido na Rede</th>
                <th className="py-2 px-3 font-semibold">Doctte ID (Código)</th>
                <th className="py-2 px-3 font-semibold">Região</th>
                <th className="py-2 px-3 font-semibold">Status</th>
                <th className="py-2 px-3 font-semibold">Nível de Acesso</th>
                <th className="py-2 px-3 font-semibold text-right">Ação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {connectedClinics.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-slate-400">
                    Nenhuma clínica vinculada a esta organização ainda.
                  </td>
                </tr>
              ) : (
                connectedClinics.map((asset) => {
                  const originalName = asset.clinic?.name || 'Clínica';
                  const alias = asset.alias_name || originalName;
                  const shortCode = asset.clinic?.short_code || `DOC-${asset.clinic_id.substring(0, 6).toUpperCase()}`;

                  return (
                    <tr key={asset.id} className="hover:bg-slate-50 transition-colors">
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-900">{alias}</div>
                        {alias !== originalName && (
                          <div className="text-[10px] text-slate-400">Nome Oficial: {originalName}</div>
                        )}
                      </td>
                      <td className="py-3 px-3 font-mono font-medium text-slate-700">
                        {shortCode}
                      </td>
                      <td className="py-3 px-3 text-slate-600">
                        {asset.region_group || '—'}
                      </td>
                      <td className="py-3 px-3">
                        {getStatusBadge(asset.connection_status)}
                      </td>
                      <td className="py-3 px-3 text-slate-600 capitalize">
                        {asset.access_level?.replace('_', ' ')}
                      </td>
                      <td className="py-3 px-3 text-right">
                        <a
                          href={getCrmDeepLink(asset.clinic_id)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-800 hover:underline"
                        >
                          <span>Abrir no CRM</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
