import clsx from 'clsx'
import { useTranslate } from '../../i18n/index.js'
import { setMode, useSettings } from '../../services/settings.js'
import type { ChatMode } from '../../services/modes.js'
import styles from './ModeSwitcher.module.css'

const BoltIcon = () => (
  <svg width={14} height={14} viewBox="0 0 14 14" fill="none" aria-hidden="true">
    <path d="M8.4 0.75 2.9 7.6h3.5l-0.8 5.65L11.1 6.25H7.6l0.8-5.5Z" fill="currentColor" />
  </svg>
)

const SparkIcon = () => (
  <svg width={14} height={14} viewBox="0 0 14 14" fill="none" aria-hidden="true">
    <path
      d="M7 0.7c.34 2.45 1.1 4.2 2.28 5.34C10.46 7.18 12.14 7.78 14 8c-1.9.22-3.58.82-4.72 1.94C8.1 11.08 7.34 12.8 7 15.3v-1.3c-.34 2.45-1.1 4.2-2.28 5.34"
      transform="translate(0 -1)"
      fill="currentColor"
      opacity="0.95"
    />
  </svg>
)

const MODES: { value: ChatMode; label: 'modeFast' | 'modeExpert'; hint: 'modeFastHint' | 'modeExpertHint' }[] = [
  { value: 'fast', label: 'modeFast', hint: 'modeFastHint' },
  { value: 'expert', label: 'modeExpert', hint: 'modeExpertHint' },
]

/** 新对话顶部的模式选择：快速模式（flash）与专家模式（v4-pro）。 */
export const ModeSwitcher = () => {
  const t = useTranslate()
  const mode = useSettings((state) => state.mode)
  return (
    <div className={styles.wrap}>
      <span className={styles.label}>{t('modeLabel')}</span>
      <div className={styles.segment} role="radiogroup" aria-label={t('modeLabel')}>
        {MODES.map((item) => {
          const active = mode === item.value
          return (
            <button
              key={item.value}
              type="button"
              role="radio"
              aria-checked={active}
              title={t(item.hint)}
              className={clsx(styles.option, active && styles.active)}
              onClick={() => setMode(item.value)}
            >
              {item.value === 'fast' ? <BoltIcon /> : <SparkIcon />}
              {t(item.label)}
            </button>
          )
        })}
      </div>
    </div>
  )
}
