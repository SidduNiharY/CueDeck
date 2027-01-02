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
const MENU_SAVE_IDEA = 'cuedeck-save-idea';
const MENU_SAVE_LINK = 'cuedeck-save-link';
const MENU_SAVE_EXCERPT = 'cuedeck-save-excerpt';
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
      title: 'Save link to CueDeck',
      contexts: ['page'],
    });
    chrome.contextMenus.create({
      id: MENU_SAVE_IDEA,
      title: 'Save as Idea to Build in CueDeck',
      contexts: ['page', 'link'],
    });
    chrome.contextMenus.create({
      id: MENU_SAVE_LINK,
      title: 'Save target link to CueDeck',
      contexts: ['link'],
    });
    chrome.contextMenus.create({
      id: MENU_SAVE_EXCERPT,
      title: 'Save link + excerpt backup to CueDeck',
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
    // Content script not injected yet on already-open tabs — use lightweight fallback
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
  opts: { linkUrl?: string; selectedText?: string; isIdea?: boolean } = {},
): Promise<SaveResultPayload> {
  if (!tab?.url && !opts.linkUrl) {
    flashBadge('!', BADGE_ROSE, 2800);
    return { ok: false, status: 'error', error: 'No active tab URL', queuedCount: 0 };
  }

  const capture = opts.linkUrl
    ? buildFallbackCapture(opts.linkUrl, undefined, opts.selectedText)
    : await captureActiveTab(tab!, opts.selectedText);

  const result = await saveCaptureWithOfflineQueue(capture, {
    isIdea: opts.isIdea,
    saveExcerptBackup: true,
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

  chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === FLUSH_ALARM_NAME) {
      void flushOfflineQueue().catch(() => {});
    }
  });

  chrome.contextMenus.onClicked.addListener((info, tab) => {
    if (info.menuItemId === MENU_SAVE_IDEA) {
      void quickSaveTab(tab, {
        linkUrl: info.linkUrl,
        selectedText: info.selectionText,
        isIdea: true,
      });
      return;
    }
    if (info.menuItemId === MENU_SAVE_LINK && info.linkUrl) {
      void quickSaveTab(tab, {
        linkUrl: info.linkUrl,
        selectedText: info.selectionText,
      });
      return;
    }
    if (info.menuItemId === MENU_SAVE_EXCERPT) {
      void quickSaveTab(tab, { selectedText: info.selectionText });
      return;
    }
    if (info.menuItemId === MENU_SAVE_PAGE) {
      void quickSaveTab(tab);
    }
  });

  chrome.commands.onCommand.addListener(async (command) => {
    if (command !== 'quick-save-page') return;
    const [activeTab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });
    await quickSaveTab(activeTab);
  });

  chrome.runtime.onMessage.addListener(
    (rawMessage: unknown, _sender, sendResponse) => {
      if (!rawMessage || typeof rawMessage !== 'object') return false;
      const message = rawMessage as ExtensionMessage;

      if (message.type === 'CUEDECK_QUICK_SAVE') {
        void saveCaptureWithOfflineQueue(message.capture, {
          titleOverride: message.titleOverride,
          isIdea: message.isIdea,
          ideaPriority: message.ideaPriority,
          ideaNotes: message.ideaNotes,
          collectionIds: message.collectionIds,
          tagNames: message.tagNames,
          saveExcerptBackup: message.saveExcerptBackup,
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
