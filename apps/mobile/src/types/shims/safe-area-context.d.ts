import type * as React from 'react';
import type { ViewProps } from './react-native';

export interface EdgeInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export const SafeAreaProvider: React.ComponentType<{ children?: React.ReactNode }>;
export const SafeAreaView: React.ComponentType<
  ViewProps & { edges?: Array<'top' | 'right' | 'bottom' | 'left'> }
>;
export function useSafeAreaInsets(): EdgeInsets;
