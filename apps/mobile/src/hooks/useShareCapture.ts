import { useCallback, useMemo, useRef, useState } from 'react';
import { useShareIntentContext } from 'expo-share-intent';
import * as Haptics from 'expo-haptics';
import type { IdeaPriority } from '@cuedeck/types';
import { useCueDeckStore, type CaptureItemResult } from '../store/cuedeckStore';
import type { ParsedSharePayload, RawSharePayload } from '../types/mobile';
import { parseShareIntentPayload } from '../utils/shareParser';

export type ShareCapturePhase = 'idle' | 'saving' | 'saved' | 'error';

export interface UseShareCaptureReturn {
  hasIncomingShare: boolean;
  parsed: ParsedSharePayload;
  phase: ShareCapturePhase;
  result: CaptureItemResult | null;
  errorMessage: string | null;
  saveShare: (overrides?: {
    url?: string;
    title?: string;
    isIdea?: boolean;
    ideaPriority?: IdeaPriority;
    ideaNotes?: string;
    tags?: string[];
  }) => Promise<CaptureItemResult | null>;
  promoteSavedToIdea: (patch?: {
    ideaPriority?: IdeaPriority;
    ideaNotes?: string;
  }) => Promise<void>;
  undoSavedShare: () => Promise<void>;
  dismissShare: () => void;
}

/**
 * Orchestrates true 1-tap instant (<150ms) native iOS Share Extension & Android
 * ACTION_SEND capture:
 * - Guards against duplicate auto-save under React StrictMode.
 * - Auto-routes into dedicated CueDeck v2 sections (`videos`, `blogs`, `linkedin`, `x`, `other`).
 * - Supports post-save "Mark as Idea" promotion (with quick note) and instant "Undo".
 * - Saves via `@cuedeck/api-client`, falling back to `@cuedeck/sync` `OfflineMutationQueue` + AsyncStorage.
 */
export function useShareCapture(
  fallbackPayload?: RawSharePayload,
): UseShareCaptureReturn {
  const { hasShareIntent, shareIntent, resetShareIntent, error } =
    useShareIntentContext();
  const { captureItem, updateItem, doneAndDeleteItem } = useCueDeckStore();

  const [phase, setPhase] = useState<ShareCapturePhase>('idle');
  const [result, setResult] = useState<CaptureItemResult | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(error ?? null);
  const savingLockRef = useRef(false);

  const rawPayload = useMemo<RawSharePayload>(() => {
    if (hasShareIntent) {
      return {
        webUrl: shareIntent.webUrl,
        text: shareIntent.text,
        title: shareIntent.meta?.title,
        description: shareIntent.meta?.description,
        files: shareIntent.files?.map((f) => ({
          path: f.path,
          mimeType: f.mimeType,
          fileName: f.fileName,
        })),
      };
    }
    return fallbackPayload ?? {};
  }, [hasShareIntent, shareIntent, fallbackPayload]);

  const parsed = useMemo(() => parseShareIntentPayload(rawPayload), [rawPayload]);

  const saveShare = useCallback(
    async (overrides?: {
      url?: string;
      title?: string;
      isIdea?: boolean;
      ideaPriority?: IdeaPriority;
      ideaNotes?: string;
      tags?: string[];
    }): Promise<CaptureItemResult | null> => {
      if (savingLockRef.current) return null;

      const effectivePayload = overrides?.url
        ? parseShareIntentPayload({
            ...rawPayload,
            webUrl: overrides.url,
            title: overrides.title ?? rawPayload.title,
          })
        : parsed;

      if (!effectivePayload.valid || !effectivePayload.canonicalUrl) {
        setPhase('error');
        setErrorMessage(
          effectivePayload.reason ?? 'Please provide a valid URL to save.',
        );
        void Haptics.notificationAsync(
          Haptics.NotificationFeedbackType.Error,
        ).catch(() => {});
        return null;
      }

      savingLockRef.current = true;
      setPhase('saving');
      setErrorMessage(null);

      try {
        const saved = await captureItem({
          url: effectivePayload.canonicalUrl,
          sourceType: effectivePayload.sourceType,
          title: overrides?.title?.trim() || effectivePayload.title,
          authorName: effectivePayload.authorName,
          authorHandle: effectivePayload.authorHandle,
          savedExcerpt: effectivePayload.savedExcerpt,
          isIdea: Boolean(overrides?.isIdea),
          ideaPriority: overrides?.ideaPriority ?? 'medium',
          ideaNotes: overrides?.ideaNotes?.trim() ?? '',
          tags: overrides?.tags ?? [],
        });

        setResult(saved);
        setPhase('saved');
        void Haptics.notificationAsync(
          Haptics.NotificationFeedbackType.Success,
        ).catch(() => {});
        return saved;
      } catch (err) {
        setPhase('error');
        setErrorMessage(
          err instanceof Error ? err.message : 'Unable to save link right now.',
        );
        void Haptics.notificationAsync(
          Haptics.NotificationFeedbackType.Error,
        ).catch(() => {});
        return null;
      } finally {
        savingLockRef.current = false;
      }
    },
    [captureItem, parsed, rawPayload],
  );

  const promoteSavedToIdea = useCallback(
    async (patch?: { ideaPriority?: IdeaPriority; ideaNotes?: string }) => {
      if (!result) return;
      await updateItem(result.item.id, {
        isIdea: true,
        ideaPriority: patch?.ideaPriority ?? result.item.ideaPriority,
        ideaNotes: patch?.ideaNotes ?? result.item.ideaNotes,
      });
      setResult((prev) =>
        prev
          ? {
              ...prev,
              item: {
                ...prev.item,
                isIdea: true,
                ideaPriority: patch?.ideaPriority ?? prev.item.ideaPriority,
                ideaNotes: patch?.ideaNotes ?? prev.item.ideaNotes,
              },
            }
          : null,
      );
      void Haptics.selectionAsync().catch(() => {});
    },
    [result, updateItem],
  );

  const undoSavedShare = useCallback(async () => {
    if (!result) return;
    await doneAndDeleteItem(result.item.id);
    setResult(null);
    setPhase('idle');
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  }, [result, doneAndDeleteItem]);

  const dismissShare = useCallback(() => {
    resetShareIntent(true);
    setPhase('idle');
    setResult(null);
    setErrorMessage(null);
  }, [resetShareIntent]);

  return {
    hasIncomingShare: hasShareIntent,
    parsed,
    phase,
    result,
    errorMessage,
    saveShare,
    promoteSavedToIdea,
    undoSavedShare,
    dismissShare,
  };
}
