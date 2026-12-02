import React, { useState } from 'react';
import { Copy, Check, ShieldCheck, Building2 } from 'lucide-react';
import { toast } from 'sonner';

/**
 * Componente exportável para ser exibido na tela de Configurações do CRM Doctte.
 * Mostra o Doctte Business ID (short_code ou UUID) e o PIN de pareamento da unidade.
 */
export default function CrmConnectionCard({ clinic }) {
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedPin, setCopiedPin] = useState(false);

  const shortCode = clinic?.short_code || `DOC-${clinic?.id?.substring(0, 6)?.toUpperCase() || 'XXXXXX'}`;
  const pin = clinic?.business_connection_pin || '******';

  const copyToClipboard = (text, type) => {
    navigator.clipboard.writeText(text);
    if (type === 'code') {
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
      toast.success('Doctte Business ID copiado!');
    } else {
      setCopiedPin(true);
      setTimeout(() => setCopiedPin(false), 2000);
      toast.success('PIN de pareamento copiado!');
    }
  };

  return (
    <div className="card" style={{ maxWidth: 560 }}>
      <div className="flex items-center gap-2 mb-2">
        <Building2 style={{ width: 18, height: 18, color: 'var(--text-primary)' }} strokeWidth={1.5} />
        <h4 className="font-bold text-primary" style={{ fontSize: '0.9375rem' }}>
          Vincular ao Business Doctte (Suite de Negócios)
        </h4>
      </div>
      <p className="text-xs text-muted mb-4">
        Utilize as credenciais abaixo para conectar esta clínica à sua Holding, Grupo Médico ou Central de Atendimento no <strong>Business Doctte</strong>.
      </p>

      <div
        className="grid grid-cols-2 gap-4 mb-3"
        style={{
          backgroundColor: 'var(--bg-secondary)',
          border: '1px solid var(--border-light)',
          borderRadius: 'var(--radius-sm)',
          padding: 16,
        }}
      >
        <div>
          <span
            className="text-xs text-muted font-semibold"
            style={{ display: 'block', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 4 }}
          >
            Seu Doctte Business ID
          </span>
          <div className="flex items-center gap-2">
            <span
              style={{
                fontFamily: 'monospace',
                fontSize: '0.875rem',
                fontWeight: 700,
                color: 'var(--text-primary)',
                backgroundColor: 'var(--bg-primary)',
                padding: '4px 8px',
                border: '1px solid var(--border-light)',
                borderRadius: 'var(--radius-sm)',
              }}
            >
              {shortCode}
            </span>
            <button
              type="button"
              onClick={() => copyToClipboard(shortCode, 'code')}
              className="btn btn-ghost"
              style={{ padding: 6 }}
              title="Copiar ID"
            >
              {copiedCode ? (
                <Check style={{ width: 15, height: 15, color: 'var(--success)' }} />
              ) : (
                <Copy style={{ width: 15, height: 15 }} />
              )}
            </button>
          </div>
        </div>

        <div>
          <span
            className="text-xs text-muted font-semibold"
            style={{ display: 'block', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 4 }}
          >
            PIN de Pareamento Seguro
          </span>
          <div className="flex items-center gap-2">
            <span
              style={{
                fontFamily: 'monospace',
                fontSize: '0.875rem',
                fontWeight: 700,
                color: 'var(--text-primary)',
                backgroundColor: 'var(--bg-primary)',
                padding: '4px 8px',
                border: '1px solid var(--border-light)',
                borderRadius: 'var(--radius-sm)',
                letterSpacing: '0.08em',
              }}
            >
              {pin}
            </span>
            <button
              type="button"
              onClick={() => copyToClipboard(pin, 'pin')}
              className="btn btn-ghost"
              style={{ padding: 6 }}
              title="Copiar PIN"
            >
              {copiedPin ? (
                <Check style={{ width: 15, height: 15, color: 'var(--success)' }} />
              ) : (
                <Copy style={{ width: 15, height: 15 }} />
              )}
            </button>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 text-xs text-muted">
        <ShieldCheck style={{ width: 15, height: 15, color: 'var(--accent-primary)', flexShrink: 0 }} />
        <span>
          O compartilhamento concede acesso consolidado aos gestores corporativos autorizados por você.
        </span>
      </div>
    </div>
  );
}
