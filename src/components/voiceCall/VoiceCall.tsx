import clsx from 'clsx'
import { useEffect, useRef, useState } from 'react'
import { useTranslate } from '../../i18n/index.js'
import { useVoiceInput } from '../chatInput/useVoiceInput.js'
import { useHasCredential } from '../../services/auth.js'
import { sendMessage, useChatStore } from '../../services/chat/store.js'
import { setDraftText } from '../../services/chat/drafts.js'
import { getVisibleMessages } from '../../services/chat/branches.js'
import type { AssistantMessage, Session } from '../../services/chat/types.js'
import {
  describeReadAloudError,
  stopReadAloud,
  toggleReadAloud,
  useReadAloud,
} from '../../services/speech/readAloud.js'
import { ensureApiKey } from '../settings/settingsDialogState.js'
import { DeepSeekLogo } from '../brand/DeepSeekLogo.js'
import { closeVoiceCall, useVoiceCall } from './voiceCallState.js'
import styles from './VoiceCall.module.css'

type CallPhase = 'idle' | 'thinking' | 'speaking'

const answerText = (message: AssistantMessage) =>
  message.blocks
    .flatMap((block) => (block.type === 'text' && !block.isTemplate ? [block.text] : []))
    .join('\n')
    .trim()

const lastOf = (session: Session | undefined) => {
  if (!session) {
    return null
  }
  const messages = getVisibleMessages(session)
  const answer = messages.at(-1)
  const question = messages
    .slice(0, answer?.role === 'assistant' ? -1 : undefined)
    .reverse()
    .find((message) => message.role === 'user')
  return {
    question: question?.role === 'user' ? question.content : '',
    answer:
      answer?.role === 'assistant'
        ? {
            text: answerText(answer),
            status: answer.status,
            model: answer.model,
          }
        : null,
  }
}

const MicIcon = () => (
  <svg width={30} height={30} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <rect x="8.4" y="2.8" width="7.2" height="11.4" rx="3.6" fill="currentColor" />
    <path d="M5.4 11.4a6.6 6.6 0 0 0 13.2 0" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" />
    <path d="M12 18v3M8.8 21h6.4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
)

const StopIcon = () => (
  <svg width={26} height={26} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <rect x="6" y="6" width="12" height="12" rx="2.2" fill="currentColor" />
  </svg>
)

/**
 * 语音通话浮层：轻点麦克风录音，结束后自动识别并发送到当前对话，
 * 回复完成后用 TTS 朗读；朗读期间轻点可打断。
 */
export const VoiceCall = () => {
  const open = useVoiceCall((state) => state.open)
  if (!open) {
    return null
  }
  return <CallContent />
}

const CallContent = () => {
  const t = useTranslate()
  const hasCredential = useHasCredential()
  const activeId = useChatStore((state) => state.activeId)
  const sessionCache = useChatStore((state) => state.sessionCache)
  const streaming = useChatStore(
    (state) => (activeId !== null && Object.hasOwn(state.streaming, activeId)) || false
  )
  const readStatus = useReadAloud((state) => state.status)
  const [phase, setPhase] = useState<CallPhase>('idle')
  const [error, setError] = useState<string | null>(null)
  const stopRef = useRef<(() => void) | null>(null)

  const session = activeId !== null ? sessionCache[activeId] : undefined
  const latest = lastOf(session)

  const cleanup = () => {
    stopRef.current?.()
    stopRef.current = null
    stopReadAloud()
  }

  const endCall = () => {
    cleanup()
    closeVoiceCall()
  }

  useEffect(() => cleanup, [])

  useEffect(() => {
    if (phase === 'speaking' && readStatus === 'idle') {
      setPhase('idle')
    }
  }, [phase, readStatus])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        endCall()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  const finishReply = (sessionId: string) => {
    const state = useChatStore.getState()
    const target = state.sessionCache[sessionId]
    const answer = lastOf(target)?.answer
    if (!answer) {
      setError(t('commonNetworkErrorToast'))
      setPhase('idle')
      return
    }
    if (answer.status === 'error') {
      setError(t('voiceCallError'))
      setPhase('idle')
      return
    }
    const text = answer.text
    if (!text) {
      setError(t('voiceCallError'))
      setPhase('idle')
      return
    }
    const messages = target ? getVisibleMessages(target) : []
    const message = messages.at(-1)
    if (message?.role !== 'assistant') {
      setPhase('idle')
      return
    }
    setPhase('speaking')
    toggleReadAloud(message.id, text, (reason) => {
      const described = describeReadAloudError(reason)
      setError(typeof described === 'string' ? described : t(described.key, described.params))
      setPhase('idle')
    })
  }

  const watchReply = (sessionId: string) => {
    const done = (state: ReturnType<typeof useChatStore.getState>) => {
      if (Object.hasOwn(state.streaming, sessionId)) {
        return false
      }
      const target = state.sessionCache[sessionId]
      const answer = lastOf(target)?.answer
      return !!answer && answer.status !== 'pending' && answer.status !== 'streaming'
    }
    if (done(useChatStore.getState())) {
      finishReply(sessionId)
      return
    }
    const unsubscribe = useChatStore.subscribe((state) => {
      if (done(state)) {
        unsubscribe()
        stopRef.current = null
        finishReply(sessionId)
      }
    })
    stopRef.current = unsubscribe
  }

  const sendTranscript = (text: string) => {
    setError(null)
    const targetId = useChatStore.getState().activeId
    setDraftText(targetId, text)
    if (!sendMessage(targetId)) {
      setError(t('voiceCallError'))
      setPhase('idle')
      return
    }
    const sessionId = targetId ?? useChatStore.getState().activeId
    if (!sessionId) {
      setError(t('voiceCallError'))
      setPhase('idle')
      return
    }
    setPhase('thinking')
    watchReply(sessionId)
  }

  const voice = useVoiceInput((text) => {
    if (text.trim()) {
      sendTranscript(text.trim())
    }
  })

  const recording = voice.status === 'recording'
  const transcribing = voice.status === 'transcribing'

  const startOrStop = () => {
    setError(null)
    if (transcribing) {
      voice.cancel()
      return
    }
    if (phase === 'speaking') {
      stopReadAloud()
      setPhase('idle')
      return
    }
    if (phase === 'thinking') {
      return
    }
    if (!ensureApiKey()) {
      return
    }
    void voice.toggle()
  }

  const statusText = recording
    ? t('voiceCallListening')
    : transcribing
      ? t('voiceCallTranscribing')
      : phase === 'thinking'
        ? t('voiceCallThinking')
        : phase === 'speaking'
          ? t('voiceCallSpeaking')
          : t('voiceCallIdle')

  const buttonLabel =
    phase === 'speaking'
      ? t('ttsStop')
      : recording
        ? t('voiceInputStop')
        : transcribing
          ? t('voiceInputCancel')
          : t('voiceCallIdle')

  return (
    <div className={styles.overlay} role="dialog" aria-modal="true" aria-label={t('voiceCallTitle')}>
      <div className={styles.aura} aria-hidden />
      <div className={styles.topBar}>
        <div className={styles.brand}>
          <span className={styles.brandMark}>
            <DeepSeekLogo size={20} />
          </span>
          <span>{t('voiceCallTitle')}</span>
        </div>
        <button type="button" className={styles.endTop} onClick={endCall}>
          {t('voiceCallEnd')}
        </button>
      </div>

      <div className={styles.main}>
        <div
          className={clsx(
            styles.orb,
            recording && styles.listening,
            phase === 'thinking' && styles.thinking,
            phase === 'speaking' && styles.speaking
          )}
          aria-hidden
        >
          <span className={styles.ringOne} />
          <span className={styles.ringTwo} />
          <span className={styles.orbCore}>
            <DeepSeekLogo size={42} />
          </span>
        </div>
        <div className={styles.status}>{statusText}</div>
        <div className={styles.hint}>
          {recording ? t('voiceCallHint') : hasCredential ? t('voiceCallHint') : t('voiceCallNeedsApiKey')}
        </div>
        {error ? (
          <div className={styles.error} role="alert">
            {error}
          </div>
        ) : null}
        {latest && (latest.question || latest.answer?.text) ? (
          <div className={styles.transcript} aria-live="polite">
            {latest.question ? (
              <div className={styles.question}>{latest.question}</div>
            ) : null}
            {latest.answer?.text ? (
              <div className={styles.answer}>{latest.answer.text}</div>
            ) : streaming ? (
              <div className={styles.answer}>…</div>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className={styles.bottom}>
        {recording ? <div className={styles.timer}>{t('voiceInputTimer', { seconds: voice.seconds })}</div> : null}
        <button
          type="button"
          className={clsx(
            styles.micButton,
            recording && styles.micRecording,
            phase === 'speaking' && styles.micStop
          )}
          onClick={startOrStop}
          disabled={phase === 'thinking' || !voice.available}
          aria-label={buttonLabel}
        >
          {phase === 'speaking' ? <StopIcon /> : <MicIcon />}
        </button>
        <div className={styles.micHint}>
          {transcribing ? t('voiceInputCancel') : phase === 'thinking' ? t('voiceCallThinking') : buttonLabel}
        </div>
      </div>
    </div>
  )
}


