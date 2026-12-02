import test, { describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  TIME_PERIODS,
  LOGIN_SEASONS,
  DEFAULT_DOCTTE_LIGHT_LOGO,
  DEFAULT_DOCTTE_DARK_LOGO,
  resolvePeriodOfDay,
  isChristmasSeason,
  resolveLoginSeason,
  getLoginBackgroundPreloadUrls,
  getLoginTimeGreeting,
  resolveLoginLogoUrl,
  buildLoginShortcutDocument,
  getLoginFormCopy,
  validatePasswordConfirmation,
} from '../src/utils/loginTimeHelpers.js';

describe('loginTimeHelpers — Atmosfera dinâmica e sazonalidade do login', () => {
  test('classifica corretamente manhã, tarde e noite', () => {
    assert.equal(resolvePeriodOfDay(5), TIME_PERIODS.MORNING);
    assert.equal(resolvePeriodOfDay(11), TIME_PERIODS.MORNING);
    assert.equal(resolvePeriodOfDay(12), TIME_PERIODS.AFTERNOON);
    assert.equal(resolvePeriodOfDay(17), TIME_PERIODS.AFTERNOON);
    assert.equal(resolvePeriodOfDay(18), TIME_PERIODS.NIGHT);
    assert.equal(resolvePeriodOfDay(2), TIME_PERIODS.NIGHT);
  });

  test('ativa imagens natalinas de 01/12 até 06/01 e retorna ao padrão em 07/01', () => {
    assert.equal(isChristmasSeason(new Date('2026-12-01T09:00:00')), true);
    assert.equal(isChristmasSeason(new Date('2026-12-25T15:00:00')), true);
    assert.equal(isChristmasSeason(new Date('2027-01-06T23:59:59')), true);
    assert.equal(isChristmasSeason(new Date('2026-11-30T23:59:59')), false);
    assert.equal(isChristmasSeason(new Date('2027-01-07T00:00:00')), false);

    assert.equal(resolveLoginSeason(new Date('2026-12-02T10:00:00')), LOGIN_SEASONS.CHRISTMAS);
    assert.equal(resolveLoginSeason(new Date('2027-01-07T10:00:00')), LOGIN_SEASONS.DEFAULT);
  });

  test('retorna URLs e mensagens corporativas por período e temporada', () => {
    const morning = getLoginTimeGreeting(new Date('2026-11-08T08:30:00'));
    assert.equal(morning.period, 'morning');
    assert.equal(morning.greeting, 'Bom dia');
    assert.equal(morning.bgImage, '/login-morning.png');
    assert.equal(morning.isNight, false);
    assert.equal(morning.iconName, 'Sunrise');

    const nightXmas = getLoginTimeGreeting(new Date('2026-12-02T21:00:00'));
    assert.equal(nightXmas.period, 'night');
    assert.equal(nightXmas.greeting, 'Boa noite');
    assert.equal(nightXmas.bgImage, '/login-night-christmas.jpg');
    assert.equal(nightXmas.isNight, true);
    assert.equal(nightXmas.isChristmas, true);
    assert.equal(nightXmas.iconName, 'Moon');

    assert.deepEqual(getLoginBackgroundPreloadUrls(new Date('2026-12-20T10:00:00')), [
      '/login-morning-christmas.jpg',
      '/login-afternoon-christmas.jpg',
      '/login-night-christmas.jpg',
    ]);
  });

  test('resolve logotipo padrão Doctte e white-label por superfície', () => {
    assert.equal(resolveLoginLogoUrl(null, false, 'light'), DEFAULT_DOCTTE_LIGHT_LOGO);
    assert.equal(resolveLoginLogoUrl(null, false, 'dark'), DEFAULT_DOCTTE_DARK_LOGO);
    assert.equal(
      resolveLoginLogoUrl({ logo_light_url: 'https://cdn/light.png', logo_dark_url: 'https://cdn/dark.png' }, true, 'dark'),
      'https://cdn/dark.png'
    );
    assert.equal(
      resolveLoginLogoUrl({ logo_light_url: 'https://cdn/light.png' }, true, 'dark'),
      'https://cdn/light.png'
    );
  });

  test('gera atalho HTML escapando caracteres especiais com segurança', () => {
    const doc = buildLoginShortcutDocument('https://business.doctte.com/', 'Rede "Saúde" <VIP>');
    assert.equal(doc.filename, 'Rede Saúde VIP - Atalho.html');
    assert.match(doc.content, /url=https:\/\/business\.doctte\.com\/login/);
    assert.match(doc.content, /<title>Rede &quot;Saúde&quot; &lt;VIP&gt;<\/title>/);
  });

  test('retorna textos apropriados para cada modo do formulário de login', () => {
    const loginCopy = getLoginFormCopy('login', false);
    assert.equal(loginCopy.title, 'Acesse sua conta');
    assert.match(loginCopy.subtitle, /CRM Doctte/i);
    assert.equal(loginCopy.submitLabel, 'Entrar na Suite');

    const wlCopy = getLoginFormCopy('login', true);
    assert.doesNotMatch(wlCopy.subtitle, /CRM Doctte/i);

    assert.equal(getLoginFormCopy('forgot').submitLabel, 'Enviar link de recuperação');
    assert.equal(getLoginFormCopy('recovery').submitLabel, 'Salvar nova senha');
  });

  test('valida tamanho mínimo e confirmação de senha no cadastro e na recuperação', () => {
    assert.equal(validatePasswordConfirmation('12345', '12345', false), 'A senha deve ter pelo menos 6 caracteres.');
    assert.equal(validatePasswordConfirmation('12345', '12345', true), 'A nova senha deve ter pelo menos 6 caracteres.');
    assert.equal(validatePasswordConfirmation('abcdef', 'abcdeg', false), 'A confirmação da senha não confere.');
    assert.equal(validatePasswordConfirmation('abcdef', 'abcdef', false), null);
  });
});
