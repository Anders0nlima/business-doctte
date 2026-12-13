import React, { useRef } from 'react';
import { Upload } from 'lucide-react';
import { normalizeColorMode } from '../../utils/brandingThemeHelpers';
import WhitelabelColorPickerBlock from './WhitelabelColorPickerBlock';
import ToggleSwitch from '../common/ToggleSwitch';
import './WhitelabelThemeSection.css';

export default function WhitelabelThemeSection({
  draft,
  entitlements,
  uploadingSlot,
  onFieldChange,
  onUploadSingle,
}) {
  const loginBgRef = useRef(null);
  const colorMode = normalizeColorMode(draft.color_mode);
  const isDualColor = colorMode === 'dual';

  const canHidePoweredBy = Boolean(entitlements?.hide_powered_by_allowed);
  const canCustomBg = entitlements?.custom_login_bg_allowed ?? true;

  const handleSelectColorMode = (nextMode) => {
    onFieldChange('color_mode', nextMode);
    if (nextMode === 'dual' && !draft.secondary_color) {
      onFieldChange('secondary_color', '#047857');
    }
  };

  return (
    <div className="wl-theme-section">
      <div>
        <h3 className="text-md font-semibold text-primary">Cores, cabeçalho e tela de login</h3>
        <p className="text-xs text-muted">
          Defina 1 cor única ou combine primária (marca) e secundária (botões).
        </p>
      </div>

      <div className="form-group" style={{ margin: 0 }}>
        <label>Modo de cores da marca</label>
        <div className="wl-option-cards">
          <button
            type="button"
            className={`wl-option-card ${!isDualColor ? 'active' : ''}`}
            onClick={() => handleSelectColorMode('single')}
          >
            <span className="wl-option-card-title">Cor única</span>
            <span className="wl-option-card-desc">Uma cor corporativa para topo, botões e destaques.</span>
          </button>
          <button
            type="button"
            className={`wl-option-card ${isDualColor ? 'active' : ''}`}
            onClick={() => handleSelectColorMode('dual')}
          >
            <span className="wl-option-card-title">Primária + Secundária</span>
            <span className="wl-option-card-desc">Primária no topo/marca e secundária nos botões.</span>
          </button>
        </div>
      </div>

      <WhitelabelColorPickerBlock
        label={isDualColor ? 'Cor primária — Marca e topo (HEX)' : 'Cor primária da marca (HEX)'}
        value={draft.primary_color}
        fallbackHex="#0071e3"
        wcagTitle={isDualColor ? 'Contraste WCAG 2.1 — Primária' : 'Contraste WCAG 2.1'}
        wcagApprovedText={
          isDualColor
            ? 'Contraste aprovado para cabeçalho, links e identidade.'
            : 'Contraste aprovado para botões, links e cabeçalho.'
        }
        contrastTargetLabel={isDualColor ? 'Texto sobre a cor' : 'Texto em botões'}
        onChange={(hex) => onFieldChange('primary_color', hex)}
      />

      {isDualColor && (
        <WhitelabelColorPickerBlock
          label="Cor secundária — Botões e ações (HEX)"
          value={draft.secondary_color}
          fallbackHex="#0f172a"
          wcagTitle="Contraste WCAG 2.1 — Botões"
          wcagApprovedText="Contraste aprovado para botões principais e ações."
          contrastTargetLabel="Texto em botões"
          onChange={(hex) => onFieldChange('secondary_color', hex)}
        />
      )}

      <div className="wl-theme-divider" />

      <div className="form-group" style={{ margin: 0 }}>
        <label>Estilo da barra superior no CRM</label>
        <div className="wl-option-cards">
          <button
            type="button"
            className={`wl-option-card ${draft.header_style !== 'clean_light' ? 'active' : ''}`}
            onClick={() => onFieldChange('header_style', 'brand_solid')}
          >
            <span className="wl-option-card-title">Barra na cor da marca</span>
            <span className="wl-option-card-desc">Cor primária no topo com logo negativa.</span>
          </button>
          <button
            type="button"
            className={`wl-option-card ${draft.header_style === 'clean_light' ? 'active' : ''}`}
            onClick={() => onFieldChange('header_style', 'clean_light')}
          >
            <span className="wl-option-card-title">Barra branca corporativa</span>
            <span className="wl-option-card-desc">Superfície branca limpa com logo clara.</span>
          </button>
        </div>
      </div>

      <div className="form-group" style={{ margin: 0 }}>
        <label>Fundo da tela de login</label>
        <div className="wl-option-cards wl-option-cards-3">
          <button
            type="button"
            className={`wl-option-card ${draft.login_bg_mode === 'time_of_day' ? 'active' : ''}`}
            onClick={() => onFieldChange('login_bg_mode', 'time_of_day')}
          >
            <span className="wl-option-card-title">Manhã / Tarde / Noite</span>
            <span className="wl-option-card-desc">Atmosfera dinâmica padrão.</span>
          </button>
          <button
            type="button"
            className={`wl-option-card ${draft.login_bg_mode === 'solid_slate' ? 'active' : ''}`}
            onClick={() => onFieldChange('login_bg_mode', 'solid_slate')}
          >
            <span className="wl-option-card-title">Slate corporativo</span>
            <span className="wl-option-card-desc">Fundo neutro sem fotos.</span>
          </button>
          <button
            type="button"
            disabled={!canCustomBg}
            className={`wl-option-card ${draft.login_bg_mode === 'custom_image' ? 'active' : ''}`}
            onClick={() => canCustomBg && onFieldChange('login_bg_mode', 'custom_image')}
          >
            <span className="wl-option-card-title">Imagem própria</span>
            <span className="wl-option-card-desc">Foto da fachada ou clínica.</span>
          </button>
        </div>
      </div>

      {draft.login_bg_mode === 'custom_image' && canCustomBg && (
        <div className="flex items-center justify-between gap-3" style={{ padding: '10px 0', borderBottom: '1px solid var(--border-subtle)' }}>
          <div className="text-xs text-secondary truncate">
            {draft.login_bg_custom_url ? 'Imagem de fundo enviada.' : 'Nenhuma imagem customizada enviada.'}
          </div>
          <input
            ref={loginBgRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            style={{ display: 'none' }}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) onUploadSingle('login-bg', 'login_bg_custom_url', file);
            }}
          />
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={uploadingSlot === 'login-bg'}
            onClick={() => loginBgRef.current?.click()}
          >
            <Upload size={13} />
            <span>{uploadingSlot === 'login-bg' ? 'Enviando...' : 'Enviar foto'}</span>
          </button>
        </div>
      )}

      <div className="wl-form-grid">
        <div className="form-group" style={{ margin: 0 }}>
          <label>Título da tela de login</label>
          <input
            type="text"
            maxLength={90}
            placeholder="Deixe vazio para saudação dinâmica"
            value={draft.login_hero_title || ''}
            onChange={(e) => onFieldChange('login_hero_title', e.target.value)}
          />
        </div>
        <div className="form-group" style={{ margin: 0 }}>
          <label>Subtítulo da tela de login</label>
          <input
            type="text"
            maxLength={120}
            placeholder="Ex: Acesso exclusivo para equipe"
            value={draft.login_hero_subtitle || ''}
            onChange={(e) => onFieldChange('login_hero_subtitle', e.target.value)}
          />
        </div>
      </div>

      <div className="wl-toggles-flat">
        <label className="wl-toggle-row">
          <div>
            <div className="font-medium text-primary text-sm">Permitir auto-cadastro público</div>
            <div className="text-xs text-muted">
              Recomendado desativar para restringir o domínio a membros convidados.
            </div>
          </div>
          <ToggleSwitch
            checked={Boolean(draft.allow_public_signup)}
            onChange={(e) => onFieldChange('allow_public_signup', e.target.checked)}
            ariaLabel="Permitir auto-cadastro público"
          />
        </label>

        <label className={`wl-toggle-row ${!canHidePoweredBy ? 'disabled' : ''}`}>
          <div>
            <div className="font-medium text-primary text-sm">Exibir assinatura &ldquo;Tecnologia Doctte&rdquo;</div>
            <div className="text-xs text-muted">
              {canHidePoweredBy
                ? 'Permitido ocultar nos rodapés públicos.'
                : 'Disponível para remoção no plano Enterprise.'}
            </div>
          </div>
          <ToggleSwitch
            disabled={!canHidePoweredBy}
            checked={canHidePoweredBy ? Boolean(draft.powered_by_visible) : true}
            onChange={(e) => onFieldChange('powered_by_visible', e.target.checked)}
            ariaLabel="Exibir assinatura Tecnologia Doctte"
          />
        </label>
      </div>
    </div>
  );
}
