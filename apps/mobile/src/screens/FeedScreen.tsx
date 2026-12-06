import type { PostDto } from '@ping/shared';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { PingMark } from '../components/PingMark';
import { PostCard } from '../components/PostCard';
import { MobileApiError, mobilePostsApi } from '../lib/api';
import { colors } from '../theme';

type FeedMode = 'discover' | 'following';

interface FeedScreenProps {
  feedSignal?: { nonce: number; createdPost?: PostDto };
  onOpenCompose: () => void;
  onOpenPost: (post: PostDto) => void;
  onOpenUser: (username: string) => void;
  onOpenHashtag: (tag: string) => void;
}

export function FeedScreen({
  feedSignal,
  onOpenCompose,
  onOpenPost,
  onOpenUser,
  onOpenHashtag,
}: FeedScreenProps) {
  const [mode, setMode] = useState<FeedMode>('discover');
  const [posts, setPosts] = useState<PostDto[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchFirstPage = useCallback(async (targetMode: FeedMode, isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setErrorMsg(null);

    try {
      const res = await mobilePostsApi.getFeed(null, 20, targetMode);
      setPosts(res.items);
      setNextCursor(res.nextCursor);
      setHasMore(res.hasMore);
    } catch (err) {
      const msg =
        err instanceof MobileApiError ? err.message : 'Unable to load feed. Please try again.';
      setErrorMsg(msg);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void fetchFirstPage(mode, false);
  }, [mode, fetchFirstPage]);

  useEffect(() => {
    if (!feedSignal?.createdPost) return;
    const created = feedSignal.createdPost;
    setPosts((prev) => [created, ...prev.filter((p) => p.id !== created.id)]);
  }, [feedSignal]);

  const handleLoadMore = useCallback(async () => {
    if (!hasMore || !nextCursor || loadingMore || loading || refreshing) return;
    setLoadingMore(true);
    try {
      const res = await mobilePostsApi.getFeed(nextCursor, 20, mode);
      setPosts((prev) => {
        const seen = new Set(prev.map((item) => item.id));
        const uniqueNext = res.items.filter((item) => !seen.has(item.id));
        return [...prev, ...uniqueNext];
      });
      setNextCursor(res.nextCursor);
      setHasMore(res.hasMore);
    } catch (err) {
      const msg = err instanceof MobileApiError ? err.message : 'Unable to load more posts.';
      setErrorMsg(msg);
    } finally {
      setLoadingMore(false);
    }
  }, [hasMore, nextCursor, loadingMore, loading, refreshing, mode]);

  const handlePostUpdated = useCallback((updated: PostDto) => {
    setPosts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
  }, []);

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerTop}>
          <PingMark size="sm" />
          <Pressable onPress={onOpenCompose} style={styles.composePill}>
            <Text style={styles.composePillText}>+ Ping</Text>
          </Pressable>
        </View>

        <View style={styles.segmented}>
          {(['discover', 'following'] as const).map((tab) => {
            const active = mode === tab;
            return (
              <Pressable
                key={tab}
                onPress={() => {
                  if (tab !== mode) setMode(tab);
                }}
                style={[styles.segmentBtn, active && styles.segmentBtnActive]}
              >
                <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                  {tab === 'discover' ? 'Discover' : 'Following'}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {errorMsg && posts.length > 0 ? (
        <View style={styles.inlineError}>
          <Text style={styles.inlineErrorText}>{errorMsg}</Text>
          <Pressable onPress={() => void fetchFirstPage(mode, true)}>
            <Text style={styles.retryLink}>Retry</Text>
          </Pressable>
        </View>
      ) : null}

      {loading && posts.length === 0 ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={colors.accent} />
        </View>
      ) : errorMsg && posts.length === 0 ? (
        <View style={styles.centered}>
          <Text style={styles.errorTitle}>{errorMsg}</Text>
          <Pressable onPress={() => void fetchFirstPage(mode, false)} style={styles.retryButton}>
            <Text style={styles.retryButtonText}>Try again</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={posts}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <PostCard
              post={item}
              onOpenPost={onOpenPost}
              onOpenUser={onOpenUser}
              onOpenHashtag={onOpenHashtag}
              onPostUpdated={handlePostUpdated}
            />
          )}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void fetchFirstPage(mode, true)}
              tintColor={colors.accent}
            />
          }
          onEndReached={() => void handleLoadMore()}
          onEndReachedThreshold={0.4}
          ListFooterComponent={
            loadingMore ? (
              <View style={styles.footerLoader}>
                <ActivityIndicator size="small" color={colors.accent} />
              </View>
            ) : undefined
          }
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Text style={styles.emptyTitle}>
                {mode === 'following' ? 'No following pings yet' : 'No pings yet'}
              </Text>
              <Text style={styles.emptySubtitle}>
                {mode === 'following'
                  ? 'Follow people in Search or Discover to see their pings here.'
                  : 'Be the first to share something with #ping.'}
              </Text>
              <Pressable onPress={onOpenCompose} style={styles.emptyBtn}>
                <Text style={styles.emptyBtnText}>Create a Ping</Text>
              </Pressable>
            </View>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bgCanvas,
  },
  header: {
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
    backgroundColor: colors.bgSurface,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 10,
    gap: 10,
  },
  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  composePill: {
    backgroundColor: colors.accent,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  composePillText: {
    color: '#06121A',
    fontSize: 13,
    fontWeight: '700',
  },
  segmented: {
    flexDirection: 'row',
    backgroundColor: colors.bgInput,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: 3,
  },
  segmentBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: 9,
  },
  segmentBtnActive: {
    backgroundColor: colors.bgElevated,
  },
  segmentText: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: '600',
  },
  segmentTextActive: {
    color: colors.textPrimary,
  },
  inlineError: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.errorBg,
    borderBottomWidth: 1,
    borderBottomColor: colors.errorBorder,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  inlineErrorText: {
    color: colors.error,
    fontSize: 12,
    flex: 1,
    marginRight: 12,
  },
  retryLink: {
    color: colors.accent,
    fontSize: 12,
    fontWeight: '700',
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  errorTitle: {
    color: colors.error,
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 14,
  },
  retryButton: {
    backgroundColor: colors.bgElevated,
    borderWidth: 1,
    borderColor: colors.borderInput,
    borderRadius: 999,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  retryButtonText: {
    color: colors.textPrimary,
    fontSize: 13,
    fontWeight: '600',
  },
  footerLoader: {
    paddingVertical: 18,
    alignItems: 'center',
  },
  emptyState: {
    alignItems: 'center',
    paddingHorizontal: 28,
    paddingVertical: 64,
  },
  emptyTitle: {
    color: colors.textPrimary,
    fontSize: 17,
    fontWeight: '700',
    marginBottom: 6,
  },
  emptySubtitle: {
    color: colors.textSecondary,
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 18,
  },
  emptyBtn: {
    backgroundColor: colors.accent,
    borderRadius: 999,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  emptyBtnText: {
    color: '#06121A',
    fontSize: 14,
    fontWeight: '700',
  },
});
