import React from 'react';
import { NavLink, Link } from 'react-router-dom';
import {
  LayoutDashboard,
  Inbox,
  Megaphone,
  LineChart,
  GitMerge,
  Settings,
  Building,
  Users,
  ExternalLink,
  LogOut,
  ShieldAlert,
} from 'lucide-react';
import { useBusinessAuth } from '../../contexts/BusinessAuthContext';
import { CRM_APP_URL } from '../../lib/supabase';

export default function Sidebar() {
  const { user, signOut, currentOrg } = useBusinessAuth();

  const navItemClass = ({ isActive }) =>
    `flex items-center gap-3 px-3 py-2 text-xs font-medium rounded transition-colors ${
      isActive
        ? 'bg-slate-200 text-slate-900 font-semibold'
        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
    }`;

  return (
    <aside className="w-60 bg-white border-r border-slate-200 flex flex-col justify-between shrink-0 select-none">
      <div>
        {/* Top Brand Header */}
        <div className="h-14 px-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 bg-slate-900 rounded flex items-center justify-center text-white text-xs font-bold">
              B
            </div>
            <div>
              <span className="text-sm font-bold tracking-tight text-slate-900">
                Business Doctte
              </span>
              <span className="block text-[10px] text-slate-400 uppercase font-medium">
                Meta Suite Saúde
              </span>
            </div>
          </div>
        </div>

        {/* Navigation Section */}
        <div className="p-3 space-y-6">
          <div>
            <div className="px-3 pb-1 text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
              Gestão Centralizada
            </div>
            <nav className="space-y-0.5">
              <NavLink to="/" end className={navItemClass}>
                <LayoutDashboard className="w-4 h-4" strokeWidth={1.75} />
                <span>Visão Geral Executiva</span>
              </NavLink>

              <NavLink to="/inbox" className={navItemClass}>
                <Inbox className="w-4 h-4" strokeWidth={1.75} />
                <div className="flex-1 flex items-center justify-between">
                  <span>Caixa de Entrada</span>
                  <span className="text-[10px] px-1.5 py-0.2 bg-slate-100 text-slate-600 rounded">
                    Omnichannel
                  </span>
                </div>
              </NavLink>

              <NavLink to="/marketing" className={navItemClass}>
                <Megaphone className="w-4 h-4" strokeWidth={1.75} />
                <span>Tráfego, Pixels & CAPI</span>
              </NavLink>

              <NavLink to="/dre" className={navItemClass}>
                <LineChart className="w-4 h-4" strokeWidth={1.75} />
                <span>DRE Multi-Clínica</span>
              </NavLink>

              <NavLink to="/cross-clinic" className={navItemClass}>
                <GitMerge className="w-4 h-4" strokeWidth={1.75} />
                <span>Rede Compartilhada</span>
              </NavLink>
            </nav>
          </div>

          <div>
            <div className="px-3 pb-1 text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
              Configurações do Negócio
            </div>
            <nav className="space-y-0.5">
              <NavLink to="/settings/assets" className={navItemClass}>
                <Building className="w-4 h-4" strokeWidth={1.75} />
                <span>Clínicas Vinculadas</span>
              </NavLink>

              <NavLink to="/settings/members" className={navItemClass}>
                <Users className="w-4 h-4" strokeWidth={1.75} />
                <span>Pessoas e Permissões</span>
              </NavLink>
            </nav>
          </div>
        </div>
      </div>

      {/* Bottom Section */}
      <div className="p-3 border-t border-slate-200 space-y-2">
        {/* Direct Link to CRM Doctte */}
        <a
          href={CRM_APP_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-between px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded hover:bg-slate-100 transition-colors"
        >
          <span>Abrir no CRM Doctte</span>
          <ExternalLink className="w-3.5 h-3.5 text-slate-500" />
        </a>

        {/* User Card & Logout */}
        <div className="flex items-center justify-between pt-2 px-1">
          <div className="truncate max-w-[140px]">
            <div className="text-xs font-semibold text-slate-800 truncate">
              {user?.user_metadata?.full_name || user?.email?.split('@')[0]}
            </div>
            <div className="text-[10px] text-slate-400 truncate">{user?.email}</div>
          </div>
          <button
            type="button"
            onClick={signOut}
            title="Sair do Business Doctte"
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded hover:bg-slate-100 transition-colors"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </aside>
  );
}
