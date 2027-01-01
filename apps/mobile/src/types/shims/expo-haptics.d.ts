export enum ImpactFeedbackStyle {
  Light = 'light',
  Medium = 'medium',
  Heavy = 'heavy',
  Rigid = 'rigid',
  Soft = 'soft',
}

export enum NotificationFeedbackType {
  Success = 'success',
  Warning = 'warning',
  Error = 'error',
}

export function impactAsync(style?: ImpactFeedbackStyle): Promise<void>;
export function notificationAsync(type?: NotificationFeedbackType): Promise<void>;
export function selectionAsync(): Promise<void>;
