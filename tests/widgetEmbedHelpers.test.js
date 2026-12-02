import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildWidgetEmbedUrl,
  buildWidgetIframeCode,
  buildWidgetScriptCode,
  classifyUnitBookingReadiness,
  resolveNetworkEmbedIdentifier,
} from '../src/utils/widgetEmbedHelpers.js';

test('resolveNetworkEmbedIdentifier prioriza slug e usa UUID em minúsculo como fallback', () => {
  assert.equal(resolveNetworkEmbedIdentifier({ id: '33880387-4E3B-4991-B79E-AA8A2359C991', slug: 'OftalmoAqui' }), 'oftalmoaqui');
  assert.equal(resolveNetworkEmbedIdentifier({ id: '33880387-4E3B-4991-B79E-AA8A2359C991', slug: '' }), '33880387-4e3b-4991-b79e-aa8a2359c991');
});

test('buildWidgetEmbedUrl gera URLs para rede e unidade respeitando header e cor', () => {
  assert.equal(
    buildWidgetEmbedUrl({
      siteUrl: 'https://www.doctte.com/',
      scope: 'network',
      identifier: 'oftalmoaqui',
      header: 'brand',
    }),
    'https://www.doctte.com/embed/rede/oftalmoaqui'
  );

  assert.equal(
    buildWidgetEmbedUrl({
      siteUrl: 'https://www.doctte.com',
      scope: 'clinic',
      identifier: 'OftalmoAqui Pedreira',
      header: 'none',
      transparent: true,
      fullWidth: true,
      color: '#0F766E',
    }),
    'https://www.doctte.com/embed/agendar/oftalmoaqui-pedreira?header=none&transparent=1&full=1&cor=%230f766e'
  );
});

test('snippets HTML escapam atributos perigosos corretamente', () => {
  const iframe = buildWidgetIframeCode({
    embedUrl: 'https://www.doctte.com/embed/rede/oftalmoaqui?transparent=1',
    title: 'Agenda "Rede" <1>',
    transparent: true,
  });
  assert.ok(iframe.includes('&quot;Rede&quot; &lt;1&gt;'));
  assert.ok(iframe.includes('background:transparent;'));
  assert.ok(iframe.includes('allowtransparency="true"'));
  assert.ok(iframe.includes('src="https://www.doctte.com/embed/rede/oftalmoaqui?transparent=1"'));

  const script = buildWidgetScriptCode({
    siteUrl: 'https://www.doctte.com',
    scope: 'network',
    identifier: 'oftalmoaqui',
    transparent: true,
    fullWidth: true,
    mode: 'floating',
    buttonLabel: 'Marcar "Agora"',
    buttonColor: '#0f766e',
  });
  assert.ok(script.includes('data-scope="network"'));
  assert.ok(script.includes('data-transparent="1"'));
  assert.ok(script.includes('data-full="1"'));
  assert.ok(script.includes('data-button-label="Marcar &quot;Agora&quot;"'));
});

test('classifyUnitBookingReadiness detecta unidades pendentes vs prontas e valida UI sem violações', () => {
  assert.equal(classifyUnitBookingReadiness(null).ready, false);
  assert.equal(classifyUnitBookingReadiness({ slug: 'oa', status: 'draft', is_public: false, online_booking_enabled: true }).ready, false);
  assert.equal(classifyUnitBookingReadiness({ slug: 'oa', status: 'published', is_public: true, online_booking_enabled: false }).ready, false);
  assert.equal(classifyUnitBookingReadiness({ slug: 'oa', status: 'published', is_public: true, online_booking_enabled: true }).ready, true);

  const componentPath = path.resolve('src/components/whitelabel/WhitelabelWidgetSection.jsx');
  const tablePath = path.resolve('src/components/whitelabel/WhitelabelWidgetUnitsTable.jsx');
  const cssPath = path.resolve('src/components/whitelabel/WhitelabelWidgetSection.css');
  const content = fs.readFileSync(componentPath, 'utf8');
  const tableContent = fs.readFileSync(tablePath, 'utf8');
  const cssContent = fs.readFileSync(cssPath, 'utf8');

  assert.ok(content.split(/\r?\n/).length <= 350, 'WhitelabelWidgetSection.jsx deve ter <= 350 linhas');
  assert.ok(tableContent.split(/\r?\n/).length <= 250, 'WhitelabelWidgetUnitsTable.jsx deve ter <= 250 linhas');
  assert.equal(/backdrop-filter|linear-gradient|#000000/i.test(`${content}\n${tableContent}\n${cssContent}`), false);
});
