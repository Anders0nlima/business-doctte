# Contexto Mestre de Integração — Cotapubli × Ecossistema Doctte

> **Documento Único da Verdade para Agentes de IA e Desenvolvedores.**
> Sempre leia este arquivo antes de alterar qualquer um dos 4 repositórios ligados à rede de Retail Media & DOOH em Saúde.

---

## 1. Visão dos 4 Projetos e Responsabilidades

| Repositório | Caminho Local | Domínio Produção | Supabase (`ref`) | Papel na Integração |
|---|---|---|---|---|
| **Cotapubli** | `C:\Users\lucas\OneDrive\Documentos\GitHub\Cotapubli` | `https://cotapubli.vercel.app` | `rtmizqfwemqqqyojzpuu` | Marketplace comercial: vitrine de espaços (App Doctte + TVs das clínicas), checkout real (Mercado Pago atrás de `PaymentProvider`), envio de criativos + CEP/raio em km, moderação dos espaços oficiais Doctte (`lucascon85@gmail.com`) e painel de métricas do anunciante. |
| **business-doctte** | `C:\Users\lucas\OneDrive\Documentos\GitHub\business-doctte` | `business.doctte.com` | `rxeaydmobtprjilzkifd` | Centro de comando B2B (`MediaHubPage` `/media-hub`): termo de aceite de mídia, publicação de TVs das unidades para a Cotapubli, curadoria/aprovação com preview fiel do `CallPanel`, bloqueio de categorias, chave White-Label *Ad-Supported* vs. *Ad-Free* (`R$ 149/mês`) e crédito de TVs no Pool (`business_pool_wallets`). |
| **CRM_M-dido_TCCINE** | `C:\Users\lucas\OneDrive\Documentos\GitHub\CRM_M-dido_TCCINE` | `app.doctte.com` | `rxeaydmobtprjilzkifd` | Camada enxuta e segura (zero alteração em prontuário/agenda): card `CotapubliTvControlCard` em **Configurações → Integrações** + intercalação de anúncios aprovados no `CallPanel` / `TvIdleMediaStage` com QR Code dinâmico rastreável e *proof-of-play*. |
| **Doctte_App_user** | `C:\Users\lucas\OneDrive\Documentos\GitHub\Doctte_App_user` | `meu.doctte.com` | `rxeaydmobtprjilzkifd` | Entrega geolocalizada por **raio real (km)** com fallback Cidade/UF em **3 pontos**: Home (até 3 cards), Contextual em Receitas/Exames (máx. 1 card separado) e Diretório (*Busque um Médico*, até 2 destaques). Suprime tudo quando White-Label tiver `patient_app_ad_free = true`. |

---

## 2. Regras Inegociáveis de Negócio, Ética (CFM) e LGPD

1. **Separação Ética CFM (Modelo Mevo / Memed):**
   - Anúncios de óticas, farmácias e laboratórios no `Doctte_App_user` são relação **exclusiva Anunciante ↔ Cotapubli ↔ Doctte**.
   - Clínicas e médicos **nunca** recebem comissão sobre vendas de óticas, farmácias ou exames, nem fazem indicação comercial vinculada a receita.
   - Todo card no App deve exibir rótulo explícito (`Publicidade • Rede Doctte`) visualmente separado da prescrição ou diagnóstico.
2. **Modelo White-Label Subsidiado vs. Ad-Free:**
   - Planos `whitelabel` (R$ 99/mês) e `enterprise` (R$ 249/mês) em `businessPlans.js` operam no modo **Subsidiado com Rede de Anúncios Doctte** (`patient_app_ad_free = false`).
   - O add-on `ad_free_patient_app` (**R$ 149/mês** / **R$ 1.490/ano**) habilita `patient_app_ad_free = true`, removendo 100% dos anúncios do App do Paciente daquela holding.
3. **Regra Financeira das TVs da Clínica (`80/20` + Bônus de 5%):**
   - Espaços físicos de TV (`placement_channel = 'clinic_tv'`) gerenciados pelo Doctte Business repartem **80% Clínica / 20% Ecossistema**.
   - Quando a holding seleciona `tv_payout_mode = 'pool_credit'`, recebe **+5% de bônus** sobre sua parcela líquida (ou seja, `total_price * 0.80 * 1.05` = 84% do valor bruto em crédito) via `credit_holding_pool_atomic` com `entry_type = 'cotapubli_tv_credit'` e `idempotency_key = 'cotapubli_tv_' || cotapubli_reservation_id`.
   - Ao ativar a monetização de TVs, registrar obrigatoriamente `terms_accepted_at` e `terms_accepted_by` em `business_ad_configs`.
4. **Privacidade Absoluta (LGPD):**
   - A Cotapubli **jamais** lê ou recebe nomes, CPFs, telefones, endereços ou prontuários de pacientes.
   - O cálculo de distância em km (`Haversine`) executa **exclusivamente no banco da Doctte** via RPC `get_patient_contextual_ads`. A Cotapubli recebe somente métricas agregadas por dia (`impressions`, `clicks`, `qr_scans`).
5. **Expiração Automática, Saturação e Modo Demonstração:**
   - Todas as RPCs de entrega (`get_patient_contextual_ads` e `get_tv_panel_state_by_token`) devem filtrar `is_active = true`, `starts_at <= now()` e `(ends_at IS NULL OR ends_at >= now())`.
   - `Doctte_App_user`: máximo **3 cards** na Home, **1 card** contextual em Documentos/Tratamentos e **2 destaques** no Diretório, sempre com botão discreto **Ocultar** na sessão (`sessionStorage`).
   - `doctte_ad_campaigns.is_demo`: flag para alternar campanhas-modelo em apresentações para investidores.
6. **Sem Storage Novo para Vídeo MP4:**
   - Criativos de imagem usam o bucket público `media_images` já existente na Cotapubli; vídeos na TV usam URL de YouTube no `TvIdleMediaStage`.

---

## 3. Contratos de Banco de Dados

### 3.1 Supabase Cotapubli (`rtmizqfwemqqqyojzpuu`)
- **Perfis âncora já existentes:**
  - `11111111-1111-4111-8111-111111111101` → `Doctte` (`midia@doctte.com.br`)
  - `11111111-1111-4111-8111-111111111102` → `Clínica A — Portfólio Doctte Business`
- **`public.media_assets` (novas colunas):**
  - `latitude NUMERIC(9,6)`, `longitude NUMERIC(9,6)`, `coverage_radius_km INTEGER DEFAULT 5`
  - `ad_channel TEXT` (`'patient_app_home' | 'patient_app_contextual' | 'directory_featured' | 'clinic_tv' | 'other'`)
  - `contextual_trigger TEXT` (`'pharmacy' | 'optical' | 'lab' | 'general'`)
  - `external_source TEXT`, `external_clinic_id UUID`, `external_business_id UUID`
- **`public.reservations` (novas colunas):**
  - Pagamento: `payment_provider TEXT DEFAULT 'mercadopago'`, `external_payment_id TEXT`, `payment_status TEXT DEFAULT 'pending'`, `paid_at TIMESTAMPTZ`, `pix_qr_code TEXT`, `pix_qr_code_base64 TEXT`
  - Criativo e segmento: `creative_title TEXT`, `creative_subtitle TEXT`, `creative_cta TEXT`, `creative_image_url TEXT`, `creative_youtube_url TEXT`, `destination_url TEXT`, `whatsapp_number TEXT`, `coupon_code TEXT`, `target_cep TEXT`, `target_city TEXT`, `target_state TEXT`, `target_lat NUMERIC(9,6)`, `target_lng NUMERIC(9,6)`, `target_radius_km INTEGER DEFAULT 5`, `target_specialty TEXT`
  - Sincronização: `short_code TEXT UNIQUE`, `moderation_status TEXT DEFAULT 'pending_creative'`, `doctte_synced_at TIMESTAMPTZ`, `starts_at TIMESTAMPTZ`, `ends_at TIMESTAMPTZ`
- **`public.ad_metrics_daily`:**
  - `id UUID PK`, `reservation_id UUID FK`, `metric_date DATE`, `channel TEXT`, `impressions INT`, `clicks INT`, `qr_scans INT`
  - `CONSTRAINT uq_ad_metrics_res_date_channel UNIQUE (reservation_id, metric_date, channel)`

### 3.2 Supabase Doctte (`rxeaydmobtprjilzkifd`)
- **`public.user_health_profiles`:** adicionar `latitude NUMERIC(9,6)`, `longitude NUMERIC(9,6)`.
- **`public.business_ad_configs`:** `business_id PK`, `tv_monetization_enabled`, `tv_payout_mode`, `tv_credit_bonus_pct` (`5.00`), `revenue_share_clinic_pct` (`80.00`), `blocked_categories TEXT[]`, `patient_app_ad_free`, `terms_accepted_at`, `terms_accepted_by`.
- **`public.clinic_ad_settings`:** `clinic_id PK`, `tv_ads_enabled`, `mix_ratio_own_to_ad` (`1`), `allowed_tv_device_ids UUID[]`, `paused_campaign_ids UUID[]`, `updated_by`, `updated_at`.
- **`public.doctte_ad_campaigns`:** `id PK`, `cotapubli_reservation_id UNIQUE`, `cotapubli_asset_id`, `placement_channel`, `contextual_trigger`, `advertiser_name`, `category`, `title`, `subtitle`, `cta_label`, `image_url`, `youtube_url`, `short_code UNIQUE`, `destination_url`, `coupon_code`, `target_city`, `target_state`, `target_lat`, `target_lng`, `target_radius_km`, `target_specialty`, `target_clinic_ids UUID[]`, `target_business_id`, `approval_status`, `approved_by`, `approved_at`, `rejection_reason`, `starts_at`, `ends_at`, `is_active`, `is_demo`.
- **`public.doctte_ad_events_daily`:** `id PK`, `campaign_id FK`, `event_date DATE`, `clinic_key UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000000'::uuid`, `clinic_id UUID`, `channel TEXT`, `impressions INT`, `clicks INT`, `qr_scans INT`, `CONSTRAINT uq_doctte_ad_events_daily UNIQUE (campaign_id, event_date, clinic_key, channel)`.
- **RPCs:** `get_patient_contextual_ads`, `record_ad_event`, `get_tv_panel_state_by_token` (atualizada), `build_public_branding_payload` (atualizada com `patient_app_ad_free`).

---

## 4. Contrato HTTP / HMAC entre os Dois Supabases

### Autenticação Server-to-Server
- Header `x-cotapubli-timestamp`: Unix epoch em segundos (tolerância máxima ±300s).
- Header `x-cotapubli-signature`: `HMAC-SHA256(COTAPUBLI_SYNC_SECRET, "${timestamp}.${rawBody}")` em hex.

### Endpoints de Integração
1. **Cotapubli → Doctte (`https://rxeaydmobtprjilzkifd.supabase.co/functions/v1/cotapubli-sync-gateway`):**
   - `action: 'upsert_paid_campaign'`: enviado pelo webhook/moderação da Cotapubli. Cria/atualiza `doctte_ad_campaigns` e, se `placement_channel === 'clinic_tv'` com `payment_status === 'approved'` e `tv_payout_mode === 'pool_credit'` (não demo), credita `business_pool_wallets` via `credit_holding_pool_atomic`.
   - `action: 'pull_metrics_rollup'` e `action: 'cron_push_metrics'`: consultam ou enviam rollups diários de `doctte_ad_events_daily` para `POST https://<cotapubli>/api/integrations/doctte/metrics`.
2. **Doctte Business → Cotapubli (`POST https://<cotapubli>/api/integrations/doctte/sync-inventory`):**
   - Publica ou atualiza `media_assets` de `clinic_tv` vinculando `external_clinic_id` e `external_business_id`.
3. **Doctte Business → Cotapubli (`POST https://<cotapubli>/api/integrations/doctte/moderation`):**
   - Notifica aprovação, pausa ou recusa (com motivo) de criativo de TV.
4. **Rastreamento Público (`GET https://rxeaydmobtprjilzkifd.supabase.co/functions/v1/ad-redirect?code=<short_code>&channel=<canal>&src=qr|app&clinic_id=<uuid>`):**
   - Incrementa `qr_scans` (`channel=clinic_tv` / `src=qr`) ou `clicks` (`src=app`) e redireciona (`302`) para `destination_url` com parâmetros UTM.

---

## 5. Diretrizes de Design & Qualidade por Projeto

- **`business-doctte` & `CRM_M-dido_TCCINE`:** CSS Puro com design tokens em `:root`, design estritamente FLAT (proibido Tailwind, blur, gradientes, neon, emojis e preto `#000000`), componentes ≤ 350 linhas, modais isolados em `*Modal.jsx`, lógica pura em `*Helpers.js` com testes `node:test`, e validação obrigatória via `npm run pre-deploy`.
- **`Doctte_App_user`:** manter consistência visual CliniQ Mobile, respeitar `PatientBrandingContext`, validar com `npx oxlint` e `npm run build`.
- **`Cotapubli`:** Next.js 16 App Router + TypeScript + CSS Modules, validar com `npx tsc --noEmit`, `npm run lint` e `npm run build`.
