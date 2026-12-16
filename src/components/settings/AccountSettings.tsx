import { useState } from 'react'
import { useTranslate } from '../../i18n/index.js'
import { useSettings } from '../../services/settings.js'
import {
  cancelSignInAccount,
  refreshAccount,
  signInAccount,
  signOutAccount,
  useAccount,
  type AccountError,
  type AccountWallet,
} from '../../services/account.js'
import { Button } from '../base/Button.js'
import { IconLinkOutline14, IconRefreshOutline16, IconUserOutline16 } from '../base/icons.js'
import styles from './AccountSettings.module.css'

const formatMoney = (wallet: AccountWallet, locale: string): string => {
  const numeric = Number(wallet.balance)
  if (!Number.isFinite(numeric)) {
    return `${wallet.balance} ${wallet.currency}`
  }
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: wallet.currency || 'CNY',
      currencyDisplay: 'narrowSymbol',
    }).format(numeric)
  } catch {
    return `${wallet.balance} ${wallet.currency}`
  }
}

const sumWallets = (wallets: AccountWallet[], locale: string): string => {
  if (wallets.length === 0) {
    return '—'
  }
  return wallets.map((wallet) => formatMoney(wallet, locale)).join(' / ')
}

const describeError = (error: AccountError | null, t: ReturnType<typeof useTranslate>) => {
  if (!error) {
    return null
  }
  switch (error.code) {
    case 'timeout':
      return t('accountSignInTimeout')
    case 'expired':
      return t('accountSessionExpired')
    case 'network':
      return t('accountNetworkError')
    default:
      return t('accountActionFailed')
  }
}

const openUrl = (url: string) => {
  if (url) {
    void window.deepseekDesktop?.openExternal(url)
  }
}

export const AccountSettings = () => {
  const t = useTranslate()
  const locale = useSettings((state) => state.locale)
  const account = useAccount()
  const [refreshing, setRefreshing] = useState(false)
  const actionError = describeError(account.error, t)

  const refresh = async () => {
    if (refreshing) {
      return
    }
    setRefreshing(true)
    try {
      await refreshAccount()
    } finally {
      setRefreshing(false)
    }
  }

  if (!account.available) {
    return (
      <div className={styles.root}>
        <div className={styles.emptyState}>
          <div className={styles.emptyIcon}>
            <IconUserOutline16 />
          </div>
          <div className={styles.emptyTitle}>{t('accountUnavailable')}</div>
          <p className={styles.description}>{t('accountUnavailableDescription')}</p>
        </div>
      </div>
    )
  }

  if (account.status === 'signing-in') {
    return (
      <div className={styles.root}>
        <div className={styles.statePanel}>
          <div className={styles.bigIcon}>
            <span className={styles.spinner} aria-hidden />
          </div>
          <div className={styles.stateTitle}>{t('accountSigningIn')}</div>
          <p className={styles.description}>{t('accountSigningInDescription')}</p>
          {actionError ? <div className={styles.error}>{actionError}</div> : null}
          <Button
            variant="outlined"
            size="m"
            className={styles.stateButton}
            onClick={() => void cancelSignInAccount()}
          >
            {t('accountCancelSignIn')}
          </Button>
        </div>
      </div>
    )
  }

  if (account.status !== 'signed-in') {
    return (
      <div className={styles.root}>
        <div className={styles.statePanel}>
          <div className={styles.emptyIcon}>
            <IconUserOutline16 />
          </div>
          <div className={styles.stateTitle}>{t('accountTitle')}</div>
          <p className={styles.description}>{t('accountSignInDescription')}</p>
          <Button
            variant="primary"
            size="m"
            className={styles.stateButton}
            onClick={() => void signInAccount()}
          >
            {t('accountSignIn')}
          </Button>
          <p className={styles.hint}>{t('accountUseApiKeyHint')}</p>
          {actionError ? (
            <div className={styles.error} role="alert">
              {actionError}
            </div>
          ) : null}
        </div>
      </div>
    )
  }

  const profile = account.profile
  const displayName = profile?.name || t('accountDefaultName')
  const avatarLetter = displayName.trim().slice(0, 1).toUpperCase()
  const normal = account.balance?.normal ?? []
  const bonus = account.balance?.bonus ?? []

  return (
    <div className={styles.root}>
      <div className={styles.heading}>{t('accountTitle')}</div>

      <section className={styles.profileCard} aria-label={t('accountTitle')}>
        <div className={styles.avatar}>
          <span className={styles.avatarFallback}>{avatarLetter}</span>
          {profile?.avatarUrl ? (
            <img
              className={styles.avatarImage}
              src={profile.avatarUrl}
              alt=""
              referrerPolicy="no-referrer"
              onError={(event) => {
                event.currentTarget.style.display = 'none'
              }}
            />
          ) : null}
        </div>
        <div className={styles.profileText}>
          <div className={styles.profileName}>{profile ? displayName : '…'}</div>
          <div className={styles.profileContact}>
            {profile ? profile.contact || t('accountNoContact') : '…'}
          </div>
        </div>
        <button
          type="button"
          className={styles.moreButton}
          onClick={() => openUrl(account.links.account)}
        >
          {t('accountMore')}
          <IconLinkOutline14 />
        </button>
      </section>

      {account.profileError ? (
        <div className={styles.inlineError} role="alert">
          {t('accountProfileLoadFailed')}：{describeError(account.profileError, t)}
        </div>
      ) : null}

      <section className={styles.balanceCard} aria-label={t('accountBalance')}>
        <div className={styles.balanceHeader}>
          <span className={styles.balanceLabel}>{t('accountBalance')}</span>
          <button
            type="button"
            className={styles.refreshButton}
            aria-label={t('accountRefresh')}
            title={t('accountRefresh')}
            disabled={refreshing}
            onClick={() => void refresh()}
          >
            <IconRefreshOutline16 />
          </button>
        </div>
        <div className={styles.balanceAmount}>
          {account.balance ? sumWallets(normal, locale) : '…'}
        </div>
        {bonus.length > 0 ? (
          <div className={styles.bonusRow}>
            <span className={styles.bonusLabel}>{t('accountBonusBalance')}</span>
            <span className={styles.bonusAmount}>{sumWallets(bonus, locale)}</span>
          </div>
        ) : null}
        {account.balanceError ? (
          <div className={styles.error} role="alert">
            {t('accountBalanceLoadFailed')}：{describeError(account.balanceError, t)}
          </div>
        ) : null}
        <div className={styles.balanceActions}>
          <Button
            variant="outlined"
            size="m"
            className={styles.actionButton}
            onClick={() => openUrl(account.links.usage)}
          >
            {t('accountUsage')}
          </Button>
          <Button
            variant="primary"
            size="m"
            className={styles.actionButton}
            onClick={() => openUrl(account.links.topUp)}
          >
            {t('accountTopUp')}
          </Button>
        </div>
      </section>

      {actionError ? (
        <div className={styles.inlineError} role="alert">
          {actionError}
        </div>
      ) : null}

      <div className={styles.footer}>
        <Button
          variant="outlined"
          size="m"
          className={styles.signOutButton}
          onClick={() => void signOutAccount()}
        >
          {t('accountSignOut')}
        </Button>
      </div>
    </div>
  )
}
