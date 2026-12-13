import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_DOCTTE_BRANDING,
  normalizeHexColor,
  normalizeColorMode,
  resolveActionColor,
  hexToRgbTuple,
  getContrastRatio,
  evaluateBrandColorAccessibility,
  buildBrandCssVariables,
  normalizeHostname,
  validateCustomHostname,
  isAcceptedVercelCname,
  isAcceptedVercelIp,
  isOfficialDoctteHost,
  resolveEffectiveBrandLogo,
  normalizePatientInviteCode,
  buildPatientInviteLink,
} from '../src/utils/brandingThemeHelpers.js';
import {
  validateBrandImageFile,
  computeSquareContainedRect,
} from '../src/utils/imageResizeHelpers.js';

test('Normalização e conversão HEX/RGB da cor primária', () => {
  assert.equal(normalizeHexColor('#ABC'), '#aabbcc');
  assert.equal(normalizeHexColor('0071E3'), '#0071e3');
  assert.equal(normalizeHexColor('invalid', '#1e3a8a'), '#1e3a8a');
  assert.equal(hexToRgbTuple('#0071e3'), '0, 113, 227');
});

test('Auditoria de contraste WCAG 2.1 detecta cores claras e neon', () => {
  const darkBlue = evaluateBrandColorAccessibility('#1e3a8a');
  assert.equal(darkBlue.recommendedTextColor, '#ffffff');
  assert.equal(darkBlue.level, 'AAA');
  assert.equal(darkBlue.warnings.length, 0);

  const brightYellow = evaluateBrandColorAccessibility('#fde047');
  assert.equal(brightYellow.recommendedTextColor, '#0f172a');
  assert.equal(brightYellow.level, 'WARN');
  assert.ok(brightYellow.warnings.length >= 2);
  assert.ok(getContrastRatio('#1e3a8a', '#ffffff') > 8);
});

test('buildBrandCssVariables deriva tokens completos para :root e TopNavigation', () => {
  const varsSolid = buildBrandCssVariables({
    ...DEFAULT_DOCTTE_BRANDING,
    is_whitelabel: true,
    primary_color: '#047857',
    header_style: 'brand_solid',
  });

  assert.equal(varsSolid['--accent-primary'], '#047857');
  assert.equal(varsSolid['--accent-primary-rgb'], '4, 120, 87');
  assert.equal(varsSolid['--accent-contrast-text'], '#ffffff');
  assert.equal(varsSolid['--topnav-blue'], '#047857');
  assert.equal(varsSolid['--topnav-text'], '#ffffff');

  const varsClean = buildBrandCssVariables({
    ...DEFAULT_DOCTTE_BRANDING,
    is_whitelabel: true,
    primary_color: '#047857',
    header_style: 'clean_light',
  });

  assert.equal(varsClean['--topnav-blue'], '#ffffff');
  assert.equal(varsClean['--topnav-text'], '#0f172a');
});

test('Modo dual separa cor primária (marca/topo) e cor secundária (botões/ações)', () => {
  assert.equal(normalizeColorMode('dual'), 'dual');
  assert.equal(normalizeColorMode('single'), 'single');
  assert.equal(normalizeColorMode(undefined), 'single');

  const singleColor = resolveActionColor({
    color_mode: 'single',
    primary_color: '#1e3a8a',
    secondary_color: '#047857',
  });
  assert.equal(singleColor, '#1e3a8a');

  const dualColor = resolveActionColor({
    color_mode: 'dual',
    primary_color: '#1e3a8a',
    secondary_color: '#047857',
  });
  assert.equal(dualColor, '#047857');

  const varsSingle = buildBrandCssVariables({
    ...DEFAULT_DOCTTE_BRANDING,
    is_whitelabel: true,
    color_mode: 'single',
    primary_color: '#1e3a8a',
    secondary_color: '#0f172a',
  });
  assert.equal(varsSingle['--accent-primary'], '#1e3a8a');
  assert.equal(varsSingle['--btn-primary-bg'], '#1e3a8a');
  assert.equal(varsSingle['--brand-secondary'], '#1e3a8a');

  const varsDual = buildBrandCssVariables({
    ...DEFAULT_DOCTTE_BRANDING,
    is_whitelabel: true,
    color_mode: 'dual',
    primary_color: '#1e3a8a',
    secondary_color: '#047857',
    header_style: 'brand_solid',
  });
  assert.equal(varsDual['--accent-primary'], '#1e3a8a');
  assert.equal(varsDual['--topnav-blue'], '#1e3a8a');
  assert.equal(varsDual['--btn-primary-bg'], '#047857');
  assert.equal(varsDual['--btn-primary-rgb'], '4, 120, 87');
  assert.equal(varsDual['--btn-primary-text'], '#ffffff');
  assert.equal(varsDual['--brand-secondary'], '#047857');

  const themeSectionPath = path.resolve('src/components/whitelabel/WhitelabelThemeSection.jsx');
  const colorBlockPath = path.resolve('src/components/whitelabel/WhitelabelColorPickerBlock.jsx');
  const themeCssPath = path.resolve('src/components/whitelabel/WhitelabelThemeSection.css');
  const themeSrc = fs.readFileSync(themeSectionPath, 'utf8');
  const blockSrc = fs.readFileSync(colorBlockPath, 'utf8');
  const cssSrc = fs.readFileSync(themeCssPath, 'utf8');

  assert.ok(themeSrc.split(/\r?\n/).length <= 300, 'WhitelabelThemeSection.jsx deve respeitar modularidade');
  assert.ok(blockSrc.split(/\r?\n/).length <= 200, 'WhitelabelColorPickerBlock.jsx deve ser compacto');
  assert.equal(/backdrop-filter|linear-gradient|#000000/i.test(`${themeSrc}\n${blockSrc}\n${cssSrc}`), false);
});

test('Validação e normalização de hostname customizado bloqueia domínios reservados', () => {
  assert.equal(normalizeHostname('https://CRM.ClinicaSul.com.br:443/login'), 'crm.clinicasul.com.br');

  const valid = validateCustomHostname('https://crm.clinicasul.com.br/');
  assert.equal(valid.valid, true);
  assert.equal(valid.hostname, 'crm.clinicasul.com.br');

  assert.equal(validateCustomHostname('app.doctte.com').valid, false);
  assert.equal(validateCustomHostname('sub.doctte.com.br').valid, false);
  assert.equal(validateCustomHostname('localhost').valid, false);
  assert.equal(validateCustomHostname('192.168.0.1').valid, false);
  assert.equal(validateCustomHostname('invalido').valid, false);

  assert.equal(isOfficialDoctteHost('app.doctte.com'), true);
  assert.equal(isOfficialDoctteHost('crm.clinicasul.com.br'), false);
});

test('Validação de alvos CNAME e IPs da Vercel aceita padrões legados e por projeto', () => {
  assert.equal(isAcceptedVercelCname('cname.vercel-dns.com.'), true);
  assert.equal(isAcceptedVercelCname('1e533d447849baa4.vercel-dns-017.com.'), true);
  assert.equal(isAcceptedVercelCname('cname.vercel-dns-0.com'), true);
  assert.equal(isAcceptedVercelCname('evil-vercel-dns.com'), false);
  assert.equal(isAcceptedVercelCname('example.com'), false);

  assert.equal(isAcceptedVercelIp('76.76.21.21'), true);
  assert.equal(isAcceptedVercelIp('64.29.17.1'), true);
  assert.equal(isAcceptedVercelIp('216.198.79.1'), true);
  assert.equal(isAcceptedVercelIp('1.2.3.4'), false);
});

test('Resolução hierárquica de logo respeita modo da unidade', () => {
  const branding = {
    is_whitelabel: true,
    logo_light_url: 'https://cdn.example.com/network-light.png',
    logo_dark_url: 'https://cdn.example.com/network-dark.png',
  };

  assert.equal(
    resolveEffectiveBrandLogo({
      branding,
      clinicLogoUrl: 'https://cdn.example.com/unit.png',
      overrideMode: 'inherit_with_unit_logo',
    }),
    'https://cdn.example.com/unit.png'
  );

  assert.equal(
    resolveEffectiveBrandLogo({
      branding,
      clinicLogoUrl: null,
      overrideMode: 'inherit_with_unit_logo',
      variant: 'dark',
    }),
    'https://cdn.example.com/network-dark.png'
  );

  assert.equal(
    resolveEffectiveBrandLogo({
      branding,
      clinicLogoUrl: 'https://cdn.example.com/unit.png',
      overrideMode: 'force_network_logo',
    }),
    'https://cdn.example.com/network-light.png'
  );

  assert.equal(
    resolveEffectiveBrandLogo({
      branding,
      clinicLogoUrl: 'https://cdn.example.com/unit.png',
      overrideMode: 'independent',
    }),
    'https://cdn.example.com/unit.png'
  );
});

test('Validação e geometria de ícones PWA bloqueiam SVG e preservam proporção', () => {
  assert.equal(validateBrandImageFile({ type: 'image/svg+xml', size: 1024 }).valid, false);
  assert.equal(validateBrandImageFile({ type: 'image/png', size: 5 * 1024 * 1024 }).valid, false);
  assert.equal(validateBrandImageFile({ type: 'image/png', size: 120 * 1024 }).valid, true);

  const rect = computeSquareContainedRect(800, 400, 512, 0.1);
  assert.equal(rect.width > rect.height, true);
  assert.ok(rect.x >= 0 && rect.y > 0);
  assert.equal(rect.width / rect.height, 2);
});

test('Normalização de código de convite e link do App do Paciente', () => {
  assert.equal(normalizePatientInviteCode('  oftalmo aqui!@#  '), 'OFTALMOAQUI');
  assert.equal(normalizePatientInviteCode('rede-sul_01'), 'REDE-SUL_01');
  assert.equal(
    buildPatientInviteLink({ inviteCode: 'oftalmoaqui' }),
    'https://meu.doctte.com/login?convite=OFTALMOAQUI'
  );
  assert.equal(
    buildPatientInviteLink({
      inviteCode: 'OFTALMO',
      patientAppOrigin: 'https://app.oftalmoaqui.com.br/',
    }),
    'https://app.oftalmoaqui.com.br/login?convite=OFTALMO'
  );
  assert.equal(buildPatientInviteLink({ inviteCode: '' }), 'https://meu.doctte.com/login');
});
