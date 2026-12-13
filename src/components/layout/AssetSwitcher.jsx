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
      <div className="relative" ref={orgRef}>
        <button
          type="button"
          onClick={() => setOrgDropdownOpen((prev) => !prev)}
          className="asset-dropdown-btn"
        >
          <Building2 size={14} color="var(--text-muted)" />
          <span className="truncate" style={{ maxWidth: 150 }}>
            {currentOrg?.name || 'Selecione Negócio'}
          </span>
          <ChevronDown size={14} color="var(--text-muted)" />
        </button>

        {orgDropdownOpen && (
          <div className="asset-dropdown-menu dropdown-enter" style={{ width: 256 }}>
            <div className="asset-dropdown-header">Portfólios</div>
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
                <div className="min-w-0">
                  <div className="font-medium text-primary truncate">{org.name}</div>
                  <div className="text-xs text-muted truncate">{org.primary_niche || 'Rede de Saúde'}</div>
                </div>
                {currentOrg?.id === org.id && (
                  <Check size={15} color="var(--accent-primary)" />
                )}
              </button>
            ))}
            <div className="asset-dropdown-footer">
              <Link
                to="/onboarding"
                onClick={() => setOrgDropdownOpen(false)}
                className="asset-dropdown-item font-medium text-accent"
                style={{ justifyContent: 'flex-start', gap: 6 }}
              >
                <Plus size={14} />
                <span>Criar Novo Portfólio</span>
              </Link>
            </div>
          </div>
        )}
      </div>

      <div className="relative" ref={clinicRef}>
        <button
          type="button"
          onClick={() => setClinicDropdownOpen((prev) => !prev)}
          className="asset-dropdown-btn"
        >
          <Layers size={14} color="var(--text-muted)" />
          <span>
            {allClinicsSelected
              ? `Todas as Clínicas (${activeClinics.length})`
              : `${selectedClinicIds.length} de ${activeClinics.length} Clínicas`}
          </span>
          <ChevronDown size={14} color="var(--text-muted)" />
        </button>

        {clinicDropdownOpen && (
          <div className="asset-dropdown-menu dropdown-enter" style={{ width: 288 }}>
            <div className="asset-dropdown-header">
              <span>Unidades vinculadas</span>
              <button
                type="button"
                onClick={selectAllClinics}
                className="text-accent"
                style={{ fontSize: '0.72rem', fontWeight: 600 }}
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
                      className="asset-dropdown-item asset-dropdown-check"
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => toggleClinicSelection(asset.clinic_id)}
                      />
                      <div className="truncate flex-1">
                        <span className="font-medium text-primary">{name}</span>
                        {asset.region_group && (
                          <span className="text-muted text-xs" style={{ marginLeft: 4 }}>
                            · {asset.region_group}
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
                  style={{ justifyContent: 'flex-start', gap: 6 }}
                >
                  <Plus size={14} />
                  <span>Conectar Clínica por ID</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
