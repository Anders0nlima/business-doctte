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
  ExternalLink,
  LogOut,
} from 'lucide-react';
import { useBusinessAuth } from '../../contexts/BusinessAuthContext';
import { useBranding } from '../../contexts/BrandingContext';
import './Sidebar.css';

export default function Sidebar() {
  const { user, signOut } = useBusinessAuth();
  const { branding, effectiveCrmOrigin } = useBranding();

  const isWhitelabel = Boolean(branding?.is_whitelabel);
  const brandTitle = isWhitelabel ? branding.brand_name : 'Business Doctte';
  const brandSubtitle = isWhitelabel ? (branding.tagline || 'Gestão Corporativa') : 'Meta Suite Saúde';
  const brandInitial = (brandTitle || 'B').trim().charAt(0).toUpperCase();
  const crmLinkLabel = isWhitelabel ? `Abrir no ${branding.short_name || branding.brand_name}` : 'Abrir no CRM Doctte';

  return (
    <aside className="business-sidebar">
      <div>
        {/* Top Brand Header */}
        <div className="sidebar-brand-header">
          <div className="flex items-center gap-2 min-w-0">
            {isWhitelabel && branding.logo_light_url ? (
              <img
                src={branding.logo_light_url}
                alt={brandTitle}
                style={{ maxHeight: 28, maxWidth: 168, objectFit: 'contain' }}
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
                  <span className="sidebar-brand-title truncate" style={{ display: 'block' }}>
                    {brandTitle}
                  </span>
                  <span className="sidebar-brand-subtitle truncate">
                    {brandSubtitle}
                  </span>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Navigation Section */}
        <div className="sidebar-nav-container">
          <div>
            <div className="sidebar-group-title">
              Gestão Centralizada
            </div>
            <nav className="sidebar-nav-list">
              <NavLink
                to="/"
                end
                className={({ isActive }) => `sidebar-nav-item ${isActive ? 'active' : ''}`}
              >
                <LayoutDashboard className="w-4 h-4" strokeWidth={1.75} />
                <span>Visão Geral Executiva</span>
              </NavLink>

              <NavLink
                to="/inbox"
                className={({ isActive }) => `sidebar-nav-item ${isActive ? 'active' : ''}`}
              >
                <Inbox className="w-4 h-4" strokeWidth={1.75} />
                <div className="flex-1 flex items-center justify-between">
                  <span>Caixa de Entrada</span>
                  <span className="badge badge-neutral">
                    Omnichannel
                  </span>
                </div>
              </NavLink>

              <NavLink
                to="/marketing"
                className={({ isActive }) => `sidebar-nav-item ${isActive ? 'active' : ''}`}
              >
                <Megaphone className="w-4 h-4" strokeWidth={1.75} />
                <span>Tráfego, Pixels & CAPI</span>
              </NavLink>

              <NavLink
                to="/dre"
                className={({ isActive }) => `sidebar-nav-item ${isActive ? 'active' : ''}`}
              >
                <LineChart className="w-4 h-4" strokeWidth={1.75} />
                <span>DRE Multi-Clínica</span>
              </NavLink>

              <NavLink
                to="/virtual-queue"
                className={({ isActive }) => `sidebar-nav-item ${isActive ? 'active' : ''}`}
              >
                <Video className="w-4 h-4" strokeWidth={1.75} />
                <div className="flex-1 flex items-center justify-between">
                  <span>Fila Virtual</span>
                  <span className="badge badge-blue">
                    Telemed
                  </span>
                </div>
              </NavLink>

              <NavLink
                to="/cross-clinic"
                className={({ isActive }) => `sidebar-nav-item ${isActive ? 'active' : ''}`}
              >
                <GitMerge className="w-4 h-4" strokeWidth={1.75} />
                <span>Rede Compartilhada</span>
              </NavLink>
            </nav>
          </div>

          <div>
            <div className="sidebar-group-title">
              Configurações do Negócio
            </div>
            <nav className="sidebar-nav-list">
              <NavLink
                to="/settings/assets"
                className={({ isActive }) => `sidebar-nav-item ${isActive ? 'active' : ''}`}
              >
                <Building className="w-4 h-4" strokeWidth={1.75} />
                <span>Clínicas Vinculadas</span>
              </NavLink>

              <NavLink
                to="/settings/members"
                className={({ isActive }) => `sidebar-nav-item ${isActive ? 'active' : ''}`}
              >
                <Users className="w-4 h-4" strokeWidth={1.75} />
                <span>Pessoas e Permissões</span>
              </NavLink>

              <NavLink
                to="/settings/whitelabel"
                className={({ isActive }) => `sidebar-nav-item ${isActive ? 'active' : ''}`}
              >
                <Palette className="w-4 h-4" strokeWidth={1.75} />
                <span>Identidade & Marca</span>
              </NavLink>

              <NavLink
                to="/subscriptions"
                className={({ isActive }) => `sidebar-nav-item ${isActive ? 'active' : ''}`}
              >
                <CreditCard className="w-4 h-4" strokeWidth={1.75} />
                <span>Assinaturas & Faturamento</span>
              </NavLink>
            </nav>
          </div>
        </div>
      </div>

      {/* Bottom Section */}
      <div className="sidebar-bottom-section">
        {/* Direct Link to CRM Doctte */}
        <a
          href={effectiveCrmOrigin}
          target="_blank"
          rel="noopener noreferrer"
          className="sidebar-crm-link"
        >
          <span>{crmLinkLabel}</span>
          <ExternalLink style={{ width: 14, height: 14, color: 'var(--text-muted)' }} />
        </a>

        {/* User Card & Logout */}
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
          >
            <LogOut style={{ width: 16, height: 16 }} />
          </button>
        </div>
      </div>
    </aside>
  );
}
