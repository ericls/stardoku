import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

/**
 * Game haptics. On Android we use the system's view haptics (`performAndroidHapticsAsync`): they
 * respect the user's system haptic settings, need no VIBRATE permission, and are tuned per device,
 * which keeps them subtle on low-end phones. Some types throw on older API levels, so each event
 * picks the best type available for the running version.
 */
let enabled = true;

export function setHapticsEnabled(value: boolean): void {
  enabled = value;
}

const androidApi = Platform.OS === 'android' ? Number(Platform.Version) : 0;
const API_R = 30;
const API_U = 34;

const A = Haptics.AndroidHaptics;

function android(type: Haptics.AndroidHaptics): void {
  Haptics.performAndroidHapticsAsync(type).catch(() => {});
}

function fire(ios: () => Promise<void>, androidType: () => Haptics.AndroidHaptics): void {
  if (!enabled) return;
  if (Platform.OS === 'android') android(androidType());
  else ios().catch(() => {});
}

export const haptics = {
  /** X placed or removed, including each new cell in a drag. */
  selection(): void {
    fire(
      () => Haptics.selectionAsync(),
      () => (androidApi >= API_U ? A.Segment_Frequent_Tick : A.Clock_Tick),
    );
  },
  star(): void {
    fire(
      () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium),
      () => A.Virtual_Key,
    );
  },
  conflict(): void {
    fire(
      () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
      () => (androidApi >= API_R ? A.Reject : A.Long_Press),
    );
  },
  success(): void {
    fire(
      () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
      () => (androidApi >= API_R ? A.Confirm : A.Long_Press),
    );
  },
};
