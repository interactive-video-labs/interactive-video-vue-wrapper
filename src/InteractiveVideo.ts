import { defineComponent, h, nextTick, onMounted, onUnmounted, PropType, ref, watch } from 'vue';
import {
  AnalyticsEvent,
  AnalyticsPayload,
  CuePoint,
  DecisionAdapter,
  IVLabsPlayer,
  LivePlaybackSync,
  LiveRoomState,
  LiveSyncConfig,
  LiveSyncEvent,
  LiveSyncStatusEvent,
  Translations,
} from '@interactive-video-labs/core';
import { buildPlayerConfig, useProtectionHookRefs } from './config';
import { attachPlayerEventListeners } from './events';
import type {
  CueTriggeredPayload,
  DecisionSubmittedPayload,
  NodeEnteredPayload,
  PlayerProtectionConfig,
  PollTallyPayload,
  PresenceUpdatePayload,
} from './types';

export const InteractiveVideo = defineComponent({
  name: 'InteractiveVideo',
  emits: {
    'analytics-event': (event: AnalyticsEvent, payload?: AnalyticsPayload) =>
      typeof event === 'string' && (payload === undefined || typeof payload === 'object'),
    'live-analytics-update': (data: Record<string, unknown>) => typeof data === 'object',
    'live-sync-event': (event: LiveSyncEvent) => typeof event.type === 'string',
    'room-state-change': (state: LiveRoomState) => typeof state.videoTimestamp === 'number',
    'sync-state-change': (status: LiveSyncStatusEvent) => typeof status.status === 'string',
    'playback-sync': (update: LivePlaybackSync) => typeof update.action === 'string',
    'cue-triggered': (payload: CueTriggeredPayload) => typeof payload.cueId === 'string',
    'node-entered': (payload: NodeEnteredPayload) => typeof payload.nodeId === 'string',
    'decision-submitted': (payload: DecisionSubmittedPayload) =>
      typeof payload.decision.cueId === 'string',
    'poll-tally': (payload: PollTallyPayload) =>
      typeof payload.counts === 'object' && payload.counts !== null,
    'presence-update': (payload: PresenceUpdatePayload) => Array.isArray(payload.participants),
  },
  props: {
    videoUrl: { type: String, required: true },
    onAnalyticsEvent: {
      type: Function as PropType<(event: AnalyticsEvent, payload?: AnalyticsPayload) => void>,
    },
    cues: { type: Array as PropType<CuePoint[]> },
    translations: { type: Object as PropType<Translations> },
    autoplay: { type: Boolean, default: false },
    loop: { type: Boolean, default: false },
    locale: { type: String, default: 'en' },
    targetElementId: { type: String },
    liveSync: { type: Object as PropType<LiveSyncConfig> },
    decisionAdapter: { type: Object as PropType<DecisionAdapter> },
    protection: { type: Object as PropType<PlayerProtectionConfig> },
  },
  setup(props, { attrs, emit, expose }) {
    const playerRef = ref<IVLabsPlayer | null>(null);
    let detachListeners: (() => void) | null = null;
    let isUnmounted = false;

    const hookRefs = useProtectionHookRefs(() => props.protection);

    const playerTargetId =
      props.targetElementId || `ivlabs-player-${Math.random().toString(36).slice(2, 11)}`;

    const initializePlayer = () => {
      if (isUnmounted || playerRef.value) {
        return;
      }

      const targetElement = document.getElementById(playerTargetId);
      if (!targetElement) {
        console.error(`IVLabsPlayer target element with ID '${playerTargetId}' not found.`);
        return;
      }

      try {
        const playerConfig = buildPlayerConfig(props, attrs, hookRefs);
        const player = new IVLabsPlayer(playerTargetId, playerConfig);
        playerRef.value = player;

        detachListeners = attachPlayerEventListeners(player, {
          onAnalyticsEvent: (event, payload) => {
            emit('analytics-event', event, payload);
          },
          onLiveSyncEvent: (event) => {
            emit('live-sync-event', event);
            switch (event.type) {
              case 'room:state':
                emit('room-state-change', event.payload);
                break;
              case 'playback:sync':
                emit('playback-sync', event.payload);
                break;
              case 'cue:triggered':
                emit('cue-triggered', event.payload);
                break;
              case 'node:entered':
                emit('node-entered', event.payload);
                break;
              case 'decision:submitted':
                emit('decision-submitted', event.payload);
                break;
              case 'poll:tally':
                emit('poll-tally', event.payload);
                break;
              case 'analytics:updated':
                emit('live-analytics-update', event.payload.data);
                break;
              case 'presence:update':
                emit('presence-update', event.payload);
                break;
            }
          },
          onLiveSyncStatus: (status) => {
            emit('sync-state-change', status);
          },
        });

        if (props.cues) {
          player.loadCues(props.cues);
        }

        if (props.translations) {
          player.loadTranslations(props.locale, props.translations);
        }
      } catch (error) {
        console.error('Error initializing IVLabsPlayer:', error);
      }
    };

    onMounted(() => {
      nextTick(() => {
        initializePlayer();
      });
    });

    onUnmounted(() => {
      isUnmounted = true;
      detachListeners?.();
      detachListeners = null;
      hookRefs.onStreamTokenExpiring.value = undefined;
      hookRefs.resolveMediaRequest.value = undefined;
      hookRefs.onProtectionEvent.value = undefined;
      if (playerRef.value) {
        playerRef.value.destroy();
        playerRef.value = null;
      }
    });

    watch(
      () => props.cues,
      (newCues) => {
        if (playerRef.value && newCues) {
          playerRef.value.loadCues(newCues);
        }
      },
      { deep: true },
    );

    watch(
      () => props.translations,
      (newTranslations) => {
        if (playerRef.value && newTranslations) {
          playerRef.value.loadTranslations(props.locale, newTranslations);
        }
      },
      { deep: true },
    );

    const syncToLive = (): void => {
      playerRef.value?.syncToLive();
    };

    expose({ playerRef, syncToLive });

    return { playerRef, syncToLive, playerTargetId };
  },
  render() {
    if (this.targetElementId) {
      return null;
    }

    return h('div', {
      id: this.playerTargetId,
      style: { width: '100%', height: 'auto' },
      'data-testid': 'interactive-video-container',
    });
  },
});

export default InteractiveVideo;
