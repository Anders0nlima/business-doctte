import React, { useState, useEffect } from 'react';
import { useBusinessAuth } from '../contexts/BusinessAuthContext';
import { multiClinicService } from '../services/multiClinicAnalyticsService';
import MemberPermissionsModal from '../components/settings/MemberPermissionsModal';
import LoadingSpinner from '../components/common/LoadingSpinner';
import { Users, Shield, Plus, Settings2, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';

export default function SettingsMembersPage() {
  const { currentOrg, connectedClinics } = useBusinessAuth();

  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedMemberForPerms, setSelectedMemberForPerms] = useState(null);

  const loadMembers = async () => {
    if (!currentOrg?.id) return;
    setLoading(true);
    const data = await multiClinicService.getBusinessMembers(currentOrg.id);
    setMembers(data);
    setLoading(false);
  };

  useEffect(() => {
    loadMembers();
  }, [currentOrg?.id]);

  const handleSavePermissions = (memberId, permissionsMap) => {
    // Atualiza estado local
    setMembers((prev) =>
      prev.map((m) => {
        if (m.id !== memberId) return m;
        return {
          ...m,
          permissionsMap,
        };
      })
    );
  };

  if (loading) return <LoadingSpinner message="Carregando equipe e permissões..." />;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Pessoas e Permissões do Negócio
          </h1>
          <p className="text-xs text-slate-500">
            Controle de acesso granular por clínica vinculada (Estilo Meta Business Suite)
          </p>
        </div>
      </div>

      {/* Members List Table */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
            Membros Corporativos ({members.length})
          </h3>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 uppercase tracking-wider text-[10px]">
                <th className="py-2 px-3 font-semibold">Nome / E-mail</th>
                <th className="py-2 px-3 font-semibold">Função Corporativa</th>
                <th className="py-2 px-3 font-semibold">Escopo de Ativos</th>
                <th className="py-2 px-3 font-semibold text-right">Permissões</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {members.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-4 text-center text-slate-400">
                    Nenhum membro cadastrado nesta organização.
                  </td>
                </tr>
              ) : (
                members.map((member) => (
                  <tr key={member.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3 px-3">
                      <div className="font-semibold text-slate-900">
                        {member.display_name || member.email}
                      </div>
                      <div className="text-[10px] text-slate-400">{member.email}</div>
                    </td>
                    <td className="py-3 px-3">
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-700 capitalize">
                        {member.business_role?.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-slate-600">
                      {member.has_all_clinics_access
                        ? 'Todas as Clínicas (Acesso Total)'
                        : 'Atribuição Granular por Ativo'}
                    </td>
                    <td className="py-3 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedMemberForPerms(member)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-800 hover:underline"
                      >
                        <Settings2 className="w-3.5 h-3.5" />
                        <span>Gerenciar Ativos</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 2-Column Permissions Assignment Modal */}
      <MemberPermissionsModal
        member={selectedMemberForPerms}
        clinicAssets={connectedClinics}
        isOpen={Boolean(selectedMemberForPerms)}
        onClose={() => setSelectedMemberForPerms(null)}
        onSave={handleSavePermissions}
      />
    </div>
  );
}
