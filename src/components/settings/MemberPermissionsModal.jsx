import React, { useState, useEffect } from 'react';
import { X, Check, SlidersHorizontal } from 'lucide-react';
import { toast } from 'sonner';

function buildPermissionsMap(member, clinicAssets = []) {
  const map = {};
  (clinicAssets || []).forEach((asset) => {
    const existing = (member?.business_member_asset_permissions || []).find(
      (p) => p.clinic_id === asset.clinic_id
    );
    map[asset.clinic_id] = {
      can_view_financials: existing?.can_view_financials ?? false,
      can_view_clinical_kpis: existing?.can_view_clinical_kpis ?? true,
      can_manage_leads_inbox: existing?.can_manage_leads_inbox ?? true,
      can_manage_marketing: existing?.can_manage_marketing ?? false,
      can_singlesignon_to_clinic:
        existing?.can_singlesignon_to_clinic ?? existing?.can_SingleSignOn_to_clinic ?? false,
    };
  });
  return map;
}

export default function MemberPermissionsModal({ member, clinicAssets = [], isOpen, onClose, onSave }) {
  const [selectedClinicId, setSelectedClinicId] = useState(
    clinicAssets[0]?.clinic_id || null
  );
  const [saving, setSaving] = useState(false);

  // Map clinic_id -> permissions object
  const [permissionsMap, setPermissionsMap] = useState(() => buildPermissionsMap(member, clinicAssets));

  useEffect(() => {
    setSelectedClinicId((prev) => prev || clinicAssets[0]?.clinic_id || null);
    setPermissionsMap(buildPermissionsMap(member, clinicAssets));
  }, [member, clinicAssets]);

  if (!isOpen || !member) return null;

  const currentPermissions = permissionsMap[selectedClinicId] || {
    can_view_financials: false,
    can_view_clinical_kpis: true,
    can_manage_leads_inbox: true,
    can_manage_marketing: false,
    can_singlesignon_to_clinic: false,
  };

  const handleToggle = (permKey) => {
    if (!selectedClinicId) return;
    setPermissionsMap((prev) => ({
      ...prev,
      [selectedClinicId]: {
        ...prev[selectedClinicId],
        [permKey]: !prev[selectedClinicId]?.[permKey],
      },
    }));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      if (onSave) {
        await onSave(member.id, permissionsMap);
      }
      toast.success(`Permissões atualizadas para ${member.display_name || member.email}`);
      onClose();
    } catch (err) {
      toast.error(err?.message || 'Erro ao salvar permissões no banco de dados.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-overlay">
      <div className="modal-box" style={{ maxWidth: 760, height: 520, display: 'flex', flexDirection: 'column' }}>
        {/* Modal Header */}
        <div className="modal-header">
          <div>
            <h2>
              Atribuir Ativos e Permissões — {member.display_name || member.email}
            </h2>
            <p className="text-muted" style={{ fontSize: '0.6875rem' }}>
              Papel no Negócio: <span className="font-semibold text-secondary" style={{ textTransform: 'capitalize' }}>{member.business_role?.replace('_', ' ')}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="modal-close"
          >
            <X style={{ width: 16, height: 16 }} />
          </button>
        </div>

        {/* 2-Column Meta Business Layout */}
        <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
          {/* Column 1: Clinic Assets List */}
          <div
            style={{
              width: 250,
              borderRight: '1px solid var(--border-light)',
              backgroundColor: 'var(--bg-secondary)',
              overflowY: 'auto',
              padding: 12,
              display: 'flex',
              flexDirection: 'column',
              gap: 4,
            }}
          >
            <div
              className="text-muted font-bold"
              style={{ fontSize: '0.625rem', textTransform: 'uppercase', letterSpacing: '0.05em', padding: '0 8px 4px' }}
            >
              Ativos / Clínicas ({clinicAssets.length})
            </div>
            {clinicAssets.map((asset) => {
              const isSelected = selectedClinicId === asset.clinic_id;
              const name = asset.alias_name || asset.clinic?.name || 'Clínica';
              return (
                <button
                  key={asset.id}
                  type="button"
                  onClick={() => setSelectedClinicId(asset.clinic_id)}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '8px 12px',
                    borderRadius: 'var(--radius-sm)',
                    textAlign: 'left',
                    backgroundColor: isSelected ? 'var(--bg-primary)' : 'transparent',
                    border: isSelected ? '1px solid var(--border-light)' : '1px solid transparent',
                    boxShadow: isSelected ? 'var(--shadow-sm)' : 'none',
                    fontWeight: isSelected ? 600 : 500,
                    color: isSelected ? 'var(--text-primary)' : 'var(--text-secondary)',
                  }}
                >
                  <div className="truncate">
                    <div style={{ fontSize: '0.75rem' }}>{name}</div>
                    <div className="text-muted" style={{ fontSize: '0.625rem', fontWeight: 400 }}>
                      {asset.region_group || 'Sem Região'}
                    </div>
                  </div>
                  {isSelected && <Check style={{ width: 14, height: 14, color: 'var(--text-primary)', flexShrink: 0 }} />}
                </button>
              );
            })}
          </div>

          {/* Column 2: Granular Permissions Toggles */}
          <div style={{ flex: 1, overflowY: 'auto', padding: 24, display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ borderBottom: '1px solid var(--border-light)', paddingBottom: 12 }}>
              <h4 className="font-bold text-primary flex items-center gap-2" style={{ fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                <SlidersHorizontal style={{ width: 14, height: 14 }} />
                Permissões no Ativo Selecionado
              </h4>
              <p className="text-muted text-xs" style={{ marginTop: 2 }}>
                Defina o nível de acesso que este membro terá nesta unidade específica.
              </p>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <label
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 12,
                  padding: 12,
                  border: '1px solid var(--border-light)',
                  borderRadius: 'var(--radius-sm)',
                  cursor: 'pointer',
                  backgroundColor: 'var(--bg-primary)',
                }}
              >
                <input
                  type="checkbox"
                  checked={currentPermissions.can_view_financials}
                  onChange={() => handleToggle('can_view_financials')}
                  style={{ marginTop: 2 }}
                />
                <div>
                  <div className="font-semibold text-primary" style={{ fontSize: '0.75rem' }}>
                    Visualizar Dados Financeiros (DRE, Faturamento e Caixa)
                  </div>
                  <div className="text-muted" style={{ fontSize: '0.6875rem' }}>
                    Permite ver transações bancárias, receita bruta/líquida e despesas da clínica.
                  </div>
                </div>
              </label>

              <label
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 12,
                  padding: 12,
                  border: '1px solid var(--border-light)',
                  borderRadius: 'var(--radius-sm)',
                  cursor: 'pointer',
                  backgroundColor: 'var(--bg-primary)',
                }}
              >
                <input
                  type="checkbox"
                  checked={currentPermissions.can_view_clinical_kpis}
                  onChange={() => handleToggle('can_view_clinical_kpis')}
                  style={{ marginTop: 2 }}
                />
                <div>
                  <div className="font-semibold text-primary" style={{ fontSize: '0.75rem' }}>
                    Visualizar KPIs Clínicos & Ocupação
                  </div>
                  <div className="text-muted" style={{ fontSize: '0.6875rem' }}>
                    Acesso a taxas de comparecimento, no-show, tempo de espera na fila e produtividade médica.
                  </div>
                </div>
              </label>

              <label
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 12,
                  padding: 12,
                  border: '1px solid var(--border-light)',
                  borderRadius: 'var(--radius-sm)',
                  cursor: 'pointer',
                  backgroundColor: 'var(--bg-primary)',
                }}
              >
                <input
                  type="checkbox"
                  checked={currentPermissions.can_manage_leads_inbox}
                  onChange={() => handleToggle('can_manage_leads_inbox')}
                  style={{ marginTop: 2 }}
                />
                <div>
                  <div className="font-semibold text-primary" style={{ fontSize: '0.75rem' }}>
                    Central de Atendimento & Agendamento Omnichannel
                  </div>
                  <div className="text-muted" style={{ fontSize: '0.6875rem' }}>
                    Permite atender conversas de WhatsApp, gerenciar Leads e agendar consultas diretamente.
                  </div>
                </div>
              </label>

              <label
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 12,
                  padding: 12,
                  border: '1px solid var(--border-light)',
                  borderRadius: 'var(--radius-sm)',
                  cursor: 'pointer',
                  backgroundColor: 'var(--bg-primary)',
                }}
              >
                <input
                  type="checkbox"
                  checked={currentPermissions.can_manage_marketing}
                  onChange={() => handleToggle('can_manage_marketing')}
                  style={{ marginTop: 2 }}
                />
                <div>
                  <div className="font-semibold text-primary" style={{ fontSize: '0.75rem' }}>
                    Gerenciar Marketing, Pixels e Conversões CAPI
                  </div>
                  <div className="text-muted" style={{ fontSize: '0.6875rem' }}>
                    Controle de orçamentos, disparo de eventos offline da Meta e atribuição de campanhas.
                  </div>
                </div>
              </label>

              <label
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 12,
                  padding: 12,
                  border: '1px solid var(--border-light)',
                  borderRadius: 'var(--radius-sm)',
                  cursor: 'pointer',
                  backgroundColor: 'var(--bg-primary)',
                }}
              >
                <input
                  type="checkbox"
                  checked={currentPermissions.can_singlesignon_to_clinic}
                  onChange={() => handleToggle('can_singlesignon_to_clinic')}
                  style={{ marginTop: 2 }}
                />
                <div>
                  <div className="font-semibold text-primary" style={{ fontSize: '0.75rem' }}>
                    Acesso Direto ao CRM Doctte (Single Sign-On)
                  </div>
                  <div className="text-muted" style={{ fontSize: '0.6875rem' }}>
                    Permite saltar para o CRM individual da unidade já logado com permissão operacional.
                  </div>
                </div>
              </label>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="modal-footer">
          <button
            type="button"
            onClick={onClose}
            className="btn btn-secondary"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="btn btn-primary"
          >
            {saving ? 'Salvando...' : 'Salvar Permissões'}
          </button>
        </div>
      </div>
    </div>
  );
}
