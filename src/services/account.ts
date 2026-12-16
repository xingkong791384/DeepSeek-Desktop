import { create } from 'zustand'
import { useSettings } from './settings.js'

export type AccountStatus = 'signed-out' | 'signing-in' | 'signed-in' | 'unavailable'

export type AccountError = {
  code: string
  detail?: string
}

export type AccountWallet = {
  currency: string
  balance: string
}

export type AccountProfile = {
  id: string | null
  name: string | null
  contact: string | null
  avatarUrl: string | null
}

export type AccountBalance = {
  normal: AccountWallet[]
  bonus: AccountWallet[]
}

export type AccountPublicState = {
  available: boolean
  status: AccountStatus
  profile: AccountProfile | null
  balance: AccountBalance | null
  profileError: AccountError | null
  balanceError: AccountError | null
  error: AccountError | null
  links: {
    account: string
    usage: string
    topUp: string
  }
}

type AccountStore = Omit<AccountPublicState, 'status'> & {
  status: AccountStatus
  /** 仅保存在桌面端主进程与渲染进程内存中，用于组装 API 鉴权头 */
  token: string | null
  loaded: boolean
}

const UNAVAILABLE_STATE: AccountPublicState = {
  available: false,
  status: 'unavailable',
  profile: null,
  balance: null,
  profileError: null,
  balanceError: null,
  error: null,
  links: { account: '', usage: '', topUp: '' },
}

export const useAccount = create<AccountStore>(() => ({
  ...UNAVAILABLE_STATE,
  status: 'signed-out',
  token: null,
  loaded: false,
}))

const desktopAccount = () => {
  if (typeof window === 'undefined') {
    return undefined
  }
  const api = window.deepseekDesktop?.account
  if (!api || typeof api.getState !== 'function') {
    return undefined
  }
  return api
}

export const hasDesktopAccount = () => Boolean(desktopAccount())

let initialStateLoaded = false
let stateSequence = 0

const toPublicState = (raw: DesktopAccountState): AccountPublicState => ({
  available: raw.available !== false,
  status:
    raw.status === 'signed-in' || raw.status === 'signing-in' ? raw.status : 'signed-out',
  profile: raw.profile ?? null,
  balance: raw.balance ?? null,
  profileError: raw.profileError ?? null,
  balanceError: raw.balanceError ?? null,
  error: raw.error ?? null,
  links: raw.links ?? UNAVAILABLE_STATE.links,
})

const applyMainState = async (raw: DesktopAccountState | null | undefined) => {
  if (!raw) {
    return
  }
  const sequence = ++stateSequence
  const api = desktopAccount()
  if (!api) {
    useAccount.setState({ ...UNAVAILABLE_STATE, token: null, loaded: true })
    return
  }
  const next = toPublicState(raw)
  let nextToken: string | null = null
  if (next.status === 'signed-in') {
    const token = await api.getToken().catch(() => null)
    if (sequence !== stateSequence) {
      return
    }
    nextToken = typeof token === 'string' ? token : null
  }
  useAccount.setState({ ...next, token: nextToken, loaded: true })
}

/** 在桌面端订阅主进程账号状态；浏览器中保持不可用。只初始化一次。 */
export const initAccount = async (): Promise<void> => {
  if (initialStateLoaded) {
    return
  }
  initialStateLoaded = true
  const api = desktopAccount()
  if (!api) {
    useAccount.setState({ ...UNAVAILABLE_STATE, token: null, loaded: true })
    return
  }
  api.onState((state) => {
    void applyMainState(state)
  })
  try {
    await applyMainState(await api.getState())
  } catch (error) {
    useAccount.setState({
      ...UNAVAILABLE_STATE,
      available: true,
      status: 'signed-out',
      error: {
        code: 'failed',
        detail: error instanceof Error ? error.message : undefined,
      },
      token: null,
      loaded: true,
    })
  }
}

const currentLocale = () => useSettings.getState().locale

const setActionError = (error: unknown) => {
  useAccount.setState({
    error: {
      code: 'failed',
      detail: error instanceof Error ? error.message : undefined,
    },
  })
}

export const signInAccount = async (): Promise<void> => {
  const api = desktopAccount()
  if (!api) {
    return
  }
  try {
    await applyMainState(await api.signIn(currentLocale()))
  } catch (error) {
    setActionError(error)
  }
}

export const cancelSignInAccount = async (): Promise<void> => {
  const api = desktopAccount()
  if (!api) {
    return
  }
  try {
    await applyMainState(await api.cancelSignIn())
  } catch (error) {
    setActionError(error)
  }
}

export const signOutAccount = async (): Promise<void> => {
  const api = desktopAccount()
  if (!api) {
    return
  }
  try {
    await applyMainState(await api.signOut(currentLocale()))
  } catch (error) {
    setActionError(error)
  }
}

export const refreshAccount = async (): Promise<void> => {
  const api = desktopAccount()
  if (!api) {
    return
  }
  try {
    await applyMainState(await api.refresh(currentLocale()))
  } catch (error) {
    setActionError(error)
  }
}
