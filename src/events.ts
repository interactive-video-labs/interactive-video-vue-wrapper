import type {
  AnalyticsEvent,
  AnalyticsPayload,
  IVLabsPlayer,
  LiveSyncEvent,
  LiveSyncStatusEvent,
} from '@interactive-video-labs/core';

export const ANALYTICS_EVENTS: AnalyticsEvent[] = [
  'PLAYER_LOADED',
  'VIDEO_STARTED',
  'VIDEO_PAUSED',
  'VIDEO_ENDED',
  'CUE_TRIGGERED',
  'INTERACTION_COMPLETED',
  'ERROR',
];

export interface PlayerEventHandlers {
  onAnalyticsEvent: (event: AnalyticsEvent, payload?: AnalyticsPayload) => void;
  onLiveSyncEvent: (event: LiveSyncEvent) => void;
  onLiveSyncStatus: (status: LiveSyncStatusEvent) => void;
}

/**
 * Registers analytics and LiveSync listeners on an IVLabsPlayer instance
 * and returns a cleanup function that unsubscribes all registered listeners.
 */
export function attachPlayerEventListeners(
  player: IVLabsPlayer,
  handlers: PlayerEventHandlers,
): () => void {
  const unsubscribers: Array<() => void> = [];

  ANALYTICS_EVENTS.forEach((event) => {
    const listener = (payload?: AnalyticsPayload) => {
      handlers.onAnalyticsEvent(event, payload);
    };
    player.on(event, listener);

    const playerWithOff = player as IVLabsPlayer & {
      off?: (eventName: AnalyticsEvent, cb: (payload?: AnalyticsPayload) => void) => void;
    };
    if (typeof playerWithOff.off === 'function') {
      unsubscribers.push(() => playerWithOff.off?.(event, listener));
    }
  });

  unsubscribers.push(
    player.onLiveSyncEvent(handlers.onLiveSyncEvent),
    player.onLiveSyncStatus(handlers.onLiveSyncStatus),
  );

  return () => {
    unsubscribers.splice(0).forEach((unsubscribe) => unsubscribe());
  };
}
