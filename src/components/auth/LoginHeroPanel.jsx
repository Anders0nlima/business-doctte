import React from 'react';
import { Sunrise, Sun, Moon, TreePine } from 'lucide-react';

export default function LoginHeroPanel({
  heroLogoUrl,
  loginBrandTitle,
  isWhitelabelLogin,
  hasCustomBgImage,
  isNeutralBg,
  timeConfig,
  branding,
}) {
  const PeriodIcon = timeConfig.iconName === 'Sunrise'
    ? Sunrise
    : timeConfig.iconName === 'Moon'
      ? Moon
      : Sun;

  return (
    <div className="login-hero-panel">
      <div className="login-hero-brand">
        <div className="login-hero-logo-group">
          {heroLogoUrl ? (
            <img src={heroLogoUrl} alt={loginBrandTitle} className="login-hero-logo" />
          ) : (
            <span className="login-whitelabel-hero-brand">{loginBrandTitle}</span>
          )}
          {!isWhitelabelLogin && (
            <span className="login-scope-pill">Business</span>
          )}
        </div>

        {!hasCustomBgImage && !isNeutralBg && (
          <span className={`login-season-badge ${timeConfig.isChristmas ? 'is-christmas' : ''}`}>
            {timeConfig.isChristmas ? (
              <>
                <TreePine size={14} strokeWidth={1.75} />
                <span>Boas festas</span>
              </>
            ) : (
              <>
                <PeriodIcon size={14} strokeWidth={1.75} />
                <span>{timeConfig.greeting}</span>
              </>
            )}
          </span>
        )}
      </div>

      <h1 className="login-hero-title">
        {isWhitelabelLogin && branding?.login_hero_title
          ? branding.login_hero_title
          : timeConfig.heroTitle}
      </h1>
      <p className="login-hero-subtitle">
        {isWhitelabelLogin && branding?.login_hero_subtitle
          ? branding.login_hero_subtitle
          : timeConfig.heroSubtitle}
      </p>
    </div>
  );
}
