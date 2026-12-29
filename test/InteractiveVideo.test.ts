import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import { nextTick, reactive } from 'vue';
import InteractiveVideo, { type PlayerProtectionConfig } from '../src';

interface MockPlayerInstance {
  targetId: string;
  config: any;
  on: ReturnType<typeof vi.fn>;
  off: ReturnType<typeof vi.fn>;
  onLiveSyncEvent: ReturnType<typeof vi.fn>;
  onLiveSyncStatus: ReturnType<typeof vi.fn>;
  loadCues: ReturnType<typeof vi.fn>;
  loadTranslations: ReturnType<typeof vi.fn>;
  syncToLive: ReturnType<typeof vi.fn>;
  destroy: ReturnType<typeof vi.fn>;
}

const { instances, FakeIVLabsPlayer } = vi.hoisted(() => {
  const recorded: MockPlayerInstance[] = [];

  class FakeIVLabsPlayer {
    targetId: string;
    config: any;
    on = vi.fn();
    off = vi.fn();
    loadCues = vi.fn();
    loadTranslations = vi.fn();
    syncToLive = vi.fn();
    destroy = vi.fn();

    constructor(targetId: string, config: any) {
      this.targetId = targetId;
      this.config = config;
      recorded.push(this);
    }

    onLiveSyncEvent(_cb: unknown): () => void {
      return () => { };
    }

    onLiveSyncStatus(_cb: unknown): () => void {
      return () => { };
    }
  }

  return { instances: recorded, FakeIVLabsPlayer };
});

vi.mock('@interactive-video-labs/core', () => ({
  IVLabsPlayer: FakeIVLabsPlayer,
}));

async function flushPlayerMount() {
  await nextTick();
  await nextTick();
  await flushPromises();
}

describe('InteractiveVideo protection hooks and lifecycle', () => {
  let wrapper: ReturnType<typeof mount> | null = null;

  beforeEach(() => {
    instances.length = 0;
    vi.restoreAllMocks();
  });

  afterEach(() => {
    wrapper?.unmount();
    wrapper = null;
  });

  it('passes prefetch, multi-CDN fallbackUrls, and 401/403 recovery config through cleanly', async () => {
    const protection: PlayerProtectionConfig = {
      expiresAt: Date.now() + 60_000,
      refreshBeforeExpiryMs: 15_000,
      prefetchLeadMs: 10_000,
      fallbackUrls: [{ id: 'cdn-b', url: 'https://cdn-b.example.com/lesson.mp4' }],
      cdnCooldownMs: 5_000,
      maxUnauthorizedRetries: 2,
      onStreamTokenExpiring: vi.fn(async () => 'https://cdn-a.example.com/fresh.mp4'),
      onProtectionEvent: vi.fn(),
    };

    wrapper = mount(InteractiveVideo, {
      attachTo: document.body,
      props: {
        videoUrl: 'https://cdn-a.example.com/lesson.mp4',
        protection,
      },
    });

    await flushPlayerMount();

    expect(instances).toHaveLength(1);
    const passedProtection = instances[0].config.protection;
    expect(passedProtection.prefetchLeadMs).toBe(10_000);
    expect(passedProtection.fallbackUrls).toEqual([
      { id: 'cdn-b', url: 'https://cdn-b.example.com/lesson.mp4' },
    ]);
    expect(passedProtection.cdnCooldownMs).toBe(5_000);
    expect(passedProtection.maxUnauthorizedRetries).toBe(2);
  });

  it('routes hook updates through refs without recreating IVLabsPlayer', async () => {
    const firstRefresh = vi.fn(async () => 'https://cdn.example.com/v1.mp4');
    const secondRefresh = vi.fn(async () => 'https://cdn.example.com/v2.mp4');
    const firstResolve = vi.fn(async ({ url }: { url: string }) => ({ url }));
    const secondResolve = vi.fn(async ({ url }: { url: string }) => ({
      url,
      headers: { Authorization: 'Bearer next' },
    }));
    const firstEvent = vi.fn();
    const secondEvent = vi.fn();

    const protection = reactive<PlayerProtectionConfig>({
      onStreamTokenExpiring: firstRefresh,
      resolveMediaRequest: firstResolve,
      onProtectionEvent: firstEvent,
    });

    wrapper = mount(InteractiveVideo, {
      attachTo: document.body,
      props: {
        videoUrl: 'https://cdn.example.com/lesson.mp4',
        protection,
      },
    });

    await flushPlayerMount();
    expect(instances).toHaveLength(1);

    protection.onStreamTokenExpiring = secondRefresh;
    protection.resolveMediaRequest = secondResolve;
    protection.onProtectionEvent = secondEvent;

    await wrapper.setProps({ protection: { ...protection } });
    await nextTick();

    expect(instances).toHaveLength(1);

    const passedProtection = instances[0].config.protection;
    await passedProtection.onStreamTokenExpiring({
      videoUrl: 'https://cdn.example.com/lesson.mp4',
      expiresAt: Date.now() + 1000,
      reason: 'unauthorized',
      statusCode: 401,
    });
    await passedProtection.resolveMediaRequest({
      url: 'https://cdn.example.com/seg.ts',
      kind: 'segment',
      attempt: 2,
    });
    passedProtection.onProtectionEvent({ type: 'auth_recovery_retry' });

    expect(firstRefresh).not.toHaveBeenCalled();
    expect(secondRefresh).toHaveBeenCalledTimes(1);
    expect(firstResolve).not.toHaveBeenCalled();
    expect(secondResolve).toHaveBeenCalledTimes(1);
    expect(firstEvent).not.toHaveBeenCalled();
    expect(secondEvent).toHaveBeenCalledTimes(1);
  });

  it('detaches listeners and destroys IVLabsPlayer on unmount', async () => {
    const unsubSync = vi.fn();
    const unsubStatus = vi.fn();

    const syncSpy = vi
      .spyOn(FakeIVLabsPlayer.prototype, 'onLiveSyncEvent')
      .mockReturnValueOnce(unsubSync);
    const statusSpy = vi
      .spyOn(FakeIVLabsPlayer.prototype, 'onLiveSyncStatus')
      .mockReturnValueOnce(unsubStatus);

    wrapper = mount(InteractiveVideo, {
      attachTo: document.body,
      props: {
        videoUrl: 'https://cdn.example.com/lesson.mp4',
      },
    });

    await flushPlayerMount();

    expect(instances).toHaveLength(1);
    const instance = instances[0];

    wrapper.unmount();
    wrapper = null;

    expect(unsubSync).toHaveBeenCalledTimes(1);
    expect(unsubStatus).toHaveBeenCalledTimes(1);
    expect(instance.destroy).toHaveBeenCalledTimes(1);

    syncSpy.mockRestore();
    statusSpy.mockRestore();
  });
});