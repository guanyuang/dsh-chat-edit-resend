const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const path = require('node:path')

const clientPath = path.resolve(__dirname, '../client.js')
let definition
const sandbox = {
  window: { __ModuleLoader__: { load(value) { definition = value } } },
  requestAnimationFrame(callback) { callback(); return 1 },
  cancelAnimationFrame() {},
  document: { activeElement: null },
  console,
  Set, Map, Array, Object, String, Error, Promise, Number, Boolean, Symbol,
  AbortController, AbortSignal,
  setTimeout, clearTimeout,
}
vm.createContext(sandbox)
vm.runInContext(fs.readFileSync(clientPath, 'utf8'), sandbox, { filename: clientPath })
assert.equal(definition.id, 'dsh-chat-edit-resend')

const fakeReact = {
  Fragment: 'Fragment',
  createElement(type, props, ...children) { return { type, props: props ?? {}, children } },
  useEffect() {},
  useRef(value) { return { current: value } },
  useSyncExternalStore(_subscribe, getSnapshot) { return getSnapshot() },
}

const plugin = definition.factory((name) => {
  assert.equal(name, 'react')
  return fakeReact
})

const events = [
  { type: 'session/end-seed', seq: 0, data: {} },
  { type: 'turn/start', seq: 1, data: { turn: 1 } },
  { type: 'step/start', seq: 2, data: { turn: 1, step: 1 } },
  { type: 'request/header', seq: 3, data: {} },
  { type: 'user/message', seq: 4, data: { id: 'msg-1', content: [{ type: 'text', text: 'first question' }], source: { kind: 'user' }, surfaceOp: 'append' } },
  { type: 'assistant/message', seq: 5, data: {} },
  { type: 'step/end', seq: 6, data: {} },
  { type: 'turn/end', seq: 7, data: { reason: { kind: 'completed' } } },
  { type: 'session/title', seq: 8, data: {} },
  { type: 'turn/start', seq: 9, data: { turn: 2 } },
  { type: 'step/start', seq: 10, data: { turn: 2, step: 1 } },
  { type: 'request/header', seq: 11, data: {} },
  { type: 'user/message', seq: 12, data: { id: 'msg-2', content: [{ type: 'text', text: 'second question' }], source: { kind: 'user' }, surfaceOp: 'append' } },
  { type: 'assistant/message', seq: 13, data: {} },
  { type: 'step/end', seq: 14, data: {} },
  { type: 'turn/end', seq: 15, data: { reason: { kind: 'completed' } } },
  { type: 'turn/start', seq: 16, data: { turn: 3 } },
  { type: 'step/start', seq: 17, data: { turn: 3, step: 1 } },
  { type: 'user/message', seq: 18, data: { id: 'msg-3', content: [{ type: 'text', text: 'with image' }, { type: 'image', attachment: {} }], source: { kind: 'user' }, surfaceOp: 'append' } },
  { type: 'assistant/message', seq: 19, data: {} },
  { type: 'step/end', seq: 20, data: {} },
  { type: 'turn/end', seq: 21, data: { reason: { kind: 'completed' } } },
  { type: 'turn/start', seq: 22, data: { turn: 4 } },
  { type: 'step/start', seq: 23, data: { turn: 4, step: 1 } },
  { type: 'user/message', seq: 24, data: { id: 'msg-4', content: [{ type: 'text', text: 'first part\n' }, { type: 'text', text: 'second part' }], source: { kind: 'user' }, surfaceOp: 'append' } },
  { type: 'assistant/message', seq: 25, data: {} },
  { type: 'step/end', seq: 26, data: {} },
  { type: 'turn/end', seq: 27, data: { reason: { kind: 'completed' } } },
]
const entries = events.map(event => ({ type: 'event', event }))
entries.splice(3, 0, { type: 'transient', event: { type: 'assistant/live-chunk', seq: 3 } })

const bindings = {
  s1: {
    eventSource: { getSnapshot: () => ({ entries, revision: 1, change: { kind: 'replace', entries } }) },
  },
}
function bindSession(id, sessionEvents, prefix = []) {
  const sessionEntries = prefix.map(event => ({ type: 'event', event }))
  for (const event of sessionEvents) sessionEntries.push({ type: 'event', event })
  bindings[id] = {
    eventSource: { getSnapshot: () => ({ entries: sessionEntries, revision: 1, change: { kind: 'replace', entries: sessionEntries } }) },
  }
}

function createHarness(overrides = {}) {
  const registrations = []
  const calls = { fork: [], using: [], prompt: [], open: [], locale: [], cleanups: [] }
  const ctx = {
    effect(fn) { const cleanup = fn(); if (typeof cleanup === 'function') calls.cleanups.push(cleanup) },
    locale: { register(...args) { calls.locale.push(args); return () => {} } },
    slots: {
      inject(name, callback) { callback() },
      register(meta, component) { registrations.push({ meta, component }); return () => {} },
    },
    sessions: {
      binding(id) { return bindings[id] },
      async using(target, options, operation) {
        calls.using.push({ target, options })
        return await operation({
          binding: {
            session: {
              async prompt(content, mode, signal) {
                calls.prompt.push({ content, mode, signal })
                if (overrides.sendError) return { ok: false, error: { code: 'send-denied', message: 'send denied by test' } }
                return { ok: true, value: { accepted: true } }
              },
            },
          },
        })
      },
    },
    uiWorkspace: {
      async forkSession(...args) {
        calls.fork.push(args)
        if (overrides.forkError) throw new Error('fork failed by test')
        if (overrides.forkDeferred) await overrides.forkDeferred
        return overrides.childId ?? 'child-1'
      },
      openSession(id) { calls.open.push(id) },
    },
  }
  ctx.locale.bind = () => (key, params = {}) => key + (params.message ? ':' + params.message : '')
  plugin.apply(ctx)
  const action = registrations.find(r => r.meta.name === 'conversation.chat.user-actions')
  const overlay = registrations.find(r => r.meta.name === 'shell.overlay')
  assert.ok(action)
  assert.ok(overlay)
  assert.equal(action.meta.locale, overlay.meta.locale)
  const actionInject = action.meta.inject()
  const overlayInject = overlay.meta.inject()
  return { action, overlay, actionInject, overlayInject, calls, ctx }
}

async function run() {
  const h = createHarness()
  assert.equal(h.calls.locale.length, 1)
  assert.equal(h.actionInject.canEdit('s1', 'msg-1'), true)
  assert.equal(h.actionInject.canEdit('s1', 'msg-2'), true)
  assert.equal(h.actionInject.canEdit('s1', 'msg-3'), false, 'attachments must not be editable')
  assert.equal(h.actionInject.canEdit('s1', 'missing'), false)
  assert.equal(h.actionInject.canEdit('missing-session', 'msg-1'), false)

  // A paged window that starts at turn/start falls back to that stored event.
  bindSession('s2', [
    { type: 'turn/start', seq: 50, data: { turn: 9 } },
    { type: 'step/start', seq: 51, data: { turn: 9, step: 1 } },
    { type: 'user/message', seq: 52, data: { id: 'page-start', content: [{ type: 'text', text: 'paged' }], source: { kind: 'user' }, surfaceOp: 'append' } },
  ])
  h.actionInject.openEdit('s2', 'page-start', null)
  assert.equal(h.overlayInject.editor.getSnapshot().cutSeq, 50)

  // A message with no preceding stored event cannot be forked through the Client API.
  bindSession('s3', [
    { type: 'user/message', seq: 0, data: { id: 'only-event', content: [{ type: 'text', text: 'no prefix' }], source: { kind: 'user' }, surfaceOp: 'append' } },
  ])
  assert.equal(h.actionInject.canEdit('s3', 'only-event'), false)

  // Earlier input in the same step is kept; context snapshots are skipped for the cut.
  bindSession('s4', [
    { type: 'turn/start', seq: 1, data: {} },
    { type: 'step/start', seq: 2, data: {} },
    { type: 'user/message', seq: 3, data: { id: 'earlier', content: [{ type: 'text', text: 'earlier' }], source: { kind: 'user' }, surfaceOp: 'append' } },
    { type: 'user/message', seq: 4, data: { id: 'ctx', content: [], source: { kind: 'runtime-context', form: 'snapshot' } } },
    { type: 'user/message', seq: 5, data: { id: 'same-step', content: [{ type: 'text', text: 'same step' }], source: { kind: 'user' }, surfaceOp: 'append' } },
  ])
  h.actionInject.openEdit('s4', 'same-step', null)
  assert.equal(h.overlayInject.editor.getSnapshot().cutSeq, 3)

  let invoked = 0
  const trigger = { isConnected: true, focus() { invoked += 1 } }
  const allowedElement = h.action.component({
    sessionId: 's1', messageId: 'msg-2', useAccess: action => action === 'session/fork',
    canEdit: h.actionInject.canEdit, openEdit: h.actionInject.openEdit,
    t: key => key,
  })
  assert.equal(allowedElement.type, 'button')
  assert.equal(allowedElement.props['aria-label'], 'action.label')
  allowedElement.props.onClick({ currentTarget: trigger })
  assert.equal(invoked, 0)
  let state = h.overlayInject.editor.getSnapshot()
  assert.equal(state.draft, 'second question')
  assert.equal(state.originalText, 'second question')
  assert.equal(state.cutSeq, 8, 'cut after the completed previous turn and its standalone tail')
  assert.equal(state.unavailable, false)
  assert.equal(state.busy, false)
  assert.equal(h.actionInject.canEdit('s1', 'msg-4'), true)

  // The first user message cuts at the last event before its turn, avoiding an open turn.
  h.actionInject.openEdit('s1', 'msg-1', null)
  state = h.overlayInject.editor.getSnapshot()
  assert.equal(state.cutSeq, 0)
  assert.equal(state.draft, 'first question')

  // Multiple text blocks are joined without inserting separators.
  h.actionInject.openEdit('s1', 'msg-4', null)
  state = h.overlayInject.editor.getSnapshot()
  assert.equal(state.draft, 'first part\nsecond part')
  assert.equal(state.cutSeq, 21)

  // Non-editable and missing messages do not expose a button.
  const denied = h.action.component({
    sessionId: 's1', messageId: 'msg-2', useAccess: () => false,
    canEdit: h.actionInject.canEdit, openEdit: h.actionInject.openEdit, t: key => key,
  })
  assert.equal(denied, null)
  const attachment = h.action.component({
    sessionId: 's1', messageId: 'msg-3', useAccess: () => true,
    canEdit: h.actionInject.canEdit, openEdit: h.actionInject.openEdit, t: key => key,
  })
  assert.equal(attachment, null)

  // Successful edit: fork before the original message, send trimmed text in the child, open the child.
  h.actionInject.openEdit('s1', 'msg-2', trigger)
  h.overlayInject.editDraft('  edited second question  \nsecond line  ')
  assert.equal(h.overlayInject.editor.getSnapshot().draft, '  edited second question  \nsecond line  ')
  await h.overlayInject.submit()
  assert.equal(h.calls.fork.length, 1)
  assert.equal(h.calls.fork[0][0], 's1')
  assert.equal(h.calls.fork[0][1], undefined)
  assert.equal(h.calls.fork[0][2].atSeq, 8)
  assert.equal(h.calls.using.length, 1)
  assert.equal(h.calls.using[0].target, 'child-1')
  assert.equal(h.calls.using[0].options.source, 'chatEditResend')
  assert.ok(h.calls.using[0].options.signal)
  assert.deepEqual(
    JSON.parse(JSON.stringify(h.calls.prompt[0].content)),
    [{ type: 'text', text: 'edited second question  \nsecond line' }],
  )
  assert.equal(h.calls.prompt[0].mode, 'queue')
  assert.equal(h.overlayInject.editor.getSnapshot(), null)
  assert.deepEqual(h.calls.open, ['child-1'])
  assert.equal(trigger.focus(), undefined)

  // Cancel restores focus and clears the dialog.
  const h2 = createHarness()
  let focused = 0
  const trigger2 = { isConnected: true, focus() { focused += 1 } }
  h2.actionInject.openEdit('s1', 'msg-2', trigger2)
  h2.overlayInject.editDraft('draft not saved')
  h2.overlayInject.close()
  assert.equal(h2.overlayInject.editor.getSnapshot(), null)
  assert.equal(focused, 1)

  // Fork failure: keep text, report fork stage, open nothing.
  const h3 = createHarness({ forkError: true })
  h3.actionInject.openEdit('s1', 'msg-2', null)
  h3.overlayInject.editDraft('will fail fork')
  await h3.overlayInject.submit()
  state = h3.overlayInject.editor.getSnapshot()
  assert.equal(state.draft, 'will fail fork')
  assert.equal(state.busy, false)
  assert.equal(state.error.stage, 'fork')
  assert.match(state.error.message, /fork failed by test/)
  assert.equal(h3.calls.open.length, 0)
  assert.equal(h3.calls.using.length, 0)

  // Send failure after fork: retain child id, allow opening the branch, never open it automatically.
  const h4 = createHarness({ sendError: true, childId: 'child-2' })
  h4.actionInject.openEdit('s1', 'msg-2', null)
  h4.overlayInject.editDraft('will fail send')
  await h4.overlayInject.submit()
  state = h4.overlayInject.editor.getSnapshot()
  assert.equal(state.busy, false)
  assert.equal(state.childId, 'child-2')
  assert.equal(state.error.stage, 'send')
  assert.match(state.error.message, /send denied by test/)
  assert.deepEqual(h4.calls.open, [])
  h4.overlayInject.editDraft('must not change after the conversation exists')
  assert.equal(h4.overlayInject.editor.getSnapshot().draft, 'will fail send')
  h4.overlayInject.openBranch()
  assert.equal(h4.overlayInject.editor.getSnapshot(), null)
  assert.deepEqual(h4.calls.open, ['child-2'])

  // A busy dialog cannot be closed; once the fork resolves, the send continues.
  let resolveFork
  const forkGate = new Promise(resolve => { resolveFork = resolve })
  const h5 = createHarness({ forkDeferred: forkGate, childId: 'child-3' })
  h5.actionInject.openEdit('s1', 'msg-2', null)
  h5.overlayInject.editDraft('busy edit')
  const pending = h5.overlayInject.submit()
  assert.equal(h5.overlayInject.editor.getSnapshot().busy, true)
  h5.overlayInject.close()
  assert.equal(h5.overlayInject.editor.getSnapshot().busy, true)
  h5.overlayInject.openBranch()
  assert.equal(h5.calls.open.length, 0)
  assert.equal(h5.calls.fork.length, 1)
  resolveFork()
  await pending
  assert.equal(h5.overlayInject.editor.getSnapshot(), null)
  assert.deepEqual(h5.calls.open, ['child-3'])

  // Unavailable messages show the unavailable dialog rather than an editor.
  const h6 = createHarness()
  h6.actionInject.openEdit('s1', 'msg-3', null)
  state = h6.overlayInject.editor.getSnapshot()
  assert.equal(state.unavailable, true)
  assert.equal(state.error, null)

  // Empty drafts never fork or send.
  const h7 = createHarness()
  h7.actionInject.openEdit('s1', 'msg-2', null)
  h7.overlayInject.editDraft('   ')
  await h7.overlayInject.submit()
  assert.equal(h7.calls.fork.length, 0)
  assert.equal(h7.overlayInject.editor.getSnapshot().draft, '   ')

  // Disposal aborts the lifecycle and clears any open dialog.
  const h8 = createHarness()
  h8.actionInject.openEdit('s1', 'msg-2', null)
  h8.calls.cleanups.at(-1)()
  assert.equal(h8.overlayInject.editor.getSnapshot(), null)

  console.log('PASS: 20+ edit-and-resend flow assertions')
}

run().then(() => process.exit(0), (error) => {
  console.error(error)
  process.exit(1)
})
