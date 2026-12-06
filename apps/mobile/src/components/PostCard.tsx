import type { PostDto } from '@ping/shared';
import React, { memo, useEffect, useState } from 'react';
import { Image, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { mobileInteractionsApi } from '../lib/api';
import { colors } from '../theme';
import { RichPostText } from './RichPostText';

interface PostCardProps {
  post: PostDto;
  onOpenPost: (post: PostDto) => void;
  onOpenUser: (username: string) => void;
  onOpenHashtag: (tag: string) => void;
  onPostUpdated?: (updated: PostDto) => void;
}

function formatShortTime(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return `${diffSec}s`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d`;
  return new Date(iso).toLocaleDateString();
}

function PostCardBase({
  post,
  onOpenPost,
  onOpenUser,
  onOpenHashtag,
  onPostUpdated,
}: PostCardProps) {
  const [liked, setLiked] = useState(post.isLiked);
  const [likesCount, setLikesCount] = useState(post.likesCount);
  const [reposted, setReposted] = useState(post.isReposted);
  const [repostsCount, setRepostsCount] = useState(post.repostsCount);
  const [bookmarked, setBookmarked] = useState(post.isBookmarked);
  const [pendingAction, setPendingAction] = useState<string | null>(null);

  useEffect(() => {
    setLiked(post.isLiked);
    setLikesCount(post.likesCount);
    setReposted(post.isReposted);
    setRepostsCount(post.repostsCount);
    setBookmarked(post.isBookmarked);
  }, [post]);

  const handleLike = async () => {
    if (pendingAction === 'like') return;
    const prevLiked = liked;
    const prevCount = likesCount;
    const nextLiked = !prevLiked;

    setPendingAction('like');
    setLiked(nextLiked);
    setLikesCount(Math.max(0, prevCount + (nextLiked ? 1 : -1)));

    try {
      const res = nextLiked
        ? await mobileInteractionsApi.like(post.id)
        : await mobileInteractionsApi.unlike(post.id);
      setLiked(res.liked);
      setLikesCount(res.likesCount);
      onPostUpdated?.({ ...post, isLiked: res.liked, likesCount: res.likesCount });
    } catch {
      setLiked(prevLiked);
      setLikesCount(prevCount);
    } finally {
      setPendingAction(null);
    }
  };

  const handleRepost = async () => {
    if (pendingAction === 'repost') return;
    const prevReposted = reposted;
    const prevCount = repostsCount;
    const nextReposted = !prevReposted;

    setPendingAction('repost');
    setReposted(nextReposted);
    setRepostsCount(Math.max(0, prevCount + (nextReposted ? 1 : -1)));

    try {
      const res = nextReposted
        ? await mobileInteractionsApi.repost(post.id)
        : await mobileInteractionsApi.undoRepost(post.id);
      setReposted(res.reposted);
      setRepostsCount(res.repostsCount);
      onPostUpdated?.({ ...post, isReposted: res.reposted, repostsCount: res.repostsCount });
    } catch {
      setReposted(prevReposted);
      setRepostsCount(prevCount);
    } finally {
      setPendingAction(null);
    }
  };

  const handleBookmark = async () => {
    if (pendingAction === 'bookmark') return;
    const prevBookmarked = bookmarked;
    const nextBookmarked = !prevBookmarked;

    setPendingAction('bookmark');
    setBookmarked(nextBookmarked);

    try {
      const res = nextBookmarked
        ? await mobileInteractionsApi.bookmark(post.id)
        : await mobileInteractionsApi.unbookmark(post.id);
      setBookmarked(res.bookmarked);
      onPostUpdated?.({ ...post, isBookmarked: res.bookmarked });
    } catch {
      setBookmarked(prevBookmarked);
    } finally {
      setPendingAction(null);
    }
  };

  const handleShare = async () => {
    try {
      await Share.share({
        message: `@${post.author.username}: ${post.content}`,
      });
    } catch {
      // User dismissed share sheet
    }
  };

  const mediaUrls =
    post.attachments.length > 0
      ? post.attachments
          .filter((a) => a.mediaType !== 'VIDEO')
          .map((a) => ({ id: a.id, url: a.url }))
      : post.media
          .filter((m) => m.mediaType !== 'VIDEO')
          .map((m) => ({ id: m.id, url: m.mediaUrl }));

  const initials = post.author.fullName
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <Pressable onPress={() => onOpenPost(post)} style={styles.card}>
      {post.repostedBy ? (
        <Text style={styles.repostBanner}>Reposted by @{post.repostedBy.username}</Text>
      ) : null}

      <View style={styles.row}>
        <Pressable
          onPress={() => onOpenUser(post.author.username)}
          style={styles.avatarWrap}
          hitSlop={6}
        >
          {post.author.avatarUrl ? (
            <Image source={{ uri: post.author.avatarUrl }} style={styles.avatarImg} />
          ) : (
            <Text style={styles.avatarText}>{initials || '?'}</Text>
          )}
        </Pressable>

        <View style={styles.bodyCol}>
          <Pressable
            onPress={() => onOpenUser(post.author.username)}
            style={styles.authorHeader}
            hitSlop={4}
          >
            <Text style={styles.displayName} numberOfLines={1}>
              {post.author.fullName}
            </Text>
            <Text style={styles.handle} numberOfLines={1}>
              @{post.author.username} · {formatShortTime(post.createdAt)}
            </Text>
          </Pressable>

          <RichPostText
            text={post.content}
            style={styles.content}
            onPressHashtag={onOpenHashtag}
            onPressMention={onOpenUser}
          />

          {mediaUrls.length > 0 ? (
            <View style={styles.mediaGrid}>
              {mediaUrls.slice(0, 4).map((item) => (
                <Image
                  key={item.id}
                  source={{ uri: item.url }}
                  style={mediaUrls.length === 1 ? styles.mediaSingle : styles.mediaThumb}
                  resizeMode="cover"
                />
              ))}
            </View>
          ) : null}

          {post.linkPreview ? (
            <View style={styles.linkCard}>
              {post.linkPreview.siteName ? (
                <Text style={styles.linkSite}>{post.linkPreview.siteName}</Text>
              ) : null}
              <Text style={styles.linkTitle} numberOfLines={2}>
                {post.linkPreview.title}
              </Text>
              {post.linkPreview.description ? (
                <Text style={styles.linkDesc} numberOfLines={2}>
                  {post.linkPreview.description}
                </Text>
              ) : null}
            </View>
          ) : null}

          <View style={styles.actionsRow}>
            <Pressable onPress={() => onOpenPost(post)} style={styles.actionBtn} hitSlop={8}>
              <Text style={styles.actionText}>Reply · {post.repliesCount}</Text>
            </Pressable>

            <Pressable onPress={() => void handleRepost()} style={styles.actionBtn} hitSlop={8}>
              <Text style={[styles.actionText, reposted && styles.repostedText]}>
                Repost · {repostsCount}
              </Text>
            </Pressable>

            <Pressable onPress={() => void handleLike()} style={styles.actionBtn} hitSlop={8}>
              <Text style={[styles.actionText, liked && styles.likedText]}>
                Like · {likesCount}
              </Text>
            </Pressable>

            <Pressable onPress={() => void handleBookmark()} style={styles.actionBtn} hitSlop={8}>
              <Text style={[styles.actionText, bookmarked && styles.bookmarkedText]}>
                {bookmarked ? 'Saved' : 'Save'}
              </Text>
            </Pressable>

            <Pressable onPress={() => void handleShare()} style={styles.actionBtn} hitSlop={8}>
              <Text style={styles.actionText}>Share</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Pressable>
  );
}

export const PostCard = memo(PostCardBase);

const styles = StyleSheet.create({
  card: {
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
    backgroundColor: colors.bgCanvas,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  repostBanner: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 6,
    marginLeft: 52,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  avatarWrap: {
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
    color: colors.accent,
    fontSize: 14,
    fontWeight: '700',
  },
  bodyCol: {
    flex: 1,
    minWidth: 0,
  },
  authorHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  displayName: {
    color: colors.textPrimary,
    fontSize: 15,
    fontWeight: '700',
    flexShrink: 1,
  },
  handle: {
    color: colors.textMuted,
    fontSize: 13,
    flexShrink: 1,
  },
  content: {
    marginBottom: 8,
  },
  mediaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 4,
    marginBottom: 8,
  },
  mediaSingle: {
    width: '100%',
    height: 200,
    borderRadius: 14,
    backgroundColor: colors.bgElevated,
  },
  mediaThumb: {
    width: '48.5%',
    height: 130,
    borderRadius: 12,
    backgroundColor: colors.bgElevated,
  },
  linkCard: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    backgroundColor: colors.bgSurface,
    padding: 10,
    marginBottom: 8,
  },
  linkSite: {
    color: colors.accent,
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    marginBottom: 2,
  },
  linkTitle: {
    color: colors.textPrimary,
    fontSize: 13,
    fontWeight: '600',
  },
  linkDesc: {
    color: colors.textSecondary,
    fontSize: 12,
    marginTop: 2,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
    paddingTop: 4,
  },
  actionBtn: {
    paddingVertical: 4,
    paddingHorizontal: 2,
  },
  actionText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '600',
  },
  repostedText: {
    color: colors.success,
  },
  likedText: {
    color: colors.error,
  },
  bookmarkedText: {
    color: colors.accent,
  },
});
