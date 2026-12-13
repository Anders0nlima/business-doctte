import React from 'react';
import { CalendarPlus, Phone, Mail, Send } from 'lucide-react';
import { formatCurrencyBRL } from '../../utils/multiClinicHelpers';

export default function InboxChatPane({
  selectedLead,
  messages = [],
  loadingMessages = false,
  getClinicName,
  onOpenSchedule,
  messageReply,
  onMessageReplyChange,
  onSendReply,
  sendingReply = false,
}) {
  if (!selectedLead) {
    return (
      <div
        style={{
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 24,
        }}
        className="text-xs text-muted"
      >
        Selecione uma conversa ao lado para visualizar os detalhes.
      </div>
    );
  }

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, backgroundColor: 'var(--bg-secondary)' }}>
      {/* Lead Header */}
      <div
        className="flex items-center justify-between gap-3"
        style={{
          minHeight: 58,
          padding: '10px 20px',
          backgroundColor: 'var(--bg-primary)',
          borderBottom: '1px solid var(--border-subtle)',
          flexShrink: 0,
        }}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div
            style={{
              width: 34,
              height: 34,
              borderRadius: '50%',
              backgroundColor: 'var(--bg-tertiary)',
              border: '1px solid var(--border-light)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 600,
              color: 'var(--text-primary)',
              fontSize: '0.75rem',
              flexShrink: 0,
            }}
          >
            {selectedLead.name?.charAt(0)?.toUpperCase() || 'L'}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-semibold text-primary truncate">{selectedLead.name}</span>
              <span className="badge badge-blue">{getClinicName(selectedLead.clinic_id)}</span>
            </div>
            <div className="text-muted flex items-center gap-3 flex-wrap" style={{ fontSize: '0.72rem', marginTop: 2 }}>
              <span className="flex items-center gap-1">
                <Phone size={12} /> {selectedLead.phone || 'Sem telefone'}
              </span>
              {selectedLead.email && (
                <span className="flex items-center gap-1 truncate">
                  <Mail size={12} /> {selectedLead.email}
                </span>
              )}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenSchedule}
          className="btn btn-primary btn-sm"
        >
          <CalendarPlus size={14} />
          <span>Agendar</span>
        </button>
      </div>

      {/* Inline Lead Metadata Strip (Zero Card-in-Card) */}
      <div
        className="flex items-center gap-6 flex-wrap"
        style={{
          padding: '8px 20px',
          backgroundColor: 'var(--bg-primary)',
          borderBottom: '1px solid var(--border-light)',
          fontSize: 'var(--font-size-xs)',
          flexShrink: 0,
        }}
      >
        <div>
          <span className="text-muted">Origem: </span>
          <span className="font-medium text-primary">{selectedLead.source || 'Não informada'}</span>
        </div>
        <div>
          <span className="text-muted">Valor estimado: </span>
          <span className="font-medium text-primary tabular-nums">
            {selectedLead.expected_value != null && Number(selectedLead.expected_value) > 0
              ? formatCurrencyBRL(selectedLead.expected_value)
              : '—'}
          </span>
        </div>
      </div>

      {/* Conversation Thread */}
      <div style={{ flex: 1, padding: 20, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {loadingMessages ? (
          <div className="text-xs text-muted" style={{ textAlign: 'center', padding: 20 }}>
            Carregando histórico da conversa...
          </div>
        ) : messages.length === 0 ? (
          <div style={{ padding: '24px 16px', textAlign: 'center' }}>
            <div className="text-xs text-muted">
              {selectedLead.conversationId
                ? 'Nenhuma mensagem registrada nesta conversa até o momento.'
                : 'Lead sem histórico de chat. Registre uma nota abaixo ou agende na unidade.'}
            </div>
            {selectedLead.preview && !selectedLead.conversationId && (
              <div className="text-secondary text-xs" style={{ marginTop: 8, whiteSpace: 'pre-line' }}>
                {selectedLead.preview}
              </div>
            )}
          </div>
        ) : (
          messages.map((msg) => {
            const isInbound = msg.sender_type === 'patient';
            const isSystem = msg.sender_type === 'system';

            if (isSystem) {
              return (
                <div key={msg.id} style={{ textAlign: 'center', margin: '4px 0' }}>
                  <span className="badge badge-neutral badge-tag">{msg.body}</span>
                </div>
              );
            }

            const senderLabel = msg.content_type === 'internal_note'
              ? `${msg.sender_name || 'Central Business'} · Nota interna`
              : msg.sender_name || (isInbound ? 'Paciente' : msg.sender_type === 'ai' ? 'Assistente IA' : 'Equipe');

            return (
              <div
                key={msg.id}
                style={{
                  display: 'flex',
                  justifyContent: isInbound ? 'flex-start' : 'flex-end',
                }}
              >
                <div
                  style={{
                    backgroundColor: isInbound
                      ? 'var(--bg-primary)'
                      : msg.content_type === 'internal_note'
                        ? 'var(--bg-tertiary)'
                        : 'var(--text-primary)',
                    color: isInbound || msg.content_type === 'internal_note'
                      ? 'var(--text-primary)'
                      : '#ffffff',
                    border: isInbound || msg.content_type === 'internal_note'
                      ? '1px solid var(--border-light)'
                      : 'none',
                    borderRadius: 'var(--radius-md)',
                    padding: '10px 12px',
                    maxWidth: 460,
                    fontSize: 'var(--font-size-xs)',
                    lineHeight: 1.45,
                  }}
                >
                  <div
                    style={{
                      fontSize: '0.6875rem',
                      opacity: isInbound || msg.content_type === 'internal_note' ? 0.72 : 0.85,
                      marginBottom: 4,
                      display: 'flex',
                      justifyContent: 'space-between',
                      gap: 12,
                    }}
                  >
                    <span>{senderLabel}</span>
                    <span className="tabular-nums">
                      {msg.created_at
                        ? new Date(msg.created_at).toLocaleString('pt-BR', {
                            day: '2-digit',
                            month: '2-digit',
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : ''}
                    </span>
                  </div>
                  <p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>
                    {msg.body || `[${msg.content_type}]`}
                  </p>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Reply Bar */}
      <form
        onSubmit={onSendReply}
        style={{
          padding: '12px 16px',
          backgroundColor: 'var(--bg-primary)',
          borderTop: '1px solid var(--border-light)',
          display: 'flex',
          alignItems: 'center',
          gap: 8,
        }}
      >
        <input
          type="text"
          className="input-premium"
          placeholder={
            selectedLead.conversationId
              ? 'Registrar nota interna para a equipe da clínica...'
              : 'Adicionar observação comercial no histórico...'
          }
          value={messageReply}
          onChange={(e) => onMessageReplyChange(e.target.value)}
          disabled={sendingReply}
          style={{ flex: 1 }}
        />
        <button
          type="submit"
          disabled={sendingReply || !messageReply.trim()}
          className="btn btn-primary"
          title="Registrar mensagem"
          aria-label="Registrar mensagem"
        >
          <Send size={14} />
        </button>
      </form>
    </div>
  );
}
