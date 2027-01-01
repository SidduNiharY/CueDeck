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
import { formatDuration } from '../utils/format';

interface HighlightMomentModalProps {
  visible: boolean;
  startSec: number;
  endSec: number;
  initialQuote: string;
  palette: QuietStudioPalette;
  onClose: () => void;
  onSave: (payload: {
    quoteText: string;
    note: string;
    color: HighlightColor;
    startSec: number;
    endSec: number;
  }) => Promise<void>;
}

export function HighlightMomentModal({
  visible,
  startSec,
  endSec,
  initialQuote,
  palette,
  onClose,
  onSave,
}: HighlightMomentModalProps) {
  const [quoteText, setQuoteText] = useState(initialQuote);
  const [note, setNote] = useState('');
  const [color, setColor] = useState<HighlightColor>('amber');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (visible) {
      setQuoteText(initialQuote);
      setNote('');
    }
  }, [visible, initialQuote]);

  const handleSave = async () => {
    if (!quoteText.trim() || saving) return;
    setSaving(true);
    try {
      await onSave({
        quoteText: quoteText.trim(),
        note: note.trim(),
        color,
        startSec,
        endSec,
      });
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
            <View style={styles.titleCluster}>
              <Ionicons name="sparkles" size={17} color={palette.ink.accent} />
              <Text style={[styles.title, { color: palette.ink.primary }]}>
                Highlight Moment
              </Text>
              <View
                style={[
                  styles.tsPill,
                  { backgroundColor: palette.ink.accentSoft },
                ]}
              >
                <Text style={[styles.tsText, { color: palette.ink.accent }]}>
                  {formatDuration(startSec)} – {formatDuration(endSec)}
                </Text>
              </View>
            </View>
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

          <View style={styles.fieldGroup}>
            <Text style={[styles.label, { color: palette.ink.secondary }]}>
              Transcript Excerpt
            </Text>
            <TextInput
              value={quoteText}
              onChangeText={setQuoteText}
              multiline
              numberOfLines={3}
              placeholder="Captured transcript moment…"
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
          </View>

          <View style={styles.fieldGroup}>
            <Text style={[styles.label, { color: palette.ink.secondary }]}>
              Personal Note (optional)
            </Text>
            <TextInput
              value={note}
              onChangeText={setNote}
              placeholder="Why does this moment matter?"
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
          </View>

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
              {saving ? 'Saving…' : 'Pin Moment to Vault'}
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
    gap: 14,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  titleCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
  },
  tsPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 7,
  },
  tsText: {
    fontSize: 11.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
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
  fieldGroup: {
    gap: 6,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
  },
  textarea: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    minHeight: 82,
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
