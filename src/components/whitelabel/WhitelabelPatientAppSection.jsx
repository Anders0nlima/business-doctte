import React, { useMemo, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { toast } from 'sonner';
import { buildPatientInviteLink, normalizePatientInviteCode } from '../../utils/brandingThemeHelpers';
import ToggleSwitch from '../common/ToggleSwitch';
import './WhitelabelPatientAppSection.css';

export default function WhitelabelPatientAppSection({
  draft,
  domains = [],
  onFieldChange,
}) {
  const [copiedField, setCopiedField] = useState(null);

  const activePatientOrigin = useMemo(() => {
    const customDomain = domains.find(
      (d) => d.app_scope === 'patient_app' && d.dns_status === 'active'
    );
    return customDomain ? `https://${customDomain.hostname}` : '';
  }, [domains]);

  const inviteCode = useMemo(
    () => normalizePatientInviteCode(draft.patient_invite_code || draft.short_name || ''),
    [draft.patient_invite_code, draft.short_name]
  );

  const inviteUrl = useMemo(
    () =>
      buildPatientInviteLink({
        inviteCode,
        patientAppOrigin: activePatientOrigin,
      }),
    [inviteCode, activePatientOrigin]
  );

  const handleCopy = async (value, field, successLabel) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      toast.success(successLabel);
      setTimeout(() => setCopiedField(null), 1800);
    } catch {
      toast.error('Não foi possível copiar para a área de transferência.');
    }
  };

  return (
    <div className="wl-patient-section">
      <div>
        <h3 className="text-md font-semibold text-primary">App do Paciente e convite</h3>
        <p className="text-xs text-muted">
          Código de convite da rede e regras de diretório no aplicativo do paciente.
        </p>
      </div>

      <div className="wl-patient-code-row">
        <div className="form-group" style={{ margin: 0, flex: 1 }}>
          <label htmlFor="wl-patient-invite-code">Código de convite da rede</label>
          <input
            id="wl-patient-invite-code"
            type="text"
            maxLength={24}
            placeholder="Ex: OFTALMOAQUI"
            style={{ fontFamily: 'monospace', fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase' }}
            value={draft.patient_invite_code || ''}
            onChange={(e) => onFieldChange('patient_invite_code', normalizePatientInviteCode(e.target.value))}
          />
        </div>

        <button
          type="button"
          className="btn btn-secondary"
          disabled={!inviteCode}
          onClick={() => handleCopy(inviteCode, 'code', 'Código de convite copiado!')}
        >
          {copiedField === 'code' ? <Check size={14} /> : <Copy size={14} />}
          <span>{copiedField === 'code' ? 'Copiado' : 'Copiar código'}</span>
        </button>
      </div>

      <div className="wl-patient-link-box">
        <label className="text-xs font-medium text-secondary">
          Link direto de acesso ({draft.short_name || draft.brand_name || 'rede'})
        </label>
        <div className="wl-patient-link-row">
          <code className="wl-patient-link-url">{inviteUrl}</code>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => handleCopy(inviteUrl, 'link', 'Link de convite copiado!')}
          >
            {copiedField === 'link' ? <Check size={14} /> : <Copy size={14} />}
            <span>{copiedField === 'link' ? 'Copiado' : 'Copiar link'}</span>
          </button>
        </div>
      </div>

      <div className="wl-toggles-flat">
        <label className="wl-toggle-row">
          <div>
            <div className="font-medium text-primary text-sm">Restringir busca médica às clínicas da rede</div>
            <div className="text-xs text-muted">
              Exibe apenas especialistas e unidades do seu portfólio enquanto o modo exclusivo estiver ativo.
            </div>
          </div>
          <ToggleSwitch
            checked={draft.patient_restrict_directory ?? true}
            onChange={(e) => onFieldChange('patient_restrict_directory', e.target.checked)}
            ariaLabel="Restringir busca médica às clínicas da rede"
          />
        </label>

        <label className="wl-toggle-row">
          <div>
            <div className="font-medium text-primary text-sm">Permitir alternar para o modo Doctte Saúde</div>
            <div className="text-xs text-muted">
              Permite que o paciente visualize também outras clínicas da rede geral no perfil.
            </div>
          </div>
          <ToggleSwitch
            checked={draft.patient_allow_mode_switch ?? true}
            onChange={(e) => onFieldChange('patient_allow_mode_switch', e.target.checked)}
            ariaLabel="Permitir alternar para o modo Doctte Saúde"
          />
        </label>
      </div>

      <div className="text-xs text-muted" style={{ lineHeight: 1.5 }}>
        Cada unidade pode imprimir a placa com QR Code em <strong>CRM Doctte &gt; Configurações &gt; Clínica &gt; App do Paciente</strong>.
      </div>
    </div>
  );
}
