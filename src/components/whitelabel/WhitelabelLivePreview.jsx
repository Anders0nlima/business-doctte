import React, { useState, useMemo } from 'react';
import { buildBrandCssVariables } from '../../utils/brandingThemeHelpers';
import SegmentedControl from '../common/SegmentedControl';
import './WhitelabelLivePreview.css';

const PREVIEW_MODES = [
  { id: 'login', label: 'Login' },
  { id: 'crm', label: 'Topo' },
  { id: 'patient', label: 'Portal' },
  { id: 'pdf', label: 'PDF & PWA' },
];

export default function WhitelabelLivePreview({ draft, domains = [] }) {
  const [mode, setMode] = useState('crm');

  const vars = useMemo(
    () => buildBrandCssVariables({ ...draft, is_whitelabel: true }),
    [draft]
  );

  const primaryCrmDomain = useMemo(() => {
    const crm = domains.find((d) => d.app_scope === 'crm' && d.is_primary) || domains.find((d) => d.app_scope === 'crm');
    return crm?.hostname || 'crm.suamarca.com.br';
  }, [domains]);

  const brandName = draft.brand_name || 'Sua Rede Médica';
  const shortName = draft.short_name || brandName;
  const accent = vars['--accent-primary'];
  const buttonBg = vars['--btn-primary-bg'] || accent;
  const buttonText = vars['--btn-primary-text'] || vars['--accent-contrast-text'];
  const isCleanLight = draft.header_style === 'clean_light';

  const lightLogo = draft.logo_light_url || draft.logo_dark_url;
  const darkLogo = draft.logo_dark_url || draft.logo_light_url;

  return (
    <div className="wl-preview-panel">
      <div className="wl-preview-header">
        <div>
          <div className="text-sm font-semibold text-primary">Preview ao vivo</div>
          <div className="text-xs text-muted">Atualiza conforme o rascunho</div>
        </div>

        <SegmentedControl
          options={PREVIEW_MODES}
          value={mode}
          onChange={setMode}
          ariaLabel="Modo de visualização"
        />
      </div>

      <div className="wl-preview-browser">
        <div className="wl-preview-browser-bar">
          <div className="wl-preview-tab-pill">
            {draft.favicon_url && (
              <img src={draft.favicon_url} alt="" style={{ width: 12, height: 12, objectFit: 'contain' }} />
            )}
            <span className="truncate">{brandName}</span>
          </div>
          <div className="wl-preview-url">https://{primaryCrmDomain}</div>
        </div>

        <div key={mode} className="tab-panel-enter">
          {mode === 'login' && (
          <div
            className="wl-mock-login"
            style={{
              backgroundColor: draft.login_bg_mode === 'solid_slate' ? '#0f172a' : '#1e293b',
              backgroundImage:
                draft.login_bg_mode === 'custom_image' && draft.login_bg_custom_url
                  ? `url(${draft.login_bg_custom_url})`
                  : undefined,
            }}
          >
            <div className="wl-mock-login-hero">
              {darkLogo ? (
                <img src={darkLogo} alt={brandName} style={{ maxHeight: 28, maxWidth: 130, objectFit: 'contain', alignSelf: 'flex-start' }} />
              ) : (
                <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>{brandName}</div>
              )}
              <div style={{ fontWeight: 700, fontSize: '0.85rem', lineHeight: 1.25 }}>
                {draft.login_hero_title || 'Toda grande prática começa com um cuidado.'}
              </div>
              <div style={{ fontSize: '0.7rem', color: '#cbd5e1', lineHeight: 1.35 }}>
                {draft.login_hero_subtitle || draft.tagline || 'Acesse sua conta e continue crescendo.'}
              </div>
            </div>

            <div className="wl-mock-login-card">
              <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#0f172a' }}>Acesse sua conta</div>
              <div className="wl-mock-input" />
              <div className="wl-mock-input" />
              <div className="wl-mock-btn" style={{ backgroundColor: buttonBg, color: buttonText }}>
                Entrar na Gestão
              </div>
              {draft.allow_public_signup && (
                <div style={{ fontSize: '0.65rem', color: accent, textAlign: 'center', fontWeight: 600 }}>
                  Criar nova conta
                </div>
              )}
            </div>
          </div>
        )}

        {mode === 'crm' && (
          <div className="wl-mock-crm-body">
            <div
              className="wl-mock-topnav"
              style={{
                backgroundColor: vars['--topnav-blue'],
                color: vars['--topnav-text'],
                borderBottomColor: isCleanLight ? 'var(--border-light)' : vars['--topnav-blue-dark'],
              }}
            >
              <div className="flex items-center gap-2">
                {(isCleanLight ? lightLogo : darkLogo) ? (
                  <img
                    src={isCleanLight ? lightLogo : darkLogo}
                    alt={brandName}
                    style={{ maxHeight: 22, maxWidth: 110, objectFit: 'contain' }}
                  />
                ) : (
                  <span style={{ fontWeight: 700, fontSize: '0.8rem' }}>{shortName}</span>
                )}
              </div>

              <div className="flex items-center gap-2" style={{ fontSize: '0.68rem', fontWeight: 600 }}>
                <span style={{ opacity: 0.9 }}>Painel</span>
                <span style={{ opacity: 0.75 }}>Agenda</span>
                <span style={{ opacity: 0.75 }}>Prontuário</span>
              </div>
            </div>

            <div className="wl-mock-crm-content">
              <div className="flex items-center justify-between">
                <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#0f172a' }}>
                  Agenda do Dia — Matriz
                </span>
                <span
                  style={{
                    backgroundColor: buttonBg,
                    color: buttonText,
                    fontSize: '0.68rem',
                    fontWeight: 600,
                    padding: '4px 10px',
                    borderRadius: 6,
                  }}
                >
                  + Novo Agendamento
                </span>
              </div>

              <div className="wl-mock-kpi-row">
                <div className="wl-mock-kpi">
                  <div style={{ fontSize: '0.65rem', color: '#64748b' }}>Consultas</div>
                  <div style={{ fontSize: '0.95rem', fontWeight: 700, color: '#0f172a' }}>42</div>
                </div>
                <div className="wl-mock-kpi">
                  <div style={{ fontSize: '0.65rem', color: '#64748b' }}>Confirmados</div>
                  <div style={{ fontSize: '0.95rem', fontWeight: 700, color: '#0f172a' }}>94%</div>
                </div>
                <div className="wl-mock-kpi">
                  <div style={{ fontSize: '0.65rem', color: '#64748b' }}>Receita</div>
                  <div style={{ fontSize: '0.95rem', fontWeight: 700, color: '#0f172a' }}>R$ 18,4k</div>
                </div>
              </div>
            </div>
          </div>
        )}

        {mode === 'patient' && (
          <div className="wl-mock-portal">
            <div className="wl-mock-portal-card">
              {lightLogo ? (
                <img src={lightLogo} alt={brandName} style={{ maxHeight: 28, maxWidth: 150, objectFit: 'contain', margin: '0 auto' }} />
              ) : (
                <div style={{ fontWeight: 700, fontSize: '0.9rem', color: '#0f172a' }}>{brandName}</div>
              )}
              <div style={{ fontSize: '0.78rem', fontWeight: 600, color: '#334155' }}>
                Confirme sua presença para amanhã às 14:30
              </div>
              <div className="wl-mock-btn" style={{ backgroundColor: buttonBg, color: buttonText }}>
                Confirmar Consulta
              </div>
              {draft.patient_invite_code && (
                <div style={{ fontSize: '0.62rem', color: '#475569', fontWeight: 600 }}>
                  Código: <span style={{ fontFamily: 'monospace' }}>{draft.patient_invite_code}</span>
                </div>
              )}
              {draft.powered_by_visible && (
                <div style={{ fontSize: '0.62rem', color: '#94a3b8' }}>
                  Tecnologia Doctte
                </div>
              )}
            </div>
          </div>
        )}

        {mode === 'pdf' && (
          <div className="wl-mock-pdf-wrap">
            <div className="wl-mock-pdf-sheet">
              <div>
                <div className="flex items-center justify-between" style={{ borderBottom: `1px solid ${accent}`, paddingBottom: 8, marginBottom: 10 }}>
                  {lightLogo ? (
                    <img src={lightLogo} alt={brandName} style={{ maxHeight: 22, maxWidth: 110, objectFit: 'contain' }} />
                  ) : (
                    <span style={{ fontWeight: 700, fontSize: '0.75rem', color: '#0f172a' }}>{brandName}</span>
                  )}
                  <span style={{ fontSize: '0.62rem', color: '#64748b', fontFamily: 'monospace' }}>REC-94A2</span>
                </div>
                <div style={{ fontSize: '0.7rem', color: '#334155', fontWeight: 600 }}>Prescrição Clínica Digital</div>
                <div style={{ fontSize: '0.65rem', color: '#64748b', marginTop: 4 }}>
                  1. Uso oral conforme orientação médica...
                </div>
              </div>

              <div style={{ borderTop: '1px solid var(--border-light)', paddingTop: 6, fontSize: '0.6rem', color: '#64748b' }}>
                {draft.pdf_footer_text || `Autenticidade verificável em https://${primaryCrmDomain}/validar-documento`}
              </div>
            </div>

            <div className="wl-mock-pwa-box">
              <div className="wl-mock-pwa-tile">
                {draft.pwa_icon_192_url ? (
                  <img src={draft.pwa_icon_192_url} alt={shortName} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                ) : (
                  <span style={{ color: accent }}>{shortName.slice(0, 2).toUpperCase()}</span>
                )}
              </div>
              <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#0f172a' }}>{shortName}</div>
              <div style={{ fontSize: '0.65rem', color: '#64748b' }}>Ícone PWA</div>
            </div>
          </div>
        )}
        </div>
      </div>
    </div>
  );
}
