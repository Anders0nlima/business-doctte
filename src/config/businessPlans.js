/**
 * @file src/config/businessPlans.js
 * Catálogo oficial de planos corporativos da Holding (Torre de Controle + White-Label),
 * add-ons de escala e espelho de planos das unidades clínicas sincronizado com o CRM Doctte.
 */

export const HOLDING_PLAN_IDS = {
  STANDARD: 'standard',
  WHITELABEL: 'whitelabel',
  ENTERPRISE: 'enterprise',
};

export const HOLDING_PLANS = {
  standard: {
    id: 'standard',
    name: 'Business Standard',
    tagline: 'Torre de controle multi-clínica gratuita',
    priceMonthly: 0,
    priceAnnual: 0,
    maxClinics: 10,
    maxDomains: 0,
    whitelabelEnabled: false,
    hidePoweredByAllowed: false,
    customEmailSenderAllowed: false,
    badge: 'Gratuito',
    features: [
      'Até 10 clínicas conectadas na Torre de Controle',
      'DRE consolidada, benchmark e Fila Virtual',
      'Fatura Única em Lote + Pool de Créditos Pix',
      'Identidade visual e URL padrão Doctte',
    ],
  },
  whitelabel: {
    id: 'whitelabel',
    name: 'White-Label Essencial',
    tagline: 'Sua marca e domínio próprio no CRM e portais',
    priceMonthly: 99,
    priceAnnual: 990,
    maxClinics: 10,
    maxDomains: 2,
    whitelabelEnabled: true,
    hidePoweredByAllowed: false,
    customEmailSenderAllowed: false,
    badge: 'Mais Popular',
    features: [
      'Até 10 clínicas e 2 domínios customizados (CNAME + SSL)',
      'Logo, cores WCAG, favicon, PWA e widget de agendamento',
      'Governança de cobrança por clínica (Holding ou Unidade)',
      'App do Paciente White-Label (modo subsidiado pela Rede Doctte; opcional Ad-Free)',
      'Mantém selo discreto "Tecnologia Doctte" no rodapé',
    ],
  },
  enterprise: {
    id: 'enterprise',
    name: 'White-Label Completo',
    tagline: 'Marca 100% autônoma para redes e franquias',
    priceMonthly: 249,
    priceAnnual: 2490,
    maxClinics: 30,
    maxDomains: 6,
    whitelabelEnabled: true,
    hidePoweredByAllowed: true,
    customEmailSenderAllowed: true,
    badge: 'Escala Total',
    features: [
      'Até 30 clínicas ativas e 6 domínios próprios',
      'Oculta "Tecnologia Doctte" no login e portais do paciente',
      'App do Paciente White-Label (modo subsidiado com opção Ad-Free)',
      'Remetente de e-mail transacional próprio da rede',
      'Gestão financeira consolidada + Pool ilimitado',
    ],
  },
};

export const HOLDING_ADDONS = {
  extra_clinic_slot: {
    id: 'extra_clinic_slot',
    name: '+1 Unidade na Holding',
    description: 'Amplia permanentemente em +1 o limite de clínicas ativas da organização.',
    priceMonthly: 19,
    priceAnnual: 190,
    unitLabel: 'unidade',
  },
  extra_clinic_pack_5: {
    id: 'extra_clinic_pack_5',
    name: 'Pacote +5 Unidades',
    description: 'Escala em bloco com 27% de economia sobre slots avulsos.',
    priceMonthly: 69,
    priceAnnual: 690,
    unitLabel: 'pacote (+5)',
  },
  extra_domain_slot: {
    id: 'extra_domain_slot',
    name: '+1 Domínio Próprio',
    description: 'Adiciona mais 1 domínio CNAME personalizado (ex: unidade/marca regional).',
    priceMonthly: 29,
    priceAnnual: 290,
    unitLabel: 'domínio',
  },
  ad_free_patient_app: {
    id: 'ad_free_patient_app',
    name: 'App do Paciente Sem Anúncios (Ad-Free)',
    description: 'Remove 100% dos anúncios e recomendações externas patrocinadas no App do Paciente White-Label desta rede.',
    priceMonthly: 149,
    priceAnnual: 1490,
    unitLabel: 'rede',
  },
};

// Espelho exato de CRM_M-dido_TCCINE/src/config/subscriptionPlans.js
export const CRM_UNIT_PLANS = {
  starter: {
    id: 'starter',
    name: 'Starter',
    priceMonthly: 80,
    priceAnnual: 800,
    includedDoctors: 1,
    includedStaff: 0,
  },
  professional: {
    id: 'professional',
    name: 'Professional',
    priceMonthly: 150,
    priceAnnual: 1500,
    includedDoctors: 1,
    includedStaff: 1,
  },
  elite: {
    id: 'elite',
    name: 'Elite',
    priceMonthly: 450,
    priceAnnual: 4500,
    includedDoctors: 5,
    includedStaff: 5,
  },
};

export const CRM_UNIT_ADDONS = {
  extra_doctor: {
    id: 'extra_doctor',
    label: 'Profissional / Médico Extra',
    priceMonthly: 80,
    priceAnnual: 800,
    kind: 'recurring',
  },
  extra_staff: {
    id: 'extra_staff',
    label: 'Secretária / Operacional Extra',
    priceMonthly: 24,
    priceAnnual: 240,
    kind: 'recurring',
  },
  whatsapp_business_setup: {
    id: 'whatsapp_business_setup',
    label: 'Implantação WhatsApp Business',
    priceMonthly: 49,
    priceAnnual: 49,
    kind: 'one_time',
  },
};

export const UNIT_SUBSCRIPTION_STATUS_META = {
  active: { label: 'Ativa', tone: 'green' },
  trial: { label: 'Em Trial', tone: 'blue' },
  past_due_grace: { label: 'Carência', tone: 'orange' },
  past_due_restricted: { label: 'Restrita', tone: 'red' },
  past_due: { label: 'Em Atraso', tone: 'orange' },
  canceled: { label: 'Cancelada', tone: 'neutral' },
  expired: { label: 'Expirada', tone: 'red' },
};

export const BILLING_MANAGEMENT_LABELS = {
  none: 'Não autorizada',
  pending_clinic_approval: 'Aguardando aceite CRM',
  managed_by_holding: 'Autorizada',
};

export const BILLING_PAYER_MODE_LABELS = {
  clinic_self: 'Clínica paga',
  holding_consolidated: 'Holding centraliza',
};
