import { defineComponent, onUnmounted, onMounted, ref, watch, h, PropType, nextTick } from 'vue';
import {
  IVLabsPlayer,
  PlayerConfig,
  CuePoint,
  Translations,
  AnalyticsEvent,
  AnalyticsPayload,
  DecisionAdapter,
  LivePlaybackSync,
  LiveRoomState,
  LiveSyncConfig,
  LiveSyncEvent,
  LiveSyncStatusEvent,
  PlayerProtectionConfig,
} from '@interactive-video-labs/core';

export type {
  Decision,
  DecisionAdapter,
  AnalyticsEvent,
  AnalyticsPayload,
  LivePlaybackSync,
  LiveRoomState,
  LiveSyncAdapter,
  LiveSyncClientMessage,
  LiveSyncConfig,
  LiveSyncEvent,
  LiveSyncRole,
  LiveSyncStatus,
  LiveSyncStatusEvent,
  PlaybackProgress,
  PlayerProtectionConfig,
  RemoteApiDecisionAdapterOptions,
  RemoteApiSyncEvent,
  RemoteApiSyncOperation,
  StreamTokenRefreshResult,
  WebSocketSyncTransportOptions,
} from '@interactive-video-labs/core';

export type WatermarkConfig = NonNullable<PlayerProtectionConfig['watermark']>;

/**
 * Props for the InteractiveVideo component.
 */
export interface InteractiveVideoProps extends Omit<
  PlayerConfig,
  'videoUrl' | 'cues' | 'translations' | 'targetElementId'
> {
  /**
   * The URL of the video to be loaded.
   */
  videoUrl: string;
  /**
   * Callback function for analytics events.
   * @param event The name of the event.
   * @param payload The data associated with the event.
   */
  onAnalyticsEvent?: (event: AnalyticsEvent, payload?: AnalyticsPayload) => void;
  /**
   * An array of cue points for interactive events.
   */
  cues?: CuePoint[];
  /**
   * An object containing translations for the player.
   */
  translations?: Translations;
  /**
   * Optional live synchronization settings. This is read when the player is initialized.
   */
  liveSync?: LiveSyncConfig;
  /**
   * Optional adapter for persisting user decisions. This is read when the player is initialized.
   */
  decisionAdapter?: DecisionAdapter;
  /**
   * Optional client-side deterrents, watermark, and signed-stream refresh settings.
   */
  protection?: PlayerProtectionConfig;
}

/**
 * A Vue component that wraps the IVLabsPlayer to provide interactive video capabilities.
 * It handles the lifecycle of the player, including initialization, updates, and destruction.
 */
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
    'cue-triggered': (payload: Extract<LiveSyncEvent, { type: 'cue:triggered' }>['payload']) =>
      typeof payload.cueId === 'string',
    'node-entered': (payload: Extract<LiveSyncEvent, { type: 'node:entered' }>['payload']) =>
      typeof payload.nodeId === 'string',
    'decision-submitted': (
      payload: Extract<LiveSyncEvent, { type: 'decision:submitted' }>['payload'],
    ) => typeof payload.decision.cueId === 'string',
    'poll-tally': (payload: Extract<LiveSyncEvent, { type: 'poll:tally' }>['payload']) =>
      typeof payload.counts === 'object' && payload.counts !== null,
    'presence-update': (payload: Extract<LiveSyncEvent, { type: 'presence:update' }>['payload']) =>
      Array.isArray(payload.participants),
  },
  props: {
    /**
     * The URL of the video to be loaded.
     */
    videoUrl: { type: String, required: true },
    /**
     * Callback function for analytics events.
     */
    onAnalyticsEvent: {
      type: Function as PropType<(event: AnalyticsEvent, payload?: AnalyticsPayload) => void>,
    },
    /**
     * An array of cue points for interactive events.
     */
    cues: { type: Array as PropType<CuePoint[]> },
    /**
     * An object containing translations for the player.
     */
    translations: { type: Object as PropType<Translations> },
    /**
     * Whether the video should start playing automatically.
     */
    autoplay: { type: Boolean, default: false },
    /**
     * Whether the video should loop.
     */
    loop: { type: Boolean, default: false },
    /**
     * The locale to be used for the player.
     */
    locale: { type: String, default: 'en' },
    /**
     * The ID of the target HTML element where the player will be mounted.
     */
    targetElementId: { type: String },
    /**
     * Optional live synchronization settings.
     */
    liveSync: { type: Object as PropType<LiveSyncConfig> },
    /**
     * Optional adapter for persisting user decisions.
     */
    decisionAdapter: { type: Object as PropType<DecisionAdapter> },
    /**
     * Optional client-side deterrents, watermark, and signed-stream refresh settings.
     */
    protection: { type: Object as PropType<PlayerProtectionConfig> },
  },
  /**
   * The setup function for the component.
   * @param props The component's props.
   * @param attrs The component's attributes.
   * @param expose Function to expose properties to the parent component.
   * @returns A render function that creates the component's DOM structure.
   */
  setup(props, { attrs, emit, expose }) {
    const playerRef = ref<IVLabsPlayer | null>(null);
    const unsubscribeLiveSync: Array<() => void> = [];
    let isUnmounted = false;

    // Determine the ID to be used by the IVLabsPlayer.
    // If targetElementId is provided, use it directly.
    // Otherwise, generate a unique ID for the div rendered by this component.
    const playerTargetId =
      props.targetElementId || `ivlabs-player-${Math.random().toString(36).substr(2, 9)}`;

    const initializePlayer = () => {
      if (isUnmounted || playerRef.value) {
        return; // Player already initialized
      }

      // Ensure the target element exists in the DOM before proceeding.
      const targetElement = document.getElementById(playerTargetId);
      if (!targetElement) {
        console.error(`IVLabsPlayer target element with ID '${playerTargetId}' not found.`);
        return;
      }

      const playerConfig: PlayerConfig = {
        ...attrs,
        videoUrl: props.videoUrl,
        autoplay: props.autoplay,
        loop: props.loop,
        locale: props.locale,
        liveSync: props.liveSync,
        decisionAdapter: props.decisionAdapter,
        protection: props.protection
          ? {
              ...props.protection,
              ...(props.protection.onStreamTokenExpiring
                ? {
                    onStreamTokenExpiring: (context) => {
                      const onStreamTokenExpiring = props.protection?.onStreamTokenExpiring;
                      if (!onStreamTokenExpiring) {
                        throw new Error(
                          'protection.onStreamTokenExpiring was removed before the stream token expired.',
                        );
                      }
                      return onStreamTokenExpiring(context);
                    },
                  }
                : {}),
            }
          : undefined,
      };

      try {
        // Pass the ID of the target element, not the element itself.
        const player = new IVLabsPlayer(playerTargetId, playerConfig);
        playerRef.value = player;

        const eventsToRegister: AnalyticsEvent[] = [
          'PLAYER_LOADED',
          'VIDEO_STARTED',
          'VIDEO_PAUSED',
          'VIDEO_ENDED',
          'CUE_TRIGGERED',
          'INTERACTION_COMPLETED',
          'ERROR',
        ];

        eventsToRegister.forEach((event) => {
          player.on(event, (payload?: AnalyticsPayload) => {
            emit('analytics-event', event, payload);
          });
        });

        unsubscribeLiveSync.push(
          player.onLiveSyncEvent((event) => {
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
          }),
          player.onLiveSyncStatus((status) => {
            emit('sync-state-change', status);
          }),
        );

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
      // Delay initialization to ensure the DOM is ready
      nextTick(() => {
        initializePlayer();
      });
    });

    onUnmounted(() => {
      isUnmounted = true;
      unsubscribeLiveSync.splice(0).forEach((unsubscribe) => unsubscribe());
      if (playerRef.value) {
        playerRef.value.destroy();
        playerRef.value = null;
      }
    });

    /**
     * Watches for changes in the cues prop and reloads them in the player.
     */
    watch(
      () => props.cues,
      (newCues) => {
        if (playerRef.value && newCues) {
          playerRef.value.loadCues(newCues);
        }
      },
      { deep: true },
    );

    /**
     * Watches for changes in the translations prop and reloads them in the player.
     */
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
