# Regras de Desenvolvimento e Diretrizes para Agentes — Business Doctte

Este repositório possui diretrizes estritas de **Design Visual (UI/UX)**, **Arquitetura de Código**, **CSS Puro com Design Tokens** e **Integridade de Dados** que devem ser seguidas por qualquer desenvolvedor e agente de IA.

O **Business Doctte** segue os mesmos padrões de qualidade, sobriedade e excelência visual do **CRM Doctte** (`CRM_M-dido_TCCINE`).

---

## 🎨 1. Diretrizes de Design Visual & CSS Puro (UI/UX)
Consulte o guia completo em [.agents/rules/business-design-system.md](file:///.agents/rules/business-design-system.md).

* **Padrão CSS Puro com Tokens em `:root`:** Proibido o uso de Tailwind CSS ou classes utilitárias externas no JSX. Utilize `src/index.css` e arquivos `.css` dedicados por componente/página com variáveis semânticas (`var(--accent-primary)`, `var(--bg-secondary)`, etc.).
* **SEM Blur e SEM Gradientes:** Proibido `backdrop-filter: blur(...)`, glassmorphism ou gradientes. Use superfícies flat e 100% opacas (`#ffffff` ou `#f8fafc`).
* **SEM Bordas Coloridas e SEM Cores Pastéis:** Proibido filetes coloridos laterais/superiores em cards, banners ou tabelas e proibido preenchimentos pastéis decorativos (exceção apenas para leitura didática de séries em gráficos). Badges usam superfície neutra com ponto indicador semântico (`6px`).
* **SEM Cards dentro de Cards:** Máximo de 1 nível de container elevado por bloco. Subgrupos internos usam divisores horizontais finos (`border-bottom: 1px solid var(--border-subtle)`).
* **SEM Emojis e SEM Excesso de Ícones:** Proibido emojis na interface. Ícones (`Lucide React`, `14px–16px`, `strokeWidth={1.6}`) ficam restritos à navegação lateral, botões de ação e busca — nunca em `MetricCard`, títulos de seção, abas ou badges.
* **SEM Excesso de Textos (Microcopy Executivo Enxuto):** Títulos em Sentence case, subtítulos em no máximo 1 linha curta e `MetricCard` com no máximo 3 informações.
* **Campos, Listas e Micro-Animações Padronizados:** Siga o catálogo oficial de campos (`36px`), `DataPanel` / `SegmentedControl` e micro-animações (`prefers-reduced-motion`) definido em [business-design-system.md](file:///.agents/rules/business-design-system.md).
* **SEM Preto Puro:** Nunca use `#000000` ou preto absoluto. Use `#0f172a` (Slate 900) para títulos e `#475569` / `#64748b` para corpo e rótulos.
* **Escala Tipográfica Oficial:** Siga rigorosamente os tokens de tamanho e peso de fonte (`Plus Jakarta Sans` 400–700 + `tabular-nums`) definidos no Design System.

---

## 🏗️ 2. Diretrizes de Arquitetura e Organização de Arquivos
Consulte o guia completo em [.agents/rules/code-organization-and-modularity.md](file:///.agents/rules/code-organization-and-modularity.md).

* **SEM Monoblocos ("God Components"):**
  - **Limite máximo:** Nenhum componente React deve ultrapassar **250 a 350 linhas** de código.
  - Componentes com mais de 400 linhas devem ser decompostos antes de receber novas features.
* **Organização Modular por Feature:**
  - Componentes, subcomponentes, modais e folhas de estilo CSS devem ser co-localizados dentro da pasta da feature (`src/components/[dominio]/[feature]/`).
* **Desacoplamento de Lógica Pura:**
  - Cálculos de agregação multi-clínica, consolidações financeiras (DRE), filtros e sanitizações NUNCA ficam inline no JSX. Devem ser extraídos para arquivos `*Helpers.js` contendo funções puras 100% testáveis.
* **Isolamento de Modais:**
  - Modais não devem ser declarados no mesmo arquivo de listagens ou dashboards. Devem residir em arquivos dedicados `*Modal.jsx` acompanhados de seu respectivo `*Modal.css`.

---

## 🗄️ 3. Regras de Banco de Dados, Supabase e Multi-Tenancy Corporativo
Consulte o guia completo em [.agents/rules/supabase-database-rules.md](file:///.agents/rules/supabase-database-rules.md).

* **Multi-Tenancy por Holding / Portfólio (`portfolio_id`) e Clínica Vinculada (`clinic_id`):**
  - Respeitar estritamente as políticas de RLS e o modelo de pareamento do Business Doctte.
  - O Business Doctte opera em nível de Holding (`business_portfolios`), acessando apenas clínicas cujos acessos estejam com status `active` em `portfolio_clinic_links`.
* **Tratamento Universal de Erros:** Nunca ignorar tratamento de erros em chamadas assíncronas do Supabase.
* **Prevenção de Estouro de Cotas:**
  - Memorização de queries e uso do React Query (`@tanstack/react-query`) para cache inteligente de dados analíticos.
  - Zero polling agressivo em segundo plano; respeitar visibilidade de aba (`document.visibilityState`).
* **Concessões Explícitas (`GRANT`):** Toda nova migration de tabela pública deve conter os comandos de `GRANT SELECT, INSERT, UPDATE, DELETE TO authenticated, service_role`.

---

## 🚀 4. Validação Pré-Deploy e Testes Automatizados

* **Validação Rápida (`npm run pre-deploy`):**
  - Executa sequencialmente: `npm run lint` (0 erros/avisos), suite nativa `npm run test:unit` e compilação de produção `vite build`.
  - **Obrigatório:** Executar antes de qualquer commit ou entrega de tarefa.

---

## 🔒 5. Segurança, LGPD e Dados Sensíveis
* **NUNCA commitar arquivos `.env` ou segredos:** Chaves de serviço do Supabase ou credenciais corporativas nunca devem ir para o repositório.
* **Mascaramento e Anonimização:** Ao consolidar dados de clínicas, respeitar a privacidade dos pacientes das pontas operacionais.

---

## 🔗 6. Contexto Compartilhado — Integração Cotapubli × Doctte
* Ao trabalhar em qualquer funcionalidade ligada à monetização de mídia, anúncios em TVs ou App do Paciente, leia primeiro [INTEGRACAO_COTAPUBLI_DOCTTE.md](file:///C:/Users/lucas/OneDrive/Documentos/GitHub/business-doctte/docs/INTEGRACAO_COTAPUBLI_DOCTTE.md) (contrato único compartilhado entre `Cotapubli`, `business-doctte`, `CRM_M-dido_TCCINE` e `Doctte_App_user`).

