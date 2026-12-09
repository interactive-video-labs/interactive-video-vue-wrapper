import { mount } from '@vue/test-utils';
import InteractiveVideo from '../src/index';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { IVLabsPlayer } from '@interactive-video-labs/core';
import type {
  AnalyticsPayload,
  DecisionAdapter,
  LiveSyncConfig,
  PlayerProtectionConfig,
} from '@interactive-video-labs/core';

// Mock the IVLabsPlayer
vi.mock('@interactive-video-labs/core', () => {
  const mockPlayer = {
    on: vi.fn(),
    onLiveSyncEvent: vi.fn(() => vi.fn()),
    onLiveSyncStatus: vi.fn(() => vi.fn()),
    syncToLive: vi.fn(),
    loadCues: vi.fn(),
    loadTranslations: vi.fn(),
    destroy: vi.fn(),
    emit: vi.fn(), // Mock the emit method
  };
  return {
    IVLabsPlayer: vi.fn(function () {
      return mockPlayer;
    }),
  };
});

describe('InteractiveVideo', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders the video container', () => {
    const wrapper = mount(InteractiveVideo, {
      props: {
        videoUrl: 'https://example.com/video.mp4',
      },
    });
    expect(wrapper.find('[data-testid="interactive-video-container"]').exists()).toBe(true);
  });

  it('initializes the player on mount', async () => {
    const wrapper = mount(InteractiveVideo, {
      props: {
        videoUrl: 'https://example.com/video.mp4',
      },
      attachTo: document.body, // Attach to the DOM
    });

    // Fast-forward timers to trigger the player initialization
    vi.runAllTimers();
    await wrapper.vm.$nextTick();

    expect(IVLabsPlayer).toHaveBeenCalledTimes(1);
    expect(wrapper.find('div').attributes('id')).toContain('ivlabs-player');
  });

  it('initializes the player with a custom targetElementId', async () => {
    const customId = 'my-custom-player-id';
    const customElement = document.createElement('div');
    customElement.id = customId;
    document.body.appendChild(customElement);

    const wrapper = mount(InteractiveVideo, {
      props: {
        videoUrl: 'https://example.com/video.mp4',
        targetElementId: customId,
      },
      attachTo: document.body,
    });

    vi.runAllTimers();
    await wrapper.vm.$nextTick();

    expect(IVLabsPlayer).toHaveBeenCalledTimes(1);
    expect(wrapper.find('div').exists()).toBe(false);

    document.body.removeChild(customElement);
  });

  it('calls onAnalyticsEvent when an event is fired', async () => {
    const onAnalyticsEvent = vi.fn();
    const wrapper = mount(InteractiveVideo, {
      props: {
        videoUrl: 'https://example.com/video.mp4',
        onAnalyticsEvent,
      },
      attachTo: document.body, // Attach to the DOM
    });

    // Fast-forward timers to trigger the player initialization
    vi.runAllTimers();
    await wrapper.vm.$nextTick();

    // Get the mocked player instance
    const mockPlayerInstance = (IVLabsPlayer as any).mock.results[0].value;

    // Simulate an event being fired by the player
    const eventCall = (mockPlayerInstance.on as any).mock.calls.find(
      (call: [string, (payload?: AnalyticsPayload) => void]) => call[0] === 'PLAYER_LOADED',
    );
    const eventCallback = eventCall[1];
    eventCallback({ some: 'payload' });

    expect(onAnalyticsEvent).toHaveBeenCalledWith('PLAYER_LOADED', { some: 'payload' });
    expect(onAnalyticsEvent).toHaveBeenCalledTimes(1);
    expect(wrapper.emitted('analytics-event')).toEqual([['PLAYER_LOADED', { some: 'payload' }]]);
  });

  it('passes live sync and decision adapters to the player without reinitializing on prop updates', async () => {
    const liveSync: LiveSyncConfig = {
      adapter: {
        connect: () => undefined,
        send: async () => undefined,
        disconnect: () => undefined,
      },
    };
    const decisionAdapter: DecisionAdapter = {
      saveDecision: async () => undefined,
      getDecisionHistory: async () => [],
      clearDecisionHistory: async () => undefined,
    };
    const wrapper = mount(InteractiveVideo, {
      props: {
        videoUrl: 'https://example.com/video.mp4',
        liveSync,
        decisionAdapter,
      },
      attachTo: document.body,
    });

    vi.runAllTimers();
    await wrapper.vm.$nextTick();

    expect(IVLabsPlayer).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ liveSync, decisionAdapter }),
    );

    await wrapper.setProps({ liveSync: undefined, decisionAdapter: undefined });
    expect(IVLabsPlayer).toHaveBeenCalledTimes(1);
  });

  it('passes protection options and uses the latest stream-token refresh callback without reinitializing', async () => {
    const initialRefresh = vi.fn().mockResolvedValue('https://example.com/initial.m3u8');
    const updatedRefresh = vi.fn().mockResolvedValue('https://example.com/updated.m3u8');
    const protection: PlayerProtectionConfig = {
      preventContextMenu: true,
      disableDownloadAttribute: true,
      disablePictureInPicture: true,
      blockSaveShortcut: true,
      watermark: { enabled: true, text: 'user_1042', opacity: 0.15 },
      onStreamTokenExpiring: initialRefresh,
    };
    const wrapper = mount(InteractiveVideo, {
      props: {
        videoUrl: 'https://example.com/video.m3u8',
        protection,
      },
      attachTo: document.body,
    });

    vi.runAllTimers();
    await wrapper.vm.$nextTick();

    const playerConfig = (IVLabsPlayer as any).mock.calls[0][1];
    expect(playerConfig.protection).toMatchObject({
      preventContextMenu: true,
      disableDownloadAttribute: true,
      disablePictureInPicture: true,
      blockSaveShortcut: true,
      watermark: { enabled: true, text: 'user_1042', opacity: 0.15 },
    });

    await wrapper.setProps({
      protection: { ...protection, onStreamTokenExpiring: updatedRefresh },
    });
    const context = { videoUrl: 'https://example.com/video.m3u8', expiresAt: Date.now() };
    await playerConfig.protection.onStreamTokenExpiring(context);

    expect(updatedRefresh).toHaveBeenCalledWith(context);
    expect(initialRefresh).not.toHaveBeenCalled();
    expect(IVLabsPlayer).toHaveBeenCalledTimes(1);
  });

  it('emits typed live sync events and transport status', async () => {
    const wrapper = mount(InteractiveVideo, {
      props: { videoUrl: 'https://example.com/video.mp4' },
      attachTo: document.body,
    });

    vi.runAllTimers();
    await wrapper.vm.$nextTick();

    const player = (IVLabsPlayer as any).mock.results[0].value;
    const liveEventHandler = player.onLiveSyncEvent.mock.calls[0][0];
    const statusHandler = player.onLiveSyncStatus.mock.calls[0][0];
    const roomState = { videoTimestamp: 12, serverTimestamp: 1000, isPlaying: true };
    const tally = { cueId: 'poll-1', counts: { yes: 3 } };
    const playbackUpdate = {
      action: 'seek',
      videoTimestamp: 14,
      serverTimestamp: 1200,
      isPlaying: true,
    };
    const cue = { cueId: 'cue-1', videoTimestamp: 14 };
    const node = { nodeId: 'node-1' };
    const decision = { decision: { cueId: 'cue-1', choice: 'yes', timestamp: 1200 } };
    const presence = { participants: [{ id: 'student-1' }] };

    liveEventHandler({ type: 'room:state', payload: roomState });
    liveEventHandler({ type: 'playback:sync', payload: playbackUpdate });
    liveEventHandler({ type: 'cue:triggered', payload: cue });
    liveEventHandler({ type: 'node:entered', payload: node });
    liveEventHandler({ type: 'decision:submitted', payload: decision });
    liveEventHandler({ type: 'poll:tally', payload: tally });
    liveEventHandler({ type: 'analytics:updated', payload: { data: { views: 5 } } });
    liveEventHandler({ type: 'presence:update', payload: presence });
    statusHandler({ status: 'connected' });

    expect(wrapper.emitted('room-state-change')).toEqual([[roomState]]);
    expect(wrapper.emitted('playback-sync')).toEqual([[playbackUpdate]]);
    expect(wrapper.emitted('cue-triggered')).toEqual([[cue]]);
    expect(wrapper.emitted('node-entered')).toEqual([[node]]);
    expect(wrapper.emitted('decision-submitted')).toEqual([[decision]]);
    expect(wrapper.emitted('poll-tally')).toEqual([[tally]]);
    expect(wrapper.emitted('live-analytics-update')).toEqual([[{ views: 5 }]]);
    expect(wrapper.emitted('presence-update')).toEqual([[presence]]);
    expect(wrapper.emitted('live-sync-event')).toHaveLength(8);
    expect(wrapper.emitted('sync-state-change')).toEqual([[{ status: 'connected' }]]);
  });

  it('exposes syncToLive and unsubscribes live listeners before destroying the player', async () => {
    const wrapper = mount(InteractiveVideo, {
      props: { videoUrl: 'https://example.com/video.mp4' },
      attachTo: document.body,
    });

    vi.runAllTimers();
    await wrapper.vm.$nextTick();

    const player = (IVLabsPlayer as any).mock.results[0].value;
    const unsubscribeEvent = player.onLiveSyncEvent.mock.results[0].value;
    const unsubscribeStatus = player.onLiveSyncStatus.mock.results[0].value;

    wrapper.vm.syncToLive();
    expect(player.syncToLive).toHaveBeenCalledOnce();

    wrapper.unmount();
    expect(unsubscribeEvent).toHaveBeenCalledOnce();
    expect(unsubscribeStatus).toHaveBeenCalledOnce();
    expect(player.destroy).toHaveBeenCalledOnce();
  });
});
