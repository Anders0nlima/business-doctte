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
      return <span className="badge badge-green">Ativo & Verificado</span>;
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
          <h3 className="text-lg font-semibold text-primary">Domínios Próprios & DNS</h3>
          <p className="text-xs text-muted">
            Uso atual: <strong>{activeCount} / {maxDomains}</strong> domínios customizados liberados no plano.
          </p>
        </div>

        <button
          type="button"
          className="btn btn-primary"
          disabled={!canAddMore}
          onClick={() => setModalOpen(true)}
          title={canAddMore ? 'Adicionar novo domínio' : 'Limite de domínios atingido'}
        >
          <Plus style={{ width: 14, height: 14 }} />
          <span>Adicionar Domínio</span>
        </button>
      </div>

      {domains.length === 0 ? (
        <div className="wl-domains-empty">
          <div className="font-semibold text-primary text-sm">Nenhum domínio customizado cadastrado</div>
          <p className="text-xs text-muted" style={{ maxWidth: 420 }}>
            Adicione um subdomínio como <code>crm.suaclinica.com.br</code> para que equipe e pacientes acessem sob sua marca.
          </p>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={!canAddMore}
            onClick={() => setModalOpen(true)}
          >
            Cadastrar Primeiro Domínio
          </button>
        </div>
      ) : (
        domains.map((dom) => {
          const isVerifying = verifyingDomainId === dom.id;
          const txtHost = `_doctte-verify.${dom.hostname}`;
          return (
            <div key={dom.id} className="wl-domain-card">
              <div className="wl-domain-card-head">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="wl-domain-host">{dom.hostname}</span>
                  <span className="badge badge-neutral">{SCOPE_LABELS[dom.app_scope] || dom.app_scope}</span>
                  {renderDnsStatusBadge(dom.dns_status)}
                  {dom.is_primary && (
                    <span className="badge badge-blue">Principal</span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {!dom.is_primary && (
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={{ padding: '5px 8px', fontSize: '0.75rem' }}
                      onClick={() => onSetPrimary(dom.id)}
                      title="Definir como domínio principal"
                    >
                      <Star style={{ width: 13, height: 13 }} />
                      <span>Tornar Principal</span>
                    </button>
                  )}

                  <button
                    type="button"
                    className="btn btn-secondary"
                    style={{ padding: '5px 10px', fontSize: '0.75rem' }}
                    disabled={isVerifying}
                    onClick={() => onVerifyDomain(dom.id)}
                  >
                    <RefreshCw style={{ width: 13, height: 13 }} className={isVerifying ? 'animate-spin' : ''} />
                    <span>{isVerifying ? 'Verificando...' : 'Verificar DNS'}</span>
                  </button>

                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ padding: 6 }}
                    title="Remover domínio"
                    onClick={() => onRemoveDomain(dom.id)}
                  >
                    <Trash2 style={{ width: 14, height: 14, color: 'var(--danger)' }} />
                  </button>
                </div>
              </div>

              {/* Tabela de instruções DNS */}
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
                        className="btn btn-ghost"
                        style={{ padding: 4 }}
                        onClick={() => copyValue(dom.cname_target, `${dom.id}-cname`)}
                        title="Copiar destino CNAME"
                      >
                        {copiedKey === `${dom.id}-cname` ? (
                          <Check style={{ width: 13, height: 13, color: 'var(--success)' }} />
                        ) : (
                          <Copy style={{ width: 13, height: 13 }} />
                        )}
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
                        className="btn btn-ghost"
                        style={{ padding: 4 }}
                        onClick={() => copyValue(dom.verification_token, `${dom.id}-txt`)}
                        title="Copiar token TXT"
                      >
                        {copiedKey === `${dom.id}-txt` ? (
                          <Check style={{ width: 13, height: 13, color: 'var(--success)' }} />
                        ) : (
                          <Copy style={{ width: 13, height: 13 }} />
                        )}
                      </button>
                    </td>
                  </tr>
                </tbody>
              </table>

              {dom.dns_error_message && dom.dns_status !== 'active' && (
                <div className="wl-dns-diag">{dom.dns_error_message}</div>
              )}

              {verifyTelemetryByDomain[dom.id]?.vercelProvisioning?.enabled === false &&
                dom.dns_status === 'active' && (
                  <div className="wl-dns-note">
                    DNS válido. Provisionamento automático Vercel aguardando secrets no Supabase (
                    <code>{verifyTelemetryByDomain[dom.id].vercelProvisioning.missingVars?.join(', ') || 'VERCEL_TOKEN'}</code>).
                  </div>
                )}

              {verifyTelemetryByDomain[dom.id]?.vercelProvisioning?.enabled &&
                verifyTelemetryByDomain[dom.id].vercelProvisioning.verified &&
                verifyTelemetryByDomain[dom.id].vercelProvisioning.misconfigured && (
                  <div className="wl-dns-note">
                    Domínio vinculado automaticamente na Vercel. Emissão inicial do certificado SSL em andamento (~1 min).
                  </div>
                )}
            </div>
          );
        })
      )}

      <AddDomainModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onAdd={onAddDomain}
      />
    </div>
  );
}
