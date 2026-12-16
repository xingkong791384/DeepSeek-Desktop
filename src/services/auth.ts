import { useAccount } from './account.js'
import { useSettings } from './settings.js'

/** 已登录 DeepSeek 账号或填写了 API Key，任一即可发起请求。账号优先。 */
export const hasCredential = (): boolean =>
  Boolean(useAccount.getState().token || useSettings.getState().apiKey)

/** 组件里需要随凭据状态更新提示时使用。 */
export const useHasCredential = (): boolean => {
  const token = useAccount((state) => state.token)
  const apiKey = useSettings((state) => state.apiKey)
  return Boolean(token || apiKey)
}
