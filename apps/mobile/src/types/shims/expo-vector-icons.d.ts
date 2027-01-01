import type * as React from 'react';
import type { StyleProp, TextStyle } from './react-native';

export interface IconProps {
  name: string;
  size?: number;
  color?: string;
  style?: StyleProp<TextStyle>;
}

export const Ionicons: React.ComponentType<IconProps>;
export const Feather: React.ComponentType<IconProps>;
