import type { AuthUserDto, PostDto } from '@ping/shared';
import { StatusBar } from 'expo-status-bar';
import React, { useState, useEffect } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { MobileApiError, mobileAuthApi } from './src/lib/api';
import { clearSessionToken, getSessionToken } from './src/lib/secure-storage';
import { ComposeModal } from './src/screens/ComposeModal';
import { FeedScreen } from './src/screens/FeedScreen';
import { ForgotPasswordScreen } from './src/screens/ForgotPasswordScreen';
import { HashtagFeedScreen } from './src/screens/HashtagFeedScreen';
import { LoginScreen } from './src/screens/LoginScreen';
import { PostDetailScreen } from './src/screens/PostDetailScreen';
import { ProfileSetupScreen } from './src/screens/ProfileSetupScreen';
import { RegisterScreen } from './src/screens/RegisterScreen';
import { SearchScreen } from './src/screens/SearchScreen';
import { UserProfileScreen } from './src/screens/UserProfileScreen';
import { VerifyEmailScreen } from './src/screens/VerifyEmailScreen';
import { WelcomeScreen } from './src/screens/WelcomeScreen';
import { colors } from './src/theme';

type MainTab = 'feed' | 'search' | 'profile';

type StackEntry =
  | { kind: 'post'; post: PostDto }
  | { kind: 'hashtag'; tag: string }
  | { kind: 'user'; username: string };

type Route =
  | { name: 'welcome' }
  | { name: 'register' }
  | { name: 'verify'; email: string }
  | { name: 'login' }
  | { name: 'forgot-password' }
  | { name: 'profile-setup'; user: AuthUserDto }
  | { name: 'main'; user: AuthUserDto };

export default function App() {
  const [bootstrapping, setBootstrapping] = useState(true);
  const [route, setRoute] = useState<Route>({ name: 'welcome' });
  const [activeTab, setActiveTab] = useState<MainTab>('feed');
  const [stack, setStack] = useState<StackEntry[]>([]);
  const [composeVisible, setComposeVisible] = useState(false);
  const [feedSignal, setFeedSignal] = useState<{ nonce: number; createdPost?: PostDto }>({
    nonce: 0,
  });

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
          setRoute(
            res.user.profileCompleted
              ? { name: 'main', user: res.user }
              : { name: 'profile-setup', user: res.user },
          );
        }
      } catch (error) {
        if (error instanceof MobileApiError && error.status === 401) {
          await clearSessionToken();
        }
      } finally {
        if (active) setBootstrapping(false);
      }
    }

    void restoreSession();
    return () => {
      active = false;
    };
  }, []);

  const enterAuthenticatedRoute = (user: AuthUserDto) => {
    setStack([]);
    setActiveTab('feed');
    setRoute(user.profileCompleted ? { name: 'main', user } : { name: 'profile-setup', user });
  };

  const pushStack = (entry: StackEntry) => {
    setStack((prev) => [...prev, entry]);
  };

  const popStack = () => {
    setStack((prev) => prev.slice(0, -1));
  };

  const topStack = stack[stack.length - 1];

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
            onVerified={enterAuthenticatedRoute}
            onBack={() => setRoute({ name: 'register' })}
          />
        ) : route.name === 'login' ? (
          <LoginScreen
            onLoggedIn={enterAuthenticatedRoute}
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
        ) : route.name === 'profile-setup' ? (
          <ProfileSetupScreen
            user={route.user}
            onUserUpdated={(updated) => setRoute({ name: 'main', user: updated })}
            onSignedOut={() => setRoute({ name: 'login' })}
          />
        ) : (
          <View style={styles.mainShell}>
            <View style={styles.mainContent}>
              {topStack ? (
                topStack.kind === 'post' ? (
                  <PostDetailScreen
                    initialPost={topStack.post}
                    onBack={popStack}
                    onOpenUser={(username) => pushStack({ kind: 'user', username })}
                    onOpenHashtag={(tag) => pushStack({ kind: 'hashtag', tag })}
                  />
                ) : topStack.kind === 'hashtag' ? (
                  <HashtagFeedScreen
                    tag={topStack.tag}
                    onBack={popStack}
                    onOpenPost={(post) => pushStack({ kind: 'post', post })}
                    onOpenUser={(username) => pushStack({ kind: 'user', username })}
                    onOpenHashtag={(tag) => pushStack({ kind: 'hashtag', tag })}
                  />
                ) : (
                  <UserProfileScreen
                    username={topStack.username}
                    showBack
                    onBack={popStack}
                    onEditProfile={() => setRoute({ name: 'profile-setup', user: route.user })}
                    onSignedOut={() => setRoute({ name: 'login' })}
                    onOpenPost={(post) => pushStack({ kind: 'post', post })}
                    onOpenUser={(username) => pushStack({ kind: 'user', username })}
                    onOpenHashtag={(tag) => pushStack({ kind: 'hashtag', tag })}
                  />
                )
              ) : activeTab === 'feed' ? (
                <FeedScreen
                  feedSignal={feedSignal}
                  onOpenCompose={() => setComposeVisible(true)}
                  onOpenPost={(post) => pushStack({ kind: 'post', post })}
                  onOpenUser={(username) => pushStack({ kind: 'user', username })}
                  onOpenHashtag={(tag) => pushStack({ kind: 'hashtag', tag })}
                />
              ) : activeTab === 'search' ? (
                <SearchScreen
                  onOpenPost={(post) => pushStack({ kind: 'post', post })}
                  onOpenUser={(username) => pushStack({ kind: 'user', username })}
                  onOpenHashtag={(tag) => pushStack({ kind: 'hashtag', tag })}
                />
              ) : (
                <UserProfileScreen
                  username={route.user.username}
                  onEditProfile={() => setRoute({ name: 'profile-setup', user: route.user })}
                  onSignedOut={() => setRoute({ name: 'login' })}
                  onOpenPost={(post) => pushStack({ kind: 'post', post })}
                  onOpenUser={(username) => pushStack({ kind: 'user', username })}
                  onOpenHashtag={(tag) => pushStack({ kind: 'hashtag', tag })}
                />
              )}
            </View>

            <View style={styles.tabBar}>
              <Pressable
                onPress={() => {
                  setStack([]);
                  setActiveTab('feed');
                }}
                style={styles.tabBtn}
              >
                <Text
                  style={[
                    styles.tabLabel,
                    !topStack && activeTab === 'feed' && styles.tabLabelActive,
                  ]}
                >
                  Feed
                </Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  setStack([]);
                  setActiveTab('search');
                }}
                style={styles.tabBtn}
              >
                <Text
                  style={[
                    styles.tabLabel,
                    !topStack && activeTab === 'search' && styles.tabLabelActive,
                  ]}
                >
                  Search
                </Text>
              </Pressable>

              <Pressable onPress={() => setComposeVisible(true)} style={styles.composeTabBtn}>
                <Text style={styles.composeTabLabel}>+ Compose</Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  setStack([]);
                  setActiveTab('profile');
                }}
                style={styles.tabBtn}
              >
                <Text
                  style={[
                    styles.tabLabel,
                    !topStack && activeTab === 'profile' && styles.tabLabelActive,
                  ]}
                >
                  Profile
                </Text>
              </Pressable>
            </View>

            <ComposeModal
              visible={composeVisible}
              user={route.user}
              onClose={() => setComposeVisible(false)}
              onCreated={(createdPost) => {
                setStack([]);
                setActiveTab('feed');
                setFeedSignal((prev) => ({ nonce: prev.nonce + 1, createdPost }));
              }}
            />
          </View>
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
  },
  mainShell: {
    flex: 1,
    backgroundColor: colors.bgCanvas,
  },
  mainContent: {
    flex: 1,
  },
  tabBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
    backgroundColor: colors.bgSurface,
    paddingHorizontal: 8,
    paddingVertical: 10,
  },
  tabBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  tabLabel: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: '600',
  },
  tabLabelActive: {
    color: colors.accent,
    fontWeight: '700',
  },
  composeTabBtn: {
    backgroundColor: colors.accent,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  composeTabLabel: {
    color: '#06121A',
    fontSize: 13,
    fontWeight: '700',
  },
});
