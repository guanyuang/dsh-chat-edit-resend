/**
 * Browser half of the edit-and-resend bundle.
 *
 * Adds one action to durable user messages and one frame-wide dialog. Saving
 * forks at the event before the edited message, sends the replacement text in
 * the child Session, and opens that child. The source Session is never changed.
 */
window.__ModuleLoader__.load({
  id: 'dsh-chat-edit-resend',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useEffect, useRef, useSyncExternalStore } = React
    const NS = 'chat-edit-resend'

    const zh = {
      'action.label': '编辑并重新发送',
      'action.tooltip': '编辑这条消息并创建新会话重新发送',
      'dialog.title': '编辑并重新发送',
      'dialog.description': '原会话会保留。发送后会从这条消息之前新建一个会话，并自动重新提问；新会话会出现在左侧列表中。',
      'dialog.inputLabel': '消息内容',
      'dialog.cancel': '取消',
      'dialog.submit': '重新发送',
      'dialog.submitting': '正在创建新会话并发送…',
      'dialog.close': '关闭对话框',
      'dialog.openBranch': '打开新会话',
      'dialog.sendFailedTitle': '已创建新会话，但重新发送失败',
      'dialog.hint': '按 Ctrl/⌘ + Enter 发送，Esc 取消。',
      'dialog.openBranchHint': '新会话已创建。打开后可在输入框中手动重新发送。',
      'dialog.unavailableTitle': '无法编辑这条消息',
      'dialog.unavailableDescription': '历史记录尚未加载完整，或这条消息暂时不可用。',
      'error.fork': '创建新会话失败：{message}',
      'error.send': '新会话已创建，但重新发送失败：{message}',
    }

    const en = {
      'action.label': 'Edit and resend',
      'action.tooltip': 'Edit this message and resend it in a new conversation',
      'dialog.title': 'Edit and resend',
      'dialog.description': 'The original conversation stays intact. Sending creates a new conversation before this message and asks your edited question automatically; the new conversation appears in the left sidebar.',
      'dialog.inputLabel': 'Message',
      'dialog.cancel': 'Cancel',
      'dialog.submit': 'Resend',
      'dialog.submitting': 'Creating new conversation and sending…',
      'dialog.close': 'Close dialog',
      'dialog.openBranch': 'Open new conversation',
      'dialog.sendFailedTitle': 'New conversation created, but resend failed',
      'dialog.hint': 'Press Ctrl/⌘ + Enter to send, Esc to cancel.',
      'dialog.openBranchHint': 'The new conversation is ready. Open it to resend the edited message manually.',
      'dialog.unavailableTitle': 'This message cannot be edited',
      'dialog.unavailableDescription': 'History is not fully loaded yet or this message is temporarily unavailable.',
      'error.fork': 'Could not create the new conversation: {message}',
      'error.send': 'The new conversation was created, but resending failed: {message}',
    }

    const CSS = `
.dsh-cer-action {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: calc(28px + var(--dsh-content-font-delta, 0px));
  height: calc(28px + var(--dsh-content-font-delta, 0px));
  padding: 6px;
  border: none;
  border-radius: var(--dsw-radius-sm);
  background: transparent;
  color: var(--dsw-alias-label-tertiary);
  cursor: pointer;
}
.dsh-cer-action svg {
  width: calc(15px + var(--dsh-content-font-delta, 0px));
  height: calc(15px + var(--dsh-content-font-delta, 0px));
}
@media (hover: hover) {
  .dsh-cer-action:hover {
    background: var(--dsw-alias-interactive-bg-hover);
    color: var(--dsw-alias-label-secondary);
  }
}
.dsh-cer-action:focus-visible,
.dsh-cer-btn:focus-visible,
.dsh-cer-close:focus-visible,
.dsh-cer-textarea:focus-visible {
  outline: var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color, var(--dsw-alias-brand-primary));
  outline-offset: 2px;
}
.dsh-cer-root {
  pointer-events: auto;
  position: fixed;
  inset: 0;
  z-index: 1100;
  display: flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  padding: max(24px, var(--dsh-frame-overlay-top, 24px)) 24px;
}
.dsh-cer-mask {
  position: absolute;
  inset: var(--dsh-frame-chrome-top, 0px) 0 0;
  background: var(--dsw-alias-bg-mask-1);
  backdrop-filter: var(--dsw-mask-blur);
  animation: dsh-cer-fade var(--ds-transition-duration, 160ms) var(--ds-ease-in-out, ease);
}
.dsh-cer-dialog {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  width: min(560px, 100%);
  max-height: 100%;
  overflow: hidden;
  border-radius: var(--dsw-radius-panel);
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
  box-shadow: var(--dsw-elevation-prominent);
  animation: dsh-cer-fade var(--ds-transition-duration, 160ms) var(--ds-ease-in-out, ease);
}
.dsh-cer-dialog:focus {
  outline: none;
}
@keyframes dsh-cer-fade {
  from { opacity: 0; }
  to { opacity: 1; }
}
@media (prefers-reduced-motion: reduce) {
  .dsh-cer-mask, .dsh-cer-dialog { animation: none; }
}
.dsh-cer-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 22px 24px 12px;
}
.dsh-cer-heading {
  min-width: 0;
}
.dsh-cer-title {
  margin: 0;
  font-size: 16px;
  line-height: 24px;
  font-weight: 500;
  color: var(--dsw-alias-label-primary);
}
.dsh-cer-description {
  margin: 6px 0 0;
  font-size: 14px;
  line-height: 22px;
  color: var(--dsw-alias-label-secondary);
}
.dsh-cer-close {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: none;
  border-radius: var(--dsw-radius-sm);
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
}
@media (hover: hover) {
  .dsh-cer-close:hover:not(:disabled) {
    background: var(--dsw-alias-interactive-bg-hover);
  }
}
.dsh-cer-close:disabled {
  cursor: not-allowed;
  opacity: 0.4;
}
.dsh-cer-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-height: 0;
  overflow: auto;
  padding: 8px 24px 0;
}
.dsh-cer-label {
  font-size: 13px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary);
}
.dsh-cer-textarea {
  display: block;
  box-sizing: border-box;
  width: 100%;
  min-height: 132px;
  max-height: 42vh;
  padding: 12px 14px;
  border: 0.5px solid var(--dsw-alias-border-l4);
  border-radius: var(--dsw-radius-lg);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 14px;
  line-height: 22px;
  field-sizing: content;
  resize: none;
  transition: border-color 120ms ease, box-shadow 120ms ease;
}
.dsh-cer-textarea::placeholder {
  color: var(--dsw-alias-label-caption);
}
.dsh-cer-textarea:focus {
  outline: none;
  border-color: var(--dsw-alias-border-l3);
  box-shadow: 0 0 0 1px var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary));
}
.dsh-cer-textarea:read-only {
  opacity: 0.75;
}
.dsh-cer-error {
  margin: 0;
  padding: 10px 12px;
  border: 0.5px solid var(--dsw-alias-state-error-primary);
  border-radius: var(--dsw-radius-sm);
  color: var(--dsw-alias-state-error-primary);
  font-size: 13px;
  line-height: 20px;
  overflow-wrap: anywhere;
}
.dsh-cer-hint {
  margin: 0;
  color: var(--dsw-alias-label-caption);
  font-size: 12px;
  line-height: 18px;
}
.dsh-cer-footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 8px;
  padding: 18px 24px 24px;
}
.dsh-cer-btn {
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  height: 36px;
  padding: 0 14px;
  border: none;
  border-radius: var(--dsw-radius-md);
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 14px;
  line-height: 22px;
  cursor: pointer;
}
.dsh-cer-btn:disabled {
  cursor: not-allowed;
  opacity: 0.4;
}
@media (hover: hover) {
  .dsh-cer-btn-secondary:hover:not(:disabled) {
    background: var(--dsw-alias-interactive-bg-hover);
  }
}
.dsh-cer-btn-primary {
  background: var(--dsw-alias-button-primary-fill);
  color: var(--dsw-alias-label-primary-foreground);
}
@media (hover: hover) {
  .dsh-cer-btn-primary:hover:not(:disabled) {
    background: var(--dsw-alias-button-primary-hover);
  }
}
@media (max-width: 520px) {
  .dsh-cer-root {
    align-items: flex-end;
    padding: 12px;
  }
  .dsh-cer-dialog {
    width: 100%;
  }
  .dsh-cer-header {
    padding: 18px 18px 10px;
  }
  .dsh-cer-body {
    padding: 8px 18px 0;
  }
  .dsh-cer-footer {
    padding: 16px 18px 18px;
  }
}
`

    function createEditorStore() {
      let state = null
      const listeners = new Set()
      return {
        getSnapshot: () => state,
        subscribe(listener) {
          listeners.add(listener)
          return () => { listeners.delete(listener) }
        },
        set(next) {
          if (Object.is(next, state)) return
          state = next
          for (const listener of [...listeners]) listener()
        },
      }
    }

    function errorMessage(error) {
      if (error !== null && typeof error === 'object') {
        if (error.error !== null && typeof error.error === 'object'
          && typeof error.error.message === 'string' && error.error.message !== '') {
          return error.error.message
        }
        if (typeof error.message === 'string' && error.message !== '') return error.message
        if (typeof error.code === 'string' && error.code !== '') return error.code
      }
      return String(error)
    }

    function focusableIn(container) {
      return Array.from(container.querySelectorAll(
        'button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
      )).filter(element => element.tabIndex >= 0)
    }

    function endsStandaloneTail(event) {
      return event.type === 'turn/start' || event.type === 'step/start' || event.type === 'agent/inbox/spliced'
        || (event.type === 'user/message' && event.surfaceOp === 'append')
    }

    function isContextSnapshot(event) {
      return event.type === 'user/message' && event.data.source !== null
        && typeof event.data.source === 'object' && event.data.source.form === 'snapshot'
    }

    /**
     * Mirror the Host's `message-before` cut over the loaded events: prefer the
     * completed boundary before the message's turn so the child does not inherit
     * the old turn/start, step/start, or request headers. Fall back to the event
     * before turn/start for the first turn or a truncated history window.
     */
    function cutBeforeMessage(events, targetIndex) {
      let turnStart = -1
      for (let index = targetIndex - 1; index >= 0; index--) {
        if (events[index].type === 'turn/start') {
          turnStart = index
          break
        }
      }
      const turnEnded = turnStart >= 0
        && events.slice(turnStart + 1, targetIndex).some(event => event.type === 'turn/end')
      if (turnStart >= 0 && !turnEnded) {
        let stepStart = -1
        for (let index = targetIndex - 1; index > turnStart; index--) {
          if (events[index].type === 'step/start') {
            stepStart = index
            break
          }
        }
        if (stepStart >= 0) {
          let earlierInput = false
          for (let index = targetIndex - 1; index > stepStart; index--) {
            if (!isContextSnapshot(events[index]) && events[index].type === 'user/message') {
              earlierInput = true
              break
            }
          }
          if (earlierInput) {
            for (let index = targetIndex - 1; index > stepStart; index--) {
              if (!isContextSnapshot(events[index])) return events[index].seq
            }
          } else {
            let completed = -1
            for (let index = stepStart - 1; index > turnStart; index--) {
              if (events[index].type === 'step/end') {
                completed = index
                break
              }
            }
            if (completed < 0) {
              for (let index = turnStart - 1; index >= 0; index--) {
                if (events[index].type === 'turn/end') {
                  completed = index
                  break
                }
              }
            }
            if (completed >= 0) {
              let cutSeq = events[completed].seq
              for (let index = completed + 1; index < targetIndex; index++) {
                if (endsStandaloneTail(events[index])) break
                cutSeq = events[index].seq
              }
              return cutSeq
            }
          }
        }
      }
      // No completed boundary is loaded (for example the first turn, or the
      // oldest page cut inside a turn). Prefer the event before turn/start;
      // keeping an open turn is still valid because the Host balances it.
      if (turnStart > 0) return events[turnStart - 1].seq
      if (turnStart === 0) return events[turnStart].seq
      if (targetIndex > 0) return events[targetIndex - 1].seq
      return undefined
    }

    function EditIcon() {
      return h('svg', {
        viewBox: '0 0 16 16', width: 16, height: 16, fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.35, strokeLinecap: 'round', strokeLinejoin: 'round',
        'aria-hidden': true,
      },
        h('path', { d: 'M9.7 2.6l3.7 3.7' }),
        h('path', { d: 'M2.8 13.2l.8-3.2 7.3-7.3a1.3 1.3 0 0 1 1.8 0l.6.6a1.3 1.3 0 0 1 0 1.8l-7.3 7.3-3.2.8Z' }),
      )
    }

    function CloseIcon() {
      return h('svg', {
        viewBox: '0 0 16 16', width: 14, height: 14, fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', 'aria-hidden': true,
      },
        h('path', { d: 'M3.5 3.5l9 9M12.5 3.5l-9 9' }),
      )
    }

    return {
      inject: ['slots', 'sessions', 'uiWorkspace', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en, ja: en, es: en, fr: en, de: en, ru: en, pt: en }), 'chat-edit-resend: dictionaries')
        const editor = createEditorStore()
        const lifecycle = new AbortController()
        const eventCache = new WeakMap()
        let token = 0
        let focusTarget = null

        const loadedEvents = (binding) => {
          const source = binding.eventSource.getSnapshot()
          const cached = eventCache.get(binding)
          if (cached !== undefined && cached.entries === source.entries && cached.revision === source.revision) {
            return cached
          }
          const events = []
          const indexById = new Map()
          for (const entry of source.entries) {
            if (entry.type !== 'event') continue
            const event = entry.event
            if (event.type === 'user/message') indexById.set(String(event.data.id), events.length)
            events.push(event)
          }
          const next = { entries: source.entries, revision: source.revision, events, indexById }
          eventCache.set(binding, next)
          return next
        }

        /** Resolve one durable human message into the editable text and the prefix cut before it. */
        const readMessage = (sessionId, messageId) => {
          const binding = ctx.sessions.binding(sessionId)
          if (binding === undefined) return null
          const { events, indexById } = loadedEvents(binding)
          const targetIndex = indexById.get(String(messageId))
          if (targetIndex === undefined) return null
          const event = events[targetIndex]
          const content = event.data.content
          const editable = event.data.source?.kind === 'user'
            && Array.isArray(content)
            && content.length > 0
            && content.every(block => block !== null && typeof block === 'object' && block.type === 'text' && typeof block.text === 'string')
          if (!editable) return null
          const text = content.map(block => block.text).join('')
          if (text.trim() === '') return null
          const cutSeq = cutBeforeMessage(events, targetIndex)
          return cutSeq === undefined ? null : { text, cutSeq }
        }

        const canEdit = (sessionId, messageId) => readMessage(sessionId, messageId) !== null

        const restoreFocus = () => {
          const target = focusTarget
          focusTarget = null
          if (target !== null && target.isConnected) {
            requestAnimationFrame(() => { if (target.isConnected) target.focus() })
          }
        }

        const openEditor = (sessionId, messageId, trigger) => {
          if (editor.getSnapshot()?.busy === true) return
          focusTarget = trigger ?? null
          const info = readMessage(sessionId, messageId)
          const nextToken = ++token
          if (info === null) {
            editor.set({
              token: nextToken, unavailable: true, sessionId, messageId, cutSeq: null,
              originalText: '', draft: '', busy: false, error: null, childId: null,
            })
            return
          }
          editor.set({
            token: nextToken, unavailable: false, sessionId, messageId, cutSeq: info.cutSeq,
            originalText: info.text, draft: info.text, busy: false, error: null, childId: null,
          })
        }

        const closeEditor = () => {
          if (editor.getSnapshot()?.busy === true) return
          editor.set(null)
          restoreFocus()
        }

        const editDraft = (draft) => {
          const current = editor.getSnapshot()
          if (current === null || current.busy || current.unavailable || current.childId !== null) return
          editor.set({ ...current, draft })
        }

        const openBranch = () => {
          const current = editor.getSnapshot()
          if (current === null || current.childId === null || current.busy) return
          const childId = current.childId
          editor.set(null)
          focusTarget = null
          ctx.uiWorkspace.openSession(childId)
        }

        const submitEditor = async () => {
          const current = editor.getSnapshot()
          if (current === null || current.unavailable || current.busy || current.childId !== null) return
          const text = current.draft.trim()
          if (text === '') return
          editor.set({ ...current, busy: true, error: null })
          let childId
          try {
            childId = await ctx.uiWorkspace.forkSession(current.sessionId, undefined, { atSeq: current.cutSeq })
          } catch (error) {
            if (lifecycle.signal.aborted) return
            const latest = editor.getSnapshot()
            if (latest !== null) {
              editor.set({ ...latest, busy: false, error: { stage: 'fork', message: errorMessage(error) } })
            }
            return
          }
          if (lifecycle.signal.aborted) return
          try {
            const result = await ctx.sessions.using(
              childId,
              { source: 'chatEditResend', signal: lifecycle.signal },
              async reference => await reference.binding.session.prompt(
                [{ type: 'text', text }],
                'queue',
                lifecycle.signal,
              ),
            )
            if (!result.ok) {
              throw new Error(result.error?.message || result.error?.code || 'send failed')
            }
          } catch (error) {
            if (lifecycle.signal.aborted) return
            const latest = editor.getSnapshot()
            if (latest !== null) {
              editor.set({
                ...latest, busy: false, childId,
                error: { stage: 'send', message: errorMessage(error) },
              })
            }
            return
          }
          editor.set(null)
          focusTarget = null
          ctx.uiWorkspace.openSession(childId)
        }

        ctx.effect(() => () => {
          lifecycle.abort()
          editor.set(null)
          focusTarget = null
        }, 'chat-edit-resend: lifecycle')

        function EditAction({ sessionId, messageId, useAccess, canEdit: canEditMessage, openEdit: openEditMessage, t }) {
          const allowed = useAccess('session/fork')
          if (!allowed || sessionId === undefined || messageId === undefined || !canEditMessage(sessionId, messageId)) return null
          return h('button', {
            type: 'button',
            className: 'dsh-cer-action',
            'aria-label': t('action.label'),
            title: t('action.tooltip'),
            onClick: (event) => { openEditMessage(sessionId, messageId, event.currentTarget) },
          }, h(EditIcon))
        }

        function EditDialog({ editor: source, editDraft: edit, submit, close, openBranch: openNewBranch, t }) {
          const state = useSyncExternalStore(source.subscribe, source.getSnapshot)
          const dialogRef = useRef(null)
          const textareaRef = useRef(null)
          const primaryButtonRef = useRef(null)

          useEffect(() => {
            if (state === null) return undefined
            const frame = requestAnimationFrame(() => {
              if (state.busy) {
                if (dialogRef.current !== null) dialogRef.current.focus()
                return
              }
              if (state.unavailable || state.childId !== null) {
                if (primaryButtonRef.current !== null) primaryButtonRef.current.focus()
                return
              }
              const textarea = textareaRef.current
              if (textarea === null) return
              if (document.activeElement !== textarea) textarea.focus()
              const end = textarea.value.length
              textarea.setSelectionRange(end, end)
            })
            return () => { cancelAnimationFrame(frame) }
          }, [state?.token, state?.unavailable, state?.busy, state?.childId])

          const onKeyDownCapture = (event) => {
            if (event.nativeEvent?.isComposing === true) return
            if (event.key === 'Escape') {
              event.preventDefault()
              event.stopPropagation()
              if (state !== null && !state.busy) close()
              return
            }
            if (event.key !== 'Tab' || state === null || dialogRef.current === null) return
            const focusable = focusableIn(dialogRef.current)
            if (focusable.length === 0) {
              event.preventDefault()
              dialogRef.current.focus()
              return
            }
            const first = focusable[0]
            const last = focusable[focusable.length - 1]
            const active = document.activeElement
            if (event.shiftKey) {
              if (active === first || active === dialogRef.current || !dialogRef.current.contains(active)) {
                event.preventDefault()
                last.focus()
              }
            } else if (active === last) {
              event.preventDefault()
              first.focus()
            }
          }

          const style = h('style', { dangerouslySetInnerHTML: { __html: CSS } })
          if (state === null) return style

          const heading = state.unavailable
            ? t('dialog.unavailableTitle')
            : state.childId !== null && state.error?.stage === 'send'
              ? t('dialog.sendFailedTitle')
              : t('dialog.title')
          const description = state.unavailable
            ? t('dialog.unavailableDescription')
            : t('dialog.description')

          const errorText = state.error === null
            ? null
            : t(state.error.stage === 'fork' ? 'error.fork' : 'error.send', { message: state.error.message })

          const header = h('div', { className: 'dsh-cer-header' },
            h('div', { className: 'dsh-cer-heading' },
              h('h2', { id: 'dsh-cer-title', className: 'dsh-cer-title' }, heading),
              h('p', { id: 'dsh-cer-description', className: 'dsh-cer-description' }, description),
            ),
            h('button', {
              type: 'button', className: 'dsh-cer-close', 'aria-label': t('dialog.close'),
              disabled: state.busy, onClick: close,
            }, h(CloseIcon)),
          )

          const body = state.unavailable
            ? null
            : h('div', { className: 'dsh-cer-body' },
              h('label', { className: 'dsh-cer-label', htmlFor: 'dsh-cer-draft' }, t('dialog.inputLabel')),
              h('textarea', {
                id: 'dsh-cer-draft', ref: textareaRef, className: 'dsh-cer-textarea',
                rows: 6, value: state.draft, readOnly: state.busy || state.childId !== null, spellCheck: false,
                'aria-describedby': errorText === null ? 'dsh-cer-description' : 'dsh-cer-description dsh-cer-error',
                onChange: (event) => { edit(event.target.value) },
                onKeyDown: (event) => {
                  if (event.nativeEvent?.isComposing === true) return
                  if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
                    event.preventDefault()
                    void submit()
                  }
                },
              }),
              errorText !== null && h('p', { id: 'dsh-cer-error', className: 'dsh-cer-error', role: 'alert' }, errorText),
              h('p', { className: 'dsh-cer-hint' }, t(state.childId !== null ? 'dialog.openBranchHint' : 'dialog.hint')),
            )

          let footer
          if (state.unavailable) {
            footer = h('div', { className: 'dsh-cer-footer' },
              h('button', {
                type: 'button', ref: primaryButtonRef, className: 'dsh-cer-btn dsh-cer-btn-primary', onClick: close,
              }, t('dialog.close')),
            )
          } else if (state.childId !== null) {
            footer = h('div', { className: 'dsh-cer-footer' },
              h('button', { type: 'button', className: 'dsh-cer-btn dsh-cer-btn-secondary', onClick: close }, t('dialog.cancel')),
              h('button', {
                type: 'button', ref: primaryButtonRef, className: 'dsh-cer-btn dsh-cer-btn-primary', onClick: openNewBranch,
              }, t('dialog.openBranch')),
            )
          } else {
            const canSubmit = !state.busy && state.draft.trim() !== ''
            footer = h('div', { className: 'dsh-cer-footer' },
              h('button', {
                type: 'button', className: 'dsh-cer-btn dsh-cer-btn-secondary',
                disabled: state.busy, onClick: close,
              }, t('dialog.cancel')),
              h('button', {
                type: 'button', ref: primaryButtonRef, className: 'dsh-cer-btn dsh-cer-btn-primary',
                disabled: !canSubmit, 'aria-busy': state.busy || undefined,
                onClick: () => { void submit() },
              }, state.busy ? t('dialog.submitting') : t('dialog.submit')),
            )
          }

          const dialog = h('div', {
            ref: dialogRef, tabIndex: -1, className: 'dsh-cer-dialog', role: 'dialog',
            'aria-modal': 'true', 'aria-labelledby': 'dsh-cer-title', 'aria-describedby': 'dsh-cer-description',
            'aria-busy': state.busy || undefined,
          },
            header,
            body,
            footer,
          )

          return h(React.Fragment, null,
            style,
            h('div', { className: 'dsh-cer-root', role: 'presentation', onKeyDownCapture },
              h('div', {
                className: 'dsh-cer-mask', 'aria-hidden': true,
                onClick: () => { if (!state.busy) close() },
              }),
              dialog,
            ),
          )
        }

        ctx.slots.inject('conversation.chat.user-actions', () => ctx.slots.register({
          name: 'conversation.chat.user-actions',
          id: 'chat-edit-resend',
          order: 20,
          locale: NS,
          inject: () => ({ canEdit, openEdit: openEditor }),
        }, EditAction))

        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay',
          id: 'chat-edit-resend.dialog',
          order: 80,
          locale: NS,
          inject: () => ({
            editor,
            editDraft,
            submit: submitEditor,
            close: closeEditor,
            openBranch,
          }),
        }, EditDialog))
      },
    }
  },
})
