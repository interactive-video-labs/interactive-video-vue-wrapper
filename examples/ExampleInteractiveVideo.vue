<template>
  <section class="example-container">
    <h2>Remote Player Configuration</h2>
    <p>
      Loads player configuration from JSON, pairs <code>@interactive-video-labs/vue</code> with a
      <code>@interactive-video-labs/core</code> decision adapter, and attaches runtime-only
      protection hooks without recreating the player.
    </p>

    <div v-if="remoteConfig" class="toolbar">
      <button type="button" @click="handleSyncToLive">Sync to Live</button>
      <button type="button" @click="handleLogPlayerState">Log Player State</button>
      <button type="button" @click="handleClearDecisions">Clear Saved Decisions</button>
    </div>

    <p v-if="remoteConfigError" role="alert">
      Unable to load player configuration: {{ remoteConfigError }}
    </p>

    <InteractiveVideo
      v-else-if="remoteConfig"
      ref="playerComponentRef"
      :video-url="remoteConfig.videoUrl"
      :cues="remoteConfig.cues"
      :translations="remoteConfig.translations"
      :decision-adapter="decisionAdapter"
      :protection="mergedProtection"
      :locale="remoteConfig.locale ?? 'en'"
      :autoplay="remoteConfig.autoplay ?? false"
      :loop="remoteConfig.loop ?? false"
      :initial-state="remoteConfig.initialState"
      :debugger="remoteConfig.debugger ?? false"
      style="width: 600px; height: 337.5px; border: 1px solid purple"
      @analytics-event="handleAnalyticsEvent"
      @sync-state-change="handleSyncStateChange"
      @live-sync-event="handleLiveSyncEvent"
    />

    <p v-else>Loading player configuration...</p>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import {
  IVLabsPlayer,
  LocalStorageDecisionAdapter,
  type CuePoint,
  type Translations,
  type MediaRequestContext,
  type ProtectionEvent,
  type StreamTokenRefreshContext,
} from '@interactive-video-labs/core';
import InteractiveVideo, {
  type AnalyticsEvent,
  type AnalyticsPayload,
  type InteractiveVideoProps,
  type LiveSyncEvent,
  type LiveSyncStatusEvent,
  type PlayerProtectionConfig,
} from '../dist';

const PLAYER_CONFIG_URL =
  'https://interactive-video-labs.github.io/data/ivlabs-player-config.json';

interface RemotePlayerConfig {
  videoUrl: string;
  autoplay?: boolean;
  loop?: boolean;
  protection?: Omit<
    PlayerProtectionConfig,
    'onStreamTokenExpiring' | 'resolveMediaRequest' | 'onProtectionEvent'
  >;
  cues?: CuePoint[];
  initialState?: string;
  debugger?: boolean;
  locale?: string;
  translations?: Translations;
}

interface InteractiveVideoExposed {
  playerRef: { value: IVLabsPlayer | null };
  syncToLive: () => void;
}

const decisionAdapter = new LocalStorageDecisionAdapter();
const playerComponentRef = ref<InteractiveVideoExposed | null>(null);
const remoteConfig = ref<RemotePlayerConfig | null>(null);
const remoteConfigError = ref('');
const abortController = new AbortController();

function handleAnalyticsEvent(event: AnalyticsEvent, payload?: AnalyticsPayload) {
  console.log('Analytics Event:', event, payload);
}

function handleSyncStateChange(status: LiveSyncStatusEvent) {
  console.log('Sync State Change:', status);
}

function handleLiveSyncEvent(event: LiveSyncEvent) {
  console.log('Live Sync Event:', event.type, event.payload);
}

function handleSyncToLive() {
  playerComponentRef.value?.syncToLive();
}

function handleLogPlayerState() {
  const corePlayer = playerComponentRef.value?.playerRef.value;
  if (!corePlayer) {
    console.warn('IVLabsPlayer is not initialized yet.');
    return;
  }
  console.log('Core IVLabsPlayer instance:', corePlayer);
}

async function handleClearDecisions() {
  const adapterWithClear = decisionAdapter as LocalStorageDecisionAdapter & {
    clear?: () => Promise<void> | void;
  };
  if (typeof adapterWithClear.clear === 'function') {
    await adapterWithClear.clear();
    console.log('Cleared persisted decisions.');
  }
}

const mergedProtection = computed<InteractiveVideoProps['protection']>(() => {
  const base = remoteConfig.value?.protection;
  if (!base) {
    return undefined;
  }

  return {
    ...base,
    expiresAt: base.expiresAt ?? Date.now() + 60 * 60 * 1000,
    onStreamTokenExpiring: async (context: StreamTokenRefreshContext) => {
      const response = await fetch('/api/ivl/stream-token/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          videoUrl: context.videoUrl,
          reason: context.reason,
          currentTime: context.currentTime,
          failedUrl: context.failedUrl,
          statusCode: context.statusCode,
        }),
      });

      if (!response.ok) {
        throw new Error(`Token refresh failed with status ${response.status}`);
      }

      return response.json();
    },
    resolveMediaRequest: (context: MediaRequestContext) => {
      if (context.kind === 'segment') {
        return { credentials: 'include' };
      }
      return undefined;
    },
    onProtectionEvent: (event: ProtectionEvent) => {
      console.log('Protection Event:', event.type, event.detail);
    },
  };
});

async function loadRemoteConfig() {
  try {
    const response = await fetch(PLAYER_CONFIG_URL, {
      signal: abortController.signal,
    });
    if (!response.ok) {
      throw new Error(`Request failed with status ${response.status}`);
    }

    const config = (await response.json()) as RemotePlayerConfig;
    if (typeof config.videoUrl !== 'string' || config.videoUrl.length === 0) {
      throw new Error('The remote configuration is missing a valid videoUrl.');
    }

    remoteConfig.value = config;
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      return;
    }
    remoteConfigError.value =
      error instanceof Error ? error.message : 'An unknown error occurred.';
    console.error('Unable to load remote player configuration:', error);
  }
}

onMounted(loadRemoteConfig);

onBeforeUnmount(() => {
  abortController.abort();
});
</script>

<style scoped>
.example-container {
  margin-bottom: 20px;
}

.toolbar {
  display: flex;
  gap: 8px;
  margin-bottom: 12px;
}
</style>