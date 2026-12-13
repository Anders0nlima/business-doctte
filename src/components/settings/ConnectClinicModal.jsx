import React, { useState, useEffect } from 'react';
import { useBusinessAuth } from '../../contexts/BusinessAuthContext';
import { supabase } from '../../lib/supabase';
import { X } from 'lucide-react';
import { formatShortCode, isValidConnectionPin } from '../../utils/multiClinicHelpers';
import { useModalEscape } from '../../hooks/useModalEscape';
import { toast } from 'sonner';

export default function ConnectClinicModal({ isOpen, onClose }) {
  const { connectClinic, connectedClinics } = useBusinessAuth();

  const [identifier, setIdentifier] = useState('');
  const [pin, setPin] = useState('');
  const [aliasName, setAliasName] = useState('');
  const [regionGroup, setRegionGroup] = useState('');
  const [loading, setLoading] = useState(false);
  const [ownedClinics, setOwnedClinics] = useState([]);

  useModalEscape(isOpen, onClose);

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

  const availableOwnedClinics = ownedClinics.filter((c) => !linkedClinicIds.has(c.id));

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
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-box"
        style={{ maxWidth: 520 }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Conectar clínica por ID"
      >
        <div className="modal-header">
          <div>
            <h2>Conectar clínica por ID</h2>
            <p className="text-xs text-muted" style={{ marginTop: 2 }}>
              Use o Doctte ID (DOC-XXXXXX) e o PIN gerado nas configurações da unidade.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="modal-close"
            aria-label="Fechar modal"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            {availableOwnedClinics.length > 0 && (
              <div style={{ marginBottom: 16, paddingBottom: 12, borderBottom: '1px solid var(--border-subtle)' }}>
                <div className="text-xs font-semibold text-secondary" style={{ marginBottom: 8 }}>
                  Clínicas administradas disponíveis
                </div>
                <div style={{ maxHeight: 140, overflowY: 'auto' }}>
                  {availableOwnedClinics.map((c, idx) => (
                    <div
                      key={c.id}
                      className="flex items-center justify-between gap-2"
                      style={{
                        padding: '8px 0',
                        borderBottom: idx === availableOwnedClinics.length - 1 ? 'none' : '1px solid var(--border-subtle)',
                      }}
                    >
                      <div className="truncate min-w-0">
                        <span className="font-medium text-primary text-xs">{c.name}</span>
                        <span className="text-muted text-xs" style={{ marginLeft: 8, fontFamily: 'monospace' }}>
                          {c.short_code || c.id?.substring(0, 8)}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setIdentifier(c.short_code || c.id);
                          if (c.business_connection_pin) {
                            setPin(c.business_connection_pin);
                          }
                          toast.info(`Clínica ${c.name} selecionada.`);
                        }}
                        className="btn btn-secondary btn-sm"
                      >
                        Selecionar
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="form-group">
              <label>Doctte ID da clínica *</label>
              <input
                type="text"
                required
                placeholder="Ex: DOC-A1B2C3 ou UUID"
                value={identifier}
                onChange={handleIdentifierChange}
                style={{ fontFamily: 'monospace' }}
              />
            </div>

            <div className="form-group">
              <label>PIN de pareamento (6 dígitos)</label>
              <input
                type="password"
                maxLength={6}
                placeholder="Opcional se você for administrador no CRM"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                style={{ fontFamily: 'monospace', letterSpacing: '0.1em' }}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>Apelido na rede</label>
                <input
                  type="text"
                  placeholder="Ex: Unidade Jardins"
                  value={aliasName}
                  onChange={(e) => setAliasName(e.target.value)}
                />
              </div>

              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>Agrupador regional</label>
                <input
                  type="text"
                  placeholder="Ex: São Paulo / Sul"
                  value={regionGroup}
                  onChange={(e) => setRegionGroup(e.target.value)}
                />
              </div>
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" onClick={onClose} className="btn btn-secondary">
              Cancelar
            </button>
            <button type="submit" disabled={loading} className="btn btn-primary">
              {loading ? 'Validando...' : 'Conectar clínica'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
