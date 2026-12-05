import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadBrand, cleanBrand, pngFromDataUrl, shortName, manifest, defaultBrand } from '../brand.js';

test('padrão: modo personal, sem nome, sem logo; APP_MODE=academia muda o modo', () => {
  assert.equal(defaultBrand({}).mode, 'personal');
  assert.equal(defaultBrand({ APP_MODE: 'academia', BRAND_NAME: 'Força Total' }).mode, 'academia');
  assert.equal(loadBrand(null, {}).name, '');
  assert.equal(loadBrand({ mode: 'xx', accent: 'neon', allowGuest: 'yes' }, {}).mode, 'personal');
  assert.equal(loadBrand({ accent: 'neon' }, {}).accent, 'lime');
  assert.equal(loadBrand({ allowGuest: 'yes' }, {}).allowGuest, false);
});

test('cleanBrand exige modo e nome e normaliza contatos', () => {
  assert.ok(cleanBrand({ name: 'X' }).error);
  assert.ok(cleanBrand({ mode: 'personal' }).error);
  const { brand } = cleanBrand({
    mode: 'academia', name: '  Academia Força Total ', whatsapp: '(91) 99999-8888',
    instagram: 'https://instagram.com/forcatotal/', email: 'Contato@Forca.com.br', site: 'forca.com.br',
    accent: 'teal', allowGuest: true, hours: 'Seg a sex 6h–22h\nSáb 8h–12h'
  }, { logoV: 7 });
  assert.equal(brand.name, 'Academia Força Total');
  assert.equal(brand.whatsapp, '5591999998888');
  assert.equal(brand.instagram, 'forcatotal');
  assert.equal(brand.email, 'contato@forca.com.br');
  assert.equal(brand.site, 'https://forca.com.br/');
  assert.equal(brand.accent, 'teal');
  assert.equal(brand.allowGuest, true);
  assert.equal(brand.logoV, 7);                       // logo não muda pelo formulário
  assert.ok(brand.hours.includes('\n'));
  assert.equal(cleanBrand({ mode: 'personal', name: 'A', whatsapp: '5591999998888' }).brand.whatsapp, '5591999998888');
});

test('cleanBrand recusa contato inválido', () => {
  assert.ok(cleanBrand({ mode: 'personal', name: 'A', whatsapp: '123' }).error);
  assert.ok(cleanBrand({ mode: 'personal', name: 'A', email: 'nao-e-email' }).error);
  assert.ok(cleanBrand({ mode: 'personal', name: 'A', instagram: 'a b' }).error);
  assert.ok(cleanBrand({ mode: 'personal', name: 'A', site: 'javascript:alert(1)' }).error);
});

test('pngFromDataUrl só aceita PNG de verdade e pequeno', () => {
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(100)]);
  assert.ok(pngFromDataUrl('data:image/png;base64,' + png.toString('base64')));
  assert.equal(pngFromDataUrl('data:image/png;base64,' + Buffer.alloc(100).toString('base64')), null);
  assert.equal(pngFromDataUrl('data:image/svg+xml;base64,PHN2Zz4='), null);
  assert.equal(pngFromDataUrl('data:image/png;base64,' + Buffer.concat([png, Buffer.alloc(500 * 1024)]).toString('base64')), null);
});

test('manifest usa o nome e o logo do dono', () => {
  assert.equal(shortName({ name: 'Academia Força Total' }), 'Força Total');
  assert.equal(shortName({ name: '' }), 'openGym');
  const m = manifest({ name: 'Studio Ana', logoV: 5, mode: 'personal' });
  assert.equal(m.name, 'Studio Ana');
  assert.match(m.icons[1].src, /\/api\/brand\/icon\?size=512&v=5/);
  assert.equal(manifest({}).icons[0].src, '/icon-180.png');
});
