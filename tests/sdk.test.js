import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { test } from 'node:test'
import { ProsperSocial, ProsperSocialError, WebhookSignatureError, verifyWebhook } from '../dist/index.js'

function client(answers, options = {}) {
  const calls = []
  const fetch = async (url, init) => {
    calls.push({ url: String(url), ...init })
    const answer = answers.length > 1 ? answers.shift() : answers[0]
    if (answer instanceof Error) throw answer
    return new Response(answer.raw ?? JSON.stringify(answer.body), { status: answer.status ?? 200 })
  }
  return { api: new ProsperSocial({ apiKey: 'ps_live_test', fetch, ...options }), calls }
}

test('sends the key and the page options', async () => {
  const { api, calls } = client([{ body: { data: [], page: 2, limite: 5, total: 0 } }])
  await api.articles.list({ page: 2, limite: 5 })
  assert.equal(calls[0].url, 'https://prosper-social.com/api/v1/articles?page=2&limite=5')
  assert.equal(calls[0].headers.Authorization, 'Bearer ps_live_test')
})

test('goes through every page, even when a page is shorter than asked', async () => {
  const { api, calls } = client([
    { body: { data: [{ id: 'a' }], page: 1, limite: 2, total: 3 } },
    { body: { data: [{ id: 'b' }], page: 2, limite: 2, total: 3 } },
  ])
  const ids = []
  for await (const article of api.articles.all({ limite: 2 })) ids.push(article.id)
  assert.deepEqual(ids, ['a', 'b'])
  assert.equal(calls.length, 2)
})

test('stops when the subscriber list is locked', async () => {
  const { api, calls } = client([{ body: { data: [], page: 1, limite: 2, total: 9, verrouille: true } }])
  for await (const _ of api.subscribers.all({ limite: 2 })) assert.fail('no subscriber expected')
  assert.equal(calls.length, 1)
})

test('creates a draft and returns its content', async () => {
  const { api, calls } = client([{ status: 201, body: { data: { id: '1', titre: 'Hello', statut: 'brouillon' } } }])
  const draft = await api.articles.createDraft({ titre: 'Hello', texte: '**Hi**', format: 'markdown' })
  assert.equal(draft.statut, 'brouillon')
  assert.equal(calls[0].method, 'POST')
  assert.deepEqual(JSON.parse(calls[0].body), { titre: 'Hello', texte: '**Hi**', format: 'markdown' })
})

test('turns API errors into ProsperSocialError', async () => {
  const { api } = client([{ status: 403, body: { error: { code: 'lecture_non_autorisee', message: 'Non' } } }])
  await assert.rejects(api.posts.list(), error => {
    assert.ok(error instanceof ProsperSocialError)
    assert.deepEqual([error.status, error.code, error.message], [403, 'lecture_non_autorisee', 'Non'])
    return true
  })
})

test('reports an answer that is not JSON', async () => {
  const { api } = client([{ status: 200, raw: '<html>' }])
  await assert.rejects(api.me(), { code: 'reponse_inattendue' })
})

test('repeats reads after a server or network error, never writes', async () => {
  const read = client([{ status: 502, raw: '' }, new Error('network'), { body: { data: { id: 'crt_1' } } }])
  assert.equal((await read.api.me()).id, 'crt_1')
  assert.equal(read.calls.length, 3)

  const write = client([{ status: 502, raw: '' }])
  await assert.rejects(write.api.articles.createDraft({ titre: 'x' }), ProsperSocialError)
  assert.equal(write.calls.length, 1)
})

test('refuses to start without a key', () => {
  assert.throws(() => new ProsperSocial({ apiKey: '' }), /API key is required/)
})

const secret = 'whsec_test'
const body = JSON.stringify({ event: 'article.published', created_at: '2026-12-24T10:00:00Z', data: { titre: 'Été' } })
const sign = (t, content = body, key = secret) => `t=${t},v1=${createHmac('sha256', key).update(`${t}.${content}`).digest('hex')}`
const now = () => Math.floor(Date.now() / 1000)

test('accepts a genuine webhook', async () => {
  const event = await verifyWebhook({ body, signature: sign(now()), secret })
  assert.equal(event.event, 'article.published')
  assert.equal(event.data.titre, 'Été')
})

test('refuses a forged, changed, old or unsigned webhook', async () => {
  const cases = [
    { body, signature: sign(now(), body, 'whsec_other'), secret },
    { body: body + ' ', signature: sign(now()), secret },
    { body, signature: sign(now() - 301), secret },
    { body, signature: null, secret },
    { body, signature: 't=1,v1=00', secret },
    { body, signature: sign(now(), body, ''), secret: '' },
  ]
  for (const options of cases) await assert.rejects(verifyWebhook(options), WebhookSignatureError)
})
