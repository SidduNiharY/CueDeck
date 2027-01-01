import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { HIGHLIGHT_COLORS, type HighlightColor } from '@cuedeck/types';
import { MOBILE_RADII, type QuietStudioPalette } from '../theme/palette';

interface InlineHighlightModalProps {
  visible: boolean;
  initialPassage: string;
  palette: QuietStudioPalette;
  onClose: () => void;
  onSave: (payload: {
    quoteText: string;
    note: string;
    color: HighlightColor;
  }) => Promise<void>;
}

export function InlineHighlightModal({
  visible,
  initialPassage,
  palette,
  onClose,
  onSave,
}: InlineHighlightModalProps) {
  const [quoteText, setQuoteText] = useState(initialPassage);
  const [note, setNote] = useState('');
  const [color, setColor] = useState<HighlightColor>('amber');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (visible) {
      setQuoteText(initialPassage);
      setNote('');
    }
  }, [visible, initialPassage]);

  const handleSave = async () => {
    if (!quoteText.trim() || saving) return;
    setSaving(true);
    try {
      await onSave({ quoteText: quoteText.trim(), note: note.trim(), color });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={[styles.backdrop, { backgroundColor: palette.bg.overlay }]}
      >
        <Pressable style={{ flex: 1 }} onPress={onClose} />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: palette.bg.elevated,
              borderColor: palette.border.hairline,
            },
          ]}
        >
          <View style={styles.headerRow}>
            <Text style={[styles.title, { color: palette.ink.primary }]}>
              Save Text Highlight
            </Text>
            <Pressable onPress={onClose} hitSlop={10}>
              <Ionicons name="close" size={21} color={palette.ink.secondary} />
            </Pressable>
          </View>

          <View style={styles.swatchRow}>
            {HIGHLIGHT_COLORS.map((swatchKey) => {
              const sw = palette.highlights[swatchKey];
              const selected = color === swatchKey;
              return (
                <Pressable
                  key={swatchKey}
                  onPress={() => setColor(swatchKey)}
                  style={[
                    styles.swatchPill,
                    {
                      backgroundColor: selected ? sw.bg : palette.bg.muted,
                      borderColor: selected ? sw.dot : 'transparent',
                    },
                  ]}
                >
                  <View style={[styles.swatchDot, { backgroundColor: sw.dot }]} />
                  <Text
                    style={[
                      styles.swatchLabel,
                      { color: selected ? sw.text : palette.ink.secondary },
                    ]}
                  >
                    {sw.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <TextInput
            value={quoteText}
            onChangeText={setQuoteText}
            multiline
            numberOfLines={4}
            placeholder="Paste or edit the highlighted passage…"
            placeholderTextColor={palette.ink.tertiary}
            style={[
              styles.textarea,
              {
                backgroundColor: palette.bg.canvas,
                borderColor: palette.border.hairline,
                color: palette.ink.primary,
              },
            ]}
          />

          <TextInput
            value={note}
            onChangeText={setNote}
            placeholder="Add an annotation (optional)…"
            placeholderTextColor={palette.ink.tertiary}
            style={[
              styles.input,
              {
                backgroundColor: palette.bg.canvas,
                borderColor: palette.border.hairline,
                color: palette.ink.primary,
              },
            ]}
          />

          <Pressable
            onPress={handleSave}
            disabled={!quoteText.trim() || saving}
            style={({ pressed }) => [
              styles.saveBtn,
              {
                backgroundColor: palette.ink.accent,
                opacity: !quoteText.trim() || saving ? 0.6 : 1,
                transform: [{ scale: pressed ? 0.98 : 1 }],
              },
            ]}
          >
            <Ionicons name="bookmark" size={16} color="#FAF8F4" />
            <Text style={styles.saveText}>
              {saving ? 'Saving…' : 'Save Highlight'}
            </Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: MOBILE_RADII.sheet,
    borderTopRightRadius: MOBILE_RADII.sheet,
    borderTopWidth: 1,
    padding: 20,
    gap: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
  },
  swatchRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  swatchPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1.5,
  },
  swatchDot: {
    width: 8,
    height: 8,
    borderRadius: 999,
  },
  swatchLabel: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  textarea: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    minHeight: 92,
    fontSize: 14,
    lineHeight: 20,
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 14,
  },
  saveBtn: {
    minHeight: 46,
    borderRadius: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  saveText: {
    color: '#FAF8F4',
    fontSize: 15,
    fontWeight: '700',
  },
});
