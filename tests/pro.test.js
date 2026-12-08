// Plus license logic, with a fake storage and a fake Polar API.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const DAY = 864e5;
const T0 = Date.parse('2026-11-01T00:00:00Z');
const ORG = '823c8500-74cf-4283-bbf1-ffd30ed8611e';
const API = 'https://api.polar.sh/v1/customer-portal/license-keys';
const BENEFIT = '88642029-aeb9-4cdf-bbeb-4ef18c5a7ab7';

let requests = [];
let reply = () => ({ status: 500 });
async function fetch(url, opts) {
  requests.push({ url, body: JSON.parse(opts.body), headers: opts.headers });
  const r = reply(url);
  if (r === 'offline') throw new TypeError('Failed to fetch');
  return { status: r.status, redirected: Boolean(r.redirected), json: async () => r.data };
}

const root = new URL('..', import.meta.url).pathname;
const code = ['src/license.js', 'src/pro.js'].map((f) => readFileSync(`${root}${f}`, 'utf8')).join('\n');
const { LICENSE, PRO } = runInNewContext(`${code}\n({ LICENSE, PRO })`, { fetch, AbortSignal, JSON, Date });

function fakeStore(pro) {
  const data = pro ? { pro } : {};
  return {
    data,
    get: async (k) => (k in data ? { [k]: structuredClone(data[k]) } : {}),
    set: async (obj) => Object.assign(data, structuredClone(obj)),
  };
}
const granted = (extra = {}) => ({ status: 'granted', benefit_id: BENEFIT, expires_at: null, customer: { email: 'buyer@example.com' }, ...extra });

test.beforeEach(() => {
  requests = [];
  reply = () => ({ status: 500 });
});

test('there is no trial: Plus is on only with a valid key, and nothing is sent without one', async () => {
  const store = fakeStore();
  assert.equal(PRO.status({}, T0).isPro, false);
  assert.equal(PRO.status({ trialStart: T0 }, T0 + DAY).isPro, false, 'an old trial date unlocks nothing');
  assert.equal(await PRO.isPro({ store, now: T0 }), false);
  await PRO.refresh({ store, now: T0 + 400 * DAY });
  assert.equal(requests.length, 0, 'no network without a key');
  assert.equal(PRO.startTrial, undefined);
});

test('activating sends only the key, org id and a fixed label, and stores only key and activation id', async () => {
  reply = () => ({ status: 200, data: { id: 'act-1', license_key: granted() } });
  const store = fakeStore({ trialStart: T0 });
  const res = await PRO.activate('  UNSEEN-ABCD-1234  ', { store, now: T0 + 40 * DAY });
  assert.equal(res.ok, true);
  assert.equal(requests[0].url, `${API}/activate`);
  assert.deepEqual(requests[0].body, { key: 'UNSEEN-ABCD-1234', label: 'Unseen', organization_id: ORG });
  assert.deepEqual(store.data.pro, {
    key: 'UNSEEN-ABCD-1234', activationId: 'act-1', okAt: T0 + 40 * DAY, triedAt: T0 + 40 * DAY,
  });
  assert.ok(!JSON.stringify(store.data).includes('buyer@example.com'), "the buyer's details are not kept");
  assert.equal(await PRO.isPro({ store, now: T0 + 40 * DAY }), true);
});

test('activation errors: unknown key, refused key, no internet', async () => {
  const store = fakeStore({});
  reply = () => ({ status: 404, data: { error: 'ResourceNotFound' } });
  assert.equal((await PRO.activate('UNSEEN-X', { store })).reason, 'not-found');
  reply = () => ({ status: 403, data: { error: 'NotPermitted' } });
  assert.equal((await PRO.activate('UNSEEN-X', { store })).reason, 'refused');
  reply = (url) => (url.endsWith('/activate') ? { status: 200, data: { id: 'a', license_key: granted({ status: 'revoked' }) } } : { status: 204 });
  requests = [];
  assert.equal((await PRO.activate('UNSEEN-X', { store })).reason, 'refused');
  assert.equal(requests[1]?.url, `${API}/deactivate`, 'an unusable activation is given back');
  reply = (url) => (url.endsWith('/activate') ? { status: 200, data: { id: 'a', license_key: granted({ benefit_id: 'other' }) } } : { status: 204 });
  requests = [];
  assert.equal((await PRO.activate('GUARDIAN-X', { store })).reason, 'not-found', "another product's key");
  assert.equal(requests[1].url, `${API}/deactivate`, 'and its activation is given back');
  reply = () => 'offline';
  await assert.rejects(PRO.activate('UNSEEN-X', { store }), LICENSE.OfflineError);
  reply = () => ({ status: 503 });
  await assert.rejects(PRO.activate('UNSEEN-X', { store }), LICENSE.OfflineError);
  assert.equal((await PRO.activate('   ', { store })).reason, 'not-found');
  assert.deepEqual(store.data.pro, {}, 'nothing was stored');
});

const licensed = (okAt, extra = {}) => ({ key: 'UNSEEN-K', activationId: 'act-1', okAt, triedAt: okAt, ...extra });

test('the key is re-checked only once a month', async () => {
  const store = fakeStore(licensed(T0));
  await PRO.refresh({ store, now: T0 + 29 * DAY });
  assert.equal(requests.length, 0);

  reply = () => ({ status: 200, data: granted({ activation: { id: 'act-1' } }) });
  await PRO.refresh({ store, now: T0 + 31 * DAY });
  assert.equal(requests[0].url, `${API}/validate`);
  assert.deepEqual(requests[0].body, { key: 'UNSEEN-K', activation_id: 'act-1', benefit_id: BENEFIT, organization_id: ORG });
  assert.equal(store.data.pro.okAt, T0 + 31 * DAY);
});

test('offline: 14 days of grace after the check is due, retried daily', async () => {
  reply = () => 'offline';
  const store = fakeStore(licensed(T0));
  await PRO.refresh({ store, now: T0 + 31 * DAY });
  await PRO.refresh({ store, now: T0 + 31.5 * DAY });
  assert.equal(requests.length, 1, 'no second try the same day');
  assert.equal(store.data.pro.key, 'UNSEEN-K', 'the key is kept');
  assert.equal(await PRO.isPro({ store, now: T0 + 43 * DAY }), true);
  const late = PRO.status(store.data.pro, T0 + 44 * DAY);
  assert.equal(late.isPro, false);
  assert.equal(late.hasKey, true);

  reply = () => ({ status: 200, data: granted({ activation: { id: 'act-1' } }) });
  await PRO.refresh({ store, now: T0 + 50 * DAY });
  assert.equal(await PRO.isPro({ store, now: T0 + 50 * DAY }), true, 'back online turns Plus back on');
});

test('a valid reply without the activation keeps the key', async () => {
  reply = () => ({ status: 200, data: granted({ activation: null }) });
  const store = fakeStore(licensed(T0));
  await PRO.refresh({ store, now: T0 + 31 * DAY });
  assert.equal(store.data.pro.okAt, T0 + 31 * DAY);
});

test('a revoked key turns Plus off and is kept so it can be checked again', async () => {
  const cases = [
    { status: 404, data: { error: 'ResourceNotFound' } },
    { status: 200, data: granted({ status: 'revoked', activation: { id: 'act-1' } }) },
    { status: 200, data: granted({ activation: { id: 'act-other' } }) },
    { status: 200, data: granted({ benefit_id: 'other', activation: { id: 'act-1' } }) },
  ];
  for (const r of cases) {
    reply = () => r;
    const store = fakeStore(licensed(T0));
    await PRO.refresh({ store, now: T0 + 31 * DAY });
    assert.equal(store.data.pro.revoked, true, JSON.stringify(r));
    assert.equal(store.data.pro.key, 'UNSEEN-K', 'the key is kept so it can be checked again');
    const s = PRO.status(store.data.pro, T0 + 31 * DAY);
    assert.equal(s.isPro, false);
    assert.equal(s.revoked, true);
  }
});

test('a revoked key is not re-checked by itself, but can be checked again', async () => {
  reply = () => ({ status: 404 });
  const store = fakeStore(licensed(T0, { revoked: true }));
  await PRO.refresh({ store, now: T0 + 90 * DAY });
  assert.equal(requests.length, 0);
  reply = () => ({ status: 200, data: granted({ activation: { id: 'act-1' } }) });
  await PRO.recheck({ store, now: T0 + 90 * DAY });
  assert.equal(store.data.pro.revoked, undefined);
  assert.equal(await PRO.isPro({ store, now: T0 + 90 * DAY }), true);
  reply = () => 'offline';
  await assert.rejects(PRO.recheck({ store, now: T0 + 91 * DAY }), LICENSE.OfflineError);
});

test('a reply that is not from Polar is treated as offline, not as a rejection', async () => {
  for (const r of [
    { status: 200, data: null }, // a Wi-Fi login page in HTML
    { status: 200, data: { hello: 'world' } },
    { status: 200, data: granted({ activation: { id: 'act-1' } }), redirected: true },
  ]) {
    reply = () => r;
    const store = fakeStore(licensed(T0));
    await PRO.refresh({ store, now: T0 + 31 * DAY });
    assert.equal(store.data.pro.revoked, undefined, JSON.stringify(r));
    assert.equal(store.data.pro.okAt, T0);
  }
});

test('the local clock never expires a key; Polar does', async () => {
  reply = () => ({ status: 200, data: granted({ expires_at: '2020-01-01T00:00:00Z', activation: { id: 'act-1' } }) });
  const store = fakeStore(licensed(T0));
  await PRO.refresh({ store, now: T0 + 31 * DAY });
  assert.equal(store.data.pro.okAt, T0 + 31 * DAY);
});

test('a key the provider confirmed turns Plus on', () => {
  assert.equal(PRO.status({}, T0).isPro, false);
  assert.equal(PRO.status({ key: 'k', activationId: 'a', okAt: T0 }, T0).isPro, true);
});

test('a check that raced a key change does not touch the new key', async () => {
  const store = fakeStore(licensed(T0));
  reply = () => {
    store.data.pro = { ...licensed(T0 + 31 * DAY), activationId: 'act-2' };
    return { status: 404 };
  };
  await PRO.refresh({ store, now: T0 + 31 * DAY });
  assert.equal(store.data.pro.activationId, 'act-2');
  assert.equal(store.data.pro.revoked, undefined);
});

test('removing the key frees the activation and clears the stored key', async () => {
  reply = () => ({ status: 204 });
  const store = fakeStore(licensed(T0));
  await PRO.removeKey({ store });
  assert.equal(requests[0].url, `${API}/deactivate`);
  assert.deepEqual(requests[0].body, { key: 'UNSEEN-K', activation_id: 'act-1', organization_id: ORG });
  assert.deepEqual(store.data.pro, {});
});

test('checkout links are plain Polar links', () => {
  for (const url of Object.values(LICENSE.CHECKOUT)) {
    assert.match(url, /^https:\/\/buy\.polar\.sh\/polar_cl_\w+$/);
  }
});

test('a 200 that is not a license reply is reported as such, and kept like offline', async () => {
  const store = fakeStore({});
  reply = () => ({ status: 200, data: { hello: 'portal login page' } });
  await assert.rejects(PRO.activate('UNSEEN-X', { store }), LICENSE.UnexpectedReplyError);
  await assert.rejects(PRO.activate('UNSEEN-X', { store }), LICENSE.OfflineError, 'still handled like offline');
  assert.deepEqual(store.data.pro, {});
});

test('every Polar request pins the API version, so Polar\'s default change cannot break it', async () => {
  reply = () => ({ status: 200, data: { id: 'act-1', license_key: granted() } });
  await PRO.activate('UNSEEN-ABCD-1234', { store: fakeStore(), now: T0 });
  assert.ok(requests.length > 0);
  for (const r of requests) assert.equal(r.headers['polar-version'], '2026-10');
});
