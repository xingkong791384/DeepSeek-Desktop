import { create } from 'zustand'
import { hasDesktopAccount } from '../../services/account.js'
import { hasCredential } from '../../services/auth.js'

/** 设置弹窗的分组：账号与余额 / 人设角色 / 通用设置 / 数据管理 */
export type SettingsSection = 'account' | 'persona' | 'general' | 'data'

/** 设置弹窗：侧边栏底部、没有 API Key 时的操作与 401 提示都可以打开；section 为打开时选中的分组 */
export const useSettingsDialog = create(() => ({
  open: false,
  section: 'general' as SettingsSection,
}))

export const openSettings = (section: SettingsSection) =>
  useSettingsDialog.setState({ open: true, section })

export const closeSettings = () => useSettingsDialog.setState({ open: false })

/**
 * 没有可用凭据（DeepSeek 账号或 API Key）时打开设置：
 * 桌面端优先选中「账号与余额」引导登录，浏览器中选中 API Key 所在的「数据管理」。
 * 返回当前是否已有可用凭据。
 */
export const ensureApiKey = () => {
  if (hasCredential()) {
    return true
  }
  openSettings(hasDesktopAccount() ? 'account' : 'data')
  return false
}
