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
    <div className="bg-white border border-slate-200 rounded-lg p-5 max-w-xl">
      <div className="flex items-center gap-2 mb-2">
        <Building2 className="w-5 h-5 text-slate-800" strokeWidth={1.5} />
        <h4 className="text-sm font-bold text-slate-900">
          Vincular ao Business Doctte (Suite de Negócios)
        </h4>
      </div>
      <p className="text-xs text-slate-500 mb-4">
        Utilize as credenciais abaixo para conectar esta clínica à sua Holding, Grupo Médico ou Central de Atendimento no <strong>Business Doctte</strong>.
      </p>

      <div className="grid grid-cols-2 gap-4 bg-slate-50 border border-slate-200 rounded p-4 mb-3">
        <div>
          <span className="block text-[10px] font-semibold text-slate-400 uppercase tracking-wider mb-1">
            Seu Doctte Business ID
          </span>
          <div className="flex items-center gap-2">
            <span className="font-mono text-sm font-bold text-slate-900 bg-white px-2 py-1 border border-slate-200 rounded">
              {shortCode}
            </span>
            <button
              type="button"
              onClick={() => copyToClipboard(shortCode, 'code')}
              className="p-1.5 text-slate-500 hover:text-slate-800 rounded hover:bg-slate-200 transition-colors"
              title="Copiar ID"
            >
              {copiedCode ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div>
          <span className="block text-[10px] font-semibold text-slate-400 uppercase tracking-wider mb-1">
            PIN de Pareamento Seguro
          </span>
          <div className="flex items-center gap-2">
            <span className="font-mono text-sm font-bold text-slate-900 bg-white px-2 py-1 border border-slate-200 rounded tracking-wider">
              {pin}
            </span>
            <button
              type="button"
              onClick={() => copyToClipboard(pin, 'pin')}
              className="p-1.5 text-slate-500 hover:text-slate-800 rounded hover:bg-slate-200 transition-colors"
              title="Copiar PIN"
            >
              {copiedPin ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 text-[11px] text-slate-500">
        <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0" />
        <span>
          O compartilhamento concede acesso consolidado aos gestores corporativos autorizados por você.
        </span>
      </div>
    </div>
  );
}
