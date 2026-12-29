# @interactive-video-labs/vue

<p align="center">
  <img src="https://interactive-video-labs.github.io/img/logo.svg" width="200px" alt="Interactive Video Labs Logo" />
</p>
<p align="center">
  <img src="https://img.shields.io/npm/v/@interactive-video-labs/vue" alt="NPM Version" />
  <img src="https://img.shields.io/npm/l/@interactive-video-labs/vue" alt="NPM License" />
  <img src="https://img.shields.io/npm/d18m/@interactive-video-labs/vue?style=flat-square" alt="NPM Downloads" />
  <a href="https://github.com/interactive-video-labs/interactive-video-vue-wrapper/actions">
    <img src="https://github.com/interactive-video-labs/interactive-video-vue-wrapper/actions/workflows/release.yml/badge.svg" alt="Build Status" />
  </a>
  <a href="CODE_OF_CONDUCT.md">
    <img src="https://img.shields.io/badge/code_of_conduct-enforced-blue.svg" alt="Code of Conduct Enforced" />
  </a>
  <a href="SECURITY.md">
    <img src="https://img.shields.io/badge/security-policy-blue.svg" alt="Security Policy" />
  </a>
  <a href="https://github.com/interactive-video-labs/interactive-video-vue-wrapper/stargazers">
    <img src="https://img.shields.io/github/stars/interactive-video-labs/interactive-video-vue-wrapper?style=social" alt="GitHub Stars" />
  </a>
  <a href="https://github.com/interactive-video-labs/interactive-video-vue-wrapper/issues">
    <img src="https://img.shields.io/github/issues/interactive-video-labs/interactive-video-vue-wrapper" alt="Open Issues" />
  </a>
  <a href="https://github.com/interactive-video-labs/interactive-video-vue-wrapper/commits">
    <img src="https://img.shields.io/github/last-commit/interactive-video-labs/interactive-video-vue-wrapper" alt="Last Commit" />
  </a>
</p>

Welcome to `@interactive-video-labs/vue` — a lightweight Vue 3 wrapper around the `@interactive-video-labs/core` engine for cue-driven interactive video experiences.

This wrapper enables seamless integration of interactive video players into Vue applications using idiomatic Vue components and bindings, while staying close to the underlying core engine API.

---

## Features

- **Declarative Props**: Control the player via reactive Vue props.
- **Event Handling**: Handle core analytics through a callback or Vue event listener.
- **Live Session Sync**: Pass a core `LiveSyncAdapter` and listen to typed live room events.
- **Decision Persistence**: Supply a core `DecisionAdapter` without coupling Vue to a backend.
- **Stream Protection & Failover**: Configure client-side deterrents, watermarking, proactive signed-URL pre-fetching, multi-CDN `fallbackUrls`, bounded `401`/`403` recovery, and host-decoupled request/event hooks.
- **Reactive Protection Hooks**: `onStreamTokenExpiring`, `resolveMediaRequest`, and `onProtectionEvent` are routed through Vue `ref` indirection so replacing callbacks never recreates `IVLabsPlayer`.
- **Dynamic Content**: Update cue points and translations on the fly.
- **Direct Player Access**: Get direct access to the underlying `@interactive-video-labs/core` player instance and `syncToLive()`.
- **TypeScript Support**: Fully typed with re-exported core, live-sync, protection, and delivery types.

## Installation

Install the package and its peer dependencies using your favorite package manager.
The wrapper requires `@interactive-video-labs/core` version `^0.4.0` and `vue` version `^3.0.0`.

```bash
# With pnpm
pnpm add @interactive-video-labs/vue @interactive-video-labs/core vue

# With npm
npm install @interactive-video-labs/vue @interactive-video-labs/core vue

# With yarn
yarn add @interactive-video-labs/vue @interactive-video-labs/core vue
```

## Basic Usage

Here's a simple example of how to use the `InteractiveVideo` component in your Vue 3 application.

```vue
<script setup>
import { ref } from 'vue';
import InteractiveVideo from '@interactive-video-labs/vue';
import '@interactive-video-labs/core/dist/style.css'; // Don't forget to import the styles

const videoUrl = ref('https://example.com/my-video.mp4');
const cues = ref([
  {
    time: 10,
    payload: { type: 'text', content: 'This is a timed message!' },
  },
  {
    time: 25,
    payload: { type: 'quiz', question: 'What is Vue?' },
  },
]);

function handleAnalyticsEvent(event, payload) {
  console.log('Analytics Event:', event, payload);
}
</script>

<template>
  <InteractiveVideo
    :video-url="videoUrl"
    :cues="cues"
    :on-analytics-event="handleAnalyticsEvent"
    autoplay
    loop
  />
</template>
```

### Live Session Sync and Decision Persistence

The wrapper accepts the core `liveSync` configuration and `decisionAdapter` as initialization
props. They are passed through to `IVLabsPlayer` and do not recreate the player when changed.
Create the adapters before mounting the component; the player disconnects its live sync transport
when the component unmounts.

```vue
<script setup lang="ts">
import { ref } from 'vue';
import InteractiveVideo from '@interactive-video-labs/vue';
import type { LiveSyncConfig } from '@interactive-video-labs/vue';
import { RemoteApiDecisionAdapter, WebSocketSyncTransport } from '@interactive-video-labs/core';

const player = ref<InstanceType<typeof InteractiveVideo> | null>(null);
const decisionAdapter = new RemoteApiDecisionAdapter({
  baseUrl: 'https://api.example.com/v1',
  sessionId: 'workshop-123',
  userId: 'student-456',
});
const liveSync: LiveSyncConfig = {
  adapter: new WebSocketSyncTransport({
    url: 'wss://live.example.com/sessions',
    roomId: 'workshop-123',
    clientId: 'student-456',
  }),
  role: 'participant',
  driftToleranceSeconds: 0.75,
};

function handlePollTally(payload: { cueId?: string; counts: Record<string, number> }) {
  console.log('Live poll tally:', payload);
}
</script>

<template>
  <InteractiveVideo
    ref="player"
    video-url="https://example.com/workshop.mp4"
    :live-sync="liveSync"
    :decision-adapter="decisionAdapter"
    @room-state-change="console.log('Room state:', $event)"
    @playback-sync="console.log('Playback update:', $event)"
    @poll-tally="handlePollTally"
    @presence-update="console.log('Presence:', $event)"
  />
  <button type="button" @click="player?.syncToLive()">Sync to Live</button>
</template>
```

The component also emits `sync-state-change`, `cue-triggered`, `node-entered`,
`decision-submitted`, `live-analytics-update`, and the complete `live-sync-event` union. The
live sync and decision adapter types are re-exported from
`@interactive-video-labs/vue`; concrete transports and persistence adapters are provided by core.

### Protection, Pre-fetch, Multi-CDN Failover, and Signed-Stream Refresh

Pass Core's expanded protection options through the `protection` prop to enable client-side
download deterrents, a watermark, proactive signed-URL background pre-fetching, multi-CDN
failover (`fallbackUrls`), bounded `401`/`403` recovery, and host-decoupled request/event hooks.

The `onStreamTokenExpiring`, `resolveMediaRequest`, and `onProtectionEvent` hooks are routed
through Vue `ref` indirection. When any of those callbacks are replaced reactively, the existing
player invokes the latest function without being destroyed and recreated. All listeners and hook
references are cleaned up on unmount.

```vue
<script setup lang="ts">
import {
  InteractiveVideo,
  type MediaRequestContext,
  type PlayerProtectionConfig,
  type ProtectionEvent,
  type StreamTokenRefreshContext,
} from '@interactive-video-labs/vue';

const protectionConfig: PlayerProtectionConfig = {
  preventContextMenu: true,
  disableDownloadAttribute: true,
  disablePictureInPicture: true,
  blockSaveShortcut: true,
  watermark: {
    enabled: true,
    text: 'user_1042 • session_89a',
    opacity: 0.15,
  },
  expiresAt: Date.now() + 5 * 60 * 1000,
  refreshBeforeExpiryMs: 30_000,
  prefetchLeadMs: 20_000,
  fallbackUrls: [
    { id: 'cdn-b', url: 'https://cdn-b.example.com/streams/lesson-1/master.m3u8' },
  ],
  cdnCooldownMs: 15_000,
  maxUnauthorizedRetries: 2,
  onStreamTokenExpiring: async (context: StreamTokenRefreshContext) => {
    const res = await fetch('/api/ivl/stream-token/refresh', {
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
    if (!res.ok) {
      throw new Error('Unable to refresh the stream token.');
    }
    return res.json(); // { signedUrl, expiresAt?, fallbackUrls? }
  },
  resolveMediaRequest: (context: MediaRequestContext) => {
    if (context.kind === 'segment') {
      return { credentials: 'include' };
    }
    return undefined;
  },
  onProtectionEvent: (event: ProtectionEvent) => {
    console.log('Protection event:', event.type, event.detail);
  },
};
</script>

<template>
  <InteractiveVideo
    :cues="[]"
    :protection="protectionConfig"
    video-url="https://cdn-a.example.com/streams/lesson-1/master.m3u8?token=initial_token"
  />
</template>
```

> **Note:** Client-side protections (context-menu guards, download/PiP restrictions, shortcuts, and watermarks) are deterrents only and are not a substitute for server-side access controls, token validation, or DRM.

## Exported Types

In addition to `InteractiveVideo`, the package re-exports TypeScript types for props, events, live sync, decision adapters, protection, and stream delivery:

- **Protection & Delivery**: `PlayerProtectionConfig`, `ProtectionConfig`, `WatermarkConfig`, `PlayerProtectionWatermarkConfig`, `CdnCandidate`, `RefreshReason`, `StreamTokenRefreshContext`, `StreamTokenRefreshResult`, `MediaRequestKind`, `MediaRequestContext`, `MediaRequestOverride`, `ProtectionEventType`, `ProtectionEvent`
- **Live Sync & Decisions**: `Decision`, `DecisionAdapter`, `LivePlaybackSync`, `LiveRoomState`, `LiveSyncAdapter`, `LiveSyncClientMessage`, `LiveSyncConfig`, `LiveSyncEvent`, `LiveSyncRole`, `LiveSyncStatus`, `LiveSyncStatusEvent`, `PlaybackProgress`, `RemoteApiDecisionAdapterOptions`, `RemoteApiSyncEvent`, `RemoteApiSyncOperation`, `WebSocketSyncTransportOptions`
- **Component & Analytics**: `InteractiveVideoProps`, `InteractiveVideoEmits`, `AnalyticsEvent`, `AnalyticsPayload`, `CueTriggeredPayload`, `NodeEnteredPayload`, `DecisionSubmittedPayload`, `PollTallyPayload`, `PresenceUpdatePayload`

## API Reference

### Props

The component accepts the following props:

| Prop               | Type                                                          | Required | Default | Description                                                                                 |
| ------------------ | ------------------------------------------------------------- | -------- | ------- | ------------------------------------------------------------------------------------------- |
| `videoUrl`         | `string`                                                      | `true`   | -       | The URL of the video to be loaded.                                                          |
| `cues`             | `CuePoint[]`                                                  | `false`  | `[]`    | An array of cue points for interactive events. Can be updated dynamically.                  |
| `translations`     | `Translations`                                                | `false`  | `{}`    | An object containing translations for the player UI.                                        |
| `onAnalyticsEvent` | `(event: AnalyticsEvent, payload?: AnalyticsPayload) => void` | `false`  | -       | Callback function for analytics events emitted by the player.                               |
| `autoplay`         | `boolean`                                                     | `false`  | `false` | Whether the video should start playing automatically.                                       |
| `loop`             | `boolean`                                                     | `false`  | `false` | Whether the video should loop.                                                              |
| `locale`           | `string`                                                      | `false`  | `'en'`  | The locale to be used for the player (e.g., 'en', 'es').                                    |
| `liveSync`         | `LiveSyncConfig`                                              | `false`  | -       | Core live sync adapter and synchronization options, read at initialization.                 |
| `decisionAdapter`  | `DecisionAdapter`                                             | `false`  | -       | Core adapter used to persist user decisions, read at initialization.                        |
| `protection`       | `PlayerProtectionConfig`                                      | `false`  | -       | Core deterrents, watermark, pre-fetch, multi-CDN failover, recovery, and ref-backed hooks.  |

Any additional attributes passed to the component will be forwarded to the underlying `@interactive-video-labs/core` player configuration.

### Events

Core analytics events are available through both the legacy `onAnalyticsEvent` callback and the
`analytics-event` component event. Live analytics updates use `live-analytics-update`.

**Available Events:**

- `PLAYER_LOADED`
- `VIDEO_STARTED`
- `VIDEO_PAUSED`
- `VIDEO_ENDED`
- `CUE_TRIGGERED`
- `INTERACTION_COMPLETED`
- `ERROR`

**Example:**

```js
function handleAnalyticsEvent(event, payload) {
  switch (event) {
    case 'CUE_TRIGGERED':
      console.log('A cue was triggered at:', payload.cue.time);
      break;
    case 'ERROR':
      console.error('Player error:', payload.error);
      break;
  }
}
```

### Exposing the Player Instance

If you need to call methods on the player instance directly, you can get a reference to it using a `ref` on the component.

```vue
<script setup>
import { ref, onMounted } from 'vue';
import InteractiveVideo from '@interactive-video-labs/vue';
import '@interactive-video-labs/core/dist/style.css';

const videoPlayer = ref(null);

onMounted(() => {
  // The player instance is available on videoPlayer.value.playerRef
  if (videoPlayer.value) {
    const corePlayer = videoPlayer.value.playerRef;
    corePlayer.play();
  }
});
</script>

<template>
  <InteractiveVideo ref="videoPlayer" video-url="https://example.com/my-video.mp4" />
</template>
```

---

## 🧑‍💻 For Developers

For detailed development setup, project structure, testing, build, and publishing instructions, please refer to our [Developer Guide](DEVELOPER.md).

---

## Contributing

Contributions are welcome! Please read our [Contributing Guidelines](CONTRIBUTING.md) to get started.

## Security

To report a security vulnerability, please follow our [Security Policy](SECURITY.md).

## License

This project is licensed under the MIT License. See the [LICENSE](LICENSE) file for details.