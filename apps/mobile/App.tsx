import type { AuthUserDto } from '@ping/shared';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { mobileAuthApi } from './src/lib/api';
import { clearSessionToken, getSessionToken } from './src/lib/secure-storage';
import { ForgotPasswordScreen } from './src/screens/ForgotPasswordScreen';
import { LoginScreen } from './src/screens/LoginScreen';
import { ProfileSetupScreen } from './src/screens/ProfileSetupScreen';
import { RegisterScreen } from './src/screens/RegisterScreen';
import { VerifyEmailScreen } from './src/screens/VerifyEmailScreen';
import { WelcomeScreen } from './src/screens/WelcomeScreen';
import { colors } from './src/theme';

type Route =
  | { name: 'welcome' }
  | { name: 'register' }
  | { name: 'verify'; email: string }
  | { name: 'login' }
  | { name: 'forgot-password' }
  | { name: 'profile-setup'; user: AuthUserDto };

export default function App() {
  const [bootstrapping, setBootstrapping] = useState(true);
  const [route, setRoute] = useState<Route>({ name: 'welcome' });

  useEffect(() => {
    let active = true;

    async function restoreSession() {
      const token = await getSessionToken();
      if (!token) {
        if (active) setBootstrapping(false);
        return;
      }

      try {
        const res = await mobileAuthApi.me();
        if (active) {
          setRoute({ name: 'profile-setup', user: res.user });
        }
      } catch {
        await clearSessionToken();
      } finally {
        if (active) setBootstrapping(false);
      }
    }

    void restoreSession();
    return () => {
      active = false;
    };
  }, []);

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.safeArea}>
        <StatusBar style="light" />
        {bootstrapping ? (
          <View style={styles.loader}>
            <ActivityIndicator size="large" color={colors.accent} />
          </View>
        ) : route.name === 'welcome' ? (
          <WelcomeScreen
            onCreateAccount={() => setRoute({ name: 'register' })}
            onSignIn={() => setRoute({ name: 'login' })}
          />
        ) : route.name === 'register' ? (
          <RegisterScreen
            onRegistered={(email) => setRoute({ name: 'verify', email })}
            onGoToLogin={() => setRoute({ name: 'login' })}
            onBack={() => setRoute({ name: 'welcome' })}
          />
        ) : route.name === 'verify' ? (
          <VerifyEmailScreen
            initialEmail={route.email}
            onVerified={(user) => setRoute({ name: 'profile-setup', user })}
            onBack={() => setRoute({ name: 'register' })}
          />
        ) : route.name === 'login' ? (
          <LoginScreen
            onLoggedIn={(user) => setRoute({ name: 'profile-setup', user })}
            onGoToRegister={() => setRoute({ name: 'register' })}
            onGoToVerify={(email) => setRoute({ name: 'verify', email })}
            onGoToForgotPassword={() => setRoute({ name: 'forgot-password' })}
            onBack={() => setRoute({ name: 'welcome' })}
          />
        ) : route.name === 'forgot-password' ? (
          <ForgotPasswordScreen
            onDone={() => setRoute({ name: 'login' })}
            onBack={() => setRoute({ name: 'login' })}
          />
        ) : (
          <ProfileSetupScreen
            user={route.user}
            onUserUpdated={(user) => setRoute({ name: 'profile-setup', user })}
            onSignedOut={() => setRoute({ name: 'login' })}
          />
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.bgCanvas,
  },
  loader: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bgCanvas,
  },
});
