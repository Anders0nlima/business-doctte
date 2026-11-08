import React, { useState, useEffect } from 'react';
import { useBusinessAuth } from '../contexts/BusinessAuthContext';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { Building2, Plus, ShieldCheck, ArrowRight, CheckCircle2, Sparkles } from 'lucide-react';
import { toast } from 'sonner';

export default function OnboardingPage() {
  const { createOrganization, connectClinic } = useBusinessAuth();
  const navigate = useNavigate();

  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);

  // Step 1: Organization Data
  const [orgName, setOrgName] = useState('');
  const [legalName, setLegalName] = useState('');
  const [taxId, setTaxId] = useState('');
  const [primaryNiche, setPrimaryNiche] = useState('multidisciplinar');
  const [createdOrg, setCreatedOrg] = useState(null);

  // Step 2: First Clinic Link & Auto-Detection
  const [clinicIdentifier, setClinicIdentifier] = useState('');
  const [clinicPin, setClinicPin] = useState('');
  const [ownedClinics, setOwnedClinics] = useState([]);
  const [loadingOwned, setLoadingOwned] = useState(false);

  useEffect(() => {
    async function loadOwnedClinics() {
      if (step === 2) {
        setLoadingOwned(true);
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
              if (list.length > 0 && !clinicIdentifier) {
                setClinicIdentifier(list[0].short_code || list[0].id);
              }
            }
          }
        } catch (err) {
          console.warn('Erro ao auto-detectar clínicas do usuário:', err);
        } finally {
          setLoadingOwned(false);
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
      const org = await createOrganization({
        name: orgName,
        legal_name: legalName,
        tax_id: taxId,
        primary_niche: primaryNiche,
      });
      setCreatedOrg(org);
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
      // Pode pular se desejar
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
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center p-6">
      <div className="w-full max-w-lg bg-white border border-slate-200 rounded-lg p-8 shadow-sm">
        <div className="flex items-center gap-2 mb-6">
          <div className="w-7 h-7 bg-slate-900 rounded flex items-center justify-center text-white text-xs font-bold">
            B
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">Business Doctte</h2>
            <span className="text-[11px] text-slate-400">Onboarding Corporativo</span>
          </div>
        </div>

        {step === 1 ? (
          <form onSubmit={handleCreateOrg} className="space-y-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Criar Portfólio Empresarial (Business Account)
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Uma conta guarda-chuva para gerenciar todas as suas clínicas, filiais ou clientes de tráfego.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nome do Grupo Médico / Holding / Rede *
              </label>
              <input
                type="text"
                required
                placeholder="Ex: Grupo Hospitalar Paulista ou Rede Doctte"
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                className="w-full text-xs px-3 py-2 border border-slate-300 rounded focus:outline-none focus:border-slate-600"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Razão Social (Opcional)
                </label>
                <input
                  type="text"
                  placeholder="Ex: Holding Médica Ltda"
                  value={legalName}
                  onChange={(e) => setLegalName(e.target.value)}
                  className="w-full text-xs px-3 py-2 border border-slate-300 rounded focus:outline-none focus:border-slate-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  CNPJ Matriz (Opcional)
                </label>
                <input
                  type="text"
                  placeholder="00.000.000/0001-00"
                  value={taxId}
                  onChange={(e) => setTaxId(e.target.value)}
                  className="w-full text-xs px-3 py-2 border border-slate-300 rounded focus:outline-none focus:border-slate-600"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nicho Principal
              </label>
              <select
                value={primaryNiche}
                onChange={(e) => setPrimaryNiche(e.target.value)}
                className="w-full text-xs px-3 py-2 border border-slate-300 rounded bg-white text-slate-800"
              >
                <option value="multidisciplinar">Clínica Multidisciplinar</option>
                <option value="oftalmologia">Oftalmologia</option>
                <option value="ortopedia">Ortopedia</option>
                <option value="dermatologia_estetica">Dermatologia & Estética</option>
                <option value="odontologia">Odontologia</option>
                <option value="rede_franquias">Rede de Franquias</option>
              </select>
            </div>

            <div className="pt-4 border-t border-slate-200 flex justify-end">
              <button
                type="submit"
                disabled={loading}
                className="flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded hover:bg-slate-800 transition-colors disabled:opacity-50"
              >
                <span>Avançar para Conexão de Ativos</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleConnectFirstClinic} className="space-y-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Conecte a Primeira Clínica ao Portfólio
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Insira o Doctte ID (`DOC-XXXXXX`) da clínica e o PIN de Pareamento para liberar dados em tempo real.
              </p>
            </div>

            {ownedClinics.length > 0 && (
              <div className="bg-blue-50 border border-blue-200 rounded p-3 text-xs space-y-2">
                <div className="font-semibold text-blue-900 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />
                  <span>Clínicas encontradas na sua conta CRM:</span>
                </div>
                <div className="space-y-1.5">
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
                          setClinicIdentifier(c.short_code || c.id);
                          toast.info(`Clínica ${c.name} selecionada!`);
                        }}
                        className="px-2.5 py-1 bg-slate-900 text-white rounded text-[10px] font-semibold hover:bg-slate-800 shrink-0"
                      >
                        Selecionar
                      </button>
                    </div>
                  ))}
                </div>
                <p className="text-[10px] text-blue-700">
                  Como você é proprietário desta clínica, o PIN é preenchido ou validado automaticamente pelo banco.
                </p>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Doctte ID da Clínica (Código ou UUID)
              </label>
              <input
                type="text"
                placeholder="Ex: DOC-A1B2C3"
                value={clinicIdentifier}
                onChange={(e) => setClinicIdentifier(e.target.value)}
                className="w-full text-xs px-3 py-2 border border-slate-300 rounded focus:outline-none focus:border-slate-600 font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                PIN de Pareamento da Clínica (6 dígitos)
              </label>
              <input
                type="password"
                maxLength={6}
                placeholder="Ex: 123456"
                value={clinicPin}
                onChange={(e) => setClinicPin(e.target.value)}
                className="w-full text-xs px-3 py-2 border border-slate-300 rounded focus:outline-none focus:border-slate-600 font-mono tracking-widest"
              />
            </div>

            <div className="pt-4 border-t border-slate-200 flex items-center justify-between">
              <button
                type="button"
                onClick={() => navigate('/')}
                className="text-xs text-slate-500 hover:text-slate-800 underline"
              >
                Conectar depois e ir ao Painel
              </button>

              <button
                type="submit"
                disabled={loading}
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded hover:bg-slate-800 transition-colors disabled:opacity-50"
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
