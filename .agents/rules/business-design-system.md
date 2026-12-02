# Business Doctte — Design System & Style Guide (CSS Puro)

Este documento define as regras de **Design System, Tipografia, Paleta de Cores e Microcopy** obrigatórias para o **Business Doctte** (`src/pages/*`, `src/components/*`).

O projeto adota o **mesmo Design System do CRM Doctte**, operando 100% com **CSS Puro** e variáveis de design tokens (`:root`).

---

## 🚫 1. Anti-Padrões Visuais Obrigatórios (O que NUNCA fazer)

1. **NUNCA usar Tailwind CSS ou classes utilitárias no JSX:**
   - O projeto adota CSS Puro. Crie sempre arquivos `.css` correspondentes para cada componente ou página.
2. **NUNCA usar Blur (`filter: blur(...)`, glassmorphism ou fundos translúcidos):**
   - Efeitos de blur degradam o desempenho e afetam a nitidez corporativa dos números e tabelas de DRE.
   - **Padrão:** Utilize sempre superfícies sólidas, limpas e 100% opacas (`#ffffff` ou `#f8fafc`) com bordas sutis (`#e2e8f0` ou `#f1f5f9`).
3. **NUNCA usar Gradientes chamativos nem Banners Pastéis Largos:**
   - O design é **estritamente FLAT e corporativo**. Fundos sólidos uniformes (`#ffffff`, `#f8fafc`) com bordas sutis (`#e2e8f0`) e filete lateral semântico (`var(--accent-primary)` ou cor de status discreta). Proibido faixas ou banners horizontais largos em cores pastéis/âmbar chamativas (`#fffbeb`, `#fef3c7`). Pequenos badges/pills de status podem usar fundos semânticos suaves apenas quando compactos.
4. **NUNCA usar Cores Neon ou Estridentes:**
   - Paleta corporativa sóbria baseada em **Slate** com destaques em azul safira (`#0071e3`), esmeralda (`#059669`) e âmbar restrito a pequenos badges/pills pontuais.
5. **NUNCA usar Emojis na Interface do Usuário:**
   - Proibido usar emojis em botões, abas, títulos, modais, cards, tabelas ou badges. Empregue exclusivamente ícones do **Lucide React**.
6. **NUNCA usar Excesso de Ícones ou Textos Longos:**
   - Ícones devem ser estritamente funcionais ou identificadores pontuais, nunca decorativos em palavras autoexplicativas. Dimensões: 14px a 18px com espessura sutil (`strokeWidth={1.5}` ou `strokeWidth={1.75}`).
   - Microcopy executivo enxuto: evite parágrafos extensos e mantenha KPIs e alertas diretos em até 1 ou 2 frases objetivas.
7. **NUNCA usar Preto Puro (`#000000`):**
   - Sempre utilize a escala **Slate** (`#0f172a` para títulos, `#334155` para corpo).
8. **NUNCA usar tamanhos de fonte (`font-size`) arbitrários:**
   - Siga rigorosamente a **Escala Tipográfica de 7 Níveis** via variáveis CSS.

---

## 🎨 2. Paleta de Cores Oficial e Tokens em `:root`

### Hierarquia de Texto
* `--text-primary: #0f172a;` (Slate 900 - Títulos e KPIs de destaque)
* `--text-secondary: #334155;` (Slate 700 - Subtítulos e corpo principal)
* `--text-muted: #64748b;` (Slate 500 - Rótulos e labels secundários)
* `--text-placeholder: #94a3b8;` (Slate 400 - Placeholders e dicas)

### Cores Estruturais e Superfícies
* `--bg-primary: #ffffff;` (Cards, modais e superfícies principais)
* `--bg-secondary: #f8fafc;` (Fundo global da aplicação)
* `--bg-tertiary: #f1f5f9;` (Hover de linhas e fundos neutros secundários)
* `--border-light: #e2e8f0;` (Borda padrão de cards, tabelas e inputs)
* `--border-subtle: #f1f5f9;` (Divisores internos leves)

### Cores Semânticas de Estado
* `--accent-primary: #0071e3;` (Sapphire Blue Corporativo - Ação principal)
* `--accent-hover: #005bb5;`
* `--accent-bg: rgba(0, 113, 227, 0.08);`
* `--success: #059669;` | `--success-bg: #ecfdf5;` | `--success-border: #a7f3d0;`
* `--warning: #d97706;` | `--warning-bg: #fffbeb;` | `--warning-border: #fed7aa;`
* `--danger: #e11d48;` | `--danger-bg: #fff1f2;` | `--danger-border: #fecdd3;`

---

## 🔤 3. Escala Tipográfica Oficial

Fonte: `-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`.

| Token CSS | Tamanho | Peso | Aplicação |
| :--- | :--- | :--- | :--- |
| `--font-size-display` | `1.35rem` (21.6px) | `700` | Nome da Holding e Títulos principais |
| `--font-size-xl` | `1.25rem` (20px) | `700` | Títulos de Cards de KPIs e Relatórios |
| `--font-size-lg` | `1.10rem` (17.6px) | `600` | Títulos de Seções e Cabeçalhos de Modais |
| `--font-size-base` | `0.875rem` (14px) | `500` | Texto de leitura, inputs, tabelas |
| `--font-size-sm` | `0.80rem` (12.8px) | `500` | Metadados, subtítulos de tabelas |
| `--font-size-xs` | `0.72rem` (11.5px) | `600` | Labels em uppercase, tags |
| `--font-size-badge` | `0.68rem` (10.8px) | `700` | Badges de status (Ativo, Pendente, Suspenso) |

---

## 🧩 4. Padrões de Elementos de Interface

### Cards de Métricas (`MetricCard`):
```css
.metric-card {
  background: var(--bg-primary);
  border: 1px solid var(--border-light);
  border-radius: var(--radius-md);
  padding: 16px 20px;
}
```

### Tabelas Consolidadas (Multi-Unidades / DRE):
* Cabeçalhos `th`: `background: var(--bg-secondary)`, `color: var(--text-muted)`, `font-size: var(--font-size-xs)`, `text-transform: uppercase`, `letter-spacing: 0.05em`.
* Células `td`: `padding: 12px 16px`, `color: var(--text-secondary)`, `font-size: var(--font-size-base)`, `border-bottom: 1px solid var(--border-subtle)`.
* Hover na linha: `background: #f8fbff;`.

