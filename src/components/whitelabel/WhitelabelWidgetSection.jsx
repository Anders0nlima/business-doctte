import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Check, Copy, ExternalLink } from 'lucide-react';
import { toast } from 'sonner';
import { brandingService } from '../../services/brandingService';
import WhitelabelWidgetUnitsTable from './WhitelabelWidgetUnitsTable';
import {
  buildWidgetEmbedUrl,
  buildWidgetIframeCode,
  buildWidgetScriptCode,
  classifyUnitBookingReadiness,
  resolveNetworkEmbedIdentifier,
} from '../../utils/widgetEmbedHelpers';
import { resolveActionColor } from '../../utils/brandingThemeHelpers';
import './WhitelabelWidgetSection.css';

const FORMAT_OPTIONS = [
  { id: 'iframe', label: 'Iframe Direto' },
  { id: 'script', label: 'Script Auto-Altura' },
  { id: 'floating', label: 'Botão Flutuante' },
];

export default function WhitelabelWidgetSection({
  currentOrg,
  connectedClinics = [],
  draft,
}) {
  const [bookingProfiles, setBookingProfiles] = useState([]);
  const [loadingProfiles, setLoadingProfiles] = useState(false);
  const [selectedScope, setSelectedScope] = useState('network');
  const [selectedClinicId, setSelectedClinicId] = useState('');
  const [format, setFormat] = useState('iframe');
  const [headerMode, setHeaderMode] = useState('brand');
  const [transparentBg, setTransparentBg] = useState(true);
  const [fullWidth, setFullWidth] = useState(false);
  const [buttonLabel, setButtonLabel] = useState('Agendar Consulta');
  const [copied, setCopied] = useState(false);

  const activeClinics = useMemo(
    () => connectedClinics.filter((c) => c.connection_status === 'active'),
    [connectedClinics]
  );

  useEffect(() => {
    let mounted = true;
    const ids = activeClinics.map((c) => c.clinic_id).filter(Boolean);
    if (ids.length === 0) {
      setBookingProfiles([]);
      return undefined;
    }

    setLoadingProfiles(true);
    brandingService.getConnectedClinicBookingProfiles(ids)
      .then((rows) => {
        if (mounted) setBookingProfiles(rows || []);
      })
      .catch((err) => {
        if (mounted) {
          console.warn('[WhitelabelWidgetSection]', err.message);
          setBookingProfiles([]);
        }
      })
      .finally(() => {
        if (mounted) setLoadingProfiles(false);
      });

    return () => {
      mounted = false;
    };
  }, [activeClinics]);

  const profileByClinicId = useMemo(
    () => new Map(bookingProfiles.map((p) => [p.clinic_id, p])),
    [bookingProfiles]
  );

  const readinessSummary = useMemo(() => {
    return activeClinics.map((asset) => {
      const pubProfile = profileByClinicId.get(asset.clinic_id) || null;
      return {
        asset,
        pubProfile,
        readiness: classifyUnitBookingReadiness(pubProfile),
      };
    });
  }, [activeClinics, profileByClinicId]);

  const readyUnits = useMemo(
    () => readinessSummary.filter((item) => item.readiness.ready),
    [readinessSummary]
  );

  useEffect(() => {
    if (!selectedClinicId && readyUnits.length > 0) {
      setSelectedClinicId(readyUnits[0].asset.clinic_id);
    }
  }, [readyUnits, selectedClinicId]);

  const selectedUnitEntry = readinessSummary.find((u) => u.asset.clinic_id === selectedClinicId) || null;
  const networkIdentifier = resolveNetworkEmbedIdentifier(currentOrg);
  const targetIdentifier = selectedScope === 'clinic'
    ? (selectedUnitEntry?.pubProfile?.slug || '')
    : networkIdentifier;

  const embedUrl = useMemo(() => buildWidgetEmbedUrl({
    scope: selectedScope,
    identifier: targetIdentifier,
    header: headerMode,
    transparent: transparentBg,
    fullWidth,
  }), [selectedScope, targetIdentifier, headerMode, transparentBg, fullWidth]);

  const actionButtonColor = resolveActionColor(draft);

  const codeSnippet = useMemo(() => {
    if (!targetIdentifier) return '';
    if (format === 'iframe') {
      return buildWidgetIframeCode({
        embedUrl,
        title: `Agendamento Online — ${draft?.brand_name || currentOrg?.name || 'Rede'}`,
        transparent: transparentBg,
      });
    }
    return buildWidgetScriptCode({
      scope: selectedScope,
      identifier: targetIdentifier,
      header: headerMode,
      transparent: transparentBg,
      fullWidth,
      mode: format === 'floating' ? 'floating' : 'inline',
      buttonLabel: buttonLabel.trim() || 'Agendar Consulta',
      buttonColor: actionButtonColor || '#0f766e',
    });
  }, [targetIdentifier, format, embedUrl, draft?.brand_name, actionButtonColor, currentOrg?.name, selectedScope, headerMode, transparentBg, fullWidth, buttonLabel]);

  const handleCopy = async () => {
    if (!codeSnippet) return;
    try {
      await navigator.clipboard.writeText(codeSnippet);
      setCopied(true);
      toast.success('Código do Widget copiado!');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Não foi possível copiar o código.');
    }
  };

  return (
    <div className="wl-widget-section">
      <div>
        <h3 className="text-lg font-semibold text-primary">Widget de Agendamento para o Site</h3>
        <p className="text-xs text-muted">
          Incorpore o agendador com as cores e identidade da marca diretamente no site institucional da rede ou por unidade.
        </p>
      </div>

      <div className="wl-widget-card">
        <div className="wl-widget-target-grid">
          <div className="wl-widget-field">
            <label htmlFor="wl-widget-scope">Modo de Exibição</label>
            <select
              id="wl-widget-scope"
              value={selectedScope}
              onChange={(e) => setSelectedScope(e.target.value)}
            >
              <option value="network">Toda a Rede (Seletor Multi-Unidade)</option>
              <option value="clinic">Unidade Específica</option>
            </select>
          </div>

          {selectedScope === 'clinic' && (
            <div className="wl-widget-field">
              <label htmlFor="wl-widget-unit">Unidade Selecionada</label>
              <select
                id="wl-widget-unit"
                value={selectedClinicId}
                onChange={(e) => setSelectedClinicId(e.target.value)}
              >
                {readinessSummary.map(({ asset, readiness }) => (
                  <option key={asset.clinic_id} value={asset.clinic_id}>
                    {(asset.alias_name || asset.clinic?.name || 'Unidade')} ({readiness.ready ? 'Pronta' : readiness.label})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="wl-widget-controls-row">
          <div className="wl-widget-tabs" role="tablist" aria-label="Formato de incorporação">
            {FORMAT_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={format === opt.id}
                className={`wl-widget-tab-btn ${format === opt.id ? 'active' : ''}`}
                onClick={() => setFormat(opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="wl-widget-toggles">
            <label className="wl-widget-toggle-label">
              <input
                type="checkbox"
                checked={headerMode === 'brand'}
                onChange={(e) => setHeaderMode(e.target.checked ? 'brand' : 'none')}
              />
              <span>Faixa com logo</span>
            </label>
            <label className="wl-widget-toggle-label">
              <input
                type="checkbox"
                checked={transparentBg}
                onChange={(e) => setTransparentBg(e.target.checked)}
              />
              <span>Sem borda externa</span>
            </label>
            <label className="wl-widget-toggle-label">
              <input
                type="checkbox"
                checked={fullWidth}
                onChange={(e) => setFullWidth(e.target.checked)}
              />
              <span>Largura total</span>
            </label>
          </div>
        </div>

        {format === 'floating' && (
          <div className="wl-widget-field">
            <label htmlFor="wl-widget-btn-label">Texto do Botão Flutuante</label>
            <input
              id="wl-widget-btn-label"
              type="text"
              maxLength={40}
              value={buttonLabel}
              onChange={(e) => setButtonLabel(e.target.value)}
              placeholder="Agendar Consulta"
            />
          </div>
        )}

        {readyUnits.length === 0 && !loadingProfiles && (
          <div className="wl-widget-warn">
            <AlertCircle style={{ width: 15, height: 15, flexShrink: 0 }} strokeWidth={1.75} />
            <span>
              Nenhuma unidade conectada está publicada com agendamento online ativo no CRM ainda. Publique ao menos uma unidade para ativar o Widget.
            </span>
          </div>
        )}

        <textarea
          readOnly
          className="wl-widget-textarea"
          rows={format === 'iframe' ? 6 : 3}
          value={codeSnippet || 'Selecione uma unidade pronta ou publique ao menos uma clínica da rede no CRM.'}
          aria-label="Snippet HTML do Widget White-Label"
        />

        <div className="wl-widget-actions">
          <span className="text-xs text-muted">
            {format === 'iframe'
              ? 'Compatível com WordPress, Elementor, Wix, Webflow e HTML estático.'
              : format === 'script'
                ? 'Script leve com ajuste automático de altura sem barra dupla de rolagem.'
                : 'Botão flutuante fixo com abertura de modal responsivo sobre o site.'}
          </span>

          <div className="wl-widget-buttons">
            {embedUrl && (
              <a
                href={embedUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-secondary"
              >
                <ExternalLink style={{ width: 14, height: 14 }} strokeWidth={1.75} />
                <span>Testar Widget</span>
              </a>
            )}
            <button
              type="button"
              className="btn btn-primary"
              disabled={!codeSnippet}
              onClick={handleCopy}
            >
              {copied ? <Check style={{ width: 14, height: 14 }} /> : <Copy style={{ width: 14, height: 14 }} strokeWidth={1.75} />}
              <span>{copied ? 'Copiado' : 'Copiar Código'}</span>
            </button>
          </div>
        </div>
      </div>

      <WhitelabelWidgetUnitsTable
        readinessSummary={readinessSummary}
        onSelectUnit={(clinicId) => {
          setSelectedScope('clinic');
          setSelectedClinicId(clinicId);
        }}
      />
    </div>
  );
}
