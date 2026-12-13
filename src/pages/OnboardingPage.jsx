import React, { useState, useEffect } from 'react';
import { useBusinessAuth } from '../contexts/BusinessAuthContext';
import { useBranding } from '../contexts/BrandingContext';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { ArrowRight } from 'lucide-react';
import SelectDropdown from '../components/common/SelectDropdown';
import { toast } from 'sonner';

export default function OnboardingPage() {
  const { organizations, loadingOrgs, createOrganization, connectClinic } = useBusinessAuth();
  const { branding, isCustomDomain } = useBranding();
  const navigate = useNavigate();
  const showCustomBrand = isCustomDomain && Boolean(branding?.is_whitelabel);
  const onbTitle = showCustomBrand ? branding.brand_name : 'Business Doctte';

  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!loadingOrgs && organizations.length > 0 && step === 1 && !loading) {
      navigate('/', { replace: true });
    }
  }, [loadingOrgs, organizations, step, loading, navigate]);

  const [orgName, setOrgName] = useState('');
  const [legalName, setLegalName] = useState('');
  const [taxId, setTaxId] = useState('');
  const [primaryNiche, setPrimaryNiche] = useState('multidisciplinar');

  const [clinicIdentifier, setClinicIdentifier] = useState('');
  const [clinicPin, setClinicPin] = useState('');
  const [ownedClinics, setOwnedClinics] = useState([]);

  useEffect(() => {
    async function loadOwnedClinics() {
      if (step === 2) {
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
              const list = data.map((d) => ({
                ...(d.clinics || {}),
                role: d.role,
              })).filter((c) => Boolean(c.name));
              setOwnedClinics(list);
            }
          }
        } catch (err) {
          console.warn('Erro ao auto-detectar clínicas do usuário:', err);
        }
      }
    }
    loadOwnedClinics();
  }, [step]);

  const handleCreateOrg = async (e) => {
    e.preventDefault();
    if (!orgName.trim()) {
      toast.error('Informe o nome da sua Holding, Grupo Médico ou Rede.');
      return;
    }

    setLoading(true);
    try {
      await createOrganization({
        name: orgName,
        legal_name: legalName,
        tax_id: taxId,
        primary_niche: primaryNiche,
      });
      setStep(2);
    } catch (err) {
      toast.error(err.message || 'Erro ao criar organização.');
    } finally {
      setLoading(false);
    }
  };

  const handleConnectFirstClinic = async (e) => {
    e.preventDefault();
    if (!clinicIdentifier.trim()) {
      navigate('/');
      return;
    }

    setLoading(true);
    try {
      await connectClinic({
        identifier: clinicIdentifier,
        pin: clinicPin || null,
        aliasName: null,
        regionGroup: 'Matriz',
      });
      toast.success('Primeira unidade conectada com sucesso!');
      navigate('/');
    } catch (err) {
      toast.error(err.message || 'Erro ao conectar unidade.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        backgroundColor: 'var(--bg-secondary)',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 24,
      }}
    >
      <div className="card page-enter" style={{ width: '100%', maxWidth: 520, padding: 28 }}>
        <div className="flex items-center gap-3 mb-6">
          {showCustomBrand && branding.logo_light_url ? (
            <img src={branding.logo_light_url} alt={onbTitle} style={{ maxHeight: 32, maxWidth: 180, objectFit: 'contain' }} />
          ) : (
            <>
              {showCustomBrand ? (
                <div
                  style={{
                    width: 28,
                    height: 28,
                    backgroundColor: 'var(--accent-primary)',
                    borderRadius: 'var(--radius-sm)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#ffffff',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                  }}
                >
                  {(onbTitle || 'B').charAt(0).toUpperCase()}
                </div>
              ) : (
                <img
                  src="/logo-business-doctte.png"
                  alt={onbTitle}
                  style={{ width: 30, height: 30, borderRadius: '50%', objectFit: 'contain', flexShrink: 0 }}
                />
              )}
              <div>
                <h2 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>{onbTitle}</h2>
                <span className="text-muted text-xs">Onboarding corporativo</span>
              </div>
            </>
          )}
        </div>

        {step === 1 ? (
          <form onSubmit={handleCreateOrg} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div>
              <h3 className="font-semibold text-primary" style={{ fontSize: 'var(--font-size-md)' }}>
                Criar portfólio empresarial
              </h3>
              <p className="text-xs text-muted" style={{ marginTop: 2 }}>
                Conta guarda-chuva para gerenciar clínicas, filiais ou rede de atendimento.
              </p>
            </div>

            <div className="form-group" style={{ margin: 0 }}>
              <label>Nome do grupo médico / holding *</label>
              <input
                type="text"
                required
                placeholder="Ex: Grupo Hospitalar Paulista"
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="form-group" style={{ margin: 0 }}>
                <label>Razão social (opcional)</label>
                <input
                  type="text"
                  placeholder="Ex: Holding Médica Ltda"
                  value={legalName}
                  onChange={(e) => setLegalName(e.target.value)}
                />
              </div>

              <div className="form-group" style={{ margin: 0 }}>
                <label>CNPJ matriz (opcional)</label>
                <input
                  type="text"
                  placeholder="00.000.000/0001-00"
                  value={taxId}
                  onChange={(e) => setTaxId(e.target.value)}
                />
              </div>
            </div>

            <div className="form-group" style={{ margin: 0 }}>
              <label>Nicho principal</label>
              <SelectDropdown
                value={primaryNiche}
                onChange={setPrimaryNiche}
                ariaLabel="Nicho principal"
                options={[
                  { value: 'multidisciplinar', label: 'Clínica multidisciplinar' },
                  { value: 'oftalmologia', label: 'Oftalmologia' },
                  { value: 'ortopedia', label: 'Ortopedia' },
                  { value: 'dermatologia_estetica', label: 'Dermatologia & Estética' },
                  { value: 'odontologia', label: 'Odontologia' },
                  { value: 'rede_franquias', label: 'Rede de franquias' },
                ]}
              />
            </div>

            <div style={{ paddingTop: 14, borderTop: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'flex-end' }}>
              <button type="submit" disabled={loading} className="btn btn-primary">
                <span>Avançar para conexão</span>
                <ArrowRight size={14} />
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleConnectFirstClinic} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div>
              <h3 className="font-semibold text-primary" style={{ fontSize: 'var(--font-size-md)' }}>
                Conectar primeira clínica
              </h3>
              <p className="text-xs text-muted" style={{ marginTop: 2 }}>
                Informe o Doctte ID (DOC-XXXXXX) e o PIN de pareamento.
              </p>
            </div>

            {ownedClinics.length > 0 && (
              <div style={{ paddingBottom: 10, borderBottom: '1px solid var(--border-subtle)' }}>
                <div className="text-xs font-semibold text-secondary" style={{ marginBottom: 6 }}>
                  Clínicas encontradas na sua conta
                </div>
                <div style={{ maxHeight: 128, overflowY: 'auto' }}>
                  {ownedClinics.map((c, idx) => (
                    <div
                      key={c.id}
                      className="flex items-center justify-between gap-2"
                      style={{
                        padding: '8px 0',
                        borderBottom: idx === ownedClinics.length - 1 ? 'none' : '1px solid var(--border-subtle)',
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
                          setClinicIdentifier(c.short_code || c.id);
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

            <div className="form-group" style={{ margin: 0 }}>
              <label>Doctte ID da clínica</label>
              <input
                type="text"
                placeholder="Ex: DOC-A1B2C3"
                value={clinicIdentifier}
                onChange={(e) => setClinicIdentifier(e.target.value)}
                style={{ fontFamily: 'monospace' }}
              />
            </div>

            <div className="form-group" style={{ margin: 0 }}>
              <label>PIN de pareamento (6 dígitos)</label>
              <input
                type="password"
                maxLength={6}
                placeholder="Ex: 123456"
                value={clinicPin}
                onChange={(e) => setClinicPin(e.target.value)}
                style={{ fontFamily: 'monospace', letterSpacing: '0.1em' }}
              />
            </div>

            <div className="flex items-center justify-between" style={{ paddingTop: 14, borderTop: '1px solid var(--border-subtle)' }}>
              <button
                type="button"
                onClick={() => navigate('/')}
                className="btn btn-ghost btn-sm"
              >
                Conectar depois
              </button>

              <button type="submit" disabled={loading} className="btn btn-primary">
                {loading ? 'Vinculando...' : 'Conectar e concluir'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
