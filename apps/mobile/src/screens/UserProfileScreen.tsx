import type { PostDto, PublicUserProfileDto } from '@ping/shared';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { PostCard } from '../components/PostCard';
import { MobileApiError, mobileAuthApi, mobilePostsApi, mobileUsersApi } from '../lib/api';
import { clearSessionToken } from '../lib/secure-storage';
import { colors } from '../theme';

interface UserProfileScreenProps {
  username: string;
  showBack?: boolean;
  onBack?: () => void;
  onEditProfile?: () => void;
  onSignedOut?: () => void;
  onOpenPost: (post: PostDto) => void;
  onOpenUser: (username: string) => void;
  onOpenHashtag: (tag: string) => void;
}

export function UserProfileScreen({
  username,
  showBack = false,
  onBack,
  onEditProfile,
  onSignedOut,
  onOpenPost,
  onOpenUser,
  onOpenHashtag,
}: UserProfileScreenProps) {
  const [profile, setProfile] = useState<PublicUserProfileDto | null>(null);
  const [isOwner, setIsOwner] = useState(false);
  const [isFollowing, setIsFollowing] = useState(false);
  const [posts, setPosts] = useState<PostDto[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [followPending, setFollowPending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadProfile = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setErrorMsg(null);
      try {
        const [profileRes, postsRes] = await Promise.all([
          mobileUsersApi.getProfile(username),
          mobilePostsApi.getUserPosts(username, null, 20),
        ]);
        setProfile(profileRes.profile);
        setIsOwner(profileRes.isOwner);
        setIsFollowing(profileRes.isFollowing);
        setPosts(postsRes.items);
        setNextCursor(postsRes.nextCursor);
        setHasMore(postsRes.hasMore);
      } catch (err) {
        setErrorMsg(err instanceof MobileApiError ? err.message : 'Unable to load profile.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [username],
  );

  useEffect(() => {
    void loadProfile(false);
  }, [loadProfile]);

  const handleToggleFollow = async () => {
    if (!profile || followPending) return;
    setFollowPending(true);
    try {
      const res = isFollowing
        ? await mobileUsersApi.unfollow(profile.username)
        : await mobileUsersApi.follow(profile.username);
      setIsFollowing(res.following);
      setProfile((prev) => (prev ? { ...prev, followersCount: res.followersCount } : prev));
    } finally {
      setFollowPending(false);
    }
  };

  const handleLoadMore = async () => {
    if (!hasMore || !nextCursor) return;
    const res = await mobilePostsApi.getUserPosts(username, nextCursor, 20).catch(() => null);
    if (!res) return;
    setPosts((prev) => {
      const seen = new Set(prev.map((p) => p.id));
      return [...prev, ...res.items.filter((p) => !seen.has(p.id))];
    });
    setNextCursor(res.nextCursor);
    setHasMore(res.hasMore);
  };

  const handleSignOut = async () => {
    await mobileAuthApi.logout().catch(() => null);
    await clearSessionToken();
    onSignedOut?.();
  };

  if (loading && !profile) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={colors.accent} />
      </View>
    );
  }

  if (errorMsg && !profile) {
    return (
      <View style={styles.centered}>
        {showBack && onBack ? (
          <Pressable onPress={onBack} style={styles.backFloat}>
            <Text style={styles.backText}>← Back</Text>
          </Pressable>
        ) : null}
        <Text style={styles.errorText}>{errorMsg}</Text>
      </View>
    );
  }

  if (!profile) return null;

  return (
    <View style={styles.container}>
      <View style={styles.topBar}>
        {showBack && onBack ? (
          <Pressable onPress={onBack} hitSlop={8}>
            <Text style={styles.backText}>← Back</Text>
          </Pressable>
        ) : (
          <Text style={styles.topHandle}>@{profile.username}</Text>
        )}

        {isOwner && onSignedOut ? (
          <Pressable onPress={() => void handleSignOut()} hitSlop={8}>
            <Text style={styles.signOutText}>Sign out</Text>
          </Pressable>
        ) : null}
      </View>

      <FlatList
        data={posts}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={
          <View style={styles.profileHeader}>
            <View style={styles.headerRow}>
              <View style={styles.avatar}>
                {profile.avatarUrl ? (
                  <Image source={{ uri: profile.avatarUrl }} style={styles.avatarImg} />
                ) : (
                  <Text style={styles.avatarText}>
                    {profile.fullName.slice(0, 2).toUpperCase()}
                  </Text>
                )}
              </View>

              {isOwner ? (
                onEditProfile ? (
                  <Pressable onPress={onEditProfile} style={styles.secondaryBtn}>
                    <Text style={styles.secondaryBtnText}>Edit profile</Text>
                  </Pressable>
                ) : null
              ) : (
                <Pressable
                  onPress={() => void handleToggleFollow()}
                  disabled={followPending}
                  style={[styles.followBtn, isFollowing && styles.followingBtn]}
                >
                  <Text style={[styles.followBtnText, isFollowing && styles.followingBtnText]}>
                    {isFollowing ? 'Following' : 'Follow'}
                  </Text>
                </Pressable>
              )}
            </View>

            <Text style={styles.fullName}>{profile.fullName}</Text>
            <Text style={styles.username}>@{profile.username}</Text>
            {profile.bio ? <Text style={styles.bio}>{profile.bio}</Text> : null}

            <View style={styles.statsRow}>
              <Text style={styles.statText}>
                <Text style={styles.statCount}>{profile.postsCount}</Text> Pings
              </Text>
              <Text style={styles.statText}>
                <Text style={styles.statCount}>{profile.followingCount}</Text> Following
              </Text>
              <Text style={styles.statText}>
                <Text style={styles.statCount}>{profile.followersCount}</Text> Followers
              </Text>
            </View>
          </View>
        }
        renderItem={({ item }) => (
          <PostCard
            post={item}
            onOpenPost={onOpenPost}
            onOpenUser={onOpenUser}
            onOpenHashtag={onOpenHashtag}
          />
        )}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadProfile(true)}
            tintColor={colors.accent}
          />
        }
        onEndReached={() => void handleLoadMore()}
        onEndReachedThreshold={0.4}
        ListEmptyComponent={
          <View style={styles.emptyWrap}>
            <Text style={styles.emptyText}>No pings posted yet.</Text>
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bgCanvas },
  centered: {
    flex: 1,
    backgroundColor: colors.bgCanvas,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
    backgroundColor: colors.bgSurface,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  backFloat: { marginBottom: 12 },
  backText: { color: colors.accent, fontSize: 14, fontWeight: '600' },
  topHandle: { color: colors.textPrimary, fontSize: 16, fontWeight: '700' },
  signOutText: { color: colors.error, fontSize: 13, fontWeight: '600' },
  errorText: { color: colors.error, fontSize: 14, textAlign: 'center' },
  profileHeader: {
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
    backgroundColor: colors.bgSurface,
    padding: 16,
    gap: 6,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.bgElevated,
    borderWidth: 2,
    borderColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImg: { width: 64, height: 64 },
  avatarText: { color: colors.accent, fontSize: 20, fontWeight: '700' },
  secondaryBtn: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.borderInput,
    backgroundColor: colors.bgElevated,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  secondaryBtnText: { color: colors.textPrimary, fontSize: 13, fontWeight: '600' },
  followBtn: {
    borderRadius: 999,
    backgroundColor: colors.accent,
    paddingHorizontal: 18,
    paddingVertical: 8,
  },
  followingBtn: {
    backgroundColor: colors.bgElevated,
    borderWidth: 1,
    borderColor: colors.borderInput,
  },
  followBtnText: { color: '#06121A', fontSize: 13, fontWeight: '700' },
  followingBtnText: { color: colors.textPrimary },
  fullName: { color: colors.textPrimary, fontSize: 20, fontWeight: '800' },
  username: { color: colors.textMuted, fontSize: 14 },
  bio: { color: colors.textSecondary, fontSize: 14, lineHeight: 20, marginTop: 4 },
  statsRow: { flexDirection: 'row', gap: 16, marginTop: 8 },
  statText: { color: colors.textMuted, fontSize: 13 },
  statCount: { color: colors.textPrimary, fontWeight: '700' },
  emptyWrap: { padding: 36, alignItems: 'center' },
  emptyText: { color: colors.textMuted, fontSize: 14 },
});
