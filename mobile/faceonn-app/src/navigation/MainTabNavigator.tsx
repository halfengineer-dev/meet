import React from 'react';
import { Image, StyleSheet } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Calendar, Users, Video, Settings } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MainTabParamList } from './types';
import { HomeScreen } from '@/screens/home/HomeScreen';
import { MeetingsScreen } from '@/screens/meetings/MeetingsScreen';
import { CalendarScreen } from '@/screens/calendar/CalendarScreen';
import { ContactsScreen } from '@/screens/contacts/ContactsScreen';
import { ProfileScreen } from '@/screens/profile/ProfileScreen';
import { useTheme } from '@/theme/useTheme';
import { useAppTranslation } from '@/i18n/useAppTranslation';

const Tab = createBottomTabNavigator<MainTabParamList>();

function HomeTabIcon({ color, focused, size }: { color: string; focused: boolean; size: number }) {
  return (
    <Image
      source={require('@/assets/images/faceonn-mark.png')}
      style={[
        styles.brandTabIcon,
        {
          width: size + 4,
          height: size,
          tintColor: focused ? undefined : color,
          opacity: focused ? 1 : 0.72,
        },
      ]}
      resizeMode="contain"
    />
  );
}
function MeetingsTabIcon({ color, size }: { color: string; size: number }) {
  return <Calendar size={size} color={color} />;
}
function CalendarTabIcon({ color, size }: { color: string; size: number }) {
  return <Video size={size} color={color} />;
}
function ContactsTabIcon({ color, size }: { color: string; size: number }) {
  return <Users size={size} color={color} />;
}
function ProfileTabIcon({ color, size }: { color: string; size: number }) {
  return <Settings size={size} color={color} />;
}

export function MainTabNavigator() {
  const theme = useTheme();
  const { t } = useAppTranslation();
  const insets = useSafeAreaInsets();

  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.colors.primary,
        tabBarInactiveTintColor: theme.colors.textMuted,
        tabBarStyle: {
          backgroundColor: theme.colors.tabBarBg,
          borderTopColor: theme.colors.borderSubtle,
          borderTopWidth: 1,
          height: 60 + Math.max(insets.bottom, 6),
          paddingTop: 6,
          paddingBottom: Math.max(insets.bottom, 8),
          ...theme.shadows.floatingBar,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
        },
      }}>
      <Tab.Screen
        name="HomeTab"
        component={HomeScreen}
        options={{ title: t('tabs.home'), tabBarIcon: HomeTabIcon }}
      />
      <Tab.Screen
        name="MeetingsTab"
        component={MeetingsScreen}
        options={{ title: t('tabs.meetings'), tabBarIcon: MeetingsTabIcon }}
      />
      <Tab.Screen
        name="CalendarTab"
        component={CalendarScreen}
        options={{ title: t('tabs.calendar'), tabBarIcon: CalendarTabIcon }}
      />
      <Tab.Screen
        name="ContactsTab"
        component={ContactsScreen}
        options={{ title: t('tabs.contacts'), tabBarIcon: ContactsTabIcon }}
      />
      <Tab.Screen
        name="ProfileTab"
        component={ProfileScreen}
        options={{ title: t('tabs.profile'), tabBarIcon: ProfileTabIcon }}
      />
    </Tab.Navigator>
  );
}

const styles = StyleSheet.create({
  brandTabIcon: {
    marginBottom: 1,
  },
});
