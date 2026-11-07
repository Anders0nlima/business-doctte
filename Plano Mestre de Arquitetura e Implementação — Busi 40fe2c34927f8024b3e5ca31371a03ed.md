# Plano Mestre de Arquitetura e Implementação — Business Doctte

> [!IMPORTANT]
**Documento de Exportação para Novo Repositório:** Este documento contém todo o contexto arquitetural, esquema de banco de dados atual do **CRM Doctte**, scripts SQL de integração e especificações funcionais inspiradas no **Meta Business Suite** para construir o repositório `business-doctte` do zero, 100% integrado à infraestrutura existente.
> 

---

## 1. Visão do Produto: O Conceito "Meta Business Suite" para Saúde

O **Business Doctte** é uma plataforma executiva e operacional de comando centralizado (Holding / Grupo Médico / Rede de Clínicas / Franquias / Gestores de Tráfego e Atendimento). Assim como o **Meta Business Suite (Gerenciador de Negócios)** separa a operação individual de uma página da administração corporativa de múltiplos ativos, o **Business Doctte** funciona como um guarda-chuva sobre múltiplas instâncias do **CRM Doctte**.

### Paralelo Funcional: Meta Business Suite vs. Business Doctte

| Conceito no Meta Business Suite | Equivalente no Business Doctte | Função Prática |
| --- | --- | --- |
| **Portfólio Empresarial (Business Account)** | **Organização Business (`business_organizations`)** | A conta guarda-chuva da Holding, Grupo Médico, Rede de Franquias ou Agência Médica. |
| **Páginas / Contas do Instagram (Ativos)** | **Clínicas Vinculadas (`clinics` / Ativos)** | Unidades físicas ou digitais do CRM Doctte conectadas à conta Business via **ID da Clínica**. |
| **Adicionar Ativo por ID / Solicitar Acesso** | **Conexão Rápida por Doctte ID (`DOC-XXXX` / UUID)** | Fluxo onde o gestor insere o ID da clínica + Código de Vinculação (ou validação automática de propriedade) e conecta os dados instantaneamente. |
| **Pessoas e Permissões por Ativo** | **Membros do Negócio (`business_members`)** | Diretores, gestores de call center, financeiro ou tráfego que recebem acesso granular a clínicas específicas. |
| **Caixa de Entrada Unificada (Meta Inbox)** | **Central Omnichannel Unificada** | Atendimento centralizado de WhatsApp, Leads e Retenção de todas as clínicas conectadas em uma única tela, com filtro por unidade. |
| **Gerenciador de Anúncios & Pixels** | **Central de Aquisição, Meta CAPI & ROI** | Visão consolidada de eventos de conversão (`marketing_integrations`), custo por agendamento e retorno sobre investimento de todas as clínicas. |
| **Insights / Visão Geral Executiva** | **DRE Consolidado & BI Multi-Clínica** | Receita bruta/líquida, ticket médio, ocupação de agenda, no-show e produtividade médica comparada entre unidades. |

---

## . Arquitetura de Conexão com o Banco de Dados (Como Orquestrar entre Dois Repositórios)

### A Estratégia Recomendada: **Shared Supabase Backend (Mesmo Banco, Múltiplos Frontends)**

Para que o **Business Doctte** (em um novo repositório Git) se conecte em tempo real com tudo o que já existe no **CRM Doctte** sem precisar duplicar dados, sincronizar bancos via webhooks lentos ou pedir para o usuário criar outro login:

```mermaid
flowchart TD
    subgraph Frontends["Camada de Aplicações (Repositórios Independentes)"]
        CRM["Repositório 1: CRM Doctte (Operação Clínica)\napp.doctte.com.br"]
        BIZ["Repositório 2: Business Doctte (Suite Executiva)\nbusiness.doctte.com.br"]
    end

    subgraph Backend["Infraestrutura Única Compartilhada (Supabase)"]
        AUTH["Supabase Auth (auth.users)\nLogin Único / SSO Nativo"]
        DB[("PostgreSQL Database\nTabelas Clínicas + Tabelas Business")]
        RLS["Row Level Security (RLS)\nIsolamento por clinic_id e business_id"]
        EDGE["Supabase Edge Functions\nWhatsApp, Asaas, Daily.co, IA, Meta CAPI"]
    end

    CRM -->|VITE_SUPABASE_URL + ANON_KEY| AUTH
    BIZ -->|Mesmas variáveis VITE_SUPABASE_URL + ANON_KEY| AUTH
    AUTH --> RLS
    RLS --> DB
    CRM --> EDGE
    BIZ --> EDGE
```

#### Por que essa é a maneira mais fácil, segura e escalável?

1. **Zero Duplicação de Banco:** Ambos os projetos apontam para o **mesmo projeto Supabase** através das variáveis de ambiente `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`.
2. **Dados 100% em Tempo Real:** Quando uma secretária agenda um paciente ou lança um pagamento no CRM Doctte, o gráfico e a lista no Business Doctte atualizam no mesmo milissegundo (via Supabase Realtime ou consulta direta).
3. **Autenticação Unificada (`auth.users`):** O médico/diretor usa o mesmo e-mail e senha nos dois sistemas.
4. **Segurança e Isolamento via RLS:** O CRM Doctte enxerga apenas a clínica ativa (`clinic_id`), enquanto o Business Doctte consulta múltiplas clínicas simultaneamente (`WHERE clinic_id IN (SELECT clinic_id FROM business_clinic_assets WHERE business_id = ...)`), validado no banco por políticas de segurança (Row Level Security).

---

## 3. Como Funciona a Conexão por ID (Fluxo "Adicionar Clínica por ID")

Inspirado no fluxo *"Configurações do Negócio -> Contas -> Adicionar"* do Meta Business Suite, o sistema terá **3 modos de conexão por ID**:

```mermaid
sequenceDiagram
    participant Gestor as Gestor (no Business Doctte)
    participant BizApp as Business Doctte (Novo Repo)
    participant DB as Supabase RPC (link_clinic_by_id)
    participant CRM as Clínica (no CRM Doctte)

    Gestor->>BizApp: Clica em "+ Conectar Clínica" e digita o ID (UUID ou Código DOC-XXXX)
    BizApp->>DB: Chama RPC connect_clinic_to_business(p_business_id, p_clinic_identifier, p_connection_pin)
    alt Caso 1: Usuário logado já é Owner da Clínica no CRM
        DB-->>BizApp: Vínculo aprovado automaticamente (status = 'active')
        BizApp-->>Gestor: Clínica conectada imediatamente! Dados liberados.
    else Caso 2: Gestor informou o PIN/Token de Pareamento da Clínica
        DB->>DB: Valida p_connection_pin contra clinics.business_connection_code
        DB-->>BizApp: Vínculo aprovado na hora (status = 'active')
        BizApp-->>Gestor: Clínica conectada via Chave de Pareamento!
    else Caso 3: Apenas o ID foi informado (Solicitação de Acesso)
        DB-->>BizApp: Cria solicitação pendente (status = 'pending_approval')
        DB-->>CRM: Exibe alerta nas Configurações da Clínica: "Business X solicitou acesso"
        CRM->>DB: Owner da clínica clica em "Aprovar Conexão"
        DB-->>BizApp: Status muda para 'active' e libera os dados
    end
```

---

## 4. Mapa de Contexto do Banco Atual (Tabelas Existentes no CRM Doctte)

Este é o inventário real das tabelas que **já existem** no banco de dados do CRM Doctte e que o novo repositório `business-doctte` irá consumir:

### 4.1. Núcleo de Multi-Tenancy e Identidade

- `clinics`: Registro mestre de cada clínica.
    - Colunas-chave: `id` (UUID), `name`, `cnpj`, `phone`, `email`, `business_niche`, `subscription_status`, `subscription_tier`, `asaas_customer_id`, `retention_daily_limit`, `telemedicine_mode`, `daily_api_key`, `created_at`.
- `clinic_members`: Relacionamento entre `auth.users` e `clinics`.
    - Colunas-chave: `id`, `clinic_id`, `ser_id`, `role` (`owner`, `admin`, `doctor`, `receptionist`, `technician`, `financial`, `viewer`), `display_name`, `email`, `professional_id`, `visible_modules`, `is_active`, `last_seen_at`.
- `role_permissions`: Matriz granular de permissões por módulo dentro de cada clínica (`clinic_id`, `role`, `module`, `can_view`, `can_create`, `can_edit`, `can_delete`).
- `professionals`: Corpo clínico de cada unidade (`id`, `clinic_id`, `name`, `crm`, `rqe`, `specialty`, `color`, `commission_rate`, `is_active`).

### 4.2. Operação Clínica, Agenda e Telemedicina

- `appointments`: Agendamentos de todas as clínicas.
    - Colunas-chave: `id`, `clinic_id`, `patient_id`, `professional_id`, `date`, `time`, `duration`, `status` (`scheduled`, `confirmed`, `checked_in`, `in_progress`, `completed`, `cancelled`, `no_show`), `procedure_name`, `value`, `payment_status`, `is_return`, `is_telemedicine`, `daily_room_url`.
- `daily_queue`: Fila de atendimento e recepção em tempo real (`id`, `clinic_id`, `appointment_id`, `patient_id`, `professional_id`, `status`, `priority`, `arrival_time`, `start_time`, `end_time`).
- `patients`: Cadastro de pacientes (`id`, `clinic_id`, `name`, `cpf`, `phone`, `email`, `birth_date`, `gender`, `health_insurance`, `origin`, `created_at`).
- `medical_records`: Prontuários eletrônicos (`id`, `clinic_id`, `patient_id`, `professional_id`, `appointment_id`, `created_at`).
- `patient_consent_matrix`: Matriz LGPD de compartilhamento entre clínicas (`patient_id`, `clinic_id`, `granting_specialty`, `receiving_specialty`, `scope`, `revoked_at`) + RPCs existentes: `get_cross_clinic_data`, `get_cross_clinic_alerts`, `get_cross_clinic_timeline`.

### 4.3. Financeiro, Estoque e Faturamento

- `financial_transactions`: Livro-caixa de entradas e saídas.
    - Colunas-chave: `id`, `clinic_id`, `type` (`income`, `expense`), `category`, `description`, `amount`, `date`, `due_date`, `payment_date`, `status` (`paid`, `pending`, `overdue`, `cancelled`), `payment_method` (`pix`, `credit_card`, `debit_card`, `cash`, `boleto`, `insurance`), `patient_id`, `appointment_id`, `professional_id`.
- `estimates` / `packages` / `procedures`: Orçamentos, pacotes de tratamento e tabela de procedimentos por `clinic_id`.
- `stock_items` / `stock_movements`: Controle de insumos e produtos por unidade.

### 4.4. Comercial, Marketing e Omnichannel (WhatsApp)

- `leads`: Funil comercial de captação (`id`, `clinic_id`, `name`, `phone`, `email`, `source`, `stage`, `expected_value`, `notes`, `assigned_to`, `created_at`).
- `whatsapp_messages` / `chat_conversations`: Mensagens e sessões da Evolution API / WhatsApp por `clinic_id`.
- `proactive_messages`: Disparos de retenção, lembretes e retorno (`id`, `clinic_id`, `patient_id`, `status`, `channel`, `sent_at`).
- `marketing_integrations`: Configurações de Meta Pixel, Meta Conversions API (CAPI), Google Ads e eventos de rastreamento por `clinic_id`.

---

## 5. Script SQL de Migração: A Camada "Business Doctte"

Execute este script SQL no **SQL Editor do Supabase** (ou adicione em `supabase/migrations/`). Ele cria toda a infraestrutura necessária para o novo repositório funcionar, sem quebrar nada do CRM atual:

```sql
-- ============================================================================
-- MIGRATION: INFRAESTRUTURA BUSINESS DOCTTE (META BUSINESS SUITE ARCHITECTURE)
-- ============================================================================

-- 1. Adicionar código de conexão rápida na tabela clinics existente
ALTER TABLE public.clinics
ADD COLUMN IF NOT EXISTS short_code TEXT UNIQUE,
ADD COLUMN IF NOT EXISTS business_connection_pin TEXT;

-- Gerar short_code amigável (ex: DOC-A1B2C3) para clínicas existentes que ainda não possuem
UPDATE public.clinics
SET
  short_code = 'DOC-' || UPPER(SUBSTRING(REPLACE(id::text, '-', ''), 1, 6)),
  business_connection_pin = LPAD((FLOOR(RANDOM() * 900000) + 100000)::text, 6, '0')
WHERE short_code IS NULL;

-- Trigger para gerar automaticamente short_code e PIN em novas clínicas
CREATE OR REPLACE FUNCTION public.generate_clinic_short_code()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.short_code IS NULL THEN
    NEW.short_code := 'DOC-' || UPPER(SUBSTRING(REPLACE(NEW.id::text, '-', ''), 1, 6));
  END IF;
  IF NEW.business_connection_pin IS NULL THEN
    NEW.business_connection_pin := LPAD((FLOOR(RANDOM() * 900000) + 100000)::text, 6, '0');
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_generate_clinic_short_code ON public.clinics;
CREATE TRIGGER trg_generate_clinic_short_code
BEFORE INSERT ON public.clinics
FOR EACH ROW EXECUTE FUNCTION public.generate_clinic_short_code();

-- 2. Tabela de Portfólios Empresariais (Equivalente ao Business Manager da Meta)
CREATE TABLE IF NOT EXISTS public.business_organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  legal_name TEXT,
  tax_id TEXT, -- CNPJ da Holding / Rede
  slug TEXT UNIQUE,
  owner_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  logo_url TEXT,
  primary_niche TEXT DEFAULT 'multidisciplinar',
  settings JSONB DEFAULT '{}'::jsonb,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- 3. Tabela de Pessoas do Business (Membros Corporativos)
CREATE TABLE IF NOT EXISTS public.business_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.business_organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT,
  email TEXT,
  business_role TEXT NOT NULL DEFAULT 'analyst'
    CHECK (business_role IN ('business_owner', 'business_admin', 'finance_director', 'marketing_manager', 'call_center_supervisor', 'analyst')),
  has_all_clinics_access BOOLEAN DEFAULT false,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (business_id, user_id)
);

-- 4. Tabela de Clínicas Conectadas ao Business (Ativos Vinculados por ID)
CREATE TABLE IF NOT EXISTS public.business_clinic_assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.business_organizations(id) ON DELETE CASCADE,
  clinic_id UUID NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
  alias_name TEXT, -- Nome customizado da unidade na rede (ex: "Unidade Jardins")
  region_group TEXT, -- Agrupador regional (ex: "São Paulo", "Sul", "Franquias")
  connection_status TEXT NOT NULL DEFAULT 'active'
    CHECK (connection_status IN ('pending_approval', 'active', 'suspended', 'revoked')),
  access_level TEXT NOT NULL DEFAULT 'full_management'
    CHECK (access_level IN ('full_management', 'analytics_only', 'marketing_and_leads', 'financial_only')),
  linked_by UUID REFERENCES auth.users(id),
  approved_by UUID REFERENCES auth.users(id),
  linked_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (business_id, clinic_id)
);

-- 5. Permissões Granulares de Membros por Ativo (Qual pessoa acessa qual clínica no Business)
CREATE TABLE IF NOT EXISTS public.business_member_asset_permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_member_id UUID NOT NULL REFERENCES public.business_members(id) ON DELETE CASCADE,
  clinic_id UUID NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
  can_view_financials BOOLEAN DEFAULT false,
  can_view_clinical_kpis BOOLEAN DEFAULT true,
  can_manage_leads_inbox BOOLEAN DEFAULT true,
  can_manage_marketing BOOLEAN DEFAULT false,
  can_SingleSignOn_to_clinic BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (business_member_id, clinic_id)
);

-- ============================================================================
-- 6. FUNÇÃO RPC: CONECTAR CLÍNICA POR ID (FLUXO META BUSINESS SUITE)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.connect_clinic_by_id(
  p_business_id UUID,
  p_clinic_identifier TEXT, -- Aceita UUID da clínica OU short_code (ex: DOC-1A2B3C)
  p_connection_pin TEXT DEFAULT NULL,
  p_alias_name TEXT DEFAULT NULL,
  p_region_group TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id UUID := auth.uid();
  v_is_biz_admin BOOLEAN;
  v_target_clinic RECORD;
  v_is_clinic_owner BOOLEAN;
  v_final_status TEXT;
  v_asset_id UUID;
BEGIN
  IF v_caller_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Usuário não autenticado.');
  END IF;

  -- 1. Verificar se quem chama é owner ou admin do Business
  SELECT EXISTS (
    SELECT 1 FROM public.business_members
    WHERE business_id = p_business_id
      AND user_id = v_caller_id
      AND business_role IN ('business_owner', 'business_admin')
      AND is_active = true
  ) INTO v_is_biz_admin;

  IF NOT v_is_biz_admin THEN
    RETURN jsonb_build_object('success', false, 'error', 'Sem permissão administrativa neste portfólio Business.');
  END IF;

  -- 2. Localizar a clínica pelo UUID ou pelo Short Code (ex: DOC-XXXXXX)
  SELECT id, name, short_code, business_connection_pin
  INTO v_target_clinic
  FROM public.clinics
  WHERE id::text = TRIM(p_clinic_identifier)
     OR UPPER(short_code) = UPPER(TRIM(p_clinic_identifier))
  LIMIT 1;

  IF v_target_clinic.id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Nenhuma clínica encontrada com o ID informado.');
  END IF;

  -- 3. Verificar se o usuário já é Owner/Admin dessa clínica no CRM Doctte
  SELECT EXISTS (
    SELECT 1 FROM public.clinic_members
    WHERE clinic_id = v_target_clinic.id
      AND user_id = v_caller_id
      AND role IN ('owner', 'admin')
      AND is_active = true
  ) INTO v_is_clinic_owner;

  -- 4. Determinar aprovação imediata vs solicitação pendente
  IF v_is_clinic_owner THEN
    v_final_status := 'active';
  ELSIF p_connection_pin IS NOT NULL AND TRIM(p_connection_pin) = v_target_clinic.business_connection_pin THEN
    v_final_status := 'active';
  ELSE
    v_final_status := 'pending_approval';
  END IF;

  -- 5. Inserir ou atualizar vínculo na tabela business_clinic_assets
  INSERT INTO public.business_clinic_assets (
    business_id,
    clinic_id,
    alias_name,
    region_group,
    connection_status,
    linked_by,
    approved_by,
    linked_at
  )
  VALUES (
    p_business_id,
    v_target_clinic.id,
    COALESCE(NULLIF(TRIM(p_alias_name), ''), v_target_clinic.name),
    p_region_group,
    v_final_status,
    v_caller_id,
    CASE WHEN v_final_status = 'active' THEN v_caller_id ELSE NULL END,
    now()
  )
  ON CONFLICT (business_id, clinic_id) DO UPDATE
  SET
    connection_status = EXCLUDED.connection_status,
    alias_name = COALESCE(EXCLUDED.alias_name, public.business_clinic_assets.alias_name),
    region_group = COALESCE(EXCLUDED.region_group, public.business_clinic_assets.region_group)
  RETURNING id INTO v_asset_id;

  RETURN jsonb_build_object(
    'success', true,
    'asset_id', v_asset_id,
    'clinic_id', v_target_clinic.id,
    'clinic_name', v_target_clinic.name,
    'short_code', v_target_clinic.short_code,
    'status', v_final_status,
    'message', CASE
      WHEN v_final_status = 'active' THEN 'Clínica conectada ao Business Doctte com sucesso.'
      ELSE 'Solicitação de vínculo enviada. Aguardando aprovação do administrador da clínica.'
    END
  );
END;
$$;
```

---

## 6. Como Configurar o Novo Repositório em 3 Minutos (Bootstrap)

Quando você criar o novo repositório (ex: `business-doctte`), siga exatamente estes passos:

### Passo 1: Inicialização do Projeto

```bash
npm create vite@latest business-doctte -- --template react
cd business-doctte
npm install @supabase/supabase-js @tanstack/react-query react-router-dom lucide-react sonner recharts date-fns
```

### Passo 2: Conexão com o Banco Existente (`.env.local`)

Basta copiar as **mesmas chaves** do arquivo `.env.local` do CRM Doctte para o `.env.local` do novo repositório:

```
VITE_SUPABASE_URL=https://seu-projeto-atual.supabase.co
VITE_SUPABASE_ANON_KEY=sua-anon-key-atual
VITE_CRM_APP_URL=https://app.doctte.com.br
```

### Passo 3: Cliente Supabase (`src/lib/supabase.js`)

```jsx
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    storageKey: 'doctte_business_auth_token',
  },
});
```

---

## 7. Estrutura de Módulos e Telas do Business Doctte (Inspirada no Meta Business Suite)

### 7.1. Barra Lateral & Seletor de Ativos (Top/Left Asset Switcher)

Igual ao canto superior esquerdo do Meta Business Suite:

- **Dropdown Principal (Portfólio Business):** Alterna entre diferentes Holdings/Redes que o usuário administra.
- **Filtro Global de Clínicas (Escopo de Ativos):**
    - Opção `"Todas as Clínicas Conectadas (X unidades)"` (Visão Consolidada).
    - Opção `"Agrupamento Regional (Ex: Unidades SP)"`.
    - Seleção múltipla ou individual de clínicas (`clinic_ids[]`). Toda tela do sistema reage a esse filtro global.

### 7.2. Módulo 1: Visão Geral Executiva (Home / Command Center)

- **Cards de Alta Densidade:**
    - Receita Bruta Consolidada vs. Meta da Rede.
    - Total de Consultas Realizadas, Taxa de Ocupação e Taxa de No-Show por unidade.
    - Novos Pacientes vs. Retornos.
    - CAC (Custo de Aquisição) e ROAS consolidado.
- **Ranking de Unidades (Benchmarking Tabela Comparativa):**
    - Compara lado a lado todas as clínicas conectadas: Faturamento, Ticket Médio, Conversão de Leads, Tempo Médio de Espera na Fila (`daily_queue`) e NPS.

### 7.3. Módulo 2: Caixa de Entrada Unificada (Unified Inbox & CRM Central)

- Inspirado na **Caixa de Entrada do Meta Business Suite**:
    - Unifica conversas de WhatsApp (`whatsapp_messages`) e Leads (`leads`) de múltiplas clínicas para centrais de agendamento compartilhadas (Call Center Centralizado da Rede).
    - Cada conversa exibe a tag de qual clínica pertence (`[Unidade Centro]`, `[Unidade Sul]`).
    - Permite que um atendente da central agende diretamente na agenda (`appointments`) de qualquer clínica vinculada.

### 7.4. Módulo 3: Central de Tráfego, Pixels e Conversões (Ad Manager Bridge)

- Consome a tabela `marketing_integrations` e `leads` de todas as clínicas:
    - Status de saúde dos Pixels da Meta e Google Ads de cada clínica.
    - Disparo de eventos de conversão offline (quando o paciente comparece e paga na clínica, envia evento `Purchase` / `Schedule` para a Meta CAPI).
    - Relatório de Atribuição: Qual campanha gerou agendamentos reais e receita paga no caixa (`financial_transactions`).

### 7.5. Módulo 4: DRE Multi-Clínica e Inteligência Financeira

- Consome `financial_transactions` filtrando por `clinic_id IN (selectedClinics)`:
    - DRE Gerencial Consolidado (ou filtrado por CNPJ/Unidade).
    - Fluxo de Caixa Consolidado (Contas a Pagar e Receber da rede).
    - Repasse Médico Unificado: Cálculo de comissões de profissionais que atendem em mais de uma clínica do grupo (cruzando `professionals` por CRM/CPF).

### 7.6. Módulo 5: Inteligência Clínica & Rede Compartilhada (Cross-Clinic Hub)

- Utiliza as RPCs já prontas no banco (`get_cross_clinic_data`, `get_cross_clinic_timeline`) e a tabela `patient_consent_matrix`:
    - Pacientes que transitam entre clínicas da mesma rede.
    - Encaminhamento interno entre especialidades de clínicas diferentes do grupo (Referral Tracking).

### 7.7. Módulo 6: Configurações do Negócio (Business Settings — O Coração do Meta Suite)

1. **Ativos -> Clínicas Conectadas:**
    - Botão **"Adicionar Clínica"**:
        - Opção 1: **Conectar com ID da Clínica** (Insere UUID ou `DOC-XXXXXX` + PIN de 6 dígitos opcional).
        - Opção 2: **Solicitar Acesso a uma Clínica** (Envia pedido para o Owner aprovar).
        - Opção 3: **Criar Nova Clínica na Rede** (Provisiona uma nova linha em `clinics` já vinculada ao Business).
2. **Usuários -> Pessoas:**
    - Convidar gestores e selecionar em um modal de duas colunas (exatamente como no Meta Business Suite): **Coluna 1: Selecionar Clínicas (Ativos)** | **Coluna 2: Chavear Permissões (Financeiro, Marketing, Atendimento, Acesso Direto ao CRM)**.
3. **Atalho "Abrir no CRM Doctte" (Deep Link):**
    - Botão em cada clínica que abre `https://app.doctte.com.br?switch_clinic=<clinic_id>` já logado naquela unidade específica.

---

## 8. Diretrizes de Design e Arquitetura de Código (Padrão Doctte)

O novo repositório deve seguir rigorosamente o padrão de engenharia do ecossistema Doctte:

1. **Estética Visual (Slate Clínico / Meta Enterprise Flat):**
    - **Zero Blur e Zero Gradientes:** Proibido `backdrop-blur-*` ou `bg-gradient-*`. Superfícies 100% sólidas (`#ffffff`, `#f8fafc`, `#f1f5f9`).
    - **Zero Cores Neon e Zero Preto Puro:** Títulos em `#0f172a` (Slate 900), textos em `#334155` (Slate 700), bordas finas `1px solid #e2e8f0`.
    - **Zero Emojis:** Usar exclusivamente ícones vetoriais **Lucide React** (`strokeWidth={1.5}` ou `1.75`, 14px a 18px).
2. **Modularidade Estrita:**
    - Nenhum componente React acima de **300 linhas**.
    - Cálculos financeiros, agregações multi-clínica e formatações isolados em arquivos puros `Helpers.js` com testes unitários nativos (`node:test`).
    - Hooks com deduplicação de requests (`seRef(new Map())`) e pausa automática quando `document.visibilityState === 'hidden'`.

---

## 9. Roteiro de Execução Passo a Passo (No Novo Repositório)

### Fase 1: Fundação, Banco de Dados e Autenticação Business

- [ ]  Executar a migration SQL da camada Business (`business_organizations`, `business_members`, `business_clinic_assets`, RPC `connect_clinic_by_id`).
- [ ]  Configurar repositório Vite + React + Tailwind/CSS Flat + Supabase Client apontando para o banco atual.
- [ ]  Construir `BusinessAuthContext.jsx` (carrega organização ativa, lista de clínicas vinculadas e filtro global de unidades selecionadas).
- [ ]  Criar fluxo de Onboarding Business (Criar Portfólio Empresarial + Conectar primeira clínica por ID).

### Fase 2: "Configurações do Negócio" (Conexão por ID e Gestão de Pessoas)

- [ ]  Construir tela **Clínicas Conectadas (Ativos)** com o modal **"Conectar Clínica por ID"** (`DOC-XXXXXX` ou UUID + PIN).
- [ ]  Adicionar no CRM Doctte atual (em `Settings.jsx`) um card simples exibindo o **"Seu Doctte Business ID: DOC-XXXXXX"** e o **PIN de Pareamento** para o dono copiar facilmente.
- [ ]  Construir tela **Pessoas e Permissões por Ativo** (atribuição matricial de membros x clínicas).

### Fase 3: Dashboard Executivo & DRE Multi-Clínica

- [ ]  Construir `multiClinicAnalyticsService.js` e `multiClinicHelpers.js` agregando `appointments`, `financial_transactions` e `leads` de múltiplas unidades.
- [ ]  Implementar a **Home Executiva** com seletor global de clínicas no topo e tabela comparativa de performance entre unidades.
- [ ]  Implementar o módulo **Financeiro Consolidado (DRE de Rede)** com visão agrupada e drill-down por clínica.

### Fase 4: Central Omnichannel (Unified Inbox) & Marketing Hub

- [ ]  Construir a **Caixa de Entrada Unificada** listando Leads e conversas de todas as clínicas autorizadas, com agendamento centralizado (Call Center de Rede).
- [ ]  Construir o **Painel de Marketing & Conversões** unificando métricas de `marketing_integrations` e funil de vendas multi-unidade.

### Fase 5: Testes e Validação Pré-Deploy

- [ ]  Criar suite de testes unitários em `tests/` validando cálculos consolidados, regras de permissão por ativo e validação de códigos de conexão.
- [ ]  Configurar pipeline `npm run pre-deploy` (`lint` + `node:test` + `vite build`).