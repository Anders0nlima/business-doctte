import React, { useState, useEffect, useMemo } from 'react';
import { supabase } from '../lib/supabase';
import { useNavigate } from 'react-router-dom';
import { useBusinessAuth } from '../contexts/BusinessAuthContext';
import { useBranding } from '../contexts/BrandingContext';
import { translateAuthErrorMessage } from '../utils/authSessionHelpers';
import {
  getLoginTimeGreeting,
  resolveLoginLogoUrl,
  buildLoginShortcutDocument,
  getLoginFormCopy,
  validatePasswordConfirmation,
} from '../utils/loginTimeHelpers';
import LoginHeroPanel from '../components/auth/LoginHeroPanel';
import LoginFormCard from '../components/auth/LoginFormCard';
import { toast } from 'sonner';
import './LoginPage.css';

export default function LoginPage() {
  const [mode, setMode] = useState('login'); // 'login' | 'signup' | 'forgot' | 'recovery'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const navigate = useNavigate();

  const {
    user,
    loading: authLoading,
    loadingOrgs,
    isPasswordRecovery,
    clearPasswordRecovery,
    organizations,
    refreshOrganizations,
  } = useBusinessAuth();
  const { branding, isCustomDomain } = useBranding();

  const timeConfig = useMemo(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const timeParam = params.get('time');
      const seasonParam = params.get('season');
      if (timeParam || seasonParam) {
        return getLoginTimeGreeting(timeParam || new Date(), { season: seasonParam });
      }
    }
    return getLoginTimeGreeting();
  }, []);

  const isWhitelabelLogin = isCustomDomain && Boolean(branding?.is_whitelabel);
  const loginBrandTitle = isWhitelabelLogin ? branding.brand_name : 'Business Doctte';
  const shortName = isWhitelabelLogin ? (branding.short_name || branding.brand_name) : 'Business Doctte';
  const allowSignUp = isWhitelabelLogin ? Boolean(branding.allow_public_signup) : true;

  const bgMode = isWhitelabelLogin ? (branding?.login_bg_mode || 'time_of_day') : 'time_of_day';
  const hasCustomBgImage = bgMode === 'custom_image' && Boolean(branding?.login_bg_custom_url);
  const isNeutralBg = bgMode === 'solid_slate' || bgMode === 'solid_neutral';
  const effectiveIsNight = isNeutralBg ? false : (hasCustomBgImage ? true : timeConfig.isNight);

  const heroLogoUrl = resolveLoginLogoUrl(branding, isWhitelabelLogin, effectiveIsNight ? 'dark' : 'light');
  const cardLogoUrl = resolveLoginLogoUrl(branding, isWhitelabelLogin, 'light');
  const { title, subtitle, submitLabel } = getLoginFormCopy(mode, isWhitelabelLogin);

  useEffect(() => {
    if (isPasswordRecovery) {
      setMode('recovery');
      setErrorMsg('');
      setInfoMsg('Defina uma nova senha para acessar sua conta.');
      return;
    }
    if (!authLoading && user && !loadingOrgs) {
      navigate(organizations.length > 0 ? '/' : '/onboarding', { replace: true });
    }
  }, [isPasswordRecovery, authLoading, user, loadingOrgs, organizations, navigate]);

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setErrorMsg('');
    setInfoMsg('');
    setPassword('');
    setConfirmPassword('');
  };

  const handleDownloadShortcut = () => {
    const { filename, content } = buildLoginShortcutDocument(window.location.origin, shortName);
    const blob = new Blob([content], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleAuth = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');

    if (mode === 'forgot') {
      if (!email.trim()) {
        setErrorMsg('Informe seu e-mail corporativo.');
        return;
      }
      setLoading(true);
      try {
        const redirectTo = `${window.location.origin}/login`;
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo });
        if (error) throw error;
        setInfoMsg('Link de recuperação enviado para o seu e-mail. Verifique também a pasta de spam.');
        toast.success('E-mail de recuperação enviado.');
      } catch (err) {
        const msg = translateAuthErrorMessage(err);
        setErrorMsg(msg);
        toast.error(msg);
      } finally {
        setLoading(false);
      }
      return;
    }

    if (mode === 'recovery') {
      const validationError = validatePasswordConfirmation(password, confirmPassword, true);
      if (validationError) {
        setErrorMsg(validationError);
        return;
      }
      setLoading(true);
      try {
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        toast.success('Senha atualizada com sucesso!');
        clearPasswordRecovery();
        const orgs = await refreshOrganizations(user, { silent: false });
        navigate(orgs && orgs.length > 0 ? '/' : '/onboarding', { replace: true });
      } catch (err) {
        const msg = translateAuthErrorMessage(err);
        setErrorMsg(msg);
        toast.error(msg);
      } finally {
        setLoading(false);
      }
      return;
    }

    if (!email.trim() || !password) {
      setErrorMsg('Informe e-mail e senha.');
      return;
    }

    if (mode === 'signup') {
      const validationError = validatePasswordConfirmation(password, confirmPassword, false);
      if (validationError) {
        setErrorMsg(validationError);
        return;
      }
    }

    setLoading(true);
    try {
      if (mode === 'signup') {
        const { error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { account_type: 'business' } },
        });
        if (error) throw error;
        toast.success('Conta criada com sucesso! Faça login.');
        setInfoMsg('Conta criada! Entre agora com seu e-mail e senha.');
        setConfirmPassword('');
        setMode('login');
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
        toast.success('Login realizado com sucesso!');
        const orgs = await refreshOrganizations(data.user, { silent: false });
        navigate(orgs && orgs.length > 0 ? '/' : '/onboarding', { replace: true });
      }
    } catch (err) {
      const msg = translateAuthErrorMessage(err);
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const pageBackgroundStyle = isNeutralBg
    ? { backgroundImage: 'none', backgroundColor: '#f1f5f9' }
    : hasCustomBgImage
      ? { backgroundImage: `url(${branding.login_bg_custom_url})` }
      : { backgroundImage: `url(${timeConfig.bgImage})` };

  return (
    <div
      className={`login-page period-${isNeutralBg ? 'morning' : timeConfig.period} ${effectiveIsNight ? 'is-night' : ''} ${isNeutralBg ? 'is-whitelabel-neutral' : ''}`}
      style={pageBackgroundStyle}
    >
      <div className="login-backdrop-tint" />
      <div className="login-layout-wrapper login-animate-in">
        <LoginHeroPanel
          heroLogoUrl={heroLogoUrl}
          loginBrandTitle={loginBrandTitle}
          isWhitelabelLogin={isWhitelabelLogin}
          hasCustomBgImage={hasCustomBgImage}
          isNeutralBg={isNeutralBg}
          timeConfig={timeConfig}
          branding={branding}
        />

        <LoginFormCard
          mode={mode}
          title={title}
          subtitle={subtitle}
          submitLabel={submitLabel}
          cardLogoUrl={cardLogoUrl}
          loginBrandTitle={loginBrandTitle}
          isWhitelabelLogin={isWhitelabelLogin}
          email={email}
          password={password}
          confirmPassword={confirmPassword}
          showPassword={showPassword}
          loading={loading}
          errorMsg={errorMsg}
          infoMsg={infoMsg}
          allowSignUp={allowSignUp}
          poweredByVisible={branding?.powered_by_visible !== false}
          onEmailChange={(val) => { setEmail(val); if (errorMsg) setErrorMsg(''); }}
          onPasswordChange={(val) => { setPassword(val); if (errorMsg) setErrorMsg(''); }}
          onConfirmPasswordChange={(val) => { setConfirmPassword(val); if (errorMsg) setErrorMsg(''); }}
          onTogglePassword={() => setShowPassword((prev) => !prev)}
          onSwitchMode={switchMode}
          onSubmit={handleAuth}
          onDownloadShortcut={handleDownloadShortcut}
        />
      </div>
    </div>
  );
}
