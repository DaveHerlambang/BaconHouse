import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useEffect } from 'react';
import { Platform } from 'react-native';

const TAG = 'baconhouse-cook-mode';

/**
 * Keeps the screen on for as long as it is mounted. Unsupported browsers are left as they are.
 */
export function KeepScreenAwake() {
  useEffect(() => {
    let mounted = true;
    const release = () => {
      void deactivateKeepAwake(TAG).catch(() => {});
    };
    const activate = () => {
      activateKeepAwakeAsync(TAG)
        .then(() => {
          // Closed while the request was still pending
          if (!mounted) release();
        })
        .catch(() => {});
    };
    activate();

    // Browsers drop the wake lock whenever the tab is hidden, so ask again on return
    const onVisible = () => {
      if (document.visibilityState === 'visible') activate();
    };
    const isWeb = Platform.OS === 'web' && typeof document !== 'undefined';
    if (isWeb) document.addEventListener('visibilitychange', onVisible);

    return () => {
      mounted = false;
      if (isWeb) document.removeEventListener('visibilitychange', onVisible);
      release();
    };
  }, []);

  return null;
}
