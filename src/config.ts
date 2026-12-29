import { ref, watch, type Ref } from 'vue';
import type { PlayerConfig } from '@interactive-video-labs/core';
import type { InteractiveVideoProps, PlayerProtectionConfig } from './types';

export interface ProtectionHookRefs {
  onStreamTokenExpiring: Ref<PlayerProtectionConfig['onStreamTokenExpiring']>;
  resolveMediaRequest: Ref<PlayerProtectionConfig['resolveMediaRequest']>;
  onProtectionEvent: Ref<PlayerProtectionConfig['onProtectionEvent']>;
}

/**
 * Creates refs for protection hooks and keeps them synced with reactive
 * `protection` prop updates without forcing IVLabsPlayer recreation.
 */
export function useProtectionHookRefs(
  getProtection: () => PlayerProtectionConfig | undefined,
): ProtectionHookRefs {
  const hooks: ProtectionHookRefs = {
    onStreamTokenExpiring: ref(getProtection()?.onStreamTokenExpiring),
    resolveMediaRequest: ref(getProtection()?.resolveMediaRequest),
    onProtectionEvent: ref(getProtection()?.onProtectionEvent),
  };

  watch(
    getProtection,
    (nextProtection) => {
      hooks.onStreamTokenExpiring.value = nextProtection?.onStreamTokenExpiring;
      hooks.resolveMediaRequest.value = nextProtection?.resolveMediaRequest;
      hooks.onProtectionEvent.value = nextProtection?.onProtectionEvent;
    },
    { deep: false },
  );

  return hooks;
}

type PlayerConfigInput = Pick<
  InteractiveVideoProps,
  'videoUrl' | 'autoplay' | 'loop' | 'locale' | 'liveSync' | 'decisionAdapter' | 'protection'
>;

/**
 * Builds PlayerConfig while routing protection hooks through stable wrapper
 * functions backed by refs so late callback swaps take effect immediately.
 */
export function buildPlayerConfig(
  props: PlayerConfigInput,
  attrs: Record<string, unknown>,
  hookRefs: ProtectionHookRefs,
): PlayerConfig {
  const protection = props.protection
    ? ({
        ...props.protection,
        ...(hookRefs.onStreamTokenExpiring.value || props.protection.onStreamTokenExpiring
          ? {
              onStreamTokenExpiring: (context) => {
                const handler = hookRefs.onStreamTokenExpiring.value;
                if (!handler) {
                  throw new Error(
                    'protection.onStreamTokenExpiring was removed before the stream token expired.',
                  );
                }
                return handler(context);
              },
            }
          : {}),
        ...(hookRefs.resolveMediaRequest.value || props.protection.resolveMediaRequest
          ? {
              resolveMediaRequest: (context) => hookRefs.resolveMediaRequest.value?.(context),
            }
          : {}),
        ...(hookRefs.onProtectionEvent.value || props.protection.onProtectionEvent
          ? {
              onProtectionEvent: (event) => hookRefs.onProtectionEvent.value?.(event),
            }
          : {}),
      } as PlayerConfig['protection'])
    : undefined;

  return {
    ...(attrs as Partial<PlayerConfig>),
    videoUrl: props.videoUrl,
    autoplay: props.autoplay,
    loop: props.loop,
    locale: props.locale,
    liveSync: props.liveSync,
    decisionAdapter: props.decisionAdapter,
    protection,
  };
}
