import type * as React from 'react';

export interface ExpoConfig {
  name: string;
  slug: string;
  version?: string;
  orientation?: 'default' | 'portrait' | 'landscape';
  scheme?: string | string[];
  userInterfaceStyle?: 'light' | 'dark' | 'automatic';
  newArchEnabled?: boolean;
  splash?: Record<string, unknown>;
  ios?: Record<string, unknown>;
  android?: Record<string, unknown>;
  web?: Record<string, unknown>;
  plugins?: Array<string | [string, Record<string, unknown>]>;
  experiments?: Record<string, unknown>;
  extra?: Record<string, unknown>;
}

export interface ConfigContext {
  config: Partial<ExpoConfig>;
  projectRoot?: string;
}
