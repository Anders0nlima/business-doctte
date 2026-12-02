import React from 'react';
import {
  Lock,
  Mail,
  ArrowRight,
  Eye,
  EyeOff,
  AlertCircle,
  CheckCircle2,
  Loader2,
  Download,
} from 'lucide-react';

export default function LoginFormCard({
  mode,
  title,
  subtitle,
  submitLabel,
  cardLogoUrl,
  loginBrandTitle,
  isWhitelabelLogin,
  email,
  password,
  confirmPassword,
  showPassword,
  loading,
  errorMsg,
  infoMsg,
  allowSignUp,
  poweredByVisible,
  onEmailChange,
  onPasswordChange,
  onConfirmPasswordChange,
  onTogglePassword,
  onSwitchMode,
  onSubmit,
  onDownloadShortcut,
}) {
  return (
    <div className="login-card-panel">
      <div className="login-container">
        <div className="login-header">
          <div className="login-logo-container">
            {cardLogoUrl ? (
              <div className="login-card-logo-group">
                <img src={cardLogoUrl} alt={loginBrandTitle} className="login-logo-img" />
                {!isWhitelabelLogin && <span className="login-scope-pill is-card">Business</span>}
              </div>
            ) : (
              <span className="login-whitelabel-card-brand">{loginBrandTitle}</span>
            )}
          </div>
          <h2>{title}</h2>
          <p className="login-header-subtitle">{subtitle}</p>
        </div>

        <form onSubmit={onSubmit} className="login-form">
          {mode !== 'recovery' && (
            <div className="login-form-group">
              <label htmlFor="login-email">E-mail Corporativo</label>
              <div className="login-input-wrap">
                <Mail size={15} strokeWidth={1.75} className="login-leading-icon" />
                <input
                  id="login-email"
                  type="email"
                  required
                  autoFocus
                  placeholder="seu.email@clinica.com.br"
                  value={email}
                  onChange={(e) => onEmailChange(e.target.value)}
                />
              </div>
            </div>
          )}

          {mode !== 'forgot' && (
            <div className="login-form-group">
              <label htmlFor="login-password">
                <span>{mode === 'recovery' ? 'Nova Senha' : 'Senha'}</span>
              </label>
              <div className="login-input-wrap">
                <Lock size={15} strokeWidth={1.75} className="login-leading-icon" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => onPasswordChange(e.target.value)}
                />
                <button
                  type="button"
                  className="login-password-toggle"
                  onClick={onTogglePassword}
                  onMouseDown={(e) => e.preventDefault()}
                  tabIndex={-1}
                  aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                >
                  {showPassword ? <EyeOff size={15} strokeWidth={1.75} /> : <Eye size={15} strokeWidth={1.75} />}
                </button>
              </div>
              {mode === 'login' && (
                <button type="button" className="login-forgot-link" onClick={() => onSwitchMode('forgot')}>
                  Esqueci minha senha
                </button>
              )}
            </div>
          )}

          {(mode === 'recovery' || mode === 'signup') && (
            <div className="login-form-group">
              <label htmlFor="login-confirm-password">
                {mode === 'recovery' ? 'Confirmar Nova Senha' : 'Confirmar Senha'}
              </label>
              <div className="login-input-wrap">
                <Lock size={15} strokeWidth={1.75} className="login-leading-icon" />
                <input
                  id="login-confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  placeholder="••••••••"
                  value={confirmPassword}
                  onChange={(e) => onConfirmPasswordChange(e.target.value)}
                />
              </div>
            </div>
          )}

          {errorMsg && (
            <div role="alert" className="login-alert login-alert-error">
              <AlertCircle size={15} strokeWidth={1.75} className="login-alert-icon" />
              <span>{errorMsg}</span>
            </div>
          )}

          {infoMsg && (
            <div role="status" className="login-alert login-alert-success">
              <CheckCircle2 size={15} strokeWidth={1.75} className="login-alert-icon" />
              <span>{infoMsg}</span>
            </div>
          )}

          <button type="submit" disabled={loading} className="login-btn">
            {loading ? (
              <Loader2 size={16} strokeWidth={1.75} className="login-spin" />
            ) : (
              <>
                <span>{submitLabel}</span>
                <ArrowRight size={14} strokeWidth={1.75} />
              </>
            )}
          </button>

          {mode === 'login' && (
            <>
              <div className="login-divider">ou</div>
              <button type="button" className="login-shortcut-btn" onClick={onDownloadShortcut}>
                <Download size={14} strokeWidth={1.75} />
                <span>Baixar atalho de acesso rápido</span>
              </button>
            </>
          )}

          {mode === 'forgot' && (
            <button
              type="button"
              className="login-shortcut-btn"
              onClick={() => onSwitchMode('login')}
              disabled={loading}
            >
              Voltar para o login
            </button>
          )}
        </form>

        {allowSignUp && (mode === 'login' || mode === 'signup') && (
          <p className="login-footer">
            {mode === 'signup' ? 'Já possui conta?' : 'Não possui conta?'}{' '}
            <button
              type="button"
              onClick={() => onSwitchMode(mode === 'signup' ? 'login' : 'signup')}
              className="login-footer-link"
            >
              {mode === 'signup' ? 'Faça login' : 'Criar acesso'}
            </button>
          </p>
        )}

        {isWhitelabelLogin && poweredByVisible && (
          <div className="login-powered-by">Tecnologia Doctte</div>
        )}
      </div>
    </div>
  );
}
