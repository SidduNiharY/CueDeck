import type * as React from 'react';

export type Href =
  | string
  | {
      pathname: string;
      params?: Record<string, string | number | undefined>;
    };

export interface Router {
  push(href: Href): void;
  replace(href: Href): void;
  back(): void;
  canGoBack(): boolean;
  dismiss?(count?: number): void;
}

export function useRouter(): Router;
export function useLocalSearchParams<
  T extends Record<string, string | string[] | undefined> = Record<string, string | undefined>,
>(): T;
export function usePathname(): string;

export const Stack: React.ComponentType<{
  screenOptions?: Record<string, unknown>;
  children?: React.ReactNode;
}> & {
  Screen: React.ComponentType<{
    name?: string;
    options?: Record<string, unknown>;
  }>;
};

export const Tabs: React.ComponentType<{
  screenOptions?: Record<string, unknown>;
  children?: React.ReactNode;
}> & {
  Screen: React.ComponentType<{
    name?: string;
    options?: Record<string, unknown>;
  }>;
};

export const Link: React.ComponentType<{
  href: Href;
  asChild?: boolean;
  children?: React.ReactNode;
}>;
