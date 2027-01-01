import React from 'react';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useCueDeckStore } from '../../src/store/cuedeckStore';

export default function TabsLayout() {
  const { palette } = useCueDeckStore();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: palette.ink.accent,
        tabBarInactiveTintColor: palette.ink.tertiary,
        tabBarStyle: {
          backgroundColor: palette.bg.chrome,
          borderTopColor: palette.border.hairline,
          borderTopWidth: 1,
          height: 62,
          paddingTop: 6,
          paddingBottom: 8,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Inbox',
          tabBarIcon: ({ color, size }: { color: string; size: number }) => (
            <Ionicons name="tray-outline" size={size - 2} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="queue"
        options={{
          title: 'Queue',
          tabBarIcon: ({ color, size }: { color: string; size: number }) => (
            <Ionicons name="time-outline" size={size - 2} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="highlights"
        options={{
          title: 'Vault',
          tabBarIcon: ({ color, size }: { color: string; size: number }) => (
            <Ionicons name="bookmarks-outline" size={size - 2} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="search"
        options={{
          title: 'Search',
          tabBarIcon: ({ color, size }: { color: string; size: number }) => (
            <Ionicons name="search-outline" size={size - 2} color={color} />
          ),
        }}
      />
    </Tabs>
  );
}
