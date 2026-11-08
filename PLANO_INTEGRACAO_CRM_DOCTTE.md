# Plano de Implementação no CRM Doctte — Módulo de Pareamento e Governança Business Doctte

> [!IMPORTANT]
> **Documento de Exportação para o Repositório Principal (`CRM Doctte`):** Este plano contém toda a especificação arquitetural, scripts SQL de governança (RPCs e RLS), serviços e componentes React prontos para implementar no **CRM Doctte** a ponta operacional de conexão com o **Business Doctte** em **todos os 5 cenários de uso**.

---

## 1. Visão Geral: O Papel do CRM Doctte na Conexão com o Business Doctte

Enquanto o **Business Doctte** funciona como o painel executivo da Holding, Rede de Clínicas, Franqueadora ou Agência de Tráfego/Call Center, o **CRM Doctte** é o **titular soberano dos dados da clínica**. 

Assim como no ecossistema da Meta uma Página/Conta comercial possui uma área em *Configurações › Configurar Conta Empresarial* para ver seu ID, copiar credenciais, aprovar solicitações de agências e remover parceiros, o **CRM Doctte** terá em **Configurações › Integrações** a central **"Vínculo ao Business Doctte (Suite Corporativa Multi-Clínica)"**.

---

## 2. Mapeamento Completo dos 5 Cenários de Uso

```mermaid
flowchart TD
    subgraph CRM["CRM Doctte (Configurações › Integrações)"]
        C_CARD["Card: Vínculo ao Business Doctte"]
        C_ID["Exibe Doctte ID (DOC-XXXXXX) + PIN (6 dígitos)\nBotões: Copiar ID | Copiar PIN | Regerar PIN"]
        C_PENDING["Lista: Solicitações Pendentes (pending_approval)\nAções: Escolher Escopo + Aprovar ou Recusar"]
        C_ACTIVE["Lista: Portfólios Conectados (active / suspended)\nAções: Alterar Escopo | Suspender | Revogar Acesso"]
    end

    subgraph BIZ["Business Doctte (Suite Executiva)"]
        B_AUTO["Cenário 1: Auto-Detecção de Clínicas do mesmo Owner"]
        B_PIN["Cenário 2: Conexão Instantânea via ID + PIN"]
        B_REQ["Cenário 3: Solicitação de Acesso apenas com ID"]
        B_SSO["Cenário 4: Deep Link SSO (?switch_clinic=UUID)"]
    end

    B_AUTO -->|Owner em comum| C_ACTIVE
    C_ID -->|Médico envia ID + PIN| B_PIN
    B_PIN -->|Valida PIN| C_ACTIVE
    B_REQ -->|Sem PIN| C_PENDING
    C_PENDING -->|Médico Aprova no CRM| C_ACTIVE
    B_SSO -->|Abre CRM na unidade certa| CRM
```

### Detalhamento de cada Cenário no CRM Doctte:

| # | Cenário | Experiência no CRM Doctte | Experiência no Business Doctte |
| :--- | :--- | :--- | :--- |
| **1** | **Proprietário Unificado (Mesmo Login)** | A clínica já aparece na lista **"Portfólios Conectados"** como `Ativa`, exibindo o nome da Holding do próprio médico. | O sistema auto-detecta a clínica via `clinic_members` e permite vincular com **1 clique**, sem exigir digitação de PIN. |
| **2** | **Conexão por Chave de Pareamento (ID + PIN)** | O médico acessa **Configurações › Integrações**, clica em **Copiar ID** (`DOC-A1B2C3`) e **Copiar PIN** (`849201`) e envia para o gestor. Se desejar, pode clicar em **Regerar PIN** para invalidar códigos antigos. | O gestor insere o ID + PIN e a conexão entra imediatamente como `active`. |
| **3** | **Solicitação de Acesso (Sem PIN — Inbound Request)** | Um banner de destaque amarelo aparece no topo do card: *"O portfólio **[Nome da Holding]** solicitou acesso a esta clínica"*. O médico escolhe qual nível de acesso deseja conceder (`Acesso Total`, `Apenas Analytics`, `Marketing & Leads`, `Apenas Financeiro`) e clica em **Aprovar** ou **Recusar**. | O gestor digita apenas o `DOC-XXXXXX` (sem PIN). O ativo fica como `Aguardando Aprovação` até o médico aprovar no CRM. |
| **4** | **Deep Link & Troca Automática de Unidade (`?switch_clinic=`)** | Quando o usuário abre o CRM vindo do botão *"Abrir no CRM"* do Business Doctte (`?switch_clinic=<clinic_id>`), o CRM lê o parâmetro na URL e alterna automaticamente o contexto para a clínica selecionada. | Em qualquer tela do Business, o gestor clica em **"Abrir no CRM"** e cai diretamente na operação daquela filial. |
| **5** | **Governança de Escopo e Revogação (Kill Switch)** | Na lista **"Portfólios Conectados"**, o médico vê quais Holdings têm acesso à sua clínica, podendo **alterar o nível de acesso** em um dropdown ou clicar em **Revogar Acesso**, cortando a leitura imediatamente. | Assim que revogado no CRM, a clínica desaparece das consultas operacionais daquela Holding no mesmo milissegundo. |

---

## 3. Script SQL de Governança (Executar no Supabase)

Para que o **dono da clínica no CRM Doctte** (que não faz parte de uma Holding de terceiros como membro, mas é dono da clínica) consiga **enxergar solicitações pendentes**, **aprovar/recusar vínculos**, **regerar o PIN** e **revogar o acesso**, adicione esta migration no banco compartilhado:

```sql
-- ============================================================================
-- MIGRATION COMPLEMENTAR: GOVERNANÇA DO CRM DOCTTE SOBRE VÍNCULOS BUSINESS
-- ============================================================================

-- 1. Função auxiliar SECURITY DEFINER para checar se o usuário é Owner/Admin da clínica no CRM
CREATE OR REPLACE FUNCTION public.is_crm_clinic_admin(p_clinic_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.clinic_members
    WHERE clinic_id = p_clinic_id
      AND user_id = auth.uid()
      AND role IN ('owner', 'admin')
      AND is_active = true
  );
END;
$$;

-- 2. Permitir que o Owner/Admin da clínica no CRM veja os vínculos (ativos ou pendentes) da sua clínica
DROP POLICY IF EXISTS "clinic_admins_view_business_links" ON public.business_clinic_assets;
CREATE POLICY "clinic_admins_view_business_links"
  ON public.business_clinic_assets FOR SELECT
  TO authenticated
  USING (public.is_crm_clinic_admin(clinic_id));

-- 3. Permitir que o Owner/Admin da clínica veja o nome das organizações que solicitaram vínculo à sua clínica
DROP POLICY IF EXISTS "clinic_admins_view_requesting_orgs" ON public.business_organizations;
CREATE POLICY "clinic_admins_view_requesting_orgs"
  ON public.business_organizations FOR SELECT
  TO authenticated
  USING (
    id IN (
      SELECT business_id FROM public.business_clinic_assets
      WHERE public.is_crm_clinic_admin(clinic_id)
    )
  );

-- 4. RPC: Regerar PIN de Pareamento da Clínica (Segurança Cenário 2)
CREATE OR REPLACE FUNCTION public.regenerate_clinic_connection_pin(p_clinic_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_new_pin TEXT;
  v_short_code TEXT;
BEGIN
  IF NOT public.is_crm_clinic_admin(p_clinic_id) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Sem permissão de administrador nesta clínica.');
  END IF;

  v_new_pin := LPAD((FLOOR(RANDOM() * 900000) + 100000)::text, 6, '0');

  UPDATE public.clinics
  SET
    business_connection_pin = v_new_pin,
    short_code = COALESCE(short_code, 'DOC-' || UPPER(SUBSTRING(REPLACE(id::text, '-', ''), 1, 6)))
  WHERE id = p_clinic_id
  RETURNING short_code INTO v_short_code;

  RETURN jsonb_build_object(
    'success', true,
    'short_code', v_short_code,
    'new_pin', v_new_pin
  );
END;
$$;

-- 5. RPC: Aprovar, Recusar, Alterar Escopo ou Revogar Vínculo Business pelo CRM (Cenários 3 e 5)
CREATE OR REPLACE FUNCTION public.manage_clinic_business_link(
  p_asset_id UUID,
  p_action TEXT, -- 'approve' | 'reject' | 'revoke' | 'suspend' | 'update_scope'
  p_access_level TEXT DEFAULT 'full_management'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_asset RECORD;
  v_new_status TEXT;
BEGIN
  SELECT * INTO v_asset
  FROM public.business_clinic_assets
  WHERE id = p_asset_id
  LIMIT 1;

  IF v_asset.id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Vínculo não encontrado.');
  END IF;

  IF NOT public.is_crm_clinic_admin(v_asset.clinic_id) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Apenas o proprietário ou administrador da clínica pode gerenciar este vínculo.');
  END IF;

  IF p_access_level NOT IN ('full_management', 'analytics_only', 'marketing_and_leads', 'financial_only') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Nível de acesso inválido.');
  END IF;

  CASE p_action
    WHEN 'approve' THEN v_new_status := 'active';
    WHEN 'reject' THEN v_new_status := 'revoked';
    WHEN 'revoke' THEN v_new_status := 'revoked';
    WHEN 'suspend' THEN v_new_status := 'suspended';
    WHEN 'update_scope' THEN v_new_status := v_asset.connection_status;
    ELSE
      RETURN jsonb_build_object('success', false, 'error', 'Ação desconhecida.');
  END CASE;

  UPDATE public.business_clinic_assets
  SET
    connection_status = v_new_status,
    access_level = p_access_level,
    approved_by = CASE WHEN p_action = 'approve' THEN auth.uid() ELSE approved_by END
  WHERE id = p_asset_id;

  RETURN jsonb_build_object(
    'success', true,
    'asset_id', p_asset_id,
    'status', v_new_status,
    'access_level', p_access_level
  );
END;
$$;
```

---

## 4. Arquitetura de Código no Repositório Principal (`CRM Doctte`)

### Passo 1: Criar o Serviço `src/services/businessConnectionService.js`

Crie este serviço dedicado para encapsular todas as chamadas de pareamento e governança:

```javascript
import { supabase } from '../lib/supabase';

export const ACCESS_LEVEL_LABELS = {
  full_management: 'Gestão Completa (Agenda, Caixa, Leads e KPIs)',
  analytics_only: 'Somente Leitura de Indicadores (Analytics)',
  marketing_and_leads: 'Marketing, Pixels e Caixa de Entrada (Leads)',
  financial_only: 'Somente DRE e Inteligência Financeira',
};

/**
 * Busca as credenciais atuais de pareamento da clínica (short_code e PIN)
 */
export async function getClinicPairingCredentials(clinicId) {
  if (!clinicId || !supabase) return { data: null, error: 'Clínica não identificada' };
  try {
    const { data, error } = await supabase
      .from('clinics')
      .select('id, name, short_code, business_connection_pin')
      .eq('id', clinicId)
      .single();

    if (error) throw error;
    return { data, error: null };
  } catch (err) {
    return { data: null, error: err.message };
  }
}

/**
 * Regera o PIN de 6 dígitos da clínica via RPC segura
 */
export async function regenerateClinicPin(clinicId) {
  if (!clinicId || !supabase) return { data: null, error: 'Clínica não identificada' };
  try {
    const { data, error } = await supabase.rpc('regenerate_clinic_connection_pin', {
      p_clinic_id: clinicId,
    });
    if (error) throw error;
    if (data && data.success === false) throw new Error(data.error);
    return { data, error: null };
  } catch (err) {
    return { data: null, error: err.message };
  }
}

/**
 * Lista todas as Holdings / Portfólios Business conectados ou solicitando acesso à clínica
 */
export async function getClinicBusinessLinks(clinicId) {
  if (!clinicId || !supabase) return { data: [], error: null };
  try {
    const { data, error } = await supabase
      .from('business_clinic_assets')
      .select(`
        id,
        business_id,
        clinic_id,
        alias_name,
        region_group,
        connection_status,
        access_level,
        linked_at,
        business_organizations:business_id (
          id,
          name,
          legal_name,
          tax_id,
          primary_niche
        )
      `)
      .eq('clinic_id', clinicId)
      .neq('connection_status', 'revoked')
      .order('linked_at', { ascending: false });

    if (error) throw error;
    return { data: data || [], error: null };
  } catch (err) {
    return { data: [], error: err.message };
  }
}

/**
 * Aprova, recusa, altera o escopo de permissão ou revoga o acesso de um Business
 */
export async function manageClinicBusinessLink({ assetId, action, accessLevel = 'full_management' }) {
  if (!assetId || !action) return { data: null, error: 'Parâmetros inválidos' };
  try {
    const { data, error } = await supabase.rpc('manage_clinic_business_link', {
      p_asset_id: assetId,
      p_action: action,
      p_access_level: accessLevel,
    });
    if (error) throw error;
    if (data && data.success === false) throw new Error(data.error);
    return { data, error: null };
  } catch (err) {
    return { data: null, error: err.message };
  }
}
```

---

### Passo 2: Criar o Componente `src/components/settings/BusinessDoctteIntegrationCard.jsx`

Seguindo as diretrizes estritas do CRM Doctte (**Slate Clínico**, zero blur, zero gradientes, zero emojis, < 250 linhas):

```jsx
import { useState, useEffect, useCallback } from 'react';
import {
  Building2,
  Copy,
  RefreshCw,
  Check,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Eye,
  EyeOff,
  Lock,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  getClinicPairingCredentials,
  regenerateClinicPin,
  getClinicBusinessLinks,
  manageClinicBusinessLink,
  ACCESS_LEVEL_LABELS,
} from '../../services/businessConnectionService';

export default function BusinessDoctteIntegrationCard({ clinicId }) {
  const [credentials, setCredentials] = useState(null);
  const [links, setLinks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [regeneratingPin, setRegeneratingPin] = useState(false);
  const [showPin, setShowPin] = useState(false);
  const [copiedField, setCopiedField] = useState(null);
  const [selectedScopes, setSelectedScopes] = useState({});

  const loadAll = useCallback(async () => {
    if (!clinicId) return;
    setLoading(true);
    const [credRes, linksRes] = await Promise.all([
      getClinicPairingCredentials(clinicId),
      getClinicBusinessLinks(clinicId),
    ]);

    if (credRes.data) setCredentials(credRes.data);
    if (linksRes.data) {
      setLinks(linksRes.data);
      const scopes = {};
      linksRes.data.forEach((item) => {
        scopes[item.id] = item.access_level || 'full_management';
      });
      setSelectedScopes(scopes);
    }
    setLoading(false);
  }, [clinicId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleCopy = (value, field) => {
    if (!value) return;
    navigator.clipboard.writeText(value);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 2000);
    toast.success(field === 'id' ? 'Doctte Business ID copiado!' : 'PIN de pareamento copiado!');
  };

  const handleRegeneratePin = async () => {
    setRegeneratingPin(true);
    const { data, error } = await regenerateClinicPin(clinicId);
    setRegeneratingPin(false);
    if (error) {
      toast.error(error);
      return;
    }
    setCredentials((prev) => ({
      ...prev,
      short_code: data.short_code,
      business_connection_pin: data.new_pin,
    }));
    setShowPin(true);
    toast.success('Novo PIN de pareamento gerado com sucesso!');
  };

  const handleAction = async (assetId, action) => {
    const accessLevel = selectedScopes[assetId] || 'full_management';
    const { error } = await manageClinicBusinessLink({ assetId, action, accessLevel });
    if (error) {
      toast.error(error);
      return;
    }
    const messages = {
      approve: 'Solicitação aprovada! A organização agora possui acesso.',
      reject: 'Solicitação de acesso recusada.',
      revoke: 'Acesso corporativo revogado imediatamente.',
      update_scope: 'Escopo de permissões atualizado com sucesso.',
    };
    toast.success(messages[action] || 'Vínculo atualizado.');
    loadAll();
  };

  const shortCode = credentials?.short_code || (clinicId ? `DOC-${clinicId.substring(0, 6).toUpperCase()}` : 'DOC-XXXXXX');
  const pin = credentials?.business_connection_pin || '------';
  const pendingLinks = links.filter((l) => l.connection_status === 'pending_approval');
  const activeLinks = links.filter((l) => l.connection_status === 'active' || l.connection_status === 'suspended');

  return (
    <div className="premium-card-group" id="business-doctte-integration-card">
      {/* Cabeçalho */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16, gap: 16, flexWrap: 'wrap' }}>
        <div>
          <h3 className="group-title" style={{ display: 'flex', alignItems: 'center', gap: 8, margin: 0 }}>
            <Building2 size={16} strokeWidth={1.75} />
            Vínculo ao Business Doctte (Suite Corporativa Multi-Clínica)
          </h3>
          <p className="text-muted text-sm" style={{ marginTop: 4, margin: 0 }}>
            Conecte esta unidade à sua Holding, Rede de Clínicas ou Central de Atendimento e governe os níveis de permissão.
          </p>
        </div>
      </div>

      {/* 1. Credenciais de Pareamento (Cenários 1 e 2) */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16, background: '#f8fafc', padding: 16, borderRadius: 8, border: '1px solid #e2e8f0', marginBottom: 16 }}>
        <div>
          <span style={{ fontSize: 11, fontWeight: 600, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'block', marginBottom: 6 }}>
            Seu Doctte Business ID
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <code style={{ fontSize: 14, fontWeight: 700, color: '#0f172a', background: '#ffffff', padding: '6px 12px', borderRadius: 6, border: '1px solid #e2e8f0', fontFamily: 'monospace' }}>
              {shortCode}
            </code>
            <button
              type="button"
              className="btn btn-secondary"
              style={{ padding: '6px 10px', display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}
              onClick={() => handleCopy(shortCode, 'id')}
            >
              {copiedField === 'id' ? <Check size={14} color="#10b981" /> : <Copy size={14} />}
              <span>{copiedField === 'id' ? 'Copiado' : 'Copiar ID'}</span>
            </button>
          </div>
        </div>

        <div>
          <span style={{ fontSize: 11, fontWeight: 600, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'block', marginBottom: 6 }}>
            PIN de Pareamento Seguro (6 Dígitos)
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <code style={{ fontSize: 14, fontWeight: 700, color: '#0f172a', background: '#ffffff', padding: '6px 12px', borderRadius: 6, border: '1px solid #e2e8f0', fontFamily: 'monospace', letterSpacing: '0.15em' }}>
              {showPin ? pin : '••••••'}
            </code>
            <button
              type="button"
              className="btn btn-secondary"
              style={{ padding: '6px 8px' }}
              onClick={() => setShowPin(!showPin)}
              title={showPin ? 'Ocultar PIN' : 'Mostrar PIN'}
            >
              {showPin ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              style={{ padding: '6px 10px', display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}
              onClick={() => handleCopy(pin, 'pin')}
            >
              {copiedField === 'pin' ? <Check size={14} color="#10b981" /> : <Copy size={14} />}
              <span>{copiedField === 'pin' ? 'Copiado' : 'Copiar PIN'}</span>
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              style={{ padding: '6px 8px' }}
              onClick={handleRegeneratePin}
              disabled={regeneratingPin}
              title="Gerar novo PIN (invalida o anterior)"
            >
              <RefreshCw size={14} className={regeneratingPin ? 'spin' : ''} />
            </button>
          </div>
        </div>
      </div>

      {/* 2. Solicitações Pendentes de Acesso (Cenário 3) */}
      {pendingLinks.length > 0 && (
        <div style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 8, padding: 16, marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600, fontSize: 13, color: '#92400e', marginBottom: 10 }}>
            <AlertTriangle size={16} strokeWidth={1.75} />
            <span>Solicitações de Acesso Corporativo Pendentes ({pendingLinks.length})</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {pendingLinks.map((item) => {
              const org = item.business_organizations || {};
              return (
                <div key={item.id} style={{ background: '#ffffff', border: '1px solid #fde68a', borderRadius: 6, padding: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 13, color: '#0f172a' }}>
                      {org.name || 'Organização Business'}
                    </div>
                    <div style={{ fontSize: 12, color: '#475569' }}>
                      CNPJ: {org.tax_id || 'Não informado'} • Solicitado em {new Date(item.linked_at).toLocaleDateString('pt-BR')}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <select
                      value={selectedScopes[item.id] || 'full_management'}
                      onChange={(e) => setSelectedScopes({ ...selectedScopes, [item.id]: e.target.value })}
                      style={{ fontSize: 12, padding: '6px 10px', borderRadius: 6, border: '1px solid #cbd5e1', background: '#ffffff', color: '#0f172a' }}
                    >
                      {Object.entries(ACCESS_LEVEL_LABELS).map(([key, label]) => (
                        <option key={key} value={key}>{label}</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="btn btn-primary"
                      style={{ padding: '6px 12px', fontSize: 12, display: 'flex', alignItems: 'center', gap: 6 }}
                      onClick={() => handleAction(item.id, 'approve')}
                    >
                      <CheckCircle2 size={14} /> Aprovar Acesso
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ padding: '6px 12px', fontSize: 12, color: '#e11d48', display: 'flex', alignItems: 'center', gap: 6 }}
                      onClick={() => handleAction(item.id, 'reject')}
                    >
                      <XCircle size={14} /> Recusar
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 3. Portfólios Conectados e Governança (Cenário 5) */}
      <div>
        <div style={{ fontSize: 12, fontWeight: 600, color: '#334155', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
          <Lock size={14} strokeWidth={1.75} />
          <span>Holdings e Portfólios com Acesso Ativo ({activeLinks.length})</span>
        </div>

        {!loading && activeLinks.length === 0 ? (
          <div style={{ fontSize: 12, color: '#64748b', background: '#f8fafc', padding: 12, borderRadius: 6, border: '1px solid #e2e8f0' }}>
            Nenhum portfólio empresarial externo conectado a esta clínica no momento.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {activeLinks.map((item) => {
              const org = item.business_organizations || {};
              return (
                <div key={item.id} style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 6, padding: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontWeight: 600, fontSize: 13, color: '#0f172a' }}>{org.name || 'Portfólio Business'}</span>
                      <span style={{ fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 4, background: '#ecfdf5', color: '#047857', border: '1px solid #a7f3d0' }}>
                        Conectado
                      </span>
                    </div>
                    <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                      Apelido na Rede: {item.alias_name || 'Padrão'} • Região: {item.region_group || 'Geral'}
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <select
                      value={selectedScopes[item.id] || item.access_level}
                      onChange={(e) => {
                        setSelectedScopes({ ...selectedScopes, [item.id]: e.target.value });
                      }}
                      style={{ fontSize: 12, padding: '6px 10px', borderRadius: 6, border: '1px solid #cbd5e1', background: '#f8fafc', color: '#334155' }}
                    >
                      {Object.entries(ACCESS_LEVEL_LABELS).map(([key, label]) => (
                        <option key={key} value={key}>{label}</option>
                      ))}
                    </select>

                    {selectedScopes[item.id] !== item.access_level && (
                      <button
                        type="button"
                        className="btn btn-primary"
                        style={{ padding: '6px 10px', fontSize: 12 }}
                        onClick={() => handleAction(item.id, 'update_scope')}
                      >
                        Salvar Escopo
                      </button>
                    )}

                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ padding: '6px 12px', fontSize: 12, color: '#e11d48', borderColor: '#fecdd3' }}
                      onClick={() => handleAction(item.id, 'revoke')}
                    >
                      Revogar Acesso
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
```

---

### Passo 3: Conectar no `IntegrationsTab.jsx` e `Settings.jsx`

1. Em `src/components/settings/IntegrationsTab.jsx`, importe e renderize o componente no topo da lista:
   ```jsx
   import BusinessDoctteIntegrationCard from './BusinessDoctteIntegrationCard';

   // Dentro do return de IntegrationsTab:
   <BusinessDoctteIntegrationCard clinicId={clinic?.id} />
   ```
2. Em `src/pages/Settings.jsx`, adicione a entrada no índice de busca `SETTINGS_SEARCH_INDEX` para que o médico encontre rapidamente digitando *"Business"*, *"Holding"*, *"PIN"* ou *"DOC-"*:
   ```javascript
   {
     id: 'business-doctte-link',
     title: 'Vínculo ao Business Doctte (Holding / Rede)',
     subtitle: 'Doctte Business ID (DOC-XXXXXX), PIN de Pareamento e aprovação de acesso corporativo',
     path: 'Integrações › Business Doctte',
     tab: 'integrations',
     targetId: 'business-doctte-integration-card',
     icon: Building2,
     keywords: ['business', 'holding', 'rede', 'franquia', 'pin', 'pareamento', 'doc-', 'id da clinica', 'multi-clinica']
   }
   ```

---

### Passo 4: Suporte ao Deep Link `?switch_clinic=<clinic_id>` (Cenário 4)

No `src/contexts/AuthContext.jsx` do CRM Doctte, ao inicializar a lista de clínicas do usuário, verifique se a URL contém `?switch_clinic=`:

```javascript
// Dentro do efeito que carrega as clínicas do usuário no AuthContext.jsx:
const params = new URLSearchParams(window.location.search);
const targetSwitchClinic = params.get('switch_clinic');

if (targetSwitchClinic && userClinics.some((c) => c.id === targetSwitchClinic)) {
  setActiveClinicId(targetSwitchClinic);
  localStorage.setItem('doctte_active_clinic_id', targetSwitchClinic);
  // Limpa o parâmetro da URL sem recarregar a página
  window.history.replaceState({}, '', window.location.pathname);
}
```

---

## 5. Roteiro de Execução Rápida no Repositório CRM Doctte

- [ ] **1.** Executar a migration SQL da Seção 3 no Supabase (`is_crm_clinic_admin`, `regenerate_clinic_connection_pin` e `manage_clinic_business_link`).
- [ ] **2.** Criar `src/services/businessConnectionService.js`.
- [ ] **3.** Criar `src/components/settings/BusinessDoctteIntegrationCard.jsx`.
- [ ] **4.** Substituir o card estático em `src/components/settings/IntegrationsTab.jsx` pelo novo `<BusinessDoctteIntegrationCard clinicId={clinic?.id} />`.
- [ ] **5.** Adicionar suporte ao query param `?switch_clinic=` no `AuthContext.jsx`.
- [ ] **6.** Rodar `npm run pre-deploy` no CRM Doctte para validar lint, testes unitários e build.
