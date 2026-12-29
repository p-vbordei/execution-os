// Keep keyboard focus inside the active dialog and return it to its opener.
const dialogSelector = '[role="dialog"], [role="alertdialog"], .modal-overlay, .task-drawer-overlay, .command-palette-overlay, .vto-modal-overlay';
const focusableSelector = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
const openDialogs = new Map();
const visible = element => element.isConnected && element.getClientRects().length > 0 && getComputedStyle(element).visibility !== 'hidden' && getComputedStyle(element).display !== 'none';
const focusables = dialog => Array.from(dialog.querySelectorAll(focusableSelector)).filter(visible);
const topDialog = () => Array.from(openDialogs.keys()).filter(visible).at(-1);

function focusDialog(dialog) {
  if (dialog.contains(document.activeElement) && visible(document.activeElement)) return;
  const first = focusables(dialog)[0];
  if (first) first.focus({ preventScroll: true });
  else { dialog.tabIndex = -1; dialog.focus({ preventScroll: true }); }
}

function syncDialogs() {
  const visibleDialogs = Array.from(document.querySelectorAll(dialogSelector)).filter(visible);
  const closed = Array.from(openDialogs.keys()).filter(dialog => !visibleDialogs.includes(dialog));
  for (const dialog of closed.reverse()) {
    const state = openDialogs.get(dialog);
    openDialogs.delete(dialog);
    dialog.style.zIndex = state.zIndex;
    if (state.opener && visible(state.opener)) state.opener.focus({ preventScroll: true });
  }
  for (const dialog of visibleDialogs) {
    if (openDialogs.has(dialog)) continue;
    const previous = topDialog();
    const opener = document.activeElement !== document.body ? document.activeElement : null;
    openDialogs.set(dialog, { opener, zIndex: dialog.style.zIndex });
    if (previous) dialog.style.zIndex = String(Math.max(Number(getComputedStyle(previous).zIndex) || 0, Number(getComputedStyle(dialog).zIndex) || 0) + 1);
    focusDialog(dialog);
  }
  const top = topDialog();
  if (top) focusDialog(top);
}

function closeDialog(dialog) {
  if (dialog.id === 'zero-trust-gate-overlay') return false;
  const close = focusables(dialog).find(element => element.matches('.drawer-close-btn, .vto-modal-close, .org-drawer-close, .rocks-modal-close, [data-dialog-close]') || /^(?:×|✕|✖|close|cancel|anulează|închide)$/i.test(element.textContent.trim()) || /^close\b/i.test(element.getAttribute('aria-label') || ''));
  if (!close) return false;
  close.click();
  return true;
}

function initDialogs() {
  let queued = false;
  const observer = new MutationObserver(mutations => {
    const relevant = mutations.some(mutation => mutation.type === 'attributes'
      ? (mutation.target.matches(dialogSelector) || topDialog()?.contains(mutation.target))
      : topDialog()?.contains(mutation.target) || [...mutation.addedNodes, ...mutation.removedNodes].some(node => node.nodeType === 1 && (node.matches(dialogSelector) || node.querySelector(dialogSelector))));
    if (!relevant || queued) return;
    queued = true;
    queueMicrotask(() => { queued = false; syncDialogs(); });
  });
  observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class', 'hidden'] });
  syncDialogs();

  document.addEventListener('keydown', event => {
    const dialog = topDialog();
    if (!dialog) return;
    if (event.key === 'Tab') {
      const items = focusables(dialog);
      const first = items[0], last = items.at(-1);
      if (!first || !dialog.contains(document.activeElement) || (event.shiftKey ? document.activeElement === first : document.activeElement === last)) {
        event.preventDefault();
        (event.shiftKey ? last : first)?.focus({ preventScroll: true });
      }
      event.stopImmediatePropagation();
    } else if (event.key === 'Escape') {
      if (document.activeElement?.matches('[data-dialog-inline-edit]')) return;
      const childPopovers = dialog.querySelectorAll('#drawer-timer-context-menu, #drawer-timer-popover, #drawer-color-chooser-popover, #drawer-link-doc-popover, #drawer-dependency-add-panel');
      if (Array.from(childPopovers).some(visible)) return;
      if (closeDialog(dialog)) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    }
  }, true);
  document.addEventListener('click', event => {
    const dialog = topDialog();
    if (dialog && event.target === dialog && closeDialog(dialog)) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, true);
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initDialogs, { once: true });
else initDialogs();
