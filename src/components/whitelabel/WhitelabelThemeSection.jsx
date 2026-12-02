import React, { useRef } from 'react';
import { Upload } from 'lucide-react';
import { normalizeColorMode } from '../../utils/brandingThemeHelpers';
import WhitelabelColorPickerBlock from './WhitelabelColorPickerBlock';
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
        <h3 className="text-lg font-semibold text-primary">Cores, Cabeçalho e Tela de Login</h3>
        <p className="text-xs text-muted">
          Escolha 1 cor única ou combine primária (marca e topo) com secundária (botões e ações); os tons de hover e contraste são calculados automaticamente.
        </p>
      </div>

      {/* Modo de Paleta: Cor Única vs Primária + Secundária */}
      <div className="form-group" style={{ margin: 0 }}>
        <label>Modo de Cores da Marca</label>
        <div className="wl-option-cards">
          <button
            type="button"
            className={`wl-option-card ${!isDualColor ? 'active' : ''}`}
            onClick={() => handleSelectColorMode('single')}
          >
            <span className="wl-option-card-title">Cor Única</span>
            <span className="wl-option-card-desc">Usa 1 cor corporativa para barra superior, botões e destaques.</span>
          </button>
          <button
            type="button"
            className={`wl-option-card ${isDualColor ? 'active' : ''}`}
            onClick={() => handleSelectColorMode('dual')}
          >
            <span className="wl-option-card-title">Primária + Secundária</span>
            <span className="wl-option-card-desc">Primária para marca e topo; secundária dedicada a botões e ações.</span>
          </button>
        </div>
      </div>

      {/* Seletor de Cor Primária */}
      <WhitelabelColorPickerBlock
        label={isDualColor ? 'Cor Primária — Marca e Cabeçalho (HEX)' : 'Cor Primária da Marca (HEX)'}
        value={draft.primary_color}
        fallbackHex="#0071e3"
        wcagTitle={isDualColor ? 'Auditoria de Contraste WCAG 2.1 — Primária' : 'Auditoria de Contraste WCAG 2.1'}
        wcagApprovedText={
          isDualColor
            ? 'Contraste aprovado para cabeçalho, links, abas ativas e identidade da rede.'
            : 'Contraste aprovado para botões, links, abas ativas e cabeçalho corporativo.'
        }
        contrastTargetLabel={isDualColor ? 'Texto sobre a cor' : 'Texto em botões'}
        onChange={(hex) => onFieldChange('primary_color', hex)}
      />

      {/* Seletor de Cor Secundária (Botões e CTAs) */}
      {isDualColor && (
        <WhitelabelColorPickerBlock
          label="Cor Secundária — Botões e Ações (HEX)"
          value={draft.secondary_color}
          fallbackHex="#0f172a"
          wcagTitle="Auditoria de Contraste WCAG 2.1 — Botões"
          wcagApprovedText="Contraste aprovado para botões principais, CTAs e ações no CRM."
          contrastTargetLabel="Texto em botões"
          onChange={(hex) => onFieldChange('secondary_color', hex)}
        />
      )}

      {/* Estilo da Barra Superior do CRM */}
      <div className="form-group" style={{ margin: 0 }}>
        <label>Estilo da Barra Superior no CRM</label>
        <div className="wl-option-cards">
          <button
            type="button"
            className={`wl-option-card ${draft.header_style !== 'clean_light' ? 'active' : ''}`}
            onClick={() => onFieldChange('header_style', 'brand_solid')}
          >
            <span className="wl-option-card-title">Barra na Cor da Marca</span>
            <span className="wl-option-card-desc">Usa sua cor primária no topo com a logo negativa.</span>
          </button>
          <button
            type="button"
            className={`wl-option-card ${draft.header_style === 'clean_light' ? 'active' : ''}`}
            onClick={() => onFieldChange('header_style', 'clean_light')}
          >
            <span className="wl-option-card-title">Barra Branca Corporativa</span>
            <span className="wl-option-card-desc">Superfície branca limpa com borda e logo clara.</span>
          </button>
        </div>
      </div>

      {/* Aparência da Tela de Login */}
      <div className="form-group" style={{ margin: 0 }}>
        <label>Fundo da Tela de Login</label>
        <div className="wl-option-cards" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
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
            <span className="wl-option-card-title">Slate Corporativo</span>
            <span className="wl-option-card-desc">Fundo sóbrio sem fotos.</span>
          </button>
          <button
            type="button"
            disabled={!canCustomBg}
            className={`wl-option-card ${draft.login_bg_mode === 'custom_image' ? 'active' : ''}`}
            onClick={() => canCustomBg && onFieldChange('login_bg_mode', 'custom_image')}
          >
            <span className="wl-option-card-title">Imagem Própria</span>
            <span className="wl-option-card-desc">Foto da fachada ou clínica.</span>
          </button>
        </div>
      </div>

      {draft.login_bg_mode === 'custom_image' && canCustomBg && (
        <div className="flex items-center justify-between gap-3" style={{ padding: 12, border: '1px solid var(--border-light)', borderRadius: 'var(--radius-sm)' }}>
          <div className="text-xs text-secondary truncate">
            {draft.login_bg_custom_url ? 'Imagem de fundo enviada.' : 'Nenhuma imagem customizada enviada ainda.'}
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
            className="btn btn-secondary"
            disabled={uploadingSlot === 'login-bg'}
            onClick={() => loginBgRef.current?.click()}
          >
            <Upload style={{ width: 14, height: 14 }} />
            <span>{uploadingSlot === 'login-bg' ? 'Enviando...' : 'Enviar Foto de Fundo'}</span>
          </button>
        </div>
      )}

      <div className="wl-form-grid">
        <div className="form-group" style={{ margin: 0 }}>
          <label>Título da Tela de Login (Opcional)</label>
          <input
            type="text"
            maxLength={90}
            placeholder="Deixe vazio para usar saudação dinâmica"
            value={draft.login_hero_title || ''}
            onChange={(e) => onFieldChange('login_hero_title', e.target.value)}
          />
        </div>
        <div className="form-group" style={{ margin: 0 }}>
          <label>Subtítulo da Tela de Login (Opcional)</label>
          <input
            type="text"
            maxLength={120}
            placeholder="Ex: Acesso exclusivo para equipe e corpo clínico"
            value={draft.login_hero_subtitle || ''}
            onChange={(e) => onFieldChange('login_hero_subtitle', e.target.value)}
          />
        </div>
      </div>

      {/* Governança de Acesso & Rodapé */}
      <div className="wl-toggle-row">
        <div>
          <div className="font-semibold text-primary text-sm">Permitir Auto-Cadastro Público no Domínio</div>
          <div className="text-xs text-muted">
            Recomendado deixar desativado para que apenas membros convidados acessem o domínio da rede.
          </div>
        </div>
        <input
          type="checkbox"
          checked={Boolean(draft.allow_public_signup)}
          onChange={(e) => onFieldChange('allow_public_signup', e.target.checked)}
        />
      </div>

      <div className={`wl-toggle-row ${!canHidePoweredBy ? 'disabled' : ''}`}>
        <div>
          <div className="font-semibold text-primary text-sm">Exibir assinatura &ldquo;Tecnologia Doctte&rdquo;</div>
          <div className="text-xs text-muted">
            {canHidePoweredBy
              ? 'Seu contrato permite ocultar a menção à Doctte nos rodapés públicos.'
              : 'Disponível para remoção mediante contrato Enterprise.'}
          </div>
        </div>
        <input
          type="checkbox"
          disabled={!canHidePoweredBy}
          checked={canHidePoweredBy ? Boolean(draft.powered_by_visible) : true}
          onChange={(e) => onFieldChange('powered_by_visible', e.target.checked)}
        />
      </div>
    </div>
  );
}
