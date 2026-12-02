import React, { useState, useEffect } from 'react';
import { useBusinessAuth } from '../contexts/BusinessAuthContext';
import { useBranding } from '../contexts/BrandingContext';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';

export default function OnboardingPage() {
  const { organizations, loadingOrgs, createOrganization, connectClinic } = useBusinessAuth();
  const { branding, isCustomDomain } = useBranding();
  const navigate = useNavigate();
  const showCustomBrand = isCustomDomain && Boolean(branding?.is_whitelabel);
  const onbTitle = showCustomBrand ? branding.brand_name : 'Business Doctte';

  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);

  // Se o usuário já possui organizações previamente cadastradas, redireciona ao painel
  useEffect(() => {
    if (!loadingOrgs && organizations.length > 0 && step === 1 && !loading) {
      navigate('/', { replace: true });
    }
  }, [loadingOrgs, organizations, step, loading, navigate]);

  // Step 1: Organization Data
  const [orgName, setOrgName] = useState('');
  const [legalName, setLegalName] = useState('');
  const [taxId, setTaxId] = useState('');
  const [primaryNiche, setPrimaryNiche] = useState('multidisciplinar');

  // Step 2: First Clinic Link & Auto-Detection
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
      <div className="card" style={{ width: '100%', maxWidth: 520, padding: 32 }}>
        <div className="flex items-center gap-2 mb-6">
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
                <span className="text-muted" style={{ fontSize: '0.6875rem' }}>Onboarding Corporativo</span>
              </div>
            </>
          )}
        </div>

        {step === 1 ? (
          <form onSubmit={handleCreateOrg} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div>
              <h3 className="font-bold text-primary" style={{ fontSize: '0.875rem' }}>
                Criar Portfólio Empresarial (Business Account)
              </h3>
              <p className="text-xs text-muted" style={{ marginTop: 2 }}>
                Uma conta guarda-chuva para gerenciar todas as suas clínicas, filiais ou clientes de tráfego.
              </p>
            </div>

            <div className="form-group" style={{ margin: 0 }}>
              <label>Nome do Grupo Médico / Holding / Rede *</label>
              <input
                type="text"
                required
                placeholder="Ex: Grupo Hospitalar Paulista ou Rede Doctte"
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="form-group" style={{ margin: 0 }}>
                <label>Razão Social (Opcional)</label>
                <input
                  type="text"
                  placeholder="Ex: Holding Médica Ltda"
                  value={legalName}
                  onChange={(e) => setLegalName(e.target.value)}
                />
              </div>

              <div className="form-group" style={{ margin: 0 }}>
                <label>CNPJ Matriz (Opcional)</label>
                <input
                  type="text"
                  placeholder="00.000.000/0001-00"
                  value={taxId}
                  onChange={(e) => setTaxId(e.target.value)}
                />
              </div>
            </div>

            <div className="form-group" style={{ margin: 0 }}>
              <label>Nicho Principal</label>
              <select
                value={primaryNiche}
                onChange={(e) => setPrimaryNiche(e.target.value)}
              >
                <option value="multidisciplinar">Clínica Multidisciplinar</option>
                <option value="oftalmologia">Oftalmologia</option>
                <option value="ortopedia">Ortopedia</option>
                <option value="dermatologia_estetica">Dermatologia & Estética</option>
                <option value="odontologia">Odontologia</option>
                <option value="rede_franquias">Rede de Franquias</option>
              </select>
            </div>

            <div style={{ paddingTop: 16, borderTop: '1px solid var(--border-light)', display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="submit"
                disabled={loading}
                className="btn btn-primary"
                style={{ padding: '8px 16px' }}
              >
                <span>Avançar para Conexão de Ativos</span>
                <ArrowRight style={{ width: 14, height: 14 }} />
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleConnectFirstClinic} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div>
              <h3 className="font-bold text-primary" style={{ fontSize: '0.875rem' }}>
                Conecte a Primeira Clínica ao Portfólio
              </h3>
              <p className="text-xs text-muted" style={{ marginTop: 2 }}>
                Insira o Doctte ID (DOC-XXXXXX) da clínica e o PIN de Pareamento para liberar dados em tempo real.
              </p>
            </div>

            {ownedClinics.length > 0 && (
              <div
                style={{
                  backgroundColor: 'var(--info-bg)',
                  border: '1px solid var(--info-border)',
                  borderRadius: 'var(--radius-sm)',
                  padding: 12,
                  fontSize: '0.75rem',
                }}
              >
                <div className="font-semibold text-primary flex items-center gap-2" style={{ marginBottom: 8 }}>
                  <CheckCircle2 style={{ width: 15, height: 15, color: 'var(--info)' }} />
                  <span>Clínicas encontradas na sua conta CRM:</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 120, overflowY: 'auto' }}>
                  {ownedClinics.map((c) => (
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
                          setClinicIdentifier(c.short_code || c.id);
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
                <p className="text-muted" style={{ fontSize: '0.6875rem', marginTop: 8 }}>
                  Como você é proprietário desta clínica, o PIN é validado diretamente pelo banco.
                </p>
              </div>
            )}

            <div className="form-group" style={{ margin: 0 }}>
              <label>Doctte ID da Clínica (Código ou UUID)</label>
              <input
                type="text"
                placeholder="Ex: DOC-A1B2C3"
                value={clinicIdentifier}
                onChange={(e) => setClinicIdentifier(e.target.value)}
                style={{ fontFamily: 'monospace' }}
              />
            </div>

            <div className="form-group" style={{ margin: 0 }}>
              <label>PIN de Pareamento da Clínica (6 dígitos)</label>
              <input
                type="password"
                maxLength={6}
                placeholder="Ex: 123456"
                value={clinicPin}
                onChange={(e) => setClinicPin(e.target.value)}
                style={{ fontFamily: 'monospace', letterSpacing: '0.1em' }}
              />
            </div>

            <div className="flex items-center justify-between" style={{ paddingTop: 16, borderTop: '1px solid var(--border-light)' }}>
              <button
                type="button"
                onClick={() => navigate('/')}
                className="text-xs text-muted"
                style={{ textDecoration: 'underline' }}
              >
                Conectar depois e ir ao Painel
              </button>

              <button
                type="submit"
                disabled={loading}
                className="btn btn-primary"
                style={{ padding: '8px 16px' }}
              >
                {loading ? 'Vinculando...' : 'Conectar e Concluir'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
