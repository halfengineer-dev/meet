module.exports = {
  preset: '@react-native/jest-preset',
  setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],
  modulePathIgnorePatterns: [
    '<rootDir>/android/.gradle',
    '<rootDir>/android/build',
    '<rootDir>/android/app/build',
    '<rootDir>/ios/build',
    '<rootDir>/ios/Pods',
    '/android/build/',
  ],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  transformIgnorePatterns: [
    'node_modules/(?!(react-native|@react-native|@react-navigation|lucide-react-native|@react-native-community|react-native-permissions|react-native-gesture-handler|react-native-screens|react-native-safe-area-context|react-native-svg|@notifee/react-native)/)',
  ],
};
