import React, { useState, useEffect } from 'react';
import { useBusinessAuth } from '../contexts/BusinessAuthContext';
import { multiClinicService } from '../services/multiClinicAnalyticsService';
import MemberPermissionsModal from '../components/settings/MemberPermissionsModal';
import LoadingSpinner from '../components/common/LoadingSpinner';
import { Settings2 } from 'lucide-react';
import './SettingsMembersPage.css';

function getMemberInitials(member) {
  const label = member?.display_name || member?.email || 'M';
  return String(label)
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0] || '')
    .join('')
    .toUpperCase() || 'M';
}

function BusinessMemberAvatar({ member }) {
  const [failed, setFailed] = useState(false);

  if (member?.avatar_url && !failed) {
    return (
      <div className="sm-avatar-wrap">
        <img
          src={member.avatar_url}
          alt={member.display_name || member.email || 'Membro'}
          className="sm-avatar-img"
          onError={() => setFailed(true)}
        />
      </div>
    );
  }

  return (
    <div className="sm-avatar-wrap sm-avatar-fallback">
      {getMemberInitials(member)}
    </div>
  );
}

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

  const handleSavePermissions = async (memberId, permissionsMap) => {
    const savedRows = await multiClinicService.saveMemberAssetPermissions(memberId, permissionsMap);
    setMembers((prev) =>
      prev.map((m) => {
        if (m.id !== memberId) return m;
        return {
          ...m,
          business_member_asset_permissions: savedRows,
        };
      })
    );
  };

  if (loading) return <LoadingSpinner message="Carregando equipe e permissões..." />;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-primary">
            Pessoas e Permissões do Negócio
          </h1>
          <p className="text-xs text-muted">
            Controle de acesso granular por clínica vinculada
          </p>
        </div>
      </div>

      <div className="card">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-xs font-bold text-primary" style={{ textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            Membros Corporativos ({members.length})
          </h3>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Membro</th>
                <th>Função Corporativa</th>
                <th>Escopo de Ativos</th>
                <th style={{ textAlign: 'right' }}>Permissões</th>
              </tr>
            </thead>
            <tbody>
              {members.length === 0 ? (
                <tr>
                  <td colSpan={4} style={{ padding: 24, textAlign: 'center' }} className="text-muted">
                    Nenhum membro cadastrado nesta organização.
                  </td>
                </tr>
              ) : (
                members.map((member) => (
                  <tr key={member.id}>
                    <td>
                      <div className="sm-member-cell">
                        <BusinessMemberAvatar member={member} />
                        <div>
                          <div className="sm-member-name-row">
                            <span className="font-semibold text-primary">
                              {member.display_name || member.email}
                            </span>
                            {member.doctte_id && (
                              <span className="sm-doctte-chip">{member.doctte_id}</span>
                            )}
                          </div>
                          <div className="text-muted" style={{ fontSize: '0.72rem' }}>
                            {member.email}
                            {member.specialty ? ` · ${member.specialty}` : ''}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span className="badge badge-neutral" style={{ textTransform: 'capitalize' }}>
                        {member.business_role?.replace('_', ' ')}
                      </span>
                    </td>
                    <td style={{ color: 'var(--text-secondary)' }}>
                      {member.has_all_clinics_access
                        ? 'Todas as Clínicas (Acesso Total)'
                        : 'Atribuição Granular por Ativo'}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <button
                        type="button"
                        onClick={() => setSelectedMemberForPerms(member)}
                        className="btn btn-ghost"
                        style={{ padding: '4px 8px', fontSize: '0.75rem', color: 'var(--accent-primary)' }}
                      >
                        <Settings2 style={{ width: 14, height: 14, marginRight: 4 }} />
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
