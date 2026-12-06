import {
  AUTH_CONSTANTS,
  type AuthUserDto,
  type PostDto,
  type SearchUserDto,
  type TrendingTagDto,
} from '@ping/shared';
import { createPostSchema } from '@ping/validation';
import * as ImagePicker from 'expo-image-picker';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  MobileApiError,
  mobileMediaApi,
  mobilePostsApi,
  mobileSearchApi,
  type MobileImageAssetInput,
} from '../lib/api';
import { colors } from '../theme';

interface ComposeModalProps {
  visible: boolean;
  user: AuthUserDto;
  onClose: () => void;
  onCreated: (post: PostDto) => void;
}

interface ActiveToken {
  kind: 'hashtag' | 'mention';
  prefix: string;
  start: number;
  end: number;
}

interface MobileComposerImage {
  localId: string;
  asset: MobileImageAssetInput;
  status: 'uploading' | 'ready' | 'error';
  attachmentId?: string;
  fileId?: string;
  error?: string;
}

function detectActiveToken(text: string, cursorPos: number): ActiveToken | null {
  const before = text.slice(0, cursorPos);
  const match = before.match(/(?:^|[^a-zA-Z0-9_])([#@])([a-zA-Z0-9_]{0,30})$/);
  if (!match) return null;
  const trigger = match[1];
  const prefix = match[2] ?? '';
  const tokenText = `${trigger}${prefix}`;
  const start = before.length - tokenText.length;
  return {
    kind: trigger === '#' ? 'hashtag' : 'mention',
    prefix,
    start,
    end: cursorPos,
  };
}

export function ComposeModal({ visible, user, onClose, onCreated }: ComposeModalProps) {
  const [content, setContent] = useState('');
  const [cursorPos, setCursorPos] = useState(0);
  const [images, setImages] = useState<MobileComposerImage[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [tagSuggestions, setTagSuggestions] = useState<TrendingTagDto[]>([]);
  const [userSuggestions, setUserSuggestions] = useState<SearchUserDto[]>([]);

  const activeToken = useMemo(() => detectActiveToken(content, cursorPos), [content, cursorPos]);

  useEffect(() => {
    if (!visible) {
      setTagSuggestions([]);
      setUserSuggestions([]);
      setErrorMsg(null);
    }
  }, [visible]);

  useEffect(() => {
    if (!visible || !activeToken) {
      setTagSuggestions([]);
      setUserSuggestions([]);
      return;
    }

    let active = true;
    const timer = setTimeout(() => {
      if (activeToken.kind === 'hashtag') {
        mobileSearchApi
          .trendingTags(activeToken.prefix || undefined, 6)
          .then((res) => {
            if (active) {
              setTagSuggestions(res.items);
              setUserSuggestions([]);
            }
          })
          .catch(() => null);
      } else {
        mobileSearchApi
          .search({ q: activeToken.prefix, type: 'users', limit: 6 })
          .then((res) => {
            if (active) {
              setUserSuggestions(res.users);
              setTagSuggestions([]);
            }
          })
          .catch(() => null);
      }
    }, 180);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [visible, activeToken]);

  const applySuggestion = (replacement: string) => {
    if (!activeToken) return;
    const next =
      content.slice(0, activeToken.start) + replacement + ' ' + content.slice(activeToken.end);
    const nextPos = activeToken.start + replacement.length + 1;
    setContent(next);
    setCursorPos(nextPos);
    setTagSuggestions([]);
    setUserSuggestions([]);
  };

  const uploadSingleImage = async (localId: string, asset: MobileImageAssetInput) => {
    try {
      const validated = await mobileMediaApi.uploadPostImage(asset);
      setImages((prev) =>
        prev.map((item) =>
          item.localId === localId
            ? {
                ...item,
                status: 'ready',
                attachmentId: validated.id,
                fileId: validated.fileId,
                error: undefined,
              }
            : item,
        ),
      );
    } catch (err) {
      const message =
        err instanceof MobileApiError ? err.message : 'Upload failed. Tap retry or remove.';
      setImages((prev) =>
        prev.map((item) =>
          item.localId === localId ? { ...item, status: 'error', error: message } : item,
        ),
      );
    }
  };

  const enqueueAssets = (assets: ImagePicker.ImagePickerAsset[]) => {
    const remainingSlots = AUTH_CONSTANTS.POST_MAX_MEDIA - images.length;
    if (remainingSlots <= 0) {
      setErrorMsg(`You can attach up to ${AUTH_CONSTANTS.POST_MAX_MEDIA} images per ping.`);
      return;
    }

    const picked = assets.slice(0, remainingSlots);
    const newEntries: MobileComposerImage[] = picked.map((asset, index) => ({
      localId: `img_${Date.now()}_${index}_${Math.random().toString(36).slice(2, 7)}`,
      asset: {
        uri: asset.uri,
        fileName: asset.fileName ?? null,
        mimeType: asset.mimeType ?? null,
        fileSize: asset.fileSize ?? null,
        width: asset.width,
        height: asset.height,
      },
      status: 'uploading',
    }));

    setImages((prev) => [...prev, ...newEntries]);
    for (const entry of newEntries) {
      void uploadSingleImage(entry.localId, entry.asset);
    }
  };

  const handlePickFromLibrary = async () => {
    setErrorMsg(null);
    const remainingSlots = AUTH_CONSTANTS.POST_MAX_MEDIA - images.length;
    if (remainingSlots <= 0) {
      setErrorMsg(`Maximum ${AUTH_CONSTANTS.POST_MAX_MEDIA} images allowed.`);
      return;
    }

    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setErrorMsg('Photo library permission is required to attach images.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: remainingSlots > 1,
      selectionLimit: remainingSlots,
      quality: 0.85,
    });

    if (!result.canceled && result.assets.length > 0) {
      enqueueAssets(result.assets);
    }
  };

  const handleCaptureCamera = async () => {
    setErrorMsg(null);
    if (images.length >= AUTH_CONSTANTS.POST_MAX_MEDIA) {
      setErrorMsg(`Maximum ${AUTH_CONSTANTS.POST_MAX_MEDIA} images allowed.`);
      return;
    }

    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      setErrorMsg('Camera permission is required to take a photo.');
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 0.85,
    });

    if (!result.canceled && result.assets.length > 0) {
      enqueueAssets(result.assets);
    }
  };

  const handleRemoveImage = (localId: string) => {
    const target = images.find((img) => img.localId === localId);
    setImages((prev) => prev.filter((img) => img.localId !== localId));
    if (target?.fileId) {
      void mobileMediaApi.deleteMedia(target.fileId).catch(() => null);
    }
  };

  const handleRetryImage = (localId: string) => {
    const target = images.find((img) => img.localId === localId);
    if (!target) return;
    setImages((prev) =>
      prev.map((img) =>
        img.localId === localId ? { ...img, status: 'uploading', error: undefined } : img,
      ),
    );
    void uploadSingleImage(localId, target.asset);
  };

  const hasUploadingImages = images.some((img) => img.status === 'uploading');
  const hasFailedImages = images.some((img) => img.status === 'error');
  const readyAttachmentIds = images
    .filter((img): img is MobileComposerImage & { attachmentId: string } =>
      Boolean(img.status === 'ready' && img.attachmentId),
    )
    .map((img) => img.attachmentId);

  const handlePublish = async () => {
    if (submitting || hasUploadingImages || hasFailedImages) return;
    setErrorMsg(null);

    const parsed = createPostSchema.safeParse({
      content,
      ...(readyAttachmentIds.length > 0 ? { attachmentIds: readyAttachmentIds } : {}),
    });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Enter between 1 and 280 characters.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await mobilePostsApi.createPost(parsed.data);
      setContent('');
      setCursorPos(0);
      setImages([]);
      onCreated(res.post);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof MobileApiError ? err.message : 'Unable to publish ping.');
    } finally {
      setSubmitting(false);
    }
  };

  const remaining = AUTH_CONSTANTS.POST_MAX_LENGTH - content.length;
  const publishDisabled =
    submitting ||
    hasUploadingImages ||
    hasFailedImages ||
    content.trim().length === 0 ||
    remaining < 0;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.header}>
          <Pressable onPress={onClose} disabled={submitting} hitSlop={8}>
            <Text style={styles.cancelText}>Cancel</Text>
          </Pressable>
          <Text style={styles.headerTitle}>New Ping</Text>
          <Pressable
            onPress={() => void handlePublish()}
            disabled={publishDisabled}
            style={[styles.publishBtn, publishDisabled && styles.publishBtnDisabled]}
          >
            {submitting ? (
              <ActivityIndicator size="small" color="#06121A" />
            ) : (
              <Text style={styles.publishText}>Post</Text>
            )}
          </Pressable>
        </View>

        {errorMsg ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{errorMsg}</Text>
          </View>
        ) : null}

        <View style={styles.composerBody}>
          <Text style={styles.authorHint}>Posting as @{user.username}</Text>
          <TextInput
            value={content}
            onChangeText={(next) => setContent(next)}
            onSelectionChange={(e) => setCursorPos(e.nativeEvent.selection.end)}
            placeholder="Share a thought, #hashtag, or @mention..."
            placeholderTextColor={colors.textMuted}
            multiline
            autoFocus
            maxLength={AUTH_CONSTANTS.POST_MAX_LENGTH + 20}
            style={styles.textInput}
            textAlignVertical="top"
          />

          {images.length > 0 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.previewStrip}
              contentContainerStyle={styles.previewContent}
            >
              {images.map((item) => (
                <View key={item.localId} style={styles.previewCard}>
                  <Image source={{ uri: item.asset.uri }} style={styles.previewImg} />

                  <Pressable
                    onPress={() => handleRemoveImage(item.localId)}
                    hitSlop={6}
                    style={styles.removeBadge}
                  >
                    <Text style={styles.removeBadgeText}>×</Text>
                  </Pressable>

                  {item.status === 'uploading' ? (
                    <View style={styles.previewOverlay}>
                      <ActivityIndicator size="small" color={colors.accent} />
                    </View>
                  ) : item.status === 'error' ? (
                    <Pressable
                      onPress={() => handleRetryImage(item.localId)}
                      style={styles.previewErrorOverlay}
                    >
                      <Text style={styles.retryText}>Retry</Text>
                    </Pressable>
                  ) : null}
                </View>
              ))}
            </ScrollView>
          ) : null}
        </View>

        {(tagSuggestions.length > 0 || userSuggestions.length > 0) && activeToken ? (
          <ScrollView
            horizontal
            keyboardShouldPersistTaps="always"
            showsHorizontalScrollIndicator={false}
            style={styles.suggestionsBar}
            contentContainerStyle={styles.suggestionsContent}
          >
            {tagSuggestions.map((item) => (
              <Pressable
                key={item.tag}
                onPress={() => applySuggestion(`#${item.tag}`)}
                style={styles.suggestionPill}
              >
                <Text style={styles.suggestionTag}>#{item.tag}</Text>
                <Text style={styles.suggestionCount}>{item.count}</Text>
              </Pressable>
            ))}

            {userSuggestions.map((u) => (
              <Pressable
                key={u.id}
                onPress={() => applySuggestion(`@${u.username}`)}
                style={styles.suggestionPill}
              >
                <Text style={styles.suggestionMention}>@{u.username}</Text>
              </Pressable>
            ))}
          </ScrollView>
        ) : null}

        <View style={styles.footer}>
          <View style={styles.mediaActions}>
            <Pressable
              onPress={() => void handlePickFromLibrary()}
              disabled={submitting || images.length >= AUTH_CONSTANTS.POST_MAX_MEDIA}
              style={[
                styles.mediaBtn,
                images.length >= AUTH_CONSTANTS.POST_MAX_MEDIA && styles.mediaBtnDisabled,
              ]}
            >
              <Text style={styles.mediaBtnText}>
                Photos ({images.length}/{AUTH_CONSTANTS.POST_MAX_MEDIA})
              </Text>
            </Pressable>

            <Pressable
              onPress={() => void handleCaptureCamera()}
              disabled={submitting || images.length >= AUTH_CONSTANTS.POST_MAX_MEDIA}
              style={[
                styles.mediaBtn,
                images.length >= AUTH_CONSTANTS.POST_MAX_MEDIA && styles.mediaBtnDisabled,
              ]}
            >
              <Text style={styles.mediaBtnText}>Camera</Text>
            </Pressable>
          </View>

          <Text style={[styles.counter, remaining < 0 && styles.counterError]}>{remaining}</Text>
        </View>
      </KeyboardAvoidingView>
    </Modal>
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
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
    backgroundColor: colors.bgSurface,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  cancelText: {
    color: colors.textSecondary,
    fontSize: 15,
    fontWeight: '600',
  },
  headerTitle: {
    color: colors.textPrimary,
    fontSize: 16,
    fontWeight: '700',
  },
  publishBtn: {
    backgroundColor: colors.accent,
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 8,
    minWidth: 68,
    alignItems: 'center',
  },
  publishBtnDisabled: {
    opacity: 0.45,
  },
  publishText: {
    color: '#06121A',
    fontSize: 14,
    fontWeight: '700',
  },
  errorBox: {
    backgroundColor: colors.errorBg,
    borderBottomWidth: 1,
    borderBottomColor: colors.errorBorder,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  errorText: {
    color: colors.error,
    fontSize: 13,
  },
  composerBody: {
    flex: 1,
    padding: 16,
  },
  authorHint: {
    color: colors.textMuted,
    fontSize: 12,
    marginBottom: 8,
  },
  textInput: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: 17,
    lineHeight: 24,
  },
  previewStrip: {
    maxHeight: 112,
    marginTop: 12,
  },
  previewContent: {
    gap: 10,
    alignItems: 'center',
  },
  previewCard: {
    width: 96,
    height: 96,
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    backgroundColor: colors.bgElevated,
  },
  previewImg: {
    width: 96,
    height: 96,
  },
  removeBadge: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(0,0,0,0.75)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  removeBadgeText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 18,
  },
  previewOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(11, 13, 18, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewErrorOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(244, 63, 94, 0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  retryText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  suggestionsBar: {
    maxHeight: 50,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
    backgroundColor: colors.bgSurface,
  },
  suggestionsContent: {
    alignItems: 'center',
    paddingHorizontal: 12,
    gap: 8,
  },
  suggestionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.borderInput,
    backgroundColor: colors.bgElevated,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  suggestionTag: {
    color: colors.accent,
    fontSize: 13,
    fontWeight: '700',
  },
  suggestionMention: {
    color: colors.accentSecondary,
    fontSize: 13,
    fontWeight: '700',
  },
  suggestionCount: {
    color: colors.textMuted,
    fontSize: 11,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  mediaActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  mediaBtn: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.borderInput,
    backgroundColor: colors.bgElevated,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  mediaBtnDisabled: {
    opacity: 0.4,
  },
  mediaBtnText: {
    color: colors.accent,
    fontSize: 12,
    fontWeight: '700',
  },
  counter: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '700',
  },
  counterError: {
    color: colors.error,
  },
});
