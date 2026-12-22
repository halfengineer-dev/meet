/* eslint-env jest */
jest.mock('react-native-gesture-handler', () => ({
  GestureHandlerRootView: ({ children }) => children,
}));

jest.mock('@react-native-community/netinfo', () => ({
  addEventListener: jest.fn(() => jest.fn()),
}));

jest.mock('@react-native-clipboard/clipboard', () => ({
  setString: jest.fn(),
  getString: jest.fn(async () => ''),
}));

jest.mock('react-native-device-info', () => ({
  getVersion: jest.fn(() => '1.0.0'),
  getBuildNumber: jest.fn(() => '1'),
  getSystemVersion: jest.fn(() => '15.0'),
}));

jest.mock('react-native-keychain', () => {
  let store = null;
  return {
    ACCESSIBLE: { AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 'AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY' },
    setGenericPassword: jest.fn(async (_user, password) => {
      store = password;
      return true;
    }),
    getGenericPassword: jest.fn(async () => (store ? { username: 'faceonn_tokens', password: store } : false)),
    resetGenericPassword: jest.fn(async () => {
      store = null;
      return true;
    }),
  };
});

jest.mock('react-native-mmkv', () => {
  const map = new Map();
  return {
    MMKV: jest.fn().mockImplementation(() => ({
      getString: key => map.get(key),
      set: (key, val) => map.set(key, val),
      getBoolean: key => map.get(key),
      contains: key => map.has(key),
      delete: key => map.delete(key),
    })),
  };
});

jest.mock('@notifee/react-native', () => ({
  __esModule: true,
  default: {
    createChannel: jest.fn(async () => 'channel'),
    displayNotification: jest.fn(async () => 'id'),
    createTriggerNotification: jest.fn(async () => 'id'),
    getInitialNotification: jest.fn(async () => null),
    onForegroundEvent: jest.fn(() => jest.fn()),
  },
  AndroidImportance: { HIGH: 4, DEFAULT: 3 },
  EventType: { PRESS: 1 },
  TriggerType: { TIMESTAMP: 0 },
}));

jest.mock('react-native-permissions', () => ({
  PERMISSIONS: { IOS: {}, ANDROID: {} },
  RESULTS: { GRANTED: 'granted', DENIED: 'denied', BLOCKED: 'blocked', LIMITED: 'limited' },
  check: jest.fn(async () => 'granted'),
  request: jest.fn(async () => 'granted'),
  checkNotifications: jest.fn(async () => ({ status: 'granted' })),
  requestNotifications: jest.fn(async () => ({ status: 'granted' })),
  openSettings: jest.fn(async () => {}),
}));

jest.mock('react-native-webrtc', () => ({
  RTCView: 'RTCView',
  RTCPIPView: 'RTCView',
  startIOSPIP: jest.fn(),
  stopIOSPIP: jest.fn(),
  ScreenCapturePickerView: 'ScreenCapturePickerView',
  mediaDevices: { getUserMedia: jest.fn(async () => ({ toURL: () => '', getTracks: () => [] })) },
}));

jest.mock(
  '@jitsi/react-native-sdk',
  () => ({
    JitsiMeeting: 'JitsiMeeting',
  }),
  { virtual: true },
);

jest.mock('lucide-react-native', () => {
  const React = require('react');
  return new Proxy(
    {},
    {
      get: (_target, prop) => {
        if (prop === '__esModule') return true;
        return props => React.createElement('View', props);
      },
    },
  );
});
