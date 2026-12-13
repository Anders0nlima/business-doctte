import React from 'react';
import { Link } from 'react-router-dom';
import { Lock } from 'lucide-react';
import './WhitelabelLockedState.css';

export default function WhitelabelLockedState({ orgName, entitlements }) {
  const maxClinics = entitlements?.max_active_clinics ?? 10;
  const planTier = String(entitlements?.plan_tier || 'standard').toUpperCase();

  return (
    <div className="card wl-locked-card">
      <div className="wl-locked-header">
        <Lock size={18} color="var(--text-muted)" />
        <div>
          <h2 className="wl-locked-title">Módulo White-Label Multi-Clínica</h2>
          <p className="wl-locked-subtitle">
            Personalize o CRM, portais do paciente, PDFs e domínio próprio para{' '}
            <strong>{orgName || 'sua rede'}</strong>.
          </p>
        </div>
      </div>

      <div className="wl-locked-grid">
        <div className="wl-locked-feature">
          <div className="wl-locked-feature-title">Domínio próprio e PWA</div>
          <div className="wl-locked-feature-desc">
            Acesso em crm.suamarca.com.br com aplicativo instalável e SSL.
          </div>
        </div>
        <div className="wl-locked-feature">
          <div className="wl-locked-feature-title">Identidade visual completa</div>
          <div className="wl-locked-feature-desc">
            Logo, favicon, cor primária com auditoria WCAG e topo customizado.
          </div>
        </div>
        <div className="wl-locked-feature">
          <div className="wl-locked-feature-title">Portais do paciente e PDFs</div>
          <div className="wl-locked-feature-desc">
            Check-in, teleconsulta, confirmações, receituários e e-mails.
          </div>
        </div>
        <div className="wl-locked-feature">
          <div className="wl-locked-feature-title">Governança por unidade</div>
          <div className="wl-locked-feature-desc">
            Defina quais clínicas herdam a marca da rede ou mantêm logo própria.
          </div>
        </div>
      </div>

      <div className="wl-locked-footer">
        <div className="wl-locked-plan-meta">
          Plano atual: <strong>{planTier}</strong> ({maxClinics} unidades ativas)
        </div>
        <Link to="/subscriptions?checkout=holding&plan=whitelabel" className="btn btn-primary">
          Ativar White-Label (R$ 99/mês)
        </Link>
      </div>
    </div>
  );
}
