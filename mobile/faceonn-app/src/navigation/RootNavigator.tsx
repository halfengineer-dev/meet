import React, { useEffect, useRef } from 'react';
import { Linking } from 'react-native';
import {
  DarkTheme,
  DefaultTheme,
  NavigationContainer,
  NavigationContainerRef,
} from '@react-navigation/native';
import {
  CardStyleInterpolators,
  createStackNavigator,
  TransitionSpecs,
} from '@react-navigation/stack';
import { RootStackParamList } from './types';
import { MainTabNavigator } from './MainTabNavigator';
import { useTheme } from '@/theme/useTheme';
import { parseMeetingInput } from '@/utils/deepLink';
import { useMeetingStore } from '@/store/useMeetingStore';
import { notificationManager, NotificationTapTarget } from '@/services/notificationManager';

import { SplashScreen } from '@/screens/auth/SplashScreen';
import { WelcomeScreen } from '@/screens/auth/WelcomeScreen';
import { OnboardingScreen } from '@/screens/auth/OnboardingScreen';
import { PermissionsIntroScreen } from '@/screens/auth/PermissionsIntroScreen';
import { LoginScreen } from '@/screens/auth/LoginScreen';
import { RegisterScreen } from '@/screens/auth/RegisterScreen';
import { ForgotPasswordScreen } from '@/screens/auth/ForgotPasswordScreen';
import { ResetPasswordScreen } from '@/screens/auth/ResetPasswordScreen';
import { AccountVerificationScreen } from '@/screens/auth/AccountVerificationScreen';

import { NotificationsScreen } from '@/screens/home/NotificationsScreen';
import { MeetingSearchScreen } from '@/screens/home/MeetingSearchScreen';
import { StartInstantMeetingScreen } from '@/screens/meetings/StartInstantMeetingScreen';
import { JoinMeetingScreen } from '@/screens/meetings/JoinMeetingScreen';
import { ScheduleMeetingScreen } from '@/screens/meetings/ScheduleMeetingScreen';
import { EditMeetingScreen } from '@/screens/meetings/EditMeetingScreen';
import { MeetingCreatedScreen } from '@/screens/meetings/MeetingCreatedScreen';
import { MeetingDetailsScreen } from '@/screens/meetings/MeetingDetailsScreen';
import { OccurrenceDetailsScreen } from '@/screens/meetings/OccurrenceDetailsScreen';
import { InviteParticipantsScreen } from '@/screens/meetings/InviteParticipantsScreen';
import { InvitationsScreen } from '@/screens/contacts/InvitationsScreen';

import { EditProfileScreen } from '@/screens/profile/EditProfileScreen';
import { AppSettingsScreen } from '@/screens/profile/AppSettingsScreen';
import { AudioSettingsScreen } from '@/screens/profile/AudioSettingsScreen';
import { VideoSettingsScreen } from '@/screens/profile/VideoSettingsScreen';
import { NotificationSettingsScreen } from '@/screens/profile/NotificationSettingsScreen';
import { PrivacySecurityScreen } from '@/screens/profile/PrivacySecurityScreen';
import { HelpSupportScreen } from '@/screens/profile/HelpSupportScreen';
import { AboutFaceonnScreen } from '@/screens/profile/AboutFaceonnScreen';
import { ProfileScreen } from '@/screens/profile/ProfileScreen';

import { WaitingRoomScreen } from '@/screens/meeting/WaitingRoomScreen';
import { PrejoinScreen } from '@/screens/meeting/PrejoinScreen';
import { DevicePermissionErrorScreen } from '@/screens/meeting/DevicePermissionErrorScreen';
import { ActiveConferenceScreen } from '@/screens/meeting/ActiveConferenceScreen';
import { MeetingEndedScreen } from '@/screens/meeting/MeetingEndedScreen';
import { ConnectionErrorScreen } from '@/screens/meeting/ConnectionErrorScreen';

const Stack = createStackNavigator<RootStackParamList>();

const splashPushOptions = {
  animationTypeForReplace: 'push' as const,
  cardStyleInterpolator: CardStyleInterpolators.forHorizontalIOS,
  transitionSpec: {
    open: TransitionSpecs.TransitionIOSSpec,
    close: TransitionSpecs.TransitionIOSSpec,
  },
};

const zoomedScreenOptions = {
  presentation: 'transparentModal' as const,
  cardStyleInterpolator: CardStyleInterpolators.forNoAnimation,
  gestureEnabled: false,
  cardStyle: { backgroundColor: 'transparent' },
};

export function RootNavigator() {
  const theme = useTheme();
  const navRef = useRef<NavigationContainerRef<RootStackParamList>>(null);

  const handleDeepLinkUrl = (url: string | null) => {
    if (!url) {
      return;
    }
    const parsed = parseMeetingInput(url);
    if (!parsed) {
      return;
    }
    const currentRoute = navRef.current?.getCurrentRoute()?.name;
    // If Splash is still bootstrapping, queue the link so SplashScreen opens WaitingRoom cleanly right after auth restore
    if (!navRef.current?.isReady() || currentRoute === 'Splash' || !currentRoute) {
      useMeetingStore.getState().setPendingDeepLink({
        roomId: parsed.roomId,
        passcode: parsed.passcode,
      });
      return;
    }
    navRef.current.navigate('WaitingRoom', {
      roomId: parsed.roomId,
      passcode: parsed.passcode,
    });
  };

  const handleNotificationTarget = (target: NotificationTapTarget) => {
    if (!navRef.current?.isReady()) {
      return;
    }
    if (target.type === 'meeting' && target.roomId) {
      navRef.current.navigate('WaitingRoom', { roomId: target.roomId });
    } else if (target.type === 'invitation') {
      navRef.current.navigate('Invitations');
    } else {
      navRef.current.navigate('Notifications');
    }
  };

  useEffect(() => {
    const linkSub = Linking.addEventListener('url', event => {
      handleDeepLinkUrl(event.url);
    });
    const notifUnsub = notificationManager.subscribeForegroundTaps(handleNotificationTarget);

    return () => {
      linkSub.remove();
      notifUnsub();
    };
  }, []);

  const navTheme = theme.mode === 'dark' ? DarkTheme : DefaultTheme;

  return (
    <NavigationContainer
      ref={navRef}
      theme={{
        ...navTheme,
        colors: {
          ...navTheme.colors,
          background: theme.colors.background,
          card: theme.isAmoled ? '#000000' : theme.colors.surface,
          text: theme.colors.textPrimary,
          border: theme.colors.border,
          primary: theme.colors.primary,
        },
      }}
      onReady={async () => {
        const initialUrl = await Linking.getInitialURL().catch(() => null);
        if (initialUrl) {
          handleDeepLinkUrl(initialUrl);
          return;
        }
        const initialNotif = await notificationManager.getInitialNotificationTarget().catch(() => null);
        if (initialNotif) {
          handleNotificationTarget(initialNotif);
        }
      }}>
      <Stack.Navigator
        initialRouteName="Splash"
        screenOptions={{
          headerShown: false,
        }}>
        <Stack.Screen name="Splash" component={SplashScreen} />
        <Stack.Screen
          name="Welcome"
          component={WelcomeScreen}
          options={splashPushOptions}
        />
        <Stack.Screen
          name="Onboarding"
          component={OnboardingScreen}
          options={splashPushOptions}
        />
        <Stack.Screen name="PermissionsIntro" component={PermissionsIntroScreen} />

        <Stack.Screen name="Login" component={LoginScreen} />
        <Stack.Screen name="Register" component={RegisterScreen} />
        <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
        <Stack.Screen name="ResetPassword" component={ResetPasswordScreen} />
        <Stack.Screen name="AccountVerification" component={AccountVerificationScreen} />

        <Stack.Screen
          name="MainTabs"
          component={MainTabNavigator}
          options={splashPushOptions}
        />
        <Stack.Screen
          name="Profile"
          component={ProfileScreen}
          options={zoomedScreenOptions}
        />

        <Stack.Screen name="Notifications" component={NotificationsScreen} />
        <Stack.Screen name="MeetingSearch" component={MeetingSearchScreen} />
        <Stack.Screen name="StartInstantMeeting" component={StartInstantMeetingScreen} />
        <Stack.Screen name="JoinMeeting" component={JoinMeetingScreen} />
        <Stack.Screen name="ScheduleMeeting" component={ScheduleMeetingScreen} />
        <Stack.Screen name="EditMeeting" component={EditMeetingScreen} />
        <Stack.Screen name="MeetingCreated" component={MeetingCreatedScreen} />
        <Stack.Screen
          name="MeetingDetails"
          component={MeetingDetailsScreen}
          options={zoomedScreenOptions}
        />
        <Stack.Screen name="OccurrenceDetails" component={OccurrenceDetailsScreen} />
        <Stack.Screen name="InviteParticipants" component={InviteParticipantsScreen} />
        <Stack.Screen name="Invitations" component={InvitationsScreen} />

        <Stack.Screen name="EditProfile" component={EditProfileScreen} />
        <Stack.Screen
          name="AppSettings"
          component={AppSettingsScreen}
          options={zoomedScreenOptions}
        />
        <Stack.Screen
          name="AudioSettings"
          component={AudioSettingsScreen}
          options={zoomedScreenOptions}
        />
        <Stack.Screen
          name="VideoSettings"
          component={VideoSettingsScreen}
          options={zoomedScreenOptions}
        />
        <Stack.Screen
          name="NotificationSettings"
          component={NotificationSettingsScreen}
          options={zoomedScreenOptions}
        />
        <Stack.Screen
          name="PrivacySecurity"
          component={PrivacySecurityScreen}
          options={zoomedScreenOptions}
        />
        <Stack.Screen
          name="HelpSupport"
          component={HelpSupportScreen}
          options={zoomedScreenOptions}
        />
        <Stack.Screen
          name="AboutFaceonn"
          component={AboutFaceonnScreen}
          options={zoomedScreenOptions}
        />

        <Stack.Screen name="WaitingRoom" component={WaitingRoomScreen} />
        <Stack.Screen name="Prejoin" component={PrejoinScreen} />
        <Stack.Screen name="DevicePermissionError" component={DevicePermissionErrorScreen} />
        <Stack.Screen
          name="ActiveConference"
          component={ActiveConferenceScreen}
          options={{ gestureEnabled: false }}
        />
        <Stack.Screen name="MeetingEnded" component={MeetingEndedScreen} />
        <Stack.Screen name="ConnectionError" component={ConnectionErrorScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
