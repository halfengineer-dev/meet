import { Platform } from 'react-native';
import {
  check,
  openSettings,
  PERMISSIONS,
  Permission,
  PermissionStatus,
  request,
  requestNotifications,
  checkNotifications,
  RESULTS,
} from 'react-native-permissions';

export type AppPermissionKey = 'camera' | 'microphone' | 'bluetooth';

function getNativePermission(key: AppPermissionKey): Permission | null {
  if (Platform.OS === 'ios') {
    if (key === 'camera') return PERMISSIONS.IOS.CAMERA;
    if (key === 'microphone') return PERMISSIONS.IOS.MICROPHONE;
    if (key === 'bluetooth') return PERMISSIONS.IOS.BLUETOOTH;
    return null;
  }

  if (key === 'camera') return PERMISSIONS.ANDROID.CAMERA;
  if (key === 'microphone') return PERMISSIONS.ANDROID.RECORD_AUDIO;
  if (key === 'bluetooth') {
    return Number(Platform.Version) >= 31 ? PERMISSIONS.ANDROID.BLUETOOTH_CONNECT : null;
  }
  return null;
}

export async function checkPermissionStatus(key: AppPermissionKey): Promise<PermissionStatus> {
  const perm = getNativePermission(key);
  if (!perm) {
    return RESULTS.GRANTED;
  }
  return check(perm);
}

export async function requestAppPermission(key: AppPermissionKey): Promise<PermissionStatus> {
  const perm = getNativePermission(key);
  if (!perm) {
    return RESULTS.GRANTED;
  }
  return request(perm);
}

export async function ensureMeetingMediaPermissions(): Promise<{
  granted: boolean;
  blocked: Array<'camera' | 'microphone'>;
  denied: Array<'camera' | 'microphone'>;
}> {
  const camCurrent = await checkPermissionStatus('camera');
  const micCurrent = await checkPermissionStatus('microphone');

  const camStatus =
    camCurrent === RESULTS.GRANTED || camCurrent === RESULTS.LIMITED
      ? camCurrent
      : camCurrent === RESULTS.BLOCKED
        ? RESULTS.BLOCKED
        : await requestAppPermission('camera');

  const micStatus =
    micCurrent === RESULTS.GRANTED || micCurrent === RESULTS.LIMITED
      ? micCurrent
      : micCurrent === RESULTS.BLOCKED
        ? RESULTS.BLOCKED
        : await requestAppPermission('microphone');

  // Best-effort Bluetooth connect permission on Android 12+ (never blocks joining)
  if (Platform.OS === 'android' && Number(Platform.Version) >= 31) {
    const btStatus = await checkPermissionStatus('bluetooth');
    if (btStatus === RESULTS.DENIED) {
      await requestAppPermission('bluetooth').catch(() => {});
    }
  }

  const blocked: Array<'camera' | 'microphone'> = [];
  const denied: Array<'camera' | 'microphone'> = [];

  if (camStatus === RESULTS.BLOCKED) blocked.push('camera');
  else if (camStatus !== RESULTS.GRANTED && camStatus !== RESULTS.LIMITED) denied.push('camera');

  if (micStatus === RESULTS.BLOCKED) blocked.push('microphone');
  else if (micStatus !== RESULTS.GRANTED && micStatus !== RESULTS.LIMITED) denied.push('microphone');

  return {
    granted: blocked.length === 0 && denied.length === 0,
    blocked,
    denied,
  };
}

export async function requestNotificationPermission(): Promise<boolean> {
  const current = await checkNotifications();
  if (current.status === RESULTS.GRANTED || current.status === RESULTS.LIMITED) {
    return true;
  }
  const result = await requestNotifications(['alert', 'badge', 'sound']);
  return result.status === RESULTS.GRANTED || result.status === RESULTS.LIMITED;
}

export async function openAppSystemSettings(): Promise<void> {
  await openSettings();
}
