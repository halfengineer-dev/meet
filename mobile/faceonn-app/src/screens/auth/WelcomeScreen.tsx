import React from 'react';
import { StackScreenProps } from '@react-navigation/stack';
import { RootStackParamList } from '@/navigation/types';
import { WelcomeExperience } from '@/components/auth/WelcomeExperience';

type Props = StackScreenProps<RootStackParamList, 'Welcome'>;

export function WelcomeScreen({ navigation }: Props) {
  return (
    <WelcomeExperience
      mode="settled"
      onAuthenticated={() => navigation.reset({ index: 0, routes: [{ name: 'MainTabs' }] })}
      onWaitingRoom={params => navigation.navigate('WaitingRoom', params)}
      onForgotPassword={email => navigation.navigate('ForgotPassword', { email })}
      onOpenSettings={() => navigation.navigate('AppSettings')}
    />
  );
}
