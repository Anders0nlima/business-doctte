import React, { useMemo, useState } from 'react';
import { Check, Copy, Info, Link2, Shield, SlidersHorizontal } from 'lucide-react';
import { toast } from 'sonner';
import { buildPatientInviteLink, normalizePatientInviteCode } from '../../utils/brandingThemeHelpers';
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
        <h3 className="text-lg font-semibold text-primary">App do Paciente &amp; Convite White-Label</h3>
        <p className="text-xs text-muted">
          Defina o código de convite da rede e como o aplicativo do paciente se comporta ao entrar pelo seu link ou QR Code.
        </p>
      </div>

      {/* Código e Link de Convite */}
      <div className="wl-patient-invite-card">
        <div className="wl-patient-code-row">
          <div className="form-group" style={{ margin: 0, flex: 1 }}>
            <label htmlFor="wl-patient-invite-code">Código de Convite da Clínica / Rede</label>
            <input
              id="wl-patient-invite-code"
              type="text"
              maxLength={24}
              placeholder="Ex: OFTALMOAQUI"
              style={{ fontFamily: 'monospace', fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase' }}
              value={draft.patient_invite_code || ''}
              onChange={(e) => onFieldChange('patient_invite_code', normalizePatientInviteCode(e.target.value))}
            />
            <span className="text-xs text-muted" style={{ marginTop: 4, display: 'block' }}>
              Letras, números, traço ou sublinhado (até 24 caracteres). Pacientes também podem digitar este código no aplicativo.
            </span>
          </div>

          <button
            type="button"
            className="btn btn-secondary"
            disabled={!inviteCode}
            onClick={() => handleCopy(inviteCode, 'code', 'Código de convite copiado!')}
          >
            {copiedField === 'code' ? <Check size={14} strokeWidth={1.75} /> : <Copy size={14} strokeWidth={1.75} />}
            <span>{copiedField === 'code' ? 'Copiado' : 'Copiar Código'}</span>
          </button>
        </div>

        <div className="wl-patient-link-box">
          <div className="wl-patient-link-label">
            <Link2 size={14} strokeWidth={1.75} />
            <span>Link direto de acesso com identidade {draft.short_name || draft.brand_name || 'da clínica'}</span>
          </div>
          <div className="wl-patient-link-row">
            <code className="wl-patient-link-url">{inviteUrl}</code>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => handleCopy(inviteUrl, 'link', 'Link de convite copiado!')}
            >
              {copiedField === 'link' ? <Check size={14} strokeWidth={1.75} /> : <Copy size={14} strokeWidth={1.75} />}
              <span>{copiedField === 'link' ? 'Copiado' : 'Copiar Link'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Governança do App do Paciente */}
      <div className="wl-patient-rules-list">
        <div className="wl-toggle-row">
          <div>
            <div className="flex items-center gap-2 font-semibold text-primary text-sm">
              <Shield size={15} strokeWidth={1.75} />
              <span>Restringir busca médica às clínicas da rede</span>
            </div>
            <div className="text-xs text-muted">
              Quando ativado, a aba Buscar Médico exibe apenas os especialistas e unidades vinculadas ao seu portfólio enquanto o modo exclusivo estiver ativo.
            </div>
          </div>
          <input
            type="checkbox"
            checked={draft.patient_restrict_directory ?? true}
            onChange={(e) => onFieldChange('patient_restrict_directory', e.target.checked)}
          />
        </div>

        <div className="wl-toggle-row">
          <div>
            <div className="flex items-center gap-2 font-semibold text-primary text-sm">
              <SlidersHorizontal size={15} strokeWidth={1.75} />
              <span>Permitir que o paciente alterne para o modo Doctte Saúde completo</span>
            </div>
            <div className="text-xs text-muted">
              Permite que o paciente desative o modo exclusivo no Perfil de Saúde para visualizar outros médicos e clínicas da rede geral, podendo retornar quando quiser.
            </div>
          </div>
          <input
            type="checkbox"
            checked={draft.patient_allow_mode_switch ?? true}
            onChange={(e) => onFieldChange('patient_allow_mode_switch', e.target.checked)}
          />
        </div>
      </div>

      {/* Nota sobre QR Code e PWA */}
      <div className="wl-patient-info-box">
        <Info size={16} strokeWidth={1.75} className="wl-patient-info-icon" />
        <div className="text-xs text-secondary" style={{ lineHeight: 1.5 }}>
          Cada clínica conectada pode baixar e imprimir sua placa de recepção com QR Code deste convite em{' '}
          <strong>CRM Doctte &gt; Configurações &gt; Clínica &gt; App do Paciente (QR &amp; Placa)</strong>. Ao instalar o PWA a partir do modo exclusivo, o atalho no celular herda o nome curto e ícone da rede.
        </div>
      </div>
    </div>
  );
}
