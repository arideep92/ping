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
import { PostCard } from '../components/PostCard';
import { MobileApiError, mobileSearchApi } from '../lib/api';
import { colors } from '../theme';

interface HashtagFeedScreenProps {
  tag: string;
  onBack: () => void;
  onOpenPost: (post: PostDto) => void;
  onOpenUser: (username: string) => void;
  onOpenHashtag: (tag: string) => void;
}

export function HashtagFeedScreen({
  tag,
  onBack,
  onOpenPost,
  onOpenUser,
  onOpenHashtag,
}: HashtagFeedScreenProps) {
  const [posts, setPosts] = useState<PostDto[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadTagFeed = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setErrorMsg(null);
      try {
        const res = await mobileSearchApi.search({ q: `#${tag}`, type: 'tags', limit: 20 });
        setPosts(res.posts);
        setNextCursor(res.nextCursor);
        setHasMore(res.hasMore);
      } catch (err) {
        setErrorMsg(err instanceof MobileApiError ? err.message : 'Unable to load hashtag feed.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [tag],
  );

  useEffect(() => {
    void loadTagFeed(false);
  }, [loadTagFeed]);

  const handleLoadMore = useCallback(async () => {
    if (!hasMore || !nextCursor || loadingMore || loading || refreshing) return;
    setLoadingMore(true);
    try {
      const res = await mobileSearchApi.search({
        q: `#${tag}`,
        type: 'tags',
        cursor: nextCursor,
        limit: 20,
      });
      setPosts((prev) => {
        const seen = new Set(prev.map((p) => p.id));
        return [...prev, ...res.posts.filter((p) => !seen.has(p.id))];
      });
      setNextCursor(res.nextCursor);
      setHasMore(res.hasMore);
    } finally {
      setLoadingMore(false);
    }
  }, [hasMore, nextCursor, loadingMore, loading, refreshing, tag]);

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Pressable onPress={onBack} hitSlop={8} style={styles.backBtn}>
          <Text style={styles.backText}>← Back</Text>
        </Pressable>
        <View>
          <Text style={styles.title}>#{tag}</Text>
          <Text style={styles.subtitle}>
            {posts.length} {posts.length === 1 ? 'ping' : 'pings'}
          </Text>
        </View>
      </View>

      {loading && posts.length === 0 ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={colors.accent} />
        </View>
      ) : errorMsg && posts.length === 0 ? (
        <View style={styles.centered}>
          <Text style={styles.errorText}>{errorMsg}</Text>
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
            />
          )}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void loadTagFeed(true)}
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
            <View style={styles.centered}>
              <Text style={styles.emptyText}>No pings tagged #{tag} yet.</Text>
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
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
    backgroundColor: colors.bgSurface,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  backBtn: {
    paddingVertical: 4,
  },
  backText: {
    color: colors.accent,
    fontSize: 14,
    fontWeight: '600',
  },
  title: {
    color: colors.textPrimary,
    fontSize: 17,
    fontWeight: '700',
  },
  subtitle: {
    color: colors.textMuted,
    fontSize: 12,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  errorText: {
    color: colors.error,
    fontSize: 14,
  },
  emptyText: {
    color: colors.textMuted,
    fontSize: 14,
  },
  footerLoader: {
    paddingVertical: 16,
    alignItems: 'center',
  },
});
