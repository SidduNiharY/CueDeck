import { defineContentScript } from 'wxt/sandbox';
import { extractCurrentPage } from '@/src/extractors';
import type { CaptureRequestMessage } from '@/src/types';

export default defineContentScript({
  matches: [
    'https://*.youtube.com/*',
    'https://youtu.be/*',
    'https://*.linkedin.com/*',
    'https://x.com/*',
    'https://twitter.com/*',
    'https://*.twitter.com/*',
    'https://*/*',
    'http://*/*',
  ],
  runAt: 'document_idle',
  main() {
    chrome.runtime.onMessage.addListener(
      (message: unknown, _sender, sendResponse) => {
        if (!message || typeof message !== 'object') return false;
        const msg = message as CaptureRequestMessage;
        if (msg.type !== 'CUEDECK_CAPTURE_PAGE') return false;

        try {
          const activeSelection =
            msg.selectedText ||
            globalThis.getSelection?.()?.toString()?.trim() ||
            undefined;
          const captured = extractCurrentPage(
            document,
            window.location.href,
            activeSelection,
          );
          sendResponse({ ok: true, capture: captured });
        } catch (err) {
          sendResponse({
            ok: false,
            error: err instanceof Error ? err.message : 'DOM extraction failed',
          });
        }
        return true;
      },
    );
  },
});
