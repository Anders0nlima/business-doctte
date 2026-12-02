import React, { useState, useRef, useEffect } from 'react';
import { useBusinessAuth } from '../../contexts/BusinessAuthContext';
import { Building2, ChevronDown, Check, Plus, Layers } from 'lucide-react';
import { Link } from 'react-router-dom';
import './AssetSwitcher.css';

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
    <div className="asset-switcher-container">
      {/* 1. Seletor de Portfólio Empresarial */}
      <div className="relative" ref={orgRef}>
        <button
          type="button"
          onClick={() => setOrgDropdownOpen(!orgDropdownOpen)}
          className="asset-dropdown-btn"
        >
          <Building2 style={{ width: 14, height: 14, color: 'var(--text-secondary)' }} strokeWidth={1.5} />
          <span className="truncate" style={{ maxWidth: 150 }}>
            {currentOrg?.name || 'Selecione Negócio'}
          </span>
          <ChevronDown style={{ width: 14, height: 14, color: 'var(--text-muted)' }} />
        </button>

        {orgDropdownOpen && (
          <div className="asset-dropdown-menu" style={{ width: 256 }}>
            <div className="asset-dropdown-header">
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
                className="asset-dropdown-item"
              >
                <div>
                  <div className="font-medium text-primary">{org.name}</div>
                  <div className="text-xs text-muted">{org.primary_niche || 'Rede de Saúde'}</div>
                </div>
                {currentOrg?.id === org.id && (
                  <Check style={{ width: 16, height: 16, color: 'var(--accent-primary)' }} strokeWidth={2} />
                )}
              </button>
            ))}
            <div className="asset-dropdown-footer">
              <Link
                to="/onboarding"
                onClick={() => setOrgDropdownOpen(false)}
                className="asset-dropdown-item font-medium text-accent"
              >
                <Plus style={{ width: 14, height: 14, marginRight: 6 }} />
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
          className="asset-dropdown-btn"
        >
          <Layers style={{ width: 14, height: 14, color: 'var(--text-muted)' }} strokeWidth={1.5} />
          <span>
            {allClinicsSelected
              ? `Todas as Clínicas (${activeClinics.length})`
              : `${selectedClinicIds.length} de ${activeClinics.length} Clínicas`}
          </span>
          <ChevronDown style={{ width: 14, height: 14, color: 'var(--text-muted)' }} />
        </button>

        {clinicDropdownOpen && (
          <div className="asset-dropdown-menu" style={{ width: 288 }}>
            <div className="asset-dropdown-header">
              <span>Ativos Vinculados</span>
              <button
                type="button"
                onClick={selectAllClinics}
                className="text-accent"
                style={{ fontSize: '0.6875rem', fontWeight: 600, textTransform: 'capitalize' }}
              >
                Todas ({activeClinics.length})
              </button>
            </div>

            <div style={{ maxHeight: 240, overflowY: 'auto', padding: '4px 0' }}>
              {activeClinics.length === 0 ? (
                <div style={{ padding: 12, textAlign: 'center' }} className="text-xs text-muted">
                  Nenhuma clínica ativa conectada.
                </div>
              ) : (
                activeClinics.map((asset) => {
                  const isChecked = selectedClinicIds.includes(asset.clinic_id);
                  const name = asset.alias_name || asset.clinic?.name || 'Clínica';
                  return (
                    <label
                      key={asset.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        padding: '6px 12px',
                        cursor: 'pointer',
                        fontSize: '0.8125rem',
                      }}
                      className="asset-dropdown-item"
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => toggleClinicSelection(asset.clinic_id)}
                        style={{ cursor: 'pointer' }}
                      />
                      <div className="truncate flex-1">
                        <span className="font-medium text-primary">{name}</span>
                        {asset.region_group && (
                          <span className="text-muted text-xs" style={{ marginLeft: 4 }}>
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
              <div className="asset-dropdown-footer">
                <button
                  type="button"
                  onClick={() => {
                    setClinicDropdownOpen(false);
                    onOpenConnectModal();
                  }}
                  className="asset-dropdown-item font-medium text-accent"
                >
                  <Plus style={{ width: 14, height: 14, marginRight: 6 }} />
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
