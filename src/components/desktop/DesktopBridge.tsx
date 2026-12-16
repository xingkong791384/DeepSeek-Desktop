import { useEffect } from 'react'
import { useTranslate } from '../../i18n/index.js'
import { newChat } from '../../services/chat/store.js'
import { showToast } from '../base/toastState.js'
import { openSettings } from '../settings/settingsDialogState.js'

/** Bridge native Electron menu actions into the web UI. Renders nothing. */
export const DesktopBridge = () => {
  const t = useTranslate()

  useEffect(() => {
    return window.deepseekDesktop?.onAction((action) => {
      if (action === 'new-chat') {
        newChat()
      } else if (action === 'open-settings') {
        openSettings('general')
      } else if (action === 'about') {
        showToast(`${t('appName')} · ${t('desktopTag')} 1.0.0`)
      }
    })
  }, [t])

  return null
}
