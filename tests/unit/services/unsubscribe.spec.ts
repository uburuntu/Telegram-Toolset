import { describe, expect, it, vi } from 'vitest'
import { unsubscribe } from '@/services/subscriptions/unsubscribe'
import type { ChannelSubscription } from '@/types'

function channel(id: number): ChannelSubscription {
  return {
    id: BigInt(id),
    type: 'channel',
    title: 'News',
    peerRef: { kind: 'channel', rawId: String(id), accessHash: '42' },
    isAdmin: false,
    canExport: false,
    canSend: false,
  }
}

describe('unsubscribe', () => {
  it('uses stable IDs, never a title, and stops the batch after a rejection', async () => {
    const gateway = {
      getSubscribedChannels: vi.fn(),
      unsubscribeChannel: vi.fn().mockResolvedValueOnce('delivered').mockResolvedValueOnce('failed'),
    }
    const { outcomes } = await unsubscribe(
      gateway,
      [channel(1), channel(1), channel(2), channel(3)],
      () => true,
      vi.fn(),
    )
    expect(gateway.unsubscribeChannel).toHaveBeenCalledTimes(2)
    expect(outcomes).toEqual([
      { peerId: '1', status: 'delivered', affected: 1 },
      { peerId: '2', status: 'failed', affected: 0 },
      { peerId: '3', status: 'skipped', affected: 0 },
    ])
    expect(gateway.getSubscribedChannels).not.toHaveBeenCalled()
  })

  it('stops on ownership loss, even if the previous request succeeded', async () => {
    let current = true
    const gateway = {
      getSubscribedChannels: vi.fn(),
      unsubscribeChannel: vi.fn(async () => {
        current = false
        return 'delivered' as const
      }),
    }
    const { outcomes } = await unsubscribe(gateway, [channel(1), channel(2)], () => current, vi.fn())
    expect(gateway.unsubscribeChannel).toHaveBeenCalledOnce()
    expect(outcomes.map((result) => result.status)).toEqual(['delivered', 'skipped'])
  })
})
