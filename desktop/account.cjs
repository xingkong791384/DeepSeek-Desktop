const { app, BrowserWindow, ipcMain, safeStorage, shell } = require('electron')
const crypto = require('node:crypto')
const fs = require('node:fs')
const http = require('node:http')
const os = require('node:os')
const path = require('node:path')

const PLATFORM_ORIGIN =
  (!app.isPackaged && process.env.DS_ACCOUNT_ORIGIN) || 'https://platform.deepseek.com'
const PLATFORM_ORIGIN_URL = new URL(PLATFORM_ORIGIN).origin
const REQUEST_TIMEOUT_MS = 30_000
const LOGIN_TIMEOUT_MS = 10 * 60 * 1000

class AccountError extends Error {
  constructor(code, detail, status) {
    super(detail || code)
    this.code = code
    this.detail = detail || undefined
    this.status = status
  }
}

const toPublicError = (error) =>
  error instanceof AccountError
    ? { code: error.code, detail: error.detail }
    : { code: 'failed', detail: error instanceof Error ? error.message : undefined }

const emptyState = () => ({
  available: true,
  status: 'signed-out',
  profile: null,
  balance: null,
  profileError: null,
  balanceError: null,
  error: null,
  links: {
    account: `${PLATFORM_ORIGIN_URL}/`,
    usage: `${PLATFORM_ORIGIN_URL}/usage`,
    topUp: `${PLATFORM_ORIGIN_URL}/top_up`,
  },
})

let state = emptyState()
let token = null
let pendingSignIn = null
let loadSequence = 0

const credentialFile = () => path.join(app.getPath('userData'), 'account.json')
const deviceFile = () => path.join(app.getPath('userData'), 'device-id.txt')

const broadcast = () => {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) {
      win.webContents.send('account:state', getState())
    }
  }
}

const getState = () => ({
  ...state,
  profile: state.profile ? { ...state.profile } : null,
  balance: state.balance
    ? { normal: [...state.balance.normal], bonus: [...state.balance.bonus] }
    : null,
  links: { ...state.links },
})

const setState = (next) => {
  state = next
  broadcast()
}

const saveToken = (nextToken) => {
  const file = credentialFile()
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const payload = safeStorage.isEncryptionAvailable()
    ? { version: 1, kind: 'encrypted', token: safeStorage.encryptString(nextToken).toString('base64') }
    : { version: 1, kind: 'plain', token: Buffer.from(nextToken, 'utf8').toString('base64') }
  fs.writeFileSync(file, JSON.stringify(payload), { mode: 0o600 })
}

const readToken = () => {
  try {
    const payload = JSON.parse(fs.readFileSync(credentialFile(), 'utf8'))
    if (payload?.version !== 1 || typeof payload.token !== 'string') {
      return null
    }
    if (payload.kind === 'encrypted') {
      return safeStorage.decryptString(Buffer.from(payload.token, 'base64'))
    }
    if (payload.kind === 'plain') {
      return Buffer.from(payload.token, 'base64').toString('utf8')
    }
    return null
  } catch {
    return null
  }
}

const clearStoredToken = () => {
  try {
    fs.rmSync(credentialFile(), { force: true })
  } catch {
    // Ignore a missing or locked file. The in-memory session is still cleared.
  }
}

const getDeviceId = () => {
  try {
    const existing = fs.readFileSync(deviceFile(), 'utf8').trim()
    if (/^[0-9a-f-]{20,}$/i.test(existing)) {
      return existing
    }
  } catch {
    // Create one below.
  }
  const id = crypto.randomUUID()
  fs.mkdirSync(path.dirname(deviceFile()), { recursive: true })
  fs.writeFileSync(deviceFile(), id, { mode: 0o600 })
  return id
}

const wireLocale = (locale) =>
  String(locale || '').toLowerCase().startsWith('zh') ? 'zh_CN' : 'en_US'

const clientHeaders = (locale) => ({
  'x-client-bundle-id': '',
  'x-client-platform': process.platform === 'darwin' ? 'desktop-mac' : 'desktop-win',
  'x-client-version': app.getVersion(),
  'x-client-locale': wireLocale(locale),
  'x-client-timezone-offset': String(-new Date().getTimezoneOffset() * 60),
})

const platformUrl = (pathname) => {
  const url = new URL(pathname, PLATFORM_ORIGIN_URL)
  if (url.origin !== PLATFORM_ORIGIN_URL) {
    throw new AccountError('failed', 'Invalid account endpoint')
  }
  return url
}

const requestPlatform = async (pathname, options = {}) => {
  const { method = 'GET', body, locale = 'zh-CN', authToken, allowEmpty = false } = options
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  let response
  try {
    response = await fetch(platformUrl(pathname), {
      method,
      headers: {
        ...clientHeaders(locale),
        ...(authToken ? { 'x-dsh-auth-token': authToken } : {}),
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
      redirect: 'error',
    })
  } catch (error) {
    if (error?.name === 'AbortError') {
      throw new AccountError('timeout', 'Account request timed out')
    }
    throw new AccountError('network', error instanceof Error ? error.message : String(error))
  } finally {
    clearTimeout(timeout)
  }

  const text = await response.text().catch(() => '')
  let payload = null
  if (text) {
    try {
      payload = JSON.parse(text)
    } catch {
      payload = null
    }
  }

  if (response.status === 401) {
    throw new AccountError('expired', 'The account session has expired', 401)
  }
  if (!response.ok) {
    const detail =
      payload?.data?.biz_msg || payload?.msg || payload?.error?.message || `HTTP ${response.status}`
    throw new AccountError('failed', String(detail).slice(0, 300), response.status)
  }
  if (allowEmpty && !text) {
    return null
  }
  if (!payload || typeof payload !== 'object') {
    throw new AccountError('failed', 'Invalid account response')
  }
  const envelope = payload
  const bizCode = envelope.data?.biz_code
  const bizMessage = envelope.data?.biz_msg || envelope.msg
  if (envelope.code === 40003 || bizCode === 40003) {
    throw new AccountError('expired', 'The account session has expired', 40003)
  }
  if (envelope.code !== 0 || (bizCode !== undefined && bizCode !== 0)) {
    throw new AccountError('failed', String(bizMessage || envelope.code || 'Account request failed').slice(0, 300))
  }
  return envelope.data?.biz_data ?? null
}

const normalizeWallets = (wallets) =>
  Array.isArray(wallets)
    ? wallets
        .filter((wallet) => wallet && typeof wallet === 'object')
        .map((wallet) => ({
          currency: typeof wallet.currency === 'string' ? wallet.currency : 'CNY',
          balance: String(wallet.balance ?? '0'),
        }))
    : []

const getCurrentUser = async (locale) => {
  const data = await requestPlatform('/auth-api/v0/users/current', { locale, authToken: token })
  const user = data?.user ?? data
  if (!user || typeof user !== 'object') {
    throw new AccountError('failed', 'Invalid account profile')
  }
  const profile = user.id_profile && typeof user.id_profile === 'object' ? user.id_profile : {}
  return {
    id: typeof user.id === 'string' || typeof user.id === 'number' ? String(user.id) : null,
    name: typeof profile.name === 'string' && profile.name ? profile.name : null,
    contact:
      (typeof user.mobile === 'string' && user.mobile) ||
      (typeof user.mobile_number === 'string' && user.mobile_number) ||
      (typeof user.email === 'string' && user.email) ||
      null,
    avatarUrl:
      (typeof profile.picture === 'string' && profile.picture) ||
      (typeof user.picture === 'string' && user.picture) ||
      null,
  }
}

const getBalance = async (locale) => {
  const data = await requestPlatform('/api/v0/users/get_user_summary', {
    locale,
    authToken: token,
  })
  if (!data || typeof data !== 'object') {
    throw new AccountError('failed', 'Invalid account balance')
  }
  return {
    normal: normalizeWallets(data.normal_wallets),
    bonus: normalizeWallets(data.bonus_wallets),
  }
}

const expireSession = (errorCode = 'expired') => {
  token = null
  clearStoredToken()
  setState({ ...emptyState(), error: { code: errorCode } })
}

const refreshAccount = async (locale = 'zh-CN') => {
  if (!token || state.status !== 'signed-in') {
    return getState()
  }
  const sequence = ++loadSequence
  const activeToken = token
  const [profileResult, balanceResult] = await Promise.allSettled([
    getCurrentUser(locale),
    getBalance(locale),
  ])
  if (sequence !== loadSequence || token !== activeToken || state.status !== 'signed-in') {
    return getState()
  }
  const rejected = [profileResult, balanceResult].find((result) => result.status === 'rejected')
  if (
    rejected &&
    rejected.reason instanceof AccountError &&
    rejected.reason.code === 'expired'
  ) {
    expireSession('expired')
    return getState()
  }
  const profile =
    profileResult.status === 'fulfilled' ? profileResult.value : state.profile
  const balance = balanceResult.status === 'fulfilled' ? balanceResult.value : state.balance
  setState({
    ...state,
    status: 'signed-in',
    profile,
    balance,
    profileError:
      profileResult.status === 'rejected' ? toPublicError(profileResult.reason) : null,
    balanceError:
      balanceResult.status === 'rejected' ? toPublicError(balanceResult.reason) : null,
    error: null,
  })
  return getState()
}

const samePlatformUrl = (raw, expectedPath) => {
  try {
    const url = new URL(raw)
    if (url.origin !== PLATFORM_ORIGIN_URL) {
      return null
    }
    if (url.protocol !== 'https:' && PLATFORM_ORIGIN_URL.startsWith('https://')) {
      return null
    }
    if (url.pathname !== expectedPath || url.username || url.password || url.hash) {
      return null
    }
    return url
  } catch {
    return null
  }
}

const htmlPage = (title, description) => `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title><style>
body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#f6f7fb;color:#1d2129;font-family:system-ui,-apple-system,"Segoe UI",sans-serif}
main{width:min(420px,calc(100vw - 48px));padding:32px;border-radius:20px;background:#fff;border:1px solid #e8eaf0;box-shadow:0 16px 48px rgba(30,50,100,.08);text-align:center}
h1{margin:0 0 10px;font-size:20px}p{margin:0;color:#5c6370;line-height:1.6;font-size:14px}
</style></head><body><main><h1>${title}</h1><p>${description}</p></main></body></html>`

const sendHtml = (response, status, title, description) => {
  if (response.writableEnded) {
    return
  }
  response.writeHead(status, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'",
  })
  response.end(htmlPage(title, description))
}

const finishSignIn = (attempt, nextState) => {
  if (attempt.settled) {
    return
  }
  attempt.settled = true
  clearTimeout(attempt.timer)
  if (attempt.server) {
    attempt.server.close()
    attempt.server = null
  }
  if (pendingSignIn === attempt) {
    pendingSignIn = null
  }
  if (nextState) {
    setState(nextState)
  }
  attempt.resolve(getState())
}

const cancelSignIn = (attempt) => {
  if (attempt && !attempt.settled) {
    finishSignIn(attempt, { ...emptyState() })
  }
  return getState()
}

const startCallbackServer = (attempt) =>
  new Promise((resolve, reject) => {
    const server = http.createServer((request, response) => {
      void handleCallback(attempt, request, response)
    })
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      attempt.server = server
      const address = server.address()
      if (!address || typeof address === 'string') {
        reject(new AccountError('failed', 'Could not start sign-in callback server'))
        return
      }
      resolve(address.port)
    })
  })

const handleCallback = async (attempt, request, response) => {
  if (attempt.settled || attempt.exchanging) {
    sendHtml(response, 409, '登录处理中', '请回到 DeepSeek 桌面版查看登录状态。')
    return
  }
  if (request.method !== 'GET') {
    sendHtml(response, 405, '不支持的请求', '请关闭此页面并重新发起登录。')
    return
  }
  let url
  try {
    url = new URL(request.url || '/', 'http://127.0.0.1')
  } catch {
    sendHtml(response, 400, '链接无效', '请关闭此页面并重新发起登录。')
    return
  }
  if (url.pathname !== '/oauth/callback') {
    sendHtml(response, 404, '页面不存在', '请关闭此页面并重新发起登录。')
    return
  }
  if (url.searchParams.get('state') !== attempt.state) {
    sendHtml(response, 400, '登录状态校验失败', '请关闭此页面，并在 DeepSeek 桌面版中重新发起登录。')
    return
  }
  const error = url.searchParams.get('error')
  if (error) {
    sendHtml(response, 400, '登录未完成', '请回到 DeepSeek 桌面版重新尝试登录。')
    finishSignIn(attempt, {
      ...emptyState(),
      error: { code: 'failed', detail: 'Sign-in was cancelled in the browser.' },
    })
    return
  }
  const code = url.searchParams.get('code')
  if (!code) {
    sendHtml(response, 400, '登录参数缺失', '请回到 DeepSeek 桌面版重新尝试登录。')
    return
  }
  attempt.exchanging = true
  try {
    const data = await requestPlatform('/auth-api/v0/dsh/auth_exchange', {
      method: 'POST',
      locale: attempt.locale,
      body: {
        code,
        code_verifier: attempt.verifier,
        redirect_uri: attempt.redirectUri,
        device_id: getDeviceId(),
        device_model: `${process.platform}-${process.arch}`,
        os_version: `${os.platform()} ${os.release()}`,
      },
    })
    const nextToken = data?.token
    if (typeof nextToken !== 'string' || !nextToken) {
      throw new AccountError('failed', 'The login response did not contain a token')
    }
    if (attempt.settled) {
      sendHtml(response, 400, '登录已取消', '请回到 DeepSeek 桌面版重新发起登录。')
      return
    }
    token = nextToken
    saveToken(nextToken)
    setState({
      ...emptyState(),
      status: 'signed-in',
    })
    attempt.exchangeDone = true
    const authorizedUrl = samePlatformUrl(data.authorized_url, '/dsh/authorized')
    if (authorizedUrl) {
      authorizedUrl.searchParams.set('login_source', 'desktop')
      response.writeHead(302, {
        Location: authorizedUrl.toString(),
        'Cache-Control': 'no-store',
      })
      response.end()
    } else {
      sendHtml(response, 200, '登录成功', '请回到 DeepSeek 桌面版继续使用。')
    }
    await refreshAccount(attempt.locale)
    finishSignIn(attempt)
  } catch (error) {
    sendHtml(
      response,
      400,
      '登录未完成',
      '请回到 DeepSeek 桌面版重试。如果问题持续出现，请检查网络连接。'
    )
    finishSignIn(attempt, { ...emptyState(), error: toPublicError(error) })
  }
}

const startSignIn = async (attempt) => {
  try {
    const port = await startCallbackServer(attempt)
    attempt.timer = setTimeout(() => {
      finishSignIn(attempt, {
        ...emptyState(),
        error: { code: 'timeout' },
      })
    }, LOGIN_TIMEOUT_MS)
    attempt.redirectUri = `http://127.0.0.1:${port}/oauth/callback`
    attempt.verifier = crypto.randomBytes(32).toString('base64url')
    attempt.state = crypto.randomBytes(24).toString('base64url')
    const challenge = crypto.createHash('sha256').update(attempt.verifier).digest('base64url')
    const data = await requestPlatform('/auth-api/v0/dsh/auth_init', {
      method: 'POST',
      locale: attempt.locale,
      body: {
        code_challenge: challenge,
        code_challenge_method: 'S256',
        state: attempt.state,
        redirect_uri: attempt.redirectUri,
        locale: wireLocale(attempt.locale),
        login_source: 'desktop',
      },
    })
    const authorizeUrl = samePlatformUrl(data?.authorize_url, '/dsh/authorize')
    if (!authorizeUrl) {
      throw new AccountError('failed', 'The login response contained an invalid authorization URL')
    }
    attempt.authorizeId = data?.authorize_id
    if (attempt.settled) {
      return
    }
    await shell.openExternal(authorizeUrl.toString())
  } catch (error) {
    finishSignIn(attempt, { ...emptyState(), error: toPublicError(error) })
  }
}

const signIn = (locale = 'zh-CN') => {
  if (pendingSignIn) {
    return pendingSignIn.promise
  }
  if (token) {
    return Promise.resolve(getState())
  }
  let resolve
  const promise = new Promise((done) => {
    resolve = done
  })
  const attempt = {
    locale,
    promise,
    resolve,
    settled: false,
    exchanging: false,
    exchangeDone: false,
    server: null,
    timer: null,
    verifier: '',
    state: '',
    redirectUri: '',
  }
  pendingSignIn = attempt
  setState({ ...emptyState(), status: 'signing-in' })
  void startSignIn(attempt)
  return promise
}

const signOut = async (locale = 'zh-CN') => {
  if (pendingSignIn) {
    cancelSignIn(pendingSignIn)
  }
  const activeToken = token
  token = null
  loadSequence += 1
  clearStoredToken()
  setState({ ...emptyState() })
  if (activeToken) {
    try {
      await requestPlatform('/auth-api/v0/users/logout', {
        method: 'POST',
        locale,
        authToken: activeToken,
        allowEmpty: true,
      })
    } catch {
      // The local session is gone even if the network logout fails.
    }
  }
  return getState()
}

const initialize = () => {
  token = readToken()
  if (token) {
    state = { ...emptyState(), status: 'signed-in' }
    void refreshAccount('zh-CN')
  }
}

const registerIpc = () => {
  ipcMain.handle('account:get-state', () => getState())
  ipcMain.handle('account:get-token', () => {
    return state.status === 'signed-in' ? token : null
  })
  ipcMain.handle('account:sign-in', (_event, locale) => signIn(locale))
  ipcMain.handle('account:sign-out', (_event, locale) => signOut(locale))
  ipcMain.handle('account:refresh', (_event, locale) => refreshAccount(locale))
  ipcMain.handle('account:cancel-sign-in', () => {
    if (pendingSignIn) {
      cancelSignIn(pendingSignIn)
    }
    return getState()
  })
}

module.exports = { initialize, registerIpc }
