import React from 'react';
import { Link } from 'react-router-dom';
import { Lock, CheckCircle2 } from 'lucide-react';
import './WhitelabelLockedState.css';

export default function WhitelabelLockedState({ orgName, entitlements }) {
  const maxClinics = entitlements?.max_active_clinics ?? 10;
  const planTier = String(entitlements?.plan_tier || 'standard').toUpperCase();

  return (
    <div className="card wl-locked-card">
      <div className="wl-locked-header">
        <div className="wl-locked-icon-box">
          <Lock style={{ width: 18, height: 18 }} strokeWidth={1.75} />
        </div>
        <div>
          <h2 className="wl-locked-title">Módulo White-Label Multi-Clínica</h2>
          <p className="wl-locked-subtitle">
            Personalize o CRM, portais do paciente, PDFs e domínio próprio com a marca exclusiva de{' '}
            <strong>{orgName || 'sua rede'}</strong>.
          </p>
        </div>
      </div>

      <div className="wl-locked-grid">
        <div className="wl-locked-feature">
          <div className="wl-locked-feature-title">Domínio Próprio e PWA</div>
          <div className="wl-locked-feature-desc">
            Acesso em crm.suamarca.com.br com aplicativo instalável e certificado SSL.
          </div>
        </div>
        <div className="wl-locked-feature">
          <div className="wl-locked-feature-title">Identidade Visual Completa</div>
          <div className="wl-locked-feature-desc">
            Logo, favicon, cor primária com auditoria WCAG e barra superior customizada.
          </div>
        </div>
        <div className="wl-locked-feature">
          <div className="wl-locked-feature-title">Portais do Paciente & PDFs</div>
          <div className="wl-locked-feature-desc">
            Check-in, teleconsulta, confirmações, receituários e e-mails sob sua marca.
          </div>
        </div>
        <div className="wl-locked-feature">
          <div className="wl-locked-feature-title">Governança por Unidade</div>
          <div className="wl-locked-feature-desc">
            Defina quais clínicas herdam a marca da rede ou preservam logotipo próprio.
          </div>
        </div>
      </div>

      <div className="wl-locked-footer">
        <div className="wl-locked-plan-meta flex items-center gap-2">
          <CheckCircle2 style={{ width: 14, height: 14, color: 'var(--text-muted)' }} />
          <span>
            Plano atual: <strong>{planTier}</strong> ({maxClinics} unidades ativas)
          </span>
        </div>
        <Link
          to="/subscriptions?checkout=holding&plan=whitelabel"
          className="btn btn-primary"
          style={{ textDecoration: 'none' }}
        >
          Ativar White-Label (R$ 99/mês)
        </Link>
      </div>
    </div>
  );
}
