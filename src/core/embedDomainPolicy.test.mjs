import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import ts from 'typescript';

async function loadPolicy(fetch, warnings = []) {
  const source = await fs.readFile(new URL('./embedDomainPolicy.ts', import.meta.url), 'utf8');
  const output = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const module = { exports: {} };
  vm.runInNewContext(output, { module, exports: module.exports, URL, fetch,
    require: (name) => {
      assert.equal(name, '../utils/logger');
      return { __esModule: true, default: { warn: (message) => warnings.push(message) } };
    },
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

  const bad = await loadPolicy(async () => ({ ok: true, json: async () => ({ enabled: true }) }));
  await assert.rejects(bad.checkEmbedPolicy(config, 'shop.example.com'), /Invalid embed settings/);
  const unavailable = await loadPolicy(async () => ({ ok: false, status: 503 }));
  await assert.rejects(unavailable.checkEmbedPolicy(config, 'shop.example.com'), /503/);
});

test('only explicitly enabled policies require valid domains', async () => {
  const config = { chatConfig: { t: '1', sid: 'group' } };
  for (const policy of [{ enabled: false }, {}, { enabled: null },
    { enabled: false, domains: 123 }]) {
    const { checkEmbedPolicy } = await loadPolicy(async () => ({
      ok: true, json: async () => policy,
    }));
    assert.equal(await checkEmbedPolicy(config, 'any.test'), true);
  }
});

test('accepts successful API envelopes without bypassing enabled policies or errors', async () => {
  const config = { chatConfig: { t: '1', sid: 'group' } };
  for (const [data, allowed] of [
    [{ enabled: false }, true],
    [{ enabled: true, domains: 'shop.example.com' }, true],
    [{ enabled: true, domains: 'other.example.com' }, false],
  ]) {
    const { checkEmbedPolicy } = await loadPolicy(async () => ({
      ok: true, json: async () => ({ code: 200, message: 'success', data }),
    }));
    assert.equal(await checkEmbedPolicy(config, 'shop.example.com'), allowed);
  }
  for (const policy of [
    null, [], { code: 500, message: 'error', data: { enabled: false } },
    { code: 200, data: null }, { enabled: 'true', domains: 'shop.example.com' },
    { enabled: true, domains: 123 },
  ]) {
    const { checkEmbedPolicy } = await loadPolicy(async () => ({
      ok: true, json: async () => policy,
    }));
    await assert.rejects(checkEmbedPolicy(config, 'shop.example.com'), /Embed settings|Invalid embed settings/);
  }
});

test('missing legacy embed-settings endpoint defaults to disabled with a warning', async () => {
  const config = { chatConfig: { t: '1', sid: 'group' } };
  for (const status of [200, 404]) {
    const warnings = [];
    const { checkEmbedPolicy } = await loadPolicy(async () => ({
      ok: status === 200, status,
      json: async () => ({
        message: "No static resource visitor/api/v1/embed-settings for request '/visitor/api/v1/embed-settings'.",
        code: 404,
        data: false,
      }),
    }), warnings);
    assert.equal(await checkEmbedPolicy(config, 'any.test'), true);
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /embed-settings/);
  }
});

test('other 404 responses and network failures must not disable the policy', async () => {
  const config = { chatConfig: { t: '1', sid: 'group' } };
  for (const [status, message] of [
    [200, 'Service target not found'],
    [404, 'Service target not found'],
    [200, 'No static resource visitor/api/v1/other'],
  ]) {
    const warnings = [];
    const { checkEmbedPolicy } = await loadPolicy(async () => ({
      ok: status === 200, status,
      json: async () => ({ code: 404, message, data: false }),
    }), warnings);
    await assert.rejects(checkEmbedPolicy(config, 'any.test'), /Embed settings|Invalid embed settings/);
    assert.equal(warnings.length, 0);
  }
  const { checkEmbedPolicy } = await loadPolicy(async () => { throw new Error('Network unavailable'); });
  await assert.rejects(checkEmbedPolicy(config, 'any.test'), /Network unavailable/);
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
