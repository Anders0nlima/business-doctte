import React from 'react';
import { Search } from 'lucide-react';

export default function InboxLeadList({
  leads = [],
  selectedLead,
  onSelectLead,
  searchTerm,
  onSearchChange,
  getClinicName,
}) {
  return (
    <div
      style={{
        width: 320,
        borderRight: '1px solid var(--border-light)',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <div style={{ padding: 12, borderBottom: '1px solid var(--border-light)' }}>
        <div className="relative">
          <Search
            style={{
              width: 14,
              height: 14,
              color: 'var(--text-muted)',
              position: 'absolute',
              left: 10,
              top: 10,
            }}
          />
          <input
            type="text"
            placeholder="Buscar por nome ou WhatsApp..."
            value={searchTerm}
            onChange={(e) => onSearchChange(e.target.value)}
            style={{
              width: '100%',
              fontSize: '0.75rem',
              padding: '7px 12px 7px 32px',
              border: '1px solid var(--border-light)',
              borderRadius: 'var(--radius-sm)',
              backgroundColor: 'var(--bg-secondary)',
              outline: 'none',
            }}
          />
        </div>
      </div>

      <div style={{ flex: 1, overflowY: 'auto' }}>
        {leads.length === 0 ? (
          <div style={{ padding: 24, textAlign: 'center' }} className="text-xs text-muted">
            Nenhum lead ou conversa encontrada.
          </div>
        ) : (
          leads.map((lead) => {
            const isSelected = selectedLead?.id === lead.id;
            const clinicTag = getClinicName(lead.clinic_id);
            return (
              <div
                key={lead.id}
                onClick={() => onSelectLead(lead)}
                style={{
                  padding: 12,
                  cursor: 'pointer',
                  borderBottom: '1px solid var(--border-subtle)',
                  backgroundColor: isSelected ? 'var(--bg-tertiary)' : 'transparent',
                  borderLeft: isSelected ? '3px solid var(--accent-primary)' : '3px solid transparent',
                  transition: 'background-color var(--transition-fast)',
                }}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="font-semibold text-primary truncate">
                    {lead.name}
                  </span>
                  <span className="text-muted" style={{ fontSize: '0.625rem', fontFamily: 'monospace' }}>
                    {lead.created_at ? new Date(lead.created_at).toLocaleDateString('pt-BR') : 'Hoje'}
                  </span>
                </div>

                <div className="flex items-center gap-1 mb-1">
                  <span className="badge badge-blue">
                    {clinicTag}
                  </span>
                  <span className="badge badge-neutral" style={{ textTransform: 'capitalize' }}>
                    {lead.stage || 'open'}
                  </span>
                  {lead.unreadCount > 0 && (
                    <span className="badge badge-amber">
                      {lead.unreadCount} nova{lead.unreadCount > 1 ? 's' : ''}
                    </span>
                  )}
                </div>

                <p className="text-muted truncate" style={{ fontSize: '0.6875rem' }}>
                  {lead.preview || lead.notes || 'Sem histórico de mensagens registrado'}
                </p>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

