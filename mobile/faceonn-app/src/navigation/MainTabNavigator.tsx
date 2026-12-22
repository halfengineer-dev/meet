import React from 'react';
import { Image, StyleSheet } from 'react-native';
import {
  BottomTabBarProps,
  createBottomTabNavigator,
} from '@react-navigation/bottom-tabs';
import { Calendar, Users, Video, Settings } from 'lucide-react-native';
import { MainTabParamList } from './types';
import { HomeScreen } from '@/screens/home/HomeScreen';
import { MeetingsScreen } from '@/screens/meetings/MeetingsScreen';
import { CalendarScreen } from '@/screens/calendar/CalendarScreen';
import { ContactsScreen } from '@/screens/contacts/ContactsScreen';
import { ProfileScreen } from '@/screens/profile/ProfileScreen';
import { FloatingTabBar } from '@/components/navigation/FloatingTabBar';
import { TabBarScrollProvider } from '@/components/navigation/TabBarScrollContext';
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
function renderFloatingTabBar(props: BottomTabBarProps) {
  return <FloatingTabBar {...props} />;
}

export function MainTabNavigator() {
  const { t } = useAppTranslation();

  return (
    <TabBarScrollProvider>
      <Tab.Navigator
        tabBar={renderFloatingTabBar}
        screenOptions={{
          headerShown: false,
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
    </TabBarScrollProvider>
  );
}

const styles = StyleSheet.create({
  brandTabIcon: {
    marginBottom: 1,
  },
});
