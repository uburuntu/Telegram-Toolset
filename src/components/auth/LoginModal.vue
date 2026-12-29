<script setup lang="ts">
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  CircleAlert,
  CircleCheck,
  ExternalLink,
  LoaderCircle,
  ShieldCheck,
  UserRound,
  X,
} from '@lucide/vue'
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { resendService } from '@/services/resend/resend-service'
import type { BotApiUser } from '@/services/telegram/bot-api'
import { getBotInfo, isValidTokenFormat } from '@/services/telegram/bot-api'
import { telegramService } from '@/services/telegram/client'
import { useAccountsStore, useUiStore } from '@/stores'
import type { AccountType, SavedAccount, UserInfo } from '@/types'
import { createBotPrincipal, createUserPrincipal, principalsMatch } from '@/utils/principal'

const props = defineProps<{
  requiredType?: 'user' | 'bot' | 'any'
  targetRoute?: string
  replaceAccountId?: string
}>()

const emit = defineEmits<{
  close: []
}>()

const { t } = useI18n()
const router = useRouter()
const accountsStore = useAccountsStore()
const uiStore = useUiStore()
const replacementUserAccount = computed(() => {
  if (!props.replaceAccountId) {
    return null
  }

  const account = accountsStore.accounts.find((entry) => entry.id === props.replaceAccountId)
  return account?.type === 'user' ? account : null
})
const dialogTitle = computed(() =>
  replacementUserAccount.value ? t('auth.logInAgain') : t('auth.addAccount'),
)
const replacementAccountLabel = computed(
  () => replacementUserAccount.value?.firstName || replacementUserAccount.value?.label || '',
)

const dialogTitleId = 'login-modal-title'
const apiIdInputId = 'login-modal-api-id'
const apiHashInputId = 'login-modal-api-hash'
const phoneInputId = 'login-modal-phone'
const codeInputId = 'login-modal-code'
const passwordInputId = 'login-modal-password'
const passwordHintId = 'login-modal-password-hint'
const botTokenInputId = 'login-modal-bot-token'
const credentialsErrorId = 'login-modal-credentials-error'
const phoneErrorId = 'login-modal-phone-error'
const codeErrorId = 'login-modal-code-error'
const passwordErrorId = 'login-modal-password-error'
const botTokenErrorId = 'login-modal-bot-error'

type LoginStep =
  'credentials-choice' | 'credentials' | 'phone' | 'code' | 'password' | 'token' | 'success'
type RecoverableAuthStage = 'code' | 'password'

// State - initialize step based on required type and existing credentials
const activeTab = ref<AccountType>(props.requiredType === 'bot' ? 'bot' : 'user')
const getInitialStep = (): LoginStep => {
  if (props.requiredType === 'bot') return 'token'
  if (replacementUserAccount.value) {
    return accountsStore.apiCredentials ? 'phone' : 'credentials'
  }
  // If we have stored API credentials, show choice screen
  if (accountsStore.apiCredentials) return 'credentials-choice'
  return 'credentials'
}
const step = ref<LoginStep>(getInitialStep())
const pendingSubmissionStep = ref<LoginStep | null>(null)
const availableAuthInputStage = ref<RecoverableAuthStage | null>(null)
const error = ref('')
const successKey = ref<'auth.success' | 'auth.reloginSuccess'>('auth.success')
let successCloseTimer: ReturnType<typeof setTimeout> | null = null
const dialogRef = ref<HTMLDialogElement | null>(null)
const savedCredentialsRef = ref<HTMLButtonElement | null>(null)
const invalidCredential = ref<'apiId' | 'apiHash' | null>(null)
const closeButtonRef = ref<HTMLButtonElement | null>(null)
const apiIdInputRef = ref<HTMLInputElement | null>(null)
const apiHashInputRef = ref<HTMLInputElement | null>(null)
const phoneInputRef = ref<HTMLInputElement | null>(null)
const codeInputRef = ref<HTMLInputElement | null>(null)
const passwordInputRef = ref<HTMLInputElement | null>(null)
const botTokenInputRef = ref<HTMLInputElement | null>(null)
let previousFocusedElement: HTMLElement | null = null
let isModalActive = true

// User account fields
const apiId = ref('')
const apiHash = ref('')
const phone = ref('')
const code = ref('')
const password = ref('')
const passwordHint = ref<string | undefined>(undefined)

// Bot fields
const botToken = ref('')
const botInfo = ref<BotApiUser | null>(null)
const isValidatingToken = ref(false)
const tokenValidated = ref(false)
// Bot tokens must validate successfully; there is no soft "validation warning" fallback.
const existingBotAccount = ref<SavedAccount | null>(null)
const userAuthPromise = ref<Promise<UserInfo> | null>(null)
let userAuthAttemptId = 0
let botValidationRequestId = 0
let accountPersistencePromise: Promise<unknown> | null = null
let closePromise: Promise<void> | null = null
let userSessionTransitionGeneration: number | null = null

function seedReplacementUserFields(): void {
  if (activeTab.value !== 'user' || !replacementUserAccount.value) {
    return
  }

  phone.value = replacementUserAccount.value.phone || ''

  if (accountsStore.apiCredentials) {
    apiId.value = String(accountsStore.apiCredentials.apiId)
    apiHash.value = accountsStore.apiCredentials.apiHash
  }
}

seedReplacementUserFields()

// Computed
const canSwitchTabs = computed(() => {
  if (props.requiredType && props.requiredType !== 'any') {
    return false
  }

  return (
    step.value === 'credentials-choice' ||
    step.value === 'credentials' ||
    step.value === 'phone' ||
    step.value === 'token'
  )
})
const isBusy = computed(() => pendingSubmissionStep.value !== null)
const isCodePromptReady = computed(() => availableAuthInputStage.value === 'code')
const isPasswordPromptReady = computed(() => availableAuthInputStage.value === 'password')
const canGoBack = computed(
  () =>
    (step.value === 'credentials' && accountsStore.apiCredentials) ||
    step.value === 'phone' ||
    step.value === 'code' ||
    step.value === 'password',
)
const submitDisabled = computed(
  () =>
    isBusy.value ||
    (step.value === 'code' && !isCodePromptReady.value) ||
    (step.value === 'password' && !isPasswordPromptReady.value) ||
    (step.value === 'token' && !tokenValidated.value),
)
const submitLabel = computed(() => {
  switch (step.value) {
    case 'phone':
      return t(isBusy.value ? 'auth.phone.sending' : 'auth.phone.sendCode')
    case 'code':
      return t(isBusy.value ? 'auth.code.verifying' : 'auth.code.verify')
    case 'password':
      return t(isBusy.value ? 'auth.password.signingIn' : 'auth.password.signIn')
    case 'token':
      if (isValidatingToken.value) return t('auth.bot.validating')
      if (isBusy.value) return t(existingBotAccount.value ? 'auth.bot.updating' : 'accounts.adding')
      if (botToken.value && !tokenValidated.value) return t('accounts.enterValidToken')
      return t(existingBotAccount.value ? 'auth.bot.update' : 'auth.bot.addBot')
    default:
      return t('accounts.continue')
  }
})

async function submitStep(): Promise<void> {
  // Ignore repeated Enter presses during an in-flight request.
  if (submitDisabled.value) return

  switch (step.value) {
    case 'credentials':
      return handleCredentialsSubmit()
    case 'phone':
      return handlePhoneSubmit()
    case 'code':
      return handleCodeSubmit()
    case 'password':
      return handlePasswordSubmit()
    case 'token':
      return handleBotTokenSubmit()
  }
}

const currentErrorId = computed(() => {
  switch (step.value) {
    case 'credentials':
      return credentialsErrorId
    case 'phone':
      return phoneErrorId
    case 'code':
      return codeErrorId
    case 'password':
      return passwordErrorId
    case 'token':
      return botTokenErrorId
    default:
      return undefined
  }
})

// Watch tab changes
watch(activeTab, () => {
  resetForm()
})
watch(
  [activeTab, step, isBusy],
  () => {
    // Disabled controls lose focus. Keep Escape usable, then return to the field on retry.
    if (isBusy.value) dialogRef.value?.focus()
    else focusPrimaryControl()
  },
  { flush: 'post' },
)

function resetForm(): void {
  invalidateUserAuth()
  invalidateBotTokenValidation()
  if (activeTab.value === 'user') {
    step.value = getInitialStep()
  } else {
    step.value = 'token'
  }
  pendingSubmissionStep.value = null
  availableAuthInputStage.value = null
  error.value = ''
  invalidCredential.value = null
  apiId.value = ''
  apiHash.value = ''
  phone.value = ''
  code.value = ''
  password.value = ''
  passwordHint.value = undefined
  botToken.value = ''
  botInfo.value = null
  tokenValidated.value = false
  existingBotAccount.value = null
  seedReplacementUserFields()
}

function getErrorMessage(authError: unknown, fallbackKey: string): string {
  if (authError && typeof authError === 'object') {
    const candidate = authError as { message?: string; errorMessage?: string }
    return candidate.message || candidate.errorMessage || t(fallbackKey)
  }

  return t(fallbackKey)
}

function invalidateUserAuth(): void {
  userAuthAttemptId += 1
  userAuthPromise.value = null
  availableAuthInputStage.value = null
}

function invalidateBotTokenValidation(): void {
  botValidationRequestId += 1
  isValidatingToken.value = false
}

function beginUserSessionTransition(): void {
  if (userSessionTransitionGeneration === null) {
    userSessionTransitionGeneration = telegramService.beginActiveAccountTransition()
  }
}

function completeUserSessionTransition(): void {
  if (userSessionTransitionGeneration === null) {
    return
  }

  telegramService.completeActiveAccountTransition(userSessionTransitionGeneration)
  userSessionTransitionGeneration = null
}

function trackAccountPersistence<T>(persistence: Promise<T>): Promise<T> {
  const trackedPersistence = persistence.finally(() => {
    if (accountPersistencePromise === trackedPersistence) {
      accountPersistencePromise = null
    }
  })
  accountPersistencePromise = trackedPersistence
  return trackedPersistence
}

function fieldAttributes(credential?: 'apiId' | 'apiHash', hint?: string) {
  const invalid = error.value && (!credential || invalidCredential.value === credential)
  const errorId = invalid ? currentErrorId.value : undefined
  return {
    'aria-invalid': invalid ? 'true' : undefined,
    'aria-describedby': [hint, errorId].filter(Boolean).join(' ') || undefined,
    'aria-errormessage': errorId,
  } as const
}

function getFocusableElements(): HTMLElement[] {
  if (!dialogRef.value) {
    return []
  }

  return Array.from(
    dialogRef.value.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    ),
  )
}

function getPrimaryFocusTarget(): HTMLElement | null {
  if (step.value === 'success') {
    return closeButtonRef.value ?? dialogRef.value
  }

  if (activeTab.value === 'bot' && step.value === 'token') {
    return botTokenInputRef.value ?? closeButtonRef.value ?? dialogRef.value
  }

  switch (step.value) {
    case 'credentials-choice':
      return savedCredentialsRef.value
    case 'credentials':
      return invalidCredential.value === 'apiHash' ? apiHashInputRef.value : apiIdInputRef.value
    case 'phone':
      return phoneInputRef.value ?? closeButtonRef.value ?? dialogRef.value
    case 'code':
      return codeInputRef.value ?? closeButtonRef.value ?? dialogRef.value
    case 'password':
      return passwordInputRef.value ?? closeButtonRef.value ?? dialogRef.value
    default:
      return closeButtonRef.value ?? dialogRef.value
  }
}

function focusPrimaryControl(): void {
  getPrimaryFocusTarget()?.focus()
}

function handleDialogKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') {
    event.preventDefault()
    void handleClose()
    return
  }

  if (event.key !== 'Tab') {
    return
  }

  const focusableElements = getFocusableElements()

  if (focusableElements.length === 0) {
    event.preventDefault()
    dialogRef.value?.focus()
    return
  }

  const firstElement = focusableElements[0]
  const lastElement = focusableElements[focusableElements.length - 1]
  const focusedElement =
    document.activeElement instanceof HTMLElement &&
    focusableElements.includes(document.activeElement)
      ? document.activeElement
      : event.target instanceof HTMLElement
        ? event.target
        : null

  if (event.shiftKey && focusedElement === firstElement) {
    event.preventDefault()
    lastElement?.focus()
    return
  }

  if (!event.shiftKey && focusedElement === lastElement) {
    event.preventDefault()
    firstElement?.focus()
  }
}

function restartUserAuthFlow(): void {
  invalidateUserAuth()
  pendingSubmissionStep.value = null
  error.value = ''
  code.value = ''
  password.value = ''
  passwordHint.value = undefined
  step.value = 'phone'

  // Guard keeps partial test/mock services safe; the method exists on the real service type.
  if (typeof telegramService.resetForNewUserLogin === 'function') {
    telegramService.resetForNewUserLogin().catch(() => {
      // Ignore best-effort cleanup.
    })
  }
}

function handleRecoverableAuthError(authError: unknown, stage: RecoverableAuthStage): void {
  error.value = getErrorMessage(
    authError,
    stage === 'password' ? 'auth.errors.incorrectPassword' : 'auth.errors.verifyCodeFailed',
  )
  pendingSubmissionStep.value = null
  availableAuthInputStage.value = null

  if (stage === 'password') {
    password.value = ''
    step.value = 'password'
    return
  }

  code.value = ''
  step.value = 'code'
}

/**
 * Commit the in-form candidate API credentials to shared storage. Called only after Telegram has
 * accepted them, and skipped when the active session already uses the same credentials (e.g. the
 * saved-credentials path). Replacing shared credentials is a discrete, rollback-safe operation
 * owned by the account store.
 */
async function commitCandidateCredentials(): Promise<void> {
  const parsedApiId = parseInt(apiId.value, 10)
  if (Number.isNaN(parsedApiId) || parsedApiId <= 0 || apiHash.value.length < 10) {
    return
  }

  const current = accountsStore.apiCredentials
  if (current && current.apiId === parsedApiId && current.apiHash === apiHash.value) {
    return
  }

  await accountsStore.setApiCredentials({ apiId: parsedApiId, apiHash: apiHash.value })
}

async function persistUserAuth(
  user: UserInfo,
  submittedPhone: string,
): Promise<{
  accountId: string
  successMessageKey: 'auth.reloginSuccess' | 'auth.success'
}> {
  const sessionString = telegramService.getSessionString()
  const authenticatedPhone = user.phone || submittedPhone
  const authenticatedPrincipal = createUserPrincipal(user.id)
  const replacementAccount = replacementUserAccount.value
  const defaultLabel = `User ${submittedPhone.slice(-4)}`

  // Degenerate: Telegram returned no usable identity. Preserve pre-principal behavior instead of
  // fabricating a bogus principal or spawning duplicate accounts on re-login.
  if (!authenticatedPrincipal) {
    if (replacementAccount) {
      await accountsStore.updateAccount(replacementAccount.id, {
        label: user.firstName || replacementAccount.label || defaultLabel,
        firstName: user.firstName || replacementAccount.firstName,
        username: user.username,
        phone: replacementAccount.phone || authenticatedPhone,
        sessionString,
      })
      return { accountId: replacementAccount.id, successMessageKey: 'auth.reloginSuccess' }
    }

    const created = await accountsStore.addAccount({
      type: 'user',
      label: user.firstName || defaultLabel,
      firstName: user.firstName,
      username: user.username,
      phone: authenticatedPhone,
      sessionString,
    })
    return { accountId: created.id, successMessageKey: 'auth.success' }
  }

  const existingByPrincipal = accountsStore.findUserAccountByPrincipal(authenticatedPrincipal)

  // Re-login into a specific account is only allowed to update that account when it is (or can
  // become, via first-time backfill) the authenticated Telegram identity. A mismatch must never
  // rebind an existing account and its owned data to a different identity.
  if (
    replacementAccount &&
    (!existingByPrincipal || existingByPrincipal.id === replacementAccount.id) &&
    (!replacementAccount.principal ||
      principalsMatch(replacementAccount.principal, authenticatedPrincipal))
  ) {
    await accountsStore.updateAccount(replacementAccount.id, {
      label: user.firstName || replacementAccount.label || defaultLabel,
      firstName: user.firstName || replacementAccount.firstName,
      username: user.username,
      phone: replacementAccount.phone || authenticatedPhone,
      sessionString,
      principal: authenticatedPrincipal,
    })
    return { accountId: replacementAccount.id, successMessageKey: 'auth.reloginSuccess' }
  }

  // Otherwise resolve to the account that actually owns the authenticated identity. Reusing the
  // existing account (instead of creating a duplicate) keeps one local record per principal.
  if (existingByPrincipal) {
    await accountsStore.updateAccount(existingByPrincipal.id, {
      label: user.firstName || existingByPrincipal.label || defaultLabel,
      firstName: user.firstName || existingByPrincipal.firstName,
      username: user.username,
      phone: existingByPrincipal.phone || authenticatedPhone,
      sessionString,
      principal: authenticatedPrincipal,
    })
    return { accountId: existingByPrincipal.id, successMessageKey: 'auth.reloginSuccess' }
  }

  const newAccount = await accountsStore.addAccount({
    type: 'user',
    label: user.firstName || defaultLabel,
    firstName: user.firstName,
    username: user.username,
    phone: authenticatedPhone,
    sessionString,
    principal: authenticatedPrincipal,
  })
  return { accountId: newAccount.id, successMessageKey: 'auth.success' }
}

async function observeUserAuth(
  pendingAuth: Promise<UserInfo>,
  attemptId: number,
  submittedPhone: string,
): Promise<void> {
  try {
    const user = await pendingAuth
    if (
      !isModalActive ||
      userAuthPromise.value !== pendingAuth ||
      userAuthAttemptId !== attemptId
    ) {
      return
    }

    // Telegram accepted these credentials, so it is now safe to replace the shared credentials.
    await trackAccountPersistence(commitCandidateCredentials())
    if (
      !isModalActive ||
      userAuthPromise.value !== pendingAuth ||
      userAuthAttemptId !== attemptId
    ) {
      return
    }

    const { accountId, successMessageKey } = await trackAccountPersistence(
      persistUserAuth(user, submittedPhone),
    )
    if (
      !isModalActive ||
      userAuthPromise.value !== pendingAuth ||
      userAuthAttemptId !== attemptId
    ) {
      return
    }

    // The interactive login connected via client.start(), so tell the gateway
    // which account now owns the live session before the active-account watcher
    // runs; otherwise it would tear the fresh session down and rebuild it.
    telegramService.markActiveUserSession(accountId)
    accountsStore.markAccountSessionReady(accountId)
    accountsStore.setActiveAccount(accountId)
    pendingSubmissionStep.value = null
    successKey.value = successMessageKey
    step.value = 'success'
    uiStore.showToast('success', t(successMessageKey))

    clearSuccessCloseTimer()
    successCloseTimer = setTimeout(() => void handleClose(), 1000)
    invalidateUserAuth()
  } catch (authError) {
    if (
      !isModalActive ||
      userAuthPromise.value !== pendingAuth ||
      userAuthAttemptId !== attemptId
    ) {
      return
    }

    invalidateUserAuth()
    pendingSubmissionStep.value = null
    error.value = getErrorMessage(authError, 'auth.errors.authenticationFailed')
    step.value = 'phone'
    completeUserSessionTransition()
  }
}

function ensureActiveUserAuth(): boolean {
  if (userAuthPromise.value) {
    return true
  }

  pendingSubmissionStep.value = null
  error.value = t('auth.errors.loginFlowExpired')
  step.value = 'phone'
  return false
}

function clearSuccessCloseTimer(): void {
  if (successCloseTimer !== null) {
    clearTimeout(successCloseTimer)
    successCloseTimer = null
  }
}

onMounted(async () => {
  previousFocusedElement =
    document.activeElement instanceof HTMLElement ? document.activeElement : null
  const dialog = dialogRef.value
  if (dialog?.isConnected && typeof dialog.showModal === 'function') {
    dialog.showModal()
  } else if (dialog) {
    dialog.open = true
  }
  await nextTick()
  focusPrimaryControl()
})

onUnmounted(() => {
  const interrupted = isModalActive && step.value !== 'success'
  isModalActive = false
  invalidateUserAuth()
  invalidateBotTokenValidation()
  clearSuccessCloseTimer()
  if (interrupted) {
    void telegramService.abortCurrentUserAuth().finally(() => {
      completeUserSessionTransition()
    })
  } else {
    completeUserSessionTransition()
  }
  previousFocusedElement?.focus()
})

// Handle bot token input with auto-validation
async function handleTokenInput(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement
  const value = input.value

  // The password input handles visual masking; keep the real value so edits remain valid.
  botToken.value = value
  if (isValidTokenFormat(value)) {
    await validateBotToken(value)
  } else {
    invalidateBotTokenValidation()
    error.value = ''
    tokenValidated.value = false
    botInfo.value = null
    existingBotAccount.value = null
  }
}

// Handle paste event for auto-validation
async function handleTokenPaste(event: ClipboardEvent): Promise<void> {
  const pastedText = event.clipboardData?.getData('text') || ''

  if (isValidTokenFormat(pastedText)) {
    event.preventDefault()
    botToken.value = pastedText
    await validateBotToken(pastedText)
  }
}

async function validateBotToken(token: string): Promise<void> {
  const requestId = ++botValidationRequestId
  isValidatingToken.value = true
  error.value = ''
  tokenValidated.value = false
  botInfo.value = null
  existingBotAccount.value = null

  try {
    const info = await getBotInfo(token)
    if (requestId !== botValidationRequestId || token !== botToken.value) {
      return
    }

    botInfo.value = info
    tokenValidated.value = true

    // Check for duplicate bot
    const existing = accountsStore.findBotByTelegramId(info.id)
    if (existing) {
      existingBotAccount.value = existing
    }
  } catch (e) {
    if (requestId !== botValidationRequestId || token !== botToken.value) {
      return
    }

    const message = e instanceof Error ? e.message : t('auth.validation.botToken')
    // Validation must succeed before adding a bot. No "add without validation" path.
    error.value = message
    tokenValidated.value = false
  } finally {
    if (requestId === botValidationRequestId) {
      isValidatingToken.value = false
    }
  }
}

function useSavedCredentials(): void {
  if (accountsStore.apiCredentials) {
    apiId.value = String(accountsStore.apiCredentials.apiId)
    apiHash.value = accountsStore.apiCredentials.apiHash
    step.value = 'phone'
    if (replacementUserAccount.value?.phone) {
      phone.value = replacementUserAccount.value.phone
    }
  }
}

function handleCredentialsSubmit(): void {
  error.value = ''

  invalidCredential.value = null
  const id = Number(apiId.value)
  if (!/^\d+$/.test(apiId.value) || !Number.isSafeInteger(id) || id <= 0) {
    invalidCredential.value = 'apiId'
    error.value = t('auth.validation.apiId')
    focusPrimaryControl()
    return
  }

  if (apiHash.value.length < 10) {
    invalidCredential.value = 'apiHash'
    error.value = t('auth.validation.apiHash')
    focusPrimaryControl()
    return
  }

  // Candidate credentials stay in the form and are only committed to shared storage after Telegram
  // accepts them. A failed or abandoned login must not replace working shared credentials, so
  // nothing is persisted at this step.
  step.value = 'phone'
}

async function handlePhoneSubmit(): Promise<void> {
  error.value = ''
  const submittedPhone = phone.value
  const submittedApiId = parseInt(apiId.value, 10)
  const submittedApiHash = apiHash.value
  if (!submittedPhone || submittedPhone.length < 5) {
    error.value = t('auth.validation.phone')
    return
  }

  const attemptId = ++userAuthAttemptId
  beginUserSessionTransition()
  pendingSubmissionStep.value = 'phone'
  try {
    await resendService.cancelAndWait()
    if (!isModalActive || attemptId !== userAuthAttemptId) {
      return
    }

    // IMPORTANT: Always start a *fresh* session for a new phone login.
    // Otherwise we can accidentally reuse another account's existing session and appear "already logged in".
    if (typeof telegramService.resetForNewUserLogin === 'function') {
      await telegramService.resetForNewUserLogin()
    } else {
      // Fallback for mocks/older builds
      try {
        await telegramService.disconnect()
      } catch {
        // ignore
      }
      telegramService.restoreSession('')
    }
    if (!isModalActive || attemptId !== userAuthAttemptId) {
      return
    }

    // Initialize the Telegram client (but don't connect yet - client.start() does that).
    await telegramService.initClient(submittedApiId, submittedApiHash)
    if (!isModalActive || attemptId !== userAuthAttemptId) {
      return
    }

    // Start auth flow - client.start() handles connect + sendCode + waitForCode internally
    // We run this in the background and move to code step
    passwordHint.value = undefined
    code.value = ''
    password.value = ''

    const pendingAuth = telegramService.startUserAuth(submittedPhone, {
      onCodeNeeded: () => {
        if (!isModalActive || attemptId !== userAuthAttemptId) return

        availableAuthInputStage.value = 'code'
        step.value = 'code'
        pendingSubmissionStep.value = null
      },
      onPasswordNeeded: (hint) => {
        if (!isModalActive || attemptId !== userAuthAttemptId) return

        passwordHint.value = hint
        password.value = ''
        availableAuthInputStage.value = 'password'
        step.value = 'password'
        pendingSubmissionStep.value = null
      },
      onRecoverableError: (authError, stage) => {
        if (isModalActive && attemptId === userAuthAttemptId) {
          handleRecoverableAuthError(authError, stage)
        }
      },
    })

    // Keep Send Code disabled until Telegram requests the next input or settles the login.
    userAuthPromise.value = pendingAuth
    void observeUserAuth(pendingAuth, attemptId, submittedPhone)
  } catch (e) {
    if (isModalActive && attemptId === userAuthAttemptId) {
      pendingSubmissionStep.value = null
      error.value = e instanceof Error ? e.message : t('auth.errors.sendCodeFailed')
    }
    completeUserSessionTransition()
  }
}

async function handleCodeSubmit(): Promise<void> {
  error.value = ''
  if (!code.value || code.value.length < 4) {
    error.value = t('auth.validation.code')
    return
  }

  if (!ensureActiveUserAuth()) {
    return
  }

  if (!isCodePromptReady.value) {
    error.value = t('auth.errors.loginFlowExpired')
    return
  }

  availableAuthInputStage.value = null
  pendingSubmissionStep.value = 'code'

  // Provide the code to the waiting auth flow. Completion is observed separately so the UI
  // can stay responsive while mtcute waits for either the next prompt or final success.
  if (!telegramService.provideCode(code.value)) {
    pendingSubmissionStep.value = null
    error.value = t('auth.errors.loginFlowExpired')
  }
}

async function handlePasswordSubmit(): Promise<void> {
  error.value = ''
  if (!password.value) {
    error.value = t('auth.validation.password')
    return
  }

  if (!ensureActiveUserAuth()) {
    return
  }

  if (!isPasswordPromptReady.value) {
    error.value = t('auth.errors.loginFlowExpired')
    return
  }

  availableAuthInputStage.value = null
  pendingSubmissionStep.value = 'password'

  // Provide the password to the waiting auth flow. Completion is observed separately.
  if (!telegramService.providePassword(password.value)) {
    pendingSubmissionStep.value = null
    error.value = t('auth.errors.loginFlowExpired')
  }
}

async function handleBotTokenSubmit(): Promise<void> {
  if (!tokenValidated.value || !botInfo.value) {
    error.value = t('auth.validation.botToken')
    return
  }

  const submissionId = botValidationRequestId
  const info = botInfo.value
  const existingAccount = existingBotAccount.value
  const token = botToken.value
  const botPrincipal = createBotPrincipal(info.id) ?? undefined
  pendingSubmissionStep.value = 'token'
  try {
    let accountId: string

    if (existingAccount) {
      // Update existing bot account
      await trackAccountPersistence(
        accountsStore.updateAccount(existingAccount.id, {
          label: info.first_name,
          firstName: info.first_name,
          username: info.username,
          botToken: token,
          principal: existingAccount.principal ?? botPrincipal,
          canJoinGroups: info.can_join_groups,
          canReadAllGroupMessages: info.can_read_all_group_messages,
          supportsInlineQueries: info.supports_inline_queries,
          hasMainWebApp: info.has_main_web_app,
        }),
      )
      accountId = existingAccount.id
    } else {
      // Add new bot account
      const newAccount = await trackAccountPersistence(
        accountsStore.addAccount({
          type: 'bot',
          label: info.first_name,
          firstName: info.first_name,
          username: info.username,
          botToken: token,
          botTelegramId: info.id,
          principal: botPrincipal,
          canJoinGroups: info.can_join_groups,
          canReadAllGroupMessages: info.can_read_all_group_messages,
          supportsInlineQueries: info.supports_inline_queries,
          hasMainWebApp: info.has_main_web_app,
          sessionString: `bot_session_${Date.now()}`,
        }),
      )
      accountId = newAccount.id
    }

    if (!isModalActive || submissionId !== botValidationRequestId) {
      return
    }

    accountsStore.setActiveAccount(accountId)
    step.value = 'success'
    uiStore.showToast('success', t('auth.success'))

    clearSuccessCloseTimer()
    successCloseTimer = setTimeout(() => void handleClose(), 1000)
  } catch (e) {
    if (isModalActive && submissionId === botValidationRequestId) {
      error.value = e instanceof Error ? e.message : t('auth.errors.addBotFailed')
    }
  } finally {
    if (pendingSubmissionStep.value === 'token') {
      pendingSubmissionStep.value = null
    }
  }
}

async function closeModal(): Promise<void> {
  const pendingPersistence = accountPersistencePromise
  if (pendingPersistence) {
    try {
      await pendingPersistence
    } catch {
      // The submit path owns persistence error reporting. Closing remains safe afterwards.
    }
  }

  if (!isModalActive) {
    return
  }

  const didAuthenticate = step.value === 'success'
  isModalActive = false
  clearSuccessCloseTimer()
  invalidateUserAuth()
  invalidateBotTokenValidation()
  if (!didAuthenticate) {
    await telegramService.abortCurrentUserAuth()
  }
  completeUserSessionTransition()
  emit('close')
  if (didAuthenticate && props.targetRoute) await router.push(props.targetRoute)
}

function handleClose(): Promise<void> {
  if (!closePromise) {
    closePromise = closeModal()
  }

  return closePromise
}

function goBack(): void {
  if (isBusy.value) {
    return
  }

  error.value = ''
  invalidCredential.value = null
  if (step.value === 'credentials') {
    // If we have stored creds, go back to choice screen
    if (accountsStore.apiCredentials) {
      step.value = 'credentials-choice'
    }
  } else if (step.value === 'phone') {
    // Go back to credentials or credentials-choice
    if (accountsStore.apiCredentials) {
      step.value = 'credentials-choice'
    } else {
      step.value = 'credentials'
    }
  } else if (step.value === 'code') {
    restartUserAuthFlow()
  } else if (step.value === 'password') {
    restartUserAuthFlow()
  }
}
const fieldClass =
  'mt-1.5 w-full rounded border border-gray-300 bg-white px-3 py-2.5 text-base text-gray-900 placeholder:text-gray-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none aria-invalid:border-red-500 disabled:opacity-60 sm:text-sm dark:border-gray-700 dark:bg-gray-800 dark:text-white'
const labelClass = 'block text-sm font-medium text-gray-800 dark:text-gray-200'
const primaryClass =
  'flex w-full items-center justify-center gap-2 rounded-md bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors duration-100 hover:bg-blue-700 disabled:opacity-60'
const accountOptions = [
  { value: 'user', label: 'accounts.userAccount', icon: UserRound },
  { value: 'bot', label: 'accounts.botTokenTab', icon: Bot },
] as const
</script>

<template>
  <dialog
    ref="dialogRef"
    role="dialog"
    aria-modal="true"
    :aria-labelledby="dialogTitleId"
    @keydown="handleDialogKeydown"
    @cancel.prevent="handleClose"
    @click.self="handleClose"
    class="fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-full max-w-[min(28rem,100%-2rem)] overflow-y-auto overscroll-contain rounded-xl bg-white p-0 text-gray-900 shadow-lg outline-none backdrop:bg-gray-950/45 dark:bg-gray-900 dark:text-white"
  >
    <div class="p-5 sm:p-6 wrap-break-word">
      <div class="mb-5 flex items-center justify-between gap-3">
        <h2 :id="dialogTitleId" class="text-xl font-semibold tracking-tight">
          {{ dialogTitle }}
        </h2>
        <button
          ref="closeButtonRef"
          @click="handleClose"
          :aria-label="t('common.close')"
          class="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-gray-500 hover:bg-gray-100 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-white"
        >
          <X :size="20" />
        </button>
      </div>

      <div
        v-if="replacementUserAccount && step !== 'success'"
        class="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-100"
      >
        <p class="text-sm font-medium">
          {{ t('auth.reloginAccountTitle', { name: replacementAccountLabel }) }}
        </p>
        <p class="mt-1 text-xs">{{ t('auth.reloginAccountDescription') }}</p>
      </div>

      <div
        v-if="canSwitchTabs"
        role="group"
        :aria-label="t('accountInfo.accountType')"
        class="mb-5 flex gap-1 rounded-lg bg-gray-100 p-1 dark:bg-gray-800"
      >
        <button
          v-for="option in accountOptions"
          :key="option.value"
          :data-testid="'tab-' + option.value"
          :aria-pressed="activeTab === option.value"
          :disabled="isBusy"
          @click="activeTab = option.value"
          class="flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-md px-1 py-2 text-sm font-medium text-gray-600 transition-colors duration-100 hover:text-gray-900 aria-pressed:bg-white aria-pressed:text-blue-700 aria-pressed:shadow-sm disabled:opacity-60 dark:text-gray-300 dark:hover:text-white dark:aria-pressed:bg-gray-700 dark:aria-pressed:text-blue-300"
        >
          <component :is="option.icon" :size="17" class="shrink-0" />
          {{ t(option.label) }}
        </button>
      </div>

      <div v-if="step === 'success'" role="status" class="space-y-2 py-4">
        <CircleCheck :size="32" class="text-green-600 dark:text-green-400" />
        <h3 class="text-lg font-semibold">
          {{ t(successKey) }}
        </h3>
        <p v-if="targetRoute" class="text-sm text-gray-600 dark:text-gray-400">
          {{ t('auth.redirecting') }}
        </p>
      </div>

      <template v-else-if="step === 'credentials-choice'">
        <h3 class="font-semibold">{{ t('auth.apiCredentials.found') }}</h3>
        <p class="mb-5 mt-1 text-sm text-gray-600 dark:text-gray-400">
          {{ t('auth.apiCredentials.foundDescription') }}
        </p>
        <button ref="savedCredentialsRef" @click="useSavedCredentials" :class="primaryClass">
          {{ t('auth.apiCredentials.useSaved') }}
          <ArrowRight :size="16" class="rtl:rotate-180 shrink-0" />
        </button>
        <button
          @click="step = 'credentials'"
          class="mt-2 w-full rounded-md border border-gray-200 p-2.5 text-sm font-medium hover:bg-gray-50 dark:border-gray-700 dark:hover:bg-gray-800"
        >
          {{ t('auth.apiCredentials.enterNew') }}
        </button>
      </template>

      <form v-else :key="step" @submit.prevent="submitStep" novalidate :aria-busy="isBusy" class="space-y-4">
        <template v-if="step === 'credentials'">
          <div>
            <h3 class="font-semibold">{{ t('auth.apiCredentials.title') }}</h3>
            <p class="mt-1 text-sm text-gray-600 dark:text-gray-400">
              {{ t('auth.apiCredentials.description') }}
              <a
                href="https://my.telegram.org/auth"
                target="_blank"
                rel="noopener noreferrer"
                class="inline-flex items-center gap-1 font-medium text-blue-700 hover:underline dark:text-blue-400"
              >
                my.telegram.org <ExternalLink :size="13" />
              </a>
            </p>
          </div>
          <div>
            <label :for="apiIdInputId" :class="labelClass">{{ t('auth.apiCredentials.apiId') }}</label>
            <input
              :id="apiIdInputId"
              ref="apiIdInputRef"
              v-model.trim="apiId"
              type="password"
              dir="ltr"
              inputmode="numeric"
              placeholder="123456"
              spellcheck="false"
              autocomplete="off"
              v-bind="fieldAttributes('apiId')"
              :class="fieldClass"
              required
            />
          </div>
          <div>
            <label :for="apiHashInputId" :class="labelClass">{{ t('auth.apiCredentials.apiHash') }}</label>
            <input
              :id="apiHashInputId"
              ref="apiHashInputRef"
              v-model.trim="apiHash"
              type="password"
              dir="ltr"
              placeholder="0123456789abcdef…"
              spellcheck="false"
              autocomplete="off"
              v-bind="fieldAttributes('apiHash')"
              :class="fieldClass"
              required
            />
          </div>
        </template>

        <div v-else-if="step === 'phone'">
          <label :for="phoneInputId" :class="labelClass">{{ t('accounts.phoneNumber') }}</label>
          <input
            :id="phoneInputId"
            ref="phoneInputRef"
            v-model.trim="phone"
            type="tel"
            dir="ltr"
            :readonly="Boolean(replacementUserAccount?.phone)"
            :disabled="isBusy"
            :placeholder="t('auth.phone.placeholder')"
            autocomplete="tel"
            v-bind="fieldAttributes(undefined, 'login-modal-phone-help')"
            :class="fieldClass"
            required
          />
          <p id="login-modal-phone-help" class="mt-2 text-sm text-gray-600 dark:text-gray-400">
            {{ t('auth.phone.description') }}
          </p>
        </div>

        <div v-else-if="step === 'code'">
          <label :for="codeInputId" :class="labelClass">{{ t('accounts.verificationCode') }}</label>
          <input
            :id="codeInputId"
            ref="codeInputRef"
            v-model.trim="code"
            type="password"
            dir="ltr"
            inputmode="numeric"
            :disabled="isBusy"
            :placeholder="t('auth.code.placeholder')"
            autocomplete="one-time-code"
            v-bind="fieldAttributes(undefined, 'login-modal-code-help')"
            :class="fieldClass"
            class="tracking-widest"
            required
          />
          <p id="login-modal-code-help" class="mt-2 text-sm text-gray-600 dark:text-gray-400">
            {{ t('auth.code.description', { phone }) }}
          </p>
        </div>

        <div v-else-if="step === 'password'">
          <label :for="passwordInputId" :class="labelClass">{{ t('accounts.twoFaPassword') }}</label>
          <input
            :id="passwordInputId"
            ref="passwordInputRef"
            v-model="password"
            type="password"
            :disabled="isBusy"
            :placeholder="t('auth.password.placeholder')"
            autocomplete="current-password"
            v-bind="fieldAttributes(undefined, passwordHintId)"
            :class="fieldClass"
            required
          />
          <p :id="passwordHintId" class="mt-2 text-sm text-gray-600 dark:text-gray-400">
            {{ t('auth.password.description') }}
            <span v-if="passwordHint" class="block">{{ t('accounts.hint') }}: {{ passwordHint }}</span>
          </p>
        </div>

        <template v-else-if="step === 'token'">
          <p class="text-sm text-gray-600 dark:text-gray-400">
            {{ t('auth.bot.description') }}
            <a
              href="https://t.me/BotFather"
              target="_blank"
              rel="noopener noreferrer"
              dir="ltr"
              class="inline-flex items-center gap-1 font-medium text-blue-700 hover:underline dark:text-blue-400"
            >
              @BotFather <ExternalLink :size="13" />
            </a>
          </p>
          <div>
            <label :for="botTokenInputId" :class="labelClass">{{ t('accounts.botToken') }}</label>
            <input
              :id="botTokenInputId"
              ref="botTokenInputRef"
              :value="botToken"
              @input="handleTokenInput"
              @paste="handleTokenPaste"
              type="password"
              dir="ltr"
              :disabled="isBusy"
              :placeholder="t('accounts.pasteTokenHint')"
              spellcheck="false"
              autocomplete="off"
              autocorrect="off"
              autocapitalize="off"
              v-bind="fieldAttributes(undefined, 'login-modal-bot-token-help')"
              :class="fieldClass"
              required
            />
            <p id="login-modal-bot-token-help" class="mt-2 text-xs text-gray-600 dark:text-gray-400">
              {{ t('accounts.tokenMaskedHint') }}
            </p>
          </div>
          <div v-if="botInfo" role="status" class="flex items-center gap-3 rounded-lg bg-purple-50 p-3 dark:bg-purple-900/20">
            <Bot :size="24" class="shrink-0 text-purple-600 dark:text-purple-400" />
            <div class="text-sm">
              <p class="font-medium">{{ botInfo.first_name }}</p>
              <p dir="ltr" class="text-gray-600 dark:text-gray-400">@{{ botInfo.username }}</p>
            </div>
          </div>
          <p
            v-if="existingBotAccount"
            role="alert"
            class="flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-900/20 dark:text-amber-200"
          >
            <CircleAlert :size="18" class="shrink-0" />
            {{ t('auth.bot.alreadyAdded') }}
          </p>
        </template>

        <p v-if="error" :id="currentErrorId" role="alert" class="text-sm text-red-600 dark:text-red-400">
          {{ error }}
        </p>

        <div class="flex items-center gap-3 pt-1">
          <button
            v-if="canGoBack"
            type="button"
            @click="goBack"
            :disabled="isBusy"
            class="flex shrink-0 items-center gap-1.5 rounded-md px-2 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-100 disabled:opacity-60 dark:text-gray-300 dark:hover:bg-gray-800"
          >
            <ArrowLeft :size="16" class="shrink-0 rtl:rotate-180" />
            {{ t('accounts.back') }}
          </button>
          <button
            type="submit"
            :class="primaryClass"
            :disabled="submitDisabled"
          >
            <LoaderCircle v-if="isBusy || isValidatingToken" :size="16" class="shrink-0 animate-spin" />
            {{ submitLabel }}
            <ArrowRight v-if="step === 'credentials'" :size="16" class="rtl:rotate-180 shrink-0" />
          </button>
        </div>
      </form>
    </div>

    <div
      v-if="step !== 'success'"
      class="flex items-start gap-2 border-t border-gray-200 bg-gray-50 px-5 py-3 text-xs leading-5 text-gray-600 sm:px-6 dark:border-gray-800 dark:bg-gray-800 dark:text-gray-300"
    >
      <ShieldCheck :size="16" class="mt-0.5 shrink-0" />
      {{ t('auth.privacyNote') }}
    </div>
  </dialog>
</template>

<style scoped>
:global(html:has(dialog[aria-labelledby="login-modal-title"][open])) {
  overflow: hidden;
}
</style>
