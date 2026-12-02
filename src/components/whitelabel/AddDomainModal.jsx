import React, { useState } from 'react';
import { Globe, X } from 'lucide-react';
import { validateCustomHostname } from '../../utils/brandingThemeHelpers';
import './AddDomainModal.css';

const SCOPE_OPTIONS = [
  { value: 'crm', label: 'CRM & Portais do Paciente (ex: crm.suamarca.com.br)' },
  { value: 'patient_app', label: 'App do Paciente (ex: app.suamarca.com.br)' },
  { value: 'business', label: 'Painel Business Holding (ex: gestao.suamarca.com.br)' },
  { value: 'booking_portal', label: 'Portal de Agendamento (ex: agendar.suamarca.com.br)' },
];

export default function AddDomainModal({ isOpen, onClose, onAdd }) {
  const [hostname, setHostname] = useState('');
  const [appScope, setAppScope] = useState('crm');
  const [isPrimary, setIsPrimary] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    const check = validateCustomHostname(hostname);
    if (!check.valid) {
      setErrorMsg(check.error);
      return;
    }

    setErrorMsg('');
    setSubmitting(true);
    const created = await onAdd({
      hostname: check.hostname,
      appScope,
      isPrimary,
    });
    setSubmitting(false);

    if (created) {
      setHostname('');
      setAppScope('crm');
      setIsPrimary(true);
      onClose();
    }
  };

  return (
    <div className="modal-overlay">
      <div className="modal-box" style={{ maxWidth: 480 }}>
        <div className="modal-header">
          <div className="flex items-center gap-2">
            <Globe style={{ width: 17, height: 17, color: 'var(--text-secondary)' }} strokeWidth={1.75} />
            <h2>Adicionar Domínio Customizado</h2>
          </div>
          <button type="button" className="modal-close" onClick={onClose}>
            <X style={{ width: 16, height: 16 }} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            <div className="wl-domain-modal-hint">
              Recomendamos utilizar um subdomínio dedicado (como <strong>crm.suamarca.com.br</strong> para operação
              e <strong>gestao.suamarca.com.br</strong> para a holding) apontado via CNAME.
            </div>

            <div className="form-group">
              <label>Subdomínio / Hostname *</label>
              <input
                type="text"
                required
                placeholder="crm.suaclinica.com.br"
                value={hostname}
                onChange={(e) => {
                  setHostname(e.target.value);
                  if (errorMsg) setErrorMsg('');
                }}
                style={{ fontFamily: 'monospace' }}
              />
              {errorMsg && (
                <span className="text-danger text-xs" style={{ marginTop: 4 }}>
                  {errorMsg}
                </span>
              )}
            </div>

            <div className="form-group">
              <label>Aplicação de Destino</label>
              <select value={appScope} onChange={(e) => setAppScope(e.target.value)}>
                {SCOPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>

            <label className="flex items-center gap-2 text-xs text-secondary" style={{ cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={isPrimary}
                onChange={(e) => setIsPrimary(e.target.checked)}
              />
              <span>Definir como domínio principal deste escopo (usado em links de WhatsApp e e-mails)</span>
            </label>
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Registrando...' : 'Registrar Domínio'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
