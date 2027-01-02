import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { MediaCard } from '../../src/components/MediaCard';
import { useCueDeckStore } from '../../src/store/cuedeckStore';
import { MOBILE_RADII } from '../../src/theme/palette';

const PROJECT_COLORS = ['#C2410C', '#0284C7', '#0F766E', '#7C3AED', '#D97706'];

export default function ProjectsScreen() {
  const router = useRouter();
  const {
    items,
    projects,
    palette,
    toggleIdea,
    doneAndDeleteItem,
    createProject,
    resetDemoData,
  } = useCueDeckStore();

  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(
    projects[0]?.id ?? null,
  );
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [addingProject, setAddingProject] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');

  const allTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of items) {
      for (const tag of item.tags) {
        counts.set(tag, (counts.get(tag) ?? 0) + 1);
      }
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [items]);

  const projectCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of items) {
      for (const cid of item.collectionIds) {
        map.set(cid, (map.get(cid) ?? 0) + 1);
      }
    }
    return map;
  }, [items]);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (selectedTag) {
        return item.tags.includes(selectedTag);
      }
      if (selectedProjectId) {
        return item.collectionIds.includes(selectedProjectId);
      }
      return true;
    });
  }, [items, selectedProjectId, selectedTag]);

  const handleCreateProject = async () => {
    const trimmed = newProjectName.trim();
    if (!trimmed) return;
    const color =
      PROJECT_COLORS[projects.length % PROJECT_COLORS.length] ?? '#C2410C';
    const created = await createProject(trimmed, color);
    void Haptics.notificationAsync(
      Haptics.NotificationFeedbackType.Success,
    ).catch(() => {});
    setNewProjectName('');
    setAddingProject(false);
    setSelectedTag(null);
    setSelectedProjectId(created.id);
  };

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: palette.bg.canvas }]}
      edges={['top']}
    >
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.viewTitle, { color: palette.ink.primary }]}>
            Projects
          </Text>
          <Text style={[styles.subtitle, { color: palette.ink.secondary }]}>
            Organize links & implementation ideas by build folder or tag.
          </Text>
        </View>
        <Pressable
          onPress={() => setAddingProject((prev) => !prev)}
          style={[
            styles.addBtn,
            {
              backgroundColor: palette.bg.surface,
              borderColor: palette.border.hairline,
            },
          ]}
        >
          <Ionicons name="add" size={16} color={palette.ink.accent} />
          <Text style={[styles.addBtnText, { color: palette.ink.primary }]}>
            New
          </Text>
        </Pressable>
      </View>

      {addingProject ? (
        <View
          style={[
            styles.newProjRow,
            {
              backgroundColor: palette.bg.surface,
              borderColor: palette.border.strong,
            },
          ]}
        >
          <TextInput
            value={newProjectName}
            onChangeText={setNewProjectName}
            placeholder="Project name (e.g., AI Agents, Q3 Launch)…"
            placeholderTextColor={palette.ink.tertiary}
            onSubmitEditing={() => void handleCreateProject()}
            style={[styles.newProjInput, { color: palette.ink.primary }]}
          />
          <Pressable
            onPress={() => void handleCreateProject()}
            style={[
              styles.saveProjBtn,
              { backgroundColor: palette.ink.accent },
            ]}
          >
            <Text style={styles.saveProjText}>Create</Text>
          </Pressable>
        </View>
      ) : null}

      {/* Project Folder Strip */}
      <View style={styles.railsWrap}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.strip}
        >
          {projects.map((proj) => {
            const active = !selectedTag && selectedProjectId === proj.id;
            const count = projectCounts.get(proj.id) ?? 0;
            return (
              <Pressable
                key={proj.id}
                onPress={() => {
                  setSelectedTag(null);
                  setSelectedProjectId(proj.id);
                  void Haptics.selectionAsync().catch(() => {});
                }}
                style={[
                  styles.projCard,
                  {
                    backgroundColor: active
                      ? palette.ink.accentSoft
                      : palette.bg.surface,
                    borderColor: active
                      ? palette.ink.accent
                      : palette.border.hairline,
                  },
                ]}
              >
                <View style={[styles.dot, { backgroundColor: proj.color }]} />
                <Text
                  style={[
                    styles.projName,
                    {
                      color: active ? palette.ink.accent : palette.ink.primary,
                    },
                  ]}
                >
                  {proj.name}
                </Text>
                <Text
                  style={[styles.projCount, { color: palette.ink.tertiary }]}
                >
                  {count}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Tag Chips Strip */}
        {allTags.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.strip}
          >
            {allTags.map(([tag, count]) => {
              const active = selectedTag === tag;
              return (
                <Pressable
                  key={tag}
                  onPress={() => {
                    setSelectedTag(active ? null : tag);
                    void Haptics.selectionAsync().catch(() => {});
                  }}
                  style={[
                    styles.tagChip,
                    {
                      backgroundColor: active
                        ? palette.ink.primary
                        : palette.bg.muted,
                      borderColor: active
                        ? palette.ink.primary
                        : palette.border.hairline,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.tagText,
                      {
                        color: active
                          ? palette.ink.inverse
                          : palette.ink.secondary,
                      },
                    ]}
                  >
                    #{tag} · {count}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}
      </View>

      <FlatList
        data={filteredItems}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) => (
          <MediaCard
            item={item}
            palette={palette}
            compactCover
            onOpenIdeaPanel={(target) => router.push(`/item/${target.id}`)}
            onToggleIdea={(target) => void toggleIdea(target.id)}
            onDoneAndDelete={(target) => void doneAndDeleteItem(target.id)}
          />
        )}
        ListEmptyComponent={
          <View
            style={[
              styles.emptyCard,
              {
                backgroundColor: palette.bg.surface,
                borderColor: palette.border.hairline,
              },
            ]}
          >
            <Ionicons
              name="folder-open-outline"
              size={26}
              color={palette.ink.tertiary}
            />
            <Text style={[styles.emptyTitle, { color: palette.ink.primary }]}>
              No links assigned yet
            </Text>
            <Text style={[styles.emptySub, { color: palette.ink.secondary }]}>
              Open any card’s Idea Notes sheet to assign it to this project.
            </Text>
          </View>
        }
        ListFooterComponent={
          <Pressable
            onPress={() => {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(
                () => {},
              );
              void resetDemoData();
            }}
            style={[
              styles.resetBtn,
              {
                backgroundColor: palette.bg.chrome,
                borderColor: palette.border.hairline,
              },
            ]}
          >
            <Ionicons
              name="refresh-outline"
              size={14}
              color={palette.ink.tertiary}
            />
            <Text style={[styles.resetText, { color: palette.ink.tertiary }]}>
              Reset Local Studio Demo Data
            </Text>
          </Pressable>
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 10,
    gap: 12,
  },
  viewTitle: {
    fontSize: 25,
    fontWeight: '700',
    letterSpacing: -0.6,
  },
  subtitle: {
    fontSize: 13,
    marginTop: 2,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 9,
    borderWidth: 1,
  },
  addBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  newProjRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 16,
    marginBottom: 10,
    borderRadius: 11,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 6,
    gap: 8,
  },
  newProjInput: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 6,
  },
  saveProjBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  saveProjText: {
    color: '#FAF8F4',
    fontSize: 12.5,
    fontWeight: '700',
  },
  railsWrap: {
    gap: 8,
    paddingBottom: 10,
  },
  strip: {
    paddingHorizontal: 16,
    gap: 8,
  },
  projCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 999,
  },
  projName: {
    fontSize: 13,
    fontWeight: '700',
  },
  projCount: {
    fontSize: 11.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  tagChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  tagText: {
    fontSize: 11.5,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 48,
  },
  emptyCard: {
    borderRadius: MOBILE_RADII.card,
    borderWidth: 1,
    padding: 26,
    alignItems: 'center',
    gap: 7,
    marginTop: 12,
  },
  emptyTitle: {
    fontSize: 15.5,
    fontWeight: '700',
  },
  emptySub: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },
  resetBtn: {
    marginTop: 14,
    borderRadius: 10,
    borderWidth: 1,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  resetText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
});
