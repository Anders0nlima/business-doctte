import React, { useState } from 'react';
import { Copy, Check } from 'lucide-react';
import { toast } from 'sonner';

/**
 * Componente exportável para exibir o Doctte Business ID e PIN de pareamento no CRM.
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
      <h4 className="font-semibold text-primary" style={{ fontSize: 'var(--font-size-md)', marginBottom: 4 }}>
        Vincular ao Business Doctte
      </h4>
      <p className="text-xs text-muted" style={{ marginBottom: 16 }}>
        Compartilhe o ID e o PIN abaixo com os gestores autorizados da sua holding.
      </p>

      <div
        className="grid grid-cols-2 gap-4"
        style={{
          padding: '14px 0',
          borderTop: '1px solid var(--border-subtle)',
          borderBottom: '1px solid var(--border-subtle)',
        }}
      >
        <div>
          <span className="text-xs text-muted font-medium" style={{ display: 'block', marginBottom: 4 }}>
            Doctte Business ID
          </span>
          <div className="flex items-center gap-2">
            <span style={{ fontFamily: 'monospace', fontSize: '0.875rem', fontWeight: 700, color: 'var(--text-primary)' }}>
              {shortCode}
            </span>
            <button
              type="button"
              onClick={() => copyToClipboard(shortCode, 'code')}
              className="btn btn-ghost btn-sm"
              title="Copiar ID"
            >
              {copiedCode ? <Check size={14} color="var(--success)" /> : <Copy size={14} />}
            </button>
          </div>
        </div>

        <div>
          <span className="text-xs text-muted font-medium" style={{ display: 'block', marginBottom: 4 }}>
            PIN de pareamento
          </span>
          <div className="flex items-center gap-2">
            <span style={{ fontFamily: 'monospace', fontSize: '0.875rem', fontWeight: 700, color: 'var(--text-primary)', letterSpacing: '0.08em' }}>
              {pin}
            </span>
            <button
              type="button"
              onClick={() => copyToClipboard(pin, 'pin')}
              className="btn btn-ghost btn-sm"
              title="Copiar PIN"
            >
              {copiedPin ? <Check size={14} color="var(--success)" /> : <Copy size={14} />}
            </button>
          </div>
        </div>
      </div>

      <div className="text-xs text-muted" style={{ marginTop: 12 }}>
        O vínculo libera visão consolidada apenas conforme os escopos autorizados.
      </div>
    </div>
  );
}
