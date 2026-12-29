import type {
  AnalyticsEvent,
  AnalyticsPayload,
  CuePoint,
  DecisionAdapter,
  LiveSyncConfig,
  LiveSyncEvent,
  PlayerConfig,
  PlayerProtectionConfig as CorePlayerProtectionConfig,
  StreamTokenRefreshResult as CoreStreamTokenRefreshResult,
  StreamTokenRefreshContext,
  Translations,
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
  RemoteApiDecisionAdapterOptions,
  RemoteApiSyncEvent,
  RemoteApiSyncOperation,
  WebSocketSyncTransportOptions,
} from '@interactive-video-labs/core';

export type RefreshReason = 'prefetch' | 'expiring' | 'unauthorized' | 'cdn_failover';

export type MediaRequestKind = 'manifest' | 'segment' | 'media' | 'subtitle';

export interface CdnCandidate {
  id: string;
  url: string;
  expiresAt?: number | Date;
}

export type StreamTokenRefreshResult =
  | CoreStreamTokenRefreshResult
  | {
      signedUrl: string;
      expiresAt?: number | Date;
      fallbackUrls?: CdnCandidate[];
    };

export interface MediaRequestContext {
  url: string;
  kind: MediaRequestKind;
  attempt: number;
}

export interface MediaRequestOverride {
  url?: string;
  headers?: Record<string, string>;
  credentials?: RequestCredentials;
}

export type ProtectionEventType =
  | 'prefetch_started'
  | 'prefetch_succeeded'
  | 'prefetch_failed'
  | 'token_refreshed'
  | 'cdn_failover'
  | 'auth_recovery_retry'
  | 'auth_recovery_failed'
  | 'deterrent_triggered';

export interface ProtectionEvent {
  type: ProtectionEventType;
  detail?: Record<string, unknown>;
}

export interface WatermarkConfig {
  enabled: boolean;
  text: string;
  opacity?: number;
}

export type PlayerProtectionWatermarkConfig = WatermarkConfig;

type CoreProtectionBase = Omit<
  Partial<CorePlayerProtectionConfig>,
  'watermark' | 'onStreamTokenExpiring'
>;

export interface PlayerProtectionConfig extends CoreProtectionBase {
  preventContextMenu?: boolean;
  disableDownloadAttribute?: boolean;
  disablePictureInPicture?: boolean;
  blockSaveShortcut?: boolean;
  watermark?: WatermarkConfig;
  expiresAt?: number | Date;
  refreshBeforeExpiryMs?: number;
  onStreamTokenExpiring?: (
    context: StreamTokenRefreshContext,
  ) => string | StreamTokenRefreshResult | Promise<string | StreamTokenRefreshResult>;

  // Pre-fetch, multi-CDN & 401/403 recovery
  prefetchLeadMs?: number;
  fallbackUrls?: CdnCandidate[];
  cdnCooldownMs?: number;
  maxUnauthorizedRetries?: number;

  // Host-decoupled hooks
  resolveMediaRequest?: (
    context: MediaRequestContext,
  ) => MediaRequestOverride | void | Promise<MediaRequestOverride | void>;
  onProtectionEvent?: (event: ProtectionEvent) => void;
}

export type ProtectionConfig = PlayerProtectionConfig;

export interface InteractiveVideoProps extends Omit<
  PlayerConfig,
  'videoUrl' | 'cues' | 'translations' | 'targetElementId' | 'protection'
> {
  videoUrl: string;
  onAnalyticsEvent?: (event: AnalyticsEvent, payload?: AnalyticsPayload) => void;
  cues?: CuePoint[];
  translations?: Translations;
  liveSync?: LiveSyncConfig;
  decisionAdapter?: DecisionAdapter;
  protection?: PlayerProtectionConfig;
}

export type CueTriggeredPayload = Extract<LiveSyncEvent, { type: 'cue:triggered' }>['payload'];
export type NodeEnteredPayload = Extract<LiveSyncEvent, { type: 'node:entered' }>['payload'];
export type DecisionSubmittedPayload = Extract<
  LiveSyncEvent,
  { type: 'decision:submitted' }
>['payload'];
export type PollTallyPayload = Extract<LiveSyncEvent, { type: 'poll:tally' }>['payload'];
export type PresenceUpdatePayload = Extract<LiveSyncEvent, { type: 'presence:update' }>['payload'];
