# Diretrizes de Banco de Dados, Supabase & Multi-Tenancy (Business Doctte)

Este documento estabelece as regras obrigatórias para criação e manutenção de tabelas, funções (RPCs), políticas de segurança (RLS) e migrações no Supabase para o **Business Doctte**.

---

## 🏢 1. Modelo de Governança Multi-Tenancy (Holdings & Portfólios)

Diferente do CRM (onde o isolamento é por `clinic_id`), o **Business Doctte** opera em uma camada superior de **Holding / Portfólio**:

1. `business_portfolios`: Entidade corporativa (ex: "Holding Dr. Lucas", "Rede de Clínicas Oftalmo Sul").
2. `business_portfolio_members`: Membros executivos, diretores financeiros ou gestores da holding.
3. `portfolio_clinic_links`: Vínculos aprovados entre a Holding e as Clínicas operacionais do CRM Doctte.
   - Status possíveis: `pending_approval`, `active`, `suspended`, `revoked`.
   - Escopos concedidos: `full`, `analytics_only`, `marketing_only`, `financial_only`.

**Regra Absoluta:** O frontend do Business Doctte nunca consulta dados de uma clínica cujo vínculo não esteja no status `active` com o respectivo escopo permitido.

---

## 🚨 2. Regra Crítica: Concessão Explícita de Acesso à API (`GRANT`)

O Supabase exige concessão explícita para chamadas via Data API:

```sql
GRANT SELECT, INSERT, UPDATE, DELETE ON public.nome_da_tabela TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.nome_da_tabela TO service_role;
```

---

## ⚡ 3. Idempotência em Migrations

Toda migration SQL no diretório `supabase/migrations/` deve ser idempotente:
* Usar `CREATE TABLE IF NOT EXISTS`
* Usar `ADD COLUMN IF NOT EXISTS`
* Usar blocos `DO $$ BEGIN ... END $$;` para verificar e criar políticas RLS sem erro
* Usar `CREATE INDEX IF NOT EXISTS`

