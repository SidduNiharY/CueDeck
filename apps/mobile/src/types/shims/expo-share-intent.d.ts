import type * as React from 'react';

export interface ShareIntentFile {
  path: string;
  mimeType: string;
  fileName: string;
  size?: number | null;
  width?: number | null;
  height?: number | null;
  duration?: number | null;
}

export interface ShareIntentMeta {
  title?: string;
  description?: string;
  [key: string]: unknown;
}

export interface ShareIntent {
  files?: ShareIntentFile[] | null;
  text?: string | null;
  webUrl?: string | null;
  type?: 'media' | 'file' | 'text' | 'weburl' | null;
  meta?: ShareIntentMeta | null;
}

export interface ShareIntentContextValue {
  hasShareIntent: boolean;
  shareIntent: ShareIntent;
  resetShareIntent: (clearNativeModule?: boolean) => void;
  error: string | null;
}

export const ShareIntentProvider: React.ComponentType<{
  options?: {
    debug?: boolean;
    resetOnBackground?: boolean;
    onResetShareIntent?: () => void;
  };
  children?: React.ReactNode;
}>;

export function useShareIntentContext(): ShareIntentContextValue;
export function useShareIntent(options?: {
  debug?: boolean;
  resetOnBackground?: boolean;
}): ShareIntentContextValue;
