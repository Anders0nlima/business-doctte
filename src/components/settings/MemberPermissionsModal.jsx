import React, { useState } from 'react';
import { X, Shield, Building, Check, SlidersHorizontal } from 'lucide-react';
import { toast } from 'sonner';

export default function MemberPermissionsModal({ member, clinicAssets = [], isOpen, onClose, onSave }) {
  const [selectedClinicId, setSelectedClinicId] = useState(
    clinicAssets[0]?.clinic_id || null
  );

  // Map clinic_id -> permissions object
  const [permissionsMap, setPermissionsMap] = useState(() => {
    const map = {};
    clinicAssets.forEach((asset) => {
      const existing = (member?.business_member_asset_permissions || []).find(
        (p) => p.clinic_id === asset.clinic_id
      );
      map[asset.clinic_id] = {
        can_view_financials: existing?.can_view_financials ?? false,
        can_view_clinical_kpis: existing?.can_view_clinical_kpis ?? true,
        can_manage_leads_inbox: existing?.can_manage_leads_inbox ?? true,
        can_manage_marketing: existing?.can_manage_marketing ?? false,
        can_SingleSignOn_to_clinic: existing?.can_SingleSignOn_to_clinic ?? false,
      };
    });
    return map;
  });

  if (!isOpen || !member) return null;

  const currentPermissions = permissionsMap[selectedClinicId] || {
    can_view_financials: false,
    can_view_clinical_kpis: true,
    can_manage_leads_inbox: true,
    can_manage_marketing: false,
    can_SingleSignOn_to_clinic: false,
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

  const handleSave = () => {
    if (onSave) {
      onSave(member.id, permissionsMap);
    }
    toast.success(`Permissões atualizadas para ${member.display_name || member.email}`);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-lg w-full max-w-3xl shadow-sm overflow-hidden flex flex-col h-[520px]">
        {/* Modal Header */}
        <div className="h-14 px-6 border-b border-slate-200 flex items-center justify-between shrink-0">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Atribuir Ativos e Permissões — {member.display_name || member.email}
            </h3>
            <p className="text-[11px] text-slate-500">
              Papel no Negócio: <span className="font-semibold text-slate-700 capitalize">{member.business_role?.replace('_', ' ')}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 p-1 rounded"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 2-Column Meta Business Layout */}
        <div className="flex-1 flex overflow-hidden">
          {/* Column 1: Clinic Assets List */}
          <div className="w-64 border-r border-slate-200 bg-slate-50 overflow-y-auto p-3 space-y-1">
            <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider px-2 pb-1">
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
                  className={`w-full flex items-center justify-between px-3 py-2 text-xs rounded text-left transition-colors ${
                    isSelected
                      ? 'bg-white font-semibold text-slate-900 border border-slate-200 shadow-sm'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <div className="truncate">
                    <div>{name}</div>
                    <div className="text-[10px] text-slate-400 font-normal">
                      {asset.region_group || 'Sem Região'}
                    </div>
                  </div>
                  {isSelected && <Check className="w-3.5 h-3.5 text-slate-900 shrink-0" />}
                </button>
              );
            })}
          </div>

          {/* Column 2: Granular Permissions Toggles */}
          <div className="flex-1 overflow-y-auto p-6 space-y-4">
            <div className="border-b border-slate-200 pb-3">
              <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                <SlidersHorizontal className="w-3.5 h-3.5" />
                Permissões no Ativo Selecionado
              </h4>
              <p className="text-xs text-slate-500 mt-0.5">
                Defina o nível de acesso que este membro terá nesta unidade específica.
              </p>
            </div>

            <div className="space-y-3">
              <label className="flex items-start gap-3 p-3 border border-slate-200 rounded hover:bg-slate-50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={currentPermissions.can_view_financials}
                  onChange={() => handleToggle('can_view_financials')}
                  className="mt-0.5 rounded border-slate-300 text-slate-900 focus:ring-0"
                />
                <div>
                  <div className="text-xs font-semibold text-slate-800">
                    Visualizar Dados Financeiros (DRE, Faturamento e Caixa)
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Permite ver transações bancárias, receita bruta/líquida e despesas da clínica.
                  </div>
                </div>
              </label>

              <label className="flex items-start gap-3 p-3 border border-slate-200 rounded hover:bg-slate-50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={currentPermissions.can_view_clinical_kpis}
                  onChange={() => handleToggle('can_view_clinical_kpis')}
                  className="mt-0.5 rounded border-slate-300 text-slate-900 focus:ring-0"
                />
                <div>
                  <div className="text-xs font-semibold text-slate-800">
                    Visualizar KPIs Clínicos & Ocupação
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Acesso a taxas de comparecimento, no-show, tempo de espera na fila e produtividade médica.
                  </div>
                </div>
              </label>

              <label className="flex items-start gap-3 p-3 border border-slate-200 rounded hover:bg-slate-50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={currentPermissions.can_manage_leads_inbox}
                  onChange={() => handleToggle('can_manage_leads_inbox')}
                  className="mt-0.5 rounded border-slate-300 text-slate-900 focus:ring-0"
                />
                <div>
                  <div className="text-xs font-semibold text-slate-800">
                    Central de Atendimento & Agendamento Omnichannel
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Permite atender conversas de WhatsApp, gerenciar Leads e agendar consultas diretamente.
                  </div>
                </div>
              </label>

              <label className="flex items-start gap-3 p-3 border border-slate-200 rounded hover:bg-slate-50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={currentPermissions.can_manage_marketing}
                  onChange={() => handleToggle('can_manage_marketing')}
                  className="mt-0.5 rounded border-slate-300 text-slate-900 focus:ring-0"
                />
                <div>
                  <div className="text-xs font-semibold text-slate-800">
                    Gerenciar Marketing, Pixels e Conversões CAPI
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Controle de orçamentos, disparo de eventos offline da Meta e atribuição de campanhas.
                  </div>
                </div>
              </label>

              <label className="flex items-start gap-3 p-3 border border-slate-200 rounded hover:bg-slate-50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={currentPermissions.can_SingleSignOn_to_clinic}
                  onChange={() => handleToggle('can_SingleSignOn_to_clinic')}
                  className="mt-0.5 rounded border-slate-300 text-slate-900 focus:ring-0"
                />
                <div>
                  <div className="text-xs font-semibold text-slate-800">
                    Acesso Direto ao CRM Doctte (Single Sign-On)
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Permite saltar para o CRM individual da unidade já logado com permissão operacional.
                  </div>
                </div>
              </label>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="h-14 px-6 border-t border-slate-200 flex items-center justify-end gap-2 shrink-0 bg-white">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded hover:bg-slate-50 transition-colors"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="px-4 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded hover:bg-slate-800 transition-colors"
          >
            Salvar Permissões
          </button>
        </div>
      </div>
    </div>
  );
}
