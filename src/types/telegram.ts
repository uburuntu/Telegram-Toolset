/**
 * Telegram-related type definitions
 */

/**
 * Canonical, storable reference to a Telegram peer.
 *
 * - `rawId` is the unsigned Telegram id as a decimal string — never a Bot API "marked" id and never
 *   a `bigint` (bigint is not JSON/IndexedDB-friendly). Derive marked ids at adapter boundaries.
 * - `kind` carries entity granularity a marked id cannot: a `-100…` marked id is ambiguous between
 *   `supergroup` and `channel`, so the precise kind must come from the entity, not from the number.
 * - `accessHash` is required to rebuild an MTProto input peer for `user`, `channel`, and
 *   `supergroup` peers after a cold start with an empty entity cache. When it is missing or stale the
 *   peer must go through an explicit resolver/refresh path rather than peer-type guessing.
 */
export interface PeerRef {
  kind: 'user' | 'group' | 'supergroup' | 'channel'
  rawId: string
  accessHash?: string
}

export interface ChatInfo {
  id: bigint
  /** Stable Bot API-style marked peer ID: userId, -chatId, or -100channelId */
  peerId?: string
  /**
   * Canonical peer reference including the access hash needed to reconstruct an input peer after a
   * cold start. Optional; callers fall back to raw `id`/`peerId` when it is absent.
   */
  peerRef?: PeerRef
  title: string
  type: 'channel' | 'supergroup' | 'group' | 'user'
  username?: string
  participantCount?: number
  canExport: boolean
  canSend: boolean
  /** Whether the current user is admin/creator in this chat */
  isAdmin: boolean
  lastMessageDate?: Date
}

// A joined broadcast channel the active account can leave. Keep this snapshot in memory only.
export interface ChannelSubscription extends ChatInfo {
  type: 'channel'
  peerRef: PeerRef & { kind: 'channel'; accessHash: string }
}

export interface UserInfo {
  id: bigint
  firstName: string
  lastName?: string
  username?: string
  phone?: string
}

export type OwnMessagePreview = { kind: 'text'; text: string } | { kind: 'non_text' }

/** Preview-safe message metadata returned while locating the active user's own chat history. */
export interface OwnMessageRef {
  id: number
  date: Date
  /** Exact Telegram text/caption, or an explicit non-text marker for localized UI rendering. */
  preview: OwnMessagePreview
}

/** Cursor and server-side filters for one page of the active user's messages in a chat. */
export interface OwnMessageSearchOptions {
  offsetId?: number
  minDate?: Date
  maxDate?: Date
  limit?: number
}

/** One resumable page from messages.search with from_id set to the active user. */
export interface OwnMessageSearchPage {
  messages: OwnMessageRef[]
  total: number
  nextOffsetId?: number
}

export type MediaType =
  | 'photo'
  | 'video'
  | 'document'
  | 'sticker'
  | 'voice'
  | 'videoNote'
  | 'audio'
  | 'animation'
  | 'poll'
  | 'location'
  | 'contact'

export interface MediaDownloadResult {
  type: MediaType
  blob: Blob
  filename: string
  mimeType: string
  size: number
  thumbnail?: Blob
  duration?: number
  dimensions?: { width: number; height: number }
}

export interface DeletedMessage {
  id: number
  chatId: bigint
  senderId?: bigint
  senderName?: string
  senderUsername?: string
  text?: string
  date: Date
  hasMedia: boolean
  mediaType?: MediaType
  mediaFilename?: string
  mediaSize?: number
  mediaMimeType?: string
  replyToMsgId?: number
  replyToTopId?: number
  quoteText?: string
  /** Runtime-only Telegram message handle for media download - not serialized */
  _rawMessage?: unknown
}

/**
 * A scheduled message waiting to be sent
 */
export interface ScheduledMessage {
  id: number
  chatId: bigint
  chatTitle?: string
  text?: string
  /** Date when the message was created/edited */
  date: Date
  /** Date when the message is scheduled to be sent */
  scheduledDate: Date
  hasMedia: boolean
  mediaType?: MediaType
  mediaFilename?: string
  mediaSize?: number
  mediaMimeType?: string
  replyToMsgId?: number
  /** Runtime-only Telegram message handle for media download - not serialized */
  _rawMessage?: unknown
}

/**
 * Options for iterating deleted messages from admin log
 */
export interface AdminLogIterOptions {
  /** Minimum message ID (exclusive) - start after this ID */
  minId?: number
  /** Maximum message ID (exclusive) - stop before this ID */
  maxId?: number
  /** Maximum number of events to fetch */
  limit?: number
  /** Minimum date (inclusive) - only messages on or after this date */
  minDate?: Date
  /** Maximum date (inclusive) - only messages on or before this date */
  maxDate?: Date
}

/**
 * Result of chat validation for export
 */
export interface ChatValidationResult {
  valid: boolean
  canExport: boolean
  reason?: 'not_channel' | 'no_admin_rights' | 'not_found' | 'unknown_error'
  chatType?: string
  chatTitle?: string
  errorMessage?: string
}

/**
 * Connection state for Telegram client
 */
export type ConnectionState = 'disconnected' | 'connecting' | 'connected' | 'reconnecting' | 'error'

export interface AuthState {
  status:
    | 'disconnected'
    | 'connecting'
    | 'awaiting_phone'
    | 'awaiting_code'
    | 'awaiting_password'
    | 'authorized'
  phone?: string
  codeHash?: string
  user?: UserInfo
  error?: string
}

export interface TelegramConfig {
  apiId: number
  apiHash: string
}
