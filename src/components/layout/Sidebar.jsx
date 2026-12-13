import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  Inbox,
  Megaphone,
  LineChart,
  GitMerge,
  Video,
  Building,
  Users,
  Palette,
  CreditCard,
  Tv,
  ExternalLink,
  LogOut,
  X,
} from 'lucide-react';
import { useBusinessAuth } from '../../contexts/BusinessAuthContext';
import { useBranding } from '../../contexts/BrandingContext';
import './Sidebar.css';

const PRIMARY_NAV = [
  { to: '/', label: 'Visão Geral', icon: LayoutDashboard, end: true },
  { to: '/inbox', label: 'Caixa de Entrada', icon: Inbox },
  { to: '/marketing', label: 'Tráfego & CAPI', icon: Megaphone },
  { to: '/dre', label: 'DRE Multi-Clínica', icon: LineChart },
  { to: '/virtual-queue', label: 'Fila Virtual', icon: Video },
  { to: '/cross-clinic', label: 'Rede Compartilhada', icon: GitMerge },
  { to: '/media-hub', label: 'Mídia & Benefícios', icon: Tv },
];

const SETTINGS_NAV = [
  { to: '/settings/assets', label: 'Clínicas Vinculadas', icon: Building },
  { to: '/settings/members', label: 'Pessoas e Permissões', icon: Users },
  { to: '/settings/whitelabel', label: 'Identidade & Marca', icon: Palette },
  { to: '/subscriptions', label: 'Assinaturas', icon: CreditCard },
];

export default function Sidebar({ mobileOpen = false, onCloseMobile }) {
  const { user, signOut } = useBusinessAuth();
  const { branding, effectiveCrmOrigin } = useBranding();

  const isWhitelabel = Boolean(branding?.is_whitelabel);
  const brandTitle = isWhitelabel ? branding.brand_name : 'Business Doctte';
  const brandSubtitle = isWhitelabel ? (branding.tagline || 'Gestão Corporativa') : 'Gestão Multi-Clínica';
  const brandInitial = (brandTitle || 'B').trim().charAt(0).toUpperCase();
  const crmLinkLabel = isWhitelabel ? `Abrir no ${branding.short_name || branding.brand_name}` : 'Abrir no CRM Doctte';

  const handleNavClick = () => {
    onCloseMobile?.();
  };

  return (
    <>
      {mobileOpen && (
        <div
          className="sidebar-mobile-backdrop"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside className={`business-sidebar ${mobileOpen ? 'is-open' : ''}`}>
        <div className="sidebar-top-scroll">
          <div className="sidebar-brand-header">
            <div className="flex items-center gap-2 min-w-0">
              {isWhitelabel && branding.logo_light_url ? (
                <img
                  src={branding.logo_light_url}
                  alt={brandTitle}
                  style={{ maxHeight: 28, maxWidth: 164, objectFit: 'contain' }}
                />
              ) : (
                <>
                  {isWhitelabel ? (
                    <div
                      className="sidebar-brand-icon"
                      style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-contrast-text)' }}
                    >
                      {brandInitial}
                    </div>
                  ) : (
                    <img
                      src="/logo-business-doctte.png"
                      alt={brandTitle}
                      className="sidebar-brand-logo-img"
                    />
                  )}
                  <div className="min-w-0">
                    <span className="sidebar-brand-title truncate">{brandTitle}</span>
                    <span className="sidebar-brand-subtitle truncate">{brandSubtitle}</span>
                  </div>
                </>
              )}
            </div>

            <button
              type="button"
              className="sidebar-mobile-close"
              onClick={onCloseMobile}
              aria-label="Fechar menu"
            >
              <X size={16} />
            </button>
          </div>

          <div className="sidebar-nav-container">
            <div>
              <div className="sidebar-group-title">Gestão Centralizada</div>
              <nav className="sidebar-nav-list">
                {PRIMARY_NAV.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.end}
                      onClick={handleNavClick}
                      className={({ isActive }) => `sidebar-nav-item ${isActive ? 'active' : ''}`}
                    >
                      <Icon size={15} strokeWidth={1.6} />
                      <span>{item.label}</span>
                    </NavLink>
                  );
                })}
              </nav>
            </div>

            <div>
              <div className="sidebar-group-title">Configurações</div>
              <nav className="sidebar-nav-list">
                {SETTINGS_NAV.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      onClick={handleNavClick}
                      className={({ isActive }) => `sidebar-nav-item ${isActive ? 'active' : ''}`}
                    >
                      <Icon size={15} strokeWidth={1.6} />
                      <span>{item.label}</span>
                    </NavLink>
                  );
                })}
              </nav>
            </div>
          </div>
        </div>

        <div className="sidebar-bottom-section">
          <a
            href={effectiveCrmOrigin}
            target="_blank"
            rel="noopener noreferrer"
            className="sidebar-crm-link"
          >
            <span>{crmLinkLabel}</span>
            <ExternalLink size={13} />
          </a>

          <div className="sidebar-user-card">
            <div className="sidebar-user-info">
              <div className="sidebar-user-name">
                {user?.user_metadata?.full_name || user?.email?.split('@')[0]}
              </div>
              <div className="sidebar-user-email">{user?.email}</div>
            </div>
            <button
              type="button"
              onClick={signOut}
              title="Sair do Business Doctte"
              className="sidebar-logout-btn"
              aria-label="Sair"
            >
              <LogOut size={15} />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
