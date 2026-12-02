import React, { useState, useEffect } from 'react';
import { useBusinessAuth } from '../../contexts/BusinessAuthContext';
import { supabase } from '../../lib/supabase';
import { X, Building2, ShieldCheck, CheckCircle2 } from 'lucide-react';
import { formatShortCode, isValidConnectionPin } from '../../utils/multiClinicHelpers';
import { toast } from 'sonner';

export default function ConnectClinicModal({ isOpen, onClose }) {
  const { connectClinic, connectedClinics } = useBusinessAuth();

  const [identifier, setIdentifier] = useState('');
  const [pin, setPin] = useState('');
  const [aliasName, setAliasName] = useState('');
  const [regionGroup, setRegionGroup] = useState('');
  const [loading, setLoading] = useState(false);
  const [ownedClinics, setOwnedClinics] = useState([]);

  const linkedClinicIds = new Set(
    (connectedClinics || [])
      .filter((a) => a.connection_status === 'active' || a.connection_status === 'pending_approval')
      .map((a) => a.clinic_id)
  );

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
    <div className="modal-overlay">
      <div className="modal-box" style={{ maxWidth: 520 }}>
        {/* Modal Header */}
        <div className="modal-header">
          <div className="flex items-center gap-2">
            <Building2 style={{ width: 18, height: 18, color: 'var(--text-secondary)' }} strokeWidth={1.75} />
            <h2>Conectar Ativo / Clínica por ID</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="modal-close"
          >
            <X style={{ width: 16, height: 16 }} />
          </button>
        </div>

        {/* Modal Form */}
        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            <div
              style={{
                backgroundColor: 'var(--bg-secondary)',
                border: '1px solid var(--border-light)',
                borderRadius: 'var(--radius-sm)',
                padding: '12px 14px',
                fontSize: '0.75rem',
                color: 'var(--text-secondary)',
                marginBottom: 16,
              }}
            >
              <div className="font-semibold text-primary flex items-center gap-2" style={{ marginBottom: 4 }}>
                <ShieldCheck style={{ width: 15, height: 15, color: 'var(--accent-primary)' }} />
                Como funciona a conexão (Estilo Meta Business Suite):
              </div>
              <p>
                Insira o <strong>Doctte ID</strong> da clínica (UUID ou código <code style={{ backgroundColor: 'white', padding: '1px 4px', border: '1px solid var(--border-light)', borderRadius: 4 }}>DOC-XXXXXX</code>) e o PIN de pareamento gerado nas configurações da unidade.
              </p>
            </div>

            {ownedClinics.some((c) => !linkedClinicIds.has(c.id)) && (
              <div
                style={{
                  backgroundColor: 'var(--info-bg)',
                  border: '1px solid var(--info-border)',
                  borderRadius: 'var(--radius-sm)',
                  padding: 12,
                  fontSize: '0.75rem',
                  marginBottom: 16,
                }}
              >
                <div className="font-semibold text-primary flex items-center gap-2" style={{ marginBottom: 8 }}>
                  <CheckCircle2 style={{ width: 15, height: 15, color: 'var(--info)' }} />
                  <span>Clínicas disponíveis que você administra no CRM:</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 140, overflowY: 'auto' }}>
                  {ownedClinics
                    .filter((c) => !linkedClinicIds.has(c.id))
                    .map((c) => (
                    <div
                      key={c.id}
                      className="flex items-center justify-between"
                      style={{
                        backgroundColor: '#ffffff',
                        padding: '6px 10px',
                        borderRadius: 'var(--radius-sm)',
                        border: '1px solid var(--border-light)',
                      }}
                    >
                      <div className="truncate" style={{ marginRight: 8 }}>
                        <span className="font-semibold text-primary">{c.name}</span>
                        <span className="text-muted text-xs" style={{ marginLeft: 6, fontFamily: 'monospace' }}>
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
                        className="btn btn-primary"
                        style={{ padding: '3px 8px', fontSize: '0.6875rem' }}
                      >
                        Selecionar
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="form-group">
              <label>Doctte ID da Clínica *</label>
              <input
                type="text"
                required
                placeholder="Ex: DOC-A1B2C3 ou 40fe2c34-..."
                value={identifier}
                onChange={handleIdentifierChange}
                style={{ fontFamily: 'monospace' }}
              />
              <span className="text-muted" style={{ fontSize: '0.6875rem', marginTop: 2 }}>
                Encontrado em <em>Configurações &gt; Código de Integração</em> no CRM da clínica.
              </span>
            </div>

            <div className="form-group">
              <label>PIN de Pareamento da Clínica (6 dígitos)</label>
              <input
                type="password"
                maxLength={6}
                placeholder="Ex: 849201"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                style={{ fontFamily: 'monospace', letterSpacing: '0.1em' }}
              />
              <span className="text-muted" style={{ fontSize: '0.6875rem', marginTop: 2 }}>
                Opcional se você já for o dono/administrador dessa clínica no CRM Doctte.
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="form-group">
                <label>Apelido da Unidade na Rede</label>
                <input
                  type="text"
                  placeholder="Ex: Unidade Jardins"
                  value={aliasName}
                  onChange={(e) => setAliasName(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label>Agrupador Regional</label>
                <input
                  type="text"
                  placeholder="Ex: São Paulo / Sul"
                  value={regionGroup}
                  onChange={(e) => setRegionGroup(e.target.value)}
                />
              </div>
            </div>
          </div>

          {/* Modal Footer */}
          <div className="modal-footer">
            <button
              type="button"
              onClick={onClose}
              className="btn btn-secondary"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading}
              className="btn btn-primary"
            >
              {loading ? 'Validando Vínculo...' : 'Conectar Ativo'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
