import React, { useState, useRef, useEffect } from 'react';
import { useBusinessAuth } from '../../contexts/BusinessAuthContext';
import { Building2, ChevronDown, Check, Plus, Layers, MapPin } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function AssetSwitcher({ onOpenConnectModal }) {
  const {
    organizations,
    currentOrg,
    setCurrentOrg,
    connectedClinics,
    selectedClinicIds,
    allClinicsSelected,
    toggleClinicSelection,
    selectAllClinics,
  } = useBusinessAuth();

  const [orgDropdownOpen, setOrgDropdownOpen] = useState(false);
  const [clinicDropdownOpen, setClinicDropdownOpen] = useState(false);

  const orgRef = useRef(null);
  const clinicRef = useRef(null);

  useEffect(() => {
    function handleClickOutside(event) {
      if (orgRef.current && !orgRef.current.contains(event.target)) {
        setOrgDropdownOpen(false);
      }
      if (clinicRef.current && !clinicRef.current.contains(event.target)) {
        setClinicDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const activeClinics = connectedClinics.filter((c) => c.connection_status === 'active');

  return (
    <div className="flex items-center gap-2">
      {/* 1. Seletor de Portfólio Empresarial */}
      <div className="relative" ref={orgRef}>
        <button
          type="button"
          onClick={() => setOrgDropdownOpen(!orgDropdownOpen)}
          className="flex items-center gap-2 px-3 py-1.5 text-xs font-semibold text-slate-900 bg-white border border-slate-300 rounded hover:bg-slate-50 transition-colors"
        >
          <Building2 className="w-3.5 h-3.5 text-slate-600" strokeWidth={1.5} />
          <span className="max-w-[150px] truncate">
            {currentOrg?.name || 'Selecione Negócio'}
          </span>
          <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
        </button>

        {orgDropdownOpen && (
          <div className="absolute left-0 mt-1 w-64 bg-white border border-slate-200 rounded-md shadow-sm z-50 py-1">
            <div className="px-3 py-1.5 text-[11px] font-semibold text-slate-400 uppercase tracking-wider border-b border-slate-100">
              Portfólios Empresariais
            </div>
            {organizations.map((org) => (
              <button
                key={org.id}
                type="button"
                onClick={() => {
                  setCurrentOrg(org);
                  setOrgDropdownOpen(false);
                }}
                className="w-full flex items-center justify-between px-3 py-2 text-xs text-left hover:bg-slate-50 transition-colors"
              >
                <div>
                  <div className="font-medium text-slate-800">{org.name}</div>
                  <div className="text-[10px] text-slate-400">{org.primary_niche || 'Rede de Saúde'}</div>
                </div>
                {currentOrg?.id === org.id && (
                  <Check className="w-4 h-4 text-slate-700" strokeWidth={2} />
                )}
              </button>
            ))}
            <div className="border-t border-slate-100 mt-1 pt-1">
              <Link
                to="/onboarding"
                onClick={() => setOrgDropdownOpen(false)}
                className="flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Plus className="w-3.5 h-3.5" />
                Criar Novo Portfólio
              </Link>
            </div>
          </div>
        )}
      </div>

      {/* 2. Seletor de Escopo de Clínicas (Ativos Conectados) */}
      <div className="relative" ref={clinicRef}>
        <button
          type="button"
          onClick={() => setClinicDropdownOpen(!clinicDropdownOpen)}
          className="flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-50 transition-colors"
        >
          <Layers className="w-3.5 h-3.5 text-slate-500" strokeWidth={1.5} />
          <span>
            {allClinicsSelected
              ? `Todas as Clínicas (${activeClinics.length})`
              : `${selectedClinicIds.length} de ${activeClinics.length} Clínicas`}
          </span>
          <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
        </button>

        {clinicDropdownOpen && (
          <div className="absolute left-0 mt-1 w-72 bg-white border border-slate-200 rounded-md shadow-sm z-50 py-1">
            <div className="px-3 py-1.5 flex items-center justify-between border-b border-slate-100 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
              <span>Ativos Vinculados</span>
              <button
                type="button"
                onClick={selectAllClinics}
                className="text-[11px] font-medium text-blue-600 hover:underline capitalize"
              >
                Todas ({activeClinics.length})
              </button>
            </div>

            <div className="max-h-60 overflow-y-auto py-1">
              {activeClinics.length === 0 ? (
                <div className="p-3 text-xs text-slate-400 text-center">
                  Nenhuma clínica ativa conectada.
                </div>
              ) : (
                activeClinics.map((asset) => {
                  const isChecked = selectedClinicIds.includes(asset.clinic_id);
                  const name = asset.alias_name || asset.clinic?.name || 'Clínica';
                  return (
                    <label
                      key={asset.id}
                      className="flex items-center gap-2.5 px-3 py-1.5 text-xs hover:bg-slate-50 cursor-pointer text-slate-800"
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => toggleClinicSelection(asset.clinic_id)}
                        className="rounded border-slate-300 text-slate-900 focus:ring-0"
                      />
                      <div className="flex-1 truncate">
                        <span className="font-medium">{name}</span>
                        {asset.region_group && (
                          <span className="ml-1 text-[10px] text-slate-400">
                            • {asset.region_group}
                          </span>
                        )}
                      </div>
                    </label>
                  );
                })
              )}
            </div>

            {onOpenConnectModal && (
              <div className="border-t border-slate-100 pt-1 mt-1">
                <button
                  type="button"
                  onClick={() => {
                    setClinicDropdownOpen(false);
                    onOpenConnectModal();
                  }}
                  className="w-full flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 text-left"
                >
                  <Plus className="w-3.5 h-3.5" />
                  + Conectar Clínica por ID
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
