import React, { useState, useEffect } from 'react';
import { X, Check } from 'lucide-react';
import { useModalEscape } from '../../hooks/useModalEscape';
import ToggleSwitch from '../common/ToggleSwitch';
import { toast } from 'sonner';

const PERMISSION_ITEMS = [
  {
    key: 'can_view_financials',
    title: 'Dados financeiros (DRE, faturamento e caixa)',
    desc: 'Transações, receita bruta/líquida e despesas da clínica.',
  },
  {
    key: 'can_view_clinical_kpis',
    title: 'KPIs clínicos e ocupação',
    desc: 'Comparecimento, no-show, fila e produtividade médica.',
  },
  {
    key: 'can_manage_leads_inbox',
    title: 'Atendimento e agendamento omnichannel',
    desc: 'Conversas de WhatsApp, leads e agendamentos.',
  },
  {
    key: 'can_manage_marketing',
    title: 'Marketing, pixels e conversões CAPI',
    desc: 'Orçamentos, eventos offline Meta e atribuição.',
  },
  {
    key: 'can_singlesignon_to_clinic',
    title: 'Acesso direto ao CRM (Single Sign-On)',
    desc: 'Saltar para o CRM da unidade com permissão operacional.',
  },
];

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
  const [permissionsMap, setPermissionsMap] = useState(() => buildPermissionsMap(member, clinicAssets));

  useModalEscape(Boolean(isOpen && member), onClose);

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
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-box"
        style={{ maxWidth: 740, height: 500, display: 'flex', flexDirection: 'column' }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={`Permissões de ${member.display_name || member.email}`}
      >
        <div className="modal-header">
          <div>
            <h2>Permissões — {member.display_name || member.email}</h2>
            <p className="text-muted text-xs" style={{ marginTop: 2 }}>
              Função:{' '}
              <span className="font-medium text-secondary" style={{ textTransform: 'capitalize' }}>
                {member.business_role?.replace('_', ' ')}
              </span>
            </p>
          </div>
          <button type="button" onClick={onClose} className="modal-close" aria-label="Fechar modal">
            <X size={16} />
          </button>
        </div>

        <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
          <div
            style={{
              width: 240,
              borderRight: '1px solid var(--border-light)',
              backgroundColor: 'var(--bg-secondary)',
              overflowY: 'auto',
              padding: 12,
              display: 'flex',
              flexDirection: 'column',
              gap: 2,
            }}
          >
            <div className="text-muted font-semibold" style={{ fontSize: '0.6875rem', padding: '0 8px 6px' }}>
              Clínicas ({clinicAssets.length})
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
                    padding: '8px 10px',
                    borderRadius: 'var(--radius-sm)',
                    textAlign: 'left',
                    backgroundColor: isSelected ? 'var(--bg-primary)' : 'transparent',
                    boxShadow: isSelected ? 'var(--shadow-sm)' : 'none',
                    fontWeight: isSelected ? 600 : 500,
                    color: isSelected ? 'var(--text-primary)' : 'var(--text-secondary)',
                  }}
                >
                  <div className="truncate">
                    <div className="text-xs">{name}</div>
                    <div className="text-muted" style={{ fontSize: '0.6875rem', fontWeight: 400 }}>
                      {asset.region_group || 'Sem região'}
                    </div>
                  </div>
                  {isSelected && <Check size={14} color="var(--accent-primary)" style={{ flexShrink: 0 }} />}
                </button>
              );
            })}
          </div>

          <div style={{ flex: 1, overflowY: 'auto', padding: '16px 24px', display: 'flex', flexDirection: 'column' }}>
            <div style={{ borderBottom: '1px solid var(--border-subtle)', paddingBottom: 10, marginBottom: 4 }}>
              <h4 className="font-semibold text-primary" style={{ fontSize: 'var(--font-size-sm)' }}>
                Permissões na unidade selecionada
              </h4>
            </div>

            {PERMISSION_ITEMS.map((item, idx) => (
              <label
                key={item.key}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  padding: '12px 0',
                  borderBottom: idx === PERMISSION_ITEMS.length - 1 ? 'none' : '1px solid var(--border-subtle)',
                  cursor: 'pointer',
                }}
              >
                <div>
                  <div className="font-medium text-primary text-xs">{item.title}</div>
                  <div className="text-muted" style={{ fontSize: '0.72rem', marginTop: 2 }}>
                    {item.desc}
                  </div>
                </div>
                <ToggleSwitch
                  checked={Boolean(currentPermissions[item.key])}
                  onChange={() => handleToggle(item.key)}
                  ariaLabel={item.title}
                />
              </label>
            ))}
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" onClick={onClose} className="btn btn-secondary">
            Cancelar
          </button>
          <button type="button" onClick={handleSave} disabled={saving} className="btn btn-primary">
            {saving ? 'Salvando...' : 'Salvar permissões'}
          </button>
        </div>
      </div>
    </div>
  );
}
