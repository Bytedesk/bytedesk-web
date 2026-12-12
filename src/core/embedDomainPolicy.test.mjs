import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import ts from 'typescript';

async function loadPolicy(fetch) {
  const source = await fs.readFile(new URL('./embedDomainPolicy.ts', import.meta.url), 'utf8');
  const output = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const module = { exports: {} };
  vm.runInNewContext(output, { module, exports: module.exports, URL, fetch,
    window: { location: { href: 'https://host.example/page' } } });
  return module.exports;
}

test('matches exact and wildcard domains at label boundaries', async () => {
  const { matchesEmbedDomain } = await loadPolicy();
  const list = 'example.com\n*.example.org, OTHER.COM';
  assert.equal(matchesEmbedDomain('EXAMPLE.COM', list), true);
  assert.equal(matchesEmbedDomain('a.b.example.org', list), true);
  assert.equal(matchesEmbedDomain('other.com.', list), true);
  assert.equal(matchesEmbedDomain('example.org', list), false);
  assert.equal(matchesEmbedDomain('badexample.org', list), false);
  assert.equal(matchesEmbedDomain('example.com.evil.test', list), false);
  assert.equal(matchesEmbedDomain('example.com', 'https://example.com'), false);
});

test('policy uses published or preview target and rejects invalid responses', async () => {
  let url;
  const { checkEmbedPolicy } = await loadPolicy(async (requestUrl) => {
    url = new URL(requestUrl);
    return { ok: true, json: async () => ({ enabled: true, domains: '*.example.com' }) };
  });
  const config = {
    apiUrl: 'https://api.example.test',
    chatConfig: { org: 'org', t: '1', sid: 'group', debug: true, settingsUid: 'draft' },
  };
  assert.equal(await checkEmbedPolicy(config, 'shop.example.com'), true);
  assert.equal(url.searchParams.get('settingsUid'), 'draft');
  assert.equal(url.searchParams.get('debug'), 'true');
  assert.equal(await checkEmbedPolicy(config, 'example.com'), false);

  const bad = await loadPolicy(async () => ({ ok: true, json: async () => ({}) }));
  await assert.rejects(bad.checkEmbedPolicy(config, 'shop.example.com'), /Invalid embed settings/);
  const unavailable = await loadPolicy(async () => ({ ok: false, status: 503 }));
  await assert.rejects(unavailable.checkEmbedPolicy(config, 'shop.example.com'), /503/);
});

test('disabled policy allows any host and unrelated route does not fetch', async () => {
  let calls = 0;
  const { checkEmbedPolicy } = await loadPolicy(async () => {
    calls++;
    return { ok: true, json: async () => ({ enabled: false, domains: null }) };
  });
  assert.equal(await checkEmbedPolicy({ chatConfig: { t: '0', sid: 'agent' } }, 'any.test'), true);
  assert.equal(await checkEmbedPolicy({ chatConfig: { t: '17', sid: 'workflow' } }, 'any.test'), true);
  assert.equal(calls, 1);
  assert.equal(await checkEmbedPolicy({ chatConfig: { t: 'unknown', sid: 'agent' } }, 'any.test'), true);
  assert.equal(calls, 2);
});
