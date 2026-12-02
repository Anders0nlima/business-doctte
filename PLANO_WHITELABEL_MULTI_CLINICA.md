# Plano Estratégico e Técnico — White-Label Multi-Clínica, API de Marcação e Precificação

> [!NOTE]
> **Documento de Referência e Planejamento (Pré-Código):** Consolida as decisões de produto, modelo comercial e o roadmap técnico em fases para implementar White-Label no ecossistema Doctte (`CRM Doctte`, `Business Doctte`, `App do Paciente` e `API/Portal de Marcação`), mantendo **uma única base de código e banco Supabase compartilhado**.

---

## 1. Visão Geral do Ecossistema e Decisões de Produto

Hoje os três repositórios já compartilham o mesmo backend Supabase e utilizam **CSS Puro com Design Tokens em `:root`**, o que viabiliza um modelo **Multi-Tenant por Domínio** sem duplicar bancos nem deploys:

| Produto / Repositório | Papel no Ecossistema | Estratégia White-Label |
| :--- | :--- | :--- |
| **CRM Doctte** (`CRM_M-dido_TCCINE`) | Operação diária das clínicas (agenda, prontuário, recepção, financeiro, links públicos do paciente) | **White-Label Completo (Fase 1):** logo, cores, nome, favicon, domínio próprio, PDFs e portais públicos do paciente. |
| **Business Doctte** (`business-doctte`) | Painel executivo da Holding / Rede e **central de governança** | **Gestão Centralizada + White-Label (Fase 2):** tela onde o cliente configura marca, domínios, chaves de API e limites das clínicas vinculadas. |
| **Portal / API de Marcação** | Agendamento online integrado ao site próprio do cliente | **Exclusivo da Rede (Fase 3):** API REST autenticada + Widget embedável, mostrando apenas as unidades/profissionais autorizados da rede. |
| **App do Paciente** (`Doctte_App_user`) | Diário de saúde pessoal, histórico entre clínicas e diretório de especialistas | **Proteção de Rede (Fase 4):** padrão é manter o ecossistema Doctte (com destaque para a rede parceira); modo isolado/fechado só mediante contrato Enterprise específico. |

### Pontos de Alinhamento Críticos (Não Esquecer)
1. **PWA vs Lojas (Apple App Store / Google Play):** O pacote padrão entrega **PWA instalável via domínio próprio** (com `manifest.webmanifest` dinâmico). Publicação nativa nas lojas exige projeto, conta de desenvolvedor do cliente e orçamento separados.
2. **Proteção do Efeito de Rede (`Doctte_App_user`):** Evitar transformar o App do Paciente em "silo fechado barato". O medo legítimo do cliente (perder paciente para concorrente) já é resolvido com:
   - Portal/API de marcação **100% exclusivo** no site dele;
   - Links públicos do CRM (`PatientPortal`, `PublicCheckin`, `AppointmentConfirmationPage`, `TeleconsultationLobby`) com a **marca dele**;
   - Se o cliente ainda assim exigir exclusividade total no App do Paciente, cobrar **adicional Enterprise** que compense abrir mão do efeito de rede.
3. **Produto Parametrizado (Nunca Hardcoded):** Tudo que for construído deve nascer parametrizado por organização no banco para que novos clientes multi-clínicas ativem White-Label via configuração, sem alteração de código.

---

## 2. Arquitetura Alvo (Multi-Tenant por Hostname)

```mermaid
flowchart TD
    HOST["Acesso via Domínio Customizado\nex: crm.suamarca.com.br | gestao.suamarca.com.br"] --> BOOT["Bootstrap antes do Login\nwindow.location.hostname + cache local"]
    BOOT --> RPC["RPC Pública Segura\nget_public_branding_by_host(hostname)"]
    RPC --> DB[("Supabase Compartilhado\nbusiness_organizations + business_brandings\n+ business_clinic_assets")]
    RPC --> THEME["Injeção de Tema no :root\n--accent-primary / logo / title / favicon"]

    SITE["Site Institucional do Cliente"] --> API["Edge Function Pública / API v1\n(API Key + Allowed Origins + Rate Limit)"]
    API --> SLOTS["Motor de Horários\n(evolução do agenda-slot-finder)"]
    SLOTS --> DB
```

### Regras de Ouro Técnicas
- **Theming Seguro:** Permitir que o cliente defina **1 cor primária** (e opcionalmente secundária) e derivar automaticamente tons de hover/dark, fundos suaves (`rgba`) e contraste de texto. Não liberar cores soltas de fundo/texto para preservar legibilidade e o padrão visual Slate corporativo.
- **Zero Flash Visual (FOUC):** Cachear o JSON de branding no `localStorage` por `hostname` e aguardar a resolução inicial antes de exibir a tela de login.
- **Higiene de Scripts e Domínios:**
  - No `CRM_M-dido_TCCINE/index.html`, condicionar o carregamento da tag Google Ads (`AW-17635830354`) para **não** disparar em domínios white-label de clientes.
  - Cadastrar os domínios customizados nas **Redirect URLs** do Supabase Auth (o `resetPasswordForEmail` no CRM já usa `window.location.origin`).
  - Configurar remetente de e-mail próprio (SPF/DKIM) quando o cliente exigir e-mails transacionais com domínio dele.
  - Atenção ao SSO entre subdomínios distintos (`gestao.` vs `crm.`): `localStorage` não cruza subdomínios; para manter login único ao clicar em *"Abrir no CRM"*, usar cookie no domínio pai (`.suamarca.com.br`) ou troca de token curta no redirect.

---

## 3. Divisão em Fases — Por Onde Iniciar

### Fase 0 — Fundação no Banco de Dados e Storage (Pré-requisito)
*Objetivo: criar a estrutura de dados compartilhada que alimentará CRM, Business, API e App.*

1. **Modelagem de Branding (`business_brandings` ou extensão de `business_organizations`):**
   - `business_id` (FK → `business_organizations.id`)
   - Identidade: `app_name`, `short_name`, `subtitle`, `logo_light_url`, `logo_dark_url`, `favicon_url`, `pwa_icon_192_url`, `pwa_icon_512_url`, `powered_by_visible`
   - Tema: `primary_color`, `secondary_color`
   - Domínios: mapeamento de `hostname` → `business_id` + escopo (`crm`, `business`, `patient_app`, `booking_portal`) + status DNS/SSL
2. **Travas Comerciais no Banco:**
   - Adicionar controles administrativos (editáveis apenas via `service_role` / admin Doctte, nunca no onboarding self-service): `whitelabel_enabled`, `max_active_clinics`, `api_enabled`.
   - Atualizar a RPC `connect_clinic_by_id` (`supabase/migrations/20261107000000_business_doctte_core.sql`) para validar `max_active_clinics` antes de ativar novas unidades.
3. **Storage & RPC Pública:**
   - Criar bucket público `branding-assets` no Supabase Storage com validação de MIME/tamanho.
   - Criar RPC pública `get_public_branding_by_host(p_hostname TEXT)` retornando **apenas** dados visuais públicos (nunca PINs, CNPJs ou dados internos).

---

### Fase 1 — INÍCIO AQUI: White-Label no CRM Doctte (`CRM_M-dido_TCCINE`)
*Objetivo: permitir que a equipe das clínicas do cliente opere o CRM com a marca, cores, logos, nome e domínio próprios.*

1. **Passo 1.1 — Higienização de Tokens CSS no CRM:**
   - O arquivo `CRM_M-dido_TCCINE/src/index.css` já define `--accent-primary`, `--accent-secondary`, `--accent-dark` e `--border-focus`, porém foram identificadas **671 linhas com `#0071e3` / `#0071E3` hardcoded** em `CRM_M-dido_TCCINE/src/`.
   - Mapear e migrar essas ocorrências (e seus tons derivados `#0077ed` / `#005bb5` / `rgba(0, 113, 227, ...)`) para variáveis CSS do `:root`.
2. **Passo 1.2 — `BrandingProvider` e Bootstrap por Hostname:**
   - Ler `window.location.hostname` na inicialização do CRM.
   - Se for domínio customizado cadastrado, aplicar as variáveis CSS no `:root` e atualizar dinamicamente `document.title`, `<link rel="icon">`, `<meta name="theme-color">` e `<meta name="apple-mobile-web-app-title">`.
   - Desabilitar tags/analytics exclusivos da Doctte (`index.html`) em domínios white-label.
3. **Passo 1.3 — Substituição de Marca Fixa (Logos, Nomes e Documentos):**
   - **Login (`src/pages/Login.jsx`):** substituir logos fixos (`/Group 174new.png` e `/Group 174Wnew.png`), `alt` texts e o download de atalho (`DCTTE - Atalho.html`).
   - **Navegação (`src/components/layout/Sidebar.jsx` e `TopNavigation.jsx`):** hoje já exibem `clinicInfo?.logo_url`, mas fazem fallback para `/Group 174new.png` (`alt="TC|CINE"`). Em domínio white-label, o fallback deve ser a logo da Holding/Rede (mantendo logo individual da unidade se houver).
   - **Telas Externas Voltadas ao Paciente (alto impacto percebido):**
     - `PatientPortal.jsx` (portal tokenizado de agendamentos/exames/receitas)
     - `PublicCheckin.jsx` (check-in na recepção)
     - `AppointmentConfirmationPage.jsx` (confirmação de consulta)
     - `TeleconsultationLobby.jsx` (sala de espera de teleconsulta)
     - `CallPanel.jsx` (painel de chamada de senha/TV)
     - `SharedDocumentView.jsx` e templates de receituário/PDF (`PrescriptionsTab.jsx`, `PrescriptionPaper.jsx`, `OpticalPrescriptionPaper.jsx`)
4. **Passo 1.4 — Domínio Customizado & Vercel/Auth:**
   - Configurar `CNAME` do domínio do cliente apontando para a Vercel + adicionar domínio no projeto + cadastrar URLs de redirect no Supabase Auth.

---

### Fase 2 — Gestão do White-Label e Limites no Business Doctte (`business-doctte`)
*Objetivo: tirar a configuração manual do banco e dar autonomia ao cliente dentro do painel Business.*

1. **Branding no Próprio Business Doctte:**
   - O `business-doctte/src/index.css` já está praticamente 100% tokenizado (apenas 2 ocorrências de `#0071e3` na própria definição `:root`).
   - Adicionar `BrandingProvider` semelhante ao do CRM e adaptar `LoginPage.jsx`, `Sidebar.jsx`, `OnboardingPage.jsx` e `index.html`.
   - Atualizar `getCrmDeepLink` (`src/lib/supabase.js`) para abrir o domínio CRM white-label da organização quando configurado.
2. **Tela "Identidade & White-Label" (`/settings/whitelabel`):**
   - Disponível apenas se `whitelabel_enabled = true`.
   - Upload de logos/ícones + seletor de cor primária com preview ao vivo.
   - Cadastro de subdomínio + guia de configuração DNS (`CNAME`) + verificação de status.
   - Controle de quais clínicas vinculadas (`business_clinic_assets`) usam a marca da rede.

---

### Fase 3 — Portal de Marcação & API Pública para o Site do Cliente
*Objetivo: permitir que o cliente integre o agendamento online ao site próprio, sem risco de fraude ou conflito na agenda.*

1. **Infraestrutura da API (Supabase Edge Functions):**
   - Evoluir a lógica já existente em `CRM_M-dido_TCCINE/supabase/functions/agenda-slot-finder/index.ts` para uma API pública multi-clínica segura (não expor endpoint `--no-verify-jwt` sem chave/origem).
   - **Endpoints v1:**
     - `GET /v1/units` — Unidades ativas do portfólio habilitadas para agendamento online
     - `GET /v1/professionals` e `GET /v1/procedures` — Filtrados por flag explícita (`allow_public_booking`)
     - `GET /v1/slots` — Disponibilidade real respeitando expediente, bloqueios, feriados e duração
     - `POST /v1/appointments` — Criação atômica de paciente/agendamento
     - `POST /v1/appointments/:id/cancel` — Cancelamento/reagendamento
2. **Proteções Obrigatórias de Agenda & Segurança:**
   - Autenticação via **API Key (server-to-server)** com hash no banco, ou **Publishable Key + `Allowed Origins` (CORS)** + Turnstile/CAPTCHA quando chamado via widget.
   - Trava transacional no Postgres contra **double booking** (concorrência no mesmo horário).
   - Deduplicação/match de paciente por **CPF + telefone** e tag de origem (`api_portal`).
   - Rate limit + franquia mensal configurável por organização.
   - Engate opcional com fluxo de confirmação via WhatsApp (ou sinal/pagamento) para evitar no-show.
3. **Widget / Link Prontos + Painel no Business:**
   - Além da documentação REST (OpenAPI), oferecer **Widget Embeddable / URL `/agendar`** no domínio white-label para o cliente plugar no site em minutos caso não queira desenvolver UI própria.
   - Criar aba **API & Agendador** no `business-doctte` para gerar/revogar chaves, definir domínios autorizados e monitorar consumo.
   - Aproveitar o mesmo backend real para substituir o mock (`setTimeout`) em `Doctte_App_user/src/components/health/public-directory/OnlineBookingForm.jsx`.

---

### Fase 4 — Experiência no App do Paciente (`Doctte_App_user`)
*Objetivo: aplicar o modelo acordado comercialmente com o cliente.*

- **Modelo Padrão (Ecossistema Preservar Rede):** Link direto para perfil da rede/clínica no Doctte Saúde com destaque de parceiro, mantendo o paciente dentro da carteira de saúde única da Doctte.
- **Modelo Enterprise Fechado (se contratado com adicional):**
  - `BrandingProvider` por `hostname` no `Doctte_App_user` (adaptando `--accent-primary` e `--brand-petroleum` em `src/index.css` e `HealthLayout.jsx`).
  - Rota/serverless function na Vercel servindo `/manifest.webmanifest` dinâmico por domínio (para o PWA instalar com nome e ícone do cliente).
  - Ocultar concorrentes no `DirectorySearchPage.jsx` quando acessado pelo domínio white-label, filtrando apenas unidades daquele `business_id`.

---

## 4. Modelo Comercial e Precificação (Guia Rápido)

### Estrutura Recomendada em 3 Camadas
1. **Setup / Implantação (pagamento único na assinatura):**
   - Cobre configuração de domínios (CNAME/SSL), aplicação da identidade visual, configuração de e-mail transacional, emissão de chaves da API e homologação.
   - **Referência:** **R\$ 3.500 a R\$ 10.000** (cobrar 50% a 100% antes de iniciar customizações).
2. **Mensalidade Base (White-Label + Suite Business + API):**
   - Inclui pacote inicial de unidades (ex: até 2 ou 3 clínicas) + franquia mensal da API.
   - **Referência:** **R\$ 1.490 a R\$ 2.990/mês** (dependendo se é rede própria ou franqueadora/revenda).
3. **Variável por Unidade Adicional + Consumo:**
   - **Por clínica conectada ativa:** **R\$ 297 a R\$ 497/mês** (com faixas progressivas para 10+ / 20+ unidades).
   - **Adicional de App do Paciente Isolado (opcional):** cobrar **2x a 3x a mensalidade** + mínimo de unidades caso o cliente exija silo fechado sem rede Doctte.
   - **Variáveis à parte:** mensagens de WhatsApp, e-mails em massa, IA/transcrição e excedente de requisições na API.

### Cláusulas Essenciais de Proposta / Contrato
- **Fidelidade mínima:** 6 a 12 meses para amortizar o esforço de implantação.
- **Propriedade Intelectual:** White-Label concede licença de uso da marca sobre a interface; código-fonte, API e evolução pertencem integralmente à Doctte.
- **Escopo da API:** A Doctte entrega API documentada (e/ou widget pronto); o desenvolvimento do site institucional do cliente é responsabilidade da equipe dele.
- **Escopo de App:** Especificar claramente **PWA via domínio próprio** vs **App nativo nas lojas Apple/Google**.

---

## 5. Checklist Pré-Execução (Antes de Começar a Fase 0/1)

- [ ] Confirmar com o cliente quantas clínicas entram no dia 1 e qual a projeção de unidades.
- [ ] Definir quais domínios/subdomínios serão usados (`crm.`, `gestao.`, `agendar.`, `app.`).
- [ ] Fechar escopo comercial do App do Paciente (Ecossistema Doctte vs PWA White-Label Isolado).
- [ ] Receber assinatura do contrato + pagamento do Setup antes de iniciar a implementação.
- [ ] Coletar kit de marca do cliente: logo horizontal (SVG/PNG transparente), ícone quadrado (512×512 PNG), cor primária em HEX e nome curto do sistema.
