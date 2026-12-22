const path = require('path');

const jitsiSdkRoot = path.resolve(__dirname, '../../react-native-sdk');

module.exports = {
  dependencies: {
    '@jitsi/react-native-sdk': {
      root: jitsiSdkRoot,
      platforms: {
        android: {
          sourceDir: path.join(jitsiSdkRoot, 'android'),
          packageImportPath: 'import org.jitsi.meet.sdk.JitsiMeetReactNativePackage;',
          packageInstance: 'new JitsiMeetReactNativePackage()',
        },
        ios: {
          podspecPath: path.join(jitsiSdkRoot, 'jitsi-meet-rnsdk.podspec'),
        },
      },
    },
  },
};
