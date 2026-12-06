import { parseRichTextSegments } from '@ping/shared';
import React, { useMemo } from 'react';
import { StyleSheet, Text, type StyleProp, type TextStyle } from 'react-native';
import { colors } from '../theme';

interface RichPostTextProps {
  text: string;
  style?: StyleProp<TextStyle>;
  onPressHashtag?: (tag: string) => void;
  onPressMention?: (username: string) => void;
}

export function RichPostText({ text, style, onPressHashtag, onPressMention }: RichPostTextProps) {
  const segments = useMemo(() => parseRichTextSegments(text), [text]);

  return (
    <Text style={[styles.baseText, style]}>
      {segments.map((seg, idx) => {
        if (seg.type === 'hashtag') {
          return (
            <Text
              key={`tag-${idx}-${seg.value}`}
              style={styles.hashtag}
              onPress={onPressHashtag ? () => onPressHashtag(seg.value) : undefined}
            >
              {seg.text}
            </Text>
          );
        }

        if (seg.type === 'mention') {
          return (
            <Text
              key={`mention-${idx}-${seg.value}`}
              style={styles.mention}
              onPress={onPressMention ? () => onPressMention(seg.value) : undefined}
            >
              {seg.text}
            </Text>
          );
        }

        return <Text key={`txt-${idx}`}>{seg.text}</Text>;
      })}
    </Text>
  );
}

const styles = StyleSheet.create({
  baseText: {
    color: colors.textPrimary,
    fontSize: 15,
    lineHeight: 22,
  },
  hashtag: {
    color: colors.accent,
    fontWeight: '600',
  },
  mention: {
    color: colors.accentSecondary,
    fontWeight: '600',
  },
});
