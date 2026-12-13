import React, { useState } from 'react';
import { X } from 'lucide-react';
import { validateCustomHostname } from '../../utils/brandingThemeHelpers';
import { useModalEscape } from '../../hooks/useModalEscape';
import SelectDropdown from '../common/SelectDropdown';
import ToggleSwitch from '../common/ToggleSwitch';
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

  useModalEscape(isOpen, onClose);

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
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-box"
        style={{ maxWidth: 480 }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Adicionar domínio customizado"
      >
        <div className="modal-header">
          <div>
            <h2>Adicionar domínio customizado</h2>
            <p className="text-xs text-muted" style={{ marginTop: 2 }}>
              Use um subdomínio dedicado apontado via CNAME (ex: crm.suamarca.com.br).
            </p>
          </div>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Fechar modal">
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body">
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
              <label>Aplicação de destino</label>
              <SelectDropdown
                value={appScope}
                onChange={setAppScope}
                ariaLabel="Aplicação de destino"
                options={SCOPE_OPTIONS}
              />
            </div>

            <label className="wl-domain-check">
              <ToggleSwitch
                size="sm"
                checked={isPrimary}
                onChange={(e) => setIsPrimary(e.target.checked)}
                ariaLabel="Definir como domínio principal deste escopo"
              />
              <span>Definir como domínio principal deste escopo</span>
            </label>
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Registrando...' : 'Registrar domínio'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
