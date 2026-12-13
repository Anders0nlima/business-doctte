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
        width: 316,
        borderRight: '1px solid var(--border-light)',
        display: 'flex',
        flexDirection: 'column',
        flexShrink: 0,
      }}
    >
      <div style={{ padding: 12, borderBottom: '1px solid var(--border-subtle)' }}>
        <div className="search-input-wrap" style={{ minWidth: 0 }}>
          <Search size={14} className="search-input-icon" />
          <input
            type="search"
            placeholder="Buscar nome ou WhatsApp..."
            value={searchTerm}
            onChange={(e) => onSearchChange(e.target.value)}
            className="search-input-field"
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
              <button
                key={lead.id}
                type="button"
                onClick={() => onSelectLead(lead)}
                style={{
                  width: '100%',
                  textAlign: 'left',
                  padding: '12px 14px',
                  borderBottom: '1px solid var(--border-subtle)',
                  backgroundColor: isSelected ? 'var(--accent-bg)' : 'transparent',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 4,
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="truncate"
                    style={{
                      fontSize: 'var(--font-size-sm)',
                      fontWeight: isSelected ? 600 : 500,
                      color: isSelected ? 'var(--accent-primary)' : 'var(--text-primary)',
                    }}
                  >
                    {lead.name}
                  </span>
                  <span className="text-muted tabular-nums" style={{ fontSize: '0.6875rem', flexShrink: 0 }}>
                    {lead.created_at ? new Date(lead.created_at).toLocaleDateString('pt-BR') : 'Hoje'}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-muted truncate">
                    {clinicTag}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    {lead.unreadCount > 0 && (
                      <span className="badge badge-amber">
                        {lead.unreadCount}
                      </span>
                    )}
                    <span className="badge badge-neutral" style={{ textTransform: 'capitalize' }}>
                      {lead.stage || 'open'}
                    </span>
                  </div>
                </div>

                <p className="text-muted truncate" style={{ fontSize: '0.75rem' }}>
                  {lead.preview || lead.notes || 'Sem histórico registrado'}
                </p>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
