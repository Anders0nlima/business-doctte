import React, { useState } from 'react';
import { Plus, RefreshCw, Trash2, Copy, Check, Star } from 'lucide-react';
import { toast } from 'sonner';
import AddDomainModal from './AddDomainModal';
import './WhitelabelDomainsSection.css';

const SCOPE_LABELS = {
  crm: 'CRM & Paciente',
  business: 'Business Holding',
  booking_portal: 'Portal Agendamento',
  patient_app: 'App Paciente',
};

function renderDnsStatusBadge(status) {
  switch (status) {
    case 'active':
      return <span className="badge badge-green">Ativo</span>;
    case 'verifying':
      return <span className="badge badge-blue">Propagando DNS</span>;
    case 'ssl_error':
      return <span className="badge badge-red">Erro SSL / DNS</span>;
    case 'disabled':
      return <span className="badge badge-neutral">Desativado</span>;
    default:
      return <span className="badge badge-orange">Pendente DNS</span>;
  }
}

export default function WhitelabelDomainsSection({
  domains = [],
  entitlements,
  verifyingDomainId,
  verifyTelemetryByDomain = {},
  onAddDomain,
  onVerifyDomain,
  onSetPrimary,
  onRemoveDomain,
}) {
  const [modalOpen, setModalOpen] = useState(false);
  const [copiedKey, setCopiedKey] = useState(null);

  const maxDomains = entitlements?.max_custom_domains ?? 2;
  const activeCount = domains.filter((d) => d.dns_status !== 'disabled').length;
  const canAddMore = activeCount < maxDomains;

  const copyValue = (text, key) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    toast.success('Valor DNS copiado!');
    setTimeout(() => setCopiedKey(null), 1800);
  };

  return (
    <div className="wl-domains-section">
      <div className="wl-domains-topbar">
        <div>
          <h3 className="text-md font-semibold text-primary">Domínios próprios & DNS</h3>
          <p className="text-xs text-muted">
            Uso atual: <strong>{activeCount} / {maxDomains}</strong> domínios customizados.
          </p>
        </div>

        <button
          type="button"
          className="btn btn-primary btn-sm"
          disabled={!canAddMore}
          onClick={() => setModalOpen(true)}
          title={canAddMore ? 'Adicionar novo domínio' : 'Limite de domínios atingido'}
        >
          <Plus size={13} />
          <span>Adicionar domínio</span>
        </button>
      </div>

      {domains.length === 0 ? (
        <div className="wl-domains-empty">
          <div className="font-semibold text-primary text-sm">Nenhum domínio cadastrado</div>
          <p className="text-xs text-muted" style={{ maxWidth: 380 }}>
            Adicione um subdomínio como <code>crm.suaclinica.com.br</code> para acesso com sua marca.
          </p>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={!canAddMore}
            onClick={() => setModalOpen(true)}
          >
            Cadastrar primeiro domínio
          </button>
        </div>
      ) : (
        <div className="wl-domains-list">
          {domains.map((dom) => {
            const isVerifying = verifyingDomainId === dom.id;
            const txtHost = `_doctte-verify.${dom.hostname}`;
            return (
              <div key={dom.id} className="wl-domain-item">
                <div className="wl-domain-card-head">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="wl-domain-host">{dom.hostname}</span>
                    <span className="badge badge-neutral badge-tag">{SCOPE_LABELS[dom.app_scope] || dom.app_scope}</span>
                    {renderDnsStatusBadge(dom.dns_status)}
                    {dom.is_primary && (
                      <span className="badge badge-blue">Principal</span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {!dom.is_primary && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => onSetPrimary(dom.id)}
                        title="Definir como principal"
                      >
                        <Star size={13} />
                        <span>Principal</span>
                      </button>
                    )}

                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={isVerifying}
                      onClick={() => onVerifyDomain(dom.id)}
                    >
                      <RefreshCw size={13} className={isVerifying ? 'animate-spin' : ''} />
                      <span>{isVerifying ? 'Verificando...' : 'Verificar DNS'}</span>
                    </button>

                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      title="Remover domínio"
                      aria-label={`Remover ${dom.hostname}`}
                      onClick={() => onRemoveDomain(dom.id)}
                    >
                      <Trash2 size={14} color="var(--danger)" />
                    </button>
                  </div>
                </div>

                <table className="wl-dns-table">
                  <thead>
                    <tr>
                      <th>Tipo</th>
                      <th>Nome / Host</th>
                      <th>Destino / Valor</th>
                      <th style={{ width: 44 }}></th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td><strong>CNAME</strong></td>
                      <td><span className="wl-dns-code">{dom.hostname}</span></td>
                      <td><span className="wl-dns-code">{dom.cname_target}</span></td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => copyValue(dom.cname_target, `${dom.id}-cname`)}
                          title="Copiar destino CNAME"
                        >
                          {copiedKey === `${dom.id}-cname` ? <Check size={13} color="var(--success)" /> : <Copy size={13} />}
                        </button>
                      </td>
                    </tr>
                    <tr>
                      <td><strong>TXT</strong></td>
                      <td><span className="wl-dns-code">{txtHost}</span></td>
                      <td><span className="wl-dns-code">{dom.verification_token}</span></td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => copyValue(dom.verification_token, `${dom.id}-txt`)}
                          title="Copiar token TXT"
                        >
                          {copiedKey === `${dom.id}-txt` ? <Check size={13} color="var(--success)" /> : <Copy size={13} />}
                        </button>
                      </td>
                    </tr>
                  </tbody>
                </table>

                {dom.dns_error_message && dom.dns_status !== 'active' && (
                  <div className="wl-dns-diag">
                    <span className="status-dot warning" aria-hidden="true" />
                    <span>{dom.dns_error_message}</span>
                  </div>
                )}

                {verifyTelemetryByDomain[dom.id]?.authProvisioning?.enabled === false &&
                  dom.dns_status === 'active' && (
                    <div className="wl-dns-note">
                      Domínio ativo na Vercel. Adicione <code>{`https://${dom.hostname}/**`}</code> nas Redirect URLs do
                      Supabase Auth (<code>SUPABASE_MANAGEMENT_TOKEN</code> ausente).
                    </div>
                  )}

                {verifyTelemetryByDomain[dom.id]?.authProvisioning?.synced &&
                  verifyTelemetryByDomain[dom.id]?.authProvisioning?.addedUrls?.length > 0 &&
                  dom.dns_status === 'active' && (
                    <div className="wl-dns-note">
                      Domínio provisionado na Vercel e Redirect URLs liberadas automaticamente no Supabase Auth.
                    </div>
                  )}
              </div>
            );
          })}
        </div>
      )}

      <AddDomainModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onAdd={onAddDomain}
      />
    </div>
  );
}
