import type * as React from 'react';
import type { StyleProp, ViewStyle } from './react-native';

export interface WebViewProps {
  source: { uri: string } | { html: string; baseUrl?: string };
  style?: StyleProp<ViewStyle>;
  allowsInlineMediaPlayback?: boolean;
  allowsFullscreenVideo?: boolean;
  mediaPlaybackRequiresUserAction?: boolean;
  javaScriptEnabled?: boolean;
  domStorageEnabled?: boolean;
  onError?: () => void;
  onLoadEnd?: () => void;
}

export const WebView: React.ComponentType<WebViewProps>;
export default WebView;
