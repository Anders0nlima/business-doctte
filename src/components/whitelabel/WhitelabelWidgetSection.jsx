import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, ExternalLink } from 'lucide-react';
import { toast } from 'sonner';
import { brandingService } from '../../services/brandingService';
import SegmentedControl from '../common/SegmentedControl';
import SelectDropdown from '../common/SelectDropdown';
import ToggleSwitch from '../common/ToggleSwitch';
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
        <h3 className="text-md font-semibold text-primary">Widget de agendamento no site</h3>
        <p className="text-xs text-muted">
          Incorpore o agendador com as cores e marca da rede no site institucional.
        </p>
      </div>

      <div className="wl-widget-target-grid">
        <div className="form-group" style={{ margin: 0 }}>
          <label htmlFor="wl-widget-scope">Modo de exibição</label>
          <SelectDropdown
            id="wl-widget-scope"
            value={selectedScope}
            onChange={setSelectedScope}
            ariaLabel="Modo de exibição"
            options={[
              { value: 'network', label: 'Toda a rede (seletor multi-unidade)' },
              { value: 'clinic', label: 'Unidade específica' },
            ]}
          />
        </div>

        {selectedScope === 'clinic' && (
          <div className="form-group" style={{ margin: 0 }}>
            <label htmlFor="wl-widget-unit">Unidade selecionada</label>
            <SelectDropdown
              id="wl-widget-unit"
              value={selectedClinicId}
              onChange={setSelectedClinicId}
              ariaLabel="Unidade selecionada"
              options={readinessSummary.map(({ asset, readiness }) => ({
                value: asset.clinic_id,
                label: `${asset.alias_name || asset.clinic?.name || 'Unidade'} (${readiness.ready ? 'Pronta' : readiness.label})`,
              }))}
            />
          </div>
        )}
      </div>

      <div className="wl-widget-controls-row">
        <SegmentedControl
          options={FORMAT_OPTIONS}
          value={format}
          onChange={setFormat}
          ariaLabel="Formato de incorporação"
        />

        <div className="wl-widget-toggles">
          <label className="wl-widget-toggle-label">
            <ToggleSwitch
              size="sm"
              checked={headerMode === 'brand'}
              onChange={(e) => setHeaderMode(e.target.checked ? 'brand' : 'none')}
              ariaLabel="Faixa com logo"
            />
            <span>Faixa com logo</span>
          </label>
          <label className="wl-widget-toggle-label">
            <ToggleSwitch
              size="sm"
              checked={transparentBg}
              onChange={(e) => setTransparentBg(e.target.checked)}
              ariaLabel="Sem borda externa"
            />
            <span>Sem borda externa</span>
          </label>
          <label className="wl-widget-toggle-label">
            <ToggleSwitch
              size="sm"
              checked={fullWidth}
              onChange={(e) => setFullWidth(e.target.checked)}
              ariaLabel="Largura total"
            />
            <span>Largura total</span>
          </label>
        </div>
      </div>

      {format === 'floating' && (
        <div className="form-group tab-panel-enter" style={{ margin: 0 }}>
          <label htmlFor="wl-widget-btn-label">Texto do botão flutuante</label>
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
          <span className="status-dot warning" aria-hidden="true" />
          <span>
            Nenhuma unidade conectada possui agendamento online publicado no CRM ainda.
          </span>
        </div>
      )}

      <textarea
        readOnly
        className="wl-widget-textarea"
        rows={format === 'iframe' ? 6 : 3}
        value={codeSnippet || 'Selecione uma unidade pronta ou publique ao menos uma clínica no CRM.'}
        aria-label="Snippet HTML do Widget White-Label"
      />

      <div className="wl-widget-actions">
        <span className="text-xs text-muted">
          {format === 'iframe'
            ? 'Compatível com WordPress, Elementor, Wix, Webflow e HTML.'
            : format === 'script'
              ? 'Ajuste automático de altura sem barra dupla de rolagem.'
              : 'Botão flutuante fixo com abertura de modal responsivo.'}
        </span>

        <div className="wl-widget-buttons">
          {embedUrl && (
            <a
              href={embedUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-secondary btn-sm"
            >
              <ExternalLink size={13} />
              <span>Testar</span>
            </a>
          )}
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={!codeSnippet}
            onClick={handleCopy}
          >
            {copied ? <Check size={13} /> : <Copy size={13} />}
            <span>{copied ? 'Copiado' : 'Copiar código'}</span>
          </button>
        </div>
      </div>

      <div className="wl-widget-divider" />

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
