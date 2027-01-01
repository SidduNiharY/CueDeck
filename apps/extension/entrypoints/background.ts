import { defineBackground } from 'wxt/sandbox';
import { buildFallbackCapture } from '@/src/extractors';
import {
  flushOfflineQueue,
  getQueueStatus,
  saveCaptureWithOfflineQueue,
} from '@/src/lib/api';
import type {
  CapturedPageData,
  ExtensionMessage,
  SaveResultPayload,
} from '@/src/types';

const MENU_SAVE_PAGE = 'cuedeck-save-page';
const MENU_SAVE_LINK = 'cuedeck-save-link';
const MENU_SAVE_SELECTION = 'cuedeck-save-selection';
const FLUSH_ALARM_NAME = 'cuedeck-flush-offline-queue';

const BADGE_EMERALD = '#059669';
const BADGE_AMBER = '#D97706';
const BADGE_ROSE = '#E11D48';

let badgeResetTimer: ReturnType<typeof setTimeout> | null = null;

function flashBadge(text: string, color: string, durationMs = 2400): void {
  if (badgeResetTimer) {
    clearTimeout(badgeResetTimer);
    badgeResetTimer = null;
  }
  void chrome.action.setBadgeBackgroundColor({ color });
  void chrome.action.setBadgeText({ text });

  badgeResetTimer = setTimeout(() => {
    void chrome.action.setBadgeText({ text: '' });
    badgeResetTimer = null;
  }, durationMs);
}

function registerContextMenus(): void {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: MENU_SAVE_PAGE,
      title: 'Save page to CueDeck',
      contexts: ['page'],
    });
    chrome.contextMenus.create({
      id: MENU_SAVE_LINK,
      title: 'Save link to CueDeck',
      contexts: ['link'],
    });
    chrome.contextMenus.create({
      id: MENU_SAVE_SELECTION,
      title: 'Save highlight & page to CueDeck',
      contexts: ['selection'],
    });
  });
}

async function captureActiveTab(
  tab: chrome.tabs.Tab,
  selectedText?: string,
): Promise<CapturedPageData> {
  const fallbackUrl = tab.url ?? 'https://example.com';
  if (!tab.id || /^chrome:|^edge:|^about:|^brave:|^arc:/i.test(fallbackUrl)) {
    return buildFallbackCapture(fallbackUrl, tab.title, selectedText);
  }

  try {
    const response = (await chrome.tabs.sendMessage(tab.id, {
      type: 'CUEDECK_CAPTURE_PAGE',
      selectedText,
    })) as { ok?: boolean; capture?: CapturedPageData } | undefined;

    if (response?.ok && response.capture) {
      return response.capture;
    }
  } catch {
    // Content script not injected yet on already-open tabs — try minimal fallback
  }

  return buildFallbackCapture(fallbackUrl, tab.title, selectedText);
}

async function handleSaveResultFeedback(result: SaveResultPayload): Promise<void> {
  if (!result.ok || result.status === 'error') {
    flashBadge('!', BADGE_ROSE, 3200);
    return;
  }
  if (result.status === 'queued') {
    flashBadge('Q', BADGE_AMBER, 2800);
    return;
  }
  flashBadge('✓', BADGE_EMERALD, 2400);
}

async function quickSaveTab(
  tab: chrome.tabs.Tab | undefined,
  opts: { linkUrl?: string; selectedText?: string } = {},
): Promise<SaveResultPayload> {
  if (!tab?.url && !opts.linkUrl) {
    flashBadge('!', BADGE_ROSE, 2800);
    return { ok: false, status: 'error', error: 'No active tab URL', queuedCount: 0 };
  }

  const capture = opts.linkUrl
    ? buildFallbackCapture(opts.linkUrl, undefined, opts.selectedText)
    : await captureActiveTab(tab!, opts.selectedText);

  const result = await saveCaptureWithOfflineQueue(capture, {
    captureSnapshot: true,
  });
  await handleSaveResultFeedback(result);
  return result;
}

export default defineBackground(() => {
  chrome.runtime.onInstalled.addListener(() => {
    registerContextMenus();
    void chrome.alarms.create(FLUSH_ALARM_NAME, { periodInMinutes: 5 });
  });

  chrome.runtime.onStartup.addListener(() => {
    registerContextMenus();
    void flushOfflineQueue().catch(() => {});
  });

  // Periodic offline queue flush via @cuedeck/sync
  chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === FLUSH_ALARM_NAME) {
      void flushOfflineQueue().catch(() => {});
    }
  });

  // Right-click context menu handler
  chrome.contextMenus.onClicked.addListener((info, tab) => {
    if (info.menuItemId === MENU_SAVE_LINK && info.linkUrl) {
      void quickSaveTab(tab, {
        linkUrl: info.linkUrl,
        selectedText: info.selectionText,
      });
      return;
    }
    if (info.menuItemId === MENU_SAVE_SELECTION) {
      void quickSaveTab(tab, { selectedText: info.selectionText });
      return;
    }
    if (info.menuItemId === MENU_SAVE_PAGE) {
      void quickSaveTab(tab);
    }
  });

  // Keyboard shortcut handler (Alt+Shift+S)
  chrome.commands.onCommand.addListener(async (command) => {
    if (command !== 'quick-save-page') return;
    const [activeTab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });
    await quickSaveTab(activeTab);
  });

  // Runtime message handler for popup
  chrome.runtime.onMessage.addListener(
    (rawMessage: unknown, _sender, sendResponse) => {
      if (!rawMessage || typeof rawMessage !== 'object') return false;
      const message = rawMessage as ExtensionMessage;

      if (message.type === 'CUEDECK_QUICK_SAVE') {
        void saveCaptureWithOfflineQueue(message.capture, {
          titleOverride: message.titleOverride,
          collectionIds: message.collectionIds,
          tagNames: message.tagNames,
          captureSnapshot: message.captureSnapshot,
        })
          .then(async (res) => {
            await handleSaveResultFeedback(res);
            sendResponse(res);
          })
          .catch((err) => {
            flashBadge('!', BADGE_ROSE, 3200);
            sendResponse({
              ok: false,
              status: 'error',
              error: err instanceof Error ? err.message : 'Save failed',
              queuedCount: 0,
            } satisfies SaveResultPayload);
          });
        return true;
      }

      if (message.type === 'CUEDECK_FLUSH_QUEUE') {
        void flushOfflineQueue()
          .then((res) => {
            if (res.succeeded > 0) flashBadge('✓', BADGE_EMERALD, 2000);
            sendResponse({ ok: true, ...res });
          })
          .catch((err) => {
            sendResponse({
              ok: false,
              error: err instanceof Error ? err.message : 'Flush failed',
            });
          });
        return true;
      }

      if (message.type === 'CUEDECK_GET_QUEUE_STATUS') {
        void getQueueStatus().then((status) => sendResponse(status));
        return true;
      }

      return false;
    },
  );
});
