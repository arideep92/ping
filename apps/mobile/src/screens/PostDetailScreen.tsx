import type { PostDto, PostReplyDto } from '@ping/shared';
import { createReplySchema } from '@ping/validation';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { PostCard } from '../components/PostCard';
import { RichPostText } from '../components/RichPostText';
import { MobileApiError, mobilePostsApi } from '../lib/api';
import { colors } from '../theme';

interface PostDetailScreenProps {
  initialPost: PostDto;
  onBack: () => void;
  onOpenUser: (username: string) => void;
  onOpenHashtag: (tag: string) => void;
}

export function PostDetailScreen({
  initialPost,
  onBack,
  onOpenUser,
  onOpenHashtag,
}: PostDetailScreenProps) {
  const [post, setPost] = useState<PostDto>(initialPost);
  const [replies, setReplies] = useState<PostReplyDto[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingReplies, setLoadingReplies] = useState(true);
  const [replyText, setReplyText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadThread = useCallback(async () => {
    setLoadingReplies(true);
    try {
      const [postRes, repliesRes] = await Promise.all([
        mobilePostsApi.getPost(initialPost.id),
        mobilePostsApi.getReplies(initialPost.id, null, 20),
      ]);
      setPost(postRes.post);
      setReplies(repliesRes.items);
      setNextCursor(repliesRes.nextCursor);
      setHasMore(repliesRes.hasMore);
    } catch (err) {
      setErrorMsg(err instanceof MobileApiError ? err.message : 'Unable to load replies.');
    } finally {
      setLoadingReplies(false);
    }
  }, [initialPost.id]);

  useEffect(() => {
    void loadThread();
  }, [loadThread]);

  const handleLoadMoreReplies = async () => {
    if (!hasMore || !nextCursor) return;
    const res = await mobilePostsApi.getReplies(post.id, nextCursor, 20).catch(() => null);
    if (!res) return;
    setReplies((prev) => {
      const seen = new Set(prev.map((r) => r.id));
      return [...prev, ...res.items.filter((r) => !seen.has(r.id))];
    });
    setNextCursor(res.nextCursor);
    setHasMore(res.hasMore);
  };

  const handleSendReply = async () => {
    if (submitting) return;
    setErrorMsg(null);
    const parsed = createReplySchema.safeParse({ content: replyText });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Enter a valid reply.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await mobilePostsApi.createReply(post.id, parsed.data);
      setReplies((prev) => [...prev, res.reply]);
      setPost((prev) => ({ ...prev, repliesCount: res.postRepliesCount }));
      setReplyText('');
    } catch (err) {
      setErrorMsg(err instanceof MobileApiError ? err.message : 'Unable to post reply.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.header}>
        <Pressable onPress={onBack} hitSlop={8}>
          <Text style={styles.backText}>← Back</Text>
        </Pressable>
        <Text style={styles.headerTitle}>Thread</Text>
      </View>

      <FlatList
        data={replies}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={
          <View>
            <PostCard
              post={post}
              onOpenPost={() => undefined}
              onOpenUser={onOpenUser}
              onOpenHashtag={onOpenHashtag}
              onPostUpdated={setPost}
            />
            <View style={styles.repliesHeader}>
              <Text style={styles.repliesHeaderText}>Replies ({post.repliesCount})</Text>
            </View>
            {loadingReplies ? (
              <View style={styles.loaderWrap}>
                <ActivityIndicator size="small" color={colors.accent} />
              </View>
            ) : null}
          </View>
        }
        renderItem={({ item }) => (
          <View style={styles.replyCard}>
            <Pressable onPress={() => onOpenUser(item.author.username)} style={styles.replyHeader}>
              <Text style={styles.replyAuthor}>{item.author.fullName}</Text>
              <Text style={styles.replyHandle}>@{item.author.username}</Text>
            </Pressable>
            <RichPostText
              text={item.content}
              onPressHashtag={onOpenHashtag}
              onPressMention={onOpenUser}
            />
          </View>
        )}
        onEndReached={() => void handleLoadMoreReplies()}
        onEndReachedThreshold={0.4}
        ListEmptyComponent={
          !loadingReplies ? (
            <View style={styles.emptyWrap}>
              <Text style={styles.emptyText}>No replies yet. Start the conversation below.</Text>
            </View>
          ) : undefined
        }
      />

      {errorMsg ? (
        <View style={styles.errorBanner}>
          <Text style={styles.errorText}>{errorMsg}</Text>
        </View>
      ) : null}

      <View style={styles.replyBar}>
        <TextInput
          value={replyText}
          onChangeText={setReplyText}
          placeholder={`Reply to @${post.author.username}...`}
          placeholderTextColor={colors.textMuted}
          style={styles.replyInput}
        />
        <Pressable
          onPress={() => void handleSendReply()}
          disabled={submitting || !replyText.trim()}
          style={[styles.replyBtn, (!replyText.trim() || submitting) && styles.replyBtnDisabled]}
        >
          <Text style={styles.replyBtnText}>{submitting ? '...' : 'Reply'}</Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bgCanvas },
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
  backText: { color: colors.accent, fontSize: 14, fontWeight: '600' },
  headerTitle: { color: colors.textPrimary, fontSize: 17, fontWeight: '700' },
  repliesHeader: {
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
    backgroundColor: colors.bgSurface,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  repliesHeaderText: { color: colors.textSecondary, fontSize: 13, fontWeight: '700' },
  loaderWrap: { paddingVertical: 20, alignItems: 'center' },
  replyCard: {
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 4,
  },
  replyHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  replyAuthor: { color: colors.textPrimary, fontSize: 14, fontWeight: '700' },
  replyHandle: { color: colors.textMuted, fontSize: 13 },
  emptyWrap: { padding: 28, alignItems: 'center' },
  emptyText: { color: colors.textMuted, fontSize: 13 },
  errorBanner: {
    backgroundColor: colors.errorBg,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  errorText: { color: colors.error, fontSize: 12 },
  replyBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
    backgroundColor: colors.bgSurface,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  replyInput: {
    flex: 1,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.borderInput,
    backgroundColor: colors.bgInput,
    color: colors.textPrimary,
    paddingHorizontal: 14,
    paddingVertical: 9,
    fontSize: 14,
  },
  replyBtn: {
    borderRadius: 999,
    backgroundColor: colors.accent,
    paddingHorizontal: 16,
    paddingVertical: 9,
  },
  replyBtnDisabled: { opacity: 0.45 },
  replyBtnText: { color: '#06121A', fontSize: 13, fontWeight: '700' },
});
