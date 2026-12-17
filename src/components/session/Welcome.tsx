import { useState } from 'react'
import { useIsMobile } from '../../app/viewport.js'
import { type TranslationKey, useTranslate } from '../../i18n/index.js'
import { setDraftText } from '../../services/chat/drafts.js'
import { resolvePersona } from '../../services/persona.js'
import { setSearch, useSettings } from '../../services/settings.js'
import { DeepSeekLogo } from '../brand/DeepSeekLogo.js'
import { ChatInput } from '../chatInput/ChatInput.js'
import { openSettings } from '../settings/settingsDialogState.js'
import { ModeSwitcher } from './ModeSwitcher.js'
import { MobileHeader } from './MobileHeader.js'
import styles from './Welcome.module.css'

const NEWS_SUGGESTIONS: TranslationKey[] = [
  'suggestionNewsToday',
  'suggestionNewsTech',
  'suggestionNewsWorld',
  'suggestionNewsFresh',
]

const GENERAL_SUGGESTIONS: TranslationKey[] = [
  'suggestionWrite',
  'suggestionExplain',
  'suggestionPlan',
  'suggestionCode',
  'suggestionLetter',
  'suggestionBooks',
  'suggestionExplainKid',
  'suggestionWorkWeek',
  'suggestionCityWalk',
  'suggestionShortVideo',
  'suggestionPolish',
  'suggestionFocus',
  'suggestionInterview',
  'suggestionGift',
  'suggestionInflation',
  'suggestionBio',
  'suggestionFinance',
]

const SUGGESTION_COUNT = 4

function shuffled<T>(items: readonly T[]): T[] {
  const copy = [...items]
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const target = Math.floor(Math.random() * (index + 1))
    ;[copy[index], copy[target]] = [copy[target], copy[index]]
  }
  return copy
}

/** 每次进入欢迎页随机抽取：保证有一条「最新新闻 / 热点」推荐，其余从问题池随机组成。 */
function pickSuggestions(): TranslationKey[] {
  const news = shuffled(NEWS_SUGGESTIONS)[0] ?? 'suggestionNewsToday'
  const general = shuffled(GENERAL_SUGGESTIONS).slice(0, SUGGESTION_COUNT - 1)
  return shuffled([...general, news])
}

/** 新对话：品牌标题、模式选择、快捷提问 + 输入框。桌面端居中；移动端输入框吸底 */
export const Welcome = () => {
  const t = useTranslate()
  const isMobile = useIsMobile()
  const [suggestions, setSuggestions] = useState<TranslationKey[]>(pickSuggestions)
  const persona = useSettings((state) => state.persona)
  const locale = useSettings((state) => state.locale)
  const activePersona = resolvePersona(persona, locale)

  const pick = (key: TranslationKey) => {
    if (NEWS_SUGGESTIONS.includes(key)) {
      setSearch(true)
    }
    const text = t(key)
    setDraftText(null, text)
    requestAnimationFrame(() => {
      document.querySelector<HTMLTextAreaElement>('textarea')?.focus({ preventScroll: true })
    })
  }

  const shuffleSuggestions = () => {
    setSuggestions((current) => {
      let next = pickSuggestions()
      for (let attempt = 0; attempt < 5 && next.join('|') === current.join('|'); attempt += 1) {
        next = pickSuggestions()
      }
      return next
    })
  }

  return (
    <div className={styles.container}>
      {isMobile ? <MobileHeader /> : null}
      <div className={styles.welcome}>
        <div className={styles.hero}>
          <div className={styles.logoBadge}>
            <DeepSeekLogo size={34} />
          </div>
          <div className={styles.greeting}>{t('welcomeMessageChat250808')}</div>
          <ModeSwitcher />
          <button
            type="button"
            className={styles.personaBadge}
            title={t('personaTitle')}
            onClick={() => openSettings('persona')}
          >
            <span className={styles.personaBadgeEmoji} aria-hidden="true">
              {activePersona.avatarImage ? (
                <img className={styles.personaBadgeImage} src={activePersona.avatarImage} alt="" />
              ) : (
                activePersona.emoji
              )}
            </span>
            <span className={styles.personaBadgeText}>
              {t('personaCurrentWithName', { name: activePersona.name })}
            </span>
          </button>
        </div>
        <div className={styles.composer}>
          <div className={styles.suggestions}>
            {suggestions.map((key) => (
              <button
                key={key}
                type="button"
                className={styles.chip}
                title={NEWS_SUGGESTIONS.includes(key) ? t('suggestionNewsHint') : undefined}
                onClick={() => pick(key)}
              >
                {t(key)}
              </button>
            ))}
            <button
              type="button"
              className={styles.shuffleButton}
              aria-label={t('suggestionRefresh')}
              title={t('suggestionRefresh')}
              onClick={shuffleSuggestions}
            >
              <svg
                viewBox="0 0 24 24"
                width="15"
                height="15"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                <path d="M3 3v5h5" />
              </svg>
            </button>
          </div>
          <ChatInput sessionId={null} />
          <div className={styles.caveat}>{t('contentCaveat')}</div>
        </div>
      </div>
    </div>
  )
}
