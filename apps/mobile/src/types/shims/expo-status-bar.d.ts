import type * as React from 'react';

export const StatusBar: React.ComponentType<{
  style?: 'auto' | 'inverted' | 'light' | 'dark';
  backgroundColor?: string;
  translucent?: boolean;
}>;
