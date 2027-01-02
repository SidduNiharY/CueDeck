import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useCueDeckStore } from '../store/cuedeckStore';

/**
 * Floating 5-second Undo toast shown immediately after 1-click "Done & Delete".
 */
export function UndoDeleteBanner() {
  const { deletedToast, palette, undoLastDelete, dismissDeleteToast } =
    useCueDeckStore();

  if (!deletedToast) return null;

  return (
    <View style={styles.wrap} pointerEvents="box-none">
      <View
        style={[
          styles.toast,
          {
            backgroundColor: palette.ink.primary,
            borderColor: palette.border.strong,
          },
        ]}
      >
        <Ionicons name="checkmark-circle" size={17} color={palette.status.live} />
        <Text
          numberOfLines={1}
          style={[styles.message, { color: palette.ink.inverse }]}
        >
          Done & deleted “{deletedToast.item.title}”
        </Text>
        <Pressable
          onPress={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(
              () => {},
            );
            void undoLastDelete();
          }}
          accessibilityRole="button"
          accessibilityLabel="Undo delete"
          style={[styles.undoBtn, { backgroundColor: palette.ink.accent }]}
        >
          <Text style={styles.undoText}>Undo</Text>
        </Pressable>
        <Pressable onPress={dismissDeleteToast} hitSlop={8}>
          <Ionicons name="close" size={16} color={palette.ink.tertiary} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 14,
    right: 14,
    bottom: 76,
    zIndex: 80,
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 13,
    paddingVertical: 10,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 8,
  },
  message: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
  },
  undoBtn: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 7,
  },
  undoText: {
    color: '#FAF8F4',
    fontSize: 12.5,
    fontWeight: '700',
  },
});
