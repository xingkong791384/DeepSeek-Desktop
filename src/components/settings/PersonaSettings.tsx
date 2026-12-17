import clsx from 'clsx'
import { useEffect, useRef, type ChangeEvent } from 'react'
import { useTranslate } from '../../i18n/index.js'
import {
  clampPersonaText,
  getPersonaPreset,
  PERSONA_EMOJIS,
  PERSONA_LIMITS,
  PERSONA_PRESETS,
  resolvePersona,
  type CustomPersona,
  type PersonaSelection,
} from '../../services/persona.js'
import { setPersona, useSettings } from '../../services/settings.js'
import { IconCheckOutline16, IconUploadOutline14 } from '../base/icons.js'
import { showToast } from '../base/toastState.js'
import styles from './PersonaSettings.module.css'

const AVATAR_SIZE = 160
const AVATAR_MAX_BYTES = 10 * 1024 * 1024
const AVATAR_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif'])

/** 把用户图片居中裁成方形并压成 160×160 WebP，保存为体积很小的 data URL。 */
const readAvatarImage = async (file: File): Promise<string> => {
  if (!AVATAR_TYPES.has(file.type) || file.size > AVATAR_MAX_BYTES) {
    throw new Error('invalid avatar file')
  }
  const objectUrl = URL.createObjectURL(file)
  try {
    const image = new Image()
    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error('avatar decode timeout')), 15000)
      image.onload = () => {
        window.clearTimeout(timer)
        resolve()
      }
      image.onerror = () => {
        window.clearTimeout(timer)
        reject(new Error('avatar decode failed'))
      }
      image.src = objectUrl
    })
    if (!image.naturalWidth || !image.naturalHeight) {
      throw new Error('empty avatar image')
    }
    const canvas = document.createElement('canvas')
    canvas.width = AVATAR_SIZE
    canvas.height = AVATAR_SIZE
    const context = canvas.getContext('2d')
    if (!context) {
      throw new Error('canvas unavailable')
    }
    const scale = Math.max(AVATAR_SIZE / image.naturalWidth, AVATAR_SIZE / image.naturalHeight)
    const width = image.naturalWidth * scale
    const height = image.naturalHeight * scale
    context.imageSmoothingEnabled = true
    context.imageSmoothingQuality = 'high'
    context.drawImage(
      image,
      (AVATAR_SIZE - width) / 2,
      (AVATAR_SIZE - height) / 2,
      width,
      height
    )
    const dataUrl = canvas.toDataURL('image/webp', 0.86)
    if (
      !dataUrl.startsWith('data:image/webp;base64,') ||
      dataUrl.length > PERSONA_LIMITS.avatarImage
    ) {
      throw new Error('avatar encoding failed')
    }
    return dataUrl
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}

/**
 * 人设角色页：预设人设卡片 + 自定义人格编辑。所有修改即时写入本机设置，
 * 下一条消息起进入 system prompt；未填完的自定义人设不会影响当前对话。
 */
export const PersonaSettings = () => {
  const t = useTranslate()
  const locale = useSettings((state) => state.locale)
  const persona = useSettings((state) => state.persona)
  const resolved = resolvePersona(persona, locale)
  const isCustom = persona.selection === 'custom'
  const custom = persona.custom
  const promptLength = Array.from(custom.prompt).length
  const editorRef = useRef<HTMLElement>(null)
  const avatarInputRef = useRef<HTMLInputElement>(null)

  const revealEditor = () => {
    editorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }

  useEffect(() => {
    if (!isCustom) {
      return
    }
    const frame = requestAnimationFrame(revealEditor)
    return () => cancelAnimationFrame(frame)
  }, [isCustom])

  const selectPersona = (selection: PersonaSelection) => {
    setPersona({ ...useSettings.getState().persona, selection })
  }

  const updateCustom = (patch: Partial<CustomPersona>) => {
    const current = useSettings.getState().persona
    setPersona({ selection: 'custom', custom: { ...current.custom, ...patch } })
  }

  const resetPersona = () => {
    setPersona({ ...useSettings.getState().persona, selection: 'default' })
    showToast({ key: 'personaResetToast' })
  }

  const handleAvatarFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) {
      return
    }
    try {
      updateCustom({ avatarImage: await readAvatarImage(file) })
    } catch {
      showToast({ key: 'personaAvatarInvalid' })
    }
  }

  return (
    <div className={styles.root}>
      <div className={styles.head}>
        <div className={styles.headText}>
          <div className={styles.title}>{t('personaTitle')}</div>
          <div className={styles.subtitle}>{t('personaSubtitle')}</div>
        </div>
        <button
          type="button"
          className={styles.resetButton}
          disabled={persona.selection === 'default'}
          onClick={resetPersona}
        >
          {t('personaReset')}
        </button>
      </div>

      <section className={styles.preview} aria-label={t('personaCurrent')}>
        <span className={styles.previewEmoji} aria-hidden="true">
          {resolved.avatarImage ? (
            <img className={styles.avatarImage} src={resolved.avatarImage} alt="" />
          ) : (
            resolved.emoji
          )}
        </span>
        <div className={styles.previewText}>
          <div className={styles.previewLabel}>{t('personaCurrent')}</div>
          <div className={styles.previewNameRow}>
            <span className={styles.previewName}>{resolved.name}</span>
            {resolved.ready ? (
              <span className={styles.activeBadge}>{t('personaActiveBadge')}</span>
            ) : null}
          </div>
          <div className={styles.previewTagline}>{resolved.tagline}</div>
        </div>
      </section>

      {isCustom && !resolved.ready ? (
        <div className={styles.warning} role="alert">
          {t('personaIncomplete')}
        </div>
      ) : null}

      <div className={styles.sectionHeader}>
        <span className={styles.sectionTitle}>{t('personaPresetsTitle')}</span>
        <span className={styles.autoSave}>{t('personaAutoSave')}</span>
      </div>

      <div className={styles.grid} role="radiogroup" aria-label={t('personaPresetsTitle')}>
        {PERSONA_PRESETS.map((id) => {
          const preset = getPersonaPreset(id, locale)
          const selected = persona.selection === id
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={selected}
              className={clsx(styles.card, selected && styles.cardSelected)}
              onClick={() => selectPersona(id)}
            >
              <span className={styles.cardEmoji} aria-hidden="true">
                {preset.emoji}
              </span>
              <span className={styles.cardBody}>
                <span className={styles.cardName}>{preset.name}</span>
                <span className={styles.cardTagline}>{preset.tagline}</span>
              </span>
              <span
                className={clsx(styles.cardCheck, selected && styles.cardCheckVisible)}
                aria-hidden="true"
              >
                <IconCheckOutline16 />
              </span>
            </button>
          )
        })}
        <button
          type="button"
          role="radio"
          aria-checked={isCustom}
          className={clsx(styles.card, styles.customCard, isCustom && styles.cardSelected)}
          onClick={() => {
            selectPersona('custom')
            if (isCustom) {
              revealEditor()
            }
          }}
        >
          <span className={clsx(styles.cardEmoji, styles.customEmoji)} aria-hidden="true">
            {custom.avatarImage ? (
              <img className={styles.avatarImage} src={custom.avatarImage} alt="" />
            ) : (
              custom.emoji || '✨'
            )}
          </span>
          <span className={styles.cardBody}>
            <span className={styles.cardName}>{t('personaCustomCardTitle')}</span>
            <span className={styles.cardTagline}>{t('personaCustomCardDescription')}</span>
          </span>
          <span
            className={clsx(styles.cardCheck, isCustom && styles.cardCheckVisible)}
            aria-hidden="true"
          >
            <IconCheckOutline16 />
          </span>
        </button>
      </div>

      {isCustom ? (
        <section ref={editorRef} className={styles.editor} aria-label={t('personaCustomHeading')}>
          <div>
            <div className={styles.editorTitle}>{t('personaCustomHeading')}</div>
            <div className={styles.editorDescription}>{t('personaCustomDescription')}</div>
          </div>

          <div className={styles.field}>
            <span className={styles.fieldLabel}>{t('personaEmoji')}</span>
            <div className={styles.emojiRow}>
              {PERSONA_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  aria-label={t('personaEmojiOption', { emoji })}
                  aria-pressed={custom.emoji === emoji}
                  className={clsx(
                    styles.emojiButton,
                    custom.emoji === emoji && styles.emojiSelected
                  )}
                  onClick={() => updateCustom({ emoji, avatarImage: '' })}
                >
                  {emoji}
                </button>
              ))}
              <input
                ref={avatarInputRef}
                type="file"
                className={styles.avatarFileInput}
                accept="image/png,image/jpeg,image/webp,image/gif"
                tabIndex={-1}
                aria-hidden="true"
                onChange={(event) => {
                  void handleAvatarFile(event)
                }}
              />
              <button
                type="button"
                className={clsx(styles.avatarUpload, custom.avatarImage && styles.avatarUploadSelected)}
                aria-label={t('personaAvatarUpload')}
                title={t('personaAvatarHint')}
                onClick={() => avatarInputRef.current?.click()}
              >
                {custom.avatarImage ? (
                  <img className={styles.avatarUploadImage} src={custom.avatarImage} alt="" />
                ) : (
                  <span className={styles.avatarUploadIcon} aria-hidden="true">
                    <IconUploadOutline14 />
                  </span>
                )}
                <span className={styles.avatarUploadLabel}>
                  {custom.avatarImage ? t('personaAvatarReplace') : t('personaAvatarUpload')}
                </span>
              </button>
            </div>
            <span className={styles.fieldHint}>{t('personaAvatarHint')}</span>
          </div>

          <label className={styles.field}>
            <span className={styles.fieldLabel}>{t('personaName')}</span>
            <input
              type="text"
              className={styles.input}
              value={custom.name}
              maxLength={PERSONA_LIMITS.name}
              placeholder={t('personaNamePlaceholder')}
              onChange={(event) =>
                updateCustom({ name: clampPersonaText(event.target.value, PERSONA_LIMITS.name) })
              }
            />
          </label>

          <label className={styles.field}>
            <span className={styles.fieldLabel}>{t('personaTagline')}</span>
            <input
              type="text"
              className={styles.input}
              value={custom.tagline}
              maxLength={PERSONA_LIMITS.tagline}
              placeholder={t('personaTaglinePlaceholder')}
              onChange={(event) =>
                updateCustom({
                  tagline: clampPersonaText(event.target.value, PERSONA_LIMITS.tagline),
                })
              }
            />
          </label>

          <label className={styles.field}>
            <span className={styles.fieldLabel}>{t('personaPrompt')}</span>
            <textarea
              className={styles.textarea}
              value={custom.prompt}
              rows={5}
              placeholder={t('personaPromptPlaceholder')}
              onChange={(event) =>
                updateCustom({
                  prompt: clampPersonaText(event.target.value, PERSONA_LIMITS.prompt),
                })
              }
            />
          </label>

          <div className={styles.promptFooter}>
            <span>{t('personaAutoSave')}</span>
            <span className={styles.counter}>
              {t('personaPromptCount', { count: promptLength, max: PERSONA_LIMITS.prompt })}
            </span>
          </div>
        </section>
      ) : null}
    </div>
  )
}
