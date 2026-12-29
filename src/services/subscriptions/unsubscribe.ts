import type { TelegramSubscriptionsGateway } from '@/services/telegram/gateway'
import type { ChannelSubscription, JobProgress, MultiPeerResult, PeerOutcome } from '@/types'

/**
 * Process only the reviewed snapshot, one channel at a time. Stop on a failed or
 * ambiguous reply so a connection problem or rate limit cannot affect the rest.
 */
export async function unsubscribe(
  gateway: TelegramSubscriptionsGateway,
  channels: readonly ChannelSubscription[],
  canProceed: () => boolean,
  onProgress: (progress: JobProgress) => void,
): Promise<MultiPeerResult> {
  const outcomes: PeerOutcome[] = []
  const seen = new Set<string>()
  let stopped = false

  for (const channel of channels) {
    const peerId = channel.id.toString()
    if (seen.has(peerId)) continue
    seen.add(peerId)
    if (!canProceed()) stopped = true
    let status: PeerOutcome['status'] = 'skipped'
    if (!stopped) {
      onProgress({ current: outcomes.length, total: channels.length, label: channel.title })
      try {
        status = await gateway.unsubscribeChannel(channel, canProceed)
      } catch {
        status = 'delivery_uncertain'
      }
      if (status === 'delivery_uncertain' || status === 'failed') stopped = true
    }
    outcomes.push({ peerId, status, affected: status === 'delivered' ? 1 : 0 })
  }

  return { outcomes }
}
