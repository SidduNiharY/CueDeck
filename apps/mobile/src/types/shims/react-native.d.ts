import type * as React from 'react';

export type DimensionValue = number | 'auto' | `${number}%` | null;
export type ColorValue = string;

export interface ViewStyle {
  flex?: number;
  flexGrow?: number;
  flexShrink?: number;
  flexBasis?: DimensionValue;
  flexDirection?: 'row' | 'column' | 'row-reverse' | 'column-reverse';
  flexWrap?: 'wrap' | 'nowrap' | 'wrap-reverse';
  justifyContent?:
    | 'flex-start'
    | 'flex-end'
    | 'center'
    | 'space-between'
    | 'space-around'
    | 'space-evenly';
  alignItems?: 'flex-start' | 'flex-end' | 'center' | 'stretch' | 'baseline';
  alignSelf?: 'auto' | 'flex-start' | 'flex-end' | 'center' | 'stretch' | 'baseline';
  position?: 'absolute' | 'relative' | 'static';
  top?: DimensionValue;
  bottom?: DimensionValue;
  left?: DimensionValue;
  right?: DimensionValue;
  zIndex?: number;
  width?: DimensionValue;
  height?: DimensionValue;
  minWidth?: DimensionValue;
  maxWidth?: DimensionValue;
  minHeight?: DimensionValue;
  maxHeight?: DimensionValue;
  aspectRatio?: number | string;
  margin?: DimensionValue;
  marginTop?: DimensionValue;
  marginBottom?: DimensionValue;
  marginLeft?: DimensionValue;
  marginRight?: DimensionValue;
  marginHorizontal?: DimensionValue;
  marginVertical?: DimensionValue;
  padding?: DimensionValue;
  paddingTop?: DimensionValue;
  paddingBottom?: DimensionValue;
  paddingLeft?: DimensionValue;
  paddingRight?: DimensionValue;
  paddingHorizontal?: DimensionValue;
  paddingVertical?: DimensionValue;
  gap?: number;
  rowGap?: number;
  columnGap?: number;
  backgroundColor?: ColorValue;
  opacity?: number;
  overflow?: 'visible' | 'hidden' | 'scroll';
  borderRadius?: number;
  borderTopLeftRadius?: number;
  borderTopRightRadius?: number;
  borderBottomLeftRadius?: number;
  borderBottomRightRadius?: number;
  borderWidth?: number;
  borderTopWidth?: number;
  borderBottomWidth?: number;
  borderLeftWidth?: number;
  borderRightWidth?: number;
  borderColor?: ColorValue;
  borderTopColor?: ColorValue;
  borderBottomColor?: ColorValue;
  borderLeftColor?: ColorValue;
  borderRightColor?: ColorValue;
  borderStyle?: 'solid' | 'dotted' | 'dashed';
  shadowColor?: ColorValue;
  shadowOffset?: { width: number; height: number };
  shadowOpacity?: number;
  shadowRadius?: number;
  elevation?: number;
  transform?: Array<
    | { scale: number }
    | { translateX: number }
    | { translateY: number }
    | { rotate: string }
  >;
}

export interface TextStyle extends ViewStyle {
  color?: ColorValue;
  fontFamily?: string;
  fontSize?: number;
  fontStyle?: 'normal' | 'italic';
  fontWeight?:
    | 'normal'
    | 'bold'
    | '100'
    | '200'
    | '300'
    | '400'
    | '500'
    | '600'
    | '700'
    | '800'
    | '900';
  fontVariant?: Array<'small-caps' | 'oldstyle-nums' | 'lining-nums' | 'tabular-nums' | 'proportional-nums'>;
  letterSpacing?: number;
  lineHeight?: number;
  textAlign?: 'auto' | 'left' | 'right' | 'center' | 'justify';
  textDecorationLine?: 'none' | 'underline' | 'line-through' | 'underline line-through';
  textTransform?: 'none' | 'capitalize' | 'uppercase' | 'lowercase';
}

export interface ImageStyle extends ViewStyle {
  resizeMode?: 'cover' | 'contain' | 'stretch' | 'repeat' | 'center';
  tintColor?: ColorValue;
}

export type StyleProp<T> = T | false | null | undefined | ReadonlyArray<StyleProp<T>>;

export interface AccessibilityProps {
  accessible?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  accessibilityRole?:
    | 'none'
    | 'button'
    | 'link'
    | 'search'
    | 'image'
    | 'text'
    | 'header'
    | 'tab'
    | 'tablist'
    | 'summary'
    | 'switch';
  accessibilityState?: {
    disabled?: boolean;
    selected?: boolean;
    checked?: boolean | 'mixed';
    busy?: boolean;
    expanded?: boolean;
  };
  testID?: string;
}

export interface NativeSyntheticEvent<T> {
  nativeEvent: T;
}

export interface NativeScrollEvent {
  contentInset: { bottom: number; left: number; right: number; top: number };
  contentOffset: { x: number; y: number };
  contentSize: { height: number; width: number };
  layoutMeasurement: { height: number; width: number };
}

export interface ViewProps extends AccessibilityProps {
  style?: StyleProp<ViewStyle>;
  className?: string;
  children?: React.ReactNode;
  pointerEvents?: 'box-none' | 'none' | 'box-only' | 'auto';
}

export interface TextProps extends AccessibilityProps {
  style?: StyleProp<TextStyle>;
  className?: string;
  children?: React.ReactNode;
  numberOfLines?: number;
  ellipsizeMode?: 'head' | 'middle' | 'tail' | 'clip';
  selectable?: boolean;
}

export interface PressableStateCallbackType {
  pressed: boolean;
}

export interface PressableProps extends AccessibilityProps {
  style?: StyleProp<ViewStyle> | ((state: PressableStateCallbackType) => StyleProp<ViewStyle>);
  className?: string;
  children?: React.ReactNode | ((state: PressableStateCallbackType) => React.ReactNode);
  onPress?: () => void;
  onLongPress?: () => void;
  disabled?: boolean;
  hitSlop?: number | { top?: number; bottom?: number; left?: number; right?: number };
}

export interface ScrollViewProps extends ViewProps {
  horizontal?: boolean;
  showsHorizontalScrollIndicator?: boolean;
  showsVerticalScrollIndicator?: boolean;
  contentContainerStyle?: StyleProp<ViewStyle>;
  keyboardShouldPersistTaps?: 'always' | 'never' | 'handled';
  pagingEnabled?: boolean;
  scrollEventThrottle?: number;
  onScroll?: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  refreshControl?: React.ReactElement;
}

export interface FlatListProps<ItemT> extends ViewProps {
  data: ReadonlyArray<ItemT> | null | undefined;
  renderItem: (info: { item: ItemT; index: number }) => React.ReactElement | null;
  keyExtractor?: (item: ItemT, index: number) => string;
  ListHeaderComponent?: React.ComponentType | React.ReactElement | null;
  ListEmptyComponent?: React.ComponentType | React.ReactElement | null;
  ListFooterComponent?: React.ComponentType | React.ReactElement | null;
  ItemSeparatorComponent?: React.ComponentType | null;
  contentContainerStyle?: StyleProp<ViewStyle>;
  showsVerticalScrollIndicator?: boolean;
  showsHorizontalScrollIndicator?: boolean;
  horizontal?: boolean;
  keyboardShouldPersistTaps?: 'always' | 'never' | 'handled';
  refreshControl?: React.ReactElement;
}

export interface TextInputProps extends AccessibilityProps {
  style?: StyleProp<TextStyle>;
  className?: string;
  value?: string;
  defaultValue?: string;
  onChangeText?: (text: string) => void;
  placeholder?: string;
  placeholderTextColor?: ColorValue;
  autoFocus?: boolean;
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
  autoCorrect?: boolean;
  keyboardType?: 'default' | 'email-address' | 'numeric' | 'url';
  returnKeyType?: 'done' | 'go' | 'next' | 'search' | 'send';
  multiline?: boolean;
  numberOfLines?: number;
  onSubmitEditing?: () => void;
  editable?: boolean;
}

export interface ImageProps extends AccessibilityProps {
  source: { uri: string } | number;
  style?: StyleProp<ImageStyle>;
  className?: string;
  resizeMode?: 'cover' | 'contain' | 'stretch' | 'repeat' | 'center';
}

export interface ModalProps {
  visible?: boolean;
  transparent?: boolean;
  animationType?: 'none' | 'slide' | 'fade';
  presentationStyle?: 'fullScreen' | 'pageSheet' | 'formSheet' | 'overFullScreen';
  onRequestClose?: () => void;
  children?: React.ReactNode;
}

export interface ActivityIndicatorProps extends ViewProps {
  size?: 'small' | 'large' | number;
  color?: ColorValue;
  animating?: boolean;
}

export interface RefreshControlProps {
  refreshing: boolean;
  onRefresh?: () => void;
  tintColor?: ColorValue;
  colors?: ColorValue[];
}

export interface KeyboardAvoidingViewProps extends ViewProps {
  behavior?: 'height' | 'position' | 'padding';
  keyboardVerticalOffset?: number;
}

export const View: React.ComponentType<ViewProps>;
export const Text: React.ComponentType<TextProps>;
export const Pressable: React.ComponentType<PressableProps>;
export const ScrollView: React.ForwardRefExoticComponent<
  ScrollViewProps & React.RefAttributes<{ scrollTo: (opts: { x?: number; y?: number; animated?: boolean }) => void }>
>;
export function FlatList<ItemT>(props: FlatListProps<ItemT>): React.ReactElement | null;
export const TextInput: React.ComponentType<TextInputProps>;
export const Image: React.ComponentType<ImageProps>;
export const Modal: React.ComponentType<ModalProps>;
export const ActivityIndicator: React.ComponentType<ActivityIndicatorProps>;
export const RefreshControl: React.ComponentType<RefreshControlProps>;
export const KeyboardAvoidingView: React.ComponentType<KeyboardAvoidingViewProps>;

export const StyleSheet: {
  create<T extends Record<string, ViewStyle | TextStyle | ImageStyle>>(styles: T): T;
  hairlineWidth: number;
};

export const Platform: {
  OS: 'ios' | 'android' | 'web' | 'macos' | 'windows';
  select<T>(specifics: Partial<Record<'ios' | 'android' | 'web' | 'default', T>>): T | undefined;
};

export const Linking: {
  openURL(url: string): Promise<void>;
  canOpenURL(url: string): Promise<boolean>;
};

export const Share: {
  share(content: { message?: string; title?: string; url?: string }): Promise<{ action: string }>;
};

export const Alert: {
  alert(
    title: string,
    message?: string,
    buttons?: Array<{ text?: string; onPress?: () => void; style?: 'default' | 'cancel' | 'destructive' }>,
  ): void;
};

export const Dimensions: {
  get(dim: 'window' | 'screen'): { width: number; height: number; scale: number; fontScale: number };
};

export function useColorScheme(): 'light' | 'dark' | null | undefined;
