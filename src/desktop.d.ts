/** Exposed by desktop/preload.cjs when running inside the Electron shell. */
interface Window {
  deepseekDesktop?: {
    platform: string
    onAction: (callback: (action: 'new-chat' | 'open-settings' | 'about') => void) => () => void
    openExternal: (url: string) => Promise<boolean>
    account: {
      getState: () => Promise<DesktopAccountState>
      getToken: () => Promise<string | null>
      signIn: (locale: string) => Promise<DesktopAccountState>
      signOut: (locale: string) => Promise<DesktopAccountState>
      refresh: (locale: string) => Promise<DesktopAccountState>
      cancelSignIn: () => Promise<DesktopAccountState>
      onState: (callback: (state: DesktopAccountState) => void) => () => void
    }
  }
}

interface DesktopAccountError {
  code: string
  detail?: string
}

interface DesktopAccountWallet {
  currency: string
  balance: string
}

interface DesktopAccountState {
  available: boolean
  status: 'signed-out' | 'signing-in' | 'signed-in'
  profile: {
    id: string | null
    name: string | null
    contact: string | null
    avatarUrl: string | null
  } | null
  balance: {
    normal: DesktopAccountWallet[]
    bonus: DesktopAccountWallet[]
  } | null
  profileError: DesktopAccountError | null
  balanceError: DesktopAccountError | null
  error: DesktopAccountError | null
  links: {
    account: string
    usage: string
    topUp: string
  }
}
