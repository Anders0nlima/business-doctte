# Business Doctte — Design System, Campos, Listas & Micro-Animações (CSS Puro)

Este documento define as regras obrigatórias de **Design System, Padronização de Campos, Listas/Tabelas, Hierarquia de Superfícies, Disciplina Visual e Micro-Animações** para todo o **Business Doctte** (`src/pages/*`, `src/components/*`).

O sistema opera 100% com **CSS Puro** e design tokens em `:root` (`src/index.css`), preservando a paleta corporativa oficial do sistema e compatibilidade integral com personalizações **White-Label** (`BrandingContext`).

---

## 1. Princípios Visuais Inegociáveis (O que NUNCA fazer)

1. **NUNCA usar Tailwind CSS ou bibliotecas utilitárias externas no JSX:**
   - Utilize sempre CSS Puro em `src/index.css` e folhas `.css` co-localizadas por componente/página.
2. **NUNCA usar Blur (`backdrop-filter: blur(...)`) ou Gradientes:**
   - Superfícies são **100% flat e opacas** (`#ffffff`, `#f8fafc`, `#f1f5f9`).
3. **NUNCA usar Bordas Coloridas:**
   - Proibido usar filetes laterais coloridos (`border-left: 3px solid var(--accent-primary)`), barras coloridas no topo de cards (`MetricCard::before`), ou contornos azuis/verdes/âmbar/vermelhos em cards, tabelas, banners ou seletores.
   - Toda borda estrutural usa tons neutros da escala Slate (`var(--border-light)` `#e2e8f0`, `var(--border-subtle)` `#f1f5f9` ou `var(--text-primary)` `#0f172a` para destaque neutro de seleção).
4. **NUNCA usar Cores Pastéis Decorativas:**
   - Proibido preencher banners, caixas de alerta, chips ou badges com blocos pastéis (`#fffbeb`, `#eff6ff`, `#ecfdf5`, `#fff1f2`).
   - Status e categorias usam **Pills Neutras com Ponto Semântico** (`6px` colorido sobre fundo branco/neutro).
   - **Única exceção didática:** séries/linhas em gráficos analíticos ou indicadores estritamente necessários à leitura de dados.
5. **NUNCA colocar Cards dentro de Cards:**
   - Máximo de **1 nível de container elevado** (`.card` ou `.list-panel`) por bloco visual.
   - Subgrupos internos em telas, abas ou modais devem ser separados por **divisores horizontais finos (`1px solid var(--border-subtle)`)** e espaçamento limpo — jamais por caixas cinzas com bordas fechadas dentro de cards brancos.
6. **NUNCA usar Emojis na Interface:**
   - Proibido emojis em títulos, botões, abas, badges, tabelas, modais ou toasts.
7. **NUNCA usar Excesso de Ícones:**
   - Ícones (`Lucide React`, `14px–16px`, `strokeWidth={1.6}`) são restritos à navegação lateral, botões de ação, busca e controles utilitários.
   - **Proibido** colocar caixas de ícones decorativos em `MetricCard`, títulos de seção, cabeçalhos de tabelas, abas segmentadas ou dentro de badges de status.
8. **NUNCA usar Excesso de Texto (Microcopy Executivo Enxuto):**
   - Títulos em **Sentence case** (evite `ALL CAPS` gritante em cabeçalhos de cards).
   - Subtítulos de página e seção em no máximo **1 linha curta e objetiva**.
   - `MetricCard` exibe no máximo **3 informações**: Título + Valor principal + 1 contexto curto inline.
9. **NUNCA usar Preto Puro (`#000000`):**
   - Utilize sempre `#0f172a` (`--text-primary`) para títulos e `#475569` / `#64748b` para textos secundários e rótulos.

---

## 2. Paleta Oficial & Design Tokens (`:root`)

As cores oficiais do sistema são mantidas e herdadas dinamicamente pelo `BrandingContext` quando o cliente ativa White-Label:

### Texto & Superfícies
* `--text-primary: #0f172a;` (Slate 900 — Títulos, valores KPI, destaques neutros)
* `--text-secondary: #475569;` (Slate 600 — Corpo, subtítulos, células secundárias)
* `--text-muted: #64748b;` (Slate 500 — Metadados e cabeçalhos de tabela)
* `--text-placeholder: #94a3b8;` (Slate 400 — Placeholders limpos)
* `--bg-primary: #ffffff;` (Superfícies elevadas, modais, inputs)
* `--bg-secondary: #f3f5f8;` (Canvas global da aplicação e hover leve sobre cards brancos)
* `--bg-tertiary: #e9eef5;` (Superfície de trilho de abas segmentadas, contadores neutros e trilhos de progresso)
* `--border-light: #e2e8f0;` (Borda padrão de painéis, inputs e botões secundários)
* `--border-subtle: #edf1f5;` (Divisores internos hairline entre seções e linhas)

### Marca & Semântica
* `--accent-primary: #0071e3;` (ou cor primária publicada no White-Label — usada em CTAs primários, links e foco)
* `--btn-primary-bg` / `--btn-primary-hover` / `--btn-primary-text`
* Semântica de pontos indicadores e texto positivo/negativo: `--success: #10b981;`, `--warning: #f59e0b;`, `--danger: #ef4444;`, `--info: #3b82f6;`

---

## 3. Escala Tipográfica Oficial

Fonte oficial: `'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif` (importada via `@fontsource/plus-jakarta-sans` nos pesos reais `400`, `500`, `600` e `700` para evitar *faux-bold*).
Valores financeiros, quantidades e percentuais em KPIs e tabelas devem usar `font-variant-numeric: tabular-nums`.

| Token CSS | Tamanho | Peso | Aplicação |
| :--- | :--- | :--- | :--- |
| `--font-size-2xl` | `1.5rem` (24px) | `700` | Títulos principais de página |
| `--font-size-xl` | `1.5rem` (24px) | `700` | Valores numéricos de destaque (`MetricCard`) |
| `--font-size-lg` | `1.0625rem` (17px) | `600` | Títulos de modais e painéis principais |
| `--font-size-md` | `0.9375rem` (15px) | `600` | Subtítulos de seção |
| `--font-size-base` | `0.875rem` (14px) | `500` | Inputs, texto principal e corpo |
| `--font-size-sm` | `0.8125rem` (13px) | `500` | Células de tabelas, botões e navegação |
| `--font-size-xs` | `0.75rem` (12px) | `500` | Labels de campos, cabeçalhos `th` e metadados |
| `--font-size-2xs` | `0.6875rem` (11px) | `600` | Pills de status e contadores compactos |

---

## 4. Padronização Obrigatória de Campos & Controles

Todos os formulários, modais e toolbars seguem exatamente o mesmo contrato visual:

1. **Inputs, Dropdowns e Textareas (`.input-premium` / `SelectDropdown` / `.form-group`)**:
   - Altura fixa de `36px` para inputs e selects padrão (`height: 36px`), `34px` em toolbars (`size="toolbar"`) e `32px` em linhas de tabela (`size="sm"`).
   - Listas suspensas devem usar `SelectDropdown` (`.select-dropdown-menu` renderizado em portal com borda neutra, `--bg-secondary` no hover, `--accent-bg` + `--accent-primary` no item ativo e animação `.dropdown-enter`) — **evitar popups `<select>` nativos do navegador**.
   - Borda `1px solid var(--border-light)`, fundo `var(--bg-primary)`, raio `var(--radius-sm)` (`8px`), fonte `0.8125rem`–`0.875rem`.
   - Estado `:focus`: borda `var(--accent-primary)` com anel suave `0 0 0 2px rgba(var(--accent-primary-rgb), 0.14)`.
   - Labels sempre acima do campo, em **Sentence case**, `font-size: 0.75rem`, `font-weight: 500`, `color: var(--text-secondary)`.
2. **Campo de Busca (`.search-input-wrap`)**:
   - Lupa à esquerda (`14px`, `--text-muted`), padding esquerdo `34px`, altura `34px` dentro de toolbars de lista, opcionalmente com dica `/` discreta à direita quando suportar atalho de teclado.
3. **Seleção de Opções, Switches e Checkboxes (`ToggleSwitch` / `.ui-checkbox`)**:
   - Nunca usar preenchimentos pastéis ou bordas coloridas ao selecionar cards/rádio.
   - Interruptores booleanos (ativar/desativar recursos ou permissões) usam `ToggleSwitch` (`.toggle-switch`, pílula deslizante `--success` `#10b981` quando ativo e `#cbd5e1` quando inativo).
   - Termos de aceite e seleções múltiplas em lote usam checkbox limpa `.ui-checkbox`.
4. **Abas e Filtros Segmentados (`SegmentedControl` / `.segmented-tabs`)**:
   - Trilho neutro (`background: var(--bg-tertiary); padding: 3px; border-radius: var(--radius-md);`).
   - Indicador deslizante suave (`.segmented-thumb`) em superfície branca elevada (`background: var(--bg-primary); box-shadow: 0 1px 3px rgba(15, 23, 42, 0.08);`) com transição de `280ms cubic-bezier(0.22, 1, 0.36, 1)` entre abas; rótulo e contador ativo usam `--accent-primary` e véu `--accent-bg` no contador, **sem ícones dentro das abas**.
   - Contadores numéricos opcionais inline (`0.6875rem`, `--text-muted`).
5. **Botões (`.btn`)**:
   - Altura consistente `36px` (ou `32px` em ações de linha de tabela `.btn-sm`).
   - Apenas **1 botão primário (`.btn-primary`)** por contexto/cabeçalho; ações secundárias usam `.btn-secondary` ou `.btn-ghost`.
   - Feedback tátil `:active`: `transform: scale(0.985)`.

---

## 5. Padronização Obrigatória de Listas & Tabelas (`DataPanel`)

Todas as listagens multi-clínica seguem a estrutura unificada de painel único:

1. **Estrutura do Painel (`.list-panel`)**:
   - Container único branco com borda `1px solid var(--border-light)` e `border-radius: var(--radius-lg)`.
   - **Cabeçalho Integrado (`.list-panel-header`)**: Título da lista + contagem discreta à esquerda; controles (ações ou exportação) à direita.
   - **Toolbar Integrada (`.list-toolbar`)**: `SegmentedControl` de filtros à esquerda + campo de busca (`.search-input-wrap`) à direita, dentro do mesmo painel acima do `<thead>`.
2. **Anatomia da Tabela (`.data-table`)**:
   - Cabeçalho `th`: fundo `var(--bg-secondary)` (ou transparente com `border-bottom: 1px solid var(--border-light)`), texto `0.75rem`, `font-weight: 600`, `color: var(--text-muted)`, sem `ALL CAPS` agressivo.
   - Células `td`: `padding: 12px 16px`, máximo de **2 linhas** por célula (título em `--text-primary` peso `600` + subtítulo discreto em `--text-muted` `0.75rem`).
   - Alinhamento: textos à esquerda; valores monetários, datas numéricas e contagens à direita com `tabular-nums`; ações alinhadas à direita.
   - Última linha da tabela sem `border-bottom` redundante.
   - Hover de linha suave (`background-color: var(--bg-secondary)`).
3. **Status Pills (`.badge`)**:
   - Superfície neutra (`background: var(--bg-primary); border: 1px solid var(--border-light); border-radius: var(--radius-full);`).
   - Indicador semântico via ponto `7px` (`::before`) + cor direta no texto da badge (`--accent-primary`, `#047857`, `#b45309`, `#be123c`, `#6d28d9`) — **nunca fundo pastel nem borda colorida**.
   - **Avatares e micro-barras**: avatares ativos e `MetricCard` com proporção calculada (`progress`) usam tints translúcidos suaves (`rgba(..., 0.12)` / `var(--accent-bg)`) e barra fina de `4px`.
4. **Listas Simples / Timelines / Permissões**:
   - Itens separados por `border-bottom: 1px solid var(--border-subtle)` dentro de um único container, jamais caixas cinzas com bordas empilhadas.

---

## 6. Catálogo de Micro-Animações Fluidas

Animações devem ser curtas, funcionais, executadas apenas em `opacity` e `transform` (GPU-friendly) e **sempre** respeitar `@media (prefers-reduced-motion: reduce)`:

* **Indicador deslizante de abas (`.segmented-thumb-animated`)**: `280ms cubic-bezier(0.22, 1, 0.36, 1)` deslizando entre os botões ativos (`transform` e `width`).
* **Troca de painéis internos (`.tab-panel-enter`)**: `240ms cubic-bezier(0.22, 1, 0.36, 1)` (`opacity: 0 -> 1`, `translate3d(0, 6px, 0) -> 0`).
* **Entrada de página (`.page-enter`)**: `280ms cubic-bezier(0.22, 1, 0.36, 1)` (`opacity: 0 -> 1`, `translate3d(0, 8px, 0) -> 0`).
* **Entrada de modais (`.modal-box`)**: `260ms cubic-bezier(0.22, 1, 0.36, 1)` (`opacity: 0 -> 1`, `scale(0.985 -> 1)` + `translate3d(0, 8px, 0) -> 0`).
* **Entrada de menus dropdown (`.dropdown-enter`)**: `180ms cubic-bezier(0.22, 1, 0.36, 1)` (`opacity: 0 -> 1`, `translate3d(0, -4px, 0) -> 0`).
* **Feedback de botão**: `:active { transform: scale(0.985); }` em `120ms`.
* **Skeletons planos (`.skeleton-block`)**: pulso suave de opacidade (`1.6s ease-in-out infinite`, sem gradientes).
* **Spinner e atualização (`.animate-spin`)**: rotação contínua `0.85s linear infinite`.
* **Indicador ao vivo (`.live-dot-pulse`)**: pulso sutil restrito ao ponto de sincronização/status ativo.
