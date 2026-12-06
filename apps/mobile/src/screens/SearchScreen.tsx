import type { PostDto, SearchType, SearchUserDto, TrendingTagDto } from '@ping/shared';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { PostCard } from '../components/PostCard';
import { MobileApiError, mobileSearchApi } from '../lib/api';
import { colors } from '../theme';

interface SearchScreenProps {
  onOpenPost: (post: PostDto) => void;
  onOpenUser: (username: string) => void;
  onOpenHashtag: (tag: string) => void;
}

export function SearchScreen({ onOpenPost, onOpenUser, onOpenHashtag }: SearchScreenProps) {
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [filter, setFilter] = useState<SearchType>('posts');

  const [posts, setPosts] = useState<PostDto[]>([]);
  const [users, setUsers] = useState<SearchUserDto[]>([]);
  const [trendingTags, setTrendingTags] = useState<TrendingTagDto[]>([]);
  const [suggestedUsers, setSuggestedUsers] = useState<SearchUserDto[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);

  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(query.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    if (query.trim().startsWith('#') && filter !== 'tags') {
      setFilter('tags');
    }
  }, [query, filter]);

  useEffect(() => {
    let active = true;
    Promise.all([
      mobileSearchApi.trendingTags(undefined, 12).catch(() => ({ items: [] })),
      mobileSearchApi.search({ q: '', type: 'users', limit: 6 }).catch(() => null),
    ]).then(([tagsRes, usersRes]) => {
      if (!active) return;
      setTrendingTags(tagsRes.items);
      if (usersRes) {
        setSuggestedUsers(usersRes.users);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const runSearch = useCallback(async (q: string, type: SearchType) => {
    if (!q && type !== 'users') {
      setPosts([]);
      setUsers([]);
      setNextCursor(null);
      setHasMore(false);
      setErrorMsg(null);
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await mobileSearchApi.search({ q, type, limit: 20 });
      setPosts(res.posts);
      setUsers(res.users);
      setNextCursor(res.nextCursor);
      setHasMore(res.hasMore);
    } catch (err) {
      setErrorMsg(err instanceof MobileApiError ? err.message : 'Search failed. Try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void runSearch(debouncedQuery, filter);
  }, [debouncedQuery, filter, runSearch]);

  const handleLoadMore = useCallback(async () => {
    if (!hasMore || !nextCursor || loadingMore || loading) return;
    setLoadingMore(true);
    try {
      const res = await mobileSearchApi.search({
        q: debouncedQuery,
        type: filter,
        cursor: nextCursor,
        limit: 20,
      });
      if (filter === 'users') {
        setUsers((prev) => {
          const seen = new Set(prev.map((u) => u.id));
          return [...prev, ...res.users.filter((u) => !seen.has(u.id))];
        });
      } else {
        setPosts((prev) => {
          const seen = new Set(prev.map((p) => p.id));
          return [...prev, ...res.posts.filter((p) => !seen.has(p.id))];
        });
      }
      setNextCursor(res.nextCursor);
      setHasMore(res.hasMore);
    } finally {
      setLoadingMore(false);
    }
  }, [hasMore, nextCursor, loadingMore, loading, debouncedQuery, filter]);

  const showDiscoveryState = debouncedQuery.length === 0 && filter !== 'users';

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.searchBar}>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search pings, @people, or #hashtags..."
            placeholderTextColor={colors.textMuted}
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.searchInput}
          />
          {query.length > 0 ? (
            <Pressable onPress={() => setQuery('')} hitSlop={8} style={styles.clearBtn}>
              <Text style={styles.clearBtnText}>Clear</Text>
            </Pressable>
          ) : null}
        </View>

        <View style={styles.chipsRow}>
          {(
            [
              { key: 'posts', label: 'Pings' },
              { key: 'users', label: 'People' },
              { key: 'tags', label: '#Hashtags' },
            ] as const
          ).map((chip) => {
            const active = filter === chip.key;
            return (
              <Pressable
                key={chip.key}
                onPress={() => setFilter(chip.key)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{chip.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {showDiscoveryState ? (
        <ScrollView contentContainerStyle={styles.discoveryBody}>
          <Text style={styles.sectionTitle}>Trending #hashtags</Text>
          {trendingTags.length === 0 ? (
            <Text style={styles.mutedText}>No hashtags yet. Post with #ping to start a trend.</Text>
          ) : (
            <View style={styles.tagsWrap}>
              {trendingTags.map((item) => (
                <Pressable
                  key={item.tag}
                  onPress={() => onOpenHashtag(item.tag)}
                  style={styles.tagPill}
                >
                  <Text style={styles.tagPillLabel}>#{item.tag}</Text>
                  <Text style={styles.tagPillCount}>{item.count}</Text>
                </Pressable>
              ))}
            </View>
          )}

          <Text style={[styles.sectionTitle, styles.sectionSpacer]}>Suggested people</Text>
          {suggestedUsers.map((person) => (
            <Pressable
              key={person.id}
              onPress={() => onOpenUser(person.username)}
              style={styles.userRow}
            >
              <View style={styles.avatar}>
                {person.avatarUrl ? (
                  <Image source={{ uri: person.avatarUrl }} style={styles.avatarImg} />
                ) : (
                  <Text style={styles.avatarText}>{person.fullName.slice(0, 2).toUpperCase()}</Text>
                )}
              </View>
              <View style={styles.userMeta}>
                <Text style={styles.userName}>{person.fullName}</Text>
                <Text style={styles.userHandle}>@{person.username}</Text>
              </View>
              <Text style={styles.followerBadge}>{person.followersCount} followers</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : loading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={colors.accent} />
        </View>
      ) : errorMsg ? (
        <View style={styles.centered}>
          <Text style={styles.errorText}>{errorMsg}</Text>
        </View>
      ) : filter === 'users' ? (
        <FlatList
          data={users}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <Pressable onPress={() => onOpenUser(item.username)} style={styles.userRow}>
              <View style={styles.avatar}>
                {item.avatarUrl ? (
                  <Image source={{ uri: item.avatarUrl }} style={styles.avatarImg} />
                ) : (
                  <Text style={styles.avatarText}>{item.fullName.slice(0, 2).toUpperCase()}</Text>
                )}
              </View>
              <View style={styles.userMeta}>
                <Text style={styles.userName}>{item.fullName}</Text>
                <Text style={styles.userHandle}>@{item.username}</Text>
                {item.bio ? (
                  <Text style={styles.userBio} numberOfLines={1}>
                    {item.bio}
                  </Text>
                ) : null}
              </View>
              <Text style={styles.followerBadge}>
                {item.isFollowing ? 'Following' : `${item.followersCount}`}
              </Text>
            </Pressable>
          )}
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
              <Text style={styles.mutedText}>
                No people found for &ldquo;{debouncedQuery}&rdquo;.
              </Text>
            </View>
          }
        />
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
              <Text style={styles.mutedText}>
                No pings found for &ldquo;{debouncedQuery}&rdquo;.
              </Text>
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
    paddingVertical: 12,
    gap: 10,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.bgInput,
    borderWidth: 1,
    borderColor: colors.borderInput,
    borderRadius: 12,
    paddingHorizontal: 12,
  },
  searchInput: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: 15,
    paddingVertical: 10,
  },
  clearBtn: {
    paddingLeft: 8,
  },
  clearBtnText: {
    color: colors.accent,
    fontSize: 13,
    fontWeight: '600',
  },
  chipsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  chip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    backgroundColor: colors.bgInput,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  chipActive: {
    borderColor: colors.accent,
    backgroundColor: colors.accentMuted,
  },
  chipText: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  chipTextActive: {
    color: colors.accent,
  },
  discoveryBody: {
    padding: 16,
  },
  sectionTitle: {
    color: colors.textPrimary,
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 10,
  },
  sectionSpacer: {
    marginTop: 24,
  },
  tagsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  tagPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    backgroundColor: colors.bgSurface,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  tagPillLabel: {
    color: colors.accent,
    fontSize: 13,
    fontWeight: '700',
  },
  tagPillCount: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '600',
  },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.bgElevated,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImg: {
    width: 40,
    height: 40,
  },
  avatarText: {
    color: colors.accentSecondary,
    fontSize: 13,
    fontWeight: '700',
  },
  userMeta: {
    flex: 1,
    minWidth: 0,
  },
  userName: {
    color: colors.textPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
  userHandle: {
    color: colors.textMuted,
    fontSize: 13,
  },
  userBio: {
    color: colors.textSecondary,
    fontSize: 12,
    marginTop: 2,
  },
  followerBadge: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  mutedText: {
    color: colors.textMuted,
    fontSize: 14,
  },
  errorText: {
    color: colors.error,
    fontSize: 14,
    textAlign: 'center',
  },
  footerLoader: {
    paddingVertical: 16,
    alignItems: 'center',
  },
});
