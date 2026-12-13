import React, { useRef } from 'react';
import { Upload, Trash2 } from 'lucide-react';
import './WhitelabelIdentitySection.css';

export default function WhitelabelIdentitySection({
  draft,
  uploadingSlot,
  onFieldChange,
  onUploadSingle,
  onUploadIconBundle,
}) {
  const lightInputRef = useRef(null);
  const darkInputRef = useRef(null);
  const bundleInputRef = useRef(null);

  const handleFilePick = (e, handler) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) handler(file);
  };

  return (
    <div className="wl-section">
      <div>
        <h3 className="text-md font-semibold text-primary">Identidade e logotipos</h3>
        <p className="text-xs text-muted">
          Nome e imagens exibidos no navegador, CRM, portal do paciente e PDFs.
        </p>
      </div>

      <div className="wl-form-grid">
        <div className="form-group" style={{ margin: 0 }}>
          <label>Nome oficial da plataforma *</label>
          <input
            type="text"
            maxLength={60}
            placeholder="Ex: Clínica Vida CRM"
            value={draft.brand_name || ''}
            onChange={(e) => onFieldChange('brand_name', e.target.value)}
          />
        </div>

        <div className="form-group" style={{ margin: 0 }}>
          <label>Nome curto (App / PWA) *</label>
          <input
            type="text"
            maxLength={24}
            placeholder="Ex: VidaMed"
            value={draft.short_name || ''}
            onChange={(e) => onFieldChange('short_name', e.target.value)}
          />
        </div>
      </div>

      <div className="form-group" style={{ margin: 0 }}>
        <label>Subtítulo institucional</label>
        <input
          type="text"
          maxLength={100}
          placeholder="Ex: Gestão Clínica Integrada"
          value={draft.tagline || ''}
          onChange={(e) => onFieldChange('tagline', e.target.value)}
        />
      </div>

      <div className="wl-section-divider" />

      <div className="wl-upload-grid">
        <div className="wl-upload-slot">
          <div className="wl-upload-header">
            <span className="wl-upload-title">Logo principal (fundo claro)</span>
            {draft.logo_light_url && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                title="Remover logo"
                onClick={() => onFieldChange('logo_light_url', null)}
              >
                <Trash2 size={13} color="var(--danger)" />
              </button>
            )}
          </div>

          <div className="wl-upload-preview">
            {draft.logo_light_url ? (
              <img src={draft.logo_light_url} alt="Logo fundo claro" />
            ) : (
              <span className="wl-upload-placeholder">PNG/WEBP transparente (360×90px)</span>
            )}
          </div>

          <input
            ref={lightInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            style={{ display: 'none' }}
            onChange={(e) => handleFilePick(e, (f) => onUploadSingle('logo-light', 'logo_light_url', f))}
          />
          <button
            type="button"
            className="btn btn-secondary"
            style={{ width: '100%' }}
            disabled={uploadingSlot === 'logo-light'}
            onClick={() => lightInputRef.current?.click()}
          >
            <Upload size={14} />
            <span>{uploadingSlot === 'logo-light' ? 'Enviando...' : 'Enviar logo clara'}</span>
          </button>
        </div>

        <div className="wl-upload-slot">
          <div className="wl-upload-header">
            <span className="wl-upload-title">Logo negativa (fundo escuro)</span>
            {draft.logo_dark_url && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                title="Remover logo escura"
                onClick={() => onFieldChange('logo_dark_url', null)}
              >
                <Trash2 size={13} color="var(--danger)" />
              </button>
            )}
          </div>

          <div className="wl-upload-preview wl-upload-preview-dark">
            {draft.logo_dark_url ? (
              <img src={draft.logo_dark_url} alt="Logo fundo escuro" />
            ) : (
              <span className="wl-upload-placeholder" style={{ color: '#94a3b8' }}>
                Usada no topo colorido e login noturno
              </span>
            )}
          </div>

          <input
            ref={darkInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            style={{ display: 'none' }}
            onChange={(e) => handleFilePick(e, (f) => onUploadSingle('logo-dark', 'logo_dark_url', f))}
          />
          <button
            type="button"
            className="btn btn-secondary"
            style={{ width: '100%' }}
            disabled={uploadingSlot === 'logo-dark'}
            onClick={() => darkInputRef.current?.click()}
          >
            <Upload size={14} />
            <span>{uploadingSlot === 'logo-dark' ? 'Enviando...' : 'Enviar logo branca'}</span>
          </button>
        </div>
      </div>

      <div className="wl-section-divider" />

      <div className="wl-bundle-row">
        <div style={{ flex: 1, minWidth: 220 }}>
          <div className="font-semibold text-primary text-sm" style={{ marginBottom: 2 }}>
            Ícone do aplicativo (PWA) e Favicon
          </div>
          <p className="text-xs text-muted">
            Envie imagem quadrada (mín. 512×512 PNG) para gerar Favicon, 192px e 512px.
          </p>
        </div>

        <div className="wl-bundle-thumbs">
          {draft.favicon_url && (
            <div className="wl-bundle-thumb">
              <img src={draft.favicon_url} alt="Favicon" style={{ width: 28, height: 28, padding: 3 }} />
              <span>Favicon</span>
            </div>
          )}
          {draft.pwa_icon_192_url && (
            <div className="wl-bundle-thumb">
              <img src={draft.pwa_icon_192_url} alt="PWA 192" style={{ width: 34, height: 34, padding: 3 }} />
              <span>192px</span>
            </div>
          )}
          {draft.pwa_icon_512_url && (
            <div className="wl-bundle-thumb">
              <img src={draft.pwa_icon_512_url} alt="PWA 512" style={{ width: 40, height: 40, padding: 3 }} />
              <span>512px</span>
            </div>
          )}

          <input
            ref={bundleInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            style={{ display: 'none' }}
            onChange={(e) => handleFilePick(e, onUploadIconBundle)}
          />
          <button
            type="button"
            className="btn btn-secondary"
            disabled={uploadingSlot === 'app_icon_bundle'}
            onClick={() => bundleInputRef.current?.click()}
          >
            <Upload size={14} />
            <span>{uploadingSlot === 'app_icon_bundle' ? 'Gerando...' : 'Enviar ícone'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
