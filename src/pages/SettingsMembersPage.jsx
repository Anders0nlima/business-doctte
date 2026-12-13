import React, { useState, useEffect, useMemo } from 'react';
import { useBusinessAuth } from '../contexts/BusinessAuthContext';
import { multiClinicService } from '../services/multiClinicAnalyticsService';
import MemberPermissionsModal from '../components/settings/MemberPermissionsModal';
import PageHeader from '../components/common/PageHeader';
import DataPanel from '../components/common/DataPanel';
import PageSkeleton from '../components/common/PageSkeleton';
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
  const [searchTerm, setSearchTerm] = useState('');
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

  const filteredMembers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return members;
    return members.filter(
      (m) =>
        String(m.display_name || '').toLowerCase().includes(q) ||
        String(m.email || '').toLowerCase().includes(q) ||
        String(m.doctte_id || '').toLowerCase().includes(q) ||
        String(m.specialty || '').toLowerCase().includes(q)
    );
  }, [members, searchTerm]);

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

  if (loading) return <PageSkeleton kpiCount={0} rowsCount={5} />;

  return (
    <div className="page-stack">
      <PageHeader
        title="Pessoas e Permissões"
        subtitle="Controle granular de acesso por clínica vinculada"
      />

      <DataPanel
        title="Membros corporativos"
        count={filteredMembers.length}
        searchValue={searchTerm}
        onSearchChange={setSearchTerm}
        searchPlaceholder="Buscar nome, e-mail ou ID..."
        enableSlashShortcut
      >
        <div style={{ overflowX: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Membro</th>
                <th>Função</th>
                <th>Escopo de ativos</th>
                <th style={{ textAlign: 'right' }}>Permissões</th>
              </tr>
            </thead>
            <tbody>
              {filteredMembers.length === 0 ? (
                <tr>
                  <td colSpan={4} style={{ padding: 28, textAlign: 'center' }} className="text-muted">
                    Nenhum membro encontrado nesta organização.
                  </td>
                </tr>
              ) : (
                filteredMembers.map((member) => (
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
                          <div className="text-muted text-xs">
                            {member.email}
                            {member.specialty ? ` · ${member.specialty}` : ''}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span className="badge badge-neutral badge-tag" style={{ textTransform: 'capitalize' }}>
                        {member.business_role?.replace('_', ' ')}
                      </span>
                    </td>
                    <td style={{ color: 'var(--text-secondary)' }}>
                      {member.has_all_clinics_access
                        ? 'Todas as clínicas'
                        : 'Granular por ativo'}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <button
                        type="button"
                        onClick={() => setSelectedMemberForPerms(member)}
                        className="btn btn-secondary btn-sm"
                      >
                        Gerenciar ativos
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </DataPanel>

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
