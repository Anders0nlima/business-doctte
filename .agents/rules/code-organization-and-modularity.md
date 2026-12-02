# Diretrizes de Arquitetura, Modularidade e Organização de Arquivos

Este documento define as regras mandatórias de engenharia de software para o **Business Doctte**. Seu objetivo é impedir componentes gigantes ("monoblocos"), manter o código previsível e garantir que a lógica analítica e multi-clínica permaneça 100% testável.

---

## 🚫 1. Anti-Padrões de Arquitetura (O que NUNCA fazer)

1. **NUNCA criar Monoblocos ("God Components"):**
   - **Proibido** componentes React com mais de **250 a 350 linhas** de código.
   - Componentes com mais de 400 linhas devem ser imediatamente decompostos em subcomponentes e hooks.
2. **NUNCA deixar Cálculos Analíticos ou Agregações dentro do JSX:**
   - Agrupamentos de faturamento de clínicas, consolidação de DRE, cálculo de taxas de ocupação e filtros de portfólio **NUNCA** devem ficar inline no JSX.
   - Devem residir em arquivos de funções puras (`src/utils/` ou `*Helpers.js`), testáveis via `node:test`.
3. **NUNCA embutir Modais no mesmo arquivo da Tela/Listagem:**
   - Modais devem residir em arquivos dedicados `*Modal.jsx` acompanhados do seu respectivo `*Modal.css`.
4. **CSS Puro Co-localizado:**
   - Para cada componente ou página, crie seu arquivo `.css` na mesma pasta ou importe estilos do design system.

---

## 📁 2. Estrutura de Diretórios Padrão

```text
src/
├── components/
│   ├── common/             # Componentes reutilizáveis (MetricCard, EmptyState, LoadingSpinner)
│   ├── layout/             # Sidebar, Header, BusinessLayout, AssetSwitcher
│   ├── crm-bridge/         # Cards e fluxos de conexão com o CRM Doctte
│   ├── inbox/              # Inbox unificado multi-clínicas e modais
│   └── settings/           # Modais de conexão de clínica e permissões de membros
├── contexts/               # Contextos de autenticação corporativa e holding ativa
├── hooks/                  # Custom hooks para dados consolidados e cache
├── lib/                    # Supabase client e instâncias compartilhadas
├── pages/                  # Telas completas da aplicação
├── services/               # Camada de comunicação Supabase / RPCs corporativas
└── utils/                  # Funções puras de cálculo e agregação analítica
```

---

## 🧪 3. Blindagem e Testabilidade

1. **Cobertura Unitária:**
   - Toda lógica financeira e analítica em `src/utils/` deve ter testes unitários em `tests/`.
2. **Execução de Testes:**
   - O projeto utiliza a suite nativa do Node (`npm run test:unit`) para rodar os testes em alta velocidade sem dependências pesadas.
3. **Validação Obrigatória:**
   - Antes de commitar: `npm run pre-deploy` (`eslint`, testes unitários e `vite build`).

