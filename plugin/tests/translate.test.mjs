import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createFetchRoutes } from '../src/server/routes.ts'

const url = 'http://localhost/api/pdf2card/translate'

function fixture(finish = { kind: 'stop' }) {
  const calls = []
  const services = {
    llm: {
      listProviders: () => [{ id: 'mock', name: 'Mock' }],
      listModels: async () => [{ id: 'selected' }, { id: 'default' }],
      async *stream(options) {
        calls.push(options)
        yield { type: 'text-delta', text: '模块' }
        yield { type: 'text-delta', text: '通过接口通信。' }
        yield { type: 'finish', reason: finish }
      },
    },
    agents: {
      get: id => id === 'reader-session'
        ? { model: { current: () => ({ provider: 'mock', model: 'selected' }) } }
        : undefined,
    },
    agentDefaultModel: { currentSelection: () => ({ provider: 'mock', model: 'default' }) },
  }
  const route = createFetchRoutes({ store: {}, getService: name => services[name] }).find(route => route.path === new URL(url).pathname)
  const post = payload => route.fetch(new Request(url, { method: 'POST', body: JSON.stringify(payload) }))
  return { calls, post }
}

test('translation uses the reader session model and sends only the selected text', async () => {
  const { post, calls } = fixture()
  const text = 'Modules communicate through interfaces.'
  const response = await post({ text: ` ${text} `, sessionId: 'reader-session' })
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('cache-control'), 'no-store')
  assert.deepEqual(await response.json(), { translation: '模块通过接口通信。' })
  assert.equal(calls.length, 1)
  assert.equal(calls[0].model, 'selected')
  assert.equal(calls[0].sessionId, 'reader-session')
  assert.deepEqual(calls[0].messages, [{ role: 'user', content: [{ type: 'text', text }] }])
})

test('translation rejects empty selections and incomplete model output', async () => {
  const { post, calls } = fixture({ kind: 'max-tokens' })
  const invalid = await post({ text: '  ' })
  assert.equal(invalid.status, 400)
  assert.equal(calls.length, 0)
  const incomplete = await post({ text: 'Modules' })
  assert.equal(incomplete.status, 502)
  assert.equal((await incomplete.json()).error.code, 'translation-truncated')
})
