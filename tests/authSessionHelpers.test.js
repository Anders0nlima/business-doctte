import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  shouldRehydrateSession,
  translateAuthErrorMessage,
  resolveWhitelabelTabKey,
  readUnsavedWhitelabelDraft,
  syncUnsavedWhitelabelDraft,
} from '../src/utils/authSessionHelpers.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

test('shouldRehydrateSession evita reload completo ao voltar para a aba do navegador', () => {
  assert.equal(
    shouldRehydrateSession({
      event: 'SIGNED_IN',
      sessionUserId: 'user-1',
      activeUserId: 'user-1',
      isAuthReady: true,
    }),
    false
  );

  assert.equal(
    shouldRehydrateSession({
      event: 'TOKEN_REFRESHED',
      sessionUserId: 'user-1',
      activeUserId: 'user-1',
      isAuthReady: true,
    }),
    false
  );

  assert.equal(
    shouldRehydrateSession({
      event: 'SIGNED_IN',
      sessionUserId: 'user-2',
      activeUserId: 'user-1',
      isAuthReady: true,
    }),
    true
  );

  assert.equal(
    shouldRehydrateSession({
      event: 'SIGNED_OUT',
      sessionUserId: null,
      activeUserId: 'user-1',
      isAuthReady: true,
    }),
    true
  );

  assert.equal(
    shouldRehydrateSession({
      event: 'SIGNED_IN',
      sessionUserId: 'user-1',
      activeUserId: null,
      isAuthReady: true,
      isHydrating: true,
    }),
    false
  );
});

test('translateAuthErrorMessage traduz erros comuns de autenticação', () => {
  assert.equal(
    translateAuthErrorMessage({ message: 'Invalid login credentials' }),
    'E-mail ou senha incorretos. Verifique suas credenciais.'
  );
  assert.equal(
    translateAuthErrorMessage('Email not confirmed'),
    'E-mail ainda não confirmado. Verifique sua caixa de entrada.'
  );
  assert.equal(
    translateAuthErrorMessage('Password should be at least 6 characters'),
    'A senha precisa ter pelo menos 6 caracteres.'
  );
});

test('resolveWhitelabelTabKey valida aba na URL e usa fallback seguro', () => {
  const tabs = ['identity', 'theme', 'domains', 'units', 'widget'];
  assert.equal(resolveWhitelabelTabKey('widget', tabs), 'widget');
  assert.equal(resolveWhitelabelTabKey('invalid', tabs), 'identity');
  assert.equal(resolveWhitelabelTabKey(null, tabs), 'identity');
});

test('syncUnsavedWhitelabelDraft preserva rascunho sujo e limpa após salvar', () => {
  const storage = createMemoryStorage();
  syncUnsavedWhitelabelDraft('org-1', { brand_name: 'OftalmoAqui' }, true, storage);
  assert.deepEqual(readUnsavedWhitelabelDraft('org-1', storage), { brand_name: 'OftalmoAqui' });

  syncUnsavedWhitelabelDraft('org-1', { brand_name: 'OftalmoAqui' }, false, storage);
  assert.equal(readUnsavedWhitelabelDraft('org-1', storage), null);
});

test('auditoria de qualidade da tela de login e Toaster global', () => {
  const loginJsx = fs.readFileSync(path.resolve('src/pages/LoginPage.jsx'), 'utf8');
  const loginCss = fs.readFileSync(path.resolve('src/pages/LoginPage.css'), 'utf8');
  const appJsx = fs.readFileSync(path.resolve('src/App.jsx'), 'utf8');
  const layoutJsx = fs.readFileSync(path.resolve('src/components/layout/BusinessLayout.jsx'), 'utf8');

  assert.ok(loginJsx.split(/\r?\n/).length <= 350, 'LoginPage.jsx deve permanecer modular (<= 350 linhas)');
  assert.equal(/backdrop-filter|linear-gradient|#000000/i.test(`${loginJsx}\n${loginCss}`), false);
  assert.ok(appJsx.includes('<Toaster '), 'Toaster deve estar montado globalmente em App.jsx');
  assert.equal(layoutJsx.includes('<Toaster'), false, 'BusinessLayout não deve duplicar Toaster');
});
