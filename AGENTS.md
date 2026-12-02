# Regras de Desenvolvimento e Diretrizes para Agentes — Business Doctte

Este repositório possui diretrizes estritas de **Design Visual (UI/UX)**, **Arquitetura de Código**, **CSS Puro com Design Tokens** e **Integridade de Dados** que devem ser seguidas por qualquer desenvolvedor e agente de IA.

O **Business Doctte** segue os mesmos padrões de qualidade, sobriedade e excelência visual do **CRM Doctte** (`CRM_M-dido_TCCINE`).

---

## 🎨 1. Diretrizes de Design Visual & CSS Puro (UI/UX)
Consulte o guia completo em [.agents/rules/business-design-system.md](file:///.agents/rules/business-design-system.md).

* **Padrão CSS Puro com Tokens em `:root`:** Proibido o uso de Tailwind CSS ou classes utilitárias no JSX. Utilize arquivos `.css` dedicados por componente/página com variáveis semânticas (`var(--accent-primary)`, `var(--bg-secondary)`, etc.).
* **SEM Blur:** Proibido o uso de `backdrop-filter: blur(...)` ou fundos translúcidos (glassmorphism). Use superfícies sólidas e opacas (`#ffffff` ou `#f8fafc`).
* **SEM Gradientes:** Proibido gradientes chamativos. O design é estritamente **FLAT**, corporativo, sóbrio e limpo.
* **SEM Cores Neon:** Proibido o uso de cores fluorescentes ou estridentes. Use a paleta **Slate Corporativo** e cores semânticas elegantes (Emerald 600, Warm Amber 600/700, Rose 600, Sapphire Blue 600).
* **SEM Emojis na Interface:** Proibido utilizar emojis em botões, modais, cabeçalhos, tabelas ou badges. Utilize ícones vetoriais sutis do **Lucide React**.
* **SEM Excesso de Ícones:** Ícones devem ser estritamente funcionais ou de âncora de categoria. Nunca adicione ícones decorativos redundantes na frente de palavras que já são autoexplicativas. Mantenha dimensões de 14px a 18px com traço fino (`strokeWidth={1.5}` ou `strokeWidth={1.75}`).
* **SEM Excesso de Textos (Microcopy Executivo Enxuto):** Evite textos prolixos ou parágrafos longos. Priorize alta densidade de informação com labels concisos e KPIs diretos.
* **SEM Preto Puro:** Nunca use `#000000` ou preto absoluto. Use `#0f172a` (Slate 900) para títulos e `#334155` (Slate 700) para corpo.
* **Escala Tipográfica Oficial:** Siga rigorosamente os tokens de tamanho e peso de fonte definidos no Design System.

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

