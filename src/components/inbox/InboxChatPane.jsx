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
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', backgroundColor: 'var(--bg-secondary)' }}>
      {/* Lead Header */}
      <div
        className="flex items-center justify-between"
        style={{
          height: 56,
          padding: '0 24px',
          backgroundColor: 'var(--bg-primary)',
          borderBottom: '1px solid var(--border-light)',
          flexShrink: 0,
        }}
      >
        <div className="flex items-center gap-3">
          <div
            style={{
              width: 32,
              height: 32,
              borderRadius: '50%',
              backgroundColor: 'var(--bg-tertiary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 700,
              color: 'var(--text-primary)',
              fontSize: '0.75rem',
            }}
          >
            {selectedLead.name?.charAt(0) || 'L'}
          </div>
          <div>
            <div className="text-xs font-bold text-primary flex items-center gap-2">
              <span>{selectedLead.name}</span>
              <span className="badge badge-blue">
                [{getClinicName(selectedLead.clinic_id)}]
              </span>
            </div>
            <div className="text-muted flex items-center gap-3" style={{ fontSize: '0.6875rem' }}>
              <span className="flex items-center gap-1">
                <Phone style={{ width: 12, height: 12 }} /> {selectedLead.phone || 'Sem telefone'}
              </span>
              {selectedLead.email && (
                <span className="flex items-center gap-1">
                  <Mail style={{ width: 12, height: 12 }} /> {selectedLead.email}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Fast Appointment Button */}
        <button
          type="button"
          onClick={onOpenSchedule}
          className="btn btn-primary"
        >
          <CalendarPlus style={{ width: 14, height: 14 }} />
          <span>Agendar na Unidade</span>
        </button>
      </div>

      {/* Conversation Flow Area */}
      <div style={{ flex: 1, padding: 24, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="card" style={{ padding: 16 }}>
          <div
            className="text-muted font-bold"
            style={{ fontSize: '0.625rem', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 8 }}
          >
            Informações de Captação
          </div>
          <div className="grid grid-cols-2 gap-4" style={{ fontSize: '0.75rem' }}>
            <div>
              <span className="text-muted">Origem:</span>{' '}
              <span className="font-semibold text-primary">{selectedLead.source || 'Não informada'}</span>
            </div>
            <div>
              <span className="text-muted">Valor Estimado:</span>{' '}
              <span className="font-semibold text-primary">
                {selectedLead.expected_value != null && Number(selectedLead.expected_value) > 0
                  ? formatCurrencyBRL(selectedLead.expected_value)
                  : 'Não informado'}
              </span>
            </div>
          </div>
        </div>

        {/* Real Conversation Thread */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {loadingMessages ? (
            <div className="text-xs text-muted" style={{ textAlign: 'center', padding: 16 }}>
              Carregando histórico da conversa...
            </div>
          ) : messages.length === 0 ? (
            <div className="card" style={{ padding: 16, textAlign: 'center' }}>
              <div className="text-xs text-muted">
                {selectedLead.conversationId
                  ? 'Nenhuma mensagem registrada nesta conversa até o momento.'
                  : 'Lead sem histórico de conversa de chat vinculado. Registre uma nota abaixo ou agende diretamente na unidade.'}
              </div>
              {selectedLead.preview && !selectedLead.conversationId && (
                <div className="text-secondary" style={{ fontSize: '0.75rem', marginTop: 8, whiteSpace: 'pre-line' }}>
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
                  <div key={msg.id} style={{ textAlign: 'center' }}>
                    <span className="badge badge-neutral" style={{ fontSize: '0.6875rem' }}>
                      {msg.body}
                    </span>
                  </div>
                );
              }

              const senderLabel = msg.content_type === 'internal_note'
                ? `${msg.sender_name || 'Central Business'} • Nota Interna`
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
                      padding: 12,
                      maxWidth: 460,
                      fontSize: '0.75rem',
                    }}
                  >
                    <div
                      style={{
                        fontSize: '0.625rem',
                        opacity: isInbound || msg.content_type === 'internal_note' ? 0.75 : 0.85,
                        marginBottom: 4,
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: 12,
                      }}
                    >
                      <span>{senderLabel}</span>
                      <span>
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
      </div>

      {/* Reply / Note Bar */}
      <form
        onSubmit={onSendReply}
        style={{
          padding: 16,
          backgroundColor: 'var(--bg-primary)',
          borderTop: '1px solid var(--border-light)',
          display: 'flex',
          alignItems: 'center',
          gap: 8,
        }}
      >
        <input
          type="text"
          placeholder={
            selectedLead.conversationId
              ? 'Registrar nota interna da central para a equipe da clínica...'
              : 'Adicionar observação comercial no histórico do lead...'
          }
          value={messageReply}
          onChange={(e) => onMessageReplyChange(e.target.value)}
          disabled={sendingReply}
          style={{
            flex: 1,
            fontSize: '0.75rem',
            padding: '8px 12px',
            border: '1px solid var(--border-light)',
            borderRadius: 'var(--radius-sm)',
            outline: 'none',
          }}
        />
        <button
          type="submit"
          disabled={sendingReply || !messageReply.trim()}
          className="btn btn-primary"
          style={{ padding: '8px 12px' }}
          title="Registrar Mensagem"
        >
          <Send style={{ width: 14, height: 14 }} />
        </button>
      </form>
    </div>
  );
}

