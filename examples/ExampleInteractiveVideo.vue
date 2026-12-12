<template>
  <div>


    <h2> Remote Player Configuration</h2>
    <p>
      This example loads the player configuration from the supplied JSON URL and passes its settings
      to the `InteractiveVideo` component.
    </p>
    <p v-if="remoteConfigError" role="alert">
      Unable to load player configuration: {{ remoteConfigError }}
    </p>
    <InteractiveVideo
      v-else-if="remoteConfig"
      :video-url="remoteConfig.videoUrl"
      :cues="remoteConfig.cues"
      :translations="remoteConfig.translations"
      :protection="remoteConfig.protection"
      :locale="remoteConfig.locale"
      :initialState="remoteConfig.initialState"
      :debugger="remoteConfig.debugger"
      @analytics-event="handleAnalyticsEvent"
      style="width: 600px; height: 337.5px; border: 1px solid purple"
    />
    <p v-else>Loading player configuration...</p>
  </div>
</template>

<script lang="ts">
import { defineComponent, onMounted, ref } from 'vue';
import InteractiveVideo from '../src'; // Adjust path as needed
import type { CuePoint, PlayerProtectionConfig, Translations } from '@interactive-video-labs/core';

const PLAYER_CONFIG_URL = 'https://interactive-video-labs.github.io/data/ivlabs-player-config.json';

interface RemotePlayerConfig {
  videoUrl: string;
  protection?: PlayerProtectionConfig;
  cues?: CuePoint[];
  initialState?: string;
  debugger?: boolean;
  locale?: string;
  translations?: Translations;
}

export default defineComponent({
  name: 'ExampleInteractiveVideo',
  components: {
    InteractiveVideo,
  },
  setup() {
    const remoteConfig = ref<RemotePlayerConfig | null>(null);
    const remoteConfigError = ref('');

    const handleAnalyticsEvent = (event: string, payload?: any) => {
      console.log(`Analytics Event: ${event}`, payload);
    };

    const loadRemoteConfig = async () => {
      try {
        const response = await fetch(PLAYER_CONFIG_URL);
        if (!response.ok) {
          throw new Error(`Request failed with status ${response.status}`);
        }

        const config = (await response.json()) as RemotePlayerConfig;
        if (typeof config.videoUrl !== 'string') {
          throw new Error('The remote configuration is missing a valid videoUrl.');
        }

        remoteConfig.value = config;
      } catch (error) {
        remoteConfigError.value =
          error instanceof Error ? error.message : 'An unknown error occurred.';
        console.error('Unable to load remote player configuration:', error);
      }
    };

    onMounted(loadRemoteConfig);

    return {
      handleAnalyticsEvent,
      remoteConfig,
      remoteConfigError,

    };
  },
});
</script>

<style scoped>
div {
  margin-bottom: 20px;
}
</style>
