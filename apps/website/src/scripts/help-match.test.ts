// node --test src/scripts/help-match.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fold, search, type Item } from './help-match.ts';

const item = (o: Partial<Item>): Item => ({ u: '/help/x', t: '', d: '', c: '', h: '', b: '', ...o });

test('fold removes Turkish accents and the dotless i', () => {
  assert.equal(fold('Şablon IŞIK İçe aktarma Göç'), 'sablon isik ice aktarma goc');
});

test('articles with every word win over partial matches', () => {
  const items = [
    item({ u: '/a', t: 'Şablon oluşturma', b: 'Meta onayı' }),
    item({ u: '/b', t: 'Kampanyalar', b: 'şablon seçimi' }),
    item({ u: '/c', t: 'Kişiler', b: 'içe aktarma' }),
  ];
  assert.deepEqual(search(items, 'sablon').map((i) => i.u), ['/a', '/b']);
  assert.deepEqual(search(items, 'sablon onay').map((i) => i.u), ['/a']);
  assert.deepEqual(search(items, 'ice akt').map((i) => i.u), ['/c']);
  assert.deepEqual(search(items, 'blon'), []);
  assert.deepEqual(search(items, '  '), []);
});

test('title hits rank above text hits', () => {
  const items = [item({ u: '/text', b: 'webhook' }), item({ u: '/title', t: 'API keys and webhooks' })];
  assert.deepEqual(search(items, 'webhook').map((i) => i.u), ['/title', '/text']);
});

test('Turkish suffixes, question words and partly matching queries still find the article', () => {
  const items = [
    item({ u: '/billing', t: 'Faturalama', h: 'Deneme süresi bitince verilerim silinir mi?' }),
    item({ u: '/connect', t: 'Hesabı bağlama', h: 'Mevcut WhatsApp numaramı kullanabilir miyim?', b: 'uygulamadaki hesabı silmeniz gerekir' }),
    item({ u: '/campaigns', t: 'Kampanyalar', b: 'gönderim' }),
  ];
  assert.equal(search(items, 'mevcut numaram silinir mi')[0].u, '/connect');
  assert.equal(search(items, 'deneme süresi bitince')[0].u, '/billing');
  assert.deepEqual(search(items, 'kampanyalarımız').map((i) => i.u), ['/campaigns']);
  assert.deepEqual(search(items, 'fatura xyzxyz qwerty'), []);
});
