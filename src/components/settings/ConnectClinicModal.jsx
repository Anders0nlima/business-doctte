import React, { useState, useEffect } from 'react';
import { useBusinessAuth } from '../../contexts/BusinessAuthContext';
import { supabase } from '../../lib/supabase';
import { X, Building2, KeyRound, ShieldCheck, CheckCircle2 } from 'lucide-react';
import { formatShortCode, isValidShortCode, isValidConnectionPin } from '../../utils/multiClinicHelpers';
import { toast } from 'sonner';

export default function ConnectClinicModal({ isOpen, onClose }) {
  const { connectClinic } = useBusinessAuth();

  const [identifier, setIdentifier] = useState('');
  const [pin, setPin] = useState('');
  const [aliasName, setAliasName] = useState('');
  const [regionGroup, setRegionGroup] = useState('');
  const [loading, setLoading] = useState(false);
  const [ownedClinics, setOwnedClinics] = useState([]);

  useEffect(() => {
    async function loadOwned() {
      if (isOpen) {
        try {
          const { data: { user } } = await supabase.auth.getUser();
          if (user) {
            const { data } = await supabase
              .from('clinic_members')
              .select(`
                clinic_id,
                role,
                clinics:clinic_id (
                  id,
                  name,
                  short_code,
                  business_connection_pin
                )
              `)
              .eq('user_id', user.id)
              .in('role', ['owner', 'admin']);

            if (data && data.length > 0) {
              const list = data
                .map((d) => ({ ...(d.clinics || {}), role: d.role }))
                .filter((c) => Boolean(c.name));
              setOwnedClinics(list);
            }
          }
        } catch (err) {
          console.warn('Erro ao carregar clínicas administradas:', err);
        }
      }
    }
    loadOwned();
  }, [isOpen]);

  if (!isOpen) return null;

  const handleIdentifierChange = (e) => {
    const val = e.target.value.trim();
    // Auto-formata se o usuário começar com DOC ou digitar letras/números
    if (!val.includes('-') && val.length <= 6) {
      setIdentifier(formatShortCode(val) || val);
    } else {
      setIdentifier(val);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!identifier) {
      toast.error('Informe o UUID ou o Código da clínica (ex: DOC-A1B2C3).');
      return;
    }

    if (pin && !isValidConnectionPin(pin)) {
      toast.error('O PIN de conexão deve conter exatamente 6 dígitos numéricos.');
      return;
    }

    setLoading(true);
    try {
      const res = await connectClinic({
        identifier,
        pin: pin || null,
        aliasName: aliasName || null,
        regionGroup: regionGroup || null,
      });

      if (res && res.success === false) {
        toast.error(res.error || 'Falha ao conectar clínica.');
      } else {
        const msg = res?.status === 'active'
          ? `Clínica "${res.clinic_name}" conectada com sucesso!`
          : `Solicitação enviada para "${res.clinic_name}". Aguardando aprovação.`;
        toast.success(msg);
        onClose();
        setIdentifier('');
        setPin('');
        setAliasName('');
        setRegionGroup('');
      }
    } catch (err) {
      toast.error(err.message || 'Erro inesperado ao conectar clínica.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-lg w-full max-w-lg shadow-sm overflow-hidden">
        {/* Modal Header */}
        <div className="h-14 px-6 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-slate-700" strokeWidth={1.75} />
            <h3 className="text-sm font-bold text-slate-900">
              Conectar Ativo / Clínica por ID
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 p-1 rounded"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="bg-slate-50 border border-slate-200 rounded p-3 text-xs text-slate-600 space-y-1">
            <div className="font-semibold text-slate-800 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-blue-600" />
              Como funciona a conexão (Estilo Meta Business Suite):
            </div>
            <p>
              Insira o <strong>Doctte ID</strong> da clínica (UUID ou código <code className="bg-white px-1 border border-slate-200 rounded">DOC-XXXXXX</code>) e o PIN de pareamento gerado nas configurações da unidade.
            </p>
          </div>

          {ownedClinics.length > 0 && (
            <div className="bg-blue-50 border border-blue-200 rounded p-3 text-xs space-y-2">
              <div className="font-semibold text-blue-900 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />
                <span>Clínicas que você já administra no CRM:</span>
              </div>
              <div className="space-y-1.5 max-h-36 overflow-y-auto">
                {ownedClinics.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between bg-white p-2 rounded border border-blue-100 hover:border-blue-300 transition-colors"
                  >
                    <div className="truncate mr-2">
                      <span className="font-semibold text-slate-800">{c.name}</span>
                      <span className="ml-1.5 font-mono text-[10px] text-slate-500">
                        [{c.short_code || c.id?.substring(0, 8)}]
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setIdentifier(c.short_code || c.id);
                        if (c.business_connection_pin) {
                          setPin(c.business_connection_pin);
                        }
                        toast.info(`Clínica ${c.name} selecionada!`);
                      }}
                      className="px-2.5 py-1 bg-slate-900 text-white rounded text-[10px] font-semibold hover:bg-slate-800 shrink-0"
                    >
                      Selecionar
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Doctte ID da Clínica *
            </label>
            <input
              type="text"
              required
              placeholder="Ex: DOC-A1B2C3 ou 40fe2c34-..."
              value={identifier}
              onChange={handleIdentifierChange}
              className="w-full text-xs px-3 py-2 border border-slate-300 rounded focus:outline-none focus:border-slate-600 font-mono"
            />
            <span className="text-[11px] text-slate-400 mt-1 block">
              Encontrado em <em>Configurações &gt; Código de Integração</em> no CRM da clínica.
            </span>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              PIN de Pareamento da Clínica (6 dígitos)
            </label>
            <input
              type="password"
              maxLength={6}
              placeholder="Ex: 849201"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              className="w-full text-xs px-3 py-2 border border-slate-300 rounded focus:outline-none focus:border-slate-600 font-mono tracking-widest"
            />
            <span className="text-[11px] text-slate-400 mt-1 block">
              Opcional se você já for o dono/administrador dessa clínica no CRM Doctte.
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Apelido da Unidade na Rede
              </label>
              <input
                type="text"
                placeholder="Ex: Unidade Jardins"
                value={aliasName}
                onChange={(e) => setAliasName(e.target.value)}
                className="w-full text-xs px-3 py-2 border border-slate-300 rounded focus:outline-none focus:border-slate-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Agrupador Regional
              </label>
              <input
                type="text"
                placeholder="Ex: São Paulo / Sul"
                value={regionGroup}
                onChange={(e) => setRegionGroup(e.target.value)}
                className="w-full text-xs px-3 py-2 border border-slate-300 rounded focus:outline-none focus:border-slate-600"
              />
            </div>
          </div>

          {/* Modal Footer */}
          <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded hover:bg-slate-50 transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded hover:bg-slate-800 transition-colors disabled:opacity-50"
            >
              {loading ? 'Validando Vínculo...' : 'Conectar Ativo'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
