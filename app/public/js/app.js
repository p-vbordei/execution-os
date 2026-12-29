import './dialogs.js';
import { EndlessCanvas } from './canvas.js';
import { initDemoTour } from './demo-tour.js';
import { createGanttEditorRow } from './gantt-editor.js?v=2.6.2';

// UTF-8 Safe Base64 Helpers
export function safeBtoa(str) {
  try {
    return btoa(unescape(encodeURIComponent(str)));
  } catch (e) {
    return btoa(str);
  }
}

export function safeAtob(b64) {
  try {
    return decodeURIComponent(escape(atob(b64)));
  } catch (e) {
    return atob(b64);
  }
}

// Universal XSS Sanitization Helper
export function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
window.escapeHtml = escapeHtml;

// Global Application State
let canvasInstance = null;
let activeWorkspaceId = localStorage.getItem('pmtool_active_workspace') || 'ws_main';
window.activeWorkspaceId = activeWorkspaceId;
window.currentWorkspaceId = activeWorkspaceId;
let activeView = 'kanban'; // 'kanban' | 'list' | 'gantt' | 'calendar' | 'board' | 'page' | 'docs' | 'mcp' | 'blobs'
let currentDocId = 'doc_root';
let wsConnection = null;
// Pre-auth placeholder: replaced with the stable backend identity by
// loadCurrentUserAndTeam() as soon as /api/auth/me resolves.
let currentUserId = 'usr_' + Math.random().toString(36).substring(2, 8);
let currentUserName = 'Vlad';
let activeTasks = [];
let allLoadedTasks = [];
let editingTask = null;
let currentSubtasks = [];
let currentTags = [];
let currentTaskColor = '#3b82f6';
let currentTaskDocId = '';
let currentTaskDependencies = [];
let currentTaskAttachments = [];
let activePriorityFilter = 'all';
let activeAssigneeFilter = 'all';
let activeStatusFilter = 'all';
let activeTagFilters = new Set();
let customSwimlanes = [];
try {
  const savedLanes = localStorage.getItem('pmtool_custom_swimlanes');
  if (savedLanes) {
    const parsed = JSON.parse(savedLanes);
    if (Array.isArray(parsed)) customSwimlanes = parsed;
  }
} catch (e) {}
let currentGroupBy = 'swimlane'; // 'swimlane' | 'priority' | 'assignee' | 'none'
let currentSecondaryGroupBy = 'none'; // 'none' | 'priority' | 'status' | 'assignee' | 'swimlane'
let ganttShowSubtasks = true;
let activeListInlineAddGroupId = null;

// Universal Monochrome Lineart SVG Icon Helper (100% Stroke-Based)
window.getLineIcon = (name, size = 14, className = '') => {
  const icons = {
    play: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" class="${className}"><polygon points="8 4 20 12 8 20 8 4"></polygon></svg>`,
    target: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" class="${className}"><circle cx="12" cy="12" r="10"></circle><circle cx="12" cy="12" r="6"></circle><circle cx="12" cy="12" r="2"></circle></svg>`,
    grid: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" class="${className}"><rect x="3" y="3" width="7" height="7"></rect><rect x="14" y="3" width="7" height="7"></rect><rect x="14" y="14" width="7" height="7"></rect><rect x="3" y="14" width="7" height="7"></rect></svg>`,
    zap: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" class="${className}"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon></svg>`,
    shield: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" class="${className}"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path></svg>`,
    package: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" class="${className}"><path d="M16.5 9.4 7.55 4.24a1.78 1.78 0 0 0-2.5 1.55v12.42a1.78 1.78 0 0 0 2.5 1.55L16.5 14.6a1.78 1.78 0 0 0 0-3.1Z"></path><polyline points="3.29 7 12 12 20.71 7"></polyline><line x1="12" y1="22" x2="12" y2="12"></line></svg>`,
    tag: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" class="${className}"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"></path><line x1="7" y1="7" x2="7.01" y2="7"></line></svg>`,
    user: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" class="${className}"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>`,
    users: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" class="${className}"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>`,
    folder: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" class="${className}"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path></svg>`,
    kanban: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" class="${className}"><rect x="3" y="3" width="18" height="18" rx="2"></rect><line x1="9" y1="3" x2="9" y2="21"></line><line x1="15" y1="3" x2="15" y2="21"></line></svg>`,
    gantt: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" class="${className}"><line x1="3" y1="6" x2="13" y2="6"></line><line x1="8" y1="12" x2="21" y2="12"></line><line x1="5" y1="18" x2="16" y2="18"></line></svg>`,
    list: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" class="${className}"><line x1="8" y1="6" x2="21" y2="6"></line><line x1="8" y1="12" x2="21" y2="12"></line><line x1="8" y1="18" x2="21" y2="18"></line><line x1="3" y1="6" x2="3.01" y2="6"></line><line x1="3" y1="12" x2="3.01" y2="12"></line><line x1="3" y1="18" x2="3.01" y2="18"></line></svg>`,
    calendar: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" class="${className}"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>`,
    doc: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" class="${className}"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line></svg>`,
    tree: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" class="${className}"><circle cx="18" cy="5" r="3"></circle><circle cx="6" cy="12" r="3"></circle><circle cx="18" cy="19" r="3"></circle><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"></line><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"></line></svg>`,
    canvas: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" class="${className}"><circle cx="12" cy="12" r="10"></circle><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"></polygon></svg>`,
    link: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" class="${className}"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path></svg>`,
    trash: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" class="${className}"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>`,
    settings: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" class="${className}"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path></svg>`,
    copy: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" class="${className}"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>`,
    check: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="${className}"><polyline points="20 6 9 17 4 12"></polyline></svg>`,
    checkSquare: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" class="${className}"><polyline points="9 11 12 14 22 4"></polyline><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path></svg>`,
    eye: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" class="${className}"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>`,
    crown: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" class="${className}"><polygon points="2 4 5 20 19 20 22 4 15 10 12 2 9 10 2 4"></polygon></svg>`,
    plus: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="${className}"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>`,
    bot: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" class="${className}"><rect x="3" y="11" width="18" height="10" rx="2"></rect><circle cx="12" cy="5" r="2"></circle><path d="M12 7v4"></path><line x1="8" y1="16" x2="8.01" y2="16"></line><line x1="16" y1="16" x2="16.01" y2="16"></line></svg>`,
    chart: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" class="${className}"><line x1="18" y1="20" x2="18" y2="10"></line><line x1="12" y1="20" x2="12" y2="4"></line><line x1="6" y1="20" x2="6" y2="14"></line></svg>`,
    sparkles: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" class="${className}"><path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"></path></svg>`,
    flame: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" class="${className}"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"></path></svg>`,
    building: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" class="${className}"><rect x="4" y="2" width="16" height="20" rx="2" ry="2"></rect><path d="M9 22v-4h6v4"></path><path d="M8 6h.01"></path><path d="M16 6h.01"></path><path d="M8 10h.01"></path><path d="M16 10h.01"></path><path d="M8 14h.01"></path><path d="M16 14h.01"></path></svg>`,
    download: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" class="${className}"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>`,
    rocket: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" class="${className}"><path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z"></path><path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z"></path></svg>`,
    clock: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" class="${className}"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>`,
    alertCircle: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" class="${className}"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>`,
    refreshCw: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" class="${className}"><polyline points="23 4 23 10 17 10"></polyline><polyline points="1 20 1 14 7 14"></polyline><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"></path></svg>`,
    inbox: `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" class="${className}"><polyline points="22 12 16 12 14 15 10 15 8 12 2 12"></polyline><path d="M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"></path></svg>`
  };
  return icons[name] || icons.tag;
};

// Universal Shared Feedback Helpers (M2 Architecture)
window.renderLoadingState = function(container, options = {}) {
  const el = typeof container === 'string' ? document.querySelector(container) : container;
  if (!el) return null;

  const type = options.type || 'skeleton';
  const rows = typeof options.rows === 'number' ? options.rows : 3;
  const message = options.message || 'Loading...';
  const cardHeight = options.cardHeight || '100px';

  el.setAttribute('aria-busy', 'true');
  el.setAttribute('aria-live', 'polite');

  let html = '';
  if (type === 'spinner') {
    html = `
      <div class="feedback-loading-state" role="status">
        <div class="feedback-spinner-wrapper">
          <div class="feedback-spinner" aria-hidden="true"></div>
          <span class="feedback-loading-text">${escapeHtml(message)}</span>
        </div>
      </div>
    `;
  } else if (type === 'card') {
    let cardsHtml = '';
    for (let i = 0; i < rows; i++) {
      cardsHtml += `
        <div class="feedback-skeleton-card" style="min-height:${cardHeight};">
          <div class="feedback-skeleton-bar title skeleton-shimmer"></div>
          <div class="feedback-skeleton-bar subtitle skeleton-shimmer"></div>
          <div style="display:flex; justify-content:space-between; align-items:center; margin-top:auto;">
            <div class="feedback-skeleton-bar badge skeleton-shimmer"></div>
            <div class="feedback-skeleton-avatar skeleton-shimmer" style="width:24px; height:24px;"></div>
          </div>
        </div>
      `;
    }
    html = `
      <div class="feedback-loading-state" role="status">
        <div class="feedback-skeleton-cards">${cardsHtml}</div>
      </div>
    `;
  } else {
    // Default: skeleton list rows
    let rowsHtml = '';
    for (let i = 0; i < rows; i++) {
      rowsHtml += `
        <div class="feedback-skeleton-row">
          <div class="feedback-skeleton-avatar skeleton-shimmer"></div>
          <div class="feedback-skeleton-content">
            <div class="feedback-skeleton-bar title skeleton-shimmer"></div>
            <div class="feedback-skeleton-bar subtitle skeleton-shimmer"></div>
          </div>
        </div>
      `;
    }
    html = `
      <div class="feedback-loading-state" role="status">
        ${rowsHtml}
      </div>
    `;
  }

  el.innerHTML = html;
  return el;
};

window.renderEmptyState = function(container, options = {}) {
  const el = typeof container === 'string' ? document.querySelector(container) : container;
  if (!el) return null;

  const title = options.title || 'No items found';
  const description = options.description || '';
  const actionText = options.actionText || '';
  const onAction = options.onAction || null;
  const secondaryActionText = options.secondaryActionText || '';
  const onSecondaryAction = options.onSecondaryAction || null;
  const icon = options.icon || 'inbox';

  el.removeAttribute('aria-busy');
  el.setAttribute('aria-busy', 'false');

  let iconSvg = '';
  if (typeof icon === 'string' && icon.trim().startsWith('<svg')) {
    iconSvg = icon;
  } else if (typeof window.getLineIcon === 'function') {
    iconSvg = window.getLineIcon(icon, 24);
  }

  const wrapper = document.createElement('div');
  wrapper.className = 'feedback-empty-state';
  wrapper.setAttribute('role', 'region');
  wrapper.setAttribute('aria-label', title);

  wrapper.innerHTML = `
    <div class="feedback-empty-icon-wrap">${iconSvg}</div>
    <h3 class="feedback-empty-title">${escapeHtml(title)}</h3>
    ${description ? `<p class="feedback-empty-desc">${escapeHtml(description)}</p>` : ''}
    <div class="feedback-empty-actions">
      ${actionText ? `<button type="button" class="btn-primary feedback-empty-cta">${escapeHtml(actionText)}</button>` : ''}
      ${secondaryActionText ? `<button type="button" class="btn-secondary feedback-empty-secondary-cta">${escapeHtml(secondaryActionText)}</button>` : ''}
    </div>
  `;

  if (actionText && typeof onAction === 'function') {
    const btn = wrapper.querySelector('.feedback-empty-cta');
    if (btn) btn.addEventListener('click', onAction);
  }

  if (secondaryActionText && typeof onSecondaryAction === 'function') {
    const secBtn = wrapper.querySelector('.feedback-empty-secondary-cta');
    if (secBtn) secBtn.addEventListener('click', onSecondaryAction);
  }

  el.innerHTML = '';
  el.appendChild(wrapper);
  return el;
};

window.renderErrorState = function(container, options = {}) {
  const el = typeof container === 'string' ? document.querySelector(container) : container;
  if (!el) return null;

  const err = options.error;
  let rawMsg = options.message;
  if (!rawMsg) {
    if (typeof err === 'string') rawMsg = err;
    else if (err && typeof err.message === 'string') rawMsg = err.message;
    else rawMsg = 'An unexpected error occurred while communicating with the service.';
  }

  const title = options.title || 'Error Loading Data';
  const onRetry = options.onRetry || null;
  const icon = options.icon || 'flame';

  el.removeAttribute('aria-busy');
  el.setAttribute('aria-busy', 'false');

  let iconSvg = '';
  if (typeof icon === 'string' && icon.trim().startsWith('<svg')) {
    iconSvg = icon;
  } else if (typeof window.getLineIcon === 'function') {
    iconSvg = window.getLineIcon(icon, 18);
  }

  const wrapper = document.createElement('div');
  wrapper.className = 'feedback-error-state';
  wrapper.setAttribute('role', 'alert');
  wrapper.setAttribute('aria-live', 'assertive');

  wrapper.innerHTML = `
    <div class="feedback-error-header">
      <div class="feedback-error-icon-wrap">${iconSvg}</div>
      <div class="feedback-error-content">
        <div class="feedback-error-title">${escapeHtml(title)}</div>
        <p class="feedback-error-desc">${escapeHtml(rawMsg)}</p>
      </div>
      ${onRetry ? `
        <button type="button" class="btn-primary feedback-retry-btn">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="23 4 23 10 17 10"></polyline>
            <polyline points="1 20 1 14 7 14"></polyline>
            <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"></path>
          </svg>
          <span>Retry</span>
        </button>
      ` : ''}
    </div>
  `;

  if (onRetry && typeof onRetry === 'function') {
    const retryBtn = wrapper.querySelector('.feedback-retry-btn');
    if (retryBtn) retryBtn.addEventListener('click', onRetry);
  }

  el.innerHTML = '';
  el.appendChild(wrapper);
  return el;
};

// Global Focus Management for Modal / Drawer Lifecycles
window._lastFocusedTriggerElement = null;
window.saveFocusTrigger = function(el) {
  window._lastFocusedTriggerElement = el || (typeof document !== 'undefined' && document.activeElement && document.activeElement !== document.body ? document.activeElement : null);
};
window.restoreFocusTrigger = function() {
  if (window._lastFocusedTriggerElement && typeof window._lastFocusedTriggerElement.focus === 'function') {
    try {
      window._lastFocusedTriggerElement.focus();
    } catch (e) {}
    window._lastFocusedTriggerElement = null;
  }
};

// Global click capture to save trigger element before modal opens
if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('click', (e) => {
    const trigger = e.target.closest && e.target.closest('button, a, [role="button"], [data-modal-target], .task-card, .btn-primary, .btn-secondary, .cal-btn, .rocks-btn, .org-btn, .header-mode-tab');
    if (trigger) {
      window._lastFocusedTriggerElement = trigger;
    }
  }, true);
}

// Universal Category Dictionary & Persistence
let categoryDictionary = [
  { id: 'initiative', label: 'Strategic Initiatives', icon: 'target', color: '#f59e0b', description: 'Major operational transformations, ERP/CRM and company milestones' },
  { id: 'change', label: 'Change Management', icon: 'users', color: '#ec4899', description: 'Internal training, workshops, tool adoption and communication' },
  { id: 'ai', label: 'AI Agents & Workflows', icon: 'zap', color: '#a855f7', description: 'No-code automation, SOP auditing and automated synthesis' },
  { id: 'governance', label: 'Governance & Audit', icon: 'shield', color: '#10b981', description: 'GDPR compliance, internal procedure audits and risk management' },
  { id: 'client', label: 'Clients & Partners', icon: 'package', color: '#38bdf8', description: 'Enterprise account rollouts, SLAs and client onboarding' }
];

try {
  const savedCats = localStorage.getItem('pmtool_category_dictionary_v2');
  if (savedCats) categoryDictionary = JSON.parse(savedCats);
} catch (e) {}
window.categoryDictionary = categoryDictionary;

function saveCategoryDictionary() {
  try {
    localStorage.setItem('pmtool_category_dictionary_v2', JSON.stringify(categoryDictionary));
  } catch (e) {}
  window.categoryDictionary = categoryDictionary;
  if (window.populateCategoryDropdowns) window.populateCategoryDropdowns();
  if (window.renderTagTopologyView) window.renderTagTopologyView();
  if (window.applyFiltersAndRender) window.applyFiltersAndRender();
}

window.getCategoryMeta = (catId) => {
  if (catId === 'project' || !catId) return categoryDictionary[0];
  const found = categoryDictionary.find(c => c.id === catId || c.label.toLowerCase() === (catId || '').toLowerCase());
  if (found) return found;
  return { id: catId || 'initiative', label: catId ? (catId.charAt(0).toUpperCase() + catId.slice(1)) : 'Strategic Initiatives', icon: 'target', color: '#f59e0b', description: '' };
};

// Universal Tag Dictionary & Topology State & Persistence
let tagDictionary = [];
try {
  const savedTags = localStorage.getItem('pmtool_tag_dictionary_v3');
  if (savedTags) tagDictionary = JSON.parse(savedTags);
} catch (e) {}
window.tagDictionary = tagDictionary;

function saveTagDictionary() {
  try {
    localStorage.setItem('pmtool_tag_dictionary_v3', JSON.stringify(tagDictionary));
  } catch (e) {}
  window.tagDictionary = tagDictionary;
}

function syncTagDictionaryFromTasksAndBoards() {
  if (!allLoadedTasks || !Array.isArray(allLoadedTasks)) return;

  if (allLoadedTasks.length === 0) {
    if (tagDictionary.length > 0) {
      tagDictionary = [];
      saveTagDictionary();
      if (typeof window.renderTagHierarchySidebar === 'function') {
        window.renderTagHierarchySidebar();
      }
    }
    return;
  }

  const existingMap = new Map();
  tagDictionary.forEach(t => {
    if (t && t.label) existingMap.set(t.label.toLowerCase().trim(), t);
  });

  let modified = false;

  const inferCategory = (name) => {
    const lower = (name || '').toLowerCase();
    if (lower.includes('ai') || lower.includes('engine') || lower.includes('isolate') || lower.includes('automat') || lower.includes('bot') || lower.includes('agent')) return 'ai';
    if (lower.includes('change') || lower.includes('train') || lower.includes('adopt') || lower.includes('whiteboard') || lower.includes('people')) return 'change';
    if (lower.includes('audit') || lower.includes('sop') || lower.includes('gdpr') || lower.includes('govern') || lower.includes('complian') || lower.includes('secur') || lower.includes('risk')) return 'governance';
    if (lower.includes('client') || lower.includes('partner') || lower.includes('custom') || lower.includes('onboard') || lower.includes('sla')) return 'client';
    return 'initiative';
  };

  const categoryColors = {
    initiative: '#f59e0b',
    change: '#ec4899',
    ai: '#a855f7',
    governance: '#10b981',
    client: '#38bdf8'
  };

  const palette = ['#f59e0b', '#3b82f6', '#10b981', '#ec4899', '#8b5cf6', '#06b6d4', '#ef4444', '#14b8a6', '#f97316'];

  // 1. Gather all boards as potential root tags
  const boardNames = new Set();
  (customSwimlanes || []).forEach(s => {
    const clean = s.replace(/^[\p{Emoji}\p{Extended_Pictographic}\u200d\uFE0F\s]+/gu, '').trim();
    if (clean) boardNames.add(clean);
  });
  allLoadedTasks.forEach(t => {
    if (t.swimlane) {
      const clean = t.swimlane.replace(/^[\p{Emoji}\p{Extended_Pictographic}\u200d\uFE0F\s]+/gu, '').trim();
      if (clean) boardNames.add(clean);
    }
  });

  // 2. Gather all task tags
  const allTaskTags = new Set();
  allLoadedTasks.forEach(task => {
    let tags = [];
    try {
      tags = typeof task.tags === 'string' ? JSON.parse(task.tags) : (task.tags || []);
    } catch (e) {}
    if (Array.isArray(tags)) {
      tags.forEach(t => {
        const clean = (typeof t === 'string' ? t : '').replace(/^[\p{Emoji}\p{Extended_Pictographic}\u200d\uFE0F\s]+/gu, '').trim();
        if (clean) allTaskTags.add(clean);
      });
    }
  });

  // Register boards as root tags
  boardNames.forEach(board => {
    const key = board.toLowerCase();
    if (!existingMap.has(key)) {
      const cat = inferCategory(board);
      const color = categoryColors[cat] || palette[tagDictionary.length % palette.length];
      const newTag = {
        id: `tag_${board.toLowerCase().replace(/[^a-z0-9]/g, '_')}_${Date.now().toString(36)}`,
        label: board,
        color: color,
        category: cat,
        parent_tag_id: null,
        meta_tags: [cat, 'project'],
        lead_role: 'Lead Architect',
        lead_user: (typeof currentUserName !== 'undefined' && currentUserName) ? currentUserName : 'Vlad',
        description: `Project & Board: ${board}`
      };
      tagDictionary.push(newTag);
      existingMap.set(key, newTag);
      modified = true;
    }
  });

  // 2. Register task tags and link to parent board swimlane hierarchy
  allTaskTags.forEach(tag => {
    const key = tag.toLowerCase();
    if (boardNames.has(tag)) return;

    // Find candidate parent board from tasks that have this tag
    let candidateBoard = null;
    for (const t of allLoadedTasks) {
      if (!t.swimlane) continue;
      let tags = [];
      try { tags = typeof t.tags === 'string' ? JSON.parse(t.tags) : (t.tags || []); } catch (e) {}
      if (Array.isArray(tags) && tags.some(item => (typeof item === 'string' ? item : '').toLowerCase().trim() === key)) {
        const cleanLane = t.swimlane.replace(/^[\p{Emoji}\p{Extended_Pictographic}\u200d\uFE0F\s]+/gu, '').trim();
        if (cleanLane && cleanLane.toLowerCase() !== key) {
          candidateBoard = cleanLane;
          break;
        }
      }
    }

    const parentBoardTag = candidateBoard ? existingMap.get(candidateBoard.toLowerCase()) : null;
    const existing = existingMap.get(key);

    if (existing) {
      if (!existing.parent_tag_id && parentBoardTag && parentBoardTag.id !== existing.id) {
        existing.parent_tag_id = parentBoardTag.id;
        modified = true;
      }
    } else {
      const cat = inferCategory(tag);
      const color = parentBoardTag ? parentBoardTag.color : palette[tagDictionary.length % palette.length];
      const newTag = {
        id: `tag_${tag.toLowerCase().replace(/[^a-z0-9]/g, '_')}_${Date.now().toString(36)}`,
        label: tag,
        color: color,
        category: cat,
        parent_tag_id: parentBoardTag ? parentBoardTag.id : null,
        meta_tags: [cat],
        lead_role: parentBoardTag?.lead_role || 'Lead Architect',
        lead_user: (typeof currentUserName !== 'undefined' && currentUserName) ? currentUserName : 'Vlad',
        description: `Tag: ${tag}`
      };
      tagDictionary.push(newTag);
      existingMap.set(key, newTag);
      modified = true;
    }
  });

  // Migrate legacy tags that had category: 'project' or undefined category to a valid category
  tagDictionary.forEach(t => {
    if (!t.category || t.category === 'project') {
      t.category = inferCategory(t.label);
      modified = true;
    }
  });

  if (modified) {
    saveTagDictionary();
  }
}
window.syncTagDictionaryFromTasksAndBoards = syncTagDictionaryFromTasksAndBoards;

window.getTagMeta = (tagLabel) => {
  if (!tagLabel) return { id: 'tag_gen', label: 'General', color: '#3b82f6', category: 'general', lead_role: 'Lead Architect', lead_user: 'Vlad' };
  const found = tagDictionary.find(t => t.label.toLowerCase() === (tagLabel || '').toLowerCase() || t.id === tagLabel);
  if (found) return found;
  const palette = ['#3b82f6', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6', '#06b6d4', '#ef4444', '#14b8a6'];
  let hash = 0;
  for (let i = 0; i < (tagLabel || '').length; i++) hash = (hash << 5) - hash + tagLabel.charCodeAt(i);
  const color = palette[Math.abs(hash) % palette.length];
  return { id: `tag_${Math.abs(hash)}`, label: tagLabel, color, category: 'general', lead_role: 'Lead Architect', lead_user: 'Vlad' };
};

// Calendar & Gantt State
let calendarDate = new Date();
let ganttZoomMode = 'days'; // 'days' | 'weeks'

// Fast First-Paint Skeleton Placeholder
function renderKanbanSkeleton() {
  const container = document.getElementById('kanban-swimlanes-container');
  if (!container || (allLoadedTasks && allLoadedTasks.length > 0)) return;
  container.innerHTML = `
    <div class="kanban-skeleton-wrapper" style="display:flex; gap:16px; width:100%; padding:10px 0; overflow-x:auto;">
      ${[1, 2, 3, 4].map(() => `
        <div style="flex:1; min-width:260px; background:var(--bg-surface); border:1px solid var(--border-subtle); border-radius:var(--radius-md); padding:12px; display:flex; flex-direction:column; gap:10px;">
          <div style="height:16px; width:45%; background:var(--bg-surface-elevated); border-radius:4px; animation:skeleton-pulse 1.5s ease-in-out infinite;"></div>
          <div style="height:72px; background:var(--bg-surface-elevated); border-radius:6px; animation:skeleton-pulse 1.5s ease-in-out infinite;"></div>
          <div style="height:64px; background:var(--bg-surface-elevated); border-radius:6px; animation:skeleton-pulse 1.5s ease-in-out infinite 0.15s;"></div>
          <div style="height:80px; background:var(--bg-surface-elevated); border-radius:6px; animation:skeleton-pulse 1.5s ease-in-out infinite 0.3s;"></div>
        </div>
      `).join('')}
    </div>
  `;
}

// Local Cache Persistence & Invalidation Helper
let _saveCachedTasksTimer = null;
function saveCachedTasks(immediate = false) {
  if (!activeWorkspaceId || !Array.isArray(allLoadedTasks)) return;
  const doSave = () => {
    try {
      localStorage.setItem(`pmtool_cached_tasks_${activeWorkspaceId}`, JSON.stringify(allLoadedTasks));
    } catch (e) {}
  };
  if (immediate) {
    if (_saveCachedTasksTimer) {
      clearTimeout(_saveCachedTasksTimer);
      _saveCachedTasksTimer = null;
    }
    doSave();
  } else {
    if (_saveCachedTasksTimer) clearTimeout(_saveCachedTasksTimer);
    _saveCachedTasksTimer = setTimeout(doSave, 80);
  }
}
window.saveCachedTasks = saveCachedTasks;
window.addEventListener('beforeunload', () => saveCachedTasks(true));

// 0ms Instant First Meaningful Paint from Local Cache
function renderCachedInitialState() {
  try {
    const savedWs = localStorage.getItem('pmtool_active_workspace');
    if (savedWs) {
      activeWorkspaceId = savedWs;
      window.activeWorkspaceId = savedWs;
      window.currentWorkspaceId = savedWs;
    }

    const cachedWsJson = localStorage.getItem('pmtool_cached_workspaces');
    if (cachedWsJson) {
      const cachedWs = JSON.parse(cachedWsJson);
      if (Array.isArray(cachedWs) && cachedWs.length > 0) {
        allWorkspaces = cachedWs;
        const select = document.getElementById('workspace-select');
        if (select) {
          select.innerHTML = '';
          cachedWs.forEach(ws => {
            const opt = document.createElement('option');
            opt.value = ws.id;
            opt.innerText = ws.name || ws.id;
            select.appendChild(opt);
          });
          select.value = activeWorkspaceId;
        }
        const activeWs = allWorkspaces.find(w => w.id === activeWorkspaceId) || allWorkspaces[0];
        const sidebarWsLabel = document.getElementById('sidebar-current-workspace-name');
        if (sidebarWsLabel) sidebarWsLabel.innerText = activeWs ? (activeWs.name || activeWs.id) : 'Workspace';
      }
    }

    const cachedUserJson = localStorage.getItem('pmtool_session')
      ? localStorage.getItem('pmtool_cached_user_session')
      : null;
    if (cachedUserJson) {
      const cachedUser = JSON.parse(cachedUserJson);
      if (cachedUser && cachedUser.id) {
        currentUserSession = { ...currentUserSession, ...cachedUser };
        if (currentUserSession.id && currentUserSession.id !== 'usr_anonymous') {
          currentUserId = currentUserSession.id;
          currentUserName = currentUserSession.name || currentUserName;
        }
        updateUserProfileUI();
      }
    }

    const cachedTeamJson = localStorage.getItem('pmtool_cached_team_members');
    if (cachedTeamJson) {
      const cachedTeam = JSON.parse(cachedTeamJson);
      if (Array.isArray(cachedTeam) && cachedTeam.length > 0) {
        teamMembers = cachedTeam;
        populateTeamSelectors();
      }
    }

    const cachedTasksJson = localStorage.getItem(`pmtool_cached_tasks_${activeWorkspaceId}`);
    if (cachedTasksJson) {
      const cachedTasks = JSON.parse(cachedTasksJson);
      if (Array.isArray(cachedTasks) && cachedTasks.length > 0) {
        allLoadedTasks = cachedTasks;
        syncCustomSwimlanesFromTasks();
        syncTagDictionaryFromTasksAndBoards();
        applyFiltersAndRender();
      }
    }
  } catch (err) {
    console.warn('Failed to restore cached initial state:', err);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  purgeLegacyDemoWhiteboards();
  renderCachedInitialState();
  if (!allLoadedTasks || allLoadedTasks.length === 0) {
    renderKanbanSkeleton();
  }
  initCanvas();
  initNavigation();
  initSidebarResizer();
  initTaskDrawer();
  populateTeamSelectors();
  populateCategoryDropdowns();
  initCalendar();
  initGantt();
  initCommandPalette();
  initKeyboardShortcuts();
  initMcpConsole();
  initDocAutoSave();
  initGlobalTaskPasteListener();
  initBlobUploader();
  initDemoTour();

  // Run initial data network synchronizations concurrently in parallel
  loadWorkspaces();
  loadTasks();
  loadCurrentUserAndTeam();

  // Mobile keyboards (esp. iOS) resize the visual viewport but leave fixed
  // bottom bars floating over content: hide the bottom nav while typing.
  if (window.visualViewport) {
    let kbTimer = null;
    window.visualViewport.addEventListener('resize', () => {
      clearTimeout(kbTimer);
      kbTimer = setTimeout(() => {
        const open = window.visualViewport.height < window.innerHeight * 0.75;
        document.body.classList.toggle('kb-open', open);
      }, 120);
    });
  }

  // Check for invite, reset-password, or session tokens in URL
  const urlParams = new URLSearchParams(window.location.search);
  const inviteParam = urlParams.get('invite') || (window.location.hash.match(/#invite=([^&]+)/)?.[1]);
  if (inviteParam) {
    setTimeout(() => window.openClaimInviteModal(inviteParam), 300);
  }

  const resetParam = urlParams.get('reset-password') || urlParams.get('token') || (window.location.hash.match(/#reset-password=([^&]+)/)?.[1]);
  if (resetParam) {
    setTimeout(() => window.openResetPasswordView(resetParam), 300);
  }

  const sessionParam = window.location.hash.match(/#session=([^&]+)/)?.[1];
  if (sessionParam) {
    localStorage.setItem('pmtool_session', sessionParam);
    history.replaceState(null, document.title, window.location.pathname + window.location.search);
    loadCurrentUserAndTeam();
  }
});

// Toast Notification System
export function showToast(msg, type = 'info', action = null) {
  let container = document.getElementById('toast-container');
  if (!container && typeof document !== 'undefined' && document.body) {
    container = document.createElement('div');
    container.id = 'toast-container';
    container.className = 'toast-container';
    document.body.appendChild(container);
  }
  if (!container) return;

  const normalizedType = type === 'danger' ? 'error' : (type || 'info');
  const toast = document.createElement('div');
  toast.className = `toast-card ${normalizedType}`;
  let iconSvg = (typeof window.getLineIcon === 'function') ? window.getLineIcon('info', 15) : '';
  if (normalizedType === 'success' && typeof window.getLineIcon === 'function') iconSvg = window.getLineIcon('check', 15);
  else if (normalizedType === 'error' && typeof window.getLineIcon === 'function') iconSvg = window.getLineIcon('flame', 15);
  else if (normalizedType === 'warning' && typeof window.getLineIcon === 'function') iconSvg = window.getLineIcon('zap', 15);

  const safeMsg = escapeHtml(msg);
  let actionBtnHtml = '';
  if (action && action.label) {
    actionBtnHtml = `<button class="toast-action-btn" style="background:var(--brand-amber-tint); border:1px solid var(--brand-amber); color:var(--brand-amber); font-size:10.5px; font-weight:700; padding:2px 8px; border-radius:4px; cursor:pointer; margin-left:8px;">${escapeHtml(action.label)}</button>`;
  }

  toast.innerHTML = `
    <div style="display:flex; align-items:center; gap:8px; flex:1;">
      <span style="flex-shrink:0; display:flex; align-items:center;">${iconSvg}</span>
      <span class="toast-msg">${safeMsg}</span>
      ${actionBtnHtml}
    </div>
    <button style="background:transparent; border:none; color:var(--text-muted); cursor:pointer; font-size:16px; line-height:1; padding:0 2px;" onclick="this.closest('.toast-card').remove()">×</button>
  `;

  if (action && action.onClick) {
    const btn = toast.querySelector('.toast-action-btn');
    if (btn) {
      btn.onclick = (e) => {
        e.stopPropagation();
        toast.remove();
        action.onClick();
      };
    }
  }

  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(8px)';
    toast.style.transition = 'opacity 0.2s ease, transform 0.2s ease';
    setTimeout(() => toast.remove(), 200);
  }, action ? 5000 : 3200);
}
if (typeof window !== 'undefined') {
  window.showToast = showToast;
}

// 1. EDGELESS WHITEBOARD ENGINE INITIALIZATION
function initCanvas() {
  const viewport = document.getElementById('panel-board') || document.getElementById('canvas-viewport');
  const world = document.getElementById('canvas-world');
  const svgLayer = document.getElementById('canvas-svg-layer');
  const gridLayer = document.getElementById('canvas-grid-layer');

  if (!viewport || !world || !svgLayer || !gridLayer) return;

  canvasInstance = new EndlessCanvas(viewport, world, svgLayer, gridLayer);
  window.canvasInstance = canvasInstance;

  const initBoardDocId = (typeof currentDocId !== 'undefined' && currentDocId) ? currentDocId : 'whiteboard_main';
  if (wsConnection && wsConnection.readyState === WebSocket.OPEN) {
    try {
      wsConnection.send(JSON.stringify({ type: 'space:load-doc', event: 'space:load-doc', data: { docId: initBoardDocId } }));
      wsConnection.send(JSON.stringify({ type: 'space:join-awareness', event: 'space:join-awareness', data: { docId: initBoardDocId } }));
    } catch (e) {}
  }

  canvasInstance.onOpenTaskDetail = (task) => {
    openTaskDrawer(task);
  };

  canvasInstance.onSheetsChange = (sheets) => {
    renderCanvasSheetsBar(sheets);
    scheduleWhiteboardPersist();
  };

  canvasInstance.onUpdateHook = (action, payload) => {
    scheduleWhiteboardPersist();
    if (action === 'connector:add' && payload) {
      linkWhiteboardArrowToTasks(payload);
    }
    if (wsConnection && wsConnection.readyState === WebSocket.OPEN) {
      wsConnection.send(JSON.stringify({
        event: 'space:push-doc-update',
        data: {
          docId: currentDocId,
          update: safeBtoa(JSON.stringify({ action, payload })),
        },
      }));
    }
  };

  viewport.ondragover = (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  };
  viewport.ondrop = async (e) => {
    e.preventDefault();
    const taskId = e.dataTransfer.getData('text/plain') || window.__draggedTaskId || window.__draggedTaskContext?.taskId;
    if (taskId && canvasInstance) {
      let task = (allLoadedTasks || []).find(t => t.id === taskId) || (activeTasks || []).find(t => t.id === taskId);
      if (!task) {
        try {
          const raw = e.dataTransfer.getData('application/json');
          if (raw) task = JSON.parse(raw);
        } catch (err) {}
      }
      if (!task) {
        task = { id: taskId, title: `Task #${taskId}`, priority: 'low', status: 'todo' };
      }
      const rect = viewport.getBoundingClientRect();
      const screenX = e.clientX - rect.left;
      const screenY = e.clientY - rect.top;
      const worldCoords = canvasInstance.screenToWorld ? canvasInstance.screenToWorld(screenX, screenY) : { x: screenX, y: screenY };
      canvasInstance.createTaskNode(Math.round(worldCoords.x - 120), Math.round(worldCoords.y - 40), task);
      // Persist the board placement on the real task (non-destructive tag merge)
      // so the drop is more than a visual mock: it survives reload.
      try {
        const knownTask = (allLoadedTasks || []).find(t => t.id === taskId);
        if (knownTask) {
          let tags = [];
          try { tags = typeof knownTask.tags === 'string' ? JSON.parse(knownTask.tags) : (knownTask.tags || []); } catch (e) { tags = []; }
          if (!tags.includes('Whiteboard')) tags.push('Whiteboard');
          const patchRes = await fetch(`/api/workspaces/${activeWorkspaceId}/tasks/${taskId}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ tags: JSON.stringify(tags) })
          });
          if (patchRes.ok) {
            knownTask.tags = JSON.stringify(tags);
            saveCachedTasks(true);
            showToast(`Placed "${task.title}" onto Whiteboard and linked it!`, 'success');
          } else {
            showToast(`Placed "${task.title}" onto Whiteboard! (link not saved)`, 'info');
          }
        } else {
          showToast(`Placed "${task.title}" onto Whiteboard!`, 'success');
        }
      } catch (e) {
        showToast(`Placed "${task.title}" onto Whiteboard! (link not saved)`, 'info');
      }
    }
  };

  canvasInstance.onAwarenessHook = (worldX, worldY) => {
    if (wsConnection && wsConnection.readyState === WebSocket.OPEN) {
      wsConnection.send(JSON.stringify({
        event: 'space:update-awareness',
        data: {
          docId: currentDocId,
          awareness: { x: worldX, y: worldY, userName: currentUserName, color: '#f59e0b' },
        },
      }));
    }
  };

  // Purge any stale pre-production demo whiteboard snapshots
  purgeLegacyDemoWhiteboards();

  // Restore the durable board if this workspace has one; otherwise seed the
  // default sheet elements for first run.
  if (restoreWhiteboardFromStorage()) {
    renderCanvasSheetsBar(canvasInstance.getSheets());
  } else {
    canvasInstance.restoreWhiteboard({
      v: 1,
      activeSheetId: 'sheet_main',
      sheets: [{
        id: 'sheet_main',
        name: 'Main Canvas',
        camera: { x: 0, y: 0, zoom: 1 },
        elements: [],
        strokes: [],
        arrows: []
      }]
    });
    seedDefaultWhiteboard();
    persistWhiteboardNow();
    renderCanvasSheetsBar(canvasInstance.getSheets());
  }

  renderCanvasSheetsBar(canvasInstance.getSheets());
  window.addEventListener('beforeunload', () => { persistWhiteboardNow(); });
}

// Automatically purges stale pre-production demo whiteboards from client localStorage
function purgeLegacyDemoWhiteboards() {
  try {
    const keysToPurge = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && (k.startsWith('pmtool_whiteboard_') || k.startsWith('pmtool_cached_whiteboard_'))) {
        keysToPurge.push(k);
      }
    }
    for (const k of keysToPurge) {
      const raw = localStorage.getItem(k);
      if (!raw) continue;
      if (
        raw.includes('n_arch') ||
        raw.includes('n_auth') ||
        raw.includes('tlist_initial') ||
        raw.includes('s_hib') ||
        raw.includes('Zero-Trust Access Token') ||
        raw.includes('Isolate Edge Architecture') ||
        raw.includes('Architecture & System Design') ||
        raw.includes('Durable Object Hibernation') ||
        raw.includes('Connected Process')
      ) {
        localStorage.removeItem(k);
      }
    }
  } catch (e) {}
}

// Default first-run whiteboard content: clean blank canvas
function seedDefaultWhiteboard() {
  if (!canvasInstance) return;
  // Clean initial state for production
}

// Durable whiteboard snapshots in localStorage, keyed per workspace. The
// realtime socket only mirrors live edits; this is what survives reload.
function whiteboardStorageKey() {
  return `pmtool_whiteboard_${(typeof activeWorkspaceId !== 'undefined' && activeWorkspaceId) || 'ws_main'}`;
}
let whiteboardPersistTimer = null;
function scheduleWhiteboardPersist() {
  try {
    if (!canvasInstance || canvasInstance._restoring) return;
    clearTimeout(whiteboardPersistTimer);
    whiteboardPersistTimer = setTimeout(() => { persistWhiteboardNow(); }, 800);
  } catch (e) {}
}
function persistWhiteboardNow() {
  try {
    if (!canvasInstance || canvasInstance._restoring) return;
    const snap = canvasInstance.serializeWhiteboard();
    try {
      localStorage.setItem(whiteboardStorageKey(), JSON.stringify(snap));
    } catch (e) {
      // Quota exceeded (embedded images): drop image bytes, retry once.
      for (const s of snap.sheets) for (const el of s.elements) {
        if (el && el.type === 'image') el.src = '';
      }
      localStorage.setItem(whiteboardStorageKey(), JSON.stringify(snap));
    }
  } catch (e) {}
}
function restoreWhiteboardFromStorage() {
  try {
    if (!canvasInstance || typeof canvasInstance.restoreWhiteboard !== 'function') return false;
    const raw = localStorage.getItem(whiteboardStorageKey());
    if (!raw) return false;
    // Check if stored board contains stale demo artifacts
    if (
      raw.includes('n_arch') ||
      raw.includes('n_auth') ||
      raw.includes('tlist_initial') ||
      raw.includes('s_hib') ||
      raw.includes('Zero-Trust Access Token') ||
      raw.includes('Isolate Edge Architecture') ||
      raw.includes('Architecture & System Design') ||
      raw.includes('Durable Object Hibernation') ||
      raw.includes('Connected Process')
    ) {
      localStorage.removeItem(whiteboardStorageKey());
      return false;
    }
    return canvasInstance.restoreWhiteboard(JSON.parse(raw));
  } catch (e) {
    return false;
  }
}

// Whiteboard -> tasks: a connector drawn between two task cards becomes a
// real FS dependency on the target task (visible in Gantt/Timeline) AND
// automatically tags the target task with "from: <source>" to build clean lineage.
function whiteboardNodeTaskId(nodeId) {
  if (!nodeId || typeof nodeId !== 'string') return null;
  const m = nodeId.match(/^tcard_(.+)$/);
  if (m) return m[1];
  const list = (typeof allLoadedTasks !== 'undefined' ? allLoadedTasks : []) || [];
  const found = list.find(t => t.id === nodeId);
  if (found) return found.id;
  if (typeof canvasInstance !== 'undefined' && canvasInstance && canvasInstance.elements) {
    const el = canvasInstance.elements.get(nodeId);
    if (el && el.task && el.task.id) return el.task.id;
  }
  return null;
}

function getWhiteboardNodeTitle(nodeId) {
  if (!nodeId) return 'Card';
  const taskId = whiteboardNodeTaskId(nodeId);
  if (taskId) {
    const list = (typeof allLoadedTasks !== 'undefined' ? allLoadedTasks : []) || [];
    const t = list.find(x => x.id === taskId);
    if (t && t.title) return t.title.trim();
  }
  if (typeof canvasInstance !== 'undefined' && canvasInstance && canvasInstance.elements) {
    const data = canvasInstance.elements.get(nodeId);
    if (data) {
      if (data.task && data.task.title) return data.task.title.trim();
      if (data.title) return data.title.trim();
      if (data.text) {
        const line = data.text.trim().split('\n')[0].trim();
        if (line) return line;
      }
      if (data.label) return data.label.trim();
      if (data.doc && data.doc.title) return data.doc.title.trim();
    }
  }
  const domEl = document.getElementById(nodeId);
  if (domEl) {
    const titleEl = domEl.querySelector('.task-card-title, .canvas-card-title, .shape-text, .sticky-note-text, h1, h2, h3, h4');
    if (titleEl && titleEl.textContent) {
      const txt = titleEl.textContent.trim().split('\n')[0].trim();
      if (txt) return txt;
    }
  }
  if (nodeId.startsWith('note_')) return 'Note';
  if (nodeId.startsWith('shape_')) return 'Shape';
  if (nodeId.startsWith('tlist_')) return 'Checklist';
  if (nodeId.startsWith('doc_')) return 'Document';
  return 'Card';
}

async function linkWhiteboardArrowToTasks(arrow) {
  try {
    if (!arrow || !canvasInstance || canvasInstance._restoring || window._isImportingToWhiteboard) return;
    const toTask = whiteboardNodeTaskId(arrow.toId);
    const fromTask = whiteboardNodeTaskId(arrow.fromId);
    const list = allLoadedTasks || [];

    const rawSrcTitle = getWhiteboardNodeTitle(arrow.fromId);
    const cleanSrcTitle = rawSrcTitle.length > 30 ? (rawSrcTitle.substring(0, 28) + '...') : rawSrcTitle;
    const fromTag = `from: ${cleanSrcTitle}`;

    // Auto-set the arrow inline label if none exists
    if (!arrow.label || !arrow.label.trim()) {
      arrow.label = `from: ${cleanSrcTitle}`;
      if (typeof canvasInstance.renderArrows === 'function') {
        canvasInstance.renderArrows();
      }
    }

    if (toTask) {
      let target = list.find(t => t.id === toTask);
      if (!target && typeof canvasInstance !== 'undefined' && canvasInstance && canvasInstance.elements) {
        const nodeData = canvasInstance.elements.get(arrow.toId);
        if (nodeData && nodeData.task) {
          target = nodeData.task;
        }
      }
      if (!target) return;

      const deps = window.normalizeTaskDependencies(target.depends_on);
      let depAdded = false;
      if (fromTask && fromTask !== toTask && !deps.some(d => d.taskId === fromTask)) {
        deps.push({ taskId: fromTask, type: 'FS', strictness: 'hard', lag: 0 });
        depAdded = true;
      }

      let tags = [];
      try {
        tags = typeof target.tags === 'string' ? JSON.parse(target.tags) : (target.tags || []);
      } catch (e) { tags = []; }
      if (!Array.isArray(tags)) tags = [];

      let tagAdded = false;
      if (!tags.includes(fromTag)) {
        tags.push(fromTag);
        tagAdded = true;

        // Register in tagDictionary for global search, filters & topology
        if (typeof tagDictionary !== 'undefined' && Array.isArray(tagDictionary)) {
          if (!tagDictionary.some(td => td.label.toLowerCase() === fromTag.toLowerCase())) {
            tagDictionary.push({
              id: `tag_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
              label: fromTag,
              color: '#38bdf8',
              category: 'lineage',
              lead_role: 'Whiteboard Lineage',
              lead_user: 'Vlad'
            });
            if (typeof saveTagDictionary === 'function') saveTagDictionary();
          }
        }
      }

      if (depAdded || tagAdded) {
        if (depAdded) target.depends_on = JSON.stringify(deps);
        if (tagAdded) target.tags = JSON.stringify(tags);

        if (typeof activeWorkspaceId !== 'undefined' && activeWorkspaceId) {
          const patchBody = {};
          if (depAdded) patchBody.depends_on = JSON.stringify(deps);
          if (tagAdded) patchBody.tags = JSON.stringify(tags);

          await fetch(`/api/workspaces/${activeWorkspaceId}/tasks/${toTask}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(patchBody),
          }).catch(() => null);
        }

        // Update the task card on Whiteboard canvas DOM directly
        if (typeof canvasInstance.updateTaskNodeTags === 'function') {
          canvasInstance.updateTaskNodeTags(arrow.toId, tags);
        }

        const msg = depAdded
          ? `Linked & tagged: "${target.title}" (dep on "${rawSrcTitle}", ${fromTag})`
          : `Tagged: "${target.title}" with "${fromTag}"`;
        if (typeof showToast === 'function') showToast(msg, 'success');

        if (typeof applyFiltersAndRender === 'function') applyFiltersAndRender();
      }
    } else {
      if (typeof showToast === 'function') showToast(`Connected arrow: from "${cleanSrcTitle}"`, 'info');
    }
  } catch (e) {
    console.warn('[PMTool] linkWhiteboardArrowToTasks error:', e);
  }
}

// Lineage Micro-Interactions: Click-to-Travel & Hover-Preview
window.navigateToLineageSource = (tagText, targetTaskId) => {
  try {
    if (!canvasInstance) return;
    const cleanTag = tagText.replace(/^(from|blocked-by|part-of|ref):\s*/i, '').trim();
    if (!cleanTag) return;

    const targetNodeId = `tcard_${targetTaskId}`;
    let sourceNodeId = null;
    let foundArrow = null;

    if (canvasInstance.arrows) {
      foundArrow = canvasInstance.arrows.find(a => a.toId === targetNodeId || a.toId === targetTaskId);
      if (foundArrow) {
        sourceNodeId = foundArrow.fromId;
      }
    }

    if (!sourceNodeId && canvasInstance.elements) {
      for (const [id, data] of canvasInstance.elements.entries()) {
        const title = data.task?.title || data.title || data.text || data.label || '';
        if (title.toLowerCase().includes(cleanTag.toLowerCase()) || cleanTag.toLowerCase().includes(title.toLowerCase())) {
          sourceNodeId = id;
          break;
        }
      }
    }

    if (sourceNodeId) {
      canvasInstance.panToNode(sourceNodeId, 450);
      canvasInstance.highlightNode(sourceNodeId);
      if (foundArrow) {
        canvasInstance.pulseArrow(foundArrow.id);
      }
      showToast(`Navigated to source: "${cleanTag}"`, 'info');
    } else {
      showToast(`Source "${cleanTag}" not located on active sheet`, 'warning');
    }
  } catch (e) {
    console.warn('[Lineage Navigation]', e);
  }
};

window.highlightLineageHover = (tagText, targetTaskId, isEntering) => {
  try {
    if (!canvasInstance) return;
    const targetNodeId = `tcard_${targetTaskId}`;
    const foundArrow = (canvasInstance.arrows || []).find(a => a.toId === targetNodeId || a.toId === targetTaskId);
    if (foundArrow) {
      const group = document.querySelector(`.svg-arrow-group[data-arrow-id="${foundArrow.id}"]`);
      const sourceEl = document.getElementById(foundArrow.fromId);
      if (isEntering) {
        if (group) group.classList.add('pulsing');
        if (sourceEl) sourceEl.classList.add('lineage-source-hover');
      } else {
        if (group) group.classList.remove('pulsing');
        if (sourceEl) sourceEl.classList.remove('lineage-source-hover');
      }
    }
  } catch (e) {}
};

window.applySemanticArrowType = (type) => {
  try {
    if (!canvasInstance || !canvasInstance.selectedArrowId) return;
    const arrow = (canvasInstance.arrows || []).find(a => a.id === canvasInstance.selectedArrowId);
    if (!arrow) return;

    const rawSrcTitle = getWhiteboardNodeTitle(arrow.fromId);
    const cleanSrcTitle = rawSrcTitle.length > 30 ? (rawSrcTitle.substring(0, 28) + '...') : rawSrcTitle;

    let prefix = 'from: ';
    let color = '#38bdf8';
    let style = 'solid';
    let label = 'Flow';

    if (type === 'blocker') {
      prefix = 'blocked-by: ';
      color = '#f43f5e';
      style = 'solid';
      label = 'Blocker';
    } else if (type === 'child') {
      prefix = 'part-of: ';
      color = '#10b981';
      style = 'solid';
      label = 'Subtask Breakdown';
    } else if (type === 'ref') {
      prefix = 'ref: ';
      color = '#c084fc';
      style = 'dashed';
      label = 'Reference Context';
    }

    arrow.label = `${prefix}${cleanSrcTitle}`;
    arrow.color = color;
    arrow.style = style;
    canvasInstance.renderArrows();
    canvasInstance.selectArrow(arrow.id);
    canvasInstance.pulseArrow(arrow.id);

    const toTaskId = whiteboardNodeTaskId(arrow.toId);
    if (toTaskId) {
      const list = allLoadedTasks || [];
      const target = list.find(t => t.id === toTaskId);
      if (target) {
        let tags = [];
        try { tags = typeof target.tags === 'string' ? JSON.parse(target.tags) : (target.tags || []); } catch (e) { tags = []; }
        if (!Array.isArray(tags)) tags = [];

        // Remove prior lineage tags mentioning this source
        tags = tags.filter(t => typeof t === 'string' && !t.includes(cleanSrcTitle));
        const newTag = `${prefix}${cleanSrcTitle}`;
        tags.push(newTag);
        target.tags = JSON.stringify(tags);

        if (typeof canvasInstance.updateTaskNodeTags === 'function') {
          canvasInstance.updateTaskNodeTags(arrow.toId, tags);
        }

        if (typeof activeWorkspaceId !== 'undefined' && activeWorkspaceId) {
          fetch(`/api/workspaces/${activeWorkspaceId}/tasks/${toTaskId}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ tags: JSON.stringify(tags) })
          }).catch(() => null);
        }

        showToast(`Relationship set to ${label}: "${newTag}"`, 'success');
        if (typeof applyFiltersAndRender === 'function') applyFiltersAndRender();
      }
    } else {
      showToast(`Connector set to ${label}`, 'info');
    }
  } catch (e) {
    console.warn('[Semantic Arrow Error]', e);
  }
};

// Tasks -> whiteboard: import a whole list as status-arranged cards, with
// task dependencies drawn as arrows (the same arrows visible in Gantt).
window.openImportListModal = () => {
  const modal = document.getElementById('import-list-modal-overlay');
  const rows = document.getElementById('import-list-rows');
  if (!modal || !rows) return;
  const bySwimlane = {};
  for (const t of (allLoadedTasks || [])) {
    const lane = t.swimlane || 'General';
    if (!bySwimlane[lane]) bySwimlane[lane] = [];
    bySwimlane[lane].push(t);
  }
  const lanes = Object.keys(bySwimlane).sort();
  rows.innerHTML = lanes.length ? lanes.map(lane => `
    <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; background:var(--bg-surface-elevated); border:1px solid var(--border-default); border-radius:8px; padding:10px 14px;">
      <div>
        <div style="font-weight:700; font-size:13px;">${escapeHtml(lane)}</div>
        <div style="font-size:11.5px; color:var(--text-muted);">${bySwimlane[lane].length} task${bySwimlane[lane].length === 1 ? '' : 's'}</div>
      </div>
      <button type="button" class="btn-primary" data-import-lane="${escapeHtml(lane)}" onclick="window.importSwimlaneToWhiteboard(this.dataset.importLane)" title="Place ${escapeHtml(lane)} on the whiteboard as connected cards" style="font-size:11.5px; padding:4px 12px;">Import</button>
    </div>`).join('') : `<div style="color:var(--text-muted); font-size:12.5px;">No tasks to import yet.</div>`;
  modal.classList.add('active');
};
window.closeImportListModal = () => {
  document.getElementById('import-list-modal-overlay')?.classList.remove('active');
};
window.importSwimlaneToWhiteboard = (swimlane) => {
  try {
    if (!canvasInstance) return;
    const list = (allLoadedTasks || []).filter(t => (t.swimlane || 'General') === swimlane);
    if (!list.length) { showToast('No tasks in this list', 'info'); return; }
    const existing = new Set();
    for (const s of canvasInstance.sheets.values()) {
      for (const id of s.elements.keys()) existing.add(id);
    }
    const cols = ['backlog', 'todo', 'in_progress', 'in_review', 'done'];
    const center = canvasInstance.screenToWorld
      ? canvasInstance.screenToWorld(canvasInstance.viewport.clientWidth / 2, 200)
      : { x: 0, y: 0 };
    const startX = Math.round(center.x) - 580;
    // Start below existing content so the import never lands on top of it.
    let startY = Math.round(center.y);
    try {
      for (const el of canvasInstance.elements.values()) {
        const bottom = (el.y || 0) + 180;
        if (bottom > startY) startY = bottom;
      }
      startY += 60;
    } catch (e) {}
    const colCount = {};
    const idSet = new Set(list.map(t => t.id));
    let placed = 0, skipped = 0;
    const ordered = [...list].sort((a, b) => (a.position || 0) - (b.position || 0));
    for (const task of ordered) {
      const nodeId = `tcard_${task.id}`;
      if (existing.has(nodeId) || document.getElementById(nodeId)) { skipped++; continue; }
      const col = Math.max(0, cols.indexOf(task.status));
      const row = colCount[col] || 0;
      colCount[col] = row + 1;
      canvasInstance.createTaskNode(startX + col * 300, startY + row * 180, task);
      existing.add(nodeId);
      placed++;
    }
    let arrows = 0;
    window._isImportingToWhiteboard = true;
    try {
      for (const task of ordered) {
        const deps = window.normalizeTaskDependencies(task.depends_on);
        for (const dep of deps) {
          if (!dep.taskId || !idSet.has(dep.taskId) || dep.taskId === task.id) continue;
          canvasInstance.createConnector(`tcard_${dep.taskId}`, `tcard_${task.id}`,
            dep.strictness === 'soft' ? '#38bdf8' : '#f59e0b', 'curve');
          arrows++;
        }
      }
    } finally {
      window._isImportingToWhiteboard = false;
    }
    if (typeof switchView === 'function') switchView('board');
    window.closeImportListModal();
    showToast(`Imported ${placed} card${placed === 1 ? '' : 's'} + ${arrows} arrow${arrows === 1 ? '' : 's'}` +
      (skipped ? ` (${skipped} already on board)` : ''), 'success');
  } catch (e) {
    showToast('Import failed', 'danger');
  }
};

// 1. UNIVERSAL CUSTOM MODALS & PROMPT DIALOGS (Zero native popups)
let currentPromptCallback = null;
let currentConfirmCallback = null;

window.showCustomPrompt = ({ title, desc = '', placeholder = '', value = '', confirmText = 'Confirm', onConfirm }) => {
  const overlay = document.getElementById('custom-prompt-modal-overlay');
  const titleEl = document.getElementById('custom-prompt-title');
  const descEl = document.getElementById('custom-prompt-desc');
  const inputEl = document.getElementById('custom-prompt-input');
  const confirmBtn = document.getElementById('custom-prompt-confirm-btn');

  if (!overlay || !inputEl) return;
  if (titleEl) titleEl.innerText = title;
  if (descEl) descEl.innerText = desc;
  inputEl.placeholder = placeholder;
  inputEl.value = value;
  if (confirmBtn) confirmBtn.innerText = confirmText;

  currentPromptCallback = onConfirm;
  overlay.classList.add('active');
  setTimeout(() => {
    inputEl.focus();
    inputEl.select();
  }, 100);
};

window.closeCustomPromptModal = () => {
  document.getElementById('custom-prompt-modal-overlay')?.classList.remove('active');
  currentPromptCallback = null;
};

window.submitCustomPromptModal = () => {
  const val = document.getElementById('custom-prompt-input')?.value;
  if (currentPromptCallback && val && val.trim()) {
    currentPromptCallback(val.trim());
  }
  window.closeCustomPromptModal();
};

window.showCustomConfirm = ({ title, desc, confirmText = 'Delete', danger = true, onConfirm }) => {
  const overlay = document.getElementById('custom-confirm-modal-overlay');
  const titleEl = document.getElementById('custom-confirm-title');
  const descEl = document.getElementById('custom-confirm-desc');
  const confirmBtn = document.getElementById('custom-confirm-btn');

  if (!overlay) return;
  if (titleEl) titleEl.innerText = title;
  if (descEl) descEl.innerText = desc;
  if (confirmBtn) {
    confirmBtn.innerText = confirmText;
    confirmBtn.style.background = danger ? 'var(--accent-clay)' : 'var(--brand-amber)';
    confirmBtn.style.borderColor = danger ? 'var(--accent-clay)' : 'var(--brand-amber)';
  }

  currentConfirmCallback = onConfirm;
  overlay.classList.add('active');
};

window.closeCustomConfirmModal = () => {
  document.getElementById('custom-confirm-modal-overlay')?.classList.remove('active');
  currentConfirmCallback = null;
};

window.submitCustomConfirmModal = () => {
  if (currentConfirmCallback) {
    currentConfirmCallback();
  }
  window.closeCustomConfirmModal();
};

// Canvas Sheets Bar Rendering & Operations
function renderCanvasSheetsBar(sheets = []) {
  const container = document.getElementById('canvas-sheets-list');
  if (!container) return;
  container.innerHTML = '';

  sheets.forEach(s => {
    const tab = document.createElement('button');
    tab.className = `canvas-sheet-tab ${s.active ? 'active' : ''}`;
    tab.innerHTML = `
      <span style="display:inline-flex; align-items:center;">${window.getLineIcon('doc', 12)}</span>
      <span>${s.name}</span>
      ${sheets.length > 1 ? `<span class="canvas-sheet-close" title="Delete Sheet" onclick="event.stopPropagation(); window.deleteCanvasSheet('${s.id}')">×</span>` : ''}
    `;
    tab.onclick = () => window.switchCanvasSheet(s.id);
    tab.ondblclick = () => {
      window.showCustomPrompt({
        title: 'Rename Canvas Sheet',
        desc: 'Enter a new title for this whiteboard sheet:',
        value: s.name,
        confirmText: 'Rename',
        onConfirm: (newName) => {
          if (canvasInstance) {
            canvasInstance.renameSheet(s.id, newName);
            showToast(`Sheet renamed to "${newName}"`, 'success');
          }
        }
      });
    };
    container.appendChild(tab);
  });
}

window.createNewCanvasSheet = () => {
  if (!canvasInstance) return;
  window.showCustomPrompt({
    title: 'New Canvas Sheet',
    desc: 'Create an isolated edgeless page for diagrams or wireframes:',
    value: `Sheet ${canvasInstance.sheets.size + 1}`,
    placeholder: 'Sheet name...',
    confirmText: 'Create Sheet',
    onConfirm: (name) => {
      canvasInstance.createSheet(name);
      showToast(`Created sheet "${name}"`, 'success');
    }
  });
};

window.switchCanvasSheet = (sheetId) => {
  if (canvasInstance) {
    canvasInstance.switchSheet(sheetId);
  }
};

window.deleteCanvasSheet = (sheetId) => {
  if (!canvasInstance) return;
  window.showCustomConfirm({
    title: 'Delete Canvas Sheet',
    desc: 'Are you sure you want to delete this sheet? All nodes and strokes on this sheet will be removed.',
    confirmText: 'Delete Sheet',
    danger: true,
    onConfirm: () => {
      const ok = canvasInstance.deleteSheet(sheetId);
      if (ok) showToast('Canvas sheet deleted', 'info');
    }
  });
};

window.clearActiveWhiteboardCanvas = () => {
  if (!canvasInstance) return;
  const activeSheetId = canvasInstance.activeSheetId || 'sheet_main';
  const curSheet = canvasInstance.sheets.get(activeSheetId);
  const sheetName = curSheet ? curSheet.name : 'Current Sheet';

  window.showCustomConfirm({
    title: 'Clear Canvas Sheet',
    desc: `Are you sure you want to completely clear all cards, sticky notes, and connections from "${sheetName}"? This cannot be undone.`,
    confirmText: 'Clear Canvas',
    danger: true,
    onConfirm: () => {
      if (curSheet) {
        curSheet.elements = new Map();
        curSheet.strokes = [];
        curSheet.arrows = [];
        curSheet.camera = { x: 0, y: 0, zoom: 1 };
      }
      canvasInstance.switchSheet(activeSheetId);
      persistWhiteboardNow();
      renderCanvasSheetsBar(canvasInstance.getSheets());
      showToast(`Sheet "${sheetName}" cleared`, 'info');
    }
  });
};

window.assignCanvasNodeSwimlane = (swimlaneName) => {
  if (canvasInstance) {
    canvasInstance.assignSelectedSwimlane(swimlaneName);
    showToast(`Assigned project: ${swimlaneName || 'None'}`, 'info');
  }
};

window.uploadCanvasImage = (event) => {
  const file = event.target?.files?.[0];
  if (!file || !canvasInstance) return;
  const reader = new FileReader();
  reader.onload = (e) => {
    const dataUrl = e.target?.result;
    if (dataUrl) {
      const center = canvasInstance.screenToWorld(canvasInstance.viewport.clientWidth / 2, canvasInstance.viewport.clientHeight / 2);
      canvasInstance.createImageNode(center.x - 140, center.y - 100, dataUrl);
      showToast('Image inserted onto canvas', 'success');
    }
  };
  reader.readAsDataURL(file);
  event.target.value = '';
};

// Canvas Task List Unit Interactive Actions
// Canvas Task List Unit Interactive Actions (AFFiNE 2-Way Live Unified Sync)
window.toggleCanvasTaskListItem = async (listId, itemIdx, checked) => {
  if (!canvasInstance) return;
  const data = canvasInstance.elements.get(listId);
  if (data && data.items && data.items[itemIdx]) {
    data.items[itemIdx].done = checked;
    const itemEl = document.querySelector(`#${listId} .canvas-tasklist-item[data-idx="${itemIdx}"]`);
    if (itemEl) itemEl.classList.toggle('done', checked);
    canvasInstance.notifyUpdate('element:edit', data);

    // Sync with corresponding Workspace Task in allLoadedTasks & database
    const itemTitle = data.items[itemIdx].title;
    const matchingTask = (allLoadedTasks || []).find(t => t.title.toLowerCase() === itemTitle.toLowerCase() && (t.swimlane === data.title || t.swimlane === data.swimlane));
    if (matchingTask) {
      matchingTask.status = checked ? 'done' : 'todo';
      saveCachedTasks(true);
      await fetch(`/api/workspaces/${activeWorkspaceId}/tasks/${matchingTask.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: matchingTask.status })
      }).catch(() => {});
      if (activeView === 'list' || activeView === 'kanban' || isSplitModeActive) {
        renderList();
        renderKanban();
      }
    }
  }
};

window.editCanvasTaskListItem = async (listId, itemIdx, text) => {
  if (!canvasInstance) return;
  const data = canvasInstance.elements.get(listId);
  if (data && data.items && data.items[itemIdx]) {
    const oldTitle = data.items[itemIdx].title;
    data.items[itemIdx].title = text;
    canvasInstance.notifyUpdate('element:edit', data);

    const matchingTask = (allLoadedTasks || []).find(t => t.title.toLowerCase() === oldTitle.toLowerCase());
    if (matchingTask) {
      matchingTask.title = text;
      saveCachedTasks(true);
      await fetch(`/api/workspaces/${activeWorkspaceId}/tasks/${matchingTask.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: text })
      }).catch(() => {});
      renderList();
    }
  }
};

window.deleteCanvasTaskListItem = async (listId, itemIdx) => {
  if (!canvasInstance) return;
  const data = canvasInstance.elements.get(listId);
  if (data && data.items) {
    const removed = data.items.splice(itemIdx, 1)[0];
    const listBody = document.getElementById(`list-body-${listId}`);
    if (listBody) {
      listBody.innerHTML = (data.items || []).map((item, idx) => `
        <div class="canvas-tasklist-item ${item.done ? 'done' : ''}" data-idx="${idx}">
          <input type="checkbox" ${item.done ? 'checked' : ''} onchange="window.toggleCanvasTaskListItem('${escapeHtml(data.id)}', ${idx}, this.checked)">
          <span class="canvas-tasklist-text" contenteditable="true" spellcheck="false" onblur="window.editCanvasTaskListItem('${escapeHtml(data.id)}', ${idx}, this.innerText)">${escapeHtml(item.title)}</span>
          <button class="canvas-item-del-btn" onclick="window.deleteCanvasTaskListItem('${escapeHtml(data.id)}', ${idx})">×</button>
        </div>
      `).join('');
    }
    canvasInstance.notifyUpdate('element:edit', data);

    if (removed) {
      const matchingTask = (allLoadedTasks || []).find(t => t.title.toLowerCase() === removed.title.toLowerCase());
      if (matchingTask) {
        allLoadedTasks = allLoadedTasks.filter(t => t.id !== matchingTask.id);
        activeTasks = activeTasks.filter(t => t.id !== matchingTask.id);
        saveCachedTasks(true);
        await fetch(`/api/workspaces/${activeWorkspaceId}/tasks/${matchingTask.id}`, { method: 'DELETE' }).catch(() => {});
        renderList();
        renderKanban();
      }
    }
  }
};

window.addCanvasTaskListItem = async (listId, title) => {
  if (!title.trim() || !canvasInstance) return;
  const data = canvasInstance.elements.get(listId);
  if (data) {
    if (!data.items) data.items = [];
    const itemTitle = title.trim();
    data.items.push({ title: itemTitle, done: false });
    const listBody = document.getElementById(`list-body-${listId}`);
    if (listBody) {
      const idx = data.items.length - 1;
      const itemEl = document.createElement('div');
      itemEl.className = 'canvas-tasklist-item';
      itemEl.setAttribute('data-idx', `${idx}`);
      itemEl.innerHTML = `
        <input type="checkbox" onchange="window.toggleCanvasTaskListItem('${escapeHtml(data.id)}', ${idx}, this.checked)">
        <span class="canvas-tasklist-text" contenteditable="true" spellcheck="false" onblur="window.editCanvasTaskListItem('${escapeHtml(data.id)}', ${idx}, this.innerText)">${escapeHtml(itemTitle)}</span>
        <button class="canvas-item-del-btn" onclick="window.deleteCanvasTaskListItem('${escapeHtml(data.id)}', ${idx})">×</button>
      `;
      listBody.appendChild(itemEl);
    }
    canvasInstance.notifyUpdate('element:edit', data);

    // Ensure list title is registered as a custom list / swimlane
    const listName = data.title || data.swimlane || 'Whiteboard Tasks';
    if (!customSwimlanes.includes(listName)) {
      customSwimlanes.push(listName);
      localStorage.setItem('pmtool_custom_swimlanes', JSON.stringify(customSwimlanes));
    }

    // Persist as live Workspace Task in Database & state
    try {
      const res = await fetch(`/api/workspaces/${activeWorkspaceId}/tasks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: itemTitle,
          status: 'todo',
          priority: 'low',
          swimlane: listName,
          tags: JSON.stringify(['Whiteboard', listName]),
          metadata: JSON.stringify({ canvasListId: listId })
        }),
      });
      const resData = await res.json();
      if (resData.task) {
        allLoadedTasks.push(resData.task);
        activeTasks.push(resData.task);
        saveCachedTasks(true);
        if (activeView === 'list' || activeView === 'kanban' || isSplitModeActive) {
          renderList();
          renderKanban();
        }
      }
      showToast(`Added task to "${listName}" & synced with Lists table!`, 'success');
    } catch (e) {}
  }
};

window.syncTaskListToWorkspace = async (listId) => {
  if (!canvasInstance) return;
  const data = canvasInstance.elements.get(listId);
  if (!data || !data.items || !data.items.length) {
    showToast('No task items in checklist unit', 'info');
    return;
  }

  const listName = data.title || data.swimlane || 'Whiteboard Tasks';
  if (!customSwimlanes.includes(listName)) {
    customSwimlanes.push(listName);
    localStorage.setItem('pmtool_custom_swimlanes', JSON.stringify(customSwimlanes));
  }

  const uncompleted = data.items.filter(i => !i.done);
  for (const item of data.items) {
    const existing = (allLoadedTasks || []).find(t => t.title.toLowerCase() === item.title.toLowerCase());
    if (!existing) {
      await fetch(`/api/workspaces/${activeWorkspaceId}/tasks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: item.title,
          status: item.done ? 'done' : 'todo',
          priority: 'low',
          swimlane: listName,
          tags: JSON.stringify(['Whiteboard', listName]),
        }),
      });
    }
  }

  showToast(`Synced ${data.items.length} tasks from "${listName}" to Lists table!`, 'success');
  loadTasks();
};

// 2. NAVIGATION & VIEW SWITCHER
function initNavigation() {
  const modeNav = document.querySelector('.header-mode-nav');
  modeNav?.addEventListener('keydown', (event) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    const tabs = Array.from(modeNav.querySelectorAll('.mode-tab'));
    const current = tabs.indexOf(event.target);
    if (current < 0) return;
    event.preventDefault();
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1
      : (current + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
    tabs[next].focus();
    tabs[next].click();
  });
  modeNav?.querySelectorAll('.mode-tab').forEach(tab => {
    tab.tabIndex = tab.classList.contains('active') ? 0 : -1;
  });
  window.switchView = (viewName) => {
    if (viewName === 'timeline') viewName = 'gantt';
    if (isSplitModeActive) {
      window.closeSplitViewMode();
    }
    window.closeMobileSidebar?.();
    if (viewName !== 'meetings' && window.meetingsState?.timerInterval) {
      clearInterval(window.meetingsState.timerInterval);
      window.meetingsState.timerInterval = null;
    }
    const wasAlreadyKanban = (activeView === 'kanban' && viewName === 'kanban');
    window.activeView = activeView = viewName;
    activeListInlineAddGroupId = null;
    document.querySelectorAll('.mode-tab').forEach(t => {
      const isTabActive = t.id === `tab-${viewName}`;
      t.classList.toggle('active', isTabActive);
      t.setAttribute('aria-selected', isTabActive ? 'true' : 'false');
      t.tabIndex = isTabActive ? 0 : -1;
    });
    if (!modeNav?.querySelector('.mode-tab[tabindex="0"]')) {
      const fallbackTab = document.getElementById(viewName === 'docs' ? 'tab-page' : 'tab-kanban');
      if (fallbackTab) fallbackTab.tabIndex = 0;
    }
    document.getElementById(`tab-${viewName}`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    document.querySelectorAll('.sidebar-item').forEach(s => s.classList.remove('active'));
    document.querySelectorAll('.mobile-nav-btn').forEach(b => b.classList.remove('active'));

    document.getElementById(`nav-${viewName}`)?.classList.add('active');
    document.getElementById(`mob-nav-${viewName}`)?.classList.add('active');
    document.querySelectorAll('.sidebar-item, .mobile-nav-btn').forEach(item => {
      if (item.classList.contains('active')) item.setAttribute('aria-current', 'page');
      else item.removeAttribute('aria-current');
    });
    window.syncOnboardingStage?.(viewName);

    const panels = ['kanban', 'list', 'gantt', 'calendar', 'timeline', 'board', 'page', 'docs', 'vision', 'scorecard', 'rocks', 'meetings', 'feedback', 'org', 'mcp', 'blobs', 'topology', 'team', 'howto'];
    panels.forEach(p => {
      const el = document.getElementById(`panel-${p}`);
      if (el) {
        el.classList.toggle('active', p === viewName);
        el.style.display = p === viewName ? 'flex' : 'none';
      }
    });

    if (viewName === 'howto') {
      window.renderHowToView?.();
    }

    if (viewName === 'kanban' && wasAlreadyKanban && activeTagFilters && activeTagFilters.size > 0) {
      activeTagFilters.clear();
      showToast('Filters cleared · Showing all boards', 'info');
    }

    if (['kanban', 'list', 'gantt', 'calendar', 'timeline'].includes(viewName)) {
      if ((allLoadedTasks && allLoadedTasks.length > 0) || lastTasksLoadedAt > 0) {
        applyFiltersAndRender();
      }
      loadTasks({ reason: 'switchView' });
    }
    if (viewName === 'docs') {
      loadDocs();
    }
    if (viewName === 'board') {
      const bDocId = (typeof currentDocId !== 'undefined' && currentDocId) ? currentDocId : 'whiteboard_main';
      if (wsConnection && wsConnection.readyState === WebSocket.OPEN) {
        try {
          wsConnection.send(JSON.stringify({ type: 'space:load-doc', event: 'space:load-doc', data: { docId: bDocId } }));
          wsConnection.send(JSON.stringify({ type: 'space:join-awareness', event: 'space:join-awareness', data: { docId: bDocId } }));
        } catch (e) {}
      }
    }
    if (viewName === 'vision') {
      window.renderVisionView?.();
      window.loadVisionData?.();
    }
    if (viewName === 'scorecard') {
      window.loadScorecardData?.();
    }
    if (viewName === 'rocks') {
      window.renderRocksUI?.();
      window.loadRocksData?.();
    }
    if (viewName === 'meetings') {
      window.loadMeetingsData?.();
    }
    if (viewName === 'calendar') {
      window.loadMeetingsData?.();
      window.renderCalendarEngineUI?.();
    }
    if (viewName === 'feedback') {
      window.loadFeedbackData?.();
      window.renderFeedbackUI?.();
    }
    if (viewName === 'org') {
      window.loadOrgData?.();
      window.renderOrgUI?.();
    }
    if (viewName === 'blobs') {
      loadR2Blobs();
    }

    if (viewName === 'mcp') {
      window.onMcpToolChange?.();
    }
    if (viewName === 'team') {
      window.renderTeamDirectoryView();
    }
    if (viewName === 'board') {
      if (canvasInstance) {
        canvasInstance.renderTransform();
        canvasInstance.renderArrows();
        canvasInstance.updateActionToolbarPosition();
      }
    }
    if (viewName === 'page') {
      const titleInput = document.getElementById('doc-editor-title') || document.getElementById('page-title-input');
      if (titleInput && !titleInput.value) {
        titleInput.value = 'Product Architecture & RFC Spec';
      }
    }
    if (viewName === 'topology') {
      syncTagDictionaryFromTasksAndBoards();
      renderTagTopologyView();
    }
  };

  const syncOnboardingAccessibilityAndLayout = () => {
    const bar = document.getElementById('onboarding-workflow-bar');
    const brandBtn = document.getElementById('header-brand-identity');
    if (brandBtn && bar) {
      const isDismissed = bar.classList.contains('is-dismissed');
      brandBtn.setAttribute('aria-expanded', isDismissed ? 'false' : 'true');
    }
    if (canvasInstance) {
      canvasInstance.updateActionToolbarPosition?.();
      canvasInstance.renderTransform?.();
    }
  };

  window.syncOnboardingStage = (viewName) => {
    const bar = document.getElementById('onboarding-workflow-bar');
    if (!bar) return;
    bar.querySelectorAll('.onboarding-step-card').forEach(card => {
      const views = (card.getAttribute('data-stage-views') || '').split(',');
      const isActive = views.includes(viewName);
      card.classList.toggle('active-stage', isActive);
      if (isActive) {
        card.setAttribute('aria-current', 'step');
      } else {
        card.removeAttribute('aria-current');
      }
    });
  };

  window.dismissOnboardingBar = () => {
    const bar = document.getElementById('onboarding-workflow-bar');
    if (bar) {
      bar.classList.add('is-dismissed');
      try {
        localStorage.setItem('pmtool_onboarding_dismissed_v1', 'true');
      } catch (e) {}
      syncOnboardingAccessibilityAndLayout();
      showToast('Workflow guide hidden · Click VOLLKO in the top bar anytime to reopen', 'info');
    }
  };

  window.toggleOnboardingBar = () => {
    const bar = document.getElementById('onboarding-workflow-bar');
    if (!bar) return;
    const isNowDismissed = bar.classList.toggle('is-dismissed');
    try {
      localStorage.setItem('pmtool_onboarding_dismissed_v1', isNowDismissed ? 'true' : 'false');
    } catch (e) {}
    syncOnboardingAccessibilityAndLayout();
  };

  // Restore onboarding bar state on init
  try {
    if (localStorage.getItem('pmtool_onboarding_dismissed_v1') === 'true') {
      document.getElementById('onboarding-workflow-bar')?.classList.add('is-dismissed');
    }
    syncOnboardingAccessibilityAndLayout();
  } catch (e) {}

  window.selectDockTool = (tool) => {
    document.querySelectorAll('.dock-tool-btn').forEach(btn => btn.classList.remove('active'));
    document.getElementById(`tool-btn-${tool}`)?.classList.add('active');
    if (canvasInstance) canvasInstance.setTool(tool);
  };
}

// 2.1 SIDEBAR RESIZING & ZEN HEADER TOGGLES
let sidebarMode = localStorage.getItem('pmtool_sidebar_mode') || 'expanded'; // 'expanded' | 'icons' | 'hidden'
let isHeaderHidden = localStorage.getItem('pmtool_header_hidden') === 'true';

window.applySidebarMode = (mode) => {
  sidebarMode = mode;
  localStorage.setItem('pmtool_sidebar_mode', mode);
  const sidebar = document.getElementById('app-sidebar');
  const zedTrigger = document.getElementById('zed-sidebar-trigger');

  if (sidebar) {
    sidebar.classList.remove('mode-icons', 'mode-hidden');
    if (mode === 'icons') {
      sidebar.classList.add('mode-icons');
    } else if (mode === 'hidden') {
      sidebar.classList.add('mode-hidden');
    }
  }

  if (zedTrigger) {
    zedTrigger.classList.toggle('visible', mode === 'hidden');
  }

  if (canvasInstance) {
    setTimeout(() => {
      canvasInstance.updateActionToolbarPosition();
      canvasInstance.renderTransform();
    }, 200);
  }
};

window.cycleSidebarDisplayMode = () => {
  if (sidebarMode === 'expanded') {
    window.applySidebarMode('icons');
    showToast('Sidebar: Compact Icons Mode', 'info');
  } else if (sidebarMode === 'icons') {
    window.applySidebarMode('hidden');
    showToast('Sidebar: Fully Hidden (Zed Style)', 'info');
  } else {
    window.applySidebarMode('expanded');
    showToast('Sidebar: Expanded Navigation', 'info');
  }
};

window.toggleSidebarMode = () => {
  if (window.innerWidth <= 768) {
    const sidebar = document.querySelector('.app-sidebar');
    const backdrop = document.getElementById('mobile-sidebar-backdrop');
    if (sidebar) {
      const isOpen = sidebar.classList.toggle('mobile-open');
      if (backdrop) backdrop.classList.toggle('active', isOpen);
    }
    return;
  }
  if (sidebarMode === 'hidden') {
    window.applySidebarMode('expanded');
    showToast('Sidebar: Visible', 'info');
  } else {
    window.applySidebarMode('hidden');
    showToast('Sidebar: Hidden (Zed Style)', 'info');
  }
};

window.closeMobileSidebar = () => {
  const sidebar = document.querySelector('.app-sidebar');
  const backdrop = document.getElementById('mobile-sidebar-backdrop');
  if (sidebar) sidebar.classList.remove('mobile-open');
  if (backdrop) backdrop.classList.remove('active');
};

window.toggleHeaderVisibility = () => {
  isHeaderHidden = !isHeaderHidden;
  localStorage.setItem('pmtool_header_hidden', isHeaderHidden);
  const shell = document.getElementById('app-shell');
  if (shell) {
    shell.classList.toggle('header-hidden', isHeaderHidden);
  }
  showToast(isHeaderHidden ? 'Zen Mode: Top Menu Hidden (Press ⌘\\ to show)' : 'Top Menu Visible', 'info');

  if (canvasInstance) {
    setTimeout(() => {
      canvasInstance.updateActionToolbarPosition();
      canvasInstance.renderTransform();
    }, 200);
  }
};

function initSidebarResizer() {
  const resizer = document.getElementById('sidebar-resizer');
  const sidebar = document.getElementById('app-sidebar');
  if (!resizer || !sidebar) return;

  const savedWidth = localStorage.getItem('pmtool_sidebar_width');
  if (savedWidth) {
    document.documentElement.style.setProperty('--sidebar-width', `${savedWidth}px`);
  }

  // Initial state setup on boot
  window.applySidebarMode(sidebarMode);
  if (isHeaderHidden) {
    document.getElementById('app-shell')?.classList.add('header-hidden');
  }

  let isResizing = false;

  resizer.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    isResizing = true;
    resizer.classList.add('is-resizing');
    resizer.setPointerCapture(e.pointerId);
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    const onPointerMove = (moveEvt) => {
      if (!isResizing) return;
      const newWidth = Math.max(140, Math.min(480, moveEvt.clientX));
      document.documentElement.style.setProperty('--sidebar-width', `${newWidth}px`);
      if (newWidth < 155) {
        if (sidebarMode !== 'icons') window.applySidebarMode('icons');
      } else {
        if (sidebarMode === 'icons') window.applySidebarMode('expanded');
      }
    };

    const onPointerUp = (upEvt) => {
      if (isResizing) {
        isResizing = false;
        resizer.classList.remove('is-resizing');
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
        try { resizer.releasePointerCapture(e.pointerId); } catch (err) {}

        const finalWidth = Math.max(140, Math.min(480, upEvt.clientX));
        localStorage.setItem('pmtool_sidebar_width', finalWidth);
        document.documentElement.style.setProperty('--sidebar-width', `${finalWidth}px`);
        if (canvasInstance) {
          canvasInstance.updateActionToolbarPosition();
          canvasInstance.renderTransform();
        }
      }
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
  });
}

// 3. KEYBOARD SHORTCUTS & COMMAND PALETTE
function initKeyboardShortcuts() {
  window.addEventListener('keydown', (e) => {
    const isInput = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName) || document.activeElement.isContentEditable;

    // Cmd/Ctrl + 1..8 for rapid view switching
    if (e.metaKey || e.ctrlKey) {
      if (e.key === '1') { e.preventDefault(); switchView('kanban'); return; }
      if (e.key === '2') { e.preventDefault(); switchView('gantt'); return; }
      if (e.key === '3') { e.preventDefault(); switchView('list'); return; }
      if (e.key === '4') { e.preventDefault(); switchView('calendar'); return; }
      if (e.key === '5') { e.preventDefault(); switchView('board'); return; }
      if (e.key === '6') { e.preventDefault(); switchView('page'); return; }
      if (e.key === '7') { e.preventDefault(); switchView('topology'); return; }
      if (e.key === '8') { e.preventDefault(); switchView('team'); return; }
      if (e.key === '9') { e.preventDefault(); switchView('howto'); return; }
    }

    // Cmd/Ctrl + K opens command palette
    if ((e.metaKey || e.ctrlKey) && (e.key === 'k' || e.key === 'K')) {
      e.preventDefault();
      toggleCommandPalette();
      return;
    }

    // Cmd/Ctrl + B toggles sidebar
    if ((e.metaKey || e.ctrlKey) && (e.key === 'b' || e.key === 'B')) {
      e.preventDefault();
      window.toggleSidebarMode();
      return;
    }

    // Cmd/Ctrl + \ toggles top header / Zen Mode
    if ((e.metaKey || e.ctrlKey) && (e.key === '\\' || e.key === '|')) {
      e.preventDefault();
      window.toggleHeaderVisibility();
      return;
    }

    // Cmd/Ctrl + D toggles Zed-Style Split View (unless duplicated on Whiteboard)
    if ((e.metaKey || e.ctrlKey) && (e.key === 'd' || e.key === 'D')) {
      const isCanvasActive = activeView === 'board' || document.getElementById('panel-board')?.classList.contains('active');
      if (isCanvasActive && canvasInstance && (canvasInstance.selectedElement || canvasInstance.selectedElements.size > 0)) {
        // Handled by canvas.js duplicateSelected()
        return;
      }
      e.preventDefault();
      window.toggleSplitViewMode();
      return;
    }

    // Alt + D starts/toggles Interactive DEMO Tour
    if (e.altKey && (e.key === 'd' || e.key === 'D' || e.code === 'KeyD')) {
      e.preventDefault();
      if (window.demoTourInstance?.isRunning) {
        window.toggleDemoPlayPause?.();
      } else {
        window.startDemoTour?.();
      }
      return;
    }

    // Cmd/Ctrl + S saves Task Drawer if active
    if ((e.metaKey || e.ctrlKey) && (e.key === 's' || e.key === 'S')) {
      const drawer = document.getElementById('task-drawer-overlay');
      if (drawer && drawer.classList.contains('active')) {
        e.preventDefault();
        window.saveTaskDrawer?.();
        return;
      }
    }

    if (e.key === 'Escape') {
      if (window.demoTourInstance?.isRunning) {
        window.stopDemoTour?.();
        window.restoreFocusTrigger();
        return;
      }

      // 1. Check if any floating popovers inside Task Drawer are open; close them first
      const drawer = document.getElementById('task-drawer-overlay');
      if (drawer && (drawer.classList.contains('active') || drawer.style.display !== 'none')) {
        const timerPop = document.getElementById('drawer-timer-popover');
        const timerCtx = document.getElementById('drawer-timer-context-menu');
        const colorPop = document.getElementById('drawer-color-chooser-popover');
        const docPop = document.getElementById('drawer-link-doc-popover');
        const depPanel = document.getElementById('drawer-dependency-add-panel');

        let closedDrawerChild = false;
        if (timerCtx && timerCtx.style.display !== 'none') {
          timerCtx.style.display = 'none';
          closedDrawerChild = true;
        }
        if (timerPop && timerPop.style.display !== 'none') {
          timerPop.style.display = 'none';
          closedDrawerChild = true;
        }
        if (colorPop && colorPop.style.display !== 'none') {
          colorPop.style.display = 'none';
          closedDrawerChild = true;
        }
        if (docPop && docPop.style.display !== 'none') {
          docPop.style.display = 'none';
          closedDrawerChild = true;
        }
        if (depPanel && depPanel.style.display !== 'none') {
          depPanel.style.display = 'none';
          closedDrawerChild = true;
        }

        if (closedDrawerChild) {
          e.preventDefault();
          return;
        }
      }

      // 2. Dismiss menus, popovers, dropdowns
      window.closeAllContextMenus?.();
      window.closeGroupFilterPopover?.();
      window.closeUserProfileDropdown?.();
      window.closeKanbanColumnsMenu?.();
      window.closeColumnOptionsPopover?.();
      window.closeWhiteboardContextMenu?.();
      window.exitPresentationMode?.();

      const userProfilePop = document.getElementById('user-profile-popover');
      if (userProfilePop) userProfilePop.style.display = 'none';

      const headerGroupDrop = document.getElementById('header-group-dropdown');
      if (headerGroupDrop) headerGroupDrop.style.display = 'none';

      const headerSortDrop = document.getElementById('header-sort-dropdown');
      if (headerSortDrop) headerSortDrop.style.display = 'none';

      document.querySelectorAll('.quick-assignee-menu').forEach(m => m.remove());
      document.getElementById('canvas-templates-popover')?.classList.remove('active');

      if (typeof canvasInstance !== 'undefined' && canvasInstance && (canvasInstance.selectedElement || canvasInstance.selectedElements?.size > 0)) {
        canvasInstance.deselect?.();
      }

      // 3. Modals and drawers
      window.closeCreateSwimlaneModal?.();
      window.closeCreateDocModal?.();
      window.closeCreateTaskModal?.();
      window.closeCalendarDayModal?.();
      window.closeTaskDrawer?.();
      window.closeCommandPalette?.();
      window.closeShortcutsModal?.();
      window.closeTagManagerModal?.();
      window.closeTagTopologyModal?.();
      window.closeCategoryManagerModal?.();
      window.closeWorkspaceManagerModal?.();
      window.closeDocEmbedModal?.();
      window.closeTeamManagementModal?.();
      window.closeAuthModal?.();
      window.closeProfileEditorModal?.();
      window.closeCustomPromptModal?.();
      window.closeCustomConfirmModal?.();
      window.closeSettingsModal?.();
      window.closeCalendarSyncModal?.();
      window.closeCalendarAvailabilityModal?.();
      window.closeOrgDrawer?.();
      window.closeMeetingRecapModal?.();
      window.closeScheduleMeetingModal?.();
      window.closeRocksModal?.();
      window.closeRockAssigneePicker?.();

      // Dynamic view modals removal
      document.getElementById('meeting-recap-modal')?.remove();
      document.getElementById('schedule-meeting-modal')?.remove();
      document.getElementById('fb-bar-modal')?.remove();
      document.getElementById('fb-add-member-modal')?.remove();
      document.getElementById('fb-issue-strike-modal')?.remove();
      document.getElementById('fb-create-survey-modal')?.remove();
      document.getElementById('survey-submit-modal')?.remove();
      document.getElementById('org-add-chart-modal')?.remove();
      document.getElementById('scorecard-modal-backdrop')?.remove();
      document.getElementById('scorecard-import-modal-backdrop')?.remove();
      document.getElementById('vto-edit-cv-modal')?.remove();
      document.getElementById('vto-quick-edit-modal')?.remove();
      document.getElementById('vto-history-modal')?.remove();
      document.querySelectorAll('#modal-add-rock, #modal-rock-detail, #modal-drop-issues, .rocks-modal-overlay').forEach(m => m.remove());

      // Universal dismissal of any active modal overlay
      document.querySelectorAll(
        '.modal-overlay.active, .modal-overlay.open, .meeting-modal-overlay.active, ' +
        '.rocks-modal-overlay.open, .rocks-modal-overlay.active, .vto-modal-overlay.active, ' +
        '.scorecard-modal-backdrop.active, .org-drawer-overlay.active'
      ).forEach(overlay => {
        overlay.classList.remove('active');
        overlay.classList.remove('open');
      });

      // Restore focus to invoking trigger element
      window.restoreFocusTrigger();
      return;
    }

    if (!isInput && activeView !== 'board') {
      if (e.key === 'b' || e.key === 'B') switchView('kanban');
      if (e.key === 'g' || e.key === 'G') switchView('gantt');
      if (e.key === 'l' || e.key === 'L') switchView('list');
      if (e.key === 'm' || e.key === 'M') switchView('calendar');
      if (e.key === 'e' || e.key === 'E') switchView('board');
      if (e.key === 'd' || e.key === 'D') switchView('page');
      if (e.key === 'u' || e.key === 'U') switchView('team');
      if (e.key === 'k' || e.key === 'K') switchView('docs');
      if (e.key === 'v' || e.key === 'V') switchView('vision');
      if (e.key === 's' || e.key === 'S') switchView('scorecard');
      if (e.key === 'r' || e.key === 'R') switchView('rocks');
      if (e.key === 'w' || e.key === 'W') switchView('meetings');
      if (e.key === 'p' || e.key === 'P') switchView('feedback');
      if (e.key === 'o' || e.key === 'O') switchView('org');
      if (e.key === 'h' || e.key === 'H') switchView('howto');
      if (e.key === 'c' || e.key === 'C' || e.key === 'n' || e.key === 'N') quickAddTask('todo');
      if (e.key === '/') {
        e.preventDefault();
        const searchInput = document.getElementById('global-task-search') || document.getElementById('global-search-input') || document.querySelector('.search-input');
        if (searchInput) {
          searchInput.focus();
          searchInput.select?.();
        }
      }
      if (e.key === '?') toggleShortcutsModal();
    }
  });
}

const COMMAND_ACTIONS = [
  { title: 'Toggle Lateral Menu / Sidebar Mode', aliases: 'sidebar menu lateral toggle zed', icon: window.getLineIcon('kanban', 14), action: () => window.cycleSidebarDisplayMode(), kbd: '⌘B' },
  { title: 'Toggle Zen Mode / Top Menu Visibility', aliases: 'zen header top hide menu', icon: window.getLineIcon('eye', 14), action: () => window.toggleHeaderVisibility(), kbd: '⌘\\' },
  { title: 'Switch to Board', aliases: 'board kanban columns swimlanes tasks', icon: window.getLineIcon('kanban', 14), action: () => switchView('kanban'), kbd: 'B' },
  { title: 'Deschide Gantt', aliases: 'timeline gantt chart milestones sprint dependencies', icon: window.getLineIcon('gantt', 14), action: () => switchView('gantt'), kbd: 'G' },
  { title: 'Switch to Lists', aliases: 'lists list table tasks projects clickup vikunja', icon: window.getLineIcon('list', 14), action: () => switchView('list'), kbd: 'L' },
  { title: 'Switch to Calendar', aliases: 'calendar month week day agenda schedule due dates', icon: window.getLineIcon('calendar', 14), action: () => switchView('calendar'), kbd: 'M' },
  { title: 'Switch to Whiteboard', aliases: 'whiteboard canvas edgeless affine sticky mindmap drawing', icon: window.getLineIcon('canvas', 14), action: () => switchView('board'), kbd: 'E' },
  { title: 'Switch to Document', aliases: 'document page doc editor rfc markdown wiki notes', icon: window.getLineIcon('doc', 14), action: () => switchView('page'), kbd: 'D' },
  { title: 'Switch to Tags', aliases: 'tags topology graph mindmap tree categories taxonomy', icon: window.getLineIcon('tree', 14), action: () => switchView('topology'), kbd: 'T' },
  { title: 'Switch to Team & Users', aliases: 'team users directory accounts members workload rbac', icon: window.getLineIcon('kanban', 14), action: () => switchView('team'), kbd: 'U' },
  { title: 'Switch to Docs', aliases: 'docs catalog knowledge base documents library wiki', icon: window.getLineIcon('doc', 14), action: () => switchView('docs'), kbd: 'K' },
  { title: 'Switch to Vision (V/TO)', aliases: 'vision vto traction core values eos business strategy target picture', icon: window.getLineIcon('doc', 14), action: () => switchView('vision'), kbd: 'V' },
  { title: 'Switch to Scorecard', aliases: 'scorecard measurables metrics kpi eos goals weekly trend', icon: window.getLineIcon('kanban', 14), action: () => switchView('scorecard'), kbd: 'S' },
  { title: 'Switch to Rocks', aliases: 'rocks 90-day priorities eos quarterly goals traction milestones', icon: window.getLineIcon('kanban', 14), action: () => switchView('rocks'), kbd: 'R' },
  { title: 'Switch to Meetings (Level 10)', aliases: 'meetings l10 level 10 weekly pulse segue scorecard rocks ids headlines action items to-dos agenda', icon: window.getLineIcon('calendar', 14), action: () => switchView('meetings'), kbd: 'W' },
  { title: 'Switch to People (EOS People Analyzer & Feedback)', aliases: 'people feedback analyzer gwc core values 1on1 pulse surveys', icon: window.getLineIcon('kanban', 14), action: () => switchView('feedback'), kbd: 'P' },
  { title: 'Switch to Accountability Chart (EOS Org-Engine)', aliases: 'org accountability chart seats visionary integrator hierarchy traction', icon: window.getLineIcon('kanban', 14), action: () => switchView('org'), kbd: 'O' },
  { title: 'Calendar: Sync Accounts & Integrations', aliases: 'calendar sync oauth google microsoft mock ical integration', icon: window.getLineIcon('calendar', 14), action: () => { switchView('calendar'); window.openCalendarSyncModal?.(); } },
  { title: 'Calendar: Find Mutual Free/Busy Availability', aliases: 'calendar availability schedule free busy slots meeting intersect', icon: window.getLineIcon('calendar', 14), action: () => { switchView('calendar'); window.openCalendarAvailabilityModal?.(); } },
  { title: 'Calendar: Export RFC 5545 iCal Feed', aliases: 'calendar export ics ical subscription feed', icon: window.getLineIcon('download', 14), action: () => window.exportCalendarIcs?.() },
  { title: 'People: Configure Bar Standards', aliases: 'bar standard configure eos threshold minimum plus minus gwc', icon: window.getLineIcon('kanban', 14), action: () => { switchView('feedback'); window.openConfigureBarModal?.(); } },
  { title: 'People: Add Team Member to Analyzer', aliases: 'add employee member person team people analyzer', icon: window.getLineIcon('plus', 14), action: () => { switchView('feedback'); window.openAddMemberModal?.(); } },
  { title: 'People: Issue EOS Three-Strike', aliases: 'strike issue discipline three strikes warning accountability', icon: window.getLineIcon('flame', 14), action: () => { switchView('feedback'); window.openIssueStrikeModal?.(); } },
  { title: 'People: Create Anonymous Pulse Survey', aliases: 'survey create pulse anonymous k-anonymity questionnaire', icon: window.getLineIcon('plus', 14), action: () => { switchView('feedback'); window.openCreateSurveyModal?.(); } },
  { title: 'Accountability Chart: Add Seat', aliases: 'org seat add create leadership role functional integrator visionary', icon: window.getLineIcon('plus', 14), action: () => { switchView('org'); window.openAddSeatModal?.(); } },
  { title: 'Accountability Chart: Create New Chart Scenario', aliases: 'org chart add new draft scenario sandbox division', icon: window.getLineIcon('plus', 14), action: () => { switchView('org'); window.openAddChartModal?.(); } },
  { title: 'Switch to Files', aliases: 'files r2 object storage blobs attachments uploads', icon: window.getLineIcon('package', 14), action: () => switchView('blobs'), kbd: 'F' },
  { title: 'Switch to How-To & Video Academy', aliases: 'howto how to tutorials academy guides videos demos learning walkthrough help documentation ghid tutoriale video', icon: window.getLineIcon('doc', 14), action: () => switchView('howto'), kbd: 'H' },
  { title: 'Switch to AI Gateway', aliases: 'ai gateway mcp model context protocol llm tool', icon: window.getLineIcon('bot', 14), action: () => switchView('mcp'), kbd: 'A' },
  { title: 'Sign In / Switch User Account', aliases: 'auth login register magic link switch user password', icon: window.getLineIcon('kanban', 14), action: () => window.openAuthModal('login') },
  { title: 'Create New Task', aliases: 'new task add create issue item', icon: window.getLineIcon('plus', 14), action: () => quickAddTask('todo'), kbd: 'C' },
  { title: 'Filter: Show Urgent Only', aliases: 'filter urgent priority high flame', icon: window.getLineIcon('flame', 14), action: () => filterByPriority('urgent') },
  { title: 'Filter: Show All Tasks', aliases: 'filter all reset show everything', icon: window.getLineIcon('zap', 14), action: () => filterByPriority('all') },
  { title: 'Export Workspace Backup (JSON)', aliases: 'export backup json save download workspace', icon: window.getLineIcon('download', 14), action: () => exportWorkspaceData() },
  { title: 'Import List to Whiteboard', aliases: 'import list whiteboard cards arrows dependencies gantt', icon: window.getLineIcon('plus', 14), action: () => openImportListModal() },
  { title: 'Create New Workspace', aliases: 'create workspace new add project space', icon: window.getLineIcon('plus', 14), action: () => createWorkspacePrompt() },
  { title: 'Start Interactive DEMO Tour', aliases: 'demo tour autoplay presentation showcase intro walk through play prezentare tur functionalitati', icon: window.getLineIcon('zap', 14), action: () => window.startDemoTour(), kbd: 'Alt+D' },
];

function initCommandPalette() {
  window.setStickyColor = (color) => {
    if (canvasInstance) canvasInstance.setNoteColor(color);
    showToast(`Sticky note color: ${color}`, 'info');
  };

  window.exportWorkspaceData = async () => {
    const data = {
      workspaceId: activeWorkspaceId,
      exportedAt: new Date().toISOString(),
      tasks: allLoadedTasks,
      whiteboardNodes: canvasInstance ? Array.from(canvasInstance.elements.values()) : [],
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pmtool-workspace-${activeWorkspaceId}-${Date.now()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('Workspace backup exported as JSON!', 'success');
  };

  let currentFilteredCommands = [...COMMAND_ACTIONS];
  let activePaletteIndex = 0;

  window.toggleCommandPalette = () => {
    const el = document.getElementById('command-palette-overlay');
    if (!el) return;
    const isActive = el.classList.toggle('active');
    if (isActive) {
      window.saveFocusTrigger();
      const input = document.getElementById('command-palette-input') || document.getElementById('palette-search-input');
      if (input) {
        input.value = '';
        activePaletteIndex = 0;
        currentFilteredCommands = [...COMMAND_ACTIONS];
        renderPaletteCommands(currentFilteredCommands, activePaletteIndex);
        setTimeout(() => input.focus(), 50);
      }
    } else {
      window.restoreFocusTrigger();
    }
  };

  window.openCommandPaletteWithQuery = (query = '') => {
    const el = document.getElementById('command-palette-overlay');
    if (!el) return;
    window.saveFocusTrigger();
    el.classList.add('active');
    const input = document.getElementById('command-palette-input') || document.getElementById('palette-search-input');
    if (input) {
      input.value = query;
      window.onCommandSearch();
      setTimeout(() => input.focus(), 50);
    }
  };

  window.closeCommandPalette = () => {
    document.getElementById('command-palette-overlay')?.classList.remove('active');
    window.restoreFocusTrigger();
  };

  window.onCommandSearch = () => {
    const input = document.getElementById('command-palette-input') || document.getElementById('palette-search-input');
    const query = input ? input.value.toLowerCase().trim() : '';
    currentFilteredCommands = COMMAND_ACTIONS.filter(c => 
      c.title.toLowerCase().includes(query) || (c.aliases && c.aliases.toLowerCase().includes(query))
    );
    activePaletteIndex = 0;
    renderPaletteCommands(currentFilteredCommands, activePaletteIndex);
  };

  window.toggleShortcutsModal = () => {
    const modal = document.getElementById('shortcuts-modal-overlay');
    if (!modal) return;
    const isActive = modal.classList.toggle('active');
    if (isActive) {
      window.saveFocusTrigger();
    } else {
      window.restoreFocusTrigger();
    }
  };

  window.closeShortcutsModal = () => {
    document.getElementById('shortcuts-modal-overlay')?.classList.remove('active');
    window.restoreFocusTrigger();
  };

  const input = document.getElementById('command-palette-input') || document.getElementById('palette-search-input');
  if (input) {
    input.addEventListener('input', () => window.onCommandSearch());
    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (currentFilteredCommands.length > 0) {
          activePaletteIndex = (activePaletteIndex + 1) % currentFilteredCommands.length;
          renderPaletteCommands(currentFilteredCommands, activePaletteIndex);
        }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (currentFilteredCommands.length > 0) {
          activePaletteIndex = (activePaletteIndex - 1 + currentFilteredCommands.length) % currentFilteredCommands.length;
          renderPaletteCommands(currentFilteredCommands, activePaletteIndex);
        }
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (currentFilteredCommands.length > 0 && currentFilteredCommands[activePaletteIndex]) {
          const selected = currentFilteredCommands[activePaletteIndex];
          window.closeCommandPalette();
          selected.action();
        }
      }
    });
  }
}

function renderPaletteCommands(list, activeIndex = 0) {
  const container = document.getElementById('command-palette-results') || document.getElementById('palette-results-list');
  if (!container) return;
  container.innerHTML = '';
  if (list.length === 0) {
    container.innerHTML = `
      <div style="padding: 16px; text-align: center; color: var(--text-muted); font-size: 12.5px;">
        No commands found for the searched term.
      </div>
    `;
    return;
  }
  list.forEach((cmd, idx) => {
    const row = document.createElement('div');
    row.className = `command-item palette-item ${idx === activeIndex ? 'focused' : ''}`;
    row.innerHTML = `
      <div style="display:flex; align-items:center; gap:8px;">
        <span>${cmd.icon}</span>
        <span>${cmd.title}</span>
      </div>
      ${cmd.kbd ? `<span class="kbd-badge">${cmd.kbd}</span>` : ''}
    `;
    row.onclick = () => {
      window.closeCommandPalette();
      cmd.action();
    };
    container.appendChild(row);
    if (idx === activeIndex) {
      row.scrollIntoView({ block: 'nearest' });
    }
  });
}

// 4. WORKSPACE & REAL-TIME SYNC MANAGEMENT
window.onUserRoleChange = () => {
  const select = document.getElementById('ws-modal-user-role-select') || document.getElementById('user-role-select');
  const val = (select ? select.value : '').trim();
  // Resolve the profile against the real team directory so presence, assignment
  // and audit trails carry a stable backend identity.
  const match = (typeof teamMembers !== 'undefined' ? teamMembers : []).find(m =>
    m.id === val || m.email?.toLowerCase() === val.toLowerCase() || m.name?.toLowerCase() === val.toLowerCase()
  );
  if (match) {
    currentUserId = match.id;
    currentUserName = match.name;
  } else if (val) {
    currentUserName = val;
  }
  showToast(`Active profile: ${currentUserName}`, 'info');
};

let allWorkspaces = [];

// Global Undo / Redo Manager
window.UndoManager = {
  undoStack: [],
  redoStack: [],
  maxStack: 50,

  push(action) {
    // action: { label: string, undo: Function, redo: Function }
    if (!action || typeof action.undo !== 'function') return;
    this.undoStack.push(action);
    if (this.undoStack.length > this.maxStack) this.undoStack.shift();
    this.redoStack = [];
  },

  async undo() {
    if (this.undoStack.length === 0) {
      showToast('Nothing to undo', 'info');
      return;
    }
    const action = this.undoStack.pop();
    try {
      await action.undo();
      this.redoStack.push(action);
      showToast(`Undid: ${action.label || 'Action'}`, 'info');
    } catch (e) {
      console.error('Undo error:', e);
      showToast('Could not undo action', 'warning');
    }
  },

  async redo() {
    if (this.redoStack.length === 0) {
      showToast('Nothing to redo', 'info');
      return;
    }
    const action = this.redoStack.pop();
    try {
      await action.redo();
      this.undoStack.push(action);
      showToast(`Redid: ${action.label || 'Action'}`, 'info');
    } catch (e) {
      console.error('Redo error:', e);
      showToast('Could not redo action', 'warning');
    }
  }
};

// Global Keyboard Shortcut for Undo / Redo
window.addEventListener('keydown', (e) => {
  const activeEl = document.activeElement;
  const isInput = activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA' || activeEl.isContentEditable);
  if (isInput) return; // allow native text undo inside inputs

  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    if (e.shiftKey) {
      window.UndoManager.redo();
    } else {
      window.UndoManager.undo();
    }
  } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
    e.preventDefault();
    window.UndoManager.redo();
  }
});

async function loadWorkspaces() {
  try {
    const res = await fetch('/api/workspaces');
    const data = await res.json();
    const select = document.getElementById('workspace-select');
    if (data.workspaces && data.workspaces.length) {
      allWorkspaces = data.workspaces;
      try {
        localStorage.setItem('pmtool_cached_workspaces', JSON.stringify(data.workspaces));
      } catch (err) {}
      if (!allWorkspaces.some(w => w.id === activeWorkspaceId)) {
        activeWorkspaceId = allWorkspaces[0].id;
        window.activeWorkspaceId = activeWorkspaceId;
        window.currentWorkspaceId = activeWorkspaceId;
        try { localStorage.setItem('pmtool_active_workspace', activeWorkspaceId); } catch (e) {}
        loadTasks();
      }
      if (select) {
        select.innerHTML = '';
        data.workspaces.forEach(ws => {
          const opt = document.createElement('option');
          opt.value = ws.id;
          opt.innerText = ws.name || ws.id;
          select.appendChild(opt);
        });
        select.value = activeWorkspaceId;
      }
      const activeWs = allWorkspaces.find(w => w.id === activeWorkspaceId) || allWorkspaces[0];
      const sidebarWsLabel = document.getElementById('sidebar-current-workspace-name');
      if (sidebarWsLabel) sidebarWsLabel.innerText = activeWs ? (activeWs.name || activeWs.id) : 'Workspace';
    }
  } catch (e) {}
  initWebSocket();
}

window.onWorkspaceChange = (newWsId) => {
  if (!newWsId) return;
  if (newWsId !== activeWorkspaceId) {
    persistWhiteboardNow();
    saveCachedTasks(true);
  }
  activeWorkspaceId = newWsId;
  window.activeWorkspaceId = newWsId;
  window.currentWorkspaceId = newWsId;
  try {
    localStorage.setItem('pmtool_active_workspace', newWsId);
  } catch (e) {}
  const activeWs = allWorkspaces.find(w => w.id === activeWorkspaceId);
  const sidebarWsLabel = document.getElementById('sidebar-current-workspace-name');
  if (sidebarWsLabel) sidebarWsLabel.innerText = activeWs ? (activeWs.name || activeWs.id) : 'Workspace';
  
  // Re-render workspace manager list immediately so the active state badge & styling flips instantaneously
  renderWorkspaceManagerList();

  // Instant target workspace local cache hydration
  try {
    const cachedTasksJson = localStorage.getItem(`pmtool_cached_tasks_${newWsId}`);
    if (cachedTasksJson !== null) {
      const cachedTasks = JSON.parse(cachedTasksJson);
      if (Array.isArray(cachedTasks)) {
        allLoadedTasks = cachedTasks;
        syncCustomSwimlanesFromTasks();
        syncTagDictionaryFromTasksAndBoards();
        applyFiltersAndRender();
      } else {
        allLoadedTasks = [];
        if (activeView === 'kanban') renderKanbanSkeleton();
        else applyFiltersAndRender();
      }
    } else {
      allLoadedTasks = [];
      if (activeView === 'kanban') renderKanbanSkeleton();
      else applyFiltersAndRender();
    }
  } catch (e) {
    allLoadedTasks = [];
    if (activeView === 'kanban') renderKanbanSkeleton();
    else applyFiltersAndRender();
  }

  showToast(`Switched to workspace: ${activeWs ? activeWs.name : newWsId}`, 'info');
  initWebSocket();
  loadTasks();
  loadDocs();
  if (activeView === 'vision') window.loadVisionData?.();
  if (activeView === 'scorecard') window.loadScorecardData?.();
  if (activeView === 'rocks') window.loadRocksData?.();
  if (activeView === 'meetings') window.loadMeetingsData?.();
  if (canvasInstance) {
    if (!restoreWhiteboardFromStorage()) {
      canvasInstance.restoreWhiteboard({ v: 1, activeSheetId: 'sheet_main', sheets: [{
        id: 'sheet_main', name: 'Main Canvas',
        camera: { x: 0, y: 0, zoom: 1 }, elements: [], strokes: [], arrows: [] }] });
      seedDefaultWhiteboard();
      persistWhiteboardNow();
    }
    renderCanvasSheetsBar(canvasInstance.getSheets());
  }
};

window.openWorkspaceManagerModal = (defaultTab = 'workspaces') => {
  switchWsManagerTab(defaultTab);
  renderWorkspaceManagerList();
  const modal = document.getElementById('workspace-manager-modal-overlay');
  if (modal) modal.style.display = 'flex';
};

window.closeWorkspaceManagerModal = () => {
  const modal = document.getElementById('workspace-manager-modal-overlay');
  if (modal) modal.style.display = 'none';
};

window.switchWsManagerTab = (tabName) => {
  const tabs = ['workspaces', 'profile', 'ai', 'storage', 'team', 'backup'];
  tabs.forEach(t => {
    const btn = document.getElementById(`ws-tab-${t}`);
    const sec = document.getElementById(`ws-sec-${t}`);
    if (btn) btn.classList.toggle('active', t === tabName);
    if (sec) sec.style.display = t === tabName ? 'flex' : 'none';
  });
};

function renderWorkspaceManagerList() {
  const listContainer = document.getElementById('modal-workspaces-list');
  const settingsList = document.getElementById('settings-workspaces-list');
  const markup = (allWorkspaces || []).map(ws => {
    const isActive = ws.id === activeWorkspaceId;
    return `
      <div class="team-member-item" style="display:flex; justify-content:space-between; align-items:center; background:${isActive ? 'rgba(245,158,11,0.06)' : 'var(--bg-surface)'}; padding:10px 14px; border-radius:var(--radius-md); border:1px solid ${isActive ? 'var(--brand-amber)' : 'var(--border-subtle)'}; box-shadow:${isActive ? '0 0 12px rgba(245,158,11,0.15)' : 'none'}; transition:all 0.15s ease;">
        <div style="display:flex; align-items:center; gap:10px;">
          <div style="width:28px; height:28px; border-radius:6px; background:${isActive ? 'var(--brand-amber-tint)' : 'var(--bg-surface-elevated)'}; color:${isActive ? 'var(--brand-amber)' : 'var(--text-secondary)'}; display:flex; align-items:center; justify-content:center;">
            ${window.getLineIcon('folder', 13)}
          </div>
          <div>
            <div style="font-weight:700; font-size:13px; color:var(--text-primary);">${ws.name || ws.id}</div>
            <div style="font-size:11px; color:var(--text-muted);">ID: ${ws.id} ${isActive ? '· (Active Workspace)' : ''}</div>
          </div>
        </div>
        <div style="display:flex; align-items:center; gap:6px;">
          ${!isActive ? `<button class="btn-primary" style="padding:4px 12px; font-size:11.5px;" onclick="window.onWorkspaceChange('${ws.id}')">Switch</button>` : `<span class="member-role-badge" style="background:var(--brand-amber-tint); color:var(--brand-amber); border:1px solid var(--brand-amber); font-weight:700; padding:3px 10px; font-size:11px; border-radius:4px; text-transform:uppercase; letter-spacing:0.5px;">ACTIVE</span>`}
          ${allWorkspaces.length > 1 && !isActive ? `<button class="canvas-item-del-btn" onclick="deleteWorkspaceFromManager('${ws.id}')" title="Delete Workspace">×</button>` : ''}
        </div>
      </div>
    `;
  }).join('');

  if (listContainer) listContainer.innerHTML = markup;
  if (settingsList) settingsList.innerHTML = markup;
}

window.submitCreateWorkspaceFromManager = async () => {
  const input = document.getElementById('ws-manager-new-name');
  const name = input?.value?.trim();
  if (!name) return;
  const newId = `ws_${name.toLowerCase().replace(/[^a-z0-9]/g, '_').substring(0, 16)}`;
  try {
    await fetch('/api/workspaces', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: newId, name }),
    });
    showToast(`Workspace "${name}" created!`, 'success');
    if (input) input.value = '';
    activeWorkspaceId = newId;
    window.activeWorkspaceId = newId;
    window.currentWorkspaceId = newId;
    await loadWorkspaces();
    renderWorkspaceManagerList();
  } catch (e) {
    showToast('Failed to create workspace', 'danger');
  }
};

window.deleteWorkspaceFromManager = (wsId) => {
  window.showCustomConfirm({
    title: 'Delete Workspace?',
    desc: `Are you sure you want to delete workspace "${wsId}"? All tasks and documents in this workspace will be removed.`,
    confirmText: 'Delete Workspace',
    onConfirm: async () => {
      try {
        const res = await fetch(`/api/workspaces/${encodeURIComponent(wsId)}`, { method: 'DELETE' });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          showToast(data.error || 'Workspace could not be deleted', 'danger');
          return;
        }
      } catch (e) {
        showToast('Workspace could not be deleted (network error)', 'danger');
        return;
      }
      allWorkspaces = allWorkspaces.filter(w => w.id !== wsId);
      try {
        localStorage.removeItem(`pmtool_cached_tasks_${wsId}`);
        localStorage.removeItem(`pmtool_cached_whiteboard_${wsId}`);
      } catch (e) {}
      if (activeWorkspaceId === wsId && allWorkspaces.length > 0) {
        window.onWorkspaceChange(allWorkspaces[0].id);
      }
      showToast('Workspace deleted', 'success');
      await loadWorkspaces();
      renderWorkspaceManagerList();
    }
  });
};

window.exportActiveWorkspaceJson = () => {
  const exportData = {
    version: '2.4',
    workspaceId: activeWorkspaceId,
    exportedAt: new Date().toISOString(),
    tasks: allLoadedTasks || [],
    docs: activeLoadedDocs || [],
    tags: tagDictionary || [],
    categories: categoryDictionary || []
  };

  const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `pmtool_${activeWorkspaceId}_backup_${new Date().toISOString().split('T')[0]}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('Workspace backup exported successfully!', 'success');
};

window.importWorkspaceJson = (event) => {
  const file = event.target.files?.[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = async (e) => {
    try {
      const data = JSON.parse(e.target.result);
      if (data.tags && Array.isArray(data.tags)) {
        tagDictionary = data.tags;
        saveTagDictionary();
      }
      if (data.categories && Array.isArray(data.categories)) {
        categoryDictionary = data.categories;
        saveCategoryDictionary();
      }
      if (data.tasks && Array.isArray(data.tasks)) {
        let importedCount = 0, skippedCount = 0;
        for (const t of data.tasks) {
          try {
            const r = await fetch(`/api/workspaces/${activeWorkspaceId}/tasks`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(t)
            });
            if (r.ok) importedCount++;
            else skippedCount++;
          } catch (e) { skippedCount++; }
        }
        showToast(
          `Imported ${importedCount} task${importedCount === 1 ? '' : 's'}` +
          (skippedCount ? `, skipped ${skippedCount} (already exist)` : '') + '!',
          importedCount ? 'success' : 'info'
        );
      } else {
        showToast('Workspace data imported successfully!', 'success');
      }
      loadTasks();
      loadDocs();
      closeWorkspaceManagerModal();
    } catch (err) {
      showToast('Failed to parse backup JSON file', 'danger');
    }
  };
  reader.readAsText(file);
};

// Unified Settings & Workspace Modal Engine
window.openSettingsModal = (defaultTab = 'workspaces') => {
  window.openWorkspaceManagerModal(defaultTab);
};

window.closeSettingsModal = () => {
  window.closeWorkspaceManagerModal();
};

window.switchSettingsTab = (tabName) => {
  const tabs = ['workspaces', 'ai', 'storage', 'team', 'tags'];
  tabs.forEach(t => {
    const btn = document.getElementById(`settings-tab-${t}`);
    const sec = document.getElementById(`settings-sec-${t}`);
    if (btn) btn.classList.toggle('active', t === tabName);
    if (sec) sec.style.display = t === tabName ? 'flex' : 'none';
  });

  if (tabName === 'team') {
    const teamContainer = document.getElementById('settings-team-list');
    if (teamContainer) {
      teamContainer.innerHTML = (teamMembers || []).map(m => `
        <div style="display:flex; justify-content:space-between; align-items:center; background:var(--bg-surface); padding:8px 12px; border-radius:var(--radius-md); border:1px solid var(--border-subtle);">
          <div style="display:flex; align-items:center; gap:8px;">
            <div style="width:26px; height:26px; border-radius:50%; background:${m.color}22; color:${m.color}; display:flex; align-items:center; justify-content:center; font-weight:700; font-size:11px;">${m.name.substring(0,2).toUpperCase()}</div>
            <div>
              <div style="font-weight:700; font-size:12.5px;">${m.name}</div>
              <div style="font-size:10.5px; color:var(--text-muted);">${m.email}</div>
            </div>
          </div>
          <span class="member-role-badge">${m.role}</span>
        </div>
      `).join('');
    }
  }
};

window.submitCreateWorkspaceFromSettings = async () => {
  const input = document.getElementById('settings-new-ws-input');
  const name = input?.value?.trim();
  if (!name) return;
  const newId = `ws_${name.toLowerCase().replace(/[^a-z0-9]/g, '_').substring(0, 16)}`;
  try {
    await fetch('/api/workspaces', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: newId, name }),
    });
    showToast(`Workspace "${name}" created!`, 'success');
    if (input) input.value = '';
    activeWorkspaceId = newId;
    window.activeWorkspaceId = newId;
    window.currentWorkspaceId = newId;
    await loadWorkspaces();
    renderWorkspaceManagerList();
  } catch (e) {
    showToast('Failed to create workspace', 'danger');
  }
};

window.createWorkspacePrompt = () => {
  window.openWorkspaceManagerModal();
};

let wsReconnectAttempts = 0;
let wsReconnectTimer = null;

function initWebSocket() {
  if (wsReconnectTimer) {
    clearTimeout(wsReconnectTimer);
    wsReconnectTimer = null;
  }
  if (wsConnection) {
    try {
      wsConnection.onopen = null;
      wsConnection.onmessage = null;
      wsConnection.onclose = null;
      wsConnection.onerror = null;
      wsConnection.close();
    } catch (e) {}
    wsConnection = null;
  }
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const wsUrl = `${protocol}//${window.location.host}/api/ws?workspace=${activeWorkspaceId}&user=${currentUserId}`;

  try {
    const status = document.getElementById('connection-status');
    if (status && wsReconnectAttempts > 0) {
      status.className = 'status-indicator reconnecting';
      status.title = `Reconnecting to real-time isolate (attempt ${wsReconnectAttempts})...`;
    }

    wsConnection = new WebSocket(wsUrl);
    wsConnection.onopen = () => {
      wsReconnectAttempts = 0;
      const st = document.getElementById('connection-status');
      if (st) {
        st.className = 'status-indicator connected';
        st.title = 'Connected to Cloudflare Edge Isolate (0ms sync)';
      }
      const docId = (typeof currentDocId !== 'undefined' && currentDocId) ? currentDocId : 'whiteboard_main';
      try {
        wsConnection.send(JSON.stringify({ type: 'space:load-doc', event: 'space:load-doc', data: { docId } }));
        wsConnection.send(JSON.stringify({ type: 'space:join-awareness', event: 'space:join-awareness', data: { docId } }));
      } catch (e) {}
    };
    wsConnection.onmessage = (e) => {
      try {
        const msg = JSON.parse(e.data);
        handleSyncMessage(msg);
      } catch (err) {}
    };
    wsConnection.onclose = () => {
      const st = document.getElementById('connection-status');
      if (st) {
        st.className = 'status-indicator disconnected';
        st.title = 'Disconnected from real-time sync. Auto-reconnecting...';
      }
      scheduleWsReconnect();
    };
    wsConnection.onerror = () => {
      const st = document.getElementById('connection-status');
      if (st) {
        st.className = 'status-indicator disconnected';
      }
    };
  } catch (e) {
    scheduleWsReconnect();
  }
}

function scheduleWsReconnect() {
  if (wsReconnectTimer) return;
  wsReconnectAttempts++;
  // Exponential backoff: 1s, 1.5s, 2.25s, ... max 30s with random jitter
  const delay = Math.min(30000, Math.round(1000 * Math.pow(1.5, Math.min(wsReconnectAttempts, 8)) + Math.random() * 500));
  wsReconnectTimer = setTimeout(() => {
    wsReconnectTimer = null;
    initWebSocket();
  }, delay);
}

function handleSyncMessage(msg) {
  if (!msg) return;
  const event = msg.event || msg.type;
  if ((event === 'space:broadcast-doc-updates' || event === 'space:doc-update') && msg.data) {
    const rawUpdates = msg.data.updates || (msg.data.update ? [msg.data.update] : []);
    for (const rawUpd of rawUpdates) {
      try {
        const decoded = typeof rawUpd === 'string' ? safeAtob(rawUpd) : rawUpd;
        const parsed = typeof decoded === 'string' ? JSON.parse(decoded) : decoded;
        if (canvasInstance && parsed && parsed.action && parsed.payload) {
          canvasInstance.applyRemoteUpdate(parsed.action, parsed.payload);
        }
      } catch (e) {}
    }
  } else if (event === 'space:broadcast-awareness-update' && msg.data) {
    const { userId, awareness } = msg.data;
    if (canvasInstance && userId) {
      if (awareness && (awareness.x !== undefined || awareness.cursor)) {
        canvasInstance.updatePeerCursor?.(userId, awareness);
      } else {
        canvasInstance.removePeerCursor?.(userId);
      }
    }
  }
}

// 5. TASK REPO & FILTERS
function syncCustomSwimlanesFromTasks() {
  const taskSwimlanes = new Set();
  (allLoadedTasks || []).forEach(t => {
    if (t.swimlane) {
      const clean = t.swimlane.replace(/^[\p{Emoji}\p{Extended_Pictographic}\u200d\uFE0F\s]+/gu, '').trim();
      if (clean) taskSwimlanes.add(clean);
    }
  });

  taskSwimlanes.forEach(s => {
    if (!customSwimlanes.includes(s)) {
      customSwimlanes.push(s);
    }
  });

  // Purge any stale dummy default swimlanes that have 0 tasks and were not created by user
  const dummyDefaults = ['Core Architecture', 'Frontend UI', 'Security & Compliance', 'DevOps & Edge', 'Core Engine & Isolates', 'Rollout ERP & Digitalizare', 'ERP Rollout & Digitalization'];
  customSwimlanes = customSwimlanes.filter(s => {
    const hasTask = (allLoadedTasks || []).some(t => {
      const cleanSw = (t.swimlane || '').replace(/^[\p{Emoji}\p{Extended_Pictographic}\u200d\uFE0F\s]+/gu, '').trim();
      return cleanSw === s;
    });
    if (!hasTask && dummyDefaults.includes(s)) return false;
    return true;
  });

  if (customSwimlanes.length === 0) {
    customSwimlanes = ['General'];
  }
  try {
    localStorage.setItem('pmtool_custom_swimlanes', JSON.stringify(customSwimlanes));
  } catch (e) {}
}

let lastTasksLoadedAt = 0;
let lastTasksLoadedWorkspace = '';
let lastTasksSignature = '';
let inFlightTasksPromise = null;

function computeTasksSignature(tasks) {
  if (!Array.isArray(tasks) || tasks.length === 0) return 'empty';
  return `${tasks.length}:` + tasks.map(t => {
    const tagStr = Array.isArray(t.tags) ? t.tags.join(',') : (t.tags || '');
    const depStr = typeof t.depends_on === 'string' ? t.depends_on : JSON.stringify(t.depends_on || []);
    const subStr = typeof t.subtasks === 'string' ? t.subtasks : JSON.stringify(t.subtasks || []);
    return `${t.id}:${t.updated_at || ''}:${t.status || ''}:${t.priority || ''}:${t.swimlane || ''}:${t.title || ''}:${t.assignee_name || ''}:${t.start_date || ''}:${t.due_date || ''}:${t.color || ''}:${t.color_mode || ''}:${t.position ?? ''}:${depStr}:${subStr}:${tagStr}`;
  }).join('|');
}

async function loadTasks(options = {}) {
  const reqWsId = activeWorkspaceId;
  const isSwitchView = options && options.reason === 'switchView';

  // Fast path: when switching views, if tasks for this workspace were loaded within the last 20s, skip network roundtrip
  if (
    isSwitchView &&
    Array.isArray(allLoadedTasks) &&
    lastTasksLoadedAt > 0 &&
    lastTasksLoadedWorkspace === reqWsId &&
    Date.now() - lastTasksLoadedAt < 20000
  ) {
    return;
  }

  // Deduplicate concurrent in-flight fetches for the same workspace
  if (inFlightTasksPromise && lastTasksLoadedWorkspace === reqWsId && !(options && options.force)) {
    return inFlightTasksPromise;
  }

  lastTasksLoadedWorkspace = reqWsId;
  inFlightTasksPromise = (async () => {
    try {
      const res = await fetch(`/api/workspaces/${reqWsId}/tasks`);
      if (!res.ok) throw new Error(`HTTP ${res.status}: Failed to load tasks`);
      const data = await res.json();
      if (activeWorkspaceId !== reqWsId) return; // Prevent race conditions on rapid workspace switching
      if (data.tasks) {
        const prevSig = lastTasksLoadedAt > 0 ? computeTasksSignature(allLoadedTasks) : null;
        const nextSig = computeTasksSignature(data.tasks);
        allLoadedTasks = data.tasks;
        lastTasksLoadedAt = Date.now();
        lastTasksSignature = nextSig;
        saveCachedTasks(true);
        syncCustomSwimlanesFromTasks();
        syncTagDictionaryFromTasksAndBoards();
        if (!isSwitchView || prevSig === null || nextSig !== prevSig) {
          applyFiltersAndRender();
        }
      }
    } catch (e) {
      console.warn('[Tasks] Failed to load tasks from server:', e);
      const kanban = document.getElementById('panel-kanban');
      if (kanban && (!allLoadedTasks || allLoadedTasks.length === 0)) {
        window.renderErrorState(kanban, {
          error: e,
          message: 'Failed to load tasks from the server. Check your connection.',
          onRetry: () => loadTasks({ force: true })
        });
      }
    } finally {
      inFlightTasksPromise = null;
    }
  })();

  return inFlightTasksPromise;
}
window.reloadTasksFromServer = () => loadTasks({ force: true });

window.filterByPriority = (priority) => {
  activePriorityFilter = priority;
  document.querySelectorAll('#group-filter-popover button[data-priority]').forEach(c => {
    c.classList.toggle('active', c.getAttribute('data-priority') === priority);
  });
  applyFiltersAndRender();
};

window.setAssigneeFilter = (assignee, btnEl) => {
  activeAssigneeFilter = assignee;
  document.querySelectorAll('#popover-assignee-filter-list .filter-pill-btn').forEach(b => {
    b.classList.toggle('active', b.getAttribute('data-assignee') === assignee);
  });
  applyFiltersAndRender();
};

window.setStatusFilter = (status, btnEl) => {
  activeStatusFilter = status;
  document.querySelectorAll('#group-filter-popover button[data-status]').forEach(b => {
    b.classList.toggle('active', b.getAttribute('data-status') === status);
  });
  applyFiltersAndRender();
};

window.toggleTagFilter = (tag) => {
  if (activeTagFilters.has(tag)) {
    activeTagFilters.delete(tag);
  } else {
    activeTagFilters.add(tag);
  }
  applyFiltersAndRender();
};

window.selectAllTagFilters = () => {
  activeTagFilters.clear();
  applyFiltersAndRender();
};

window.clearAllTagFilters = () => {
  activeTagFilters.clear();
  applyFiltersAndRender();
  showToast('Filters cleared · Showing all boards', 'info');
};

window.clearAllFilters = () => {
  window.resetAllFilters();
};

window.resetAllFilters = () => {
  activePriorityFilter = 'all';
  activeAssigneeFilter = 'all';
  activeStatusFilter = 'all';
  activeTagFilters.clear();
  currentGroupBy = 'swimlane';
  currentSecondaryGroupBy = 'none';
  currentSortColumn = '';
  currentSortDirection = 'asc';

  const searchInput = document.getElementById('global-task-search') || document.getElementById('task-search-input');
  if (searchInput) searchInput.value = '';

  const primSelect = document.getElementById('popover-group-by-select');
  if (primSelect) primSelect.value = 'swimlane';
  const secSelect = document.getElementById('popover-secondary-group-by-select');
  if (secSelect) secSelect.value = 'none';
  const sortSelect = document.getElementById('popover-sort-by-select');
  if (sortSelect) sortSelect.value = '';
  const sortDirInd = document.getElementById('popover-sort-dir-indicator');
  if (sortDirInd) sortDirInd.innerText = '▲';
  const grpLabel = document.getElementById('header-group-label');
  if (grpLabel) grpLabel.innerText = 'Group: Swimlanes';
  const sortLabel = document.getElementById('header-sort-label');
  if (sortLabel) sortLabel.innerText = 'Sort: Sequence';

  // Reset UI elements
  document.querySelectorAll('#group-filter-popover .filter-pill-btn').forEach(b => {
    const isAll = b.getAttribute('data-priority') === 'all' || 
                  b.getAttribute('data-assignee') === 'all' || 
                  b.getAttribute('data-status') === 'all';
    b.classList.toggle('active', isAll);
  });

  applyFiltersAndRender();
  showToast('All filters have been reset', 'info');
};

function renderFilterPopoverTags() {
  const container = document.getElementById('popover-tag-filter-list');
  const countBadge = document.getElementById('popover-match-count');
  if (countBadge) {
    countBadge.innerText = `${activeTasks.length} / ${allLoadedTasks.length} tasks`;
  }
  if (!container) return;

  // Collect all unique tags and swimlanes across tasks and dictionary
  const tagCounts = new Map();
  (allLoadedTasks || []).forEach(task => {
    let tags = [];
    try { tags = typeof task.tags === 'string' ? JSON.parse(task.tags) : (task.tags || []); } catch(e) {}
    if (task.swimlane) {
      const cleanSw = task.swimlane.replace(/^[\p{Emoji}\p{Extended_Pictographic}\u200d\uFE0F\s]+/gu, '').trim();
      if (cleanSw) tags.push(cleanSw);
    }
    tags.forEach(t => {
      const clean = (typeof t === 'string' ? t : '').replace(/^[\p{Emoji}\p{Extended_Pictographic}\u200d\uFE0F\s]+/gu, '').trim();
      if (clean) {
        tagCounts.set(clean, (tagCounts.get(clean) || 0) + 1);
      }
    });
  });

  // Also include customSwimlanes
  (customSwimlanes || []).forEach(s => {
    const clean = s.replace(/^[\p{Emoji}\p{Extended_Pictographic}\u200d\uFE0F\s]+/gu, '').trim();
    if (clean && !tagCounts.has(clean)) {
      tagCounts.set(clean, 0);
    }
  });

  const sortedTags = Array.from(tagCounts.keys())
    .filter(tag => (tagCounts.get(tag) || 0) > 0 || activeTagFilters.has(tag))
    .sort((a, b) => (tagCounts.get(b) || 0) - (tagCounts.get(a) || 0));

  if (sortedTags.length === 0) {
    container.innerHTML = '<div style="font-size:11px; color:var(--text-muted); padding:4px;">Niciun tag disponibil</div>';
    return;
  }

  // Render via data-index + delegated listener: tag text never interpolates into
  // inline handlers, so quotes/backslashes in tag names cannot break the popover.
  container.innerHTML = sortedTags.map((tag, idx) => {
    const isSelected = activeTagFilters.has(tag);
    const count = tagCounts.get(tag) || 0;
    const meta = window.getTagMeta ? window.getTagMeta(tag) : null;
    const color = meta ? meta.color : 'var(--brand-amber)';

    return `
      <button type="button" class="filter-tag-pill ${isSelected ? 'active' : ''}"
              data-tag-idx="${idx}"
              style="display:inline-flex; align-items:center; gap:5px; padding:3px 8px; font-size:11px; border-radius:4px; cursor:pointer; background:${isSelected ? 'rgba(245,158,11,0.22)' : 'var(--bg-surface-elevated)'}; border:1px solid ${isSelected ? 'var(--brand-amber)' : 'var(--border-subtle)'}; color:${isSelected ? 'var(--text-primary)' : 'var(--text-secondary)'}; transition:all 0.12s ease;">
        <span style="width:6px; height:6px; border-radius:50%; background:${color};"></span>
        <span style="font-weight:${isSelected ? '700' : '500'};">${escapeHtml(tag)}</span>
        <span style="font-size:9.5px; opacity:0.75;">(${count})</span>
        ${isSelected ? '<span style="font-size:10px; color:var(--brand-amber); font-weight:bold;">✓</span>' : ''}
      </button>
    `;
  }).join('');
  container.querySelectorAll('button[data-tag-idx]').forEach(btn => {
    btn.addEventListener('click', () => {
      const tag = sortedTags[Number(btn.getAttribute('data-tag-idx'))];
      if (tag !== undefined) window.toggleTagFilter(tag);
    });
  });
}

let _groupFilterOutsideClickHandler = null;
let _groupFilterOutsideClickTimer = null;

window.toggleGroupFilterPopover = (e) => {
  if (e) { e.preventDefault(); e.stopPropagation(); }
  const popover = document.getElementById('group-filter-popover');
  if (!popover) return;
  const isVisible = popover.style.display === 'block';
  if (isVisible) {
    window.closeGroupFilterPopover();
  } else {
    // Populate popover selects from current state
    const primSelect = document.getElementById('popover-group-by-select');
    if (primSelect) primSelect.value = currentGroupBy;
    const secSelect = document.getElementById('popover-secondary-group-by-select');
    if (secSelect) secSelect.value = currentSecondaryGroupBy;
    const sortSelect = document.getElementById('popover-sort-by-select');
    if (sortSelect) sortSelect.value = currentSortColumn || '';
    const sortDirInd = document.getElementById('popover-sort-dir-indicator');
    if (sortDirInd) sortDirInd.innerText = currentSortDirection === 'asc' ? '▲' : '▼';
    
    // Update active filter pills
    document.querySelectorAll('#group-filter-popover button[data-priority]').forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-priority') === activePriorityFilter);
    });
    document.querySelectorAll('#popover-assignee-filter-list button[data-assignee]').forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-assignee') === activeAssigneeFilter);
    });
    document.querySelectorAll('#group-filter-popover button[data-status]').forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-status') === activeStatusFilter);
    });

    renderFilterPopoverTags();
    popover.style.display = 'block';
    document.getElementById('btn-group-filter-toggle')?.setAttribute('aria-expanded', 'true');

    if (_groupFilterOutsideClickTimer) clearTimeout(_groupFilterOutsideClickTimer);
    if (_groupFilterOutsideClickHandler) {
      document.removeEventListener('click', _groupFilterOutsideClickHandler);
      _groupFilterOutsideClickHandler = null;
    }

    // Click outside listener
    _groupFilterOutsideClickTimer = setTimeout(() => {
      _groupFilterOutsideClickTimer = null;
      _groupFilterOutsideClickHandler = (evt) => {
        if (!popover.contains(evt.target) && !evt.target.closest('#btn-group-filter-toggle')) {
          window.closeGroupFilterPopover();
        }
      };
      document.addEventListener('click', _groupFilterOutsideClickHandler);
    }, 10);
  }
};

window.closeGroupFilterPopover = () => {
  if (_groupFilterOutsideClickTimer) {
    clearTimeout(_groupFilterOutsideClickTimer);
    _groupFilterOutsideClickTimer = null;
  }
  if (_groupFilterOutsideClickHandler) {
    document.removeEventListener('click', _groupFilterOutsideClickHandler);
    _groupFilterOutsideClickHandler = null;
  }
  const popover = document.getElementById('group-filter-popover');
  if (popover) popover.style.display = 'none';
  document.getElementById('btn-group-filter-toggle')?.setAttribute('aria-expanded', 'false');
};

window.syncGroupFilterState = () => {
  const isFiltered = activePriorityFilter !== 'all' || 
                     activeAssigneeFilter !== 'all' || 
                     activeStatusFilter !== 'all' || 
                     (activeTagFilters && activeTagFilters.size > 0) || 
                     currentGroupBy !== 'swimlane' || 
                     currentSecondaryGroupBy !== 'none' ||
                     Boolean(currentSortColumn);
  const dot = document.getElementById('group-filter-active-dot');
  if (dot) dot.style.display = isFiltered ? 'inline-block' : 'none';

  const filterCount = (activePriorityFilter !== 'all' ? 1 : 0) + 
                      (activeAssigneeFilter !== 'all' ? 1 : 0) + 
                      (activeStatusFilter !== 'all' ? 1 : 0) + 
                      (activeTagFilters ? activeTagFilters.size : 0);

  const label = document.getElementById('group-filter-btn-label');
  if (label) {
    label.innerText = filterCount > 0 ? `Filter (${filterCount})` : 'Filter';
  }
};

let globalSearchDebounceTimer = null;
window.onGlobalTaskSearch = (val) => {
  if (globalSearchDebounceTimer) clearTimeout(globalSearchDebounceTimer);
  if (!val || !String(val).trim()) {
    applyFiltersAndRender();
    return;
  }
  globalSearchDebounceTimer = setTimeout(() => {
    globalSearchDebounceTimer = null;
    applyFiltersAndRender();
  }, 50);
};

window.toggleHeaderGroupDropdown = (e) => {
  if (e) { e.preventDefault(); e.stopPropagation(); }
  const menu = document.getElementById('header-group-dropdown');
  const sortMenu = document.getElementById('header-sort-dropdown');
  if (sortMenu) sortMenu.style.display = 'none';
  if (menu) {
    const isShown = menu.style.display === 'flex';
    menu.style.display = isShown ? 'none' : 'flex';
  }
};

window.toggleHeaderSortDropdown = (e) => {
  if (e) { e.preventDefault(); e.stopPropagation(); }
  const menu = document.getElementById('header-sort-dropdown');
  const grpMenu = document.getElementById('header-group-dropdown');
  if (grpMenu) grpMenu.style.display = 'none';
  if (menu) {
    const isShown = menu.style.display === 'flex';
    menu.style.display = isShown ? 'none' : 'flex';
  }
};

window.setGlobalGrouping = (val) => {
  currentGroupBy = val;
  const labels = {
    swimlane: 'Group: Swimlanes',
    tag_category: 'Group: Category',
    tag_role: 'Group: Role',
    priority: 'Group: Priority',
    status: 'Group: Status',
    assignee: 'Group: Assignee',
    none: 'Group: Flat'
  };
  const labelEl = document.getElementById('header-group-label');
  if (labelEl) labelEl.innerText = labels[val] || 'Group: Flat';
  const menu = document.getElementById('header-group-dropdown');
  if (menu) menu.style.display = 'none';
  const popSelect = document.getElementById('popover-group-by-select');
  if (popSelect) popSelect.value = val;
  window.syncGroupFilterState();
  applyFiltersAndRender();
  showToast(`Grouped view by: ${labels[val] || val}`, 'info');
};

window.setGlobalSort = (colId) => {
  currentSortColumn = colId;
  const labels = {
    due_date: 'Sort: Due Date',
    priority: 'Sort: Priority',
    title: 'Sort: Title',
    created_at: 'Sort: Created',
    assignee_name: 'Sort: Assignee'
  };
  const labelEl = document.getElementById('header-sort-label');
  if (labelEl) labelEl.innerText = colId ? (labels[colId] || `Sort: ${colId}`) : 'Sort: Sequence';
  const popSortSelect = document.getElementById('popover-sort-by-select');
  if (popSortSelect) popSortSelect.value = colId || '';
  const menu = document.getElementById('header-sort-dropdown');
  if (menu) menu.style.display = 'none';
  applyFiltersAndRender();
  showToast(colId ? `Sorted tasks by ${labels[colId] || colId}` : 'Restored manual task order', 'info');
};

window.toggleGlobalSortDirection = () => {
  currentSortDirection = currentSortDirection === 'asc' ? 'desc' : 'asc';
  const arrow = currentSortDirection === 'asc' ? '▲' : '▼';
  const dirBtn = document.getElementById('btn-header-sort-dir');
  if (dirBtn) dirBtn.innerText = arrow;
  const popDirInd = document.getElementById('popover-sort-dir-indicator');
  if (popDirInd) popDirInd.innerText = arrow;
  applyFiltersAndRender();
  showToast(`Sort order: ${currentSortDirection === 'asc' ? 'Ascending (▲)' : 'Descending (▼)'}`, 'info');
};

document.addEventListener('click', (e) => {
  if (!e.target.closest('#btn-header-group-toggle, #header-group-dropdown')) {
    const m = document.getElementById('header-group-dropdown');
    if (m) m.style.display = 'none';
  }
  if (!e.target.closest('#btn-header-sort-toggle, #header-sort-dropdown, #btn-header-sort-dir')) {
    const m = document.getElementById('header-sort-dropdown');
    if (m) m.style.display = 'none';
  }
});

window.onGroupByChange = (val) => {
  window.setGlobalGrouping(val);
};

window.onSecondaryGroupByChange = (val) => {
  currentSecondaryGroupBy = val;
  const popSec = document.getElementById('popover-secondary-group-by-select');
  if (popSec) popSec.value = val;
  window.syncGroupFilterState();
  applyFiltersAndRender();
};

function getFilteredWorkspaceTasks(project = '') {
  const searchInput = document.getElementById('global-task-search') || document.getElementById('task-search-input');
  const searchVal = searchInput ? searchInput.value.toLowerCase().trim() : '';

  const filteredTasks = allLoadedTasks.filter(t => {
    // 1. Priority filter
    const matchesPrio = activePriorityFilter === 'all' || t.priority === activePriorityFilter;

    // 2. Assignee filter
    const matchesAssignee = activeAssigneeFilter === 'all' || 
                            (t.assignee_name && t.assignee_name.toLowerCase().includes(activeAssigneeFilter.toLowerCase()));

    // 3. Status filter
    const taskSt = (t.status || 'todo').toLowerCase().replace('-', '_');
    const filterSt = activeStatusFilter.toLowerCase().replace('-', '_');
    const matchesStatus = activeStatusFilter === 'all' || taskSt === filterSt;

    // 4. Tag / Project filter ("Show only")
    let matchesTags = true;
    if (project) {
      matchesTags = ganttProjectName(t.swimlane) === project;
    } else if (activeTagFilters && activeTagFilters.size > 0) {
      let taskTags = [];
      try { taskTags = typeof t.tags === 'string' ? JSON.parse(t.tags) : (t.tags || []); } catch(e) {}
      if (t.swimlane) {
        const cleanSw = t.swimlane.replace(/^[\p{Emoji}\p{Extended_Pictographic}\u200d\uFE0F\s]+/gu, '').trim();
        if (cleanSw) taskTags.push(cleanSw);
      }
      matchesTags = taskTags.some(tag => {
        const cleanTag = (typeof tag === 'string' ? tag : '').replace(/^[\p{Emoji}\p{Extended_Pictographic}\u200d\uFE0F\s]+/gu, '').trim();
        return activeTagFilters.has(tag) || activeTagFilters.has(cleanTag);
      });
    }

    // 5. Search keyword
    const matchesSearch = !searchVal || 
                          (t.title && t.title.toLowerCase().includes(searchVal)) || 
                          (t.description && t.description.toLowerCase().includes(searchVal));

    return matchesPrio && matchesAssignee && matchesStatus && matchesTags && matchesSearch;
  });

  // 6. Global Sorting across all views
  if (currentSortColumn) {
    filteredTasks.sort((a, b) => {
      let va = a[currentSortColumn];
      let vb = b[currentSortColumn];

      if (currentSortColumn === 'priority') {
        const pOrder = { urgent: 4, high: 3, medium: 2, low: 1 };
        va = pOrder[a.priority] || 0;
        vb = pOrder[b.priority] || 0;
      } else if (currentSortColumn === 'due_date' || currentSortColumn === 'start_date' || currentSortColumn === 'created_at') {
        va = va ? new Date(va).getTime() : (currentSortDirection === 'asc' ? Infinity : -Infinity);
        vb = vb ? new Date(vb).getTime() : (currentSortDirection === 'asc' ? Infinity : -Infinity);
      } else {
        va = (va || '').toString().toLowerCase();
        vb = (vb || '').toString().toLowerCase();
      }

      if (va < vb) return currentSortDirection === 'asc' ? -1 : 1;
      if (va > vb) return currentSortDirection === 'asc' ? 1 : -1;
      return 0;
    });
  }

  return filteredTasks;
}

function applyFiltersAndRender() {
  activeTasks = getFilteredWorkspaceTasks();
  window.activeTasks = activeTasks;
  window.allLoadedTasks = allLoadedTasks;

  const viewsToRender = isSplitModeActive
    ? new Set([splitLeftView, splitRightView])
    : new Set([activeView]);

  if (viewsToRender.has('kanban')) renderKanban();
  if (viewsToRender.has('list')) renderList();
  if (viewsToRender.has('gantt')) renderGantt();
  if (viewsToRender.has('calendar')) renderCalendar();
  if (viewsToRender.has('topology')) renderTagTopologyView();

  window.syncGroupFilterState();
  const gfPopover = document.getElementById('group-filter-popover');
  if (gfPopover && gfPopover.style.display === 'block') {
    renderFilterPopoverTags();
  }
  renderSidebarBoardsList();
}

function renderSidebarBoardsList() {
  const container = document.getElementById('sidebar-dynamic-boards-list');
  if (!container) return;
  container.innerHTML = '';

  // 1. Gather all unique boards from tasks and custom swimlanes
  const allBoardsSet = new Set();
  (allLoadedTasks || []).forEach(t => {
    if (t.swimlane) {
      const clean = t.swimlane.replace(/^[\p{Emoji}\p{Extended_Pictographic}\u200d\uFE0F\s]+/gu, '').trim();
      if (clean) allBoardsSet.add(clean);
    }
  });
  (customSwimlanes || []).forEach(s => {
    const clean = s.replace(/^[\p{Emoji}\p{Extended_Pictographic}\u200d\uFE0F\s]+/gu, '').trim();
    if (clean) allBoardsSet.add(clean);
  });

  const dummyDefaults = ['Core Architecture', 'Frontend UI', 'Security & Compliance', 'DevOps & Edge', 'Core Engine & Isolates', 'Rollout ERP & Digitalizare', 'ERP Rollout & Digitalization'];
  let boards = Array.from(allBoardsSet).filter(b => {
    const taskCount = (allLoadedTasks || []).filter(t => {
      const cleanSw = (t.swimlane || '').replace(/^[\p{Emoji}\p{Extended_Pictographic}\u200d\uFE0F\s]+/gu, '').trim();
      return cleanSw === b;
    }).length;
    if (taskCount === 0 && dummyDefaults.includes(b)) {
      return false; // Skip unused placeholder defaults
    }
    return true;
  });

  if (boards.length === 0) {
    boards = customSwimlanes.length > 0 ? [...customSwimlanes] : ['General'];
  }

  const colors = ['#f59e0b', '#38bdf8', '#10b981', '#c084fc', '#f43f5e', '#ec4899'];

  boards.forEach((b, idx) => {
    const clean = b;
    const color = colors[idx % colors.length];
    const taskCount = (allLoadedTasks || []).filter(t => {
      const cleanSw = (t.swimlane || '').replace(/^[\p{Emoji}\p{Extended_Pictographic}\u200d\uFE0F\s]+/gu, '').trim();
      return cleanSw === clean;
    }).length;

    const isSelected = activeTagFilters && (activeTagFilters.has(clean) || activeTagFilters.has(b));

    const btn = document.createElement('button');
    btn.className = `sidebar-board-item ${isSelected ? 'active' : ''}`;
    btn.title = isSelected ? `Click to clear filter: ${clean}` : `Filter by board: ${clean}`;
    btn.style.display = 'flex';
    btn.style.alignItems = 'center';
    btn.style.justifyContent = 'space-between';
    btn.style.padding = '5px 8px';
    btn.style.borderRadius = 'var(--radius-sm)';
    btn.style.border = isSelected ? '1px solid rgba(245, 158, 11, 0.4)' : '1px solid transparent';
    btn.style.background = isSelected ? 'rgba(245, 158, 11, 0.12)' : 'transparent';
    btn.style.color = isSelected ? 'var(--brand-amber)' : 'var(--text-secondary)';
    btn.style.fontWeight = isSelected ? '600' : 'normal';
    btn.style.fontSize = '11.5px';
    btn.style.cursor = 'pointer';
    btn.style.width = '100%';
    btn.style.transition = 'all 0.15s ease';

    btn.onmouseenter = () => {
      if (!isSelected) {
        btn.style.background = 'var(--bg-surface-hover)';
        btn.style.color = 'var(--text-primary)';
      }
    };
    btn.onmouseleave = () => {
      if (!isSelected) {
        btn.style.background = 'transparent';
        btn.style.color = 'var(--text-secondary)';
      }
    };

    btn.onclick = (e) => {
      e.stopPropagation();
      if (activeTagFilters && (activeTagFilters.has(clean) || activeTagFilters.has(b))) {
        // Toggle OFF
        activeTagFilters.delete(clean);
        activeTagFilters.delete(b);
        showToast('Showing all boards', 'info');
      } else {
        // Select this board
        activeTagFilters.clear();
        activeTagFilters.add(clean);
        showToast(`Board selected: ${clean}`, 'info');
      }
      if (activeView !== 'kanban') {
        switchView('kanban');
      } else {
        applyFiltersAndRender();
      }
    };

    btn.innerHTML = `
      <div style="display:flex; align-items:center; gap:6px; overflow:hidden;">
        <span style="width:6px; height:6px; border-radius:50%; background:${color}; flex-shrink:0; box-shadow:${isSelected ? `0 0 6px ${color}` : 'none'};"></span>
        <span class="item-label" style="white-space:nowrap; text-overflow:ellipsis; overflow:hidden;">${escapeHtml(clean)}</span>
      </div>
      <div style="display:flex; align-items:center; gap:4px; flex-shrink:0;">
        <span class="item-label" style="font-size:9.5px; opacity:0.75; font-family:var(--font-mono);">${taskCount}</span>
        ${isSelected ? '<span style="font-size:10px; font-weight:bold; opacity:0.85; margin-left:2px;" title="Clear filter">✕</span>' : ''}
      </div>
    `;

    container.appendChild(btn);
  });
}

function getTaskGroup(task, groupBy) {
  if (groupBy === 'priority') return task.priority ? task.priority.toUpperCase() : 'MEDIUM';
  if (groupBy === 'status') return task.status ? task.status.toUpperCase().replace('_', ' ') : 'TODO';
  if (groupBy === 'assignee') return task.assignee_name || 'Vlad';
  if (groupBy === 'tag_category') {
    let tags = [];
    try { tags = typeof task.tags === 'string' ? JSON.parse(task.tags) : (task.tags || []); } catch (e) {}
    for (const tag of tags) {
      const meta = window.getTagMeta(tag);
      if (meta && meta.category) {
        const cat = window.getCategoryMeta(meta.category);
        return cat ? cat.label : 'Projects & Initiatives';
      }
    }
    return categoryDictionary[0]?.label || 'Projects & Initiatives';
  }
  if (groupBy === 'tag_role') {
    let tags = [];
    try { tags = typeof task.tags === 'string' ? JSON.parse(task.tags) : (task.tags || []); } catch (e) {}
    for (const tag of tags) {
      const meta = window.getTagMeta(tag);
      if (meta && meta.lead_role) return `${meta.lead_role} (${meta.lead_user || 'Team'})`;
    }
    return 'Lead Architect (Vlad)';
  }
  if (groupBy === 'swimlane') {
    if (task.swimlane) return task.swimlane;
    let tags = [];
    try { tags = typeof task.tags === 'string' ? JSON.parse(task.tags) : (task.tags || []); } catch (e) {}
    for (const tag of tags) {
      if (customSwimlanes.includes(tag)) return tag;
      const meta = window.getTagMeta ? window.getTagMeta(tag) : null;
      if (meta) return meta.label;
    }
    return customSwimlanes[0] || 'General';
  }
  return 'All Tasks';
}

window.openCreateSwimlaneModal = () => {
  const modal = document.getElementById('create-swimlane-modal-overlay');
  const input = document.getElementById('new-swimlane-name-input');
  if (modal) {
    modal.classList.add('active');
    modal.style.display = 'flex';
    if (input) {
      input.value = '';
      setTimeout(() => input.focus(), 50);
    }
  }
};

window.closeCreateSwimlaneModal = () => {
  const modal = document.getElementById('create-swimlane-modal-overlay');
  if (modal) {
    modal.classList.remove('active');
    modal.style.display = 'none';
  }
};

window.setNewSwimlaneName = (name) => {
  const input = document.getElementById('new-swimlane-name-input');
  if (input) {
    input.value = name;
    input.focus();
  }
};

window.submitCreateSwimlaneModal = () => {
  const input = document.getElementById('new-swimlane-name-input');
  const name = input?.value?.trim();
  if (!name) {
    if (input) input.focus();
    return;
  }
  const catSelect = document.getElementById('new-swimlane-category-select');
  const catId = catSelect ? catSelect.value : 'initiative';

  if (!customSwimlanes.includes(name)) {
    customSwimlanes.push(name);
    localStorage.setItem('pmtool_custom_swimlanes', JSON.stringify(customSwimlanes));
  }

  // Also register in tag dictionary if not already present
  if (!tagDictionary.some(t => t.label.toLowerCase() === name.toLowerCase())) {
    const tagId = `tag_${name.toLowerCase().replace(/[^a-z0-9]/g, '_')}_${Date.now()}`;
    const categoryColors = {
      initiative: '#f59e0b',
      change: '#ec4899',
      ai: '#38bdf8',
      governance: '#a855f7',
      client: '#10b981'
    };
    tagDictionary.push({
      id: tagId,
      label: name,
      color: categoryColors[catId] || '#38bdf8',
      category: catId,
      parent_tag_id: null,
      meta_tags: [catId, 'initiative'],
      lead_role: 'Operations Lead',
      lead_user: currentUserName || 'Vlad',
      description: `List / Project: ${name}`
    });
    saveTagDictionary();
  }

  window.closeCreateSwimlaneModal();
  populateSwimlaneSelects();

  currentGroupBy = 'swimlane';
  const sel = document.getElementById('list-group-by-select');
  if (sel) sel.value = 'swimlane';
  const ksel = document.getElementById('kanban-group-by-select');
  if (ksel) ksel.value = 'swimlane';

  applyFiltersAndRender();
  showToast(`New list created: "${name}"`, 'success');

  setTimeout(() => {
    const inlineInput = document.querySelector(`input[data-list-name="${name}"]`);
    if (inlineInput) {
      inlineInput.focus();
      inlineInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, 120);
};

function populateSwimlaneSelects() {
  const select = document.getElementById('new-task-swimlane-select');
  if (!select) return;
  select.innerHTML = '';
  customSwimlanes.forEach(s => {
    const opt = document.createElement('option');
    opt.value = s;
    opt.innerText = s;
    select.appendChild(opt);
  });
}

window.__draggedTaskId = null;
window.__draggedTaskContext = null;

window.setDraggedTask = (e, taskId, sourceView) => {
  window.__draggedTaskId = taskId;
  window.__draggedTaskContext = { taskId, sourceView, timestamp: Date.now() };
  if (e && e.dataTransfer) {
    e.dataTransfer.setData('text/plain', taskId);
    e.dataTransfer.setData('application/json', JSON.stringify({ taskId, sourceView }));
    e.dataTransfer.effectAllowed = 'copyMove';
  }
};

window.getTaskColorStyles = (task) => {
  const color = task.color || '#3b82f6';
  const mode = task.color_mode || 'tint'; // 'tint' | 'solid' | 'stripe'

  if (mode === 'stripe') {
    return {
      color,
      mode,
      bg: 'var(--bg-surface-elevated)',
      borderColor: color,
      boxShadow: 'none',
      inlineCss: `border-color: ${color} !important;`
    };
  } else if (mode === 'solid') {
    return {
      color,
      mode,
      bg: `${color}2e`,
      borderColor: `${color}66`,
      boxShadow: 'none',
      inlineCss: `background: ${color}2e !important; border: 1px solid ${color}66 !important;`
    };
  } else {
    // 'tint' (Default)
    return {
      color,
      mode,
      bg: `${color}18`,
      borderColor: `${color}40`,
      boxShadow: 'none',
      inlineCss: `background: ${color}18 !important; border: 1px solid ${color}40 !important;`
    };
  }
};

// Local YYYY-MM-DD formatter & parser. toISOString() and new Date('YYYY-MM-DD')
// are UTC-based and can shift days across timezones or DST boundaries.
window.parseLocalDate = (dStr) => {
  if (!dStr) return null;
  if (dStr instanceof Date) {
    return new Date(dStr.getFullYear(), dStr.getMonth(), dStr.getDate(), 0, 0, 0, 0);
  }
  const str = String(dStr).trim();
  const m = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) {
    return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 0, 0, 0, 0);
  }
  const parsed = new Date(str);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate(), 0, 0, 0, 0);
};

window.addLocalDays = (d, days) => {
  const dt = window.parseLocalDate(d) || new Date();
  dt.setDate(dt.getDate() + Math.round(Number(days) || 0));
  return dt;
};

window.diffLocalDays = (startD, endD) => {
  const s = window.parseLocalDate(startD);
  const e = window.parseLocalDate(endD);
  if (!s || !e) return 0;
  const utcS = Date.UTC(s.getFullYear(), s.getMonth(), s.getDate());
  const utcE = Date.UTC(e.getFullYear(), e.getMonth(), e.getDate());
  return Math.round((utcE - utcS) / 86400000);
};

window.toLocalDateStr = (d) => {
  const dt = d instanceof Date ? d : (window.parseLocalDate(d) || new Date(d));
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const day = String(dt.getDate()).padStart(2, '0');
  return `${dt.getFullYear()}-${m}-${day}`;
};

// Task scheduling defaults: Always next day relative to creation date, with 1 day allocation (8 hours)
window.getDefaultTaskDates = () => {
  const tomorrow = window.addLocalDays(new Date(), 1);
  const nextDayStr = window.toLocalDateStr ? window.toLocalDateStr(tomorrow) : tomorrow.toISOString().split('T')[0];
  return {
    start_date: nextDayStr,
    due_date: nextDayStr,
    estimate_hours: 8
  };
};

window.normalizeTaskDependencies = (depsRaw) => {
  if (!depsRaw) return [];
  let arr = [];
  try {
    arr = typeof depsRaw === 'string' ? JSON.parse(depsRaw) : depsRaw;
  } catch (e) { arr = []; }
  if (!Array.isArray(arr)) return [];
  const seen = new Set();
  const normalized = [];
  for (const d of arr) {
    const item = typeof d === 'string'
      ? { taskId: d, type: 'FS', strictness: 'hard', lag: 0 }
      : {
          taskId: (d && (d.taskId || d.id)) || '',
          type: d && ['FS', 'SS', 'FF', 'SF'].includes(d.type) ? d.type : 'FS',
          strictness: d && d.strictness === 'soft' ? 'soft' : 'hard',
          lag: Number(d?.lag) || 0
        };
    if (item.taskId && !seen.has(item.taskId)) {
      seen.add(item.taskId);
      normalized.push(item);
    }
  }
  return normalized;
};

// Resolves both explicit `depends_on` records AND Whiteboard lineage tags (`from: ...`, `blocked-by: ...`)
window.getEffectiveTaskDependencies = (task, taskPool = null) => {
  if (!task) return [];
  const deps = window.normalizeTaskDependencies(task.depends_on);
  const seenIds = new Set(deps.map(d => d.taskId));
  const pool = Array.isArray(taskPool) && taskPool.length
    ? taskPool
    : ((allLoadedTasks && allLoadedTasks.length) ? allLoadedTasks : (activeTasks || []));

  let tags = [];
  try {
    tags = typeof task.tags === 'string' ? JSON.parse(task.tags) : (task.tags || []);
  } catch (e) { tags = []; }

  if (Array.isArray(tags) && pool.length) {
    tags.forEach(rawTag => {
      if (typeof rawTag !== 'string') return;
      const match = rawTag.match(/^(from|blocked-by):\s*(.+)$/i);
      if (!match) return;
      const prefix = match[1].toLowerCase();
      const cleanRef = match[2].replace(/\.{3}$/, '').trim().toLowerCase();
      if (!cleanRef || cleanRef.length < 2) return;
      const srcTask = pool.find(t => {
        if (!t || t.id === task.id || !t.title) return false;
        const tTitle = t.title.trim().toLowerCase();
        return tTitle === cleanRef || tTitle.startsWith(cleanRef);
      });
      if (srcTask && !seenIds.has(srcTask.id)) {
        seenIds.add(srcTask.id);
        deps.push({
          taskId: srcTask.id,
          type: 'FS',
          strictness: prefix === 'blocked-by' ? 'hard' : 'soft',
          lag: 0,
          inferredFromTag: true
        });
      }
    });
  }
  return deps.filter(d => d.taskId && d.taskId !== task.id);
};

window.isDependencyViolated = (srcTask, tgtTask, dep) => {
  if (!srcTask || !tgtTask || !dep) return false;
  const srcStart = window.parseLocalDate(srcTask.start_date || srcTask.due_date);
  const srcDue = window.parseLocalDate(srcTask.due_date || srcTask.start_date);
  const tgtStart = window.parseLocalDate(tgtTask.start_date || tgtTask.due_date);
  const tgtDue = window.parseLocalDate(tgtTask.due_date || tgtTask.start_date);
  if (!srcStart || !srcDue || !tgtStart || !tgtDue) return false;

  const lag = Number(dep.lag) || 0;
  const type = dep.type || 'FS';
  if (type === 'FS') {
    const minStart = window.addLocalDays(srcDue, 1 + lag);
    return window.diffLocalDays(minStart, tgtStart) < 0;
  }
  if (type === 'SS') {
    const minStart = window.addLocalDays(srcStart, lag);
    return window.diffLocalDays(minStart, tgtStart) < 0;
  }
  if (type === 'FF') {
    const minDue = window.addLocalDays(srcDue, lag);
    return window.diffLocalDays(minDue, tgtDue) < 0;
  }
  if (type === 'SF') {
    const minDue = window.addLocalDays(srcStart, lag);
    return window.diffLocalDays(minDue, tgtDue) < 0;
  }
  return false;
};

window.cascadePrimaveraSchedule = (changedTaskId, visitedOrDueDate = new Set(), maybeVisited = null) => {
  const visited = (visitedOrDueDate && typeof visitedOrDueDate.has === 'function')
    ? visitedOrDueDate
    : (maybeVisited && typeof maybeVisited.has === 'function' ? maybeVisited : new Set());
  if (!changedTaskId || visited.has(changedTaskId)) return 0;
  visited.add(changedTaskId);

  const pool = (allLoadedTasks && allLoadedTasks.length) ? allLoadedTasks : (activeTasks || []);
  const changedTask = pool.find(t => t.id === changedTaskId) || (activeTasks || []).find(t => t.id === changedTaskId);
  if (changedTask && typeof visitedOrDueDate === 'string' && /^\d{4}-\d{2}-\d{2}/.test(visitedOrDueDate)) {
    changedTask.due_date = visitedOrDueDate;
  }
  if (!changedTask || (!changedTask.due_date && !changedTask.start_date)) return 0;

  const srcStart = window.parseLocalDate(changedTask.start_date || changedTask.due_date);
  const srcDue = window.parseLocalDate(changedTask.due_date || changedTask.start_date);
  if (!srcStart || !srcDue) return 0;

  let shiftedCount = 0;

  pool.forEach(task => {
    if (task.id === changedTaskId) return;
    const deps = window.getEffectiveTaskDependencies(task, pool);
    const matchingDep = deps.find(d => d.taskId === changedTaskId && d.strictness === 'hard');
    if (!matchingDep) return;

    let tgtStart = window.parseLocalDate(task.start_date || task.due_date);
    let tgtDue = window.parseLocalDate(task.due_date || task.start_date);
    const durationDays = (tgtStart && tgtDue) ? Math.max(0, window.diffLocalDays(tgtStart, tgtDue)) : 3;

    let hasShifted = false;
    const lagDays = Number(matchingDep.lag) || 0;

    // FS: Finish-to-Start (target start must be >= source due + 1d + lag)
    if (matchingDep.type === 'FS') {
      const minStart = window.addLocalDays(srcDue, 1 + lagDays);
      if (!tgtStart || window.diffLocalDays(minStart, tgtStart) < 0) {
        tgtStart = minStart;
        tgtDue = window.addLocalDays(tgtStart, durationDays);
        hasShifted = true;
      }
    } else if (matchingDep.type === 'SS') {
      const minStart = window.addLocalDays(srcStart, lagDays);
      if (!tgtStart || window.diffLocalDays(minStart, tgtStart) < 0) {
        tgtStart = minStart;
        tgtDue = window.addLocalDays(tgtStart, durationDays);
        hasShifted = true;
      }
    } else if (matchingDep.type === 'FF') {
      const minDue = window.addLocalDays(srcDue, lagDays);
      if (!tgtDue || window.diffLocalDays(minDue, tgtDue) < 0) {
        tgtDue = minDue;
        tgtStart = window.addLocalDays(tgtDue, -durationDays);
        hasShifted = true;
      }
    } else if (matchingDep.type === 'SF') {
      const minDue = window.addLocalDays(srcStart, lagDays);
      if (!tgtDue || window.diffLocalDays(minDue, tgtDue) < 0) {
        tgtDue = minDue;
        tgtStart = window.addLocalDays(tgtDue, -durationDays);
        hasShifted = true;
      }
    }

    if (hasShifted && tgtStart && tgtDue) {
      const nextStartStr = window.toLocalDateStr(tgtStart);
      const nextDueStr = window.toLocalDateStr(tgtDue);
      task.start_date = nextStartStr;
      task.due_date = nextDueStr;

      const activeCopy = (activeTasks || []).find(t => t.id === task.id);
      if (activeCopy && activeCopy !== task) {
        activeCopy.start_date = nextStartStr;
        activeCopy.due_date = nextDueStr;
      }
      const loadedCopy = (allLoadedTasks || []).find(t => t.id === task.id);
      if (loadedCopy && loadedCopy !== task) {
        loadedCopy.start_date = nextStartStr;
        loadedCopy.due_date = nextDueStr;
      }

      shiftedCount += 1 + (window.cascadePrimaveraSchedule(task.id, visited) || 0);

      fetch(`/api/workspaces/${activeWorkspaceId}/tasks/${task.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ start_date: task.start_date, due_date: task.due_date })
      }).catch(() => {});
    }
  });

  return shiftedCount;
};

let isTouchDraggingCard = false;
let touchDragGhostEl = null;
let touchDragTimer = null;
let currentTouchTargetLane = null;
let cardTouchDragFinished = false;
let touchDragSnapRestore = null;

function attachCardTouchDrag(card, task) {
  let touchStartX = 0;
  let touchStartY = 0;

  card.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1) return;
    const target = e.target;
    // Don't drag if tapping buttons, quick actions, badges, inputs
    if (target.closest('button, a, input, select, textarea, .card-quick-btn, .task-card-quick-actions')) {
      return;
    }

    touchStartX = e.touches[0].clientX;
    touchStartY = e.touches[0].clientY;

    clearTimeout(touchDragTimer);
    touchDragTimer = setTimeout(() => {
      isTouchDraggingCard = true;
      navigator.vibrate?.(25);

      // Suspend scroll-snap on the lane carousel while dragging: mandatory snap
      // eats small programmatic steps and would pin auto-scroll at zero.
      // Stylesheet uses !important, so override with priority and restore after.
      touchDragSnapRestore = null;
      const scroller = card.closest('.swimlane-columns-grid, .kanban-board-grid');
      if (scroller) {
        touchDragSnapRestore = { el: scroller };
        scroller.style.setProperty('scroll-snap-type', 'none', 'important');
      }

      touchDragGhostEl = card.cloneNode(true);
      touchDragGhostEl.className = 'task-card touch-drag-ghost';
      touchDragGhostEl.style.width = `${card.offsetWidth}px`;
      touchDragGhostEl.style.left = `${touchStartX}px`;
      touchDragGhostEl.style.top = `${touchStartY}px`;
      document.body.appendChild(touchDragGhostEl);

      card.classList.add('is-touch-dragging');
    }, 220);
  }, { passive: true });

  card.addEventListener('touchmove', (e) => {
    if (e.touches.length !== 1) return;
    const touchX = e.touches[0].clientX;
    const touchY = e.touches[0].clientY;
    const diffX = Math.abs(touchX - touchStartX);
    const diffY = Math.abs(touchY - touchStartY);

    if (!isTouchDraggingCard) {
      if (diffX > 8 || diffY > 8) {
        clearTimeout(touchDragTimer);
      }
      return;
    }

    if (e.cancelable) e.preventDefault();

    if (touchDragGhostEl) {
      touchDragGhostEl.style.left = `${touchX}px`;
      touchDragGhostEl.style.top = `${touchY}px`;
    }

    // Edge auto-scroll: lanes live in a horizontal carousel on phones, so the
    // finger alone can never reach an off-screen lane. Scroll the carousel (and
    // the lane list under the finger) while held near an edge.
    const hScroller = card.closest('.swimlane-columns-grid, .kanban-board-grid, .kanban-flat-lanes');
    if (hScroller) {
      const sr = hScroller.getBoundingClientRect();
      const edge = 56;
      if (touchX > sr.right - edge) hScroller.scrollLeft += 26;
      else if (touchX < sr.left + edge) hScroller.scrollLeft -= 26;
    }

    const elemUnder = document.elementFromPoint(touchX, touchY);
    const targetLane = elemUnder?.closest('.swimlane-sub-lane, .kanban-lane-card');
    if (targetLane) {
      const list = targetLane.querySelector('.sublane-cards-list, .lane-cards-scrollable');
      if (list) {
        const lr = list.getBoundingClientRect();
        const vEdge = 64;
        if (touchY > lr.bottom - vEdge) list.scrollTop += 22;
        else if (touchY < lr.top + vEdge) list.scrollTop -= 22;
      }
    }

    if (targetLane !== currentTouchTargetLane) {
      document.querySelectorAll('.touch-drag-over').forEach(el => el.classList.remove('touch-drag-over'));
      if (targetLane) {
        targetLane.classList.add('touch-drag-over');
      }
      currentTouchTargetLane = targetLane;
    }
  }, { passive: false });

  const onTouchEndOrCancel = async (e) => {
    clearTimeout(touchDragTimer);
    if (touchDragSnapRestore) {
      try { touchDragSnapRestore.el.style.removeProperty('scroll-snap-type'); } catch (err) {}
      touchDragSnapRestore = null;
    }

    if (isTouchDraggingCard) {
      isTouchDraggingCard = false;
      cardTouchDragFinished = true;
      setTimeout(() => { cardTouchDragFinished = false; }, 350);

      if (touchDragGhostEl) {
        touchDragGhostEl.remove();
        touchDragGhostEl = null;
      }
      card.classList.remove('is-touch-dragging');
      document.querySelectorAll('.touch-drag-over').forEach(el => el.classList.remove('touch-drag-over'));

      const touch = e.changedTouches ? e.changedTouches[0] : null;
      if (touch) {
        const elemUnder = document.elementFromPoint(touch.clientX, touch.clientY);
        const targetLane = elemUnder?.closest('.swimlane-sub-lane, .kanban-lane-card');
        if (targetLane) {
          const laneId = targetLane.getAttribute('data-lane-id');
          const groupTitle = targetLane.getAttribute('data-group-title');

          if (laneId) {
            const patchPayload = { status: laneId };
            if (groupTitle && currentGroupBy === 'swimlane') {
              patchPayload.swimlane = groupTitle;
            }
            try {
              await fetch(`/api/workspaces/${activeWorkspaceId}/tasks/${task.id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(patchPayload)
              });
              const local = (allLoadedTasks || []).find(t => t.id === task.id) || (activeTasks || []).find(t => t.id === task.id);
              if (local) Object.assign(local, patchPayload);
              showToast(`Task moved to ${laneId.toUpperCase()}`, 'success');
              applyFiltersAndRender();
            } catch (err) {
              console.error('Touch drop error:', err);
            }
          }
        }
      }
    }
  };

  card.addEventListener('touchend', onTouchEndOrCancel);
  card.addEventListener('touchcancel', onTouchEndOrCancel);
}

function buildTaskCardElement(task) {
  const card = document.createElement('div');
  const isDone = task.status === 'done';
  card.className = `task-card ${isDone ? 'done' : ''}`;
  card.draggable = true;
  card.tabIndex = 0;
  card.setAttribute('data-task-id', task.id);
  let justDraggedMouse = false;
  card.onclick = (e) => {
    if (justDraggedMouse || cardTouchDragFinished) return;
    if (e.target.closest('.priority-pill, .card-quick-btn, .task-doc-badge, .task-card-title-input, .quick-assignee-chip')) return;
    openTaskDrawer(task);
  };
  card.oncontextmenu = (e) => {
    e.preventDefault();
    e.stopPropagation();
    window.openTaskContextMenu(e, task.id);
  };

  card.onkeydown = (e) => {
    if (e.target.closest('input, textarea, select')) return;
    if (e.key === ']' || (e.shiftKey && e.key === 'ArrowRight')) {
      e.preventDefault();
      window.advanceTaskLane(task.id, 1);
    } else if (e.key === '[' || (e.shiftKey && e.key === 'ArrowLeft')) {
      e.preventDefault();
      window.advanceTaskLane(task.id, -1);
    }
  };

  const colorStyles = window.getTaskColorStyles(task);
  card.style.borderLeft = colorStyles.borderLeft;
  card.style.background = colorStyles.bg;
  card.style.borderColor = colorStyles.borderColor;
  if (colorStyles.boxShadow !== 'none') card.style.boxShadow = colorStyles.boxShadow;

  let tags = [];
  try { tags = typeof task.tags === 'string' ? JSON.parse(task.tags) : (task.tags || []); } catch (e) {}
  const tagsHtml = tags.map(t => {
    const meta = window.getTagMeta(t);
    return `<span class="tag-badge" style="background:${meta.color}20; color:${meta.color}; border:1px solid ${meta.color}45;">${escapeHtml(meta.label)}</span>`;
  }).join('');

  let subtasks = [];
  try { subtasks = typeof task.subtasks === 'string' ? JSON.parse(task.subtasks) : (task.subtasks || []); } catch (e) {}
  const completedSubs = subtasks.filter(s => s.done).length;
  const subtaskBadge = subtasks.length ? `<span style="font-size:10.5px; color:var(--text-muted); display:inline-flex; align-items:center; gap:3px;">${window.getLineIcon('checkSquare', 11)} ${completedSubs}/${subtasks.length}</span>` : '';

  let subtaskProgressBar = '';
  if (subtasks.length > 0) {
    const pct = Math.round((completedSubs / subtasks.length) * 100);
    const scaleFactor = Math.max(0, Math.min(1, pct / 100));
    subtaskProgressBar = `
      <div class="task-card-subtask-bar" title="${completedSubs}/${subtasks.length} subtasks completed (${pct}%)" style="width:100%; height:3px; background:rgba(255,255,255,0.06); border-radius:2px; margin:4px 0 2px; overflow:hidden;">
        <div style="width:100%; height:100%; background:${pct === 100 ? 'var(--accent-green)' : 'var(--brand-amber)'}; transform:scaleX(${scaleFactor}); transform-origin:left; transition:transform 0.2s ease;"></div>
      </div>
    `;
  }

  let dateBadge = '';
  const today = new Date().toISOString().split('T')[0];
  if (task.start_date && task.due_date) {
    dateBadge = `<span class="task-date-pill" style="color:var(--text-muted); font-size:10px; display:inline-flex; align-items:center; gap:3px;">${window.getLineIcon('calendar', 10)} ${escapeHtml(task.start_date.substring(5))} → ${escapeHtml(task.due_date.substring(5))}</span>`;
  } else if (task.due_date) {
    const isToday = task.due_date === today;
    const isOverdue = task.due_date < today && task.status !== 'done';
    let dateLabel = escapeHtml(task.due_date.substring(5));
    let dateStyle = 'color:var(--text-muted);';
    if (isOverdue) {
      dateStyle = 'color:var(--accent-clay); font-weight:700; background:rgba(244,63,94,0.12); padding:1px 5px; border-radius:3px;';
      dateLabel = `Overdue (${task.due_date.substring(5)})`;
    } else if (isToday) {
      dateStyle = 'color:var(--brand-amber); font-weight:700; background:rgba(245,158,11,0.12); padding:1px 5px; border-radius:3px;';
      dateLabel = 'Today';
    }
    dateBadge = `<span class="task-date-pill" style="${dateStyle} font-size:10px; display:inline-flex; align-items:center; gap:3px;">${window.getLineIcon('calendar', 10)} ${dateLabel}</span>`;
  }

  let docBadge = '';
  if (task.doc_id) {
    const d = activeLoadedDocs.find(x => x.id === task.doc_id);
    const docTitle = d ? d.title : 'Doc';
    docBadge = `<a class="task-doc-badge" onclick="event.stopPropagation(); window.openDocById('${escapeHtml(task.doc_id)}')" title="Linked Document: ${escapeHtml(docTitle)}" style="display:inline-flex; align-items:center; gap:3px;">${window.getLineIcon('doc', 10)} ${escapeHtml(docTitle)}</a>`;
  }

  let depBadge = '';
  const deps = window.normalizeTaskDependencies(task.depends_on);
  if (deps.length) {
    const hasHard = deps.some(d => d.strictness === 'hard');
    const typeSummary = deps.length === 1 ? `${deps[0].type}` : `${deps.length} Deps`;
    depBadge = `<span class="task-dep-badge" style="${!hasHard ? 'background:rgba(56,189,248,0.15); color:var(--accent-sky); border-color:rgba(56,189,248,0.3);' : ''}; display:inline-flex; align-items:center; gap:3px;" title="Primavera Dependencies: ${deps.map(d => `${d.type} (${d.strictness})`).join(', ')}">${window.getLineIcon('link', 10)} ${escapeHtml(typeSummary)}</span>`;
  }

  const safePriority = escapeHtml(task.priority || 'low');
  const safeTaskId = escapeHtml(task.id || '');
  const safeTaskTitle = escapeHtml(task.title || 'Untitled Task');
  const safeAssignee = escapeHtml(task.assignee_name || 'Vlad');

  card.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
      <div style="display:flex; align-items:center; gap:4px;">
        <span class="priority-pill priority-${safePriority}" 
              onclick="event.stopPropagation(); window.quickCyclePriority('${safeTaskId}', event)" 
              title="1-Click: Click to cycle priority (${safePriority})">${safePriority}</span>
        ${depBadge}
        ${subtaskBadge}
      </div>
      <div class="task-card-quick-actions" style="display:flex; align-items:center; gap:4px;">
        <button type="button" class="card-quick-btn quick-done-btn" 
                onclick="event.stopPropagation(); window.quickToggleTaskDone('${safeTaskId}', event)" 
                title="${isDone ? 'Mark as Not Done' : 'Mark as Complete'}" 
                aria-label="${isDone ? 'Mark Incomplete' : 'Mark Complete'}"
                style="width:20px; height:20px; border-radius:4px; display:inline-flex; align-items:center; justify-content:center; background:${isDone ? 'rgba(16,185,129,0.25)' : 'rgba(16,185,129,0.1)'}; color:#10b981; border:1px solid ${isDone ? 'rgba(16,185,129,0.6)' : 'rgba(16,185,129,0.25)'}; cursor:pointer; padding:0;">
          ${window.getLineIcon('check', 11)}
        </button>
        <button type="button" class="card-quick-btn quick-del-btn" 
                onclick="event.stopPropagation(); window.quickDeleteTask('${safeTaskId}', event)" 
                title="Delete Task" 
                aria-label="Delete task"
                style="width:20px; height:20px; border-radius:4px; display:inline-flex; align-items:center; justify-content:center; background:rgba(244,63,94,0.1); color:var(--accent-clay); border:1px solid rgba(244,63,94,0.25); cursor:pointer; padding:0;">
          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
        </button>
      </div>
    </div>
    <div class="task-card-title" id="task-title-${safeTaskId}" 
         ondblclick="event.stopPropagation(); window.quickEditTitle('${safeTaskId}', event)" 
         title="Double-click to rename inline">${safeTaskTitle}</div>
    ${subtaskProgressBar}
    ${docBadge ? `<div style="margin:2px 0 4px;">${docBadge}</div>` : ''}
    ${tags.length ? `<div class="tag-list">${tagsHtml}</div>` : ''}
    <div class="task-meta-row">
      <span class="quick-assignee-chip" onclick="event.stopPropagation(); window.openQuickAssigneePopover('${safeTaskId}', event)" style="cursor:pointer; display:inline-flex; align-items:center; gap:4px; padding:1px 4px; border-radius:3px; transition:background 0.1s ease;" title="1-Click: Change assignee">
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>
        <span>${safeAssignee}</span>
      </span>
      ${dateBadge}
    </div>
  `;

  card.ondragstart = (e) => {
    card.classList.add('is-dragging');
    window.setDraggedTask(e, task.id, 'kanban');
  };

  card.ondragover = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
    const rect = card.getBoundingClientRect();
    const midY = rect.top + rect.height / 2;
    if (e.clientY < midY) {
      card.classList.add('drop-target-before');
      card.classList.remove('drop-target-after');
    } else {
      card.classList.add('drop-target-after');
      card.classList.remove('drop-target-before');
    }
  };

  card.ondragleave = () => {
    card.classList.remove('drop-target-before', 'drop-target-after');
  };

  card.ondragend = () => {
    card.classList.remove('is-dragging');
    justDraggedMouse = true;
    setTimeout(() => { justDraggedMouse = false; }, 180);
    document.querySelectorAll('.drag-over-active, .drop-target-before, .drop-target-after').forEach(el => {
      el.classList.remove('drag-over-active', 'drop-target-before', 'drop-target-after');
    });
  };

  attachCardTouchDrag(card, task);
  return card;
}

window.advanceTaskLane = async (taskId, direction) => {
  const lanes = ['todo', 'in_progress', 'in_review', 'done'];
  const task = (allLoadedTasks || []).find(t => t.id === taskId) || (activeTasks || []).find(t => t.id === taskId);
  if (!task) return;
  const currentIdx = lanes.indexOf(task.status || 'todo');
  const nextIdx = Math.max(0, Math.min(lanes.length - 1, currentIdx + direction));
  if (nextIdx !== currentIdx) {
    const nextLane = lanes[nextIdx];
    await updateTaskStatus(taskId, nextLane);
    showToast(`Shifted "${task.title}" → ${nextLane.toUpperCase()}`, 'info');
  }
};

// 1-CLICK POWER USER ACTIONS
window.quickCyclePriority = async (taskId, e) => {
  if (e) { e.preventDefault(); e.stopPropagation(); }
  const task = (allLoadedTasks || []).find(t => t.id === taskId) || (activeTasks || []).find(t => t.id === taskId);
  if (!task) return;

  const priorities = ['low', 'medium', 'high', 'urgent'];
  const curIdx = priorities.indexOf((task.priority || 'low').toLowerCase());
  const nextPriority = priorities[(curIdx + 1) % priorities.length];
  task.priority = nextPriority;

  applyFiltersAndRender();
  showToast(`Priority: ${nextPriority.toUpperCase()}`, 'info');

  try {
    await fetch(`/api/workspaces/${activeWorkspaceId}/tasks/${taskId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ priority: nextPriority })
    });
  } catch (err) {
    console.warn('Failed to update priority:', err);
  }
};

window.quickCycleStatus = async (taskId, e) => {
  if (e) { e.preventDefault(); e.stopPropagation(); }
  const task = (allLoadedTasks || []).find(t => t.id === taskId) || (activeTasks || []).find(t => t.id === taskId);
  if (!task) return;

  const statuses = ['backlog', 'todo', 'in_progress', 'in_review', 'done'];
  const curIdx = statuses.indexOf((task.status || 'todo').toLowerCase());
  const nextStatus = statuses[(curIdx + 1) % statuses.length];
  task.status = nextStatus;

  applyFiltersAndRender();
  showToast(`Status: ${nextStatus.replace('_', ' ').toUpperCase()}`, 'info');
  await updateTaskStatus(taskId, nextStatus);
};

window.quickEditTitle = (taskId, e) => {
  if (e) { e.preventDefault(); e.stopPropagation(); }
  const titleEl = document.getElementById(`task-title-${taskId}`);
  const task = (allLoadedTasks || []).find(t => t.id === taskId) || (activeTasks || []).find(t => t.id === taskId);
  if (!titleEl || !task) return;

  const oldTitle = task.title || '';
  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'task-card-title-input';
  input.value = oldTitle;
  titleEl.innerHTML = '';
  titleEl.appendChild(input);
  input.focus();
  input.select();

  let saved = false;
  const saveChange = async () => {
    if (saved) return;
    saved = true;
    const newTitle = input.value.trim() || oldTitle;
    task.title = newTitle;
    titleEl.innerText = newTitle;

    if (newTitle !== oldTitle) {
      saveCachedTasks(true);
      showToast('Task title updated', 'success');
      try {
        await fetch(`/api/workspaces/${activeWorkspaceId}/tasks/${taskId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title: newTitle })
        });
      } catch (err) {}
    }
  };

  input.onblur = saveChange;
  input.onkeydown = (ke) => {
    if (ke.key === 'Enter') {
      ke.preventDefault();
      saveChange();
    } else if (ke.key === 'Escape') {
      ke.preventDefault();
      saved = true;
      titleEl.innerText = oldTitle;
    }
  };
};

window.openQuickAssigneePopover = (taskId, e) => {
  if (e) { e.preventDefault(); e.stopPropagation(); }
  document.querySelectorAll('.quick-assignee-menu').forEach(m => m.remove());

  const menu = document.createElement('div');
  menu.className = 'quick-assignee-menu';

  const rect = e.currentTarget.getBoundingClientRect();
  menu.style.position = 'fixed';
  menu.style.top = `${rect.bottom + 4}px`;
  menu.style.left = `${Math.min(rect.left, window.innerWidth - 180)}px`;

  menu.innerHTML = teamMembers.map(m => `
    <button class="quick-assignee-item" onclick="window.quickAssignTask('${taskId}', '${m.name.replace(/'/g, "\\'")}', event)">
      <span style="width:18px; height:18px; border-radius:50%; background:${m.color}33; color:${m.color}; display:flex; align-items:center; justify-content:center; font-weight:700; font-size:10px;">${(m.avatar || m.name[0]).toUpperCase()}</span>
      <span style="flex:1; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(m.name)}</span>
    </button>
  `).join('');

  document.body.appendChild(menu);

  const closeMenu = (ce) => {
    if (!menu.contains(ce.target)) {
      menu.remove();
      document.removeEventListener('click', closeMenu);
    }
  };
  setTimeout(() => document.addEventListener('click', closeMenu), 50);
};

window.quickAssignTask = async (taskId, assigneeName, e) => {
  if (e) { e.preventDefault(); e.stopPropagation(); }
  document.querySelectorAll('.quick-assignee-menu').forEach(m => m.remove());

  const task = (allLoadedTasks || []).find(t => t.id === taskId) || (activeTasks || []).find(t => t.id === taskId);
  if (!task) return;

  const member = teamMembers.find(m => m.name === assigneeName);
  task.assignee_name = assigneeName;
  task.assignee_id = member ? member.id : null;
  task.assignee = assigneeName;

  applyFiltersAndRender();
  showToast(`Assigned to ${assigneeName}`, 'success');

  try {
    await fetch(`/api/workspaces/${activeWorkspaceId}/tasks/${taskId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ assignee_name: assigneeName, assignee_id: member?.id })
    });
  } catch (err) {}
};

// INLINE KANBAN TASK CREATOR
window.showInlineTaskInput = (safeGroupId, laneId, groupTitle) => {
  const box = document.getElementById(`inline-input-${safeGroupId}-${laneId}`);
  if (!box) return;
  box.style.display = 'flex';
  const input = box.querySelector('.inline-task-title-input');
  if (input) {
    input.value = '';
    input.focus();
  }
};

window.hideInlineTaskInput = (safeGroupId, laneId) => {
  const box = document.getElementById(`inline-input-${safeGroupId}-${laneId}`);
  if (box) box.style.display = 'none';
};

window.handleInlineTaskKeydown = (e, safeGroupId, laneId, groupTitle) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    window.submitInlineTask(safeGroupId, laneId, groupTitle);
  } else if (e.key === 'Escape') {
    e.preventDefault();
    window.hideInlineTaskInput(safeGroupId, laneId);
  }
};

window.submitInlineTask = async (safeGroupId, laneId, groupTitle) => {
  const box = document.getElementById(`inline-input-${safeGroupId}-${laneId}`);
  if (!box) return;
  const input = box.querySelector('.inline-task-title-input');
  const title = input?.value?.trim();
  if (!title) return;

  const defaultDates = window.getDefaultTaskDates();
  const newTask = {
    title,
    status: laneId || 'todo',
    priority: 'low',
    swimlane: groupTitle || customSwimlanes[0] || 'General',
    workspace_id: activeWorkspaceId,
    assignee_name: currentUserSession.name || 'Vlad',
    start_date: defaultDates.start_date,
    due_date: defaultDates.due_date,
    estimate_hours: defaultDates.estimate_hours
  };

  try {
    const res = await fetch(`/api/workspaces/${activeWorkspaceId}/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newTask)
    });
    if (res.ok) {
      const created = await res.json();
      activeTasks.push(created);
      allLoadedTasks.push(created);
      saveCachedTasks(true);
      applyFiltersAndRender();
      showToast(`Task "${title}" created!`, 'success');
      
      // Re-focus input for fast consecutive task creation
      const refreshedBox = document.getElementById(`inline-input-${safeGroupId}-${laneId}`);
      if (refreshedBox) {
        refreshedBox.style.display = 'flex';
        const refreshedInput = refreshedBox.querySelector('.inline-task-title-input');
        if (refreshedInput) {
          refreshedInput.value = '';
          refreshedInput.focus();
        }
      }
    }
  } catch (err) {
    showToast('Failed to create task', 'error');
  }
};

window.quickToggleTaskDone = async (taskId, e) => {
  if (e) { e.preventDefault(); e.stopPropagation(); }
  const task = (allLoadedTasks || []).find(t => t.id === taskId) || (activeTasks || []).find(t => t.id === taskId);
  if (!task) return;
  const isDone = task.status === 'done';
  const newStatus = isDone ? 'todo' : 'done';
  task.status = newStatus;
  saveCachedTasks(true);
  
  applyFiltersAndRender();
  await updateTaskStatus(taskId, newStatus);
  showToast(isDone ? `Reopened: "${task.title}"` : `Completed: "${task.title}"`, 'success');
};

window.quickDeleteTask = (taskId, e) => {
  if (e) { e.preventDefault(); e.stopPropagation(); }
  const task = (allLoadedTasks || []).find(t => t.id === taskId) || (activeTasks || []).find(t => t.id === taskId);
  if (!task) return;
  const deletedTask = { ...task };
  const title = task.title || 'Task';
  
  activeTasks = activeTasks.filter(t => t.id !== taskId);
  allLoadedTasks = allLoadedTasks.filter(t => t.id !== taskId);
  saveCachedTasks(true);
  applyFiltersAndRender();
  
  let isUndone = false;
  const timer = setTimeout(async () => {
    if (!isUndone) {
      try {
        await fetch(`/api/workspaces/${activeWorkspaceId}/tasks/${taskId}`, { method: 'DELETE' });
      } catch (err) {
        console.error('Delete task error:', err);
      }
    }
  }, 4500);

  showToast(`Deleted "${title}"`, 'info', {
    label: 'Undo',
    onClick: () => {
      isUndone = true;
      clearTimeout(timer);
      allLoadedTasks.push(deletedTask);
      activeTasks.push(deletedTask);
      saveCachedTasks(true);
      applyFiltersAndRender();
      showToast(`Restored "${title}"`, 'success');
    }
  });
};

window.quickAddTaskInLane = (laneId, swimlaneName) => {
  const safeGroupId = (swimlaneName || '').replace(/[^a-zA-Z0-9]/g, '_');
  window.showInlineTaskInput(safeGroupId, laneId, swimlaneName);
};

// 5. KANBAN & TABLE COLUMN MANAGEMENT (ClickUp & AFFiNE Standard)
let tableColumns = [
  { id: 'title', label: 'Task Title', width: 'auto', visible: true },
  { id: 'priority', label: 'Priority', width: '100px', visible: true },
  { id: 'status', label: 'Status', width: '110px', visible: true },
  { id: 'timeframe', label: 'Timeframe', width: '140px', visible: true },
  { id: 'assignee', label: 'Assignee', width: '110px', visible: true },
  { id: 'estimate', label: 'Estimate', width: '90px', visible: false },
  { id: 'tags', label: 'Tags', width: '120px', visible: false },
];
try {
  const savedCols = localStorage.getItem('pmtool_table_columns');
  if (savedCols) {
    const parsed = JSON.parse(savedCols);
    if (Array.isArray(parsed) && parsed.length > 0) {
      const defsById = new Map(tableColumns.map(d => [d.id, d]));
      const merged = [];
      // Saved order wins (preserves user reordering); unknown ids kept as-is
      parsed.forEach(c => {
        if (!c || !c.id) return;
        const def = defsById.get(c.id);
        merged.push(def ? { ...def, ...c } : c);
      });
      // Append new defaults introduced by later app versions
      tableColumns.forEach(def => {
        if (!merged.some(m => m.id === def.id)) merged.push(def);
      });
      tableColumns = merged;
    }
  }
} catch (e) {}
function saveTableColumns() {
  try {
    localStorage.setItem('pmtool_table_columns', JSON.stringify(tableColumns));
  } catch (e) {}
}

const defaultKanbanLanes = [
  { id: 'backlog', name: 'Backlog', color: '#64748b', visible: true, collapsed: false },
  { id: 'todo', name: 'Todo', color: '#38bdf8', visible: true, collapsed: false },
  { id: 'in_progress', name: 'In Progress', color: '#f59e0b', visible: true, collapsed: false },
  { id: 'in_review', name: 'In Review', color: '#c084fc', visible: true, collapsed: false },
  { id: 'done', name: 'Done', color: '#10b981', visible: true, collapsed: false }
];

let kanbanLanes = defaultKanbanLanes;
try {
  const savedLanes = localStorage.getItem('pmtool_kanban_lanes');
  if (savedLanes) {
    const parsed = JSON.parse(savedLanes);
    if (Array.isArray(parsed) && parsed.length > 0) kanbanLanes = parsed;
  }
} catch (e) {}
window.kanbanLanes = kanbanLanes;

function saveKanbanLanes() {
  try {
    localStorage.setItem('pmtool_kanban_lanes', JSON.stringify(kanbanLanes));
    window.kanbanLanes = kanbanLanes;
  } catch (e) {}
}
window.saveKanbanLanes = saveKanbanLanes;
window.setKanbanLanes = (lanes) => {
  kanbanLanes = lanes;
  saveKanbanLanes();
  if (typeof renderKanban === 'function') renderKanban();
  if (typeof renderKanbanColumnsDropdown === 'function') renderKanbanColumnsDropdown();
};
window.removeKanbanLane = (laneId) => {
  kanbanLanes = kanbanLanes.filter(l => l.id !== laneId);
  saveKanbanLanes();
  if (typeof renderKanban === 'function') renderKanban();
  if (typeof renderKanbanColumnsDropdown === 'function') renderKanbanColumnsDropdown();
};

let draggedColumnId = null;
let activeColumnMenuContext = null;
let currentSortColumn = null;
let currentSortDirection = 'asc';

// Kanban Columns Visibility Dropdown
window.toggleKanbanColumnsMenu = (e) => {
  if (e && e.stopPropagation) e.stopPropagation();
  const dropdown = document.getElementById('kanban-columns-dropdown');
  if (!dropdown) return;
  if (dropdown.classList.contains('active')) {
    dropdown.classList.remove('active');
    return;
  }
  const target = (e && e.target && e.target.getBoundingClientRect) ? e.target : document.getElementById('btn-kanban-columns-menu');
  const rect = target ? target.getBoundingClientRect() : { left: 100, bottom: 50 };
  dropdown.style.left = `${Math.min(window.innerWidth - 250, Math.max(10, rect.left))}px`;
  dropdown.style.top = `${rect.bottom + 6}px`;
  renderKanbanColumnsDropdown();
  dropdown.classList.add('active');
};
window.openKanbanColumnsMenu = window.toggleKanbanColumnsMenu;

window.closeKanbanColumnsMenu = () => {
  document.getElementById('kanban-columns-dropdown')?.classList.remove('active');
};

function renderKanbanColumnsDropdown() {
  const list = document.getElementById('kanban-columns-checkbox-list');
  if (!list) return;
  list.innerHTML = kanbanLanes.map(l => `
    <div class="kanban-col-toggle-item" style="display:flex; align-items:center; justify-content:space-between; padding:5px 8px; border-radius:var(--radius-sm); margin-bottom:3px; background:var(--bg-surface); border:1px solid var(--border-subtle);">
      <div style="display:flex; align-items:center; gap:8px; flex:1; min-width:0;">
        <span style="display:inline-block; width:9px; height:9px; border-radius:50%; background:${l.color || '#3b82f6'}; flex-shrink:0;"></span>
        <span style="font-weight:600; font-size:11.5px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${l.name}</span>
      </div>
      <div style="display:flex; align-items:center; gap:4px;">
        <button class="btn-icon-subtle" onclick="window.editKanbanColumnPrompt('${l.id}')" title="Rename or Edit Column" style="padding:2px 5px; font-size:11px; color:var(--text-secondary);">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>
        </button>
        <button class="btn-icon-subtle" onclick="window.deleteKanbanColumnDirect('${l.id}')" title="Delete Column" style="padding:2px 5px; font-size:11px; color:var(--status-danger);">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
        </button>
        <input type="checkbox" ${l.visible !== false ? 'checked' : ''} onchange="window.toggleKanbanLaneVisibility('${l.id}', this.checked)" title="Toggle Visibility" style="cursor:pointer; margin-left:2px;">
      </div>
    </div>
  `).join('');
}

window.editKanbanColumnPrompt = (laneId) => {
  const lane = kanbanLanes.find(l => l.id === laneId);
  if (!lane) return;
  window.showCustomPrompt({
    title: 'Edit Column',
    desc: `Rename status column "${lane.name}":`,
    value: lane.name,
    confirmText: 'Save Changes',
    onConfirm: (newName) => {
      if (!newName.trim()) return;
      lane.name = newName.trim();
      saveKanbanLanes();
      renderKanban();
      renderKanbanColumnsDropdown();
      showToast(`Column updated to "${lane.name}"`, 'success');
    }
  });
};

window.deleteKanbanColumnDirect = (laneId) => {
  if (kanbanLanes.length <= 1) {
    showToast('Cannot delete the last remaining column', 'warning');
    return;
  }
  const lane = kanbanLanes.find(l => l.id === laneId);
  if (!lane) return;

  const tasksInLane = (allLoadedTasks || []).filter(t => t.status === laneId);
  const countMsg = tasksInLane.length > 0 ? ` (${tasksInLane.length} tasks will be moved to Backlog)` : '';

  window.showCustomConfirm({
    title: 'Delete Kanban Column',
    desc: `Are you sure you want to remove column "${lane.name}"?${countMsg}`,
    confirmText: 'Delete Column',
    danger: true,
    onConfirm: async () => {
      const fallbackLane = kanbanLanes.find(l => l.id !== laneId)?.id || 'backlog';
      for (const t of tasksInLane) {
        t.status = fallbackLane;
        await fetch(`/api/workspaces/${activeWorkspaceId}/tasks/${t.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: fallbackLane })
        }).catch(() => {});
      }
      kanbanLanes = kanbanLanes.filter(l => l.id !== laneId);
      saveKanbanLanes();
      renderKanban();
      renderKanbanColumnsDropdown();
      showToast(`Column "${lane.name}" deleted`, 'info');
    }
  });
};

document.addEventListener('click', (e) => {
  if (!e.target.closest('#kanban-columns-dropdown') && !e.target.closest('#btn-kanban-columns-menu')) {
    window.closeKanbanColumnsMenu();
  }
  if (!e.target.closest('#column-options-popover') && !e.target.closest('.th-menu-btn')) {
    window.closeColumnOptionsPopover();
  }
  if (!e.target.closest('#whiteboard-context-menu')) {
    window.closeWhiteboardContextMenu();
  }
  if (!e.target.closest('#universal-task-context-menu')) {
    window.closeTaskContextMenu();
  }
  if (!e.target.closest('#universal-view-context-menu')) {
    window.closeViewContextMenu();
  }
});

let _windowResizeTimer = null;
window.addEventListener('resize', () => {
  if (canvasInstance) {
    canvasInstance.updateActionToolbarPosition();
    canvasInstance.renderTransform();
  }
  if (_windowResizeTimer) clearTimeout(_windowResizeTimer);
  _windowResizeTimer = setTimeout(() => {
    if (activeView === 'kanban') renderKanban();
    if (activeView === 'gantt') renderGantt();
  }, 100);
});

window.toggleKanbanLaneVisibility = (laneId, isVisible) => {
  const lane = kanbanLanes.find(l => l.id === laneId);
  if (!lane) return;
  lane.visible = isVisible;
  saveKanbanLanes();
  renderKanban();
  renderKanbanColumnsDropdown();
  showToast(`Kanban column "${lane.name}" ${isVisible ? 'visible' : 'hidden'}`, 'info');
};

window.toggleKanbanLaneCollapse = (laneId) => {
  const lane = kanbanLanes.find(l => l.id === laneId);
  if (!lane) return;
  lane.collapsed = !lane.collapsed;
  saveKanbanLanes();
  renderKanban();
};

window.showAllKanbanColumns = () => {
  kanbanLanes.forEach(l => {
    l.visible = true;
    l.collapsed = false;
  });
  saveKanbanLanes();
  renderKanban();
  renderKanbanColumnsDropdown();
  showToast('All Kanban columns restored', 'success');
};

window.hideDoneKanbanColumn = () => {
  window.toggleKanbanLaneVisibility('done', false);
};

window.openColumnOptionsMenu = (e, type, colId) => {
  e.stopPropagation();
  e.preventDefault();
  activeColumnMenuContext = { type, colId };
  const popover = document.getElementById('column-options-popover');
  const titleEl = document.getElementById('col-popover-title');
  if (!popover) return;

  let colName = colId;
  if (type === 'table') {
    const col = tableColumns.find(c => c.id === colId);
    if (col) colName = col.label;
  } else if (type === 'kanban') {
    const lane = kanbanLanes.find(l => l.id === colId);
    if (lane) colName = lane.name;
  }

  if (titleEl) titleEl.innerText = `Column: ${colName}`;

  const rect = e.target.getBoundingClientRect();
  popover.style.left = `${Math.min(window.innerWidth - 210, Math.max(10, rect.left))}px`;
  popover.style.top = `${rect.bottom + 6}px`;
  popover.classList.add('active');
};

window.closeColumnOptionsPopover = () => {
  document.getElementById('column-options-popover')?.classList.remove('active');
  activeColumnMenuContext = null;
};

window.renameCurrentColumn = () => {
  if (!activeColumnMenuContext) return;
  const { type, colId } = activeColumnMenuContext;
  window.closeColumnOptionsPopover();

  if (type === 'table') {
    const col = tableColumns.find(c => c.id === colId);
    if (!col) return;
    window.showCustomPrompt({
      title: 'Rename Table Column',
      desc: 'Enter custom column display name:',
      value: col.label,
      confirmText: 'Rename',
      onConfirm: (newName) => {
        col.label = newName;
        saveTableColumns();
        renderList();
        showToast(`Column renamed to "${newName}"`, 'success');
      }
    });
  } else if (type === 'kanban') {
    const lane = kanbanLanes.find(l => l.id === colId);
    if (!lane) return;
    window.showCustomPrompt({
      title: 'Rename Kanban Column',
      desc: 'Enter status column name:',
      value: lane.name,
      confirmText: 'Rename',
      onConfirm: (newName) => {
        lane.name = newName;
        saveKanbanLanes();
        renderKanban();
        showToast(`Status column renamed to "${newName}"`, 'success');
      }
    });
  }
};

window.sortCurrentColumn = (dir) => {
  if (!activeColumnMenuContext) return;
  const { colId } = activeColumnMenuContext;
  window.closeColumnOptionsPopover();
  currentSortDirection = dir;
  const dirBtn = document.getElementById('btn-header-sort-dir');
  if (dirBtn) dirBtn.innerText = currentSortDirection === 'asc' ? '▲' : '▼';
  window.setGlobalSort(colId);
};

window.toggleCurrentColumnVisibility = () => {
  if (!activeColumnMenuContext) return;
  const { type, colId } = activeColumnMenuContext;
  window.closeColumnOptionsPopover();
  if (type === 'table') {
    const col = tableColumns.find(c => c.id === colId);
    if (col) {
      col.visible = false;
      saveTableColumns();
      renderList();
      showToast(`Column "${col.label}" hidden`, 'info');
    }
  } else if (type === 'kanban') {
    const lane = kanbanLanes.find(l => l.id === colId);
    if (lane) {
      lane.visible = false;
      saveKanbanLanes();
      renderKanban();
      showToast(`Kanban column "${lane.name}" hidden. Click "Columns" to restore.`, 'info');
    }
  }
};

window.deleteCurrentColumn = () => {
  if (!activeColumnMenuContext) return;
  const { type, colId } = activeColumnMenuContext;
  window.closeColumnOptionsPopover();
  if (type === 'kanban') {
    window.deleteKanbanColumnDirect(colId);
  } else if (type === 'table') {
    tableColumns = tableColumns.filter(c => c.id !== colId);
    saveTableColumns();
    renderList();
    showToast(`Table column removed`, 'info');
  }
};

window.openAddTableColumnModal = () => {
  window.showCustomPrompt({
    title: 'Add Table Field Column',
    desc: 'Choose or enter a new column name (e.g. Estimate, Tags, Milestone):',
    placeholder: 'Column name...',
    value: 'Estimate',
    confirmText: 'Add Column',
    onConfirm: (colName) => {
      const id = colName.toLowerCase().replace(/[^a-z0-9]/g, '_');
      const existing = tableColumns.find(c => c.id === id);
      if (existing) {
        existing.visible = true;
        existing.label = colName;
      } else {
        tableColumns.push({ id, label: colName, width: '120px', visible: true });
      }
      saveTableColumns();
      renderList();
      showToast(`Added column "${colName}"`, 'success');
    }
  });
};

window.openAddKanbanColumnModal = () => {
  window.showCustomPrompt({
    title: 'Add Workflow Stage / Column',
    desc: 'Enter name for new Kanban status column:',
    placeholder: 'Stage name (e.g. QA Testing, Blocked)...',
    value: 'QA Testing',
    confirmText: 'Add Stage',
    onConfirm: (laneName) => {
      const id = laneName.toLowerCase().replace(/[^a-z0-9]/g, '_');
      if (!kanbanLanes.find(l => l.id === id)) {
        kanbanLanes.push({ id, name: laneName, color: '#f59e0b' });
        renderKanban();
        showToast(`Added workflow stage "${laneName}"`, 'success');
      }
    }
  });
};

window.openAddSwimlaneModal = () => {
  window.showCustomPrompt({
    title: 'Create New Board / List',
    desc: 'Enter the name of the new board or list:',
    placeholder: 'Board name (e.g. Development, Marketing, Operations)...',
    value: '',
    confirmText: 'Create Board',
    onConfirm: (title) => {
      const cleanTitle = (title || '').trim();
      if (!cleanTitle) return;
      if (!customSwimlanes.includes(cleanTitle)) {
        customSwimlanes.push(cleanTitle);
        try {
          localStorage.setItem('pmtool_custom_swimlanes', JSON.stringify(customSwimlanes));
        } catch (e) {}
      }
      showToast(`Board "${cleanTitle}" created!`, 'success');
      renderKanban();
      renderList();
      renderGantt();
      renderSidebarBoardsList();
    }
  });
};

window.deleteSwimlaneGroup = async (groupTitle) => {
  if (!groupTitle) return;
  window.showCustomConfirm({
    title: 'Delete Board / List',
    desc: `Are you sure you want to delete the board "${groupTitle}" and all associated tasks?`,
    confirmText: 'Delete Board',
    confirmClass: 'danger',
    onConfirm: async () => {
      customSwimlanes = customSwimlanes.filter(s => s !== groupTitle);
      try {
        localStorage.setItem('pmtool_custom_swimlanes', JSON.stringify(customSwimlanes));
      } catch (e) {}

      if (activeTagFilters && (activeTagFilters.has(groupTitle) || activeTagFilters.has(groupTitle.trim()))) {
        activeTagFilters.delete(groupTitle);
        activeTagFilters.delete(groupTitle.trim());
      }

      const tasksToDelete = (allLoadedTasks || []).filter(t => t.swimlane === groupTitle);
      for (const t of tasksToDelete) {
        try {
          await fetch(`/api/workspaces/${activeWorkspaceId}/tasks/${t.id}`, { method: 'DELETE' });
        } catch (err) {}
      }

      showToast(`Board "${groupTitle}" deleted`, 'info');
      await loadTasks();
      renderKanban();
      renderList();
      renderGantt();
      renderSidebarBoardsList();
    }
  });
};

// Drag & Drop Columns Handling
window.handleColDragStart = (e, colId) => {
  draggedColumnId = colId;
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', colId);
};

window.handleColDragOver = (e) => {
  e.preventDefault();
  const th = e.target.closest('th');
  if (th) {
    const rect = th.getBoundingClientRect();
    if (e.clientX < rect.left + rect.width / 2) {
      th.classList.add('drag-over-left');
      th.classList.remove('drag-over-right');
    } else {
      th.classList.add('drag-over-right');
      th.classList.remove('drag-over-left');
    }
  }
};

window.handleColDragLeave = (e) => {
  const th = e.target.closest('th');
  if (th) th.classList.remove('drag-over-left', 'drag-over-right');
};

window.handleColDrop = (e, targetColId) => {
  e.preventDefault();
  const th = e.target.closest('th');
  if (th) th.classList.remove('drag-over-left', 'drag-over-right');

  if (!draggedColumnId || draggedColumnId === targetColId) return;

  const srcIdx = tableColumns.findIndex(c => c.id === draggedColumnId);
  const tgtIdx = tableColumns.findIndex(c => c.id === targetColId);

  if (srcIdx >= 0 && tgtIdx >= 0) {
    const [moved] = tableColumns.splice(srcIdx, 1);
    tableColumns.splice(tgtIdx, 0, moved);
    saveTableColumns();
    renderList();
    showToast(`Reordered column "${moved.label}"`, 'info');
  }
  draggedColumnId = null;
};

// Kanban Column Reordering Drag & Drop
window.handleKanbanLaneDragStart = (e, laneId) => {
  draggedColumnId = laneId;
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', laneId);
};

window.handleKanbanLaneDrop = (e, targetLaneId) => {
  e.preventDefault();
  if (!draggedColumnId || draggedColumnId === targetLaneId) return;
  const srcIdx = kanbanLanes.findIndex(l => l.id === draggedColumnId);
  const tgtIdx = kanbanLanes.findIndex(l => l.id === targetLaneId);
  if (srcIdx >= 0 && tgtIdx >= 0) {
    const [moved] = kanbanLanes.splice(srcIdx, 1);
    kanbanLanes.splice(tgtIdx, 0, moved);
    renderKanban();
    showToast(`Reordered stage "${moved.name}"`, 'info');
  }
  draggedColumnId = null;
};

window.updateKanbanCounters = () => {
  // Update sublane column counts
  document.querySelectorAll('.sublane-column').forEach(subLane => {
    const countSpan = subLane.querySelector('span[id^="subcount-"]');
    if (countSpan) {
      const cards = subLane.querySelectorAll('.task-card:not(.touch-drag-ghost)').length;
      countSpan.innerText = cards;
    }
  });

  // Update flat lane counts
  document.querySelectorAll('.kanban-lane-card').forEach(lane => {
    const countBadge = lane.querySelector('.lane-count-badge');
    if (countBadge) {
      const cards = lane.querySelectorAll('.task-card:not(.touch-drag-ghost)').length;
      countBadge.innerText = cards;
    }
  });

  // Update swimlane header group counts & percentage
  document.querySelectorAll('.swimlane-header-row').forEach(header => {
    const groupEl = header.closest('.swimlane-row-group');
    if (groupEl) {
      const totalCards = groupEl.querySelectorAll('.task-card:not(.touch-drag-ghost)').length;
      const doneCards = groupEl.querySelectorAll('.task-card.done:not(.touch-drag-ghost)').length;
      const pct = totalCards > 0 ? Math.round((doneCards / totalCards) * 100) : 0;
      const countEl = header.querySelector('.swimlane-count');
      if (countEl) {
        countEl.innerText = `(${totalCards} tasks · ${pct}% completed)`;
      }
    }
  });
};

window.updateListCounters = () => {
  document.querySelectorAll('.list-group-card').forEach(card => {
    const tbody = card.querySelector('tbody');
    if (tbody) {
      const rows = tbody.querySelectorAll('tr[data-task-id]').length;
      const countSpan = card.querySelector('.list-group-count');
      if (countSpan) {
        const doneRows = tbody.querySelectorAll('tr[data-task-id] input[type="checkbox"]:checked').length;
        const pct = rows > 0 ? Math.round((doneRows / rows) * 100) : 0;
        countSpan.innerText = `(${rows} tasks · ${pct}% done)`;
      }
    }
  });
};

function renderKanban() {
  window.renderKanban = renderKanban;
  const swimlanesContainer = document.getElementById('kanban-swimlanes-container');
  const flatLanesContainer = document.getElementById('kanban-flat-lanes');
  const hiddenBar = document.getElementById('kanban-hidden-columns-bar');

  const visibleLanes = kanbanLanes.filter(l => l.visible !== false);
  const hiddenLanes = kanbanLanes.filter(l => l.visible === false);

  if (hiddenBar) {
    const pills = [];
    if (hiddenLanes.length > 0) {
      pills.push(`
        <span class="kanban-hidden-columns-pill" onclick="window.showAllKanbanColumns()" title="Click to restore all hidden columns" style="display:inline-flex; align-items:center; gap:4px; cursor:pointer;">
          ${window.getLineIcon('eye', 12)} <span>${hiddenLanes.length} Hidden (${hiddenLanes.map(l => l.name).join(', ')}) · Restore</span>
        </span>
      `);
    }
    if (activeTagFilters && activeTagFilters.size > 0) {
      const activeFiltersArr = Array.from(activeTagFilters);
      pills.push(`
        <span class="kanban-hidden-columns-pill active-filter-pill" style="display:inline-flex; align-items:center; gap:6px; background:rgba(245, 158, 11, 0.15); border:1px solid rgba(245, 158, 11, 0.35); color:var(--brand-amber); padding:3px 8px; border-radius:4px; font-size:11.5px;">
          ${window.getLineIcon('tag', 12)}
          <span>Board filter: <strong>${escapeHtml(activeFiltersArr.join(', '))}</strong></span>
          <button onclick="window.clearAllTagFilters()" style="background:transparent; border:none; color:var(--brand-amber); cursor:pointer; font-weight:bold; font-size:12px; margin-left:4px; padding:0 2px; line-height:1;" title="Clear board filter">✕</button>
        </span>
      `);
    }
    if (activePriorityFilter !== 'all' || activeAssigneeFilter !== 'all' || activeStatusFilter !== 'all') {
      pills.push(`
        <span class="kanban-hidden-columns-pill" onclick="window.resetAllFilters()" style="display:inline-flex; align-items:center; gap:4px; cursor:pointer; background:var(--bg-surface); border:1px solid var(--border-subtle); color:var(--text-secondary); padding:3px 8px; border-radius:4px; font-size:11.5px;" title="Reset all filters">
          <span>Filters active · <u>Reset</u></span>
        </span>
      `);
    }
    hiddenBar.innerHTML = pills.join(' ');
    hiddenBar.style.display = pills.length > 0 ? 'flex' : 'none';
    hiddenBar.style.alignItems = 'center';
    hiddenBar.style.gap = '8px';
    hiddenBar.style.marginBottom = pills.length > 0 ? '10px' : '0';
    hiddenBar.style.flexWrap = 'wrap';
  }

  if (currentGroupBy !== 'none') {
    if (swimlanesContainer) {
      swimlanesContainer.style.display = 'flex';
      swimlanesContainer.style.flexDirection = 'column';
      swimlanesContainer.style.width = '100%';
    }
    if (flatLanesContainer) flatLanesContainer.style.display = 'none';

    if (!swimlanesContainer) return;
    swimlanesContainer.innerHTML = '';
    // Drop stale flat-mode cards so each task owns exactly one live card element.
    if (flatLanesContainer) flatLanesContainer.innerHTML = '';

    const groupsMap = new Map();
    if (currentGroupBy === 'swimlane') {
      customSwimlanes.forEach(s => {
        const clean = s.replace(/^[\p{Emoji}\p{Extended_Pictographic}\u200d\uFE0F\s]+/gu, '').trim();
        if (!clean) return;
        // If a board/tag filter is active, only include swimlanes matching the filter
        if (activeTagFilters && activeTagFilters.size > 0) {
          const matches = activeTagFilters.has(s) || activeTagFilters.has(clean);
          if (!matches) return;
        }
        if (!groupsMap.has(clean)) groupsMap.set(clean, []);
      });
    } else if (currentGroupBy === 'tag_category') {
      categoryDictionary.forEach(c => groupsMap.set(c.label, []));
    } else if (currentGroupBy === 'priority') {
      ['URGENT', 'HIGH', 'MEDIUM', 'LOW'].forEach(p => groupsMap.set(p, []));
    } else if (currentGroupBy === 'status') {
      ['TODO', 'IN PROGRESS', 'IN REVIEW', 'DONE'].forEach(st => groupsMap.set(st, []));
    } else if (currentGroupBy === 'assignee') {
      teamMembers.forEach(m => groupsMap.set(m.name, []));
    }

    activeTasks.forEach(task => {
      let g = getTaskGroup(task, currentGroupBy);
      if (currentGroupBy === 'swimlane' && g) {
        g = g.replace(/^[\p{Emoji}\p{Extended_Pictographic}\u200d\uFE0F\s]+/gu, '').trim();
      }
      if (!groupsMap.has(g)) groupsMap.set(g, []);
      groupsMap.get(g).push(task);
    });

    if (groupsMap.size === 0 || (activeTasks.length === 0 && activeTagFilters.size > 0)) {
      const filterName = activeTagFilters.size > 0 ? Array.from(activeTagFilters).join(', ') : '';
      const defaultTargetBoard = filterName || customSwimlanes[0] || 'General';
      swimlanesContainer.innerHTML = `
        <div class="kanban-empty-state" style="display:flex; flex-direction:column; align-items:center; justify-content:center; padding:60px 20px; text-align:center; background:var(--bg-surface); border:1px dashed var(--border-subtle); border-radius:var(--radius-lg); margin:20px auto; max-width:480px; width:100%;">
          <div style="width:48px; height:48px; border-radius:50%; background:var(--bg-surface-hover); display:flex; align-items:center; justify-content:center; color:var(--brand-amber); margin-bottom:16px;">
            ${window.getLineIcon('kanban', 24)}
          </div>
          <h3 style="font-size:15px; font-weight:600; color:var(--text-primary); margin:0 0 6px;">No tasks in this board</h3>
          <p style="font-size:12.5px; color:var(--text-secondary); margin:0 0 20px; max-width:360px; line-height:1.5;">
            ${filterName ? `No tasks found matching "<strong>${escapeHtml(filterName)}</strong>". You can add a new task to this board or clear the filter.` : 'No tasks found in this view.'}
          </p>
          <div style="display:flex; gap:10px; align-items:center;">
            ${filterName ? `<button class="btn-secondary" onclick="window.clearAllTagFilters()" style="padding:6px 14px; font-size:12px; display:inline-flex; align-items:center; gap:5px;">✕ Clear Filter & Show All</button>` : ''}
            <button class="btn-primary" onclick="window.quickAddTaskInList('${escapeHtml(defaultTargetBoard)}', 'todo')" style="padding:6px 14px; font-size:12px; display:inline-flex; align-items:center; gap:5px;">+ Add Task to Board</button>
          </div>
        </div>
      `;
      return;
    }

    groupsMap.forEach((tasksInGroup, groupTitle) => {
      const row = document.createElement('div');
      row.className = 'kanban-swimlane-row';

      const doneCount = tasksInGroup.filter(t => t.status === 'done').length;
      const pct = tasksInGroup.length ? Math.round((doneCount / tasksInGroup.length) * 100) : 0;
      const safeGroupId = groupTitle.replace(/[^a-zA-Z0-9]/g, '_');
      const escapedGroup = groupTitle.replace(/'/g, "\\'");

      row.innerHTML = `
        <div class="swimlane-header-row" onclick="window.toggleSwimlaneRowCollapse('${safeGroupId}')" style="cursor:pointer;">
          <div class="swimlane-title-badge" style="display:inline-flex; align-items:center; gap:8px;">
            <span id="arrow-${safeGroupId}" style="font-size:11px; color:var(--text-muted); transition:transform 0.15s ease;">▼</span>
            <span style="display:inline-flex; align-items:center; gap:6px;">
              <span style="width:7px; height:7px; border-radius:50%; background:var(--brand-amber);"></span>
              <span>${groupTitle}</span>
            </span>
            <span style="font-size:11px; color:var(--text-muted); font-weight:normal;">(${tasksInGroup.length} tasks · ${pct}% completed)</span>
            <button class="swimlane-header-add-btn" 
                    type="button"
                    onclick="event.stopPropagation(); window.showInlineTaskInput('${safeGroupId}', 'todo', '${escapedGroup}')" 
                    title="Add task in ${escapeHtml(groupTitle)}" 
                    style="background:var(--brand-amber); color:#08090a; border:none; border-radius:4px; width:20px; height:20px; display:inline-flex; align-items:center; justify-content:center; font-weight:800; font-size:14px; cursor:pointer; line-height:1; transition:all 0.15s ease; box-shadow:0 1px 3px rgba(0,0,0,0.35); margin-left:4px;"
                    onmouseenter="this.style.filter='brightness(1.15)'; this.style.transform='scale(1.08)';"
                    onmouseleave="this.style.filter='none'; this.style.transform='scale(1)';"
                    aria-label="Add task in ${escapeHtml(groupTitle)}">
              +
            </button>
          </div>
          <div style="display:flex; gap:6px; align-items:center;" onclick="event.stopPropagation()">
            <button class="btn-secondary" style="padding:2px 8px; font-size:11px;" onclick="window.openAddKanbanColumnModal()">+ Add Column</button>
            <button class="btn-primary" style="padding:2px 10px; font-size:11px; font-weight:600; display:inline-flex; align-items:center; gap:4px; background:var(--brand-amber); color:#08090a; border:none; border-radius:var(--radius-sm); cursor:pointer;" onclick="window.showInlineTaskInput('${safeGroupId}', 'todo', '${escapedGroup}')" title="Quick Add Task">
              <span style="font-weight:800; font-size:13px; line-height:1;">+</span> Add Task
            </button>
            <button class="btn-icon-subtle danger" onclick="window.deleteSwimlaneGroup('${escapedGroup}')" style="width:24px; height:24px; padding:0; font-size:12px; font-weight:700; border-radius:4px;" title="Delete Board / Swimlane">✕</button>
          </div>
        </div>
        <div class="swimlane-columns-grid" data-group="${safeGroupId}">
          ${visibleLanes.map(l => {
            if (l.collapsed) {
              return `
                <div class="swimlane-sub-lane collapsed" id="sublane-${safeGroupId}-${l.id}" onclick="window.toggleKanbanLaneCollapse('${l.id}')" title="Click to expand ${l.name}">
                  <div class="kanban-lane-header-draggable">
                    <span style="font-weight:700; font-size:11px; text-transform:uppercase;">${l.name}</span>
                    <span id="subcount-${safeGroupId}-${l.id}" style="font-size:10px; opacity:0.8;">0</span>
                    <span style="font-size:10px;">▶</span>
                  </div>
                </div>
              `;
            }
            return `
              <div class="swimlane-sub-lane" id="sublane-${safeGroupId}-${l.id}" data-lane-id="${l.id}" data-group-title="${groupTitle}">
                <div class="kanban-lane-header-draggable" draggable="true"
                     ondragstart="window.handleKanbanLaneDragStart(event, '${l.id}')"
                     ondragover="event.preventDefault()"
                     ondrop="window.handleKanbanLaneDrop(event, '${l.id}')"
                     style="padding-bottom:4px; border-bottom:1px solid var(--border-subtle); font-size:11px; font-weight:700; text-transform:uppercase; color:var(--text-muted);">
                  <div style="display:flex; align-items:center; gap:4px;">
                    <span class="th-drag-handle">⋮⋮</span>
                    <span>${l.name}</span>
                  </div>
                  <div style="display:flex; align-items:center; gap:3px;">
                    <span id="subcount-${safeGroupId}-${l.id}">0</span>
                    <button class="th-menu-btn" onclick="window.quickAddTaskInLane('${l.id}', '${escapedGroup}')" title="Add Task in ${l.name}" style="font-weight:700; font-size:12px; color:var(--brand-amber); padding:1px 4px;">+</button>
                    <button class="th-menu-btn" onclick="window.toggleKanbanLaneCollapse('${l.id}')" title="Collapse Column" style="font-size:10px;">◀</button>
                    <button class="th-menu-btn" onclick="window.openColumnOptionsMenu(event, 'kanban', '${l.id}')" title="Column Options">⋮</button>
                  </div>
                </div>
                <div class="sublane-cards-list" style="display:flex; flex-direction:column; gap:8px; min-height:60px; margin-top:8px;"></div>
                <div class="inline-quick-add-container">
                  <button type="button" class="inline-quick-add-btn" onclick="window.showInlineTaskInput('${safeGroupId}', '${l.id}', '${escapedGroup}')">
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
                    <span>Add Task</span>
                  </button>
                  <div class="inline-task-input-box" id="inline-input-${safeGroupId}-${l.id}" style="display:none; flex-direction:column; gap:6px;">
                    <input type="text" class="search-input inline-task-title-input" placeholder="Task title + Enter..." onkeydown="window.handleInlineTaskKeydown(event, '${safeGroupId}', '${l.id}', '${escapedGroup}')">
                    <div style="display:flex; justify-content:space-between; align-items:center;">
                      <span style="font-size:10px; color:var(--text-muted);"><kbd style="background:var(--bg-surface); border:1px solid var(--border-subtle); padding:1px 3px; border-radius:3px;">↵ Enter</kbd> save</span>
                      <div style="display:flex; gap:4px;">
                        <button type="button" class="btn-secondary" style="padding:1px 6px; font-size:10.5px;" onclick="window.hideInlineTaskInput('${safeGroupId}', '${l.id}')">Cancel</button>
                        <button type="button" class="btn-primary" style="padding:1px 8px; font-size:10.5px;" onclick="window.submitInlineTask('${safeGroupId}', '${l.id}', '${escapedGroup}')">Add</button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;

      const headerRow = row.querySelector('.swimlane-header-row');
      if (headerRow) {
        headerRow.ondragover = (e) => {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
          headerRow.classList.add('drag-over-active');
        };
        headerRow.ondragleave = () => {
          headerRow.classList.remove('drag-over-active');
        };
        headerRow.ondrop = async (e) => {
          e.preventDefault();
          headerRow.classList.remove('drag-over-active');
          const taskId = e.dataTransfer.getData('text/plain') || window.__draggedTaskId;
          if (taskId) {
            await window.moveTaskToBoard(taskId, groupTitle);
          }
        };
      }

      const counts = {};
      visibleLanes.forEach(l => { counts[l.id] = 0; });

      tasksInGroup.forEach(task => {
        const lane = task.status || 'todo';
        if (counts[lane] !== undefined) counts[lane]++;
        const subLaneList = row.querySelector(`#sublane-${safeGroupId}-${lane} .sublane-cards-list`);
        if (subLaneList) {
          subLaneList.appendChild(buildTaskCardElement(task));
        }
      });

      visibleLanes.forEach(lane => {
        const countSpan = row.querySelector(`#subcount-${safeGroupId}-${lane.id}`);
        if (countSpan) countSpan.innerText = counts[lane.id] || 0;

        const subLane = row.querySelector(`#sublane-${safeGroupId}-${lane.id}`);
        if (subLane && !lane.collapsed) {
          subLane.oncontextmenu = (e) => {
            if (!e.target.closest('.task-card')) {
              e.preventDefault();
              e.stopPropagation();
              window.openViewContextMenu(e, 'kanban', { status: lane.id, swimlane: groupTitle });
            }
          };
          subLane.ondragover = (e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
            subLane.classList.add('drag-over-active');
          };
          subLane.ondragleave = () => {
            subLane.classList.remove('drag-over-active');
          };
          subLane.ondrop = async (e) => {
            e.preventDefault();
            subLane.classList.remove('drag-over-active');
            const taskId = e.dataTransfer?.getData('text/plain') || window.__draggedTaskId;
            if (taskId) {
              const dragCtx = window.__draggedTaskContext;
              const isCross = (isSplitModeActive && dragCtx?.sourceView && dragCtx.sourceView !== 'kanban') || e.altKey;
              if (isCross) {
                await window.cloneTaskToView(taskId, `Kanban (${lane.name})`, { status: lane.id, swimlane: groupTitle });
              } else {
                const patchPayload = { status: lane.id };
                if (currentGroupBy === 'swimlane') {
                  patchPayload.swimlane = groupTitle;
                  
                  // Also cascade to task's universal tags dictionary
                  const tsk = (allLoadedTasks || []).find(t => t.id === taskId) || (activeTasks || []).find(t => t.id === taskId);
                  if (tsk) {
                    let taskTags = [];
                    try { taskTags = typeof tsk.tags === 'string' ? JSON.parse(tsk.tags) : (tsk.tags || []); } catch(err) {}
                    const rootTagLabels = Object.values(tagDictionary).filter(td => !td.parent_tag_id || !tagDictionary[td.parent_tag_id]).map(td => td.label);
                    taskTags = taskTags.filter(tg => !rootTagLabels.includes(tg));
                    taskTags.push(groupTitle);
                    taskTags = [...new Set(taskTags)];
                    patchPayload.tags = JSON.stringify(taskTags);
                  }
                } else if (currentGroupBy === 'priority') {
                  patchPayload.priority = groupTitle.toLowerCase();
                } else if (currentGroupBy === 'assignee') {
                  const member = teamMembers.find(m => m.name === groupTitle);
                  if (member) {
                    patchPayload.assignee_id = member.id;
                    patchPayload.assignee_name = member.name;
                  }
                }

                // 1. Instant 0.0ms DOM Reparenting & In-Memory Update
                const cardEl = document.querySelector(`.task-card[data-task-id="${taskId}"]`);
                const subLaneList = subLane.querySelector('.sublane-cards-list');
                if (cardEl && subLaneList) {
                  const targetBefore = subLaneList.querySelector('.drop-target-before');
                  const targetAfter = subLaneList.querySelector('.drop-target-after');
                  if (targetBefore && targetBefore !== cardEl) {
                    subLaneList.insertBefore(cardEl, targetBefore);
                  } else if (targetAfter && targetAfter !== cardEl) {
                    if (targetAfter.nextSibling) {
                      subLaneList.insertBefore(cardEl, targetAfter.nextSibling);
                    } else {
                      subLaneList.appendChild(cardEl);
                    }
                  } else {
                    subLaneList.appendChild(cardEl);
                  }
                }
                document.querySelectorAll('.drag-over-active, .drop-target-before, .drop-target-after').forEach(el => {
                  el.classList.remove('drag-over-active', 'drop-target-before', 'drop-target-after');
                });

                const inAll = (allLoadedTasks || []).find(t => t.id === taskId);
                const inActive = (activeTasks || []).find(t => t.id === taskId);
                if (inAll) Object.assign(inAll, patchPayload);
                if (inActive) Object.assign(inActive, patchPayload);
                saveCachedTasks(true);

                window.updateKanbanCounters();
                showToast(`Moved to "${groupTitle}" · ${lane.name}`, 'info');

                // 2. Background Asynchronous Persistence with auto-retry
                const persistSublanePatch = async () => {
                  try {
                    const res = await fetch(`/api/workspaces/${activeWorkspaceId}/tasks/${taskId}`, {
                      method: 'PATCH',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify(patchPayload),
                    });
                    if (!res.ok) throw new Error(`HTTP ${res.status}`);
                  } catch (err) {
                    // Retry once after 350ms to absorb edge isolate warmup
                    try {
                      await new Promise(r => setTimeout(r, 350));
                      await fetch(`/api/workspaces/${activeWorkspaceId}/tasks/${taskId}`, {
                        method: 'PATCH',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(patchPayload),
                      });
                    } catch (retryErr) {
                      showToast('Error moving task', 'danger');
                    }
                  }
                };
                persistSublanePatch();
              }
            }
          };
        }
      });

      swimlanesContainer.appendChild(row);
    });

  } else {
    if (swimlanesContainer) swimlanesContainer.style.display = 'none';
    if (flatLanesContainer) flatLanesContainer.style.display = 'grid';

    // Drop stale grouped-mode cards so each task owns exactly one live card element.
    if (swimlanesContainer) swimlanesContainer.innerHTML = '';
    flatLanesContainer.innerHTML = visibleLanes.map(l => {
      if (l.collapsed) {
        return `
          <div class="kanban-lane-card collapsed" onclick="window.toggleKanbanLaneCollapse('${l.id}')" title="Click to expand ${l.name}">
            <div class="kanban-lane-header-draggable">
              <span class="lane-title">${l.name}</span>
              <span class="lane-count-badge" id="count-${l.id}">0</span>
              <span>▶</span>
            </div>
          </div>
        `;
      }
      return `
        <div class="kanban-lane-card" data-lane-id="${l.id}">
          <div class="kanban-lane-header-draggable" draggable="true"
               ondragstart="window.handleKanbanLaneDragStart(event, '${l.id}')"
               ondragover="event.preventDefault()"
               ondrop="window.handleKanbanLaneDrop(event, '${l.id}')">
            <div style="display:flex; align-items:center; gap:6px;">
              <span class="th-drag-handle">⋮⋮</span>
              <span class="lane-title">${l.name}</span>
              <span class="lane-count-badge" id="count-${l.id}">0</span>
            </div>
            <div style="display:flex; align-items:center; gap:3px;">
              <button class="lane-add-btn" onclick="window.showInlineTaskInput('flat', '${l.id}', 'General')" title="Add Task in ${l.name}" style="font-size:13px; font-weight:700; padding:1px 5px; color:var(--brand-amber);">+</button>
              <button class="th-menu-btn" onclick="window.toggleKanbanLaneCollapse('${l.id}')" title="Collapse Column" style="font-size:10px;">◀</button>
              <button class="th-menu-btn" onclick="window.openColumnOptionsMenu(event, 'kanban', '${l.id}')" title="Column Options">⋮</button>
            </div>
          </div>
          <div class="lane-cards-scrollable" id="lane-tasks-${l.id}"></div>
          <div class="inline-quick-add-container" style="padding:4px 8px;">
            <button type="button" class="inline-quick-add-btn" onclick="window.showInlineTaskInput('flat', '${l.id}', 'General')">
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
              <span>Add Task</span>
            </button>
            <div class="inline-task-input-box" id="inline-input-flat-${l.id}" style="display:none; flex-direction:column; gap:6px;">
              <input type="text" class="search-input inline-task-title-input" placeholder="Task title + Enter..." onkeydown="window.handleInlineTaskKeydown(event, 'flat', '${l.id}', 'General')">
              <div style="display:flex; justify-content:space-between; align-items:center;">
                <span style="font-size:10px; color:var(--text-muted);"><kbd style="background:var(--bg-surface); border:1px solid var(--border-subtle); padding:1px 3px; border-radius:3px;">↵ Enter</kbd> save</span>
                <div style="display:flex; gap:4px;">
                  <button type="button" class="btn-secondary" style="padding:1px 6px; font-size:10.5px;" onclick="window.hideInlineTaskInput('flat', '${l.id}')">Cancel</button>
                  <button type="button" class="btn-primary" style="padding:1px 8px; font-size:10.5px;" onclick="window.submitInlineTask('flat', '${l.id}', 'General')">Add</button>
                </div>
              </div>
            </div>
          </div>
        </div>
      `;
    }).join('');

    const counts = {};
    visibleLanes.forEach(l => { counts[l.id] = 0; });

    activeTasks.forEach(task => {
      const lane = task.status || 'todo';
      if (counts[lane] !== undefined) counts[lane]++;
      const container = document.getElementById(`lane-tasks-${lane}`) || document.getElementById('lane-tasks-todo');
      if (container) container.appendChild(buildTaskCardElement(task));
    });

    visibleLanes.forEach(lane => {
      const countEl = document.getElementById(`count-${lane.id}`);
      if (countEl) countEl.innerText = counts[lane.id] || 0;

      const laneEl = document.getElementById(`lane-tasks-${lane.id}`);
      if (laneEl && !lane.collapsed) {
        laneEl.oncontextmenu = (e) => {
          if (!e.target.closest('.task-card')) {
            e.preventDefault();
            e.stopPropagation();
            window.openViewContextMenu(e, 'kanban', { status: lane.id });
          }
        };
        // Without dragover + preventDefault the HTML5 drop event never fires,
        // which made kanban drag-and-drop silently do nothing.
        laneEl.ondragover = (e) => {
          e.preventDefault();
          if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
          laneEl.classList.add('drag-over-active');
        };
        laneEl.ondragleave = () => {
          laneEl.classList.remove('drag-over-active');
        };
        if ((counts[lane.id] || 0) === 0) {
          laneEl.innerHTML = '<div class="empty-lane-placeholder">No tasks in this stage</div>';
        }
        laneEl.ondrop = (e) => {
          e.preventDefault();
          laneEl.classList.remove('drag-over-active');
          const taskId = e.dataTransfer?.getData('text/plain') || window.__draggedTaskId;
          if (taskId) {
            const dragCtx = window.__draggedTaskContext;
            const isCross = (isSplitModeActive && dragCtx?.sourceView && dragCtx.sourceView !== 'kanban') || e.altKey;
            if (isCross) {
              window.cloneTaskToView(taskId, `Kanban (${lane.name})`, { status: lane.id });
            } else {
              // 1. Instant 0.0ms DOM Reparenting
              const cardEl = document.querySelector(`.task-card[data-task-id="${taskId}"]`);
              if (cardEl && laneEl) {
                const emptyPlaceholder = laneEl.querySelector('.empty-lane-placeholder');
                if (emptyPlaceholder) emptyPlaceholder.remove();

                const targetBefore = laneEl.querySelector('.drop-target-before');
                const targetAfter = laneEl.querySelector('.drop-target-after');
                if (targetBefore && targetBefore !== cardEl) {
                  laneEl.insertBefore(cardEl, targetBefore);
                } else if (targetAfter && targetAfter !== cardEl) {
                  if (targetAfter.nextSibling) {
                    laneEl.insertBefore(cardEl, targetAfter.nextSibling);
                  } else {
                    laneEl.appendChild(cardEl);
                  }
                } else {
                  laneEl.appendChild(cardEl);
                }
              }
              document.querySelectorAll('.drag-over-active, .drop-target-before, .drop-target-after').forEach(el => {
                el.classList.remove('drag-over-active', 'drop-target-before', 'drop-target-after');
              });

              const inAll = (allLoadedTasks || []).find(t => t.id === taskId);
              const inActive = (activeTasks || []).find(t => t.id === taskId);
              const prevStatus = inAll?.status || inActive?.status || null;
              if (inAll) inAll.status = lane.id;
              if (inActive) inActive.status = lane.id;
              saveCachedTasks(true);

              window.updateKanbanCounters();
              showToast(`Moved to ${lane.name}`, 'info');

              // 2. Background Sync — persist status AND lane order atomically
              const orderedIds = Array.from(new Set(
                Array.from(laneEl.querySelectorAll('.task-card[data-task-id]'))
                  .map(el => el.getAttribute('data-task-id'))
                  .filter(Boolean)
              ));
              if (taskId && !orderedIds.includes(taskId)) {
                orderedIds.push(taskId);
              }

              const persistFlatMove = async () => {
                try {
                  const res = await fetch(`/api/workspaces/${activeWorkspaceId}/tasks/reorder`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ orderedIds, status: lane.id }),
                  });
                  if (!res.ok) {
                    // Fallback to direct PATCH on individual task before rolling back
                    const patchRes = await fetch(`/api/workspaces/${activeWorkspaceId}/tasks/${taskId}`, {
                      method: 'PATCH',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ status: lane.id }),
                    });
                    if (!patchRes.ok) throw new Error(`HTTP ${patchRes.status}`);
                  }
                } catch (err) {
                  // Retry once after 350ms to absorb edge isolate warmup
                  try {
                    await new Promise(r => setTimeout(r, 350));
                    const retryRes = await fetch(`/api/workspaces/${activeWorkspaceId}/tasks/${taskId}`, {
                      method: 'PATCH',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ status: lane.id }),
                    });
                    if (retryRes.ok) return;
                  } catch (retryErr) {}

                  if (inAll && prevStatus) inAll.status = prevStatus;
                  if (inActive && prevStatus) inActive.status = prevStatus;
                  saveCachedTasks(true);
                  showToast('Move could not be saved — reloading board', 'danger');
                  await window.reloadTasksFromServer?.();
                }
              };
              persistFlatMove();
            }
          }
        };
      }
    });
  }
}

window.toggleSwimlaneRowCollapse = (safeGroupId) => {
  const grid = document.querySelector(`.swimlane-columns-grid[data-group="${safeGroupId}"]`);
  const arrow = document.getElementById(`arrow-${safeGroupId}`);
  if (grid) {
    const isCollapsed = grid.style.display === 'none';
    grid.style.display = isCollapsed ? 'flex' : 'none';
    if (arrow) arrow.innerText = isCollapsed ? '▼' : '▶';
  }
};

function renderTableHeaderHtml() {
  return `
    <tr>
      <th style="width:36px;"></th>
      ${tableColumns.filter(c => c.visible).map(col => `
        <th class="draggable-th" draggable="true" data-col-id="${col.id}"
            ondragstart="window.handleColDragStart(event, '${col.id}')"
            ondragover="window.handleColDragOver(event)"
            ondragleave="window.handleColDragLeave(event)"
            ondrop="window.handleColDrop(event, '${col.id}')"
            style="${col.width !== 'auto' ? `width:${col.width};` : ''}">
          <div class="th-content">
            <div style="display:flex; align-items:center; gap:4px; cursor:pointer;" onclick="if(currentSortColumn==='${col.id}'){window.toggleGlobalSortDirection();}else{window.setGlobalSort('${col.id}');}" title="Click to sort by ${col.label}">
              <span class="th-drag-handle" onclick="event.stopPropagation()">⋮⋮</span>
              <span>${col.label}</span>
              ${currentSortColumn === col.id ? `<span style="color:var(--brand-amber); font-size:10px; font-weight:bold;">${currentSortDirection === 'asc' ? '▲' : '▼'}</span>` : ''}
            </div>
            <button class="th-menu-btn" onclick="window.openColumnOptionsMenu(event, 'table', '${col.id}')" title="Column Options">⋮</button>
          </div>
        </th>
      `).join('')}
      <th style="width:65px; text-align:center;">
        <button class="btn-icon-subtle" onclick="window.openAddTableColumnModal()" title="Add Column / Field" style="padding:2px 6px; font-size:11px;">+ Add</button>
      </th>
    </tr>
  `;
}

function renderTableRowCells(task) {
  const visibleCols = tableColumns.filter(c => c.visible);
  const colorStyles = window.getTaskColorStyles(task);
  const safeTaskId = escapeHtml(task.id || '');
  const safeTitle = escapeHtml(task.title || 'Untitled Task');
  const safeAssignee = escapeHtml(task.assignee_name || 'Vlad');
  const safePriority = escapeHtml(task.priority || 'low');
  const safeStatus = escapeHtml((task.status || 'todo').replace('_', ' '));

  let docBadge = '';
  if (task.doc_id) {
    const d = activeLoadedDocs.find(x => x.id === task.doc_id);
    const docTitle = d ? d.title : 'Doc';
    docBadge = `<a class="task-doc-badge" style="font-size:10px; margin-left:6px; display:inline-flex; align-items:center; gap:3px;" onclick="event.stopPropagation(); window.openDocById('${escapeHtml(task.doc_id)}')">${window.getLineIcon('doc', 10)} ${escapeHtml(docTitle)}</a>`;
  }

  let depBadge = '';
  const deps = window.normalizeTaskDependencies(task.depends_on);
  if (deps.length) {
    const hasHard = deps.some(d => d.strictness === 'hard');
    const typeSummary = deps.length === 1 ? `${deps[0].type}` : `${deps.length} Deps`;
    depBadge = `<span class="task-dep-badge" style="font-size:10px; margin-left:4px; ${!hasHard ? 'background:rgba(56,189,248,0.15); color:var(--accent-sky); border-color:rgba(56,189,248,0.3);' : ''}; display:inline-flex; align-items:center; gap:3px;" title="Primavera Dependencies: ${deps.map(d => `${d.type} (${d.strictness}, ${d.lag >= 0 ? '+' : ''}${d.lag}d)`).join(', ')}">${window.getLineIcon('link', 10)} ${escapeHtml(typeSummary)}</span>`;
  }

  return `
    <tr draggable="true"
        data-task-id="${safeTaskId}"
        ondragstart="window.setDraggedTask(event, '${safeTaskId}', 'list')"
        onclick="openTaskDrawerById('${safeTaskId}')"
        oncontextmenu="event.preventDefault(); event.stopPropagation(); window.openTaskContextMenu(event, '${safeTaskId}');"
        style="${colorStyles.inlineCss}; cursor:grab;">
      <td><input type="checkbox" aria-label="Mark ${safeTitle} as done" ${task.status === 'done' ? 'checked' : ''} onclick="event.stopPropagation(); toggleTaskDone('${safeTaskId}', this.checked)"></td>
      ${visibleCols.map(col => {
        if (col.id === 'title') {
          return `
            <td style="font-weight:600; ${task.status === 'done' ? 'text-decoration:line-through; color:var(--text-muted);' : ''}">
              <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                ${task.color ? `<span style="width:8px; height:8px; border-radius:50%; background:${escapeHtml(task.color)}; flex-shrink:0;"></span>` : ''}
                <span id="task-title-${safeTaskId}" ondblclick="event.stopPropagation(); window.quickEditTitle('${safeTaskId}', event)" title="Double click to edit title" style="cursor:pointer;">${safeTitle}</span>
                ${depBadge}
                ${docBadge}
              </div>
            </td>
          `;
        }
        if (col.id === 'priority') {
          return `<td><span class="priority-pill priority-${safePriority}" onclick="event.stopPropagation(); window.quickCyclePriority('${safeTaskId}', event)" title="1-Click: Click to cycle priority (${safePriority})">${safePriority}</span></td>`;
        }
        if (col.id === 'status') {
          return `<td><span class="priority-pill" onclick="event.stopPropagation(); window.quickCycleStatus('${safeTaskId}', event)" style="background:var(--bg-surface-elevated); color:var(--text-secondary); border:1px solid var(--border-subtle); text-transform:uppercase; font-size:10px; cursor:pointer;" title="1-Click: Click to cycle status (${safeStatus})">${safeStatus}</span></td>`;
        }
        if (col.id === 'timeframe') {
          return `<td style="font-size:11px; color:var(--text-muted);">${task.start_date && task.due_date ? `${escapeHtml(task.start_date.substring(5))} → ${escapeHtml(task.due_date.substring(5))}` : (escapeHtml(task.due_date) || '-')}</td>`;
        }
        if (col.id === 'assignee') {
          return `<td><span class="quick-assignee-chip" onclick="event.stopPropagation(); window.openQuickAssigneePopover('${safeTaskId}', event)" style="cursor:pointer; font-size:12px; display:inline-flex; align-items:center; gap:4px;" title="1-Click: Change assignee"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg> <span>${safeAssignee}</span></span></td>`;
        }
        if (col.id === 'estimate') {
          return `<td style="font-size:12px; color:var(--text-muted);">${task.estimate_hours ? `${escapeHtml(task.estimate_hours)}h` : '-'}</td>`;
        }
        if (col.id === 'tags') {
          let tags = [];
          try { tags = typeof task.tags === 'string' ? JSON.parse(task.tags) : (task.tags || []); } catch(e) {}
          return `<td><div style="display:flex; gap:3px; flex-wrap:wrap;">${tags.map(t => {
            const meta = window.getTagMeta(t);
            return `<span class="tag-badge" style="background:${meta.color}20; color:${meta.color}; border:1px solid ${meta.color}45; font-size:9.5px;">${escapeHtml(meta.label)}</span>`;
          }).join('')}</div></td>`;
        }
        return `<td>-</td>`;
      }).join('')}
      <td style="text-align:center;">
        <div style="display:flex; align-items:center; justify-content:center; gap:4px;">
          <button type="button" class="card-quick-btn quick-done-btn" 
                  onclick="event.stopPropagation(); window.quickToggleTaskDone('${safeTaskId}', event)" 
                  title="${task.status === 'done' ? 'Mark Incomplete' : 'Mark Complete'}" 
                  style="width:20px; height:20px; border-radius:4px; display:inline-flex; align-items:center; justify-content:center; background:${task.status === 'done' ? 'rgba(16,185,129,0.25)' : 'rgba(16,185,129,0.1)'}; color:#10b981; border:1px solid ${task.status === 'done' ? 'rgba(16,185,129,0.6)' : 'rgba(16,185,129,0.25)'}; cursor:pointer; padding:0;">
            ${window.getLineIcon('check', 11)}
          </button>
          <button type="button" class="card-quick-btn quick-del-btn" 
                  onclick="event.stopPropagation(); window.quickDeleteTask('${safeTaskId}', event)" 
                  title="Delete Task" 
                  style="width:20px; height:20px; border-radius:4px; display:inline-flex; align-items:center; justify-content:center; background:rgba(244,63,94,0.1); color:var(--accent-clay); border:1px solid rgba(244,63,94,0.25); cursor:pointer; padding:0;">
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
          </button>
        </div>
      </td>
    </tr>
  `;
}

window.showAllTableColumns = () => {
  tableColumns.forEach(c => { c.visible = true; });
  saveTableColumns();
  renderList();
  showToast('All table columns restored', 'success');
};

function renderList() {
  const groupedContainer = document.getElementById('list-grouped-container');
  const flatTable = document.getElementById('list-flat-table');

  // Hidden-columns restore bar (mirrors the kanban one): hiding a column
  // otherwise strands users with no way to bring it back.
  const listPanel = document.getElementById('panel-list');
  let restoreBar = document.getElementById('table-hidden-columns-bar');
  if (listPanel && !restoreBar) {
    restoreBar = document.createElement('div');
    restoreBar.id = 'table-hidden-columns-bar';
    restoreBar.style.cssText = 'padding:2px 12px 6px;';
    listPanel.prepend(restoreBar);
  }
  if (restoreBar) {
    const hidden = tableColumns.filter(c => !c.visible);
    restoreBar.innerHTML = hidden.length ? `
      <span class="kanban-hidden-columns-pill" onclick="window.showAllTableColumns()" title="Click to restore all hidden columns" style="display:inline-flex; align-items:center; gap:4px; cursor:pointer;">
        <span>${hidden.length} Hidden (${hidden.map(c => escapeHtml(c.label)).join(', ')}) · Restore</span>
      </span>` : '';
  }

  // Apply column sorting if active
  let tasksToRender = [...activeTasks];
  if (currentSortColumn) {
    tasksToRender.sort((a, b) => {
      let va = a[currentSortColumn] || '';
      let vb = b[currentSortColumn] || '';
      if (typeof va === 'string') va = va.toLowerCase();
      if (typeof vb === 'string') vb = vb.toLowerCase();
      if (va < vb) return currentSortDirection === 'asc' ? -1 : 1;
      if (va > vb) return currentSortDirection === 'asc' ? 1 : -1;
      return 0;
    });
  }

  if (currentGroupBy !== 'none') {
    if (groupedContainer) groupedContainer.style.display = 'block';
    if (flatTable) flatTable.style.display = 'none';
    if (!groupedContainer) return;
    groupedContainer.innerHTML = '';

    const groupsMap = new Map();
    if (currentGroupBy === 'swimlane') {
      customSwimlanes.forEach(s => groupsMap.set(s, []));
    } else if (currentGroupBy === 'tag_category') {
      categoryDictionary.forEach(c => groupsMap.set(c.label, []));
    } else if (currentGroupBy === 'priority') {
      ['URGENT', 'HIGH', 'MEDIUM', 'LOW'].forEach(p => groupsMap.set(p, []));
    } else if (currentGroupBy === 'status') {
      ['TODO', 'IN PROGRESS', 'IN REVIEW', 'DONE'].forEach(st => groupsMap.set(st, []));
    } else if (currentGroupBy === 'assignee') {
      teamMembers.forEach(m => groupsMap.set(m.name, []));
    }

    tasksToRender.forEach(task => {
      const g = getTaskGroup(task, currentGroupBy);
      if (!groupsMap.has(g)) groupsMap.set(g, []);
      groupsMap.get(g).push(task);
    });

    const colCount = tableColumns.filter(c => c.visible).length;

    groupsMap.forEach((tasksInGroup, groupTitle) => {
      const card = document.createElement('div');
      card.className = 'list-group-card';
      card.oncontextmenu = (e) => {
        if (!e.target.closest('tr[draggable]')) {
          e.preventDefault();
          e.stopPropagation();
          window.openViewContextMenu(e, 'list', { swimlane: groupTitle });
        }
      };

      const doneCount = tasksInGroup.filter(t => t.status === 'done').length;
      const pct = tasksInGroup.length ? Math.round((doneCount / tasksInGroup.length) * 100) : 0;

      // Check if 2-level secondary grouping is active
      let bodyContentHtml = '';
      if (currentSecondaryGroupBy !== 'none' && currentSecondaryGroupBy !== currentGroupBy) {
        const subMap = new Map();
        tasksInGroup.forEach(t => {
          const subKey = getTaskGroup(t, currentSecondaryGroupBy);
          if (!subMap.has(subKey)) subMap.set(subKey, []);
          subMap.get(subKey).push(t);
        });

        subMap.forEach((subTasks, subTitle) => {
          bodyContentHtml += `
            <tr class="list-subgroup-row">
              <td colspan="${colCount + 2}" class="list-subgroup-cell">
                <div style="display:flex; align-items:center; gap:6px;">
                  <span>↳</span>
                  <span>${subTitle}</span>
                  <span style="font-weight:normal; opacity:0.75; font-size:10.5px;">(${subTasks.length} ${subTasks.length === 1 ? 'task' : 'tasks'})</span>
                </div>
              </td>
            </tr>
            ${subTasks.map(t => renderTableRowCells(t)).join('')}
          `;
        });
      } else {
        bodyContentHtml = tasksInGroup.map(t => renderTableRowCells(t)).join('');
      }

      const escapedGroup = groupTitle.replace(/'/g, "\\'");
      const safeGroupId = groupTitle.replace(/[^a-zA-Z0-9]/g, '_');
      const isInlineAddActive = (activeListInlineAddGroupId === safeGroupId);

      card.innerHTML = `
        <div class="list-group-header list-group-header-row">
          <div style="display:flex; align-items:center; gap:8px; font-weight:700; font-size:13px;">
            <span style="color:var(--text-muted); font-size:11px;">▼</span>
            <span style="display:inline-flex; align-items:center; gap:6px;">
              <span style="width:7px; height:7px; border-radius:50%; background:var(--brand-amber);"></span>
              <span>${groupTitle}</span>
            </span>
            <span style="font-size:11px; color:var(--text-muted); font-weight:normal;">(${tasksInGroup.length} tasks · ${pct}% done)</span>
            <button class="list-group-add-task-btn" 
                    type="button"
                    onclick="event.stopPropagation(); window.toggleListHeaderInlineAdd('${safeGroupId}', '${escapedGroup}')" 
                    title="Add task in ${escapeHtml(groupTitle)}" 
                    style="background:var(--brand-amber); color:#08090a; border:none; border-radius:4px; width:20px; height:20px; display:inline-flex; align-items:center; justify-content:center; font-weight:800; font-size:14px; cursor:pointer; line-height:1; transition:all 0.15s ease; box-shadow:0 1px 3px rgba(0,0,0,0.35); margin-left:6px;"
                    onmouseenter="this.style.filter='brightness(1.15)'; this.style.transform='scale(1.08)';"
                    onmouseleave="this.style.filter='none'; this.style.transform='scale(1)';"
                    aria-label="Add task in ${escapeHtml(groupTitle)}">
              +
            </button>
          </div>
          <div style="display:flex; gap:6px; align-items:center;">
            <button class="btn-secondary" style="padding:2px 8px; font-size:11px;" onclick="window.openAddTableColumnModal()">+ Add Column</button>
            <button class="btn-primary" style="padding:2px 10px; font-size:11px; font-weight:600; display:inline-flex; align-items:center; gap:4px; background:var(--brand-amber); color:#08090a; border:none; border-radius:var(--radius-sm); cursor:pointer;" onclick="window.toggleListHeaderInlineAdd('${safeGroupId}', '${escapedGroup}')" title="Quick Add Task">
              <span style="font-weight:800; font-size:13px; line-height:1;">+</span> Add Task
            </button>
            <button class="btn-icon-subtle danger" onclick="window.deleteSwimlaneGroup('${escapedGroup}')" style="width:24px; height:24px; padding:0; font-size:12px; font-weight:700; border-radius:4px;" title="Delete Board / Swimlane">✕</button>
          </div>
        </div>
        <div class="list-group-inline-add-box" id="list-inline-box-${safeGroupId}" style="display:${isInlineAddActive ? 'flex' : 'none'}; padding:8px 12px; background:var(--bg-surface-hover); border-bottom:1px solid rgba(245, 158, 11, 0.3); align-items:center; gap:8px;">
          <span style="background:var(--brand-amber); color:#08090a; border-radius:3px; width:18px; height:18px; display:inline-flex; align-items:center; justify-content:center; font-size:12px; font-weight:800; flex-shrink:0;">+</span>
          <input type="text" 
                 id="list-inline-input-${safeGroupId}" 
                 class="search-input list-inline-task-input" aria-label="New task title"
                 placeholder="Task title in '${escapeHtml(groupTitle)}' (Press Enter to add)..." 
                 onkeydown="window.handleListHeaderInlineKeydown(event, '${safeGroupId}', '${escapedGroup}')" 
                 style="flex:1; padding:6px 10px; font-size:12.5px; background:var(--bg-base); border:1px solid var(--border-subtle); border-radius:var(--radius-sm); color:var(--text-primary); outline:none;" />
          <div style="display:flex; gap:6px; align-items:center; flex-shrink:0;">
            <button type="button" class="btn-primary" onclick="window.submitListHeaderInlineTask('${safeGroupId}', '${escapedGroup}')" style="padding:4px 12px; font-size:11.5px; background:var(--brand-amber); color:#08090a; border:none; font-weight:700; border-radius:var(--radius-sm); cursor:pointer;">Add Task</button>
            <button type="button" class="btn-secondary" onclick="window.hideListHeaderInlineTask('${safeGroupId}')" style="padding:4px 8px; font-size:11.5px; border-radius:var(--radius-sm); cursor:pointer;">Cancel</button>
          </div>
        </div>
        <table class="task-table">
          <thead>
            ${renderTableHeaderHtml()}
          </thead>
          <tbody>
            ${bodyContentHtml}
            <tr class="list-quick-add-row" id="list-quick-add-${safeGroupId}" style="background:rgba(255,255,255,0.015); border-top:1px dashed var(--border-subtle);">
              <td style="width:36px; text-align:center; padding:6px 0;">
                <span style="background:var(--brand-amber); color:#08090a; border-radius:3px; width:18px; height:18px; display:inline-flex; align-items:center; justify-content:center; font-size:12px; font-weight:800; cursor:pointer;" onclick="window.submitInlineQuickTask(document.getElementById('list-input-${safeGroupId}'), '${escapedGroup}')" title="Add task">+</span>
              </td>
              <td colspan="${colCount + 1}" style="padding:4px 8px;">
                <div style="display:flex; align-items:center; gap:8px;">
                  <input type="text" 
                    id="list-input-${safeGroupId}" 
                    class="list-inline-add-input" aria-label="New task title"
                    data-list-name="${groupTitle}"
                    placeholder="+ Add task to '${groupTitle}' (Press Enter)..." 
                    onkeydown="if(event.key==='Enter'){event.preventDefault(); window.submitInlineQuickTask(this, '${escapedGroup}');}"
                    style="width:100%; background:transparent; border:none; outline:none; font-size:12.5px; color:var(--text-primary); padding:4px 0;"
                  />
                  <button type="button" class="btn-primary" onclick="window.submitInlineQuickTask(document.getElementById('list-input-${safeGroupId}'), '${escapedGroup}')" style="padding:2px 8px; font-size:11px; background:var(--brand-amber); color:#08090a; border:none; border-radius:3px; font-weight:700; cursor:pointer;">Add</button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      `;

      const listHeader = card.querySelector('.list-group-header');
      if (listHeader) {
        listHeader.ondragover = (e) => {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
          listHeader.classList.add('drag-over-active');
        };
        listHeader.ondragleave = () => {
          listHeader.classList.remove('drag-over-active');
        };
        listHeader.ondrop = async (e) => {
          e.preventDefault();
          listHeader.classList.remove('drag-over-active');
          const taskId = e.dataTransfer.getData('text/plain') || window.__draggedTaskId;
          if (taskId) {
            await window.moveTaskToBoard(taskId, groupTitle);
          }
        };
      }

      const tbody = card.querySelector('tbody');
      if (tbody) {
        tbody.ondragover = (e) => {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
          tbody.classList.add('drag-over-active');
        };
        tbody.ondragleave = () => {
          tbody.classList.remove('drag-over-active');
        };
        tbody.ondrop = (e) => {
          e.preventDefault();
          tbody.classList.remove('drag-over-active');
          const taskId = e.dataTransfer?.getData('text/plain') || window.__draggedTaskId;
          if (taskId) {
            const dragCtx = window.__draggedTaskContext;
            const isCross = (isSplitModeActive && dragCtx?.sourceView && dragCtx.sourceView !== 'list') || e.altKey;
            const groupProps = currentGroupBy === 'swimlane' ? { swimlane: groupTitle }
              : currentGroupBy === 'priority' ? { priority: groupTitle.toLowerCase() }
              : currentGroupBy === 'status' ? { status: groupTitle.toLowerCase().replace(' ', '_') } : {};
            if (isCross) {
              window.cloneTaskToView(taskId, `List (${groupTitle})`, groupProps);
            } else {
              // 1. Instant 0.0ms DOM Reparenting
              const rowEl = document.querySelector(`tr[data-task-id="${taskId}"]`);
              if (rowEl && tbody) {
                const quickAddRow = tbody.querySelector('tr.list-quick-add-row');
                if (quickAddRow && quickAddRow.parentNode === tbody) {
                  tbody.insertBefore(rowEl, quickAddRow);
                } else {
                  tbody.appendChild(rowEl);
                }
              }

              const localTask = (allLoadedTasks || []).find(t => t.id === taskId) || (activeTasks || []).find(t => t.id === taskId);
              if (localTask) {
                Object.assign(localTask, groupProps);
                saveCachedTasks(true);
              }

              window.updateListCounters();
              showToast(`Moved to "${groupTitle}"`, 'info');

              // 2. Background Sync
              fetch(`/api/workspaces/${activeWorkspaceId}/tasks/${taskId}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(groupProps),
              }).catch(() => {});
            }
          }
        };
      }

      groupedContainer.appendChild(card);
    });

    // Prominent "+ Create New List / Project" card at the bottom of the Lists view
    const addListCard = document.createElement('div');
    addListCard.className = 'list-add-new-group-card';
    addListCard.style.cssText = 'margin-top:18px; padding:12px 16px; border-radius:var(--radius-md); border:1px dashed var(--border-default); background:var(--bg-surface); display:flex; align-items:center; justify-content:space-between; gap:12px; transition:all 0.15s ease;';
    addListCard.innerHTML = `
      <div style="display:flex; align-items:center; gap:10px; flex:1;">
        <span style="display:inline-flex; align-items:center; color:var(--brand-amber);">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
        </span>
        <input type="text" 
          id="inline-new-list-input" aria-label="New list name"
          placeholder="New list name... (press Enter to create)" 
          onkeydown="if(event.key==='Enter'){event.preventDefault(); window.submitInlineCreateList(this);}"
          style="flex:1; background:transparent; border:none; outline:none; font-size:13px; font-weight:600; color:var(--text-primary);"
        />
      </div>
    `;
    groupedContainer.appendChild(addListCard);

    if (activeListInlineAddGroupId) {
      setTimeout(() => {
        const input = document.getElementById(`list-inline-input-${activeListInlineAddGroupId}`);
        if (input) input.focus();
      }, 30);
    }

  } else {
    if (groupedContainer) groupedContainer.style.display = 'none';
    if (flatTable) flatTable.style.display = 'table';
    
    const thead = flatTable.querySelector('thead');
    if (thead) thead.innerHTML = renderTableHeaderHtml();

    const tbody = document.getElementById('task-table-body');
    if (tbody) {
      if (tasksToRender.length === 0) {
        const colCount = tableColumns.filter(c => c.visible).length + 2;
        tbody.innerHTML = `
          <tr>
            <td colspan="${colCount}" style="text-align:center; padding:48px 16px; color:var(--text-muted);">
              <div style="display:flex; flex-direction:column; align-items:center; gap:8px;">
                <div style="opacity:0.6;">${window.getLineIcon('clipboard', 28)}</div>
                <div style="font-size:13.5px; font-weight:600; color:var(--text-primary);">No tasks found</div>
                <div style="font-size:12px; color:var(--text-secondary);">No tasks match your active filters, or this workspace is empty.</div>
                <button type="button" class="btn-primary" onclick="openCreateTaskModal()" style="margin-top:8px; font-size:12px; display:inline-flex; align-items:center; gap:4px;">
                  <span>+ Create New Task</span>
                </button>
              </div>
            </td>
          </tr>
        `;
      } else {
        tbody.innerHTML = tasksToRender.map(t => renderTableRowCells(t)).join('');
      }
      tbody.ondragover = (e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; };
      tbody.ondrop = async (e) => {
        e.preventDefault();
        const taskId = e.dataTransfer.getData('text/plain') || window.__draggedTaskId;
        if (taskId) {
          const dragCtx = window.__draggedTaskContext;
          const isCross = (isSplitModeActive && dragCtx?.sourceView && dragCtx.sourceView !== 'list') || e.altKey;
          if (isCross) {
            await window.cloneTaskToView(taskId, 'List Table', {});
          }
        }
      };
    }
  }
}

window.quickAddTaskInList = (listName, status = 'todo') => {
  if (typeof activeView !== 'undefined' && activeView === 'list') {
    const safeGroupId = (listName || '').replace(/[^a-zA-Z0-9]/g, '_');
    window.toggleListHeaderInlineAdd(safeGroupId, listName);
    return;
  }
  const defaultDates = window.getDefaultTaskDates ? window.getDefaultTaskDates() : { start_date: '', due_date: '', estimate_hours: 8 };
  openCreateTaskModal({
    swimlane: listName,
    status,
    start_date: defaultDates.start_date,
    due_date: defaultDates.due_date,
    estimate_hours: defaultDates.estimate_hours
  });
};

window.submitInlineQuickTask = async (inputEl, listName) => {
  const title = inputEl?.value?.trim();
  if (!title) return;
  inputEl.value = '';

  const defaultDates = window.getDefaultTaskDates ? window.getDefaultTaskDates() : { start_date: '', due_date: '', estimate_hours: 8 };
  const tempId = `tsk_${Date.now()}`;
  const newTask = {
    id: tempId,
    workspace_id: activeWorkspaceId,
    title,
    description: null,
    status: 'todo',
    priority: 'low',
    start_date: defaultDates.start_date,
    due_date: defaultDates.due_date,
    estimate_hours: defaultDates.estimate_hours,
    assignee_name: currentUserName || 'Vlad',
    swimlane: listName,
    tags: JSON.stringify([listName]),
    created_at: new Date().toISOString()
  };

  activeTasks.push(newTask);
  allLoadedTasks.push(newTask);
  renderList();
  renderKanban();
  renderGantt();

  try {
    const res = await fetch(`/api/workspaces/${activeWorkspaceId}/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title,
        status: 'todo',
        priority: 'low',
        start_date: defaultDates.start_date,
        due_date: defaultDates.due_date,
        estimate_hours: defaultDates.estimate_hours,
        assignee_name: currentUserName || 'Vlad',
        swimlane: listName,
        tags: [listName]
      })
    });
    const data = await res.json();
    if (data.task) {
      const idx = activeTasks.findIndex(t => t.id === tempId);
      if (idx !== -1) activeTasks[idx] = data.task;
      const allIdx = allLoadedTasks.findIndex(t => t.id === tempId);
      if (allIdx !== -1) allLoadedTasks[allIdx] = data.task;
    }
    showToast(`Task "${title}" added to ${listName}`, 'success');
  } catch (e) {
    showToast('Task added locally', 'info');
  }

  // Re-focus the input for rapid multi-task entry
  setTimeout(() => {
    const targetInput = document.querySelector(`input[data-list-name="${listName}"]`);
    if (targetInput) targetInput.focus();
  }, 50);
};

window.toggleListHeaderInlineAdd = (safeGroupId, groupTitle) => {
  if (activeListInlineAddGroupId === safeGroupId) {
    activeListInlineAddGroupId = null;
    const box = document.getElementById(`list-inline-box-${safeGroupId}`);
    if (box) box.style.display = 'none';
  } else {
    activeListInlineAddGroupId = safeGroupId;
    const box = document.getElementById(`list-inline-box-${safeGroupId}`);
    const input = document.getElementById(`list-inline-input-${safeGroupId}`);
    if (box && input) {
      box.style.display = 'flex';
      input.value = '';
      input.focus();
    } else {
      renderList();
    }
  }
};

window.hideListHeaderInlineTask = (safeGroupId) => {
  activeListInlineAddGroupId = null;
  const box = document.getElementById(`list-inline-box-${safeGroupId}`);
  if (box) box.style.display = 'none';
};

window.handleListHeaderInlineKeydown = (event, safeGroupId, groupTitle) => {
  if (event.key === 'Enter') {
    event.preventDefault();
    window.submitListHeaderInlineTask(safeGroupId, groupTitle);
  } else if (event.key === 'Escape') {
    event.preventDefault();
    window.hideListHeaderInlineTask(safeGroupId);
  }
};

window.submitListHeaderInlineTask = async (safeGroupId, listName) => {
  const input = document.getElementById(`list-inline-input-${safeGroupId}`);
  const title = input?.value?.trim();
  if (!title) return;
  input.value = '';

  activeListInlineAddGroupId = safeGroupId;
  await window.submitInlineQuickTask({ value: title }, listName);

  setTimeout(() => {
    const nextInput = document.getElementById(`list-inline-input-${safeGroupId}`);
    if (nextInput) nextInput.focus();
  }, 40);
};

window.submitInlineCreateList = (inputEl) => {
  let name = inputEl?.value?.trim();
  if (!name) {
    const fallback = document.getElementById('inline-new-list-input');
    name = fallback?.value?.trim();
  }

  if (!name) {
    const inp = inputEl || document.getElementById('inline-new-list-input');
    if (inp) inp.focus();
    window.openCreateSwimlaneModal();
    return;
  }

  if (inputEl) inputEl.value = '';
  const fallback = document.getElementById('inline-new-list-input');
  if (fallback) fallback.value = '';

  if (!customSwimlanes.includes(name)) {
    customSwimlanes.push(name);
    localStorage.setItem('pmtool_custom_swimlanes', JSON.stringify(customSwimlanes));
  }

  if (!tagDictionary.some(t => t.label.toLowerCase() === name.toLowerCase())) {
    const tagId = `tag_${name.toLowerCase().replace(/[^a-z0-9]/g, '_')}_${Date.now()}`;
    tagDictionary.push({
      id: tagId,
      label: name,
      color: '#38bdf8',
      category: 'initiative',
      parent_tag_id: null,
      meta_tags: ['initiative'],
      lead_role: 'Operations Lead',
      lead_user: currentUserName || 'Vlad',
      description: `Work list: ${name}`
    });
    saveTagDictionary();
  }

  populateSwimlaneSelects();

  currentGroupBy = 'swimlane';
  const sel = document.getElementById('list-group-by-select');
  if (sel) sel.value = 'swimlane';
  const ksel = document.getElementById('kanban-group-by-select');
  if (ksel) ksel.value = 'swimlane';

  applyFiltersAndRender();
  showToast(`New list created: "${name}"`, 'success');

  setTimeout(() => {
    const inlineInput = document.querySelector(`input[data-list-name="${name}"]`);
    if (inlineInput) {
      inlineInput.focus();
      inlineInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, 100);
};

window.openTaskDrawerById = (taskId) => {
  const t = (allLoadedTasks || []).find(x => x.id === taskId) || (activeTasks || []).find(x => x.id === taskId);
  if (t) openTaskDrawer(t);
};

// 6. GANTT CHART VIEW (Hierarchical Subtasks, From/To Date Ranges & Synchronized Scroll Lock)
let isGanttScrollLocked = localStorage.getItem('pmtool_gantt_scroll_locked') !== 'false';
window.isGanttScrollLocked = isGanttScrollLocked;
let isGanttSyncing = false;

window.toggleGanttScrollLock = () => {
  isGanttScrollLocked = !isGanttScrollLocked;
  window.isGanttScrollLocked = isGanttScrollLocked;
  localStorage.setItem('pmtool_gantt_scroll_locked', isGanttScrollLocked);

  const btn = document.getElementById('gantt-scroll-lock-btn');
  const icon = document.getElementById('gantt-lock-icon');
  const label = document.getElementById('gantt-lock-label');
  const headerBtn = document.getElementById('gantt-header-lock-btn');

  if (btn) btn.classList.toggle('active', isGanttScrollLocked);
  if (headerBtn) headerBtn.classList.toggle('active', isGanttScrollLocked);

  if (isGanttScrollLocked) {
    if (icon) {
      icon.innerHTML = `<rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path>`;
    }
    if (label) label.innerText = 'Scroll Locked';
    const sidebarBody = document.getElementById('gantt-sidebar-body');
    const timelineArea = document.getElementById('gantt-timeline-area');
    if (sidebarBody && timelineArea) {
      timelineArea.scrollTop = sidebarBody.scrollTop;
    }
    showToast('Timeline Scroll: Synchronized (Locked)', 'info');
  } else {
    if (icon) {
      icon.innerHTML = `<rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 9.9-1"></path>`;
    }
    if (label) label.innerText = 'Scroll Unlocked';
    showToast('Timeline Scroll: Independent (Unlocked)', 'info');
  }
};

function initGanttScrollSync() {
  const sidebarBody = document.getElementById('gantt-sidebar-body');
  const timelineArea = document.getElementById('gantt-timeline-area');
  if (!sidebarBody || !timelineArea) return;

  if (sidebarBody.__hasScrollSyncListener) return;
  sidebarBody.__hasScrollSyncListener = true;

  sidebarBody.addEventListener('scroll', () => {
    if (!isGanttScrollLocked || isGanttSyncing) return;
    isGanttSyncing = true;
    requestAnimationFrame(() => {
      timelineArea.scrollTop = sidebarBody.scrollTop;
      isGanttSyncing = false;
    });
  }, { passive: true });

  timelineArea.addEventListener('scroll', () => {
    if (!isGanttScrollLocked || isGanttSyncing) return;
    isGanttSyncing = true;
    requestAnimationFrame(() => {
      sidebarBody.scrollTop = timelineArea.scrollTop;
      isGanttSyncing = false;
    });
  }, { passive: true });
}

let ganttGroupingMode = 'swimlanes'; // 'swimlanes' | 'status' | 'priority' | 'flat'
let ganttCollapsedGroups = new Set();
let ganttCollapsedTaskSubtasks = new Set();
let ganttMilestonesOnly = false;
let ganttCriticalPathActive = false;
let ganttSidebarCustomWidth = Number(localStorage.getItem('pmtool_gantt_sidebar_width')) || 0;
let ganttInitialScrollDoneForWs = '';

window.getGanttTaskGroupKey = (task, mode = ganttGroupingMode) => {
  if (!task || mode === 'flat') return null;
  if (mode === 'status') {
    const st = (task.status || 'todo').toLowerCase().replace('-', '_');
    const statusLabels = {
      backlog: 'Backlog',
      todo: 'To Do',
      in_progress: 'In Progress',
      in_review: 'In Review',
      done: 'Done'
    };
    return statusLabels[st] || 'To Do';
  }
  if (mode === 'priority') {
    const pr = (task.priority || 'medium').toLowerCase();
    const prioLabels = {
      urgent: 'Urgent Priority',
      high: 'High Priority',
      medium: 'Medium Priority',
      low: 'Low Priority'
    };
    return prioLabels[pr] || 'Medium Priority';
  }
  return task.swimlane || 'General Tasks';
};

// ClickUp Rounded Orthogonal Stepped Dependency Path Builder
window.buildClickUpDependencyPath = (x1, y1, x2, y2, relType = 'FS', options = {}) => {
  const type = ['FS', 'SS', 'FF', 'SF'].includes(relType) ? relType : 'FS';
  const stub = options.stub || 16;
  const cornerRadius = options.cornerRadius ?? 6;
  const gutterOffset = options.gutterOffset || 22;

  // dir1: direction exiting source bar (+1 right for FS/FF, -1 left for SS/SF)
  const dir1 = (type === 'SS' || type === 'SF') ? -1 : 1;
  // dir2: outward normal of target port (-1 left port for FS/SS, +1 right port for FF/SF)
  const dir2 = (type === 'FF' || type === 'SF') ? 1 : -1;

  // Offset target endpoint slightly outside bar border so arrowhead tip lands cleanly on the edge
  const tipX = x2 + dir2 * 2;
  let pts = [];

  if (Math.abs(y2 - y1) < 2 && (tipX - x1) * dir1 >= 8 && dir2 === -dir1) {
    pts = [
      { x: x1, y: y1 },
      { x: tipX, y: y2 }
    ];
  } else if (type === 'FS') {
    if (tipX - x1 >= stub * 2) {
      const midX = Math.round(x1 + Math.max(stub, Math.min(28, (tipX - x1) * 0.5)));
      pts = [
        { x: x1, y: y1 },
        { x: midX, y: y1 },
        { x: midX, y: y2 },
        { x: tipX, y: y2 }
      ];
    } else {
      const outX = x1 + stub;
      const inX = tipX - stub;
      const detourY = Math.abs(y2 - y1) < 4
        ? (y1 + gutterOffset)
        : (y2 > y1 ? Math.max((y1 + y2) / 2, y2 - gutterOffset) : Math.min((y1 + y2) / 2, y2 + gutterOffset));
      pts = [
        { x: x1, y: y1 },
        { x: outX, y: y1 },
        { x: outX, y: detourY },
        { x: inX, y: detourY },
        { x: inX, y: y2 },
        { x: tipX, y: y2 }
      ];
    }
  } else if (type === 'SS') {
    const railX = Math.min(x1, tipX) - stub;
    pts = [
      { x: x1, y: y1 },
      { x: railX, y: y1 },
      { x: railX, y: y2 },
      { x: tipX, y: y2 }
    ];
  } else if (type === 'FF') {
    const railX = Math.max(x1, tipX) + stub;
    pts = [
      { x: x1, y: y1 },
      { x: railX, y: y1 },
      { x: railX, y: y2 },
      { x: tipX, y: y2 }
    ];
  } else {
    // SF: left port -> right port
    if (x1 - tipX >= stub * 2) {
      const midX = Math.round((x1 + tipX) * 0.5);
      pts = [
        { x: x1, y: y1 },
        { x: midX, y: y1 },
        { x: midX, y: y2 },
        { x: tipX, y: y2 }
      ];
    } else {
      const outX = x1 - stub;
      const inX = tipX + stub;
      const detourY = Math.abs(y2 - y1) < 4
        ? (y1 + gutterOffset)
        : (y2 > y1 ? Math.max((y1 + y2) / 2, y2 - gutterOffset) : Math.min((y1 + y2) / 2, y2 + gutterOffset));
      pts = [
        { x: x1, y: y1 },
        { x: outX, y: y1 },
        { x: outX, y: detourY },
        { x: inX, y: detourY },
        { x: inX, y: y2 },
        { x: tipX, y: y2 }
      ];
    }
  }

  // Build SVG path with smooth rounded 90-degree corners
  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const prev = pts[i - 1];
    const curr = pts[i];
    const next = pts[i + 1];
    const v1x = curr.x - prev.x;
    const v1y = curr.y - prev.y;
    const len1 = Math.hypot(v1x, v1y);
    const v2x = next.x - curr.x;
    const v2y = next.y - curr.y;
    const len2 = Math.hypot(v2x, v2y);

    if (len1 < 1 || len2 < 1) {
      d += ` L ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`;
      continue;
    }
    const r = Math.min(cornerRadius, len1 / 2, len2 / 2);
    if (r < 1) {
      d += ` L ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`;
    } else {
      const sx = curr.x - (v1x / len1) * r;
      const sy = curr.y - (v1y / len1) * r;
      const ex = curr.x + (v2x / len2) * r;
      const ey = curr.y + (v2y / len2) * r;
      d += ` L ${sx.toFixed(1)} ${sy.toFixed(1)} Q ${curr.x.toFixed(1)} ${curr.y.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`;
    }
  }
  const lastPt = pts[pts.length - 1];
  d += ` L ${lastPt.x.toFixed(1)} ${lastPt.y.toFixed(1)}`;

  // Compute optimal badge placement on the middle segment so it never covers task bars
  let badgeX = (x1 + tipX) / 2;
  let badgeY = (y1 + y2) / 2;
  if (pts.length === 4) {
    badgeX = (pts[1].x + pts[2].x) / 2;
    badgeY = (pts[1].y + pts[2].y) / 2;
  } else if (pts.length === 6) {
    badgeX = (pts[2].x + pts[3].x) / 2;
    badgeY = (pts[2].y + pts[3].y) / 2;
  }

  return { d, badgeX, badgeY, waypoints: pts };
};

// Compute Critical Path (longest dependent duration chain) across tasks
window.computeGanttCriticalPath = (tasksList) => {
  const pool = Array.isArray(tasksList) && tasksList.length ? tasksList : (activeTasks || []);
  const byId = new Map();
  pool.forEach(t => { if (t && t.id) byId.set(t.id, t); });

  const memo = new Map();
  const visiting = new Set();

  const getTaskDays = (t) => {
    const s = window.parseLocalDate(t?.start_date || t?.due_date);
    const e = window.parseLocalDate(t?.due_date || t?.start_date);
    if (s && e) return Math.max(1, Math.abs(window.diffLocalDays(s, e)) + 1);
    return Math.max(1, Math.round((Number(t?.estimate_hours) || 8) / 8));
  };

  const dfs = (taskId) => {
    if (memo.has(taskId)) return memo.get(taskId);
    if (visiting.has(taskId)) return { cost: 0, chain: [taskId], edges: [] };
    visiting.add(taskId);

    const task = byId.get(taskId);
    if (!task) {
      visiting.delete(taskId);
      return { cost: 0, chain: [], edges: [] };
    }

    const ownDays = getTaskDays(task);
    const deps = window.getEffectiveTaskDependencies(task, pool).filter(d => byId.has(d.taskId));
    let bestSub = { cost: 0, chain: [], edges: [] };

    deps.forEach(dep => {
      const sub = dfs(dep.taskId);
      const candidateCost = sub.cost + Math.max(0, Number(dep.lag) || 0) + 1;
      if (candidateCost > bestSub.cost) {
        bestSub = {
          cost: candidateCost,
          chain: sub.chain,
          edges: [...sub.edges, `${dep.taskId}->${taskId}`]
        };
      }
    });

    visiting.delete(taskId);
    const res = {
      cost: ownDays + bestSub.cost,
      chain: [...bestSub.chain, taskId],
      edges: bestSub.edges
    };
    memo.set(taskId, res);
    return res;
  };

  let bestOverall = { cost: 0, chain: [], edges: [] };
  pool.forEach(t => {
    const r = dfs(t.id);
    if (r.edges.length > 0 && r.cost > bestOverall.cost) {
      bestOverall = r;
    }
  });

  // Fallback: if no explicit dependency edges exist yet, mark urgent/longest tasks
  if (bestOverall.chain.length === 0 && pool.length > 0) {
    let longestTask = pool[0];
    let maxD = 0;
    pool.forEach(t => {
      const d = getTaskDays(t);
      if (d > maxD) { maxD = d; longestTask = t; }
    });
    if (longestTask) bestOverall.chain = [longestTask.id];
  }

  return {
    taskIds: new Set(bestOverall.chain),
    edgeKeys: new Set(bestOverall.edges),
    totalCostDays: bestOverall.cost
  };
};

const ganttPlannerStates = new Map();

function ganttProjectName(value) {
  return String(value || 'General').trim() || 'General';
}

function getGanttPlannerState() {
  if (!ganttPlannerStates.has(activeWorkspaceId)) {
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(`pmtool_gantt_plan_${activeWorkspaceId}`) || '{}'); } catch (e) {}
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) saved = {};
    ganttPlannerStates.set(activeWorkspaceId, {
      project: typeof saved.project === 'string' ? saved.project : '',
      projects: Array.isArray(saved.projects) ? saved.projects.filter(p => typeof p === 'string') : [],
      drafts: new Map(), taskDrafts: new Map(), pending: new Set()
    });
  }
  return ganttPlannerStates.get(activeWorkspaceId);
}

function persistGanttPlannerState(state) {
  try { localStorage.setItem(`pmtool_gantt_plan_${activeWorkspaceId}`, JSON.stringify({ project: state.project, projects: state.projects })); } catch (e) {}
}

function showGanttMessage(message, error = false) {
  const status = document.getElementById('gantt-message');
  if (!status) return;
  status.textContent = message;
  status.classList.toggle('is-error', error);
}

function initGanttPlanner() {
  const select = document.getElementById('gantt-project-select');
  if (!select) return;
  const state = getGanttPlannerState();
  const names = new Set([...state.projects, ...allLoadedTasks.map(t => ganttProjectName(t.swimlane))]);
  if (state.project) names.add(state.project);
  select.replaceChildren(new Option('Toate proiectele', ''));
  [...names].sort((a, b) => a.localeCompare(b)).forEach(name => select.append(new Option(name, name)));
  select.value = state.project;
  select.onchange = () => {
    state.project = select.value;
    persistGanttPlannerState(state);
    showGanttMessage('');
    renderGantt();
  };
  const planForm = document.getElementById('gantt-new-plan-form');
  document.getElementById('gantt-new-plan-btn').onclick = () => {
    planForm.hidden = false;
    document.getElementById('gantt-new-plan-name').focus();
  };
  document.getElementById('gantt-cancel-plan-btn').onclick = () => { planForm.hidden = true; };
  planForm.onsubmit = event => {
    event.preventDefault();
    const input = document.getElementById('gantt-new-plan-name');
    const project = input.value.trim();
    if (!project) { input.focus(); return; }
    if (!state.projects.includes(project)) state.projects.push(project);
    if (!customSwimlanes.includes(project)) customSwimlanes.push(project);
    state.project = project;
    persistGanttPlannerState(state);
    planForm.hidden = true;
    input.value = '';
    renderGantt();
    renderSidebarBoardsList();
    showGanttMessage('Planul este pregătit. Adaugă prima activitate cu datele ei.');
    document.querySelector('#gantt-new-task-row [data-field="title"]')?.focus();
  };
  document.getElementById('gantt-add-activity-btn').onclick = () => {
    if (!state.project) {
      showGanttMessage('Alege un proiect sau creează un plan pentru activitatea nouă.', true);
      select.focus();
      return;
    }
    const input = document.querySelector('#gantt-new-task-row [data-field="title"]');
    input?.scrollIntoView({ block: 'nearest' });
    input?.focus();
  };
}

async function saveGanttActivity(task, fields, project, draft = null) {
  const workspace = activeWorkspaceId;
  const state = getGanttPlannerState();
  const saveKey = task ? task.id : `new:${project}`;
  if (state.pending.has(saveKey)) throw new Error('Activitatea se salvează deja. Așteaptă confirmarea.');
  if (!task && !project) throw new Error('Alege proiectul activității.');
  const path = `/api/workspaces/${workspace}/tasks${task ? `/${task.id}` : ''}`;
  const position = Math.max(-1024, ...allLoadedTasks.filter(t => ganttProjectName(t.swimlane) === project).map(t => Number(t.position) || 0)) + 1024;
  const body = task ? fields : { ...fields, swimlane: project, position, status: 'todo', priority: 'medium', show_on_gantt: 1 };
  state.pending.add(saveKey);
  let data;
  try {
    const response = await fetch(path, { method: task ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    data = await response.json().catch(() => ({}));
    if (!response.ok || !data.task?.id) throw new Error(data.error || 'Activitatea nu s-a salvat. Încearcă din nou.');
  } catch (error) {
    state.pending.delete(saveKey);
    if (activeWorkspaceId === workspace) renderGantt();
    throw error;
  }
  state.pending.delete(saveKey);
  if (activeWorkspaceId !== workspace) return;
  const index = allLoadedTasks.findIndex(t => t.id === data.task.id);
  if (index >= 0) allLoadedTasks[index] = { ...allLoadedTasks[index], ...data.task };
  else allLoadedTasks.push(data.task);
  if (draft) getGanttPlannerState().drafts.delete(project);
  if (task) getGanttPlannerState().taskDrafts.delete(task.id);
  saveCachedTasks(true);
  applyFiltersAndRender();
  showGanttMessage(`Activitatea „${data.task.title}” a fost salvată.`);
  if (!task) document.querySelector('#gantt-new-task-row [data-field="title"]')?.focus();
}

function appendGanttActivityForm(sidebarBody) {
  const state = getGanttPlannerState();
  const row = document.createElement('div');
  row.id = 'gantt-new-task-row';
  row.className = 'gantt-create-row';
  if (!state.project) {
    row.classList.add('gantt-choose-project');
    row.textContent = 'Alege un proiect mai sus sau creează un plan nou pentru a adăuga activități.';
  } else {
    if (!state.drafts.has(state.project)) state.drafts.set(state.project, { title: '', assignee_id: '', start_date: '', due_date: '' });
    const project = state.project;
    const draft = state.drafts.get(project);
    row.append(createGanttEditorRow(null, {
      members: teamMembers || [], draft, saving: state.pending.has(`new:${project}`), onMessage: showGanttMessage,
      onSave: fields => saveGanttActivity(null, fields, project, draft)
    }));
  }
  sidebarBody.append(row);
}

function initGanttSidebarResizer() {
  const resizer = document.getElementById('gantt-sidebar-resizer');
  const sidebar = document.getElementById('gantt-task-sidebar') || document.querySelector('.gantt-task-sidebar');
  if (!resizer || !sidebar) return;

  if (ganttSidebarCustomWidth >= 560 && ganttSidebarCustomWidth <= 900) {
    sidebar.style.width = `${ganttSidebarCustomWidth}px`;
    sidebar.style.minWidth = `${ganttSidebarCustomWidth}px`;
    sidebar.style.maxWidth = `${ganttSidebarCustomWidth}px`;
  }

  if (resizer.__hasResizeListener) return;
  resizer.__hasResizeListener = true;

  resizer.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    resizer.classList.add('is-resizing');
    const startX = e.clientX;
    const startWidth = sidebar.getBoundingClientRect().width;

    const onMove = (moveEvt) => {
      const nextW = Math.max(560, Math.min(900, Math.round(startWidth + (moveEvt.clientX - startX))));
      ganttSidebarCustomWidth = nextW;
      sidebar.style.width = `${nextW}px`;
      sidebar.style.minWidth = `${nextW}px`;
      sidebar.style.maxWidth = `${nextW}px`;
    };

    const onUp = () => {
      resizer.classList.remove('is-resizing');
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      try { localStorage.setItem('pmtool_gantt_sidebar_width', String(ganttSidebarCustomWidth)); } catch (err) {}
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  });
}

function initGantt() {
  window.setGanttZoom = (mode) => {
    const validModes = ['days', 'weeks', 'months', 'quarters'];
    ganttZoomMode = validModes.includes(mode) ? mode : 'days';
    document.querySelectorAll('.gantt-zoom-btn').forEach(b => b.classList.remove('active'));
    document.getElementById(`gantt-zoom-${ganttZoomMode}`)?.classList.add('active');
    renderGantt();
  };
  window.setGanttZoomMode = window.setGanttZoom;

  const ganttGroupModes = ['swimlanes', 'status', 'priority', 'flat'];
  const ganttGroupLabels = {
    swimlanes: 'Grouped: Swimlanes',
    status: 'Grouped: Status',
    priority: 'Grouped: Priority',
    flat: 'Flat Sequence'
  };

  window.setGanttGrouping = (mode) => {
    ganttGroupingMode = ganttGroupModes.includes(mode) ? mode : 'swimlanes';
    window.ganttGroupingMode = ganttGroupingMode;
    const label = document.getElementById('gantt-grouping-label');
    if (label) label.innerText = ganttGroupLabels[ganttGroupingMode] || 'Grouped: Swimlanes';
    renderGantt();
  };

  window.toggleGanttGrouping = () => {
    const idx = ganttGroupModes.indexOf(ganttGroupingMode);
    const nextMode = ganttGroupModes[(idx + 1) % ganttGroupModes.length];
    window.setGanttGrouping(nextMode);
  };

  window.toggleGanttSubtasks = (checked) => {
    ganttShowSubtasks = typeof checked === 'boolean' ? checked : !ganttShowSubtasks;
    const btn = document.getElementById('gantt-toggle-subtasks-btn');
    if (btn) btn.classList.toggle('active', ganttShowSubtasks);
    renderGantt();
  };

  window.toggleGanttTaskSubtasksCollapse = (taskId, e) => {
    if (e) e.stopPropagation();
    if (ganttCollapsedTaskSubtasks.has(taskId)) {
      ganttCollapsedTaskSubtasks.delete(taskId);
    } else {
      ganttCollapsedTaskSubtasks.add(taskId);
    }
    renderGantt();
  };

  window.toggleGanttMilestonesOnly = () => {
    ganttMilestonesOnly = !ganttMilestonesOnly;
    const btn = document.getElementById('gantt-milestones-only-btn');
    if (btn) btn.classList.toggle('active', ganttMilestonesOnly);
    renderGantt();
  };

  window.toggleGanttCriticalPath = () => {
    ganttCriticalPathActive = !ganttCriticalPathActive;
    const btn = document.getElementById('gantt-critical-path-btn');
    if (btn) btn.classList.toggle('active', ganttCriticalPathActive);
    renderGantt();
    if (ganttCriticalPathActive) {
      const cp = window.computeGanttCriticalPath(activeTasks);
      showToast(`Critical Path active: ${cp.taskIds.size} bottleneck task${cp.taskIds.size === 1 ? '' : 's'} highlighted`, 'info');
    } else {
      showToast('Critical Path filter turned off', 'info');
    }
  };

  window.toggleGanttGroupCollapse = (groupName) => {
    if (ganttCollapsedGroups.has(groupName)) {
      ganttCollapsedGroups.delete(groupName);
    } else {
      ganttCollapsedGroups.add(groupName);
    }
    renderGantt();
  };

  window.ganttScrollToToday = () => {
    const timelineArea = document.getElementById('gantt-timeline-area');
    if (!timelineArea) return;
    const todayMarker = document.getElementById('gantt-today-marker-line') || document.querySelector('.gantt-grid-col-line.is-today');
    if (todayMarker) {
      const left = parseFloat(todayMarker.style.left) || todayMarker.offsetLeft || 0;
      timelineArea.scrollTo({ left: Math.max(0, left - timelineArea.clientWidth / 2 + 80), behavior: 'smooth' });
      return;
    }
    const firstBar = document.querySelector('#gantt-timeline-body .gantt-bar, #gantt-timeline-body .gantt-milestone-marker');
    if (firstBar) {
      const left = parseFloat(firstBar.style.left) || 0;
      timelineArea.scrollTo({ left: Math.max(0, left - 120), behavior: 'smooth' });
    }
  };
  window.jumpGanttToToday = window.ganttScrollToToday;

  window.autoScheduleGanttDependencies = async () => {
    const pool = (allLoadedTasks && allLoadedTasks.length) ? allLoadedTasks : (activeTasks || []);
    if (!window.cascadePrimaveraSchedule || !pool.length) return;

    // Topological pass: roots first, then all tasks to resolve multi-hop chains
    let totalShifted = 0;
    const roots = pool.filter(t => window.getEffectiveTaskDependencies(t, pool).length === 0);
    roots.forEach(t => { totalShifted += (window.cascadePrimaveraSchedule(t.id, new Set()) || 0); });
    pool.forEach(t => { totalShifted += (window.cascadePrimaveraSchedule(t.id, new Set()) || 0); });

    saveCachedTasks(true);
    renderGantt();
    if (activeView === 'list') renderList();
    showToast(
      totalShifted > 0
        ? `Auto-scheduled ${totalShifted} dependent task${totalShifted === 1 ? '' : 's'} along critical path`
        : 'All dependent task dates are aligned with prerequisites',
      'success'
    );
  };

  window.autoLinkGanttSequentialTasks = async () => {
    const pool = (activeTasks && activeTasks.length) ? activeTasks : (allLoadedTasks || []);
    if (pool.length < 2) {
      showToast('Need at least 2 tasks on the timeline to chain dependencies', 'info');
      return;
    }

    const groups = {};
    pool.forEach(t => {
      const key = window.getGanttTaskGroupKey(t, ganttGroupingMode) || '__all__';
      if (!groups[key]) groups[key] = [];
      groups[key].push(t);
    });

    let addedCount = 0;
    const patchPromises = [];

    Object.values(groups).forEach(groupTasks => {
      if (groupTasks.length < 2) return;
      const ordered = [...groupTasks].sort((a, b) => {
        const da = window.parseLocalDate(a.start_date || a.due_date)?.getTime() || 0;
        const db = window.parseLocalDate(b.start_date || b.due_date)?.getTime() || 0;
        if (da !== db) return da - db;
        return (a.position || 0) - (b.position || 0);
      });

      for (let i = 0; i < ordered.length - 1; i++) {
        const src = ordered[i];
        const tgt = ordered[i + 1];
        const existingDeps = window.normalizeTaskDependencies(tgt.depends_on);
        const reverseDeps = window.normalizeTaskDependencies(src.depends_on);
        if (existingDeps.some(d => d.taskId === src.id) || reverseDeps.some(d => d.taskId === tgt.id)) {
          continue;
        }
        existingDeps.push({ taskId: src.id, type: 'FS', strictness: 'hard', lag: 0 });
        const serialized = JSON.stringify(existingDeps);
        tgt.depends_on = existingDeps;
        const loadedCopy = (allLoadedTasks || []).find(x => x.id === tgt.id);
        if (loadedCopy) loadedCopy.depends_on = existingDeps;
        addedCount++;

        patchPromises.push(
          fetch(`/api/workspaces/${activeWorkspaceId}/tasks/${tgt.id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ depends_on: serialized })
          }).catch(() => {})
        );
      }
    });

    if (addedCount > 0) {
      saveCachedTasks(true);
      renderGantt();
      await Promise.all(patchPromises);
      showToast(`Chained ${addedCount} Finish-to-Start (FS) dependency link${addedCount === 1 ? '' : 's'}!`, 'success');
    } else {
      showToast('Sequential tasks are already linked with dependencies', 'info');
    }
  };

  initGanttScrollSync();
  initGanttSidebarResizer();
}

window.closeGanttDependencyPopover = () => {
  const existing = document.getElementById('gantt-dep-popover');
  if (existing) existing.remove();
};

window.openGanttDependencyPopover = (srcTaskId, tgtTaskId, clientX, clientY) => {
  window.closeGanttDependencyPopover();
  const pool = (allLoadedTasks && allLoadedTasks.length) ? allLoadedTasks : (activeTasks || []);
  const srcTask = pool.find(t => t.id === srcTaskId) || (activeTasks || []).find(t => t.id === srcTaskId);
  const tgtTask = pool.find(t => t.id === tgtTaskId) || (activeTasks || []).find(t => t.id === tgtTaskId);
  if (!srcTask || !tgtTask) return;

  const deps = window.getEffectiveTaskDependencies(tgtTask, pool);
  const dep = deps.find(d => d.taskId === srcTaskId) || { taskId: srcTaskId, type: 'FS', strictness: 'hard', lag: 0 };
  const isConflict = dep.strictness === 'hard' && window.isDependencyViolated(srcTask, tgtTask, dep);

  const pop = document.createElement('div');
  pop.id = 'gantt-dep-popover';
  pop.className = 'gantt-dep-popover';

  const left = Math.min(window.innerWidth - 296, Math.max(12, clientX - 140));
  const top = Math.min(window.innerHeight - 280, Math.max(12, clientY + 12));
  pop.style.left = `${left}px`;
  pop.style.top = `${top}px`;

  const saveUpdatedDep = async (mutateFn) => {
    let explicitDeps = window.normalizeTaskDependencies(tgtTask.depends_on);
    let idx = explicitDeps.findIndex(d => d.taskId === srcTaskId);
    if (idx === -1) {
      explicitDeps.push({ taskId: srcTaskId, type: dep.type || 'FS', strictness: dep.strictness || 'hard', lag: dep.lag || 0 });
      idx = explicitDeps.length - 1;
    }
    const shouldKeep = mutateFn(explicitDeps[idx], explicitDeps, idx);
    if (shouldKeep === false) {
      explicitDeps.splice(idx, 1);
      // Also strip inferred lineage tag if present
      try {
        let tTags = typeof tgtTask.tags === 'string' ? JSON.parse(tgtTask.tags) : (tgtTask.tags || []);
        if (Array.isArray(tTags)) {
          const srcPrefix = srcTask.title.substring(0, 20).toLowerCase();
          tTags = tTags.filter(tg => !(typeof tg === 'string' && /^(from|blocked-by):/i.test(tg) && tg.toLowerCase().includes(srcPrefix)));
          tgtTask.tags = tTags;
        }
      } catch (e) {}
    }

    tgtTask.depends_on = explicitDeps;
    const activeCopy = (activeTasks || []).find(t => t.id === tgtTask.id);
    if (activeCopy && activeCopy !== tgtTask) activeCopy.depends_on = explicitDeps;
    const loadedCopy = (allLoadedTasks || []).find(t => t.id === tgtTask.id);
    if (loadedCopy && loadedCopy !== tgtTask) loadedCopy.depends_on = explicitDeps;

    saveCachedTasks(true);
    renderGantt();

    try {
      await fetch(`/api/workspaces/${activeWorkspaceId}/tasks/${tgtTask.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          depends_on: JSON.stringify(explicitDeps),
          tags: typeof tgtTask.tags === 'string' ? tgtTask.tags : JSON.stringify(tgtTask.tags || [])
        })
      });
    } catch (e) {}
  };

  pop.innerHTML = `
    <div style="display:flex; align-items:center; justify-content:space-between; border-bottom:1px solid var(--border-subtle); padding-bottom:6px;">
      <span style="font-weight:700; font-size:11px; text-transform:uppercase; letter-spacing:0.04em; color:var(--brand-amber);">Dependency Link</span>
      <button type="button" class="btn-icon-subtle" onclick="window.closeGanttDependencyPopover()" style="padding:2px 5px; font-size:13px;">×</button>
    </div>
    <div style="display:flex; flex-direction:column; gap:4px; font-size:11.5px; background:var(--bg-surface); padding:8px; border-radius:6px; border:1px solid var(--border-subtle);">
      <div style="display:flex; align-items:center; gap:6px; overflow:hidden;">
        <span style="color:#38bdf8; font-weight:700; font-size:10px; flex-shrink:0;">FROM</span>
        <span style="font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;" title="${escapeHtml(srcTask.title)}">${escapeHtml(srcTask.title)}</span>
      </div>
      <div style="display:flex; align-items:center; gap:6px; overflow:hidden;">
        <span style="color:#f59e0b; font-weight:700; font-size:10px; flex-shrink:0;">TO</span>
        <span style="font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;" title="${escapeHtml(tgtTask.title)}">${escapeHtml(tgtTask.title)}</span>
      </div>
    </div>
    ${isConflict ? `
      <div style="display:flex; align-items:center; justify-content:space-between; gap:6px; padding:6px 8px; border-radius:6px; background:rgba(244,63,94,0.12); border:1px solid rgba(244,63,94,0.4); color:#f43f5e; font-size:11px;">
        <span>⚠ Schedule overlap conflict</span>
        <button type="button" id="gantt-dep-pop-resolve" style="background:#f43f5e; color:#fff; border:none; border-radius:4px; padding:2px 7px; font-size:10.5px; font-weight:700; cursor:pointer;">Auto-Fix</button>
      </div>
    ` : ''}
    <div>
      <div style="font-size:10.5px; color:var(--text-muted); margin-bottom:4px; font-weight:600;">Relationship Type</div>
      <div style="display:grid; grid-template-columns:repeat(4, 1fr); gap:4px;">
        ${['FS', 'SS', 'FF', 'SF'].map(t => `
          <button type="button" class="gantt-dep-type-opt" data-rel="${t}" style="padding:4px 0; font-size:11px; font-weight:700; font-family:var(--font-mono); border-radius:4px; cursor:pointer; border:1px solid ${dep.type === t ? 'var(--brand-amber)' : 'var(--border-subtle)'}; background:${dep.type === t ? 'var(--brand-amber-tint)' : 'var(--bg-surface)'}; color:${dep.type === t ? 'var(--brand-amber)' : 'var(--text-secondary)'};">${t}</button>
        `).join('')}
      </div>
    </div>
    <div style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
      <div style="flex:1;">
        <div style="font-size:10.5px; color:var(--text-muted); margin-bottom:4px; font-weight:600;">Mode</div>
        <select id="gantt-dep-pop-strictness" style="width:100%; padding:4px 6px; font-size:11px; border-radius:4px; background:var(--bg-surface); color:var(--text-primary); border:1px solid var(--border-default);">
          <option value="hard" ${dep.strictness === 'hard' ? 'selected' : ''}>⛔ Blocking (Hard)</option>
          <option value="soft" ${dep.strictness === 'soft' ? 'selected' : ''}>🔗 Waiting (Soft)</option>
        </select>
      </div>
      <div style="width:88px;">
        <div style="font-size:10.5px; color:var(--text-muted); margin-bottom:4px; font-weight:600;">Lag (days)</div>
        <input type="number" id="gantt-dep-pop-lag" value="${Number(dep.lag) || 0}" min="-30" max="90" style="width:100%; padding:4px 6px; font-size:11px; font-family:var(--font-mono); border-radius:4px; background:var(--bg-surface); color:var(--text-primary); border:1px solid var(--border-default);">
      </div>
    </div>
    <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; padding-top:4px; border-top:1px solid var(--border-subtle);">
      <button type="button" id="gantt-dep-pop-open-task" class="btn-secondary" style="font-size:11px; padding:4px 8px;">Inspect Task</button>
      <button type="button" id="gantt-dep-pop-delete" style="background:rgba(239,68,68,0.14); color:#ef4444; border:1px solid rgba(239,68,68,0.35); border-radius:4px; padding:4px 10px; font-size:11px; font-weight:600; cursor:pointer;">Unlink ×</button>
    </div>
  `;

  document.body.appendChild(pop);

  pop.querySelectorAll('.gantt-dep-type-opt').forEach(btn => {
    btn.onclick = async () => {
      const nextRel = btn.getAttribute('data-rel') || 'FS';
      dep.type = nextRel;
      await saveUpdatedDep(item => { item.type = nextRel; return true; });
      window.openGanttDependencyPopover(srcTaskId, tgtTaskId, clientX, clientY);
    };
  });

  const strictSelect = pop.querySelector('#gantt-dep-pop-strictness');
  if (strictSelect) {
    strictSelect.onchange = async () => {
      dep.strictness = strictSelect.value === 'soft' ? 'soft' : 'hard';
      await saveUpdatedDep(item => { item.strictness = dep.strictness; return true; });
      window.openGanttDependencyPopover(srcTaskId, tgtTaskId, clientX, clientY);
    };
  }

  const lagInput = pop.querySelector('#gantt-dep-pop-lag');
  if (lagInput) {
    lagInput.onchange = async () => {
      dep.lag = Number(lagInput.value) || 0;
      await saveUpdatedDep(item => { item.lag = dep.lag; return true; });
      window.openGanttDependencyPopover(srcTaskId, tgtTaskId, clientX, clientY);
    };
  }

  const resolveBtn = pop.querySelector('#gantt-dep-pop-resolve');
  if (resolveBtn) {
    resolveBtn.onclick = () => {
      window.cascadePrimaveraSchedule(srcTaskId, new Set());
      saveCachedTasks(true);
      window.closeGanttDependencyPopover();
      renderGantt();
      showToast(`Resolved schedule overlap for "${tgtTask.title}"`, 'success');
    };
  }

  const openTaskBtn = pop.querySelector('#gantt-dep-pop-open-task');
  if (openTaskBtn) {
    openTaskBtn.onclick = () => {
      window.closeGanttDependencyPopover();
      openTaskDrawer(tgtTask);
    };
  }

  const delBtn = pop.querySelector('#gantt-dep-pop-delete');
  if (delBtn) {
    delBtn.onclick = async () => {
      window.closeGanttDependencyPopover();
      await saveUpdatedDep(() => false);
      showToast(`Removed dependency "${srcTask.title}" → "${tgtTask.title}"`, 'info');
    };
  }

  setTimeout(() => {
    const outsideClick = (evt) => {
      if (!pop.contains(evt.target)) {
        window.closeGanttDependencyPopover();
        document.removeEventListener('pointerdown', outsideClick);
      }
    };
    document.addEventListener('pointerdown', outsideClick);
  }, 20);
};

window.renderGantt = renderGantt;
function renderGantt() {
  const focusedInput = document.activeElement;
  const focusedTaskId = focusedInput?.closest('.gantt-sidebar-row')?.dataset.taskId;
  const focusedField = focusedInput?.dataset.field;
  const focusedSelection = focusedInput?.tagName === 'INPUT' && focusedInput.type === 'text'
    ? [focusedInput.selectionStart, focusedInput.selectionEnd] : null;
  initGanttPlanner();
  initGanttScrollSync();
  initGanttSidebarResizer();
  window.closeGanttDependencyPopover?.();

  const sidebarBody = document.getElementById('gantt-sidebar-body');
  const scaleHeader = document.getElementById('gantt-scale-header');
  const timelineBody = document.getElementById('gantt-timeline-body');
  const timelineArea = document.getElementById('gantt-timeline-area');

  if (!sidebarBody || !scaleHeader || !timelineBody) return;
  sidebarBody.innerHTML = '';
  scaleHeader.innerHTML = '';

  // Keep #gantt-grid-lines intact while clearing previous rows/overlays
  let gridLines = document.getElementById('gantt-grid-lines');
  if (!gridLines) {
    gridLines = document.createElement('div');
    gridLines.className = 'gantt-grid-column-lines';
    gridLines.id = 'gantt-grid-lines';
  }
  Array.from(timelineBody.children).forEach(el => {
    if (el.id !== 'gantt-grid-lines') el.remove();
  });
  if (gridLines.parentElement !== timelineBody) timelineBody.prepend(gridLines);
  gridLines.innerHTML = '';

  timelineBody.classList.toggle('gantt-critical-path-mode', ganttCriticalPathActive);

  // Filter Tasks
  const selectedProject = getGanttPlannerState().project;
  let displayTasks = selectedProject ? getFilteredWorkspaceTasks(selectedProject) : [...activeTasks];
  if (ganttMilestonesOnly) {
    displayTasks = displayTasks.filter(t => t.is_milestone || (t.start_date && t.start_date === t.due_date) || (t.tags && t.tags.includes('milestone')));
  }

  const isQuarters = ganttZoomMode === 'quarters';
  const isMonths = ganttZoomMode === 'months';
  const isWeeks = ganttZoomMode === 'weeks';
  const colWidth = isQuarters ? 260 : (isMonths ? 220 : (isWeeks ? 140 : 46));
  const dayUnitPx = isQuarters ? (colWidth / 91.25) : (isMonths ? (colWidth / 30.4375) : (isWeeks ? (colWidth / 7) : colWidth));

  // Compute dynamic date window so NO task is ever rendered at negative X off-screen
  const todayDate = window.parseLocalDate(new Date());
  const todayStr = window.toLocalDateStr(todayDate);

  let minTaskDate = null;
  let maxTaskDate = null;
  displayTasks.forEach(t => {
    const s = window.parseLocalDate(t.start_date || t.due_date);
    const e = window.parseLocalDate(t.due_date || t.start_date);
    if (s && (!minTaskDate || s < minTaskDate)) minTaskDate = new Date(s);
    if (e && (!maxTaskDate || e > maxTaskDate)) maxTaskDate = new Date(e);
  });

  let anchorStart = minTaskDate ? new Date(minTaskDate) : new Date(todayDate);
  let anchorEnd = maxTaskDate ? new Date(maxTaskDate) : new Date(todayDate);

  // Include Today in the timeline window whenever it is within 120 days of the project range
  if (Math.abs(window.diffLocalDays(anchorStart, todayDate)) <= 120) {
    if (todayDate < anchorStart) anchorStart = new Date(todayDate);
    if (todayDate > anchorEnd) anchorEnd = new Date(todayDate);
  }

  let startDate = new Date(anchorStart);
  let totalCols = 45;

  if (isQuarters) {
    const qMonth = Math.floor(startDate.getMonth() / 3) * 3;
    startDate = new Date(startDate.getFullYear(), qMonth - 3, 1, 0, 0, 0, 0);
    const monthsSpan = (anchorEnd.getFullYear() - startDate.getFullYear()) * 12 + (anchorEnd.getMonth() - startDate.getMonth());
    totalCols = Math.max(8, Math.min(20, Math.ceil(monthsSpan / 3) + 3));
  } else if (isMonths) {
    startDate = new Date(startDate.getFullYear(), startDate.getMonth() - 1, 1, 0, 0, 0, 0);
    const monthsSpan = (anchorEnd.getFullYear() - startDate.getFullYear()) * 12 + (anchorEnd.getMonth() - startDate.getMonth());
    totalCols = Math.max(12, Math.min(36, monthsSpan + 4));
  } else if (isWeeks) {
    const day = startDate.getDay();
    const diffToMon = (day === 0 ? -6 : 1) - day;
    startDate = window.addLocalDays(startDate, diffToMon - 7);
    const daysSpan = window.diffLocalDays(startDate, anchorEnd);
    totalCols = Math.max(18, Math.min(64, Math.ceil(daysSpan / 7) + 4));
  } else {
    startDate = window.addLocalDays(startDate, -4);
    const daysSpan = window.diffLocalDays(startDate, anchorEnd);
    totalCols = Math.max(45, Math.min(240, daysSpan + 14));
  }

  const totalTimelineWidth = totalCols * colWidth;
  scaleHeader.style.width = `${totalTimelineWidth}px`;
  scaleHeader.style.minWidth = `${totalTimelineWidth}px`;
  timelineBody.style.width = `${totalTimelineWidth}px`;
  timelineBody.style.minWidth = `${totalTimelineWidth}px`;
  gridLines.style.width = `${totalTimelineWidth}px`;

  const dateToPx = (dStr) => {
    const d = window.parseLocalDate(dStr);
    if (!d) return null;
    const dayDiff = window.diffLocalDays(startDate, d);
    return Math.round(dayDiff * dayUnitPx);
  };

  const pxToDateStr = (px) => {
    const dayDiff = Math.round((Number(px) || 0) / dayUnitPx);
    const d = window.addLocalDays(startDate, dayDiff);
    return window.toLocalDateStr(d);
  };

  // 1. Build Time Scale & Vertical Column Lines
  for (let i = 0; i < totalCols; i++) {
    if (isQuarters) {
      const d = new Date(startDate.getFullYear(), startDate.getMonth() + i * 3, 1, 0, 0, 0, 0);
      const qNum = Math.floor(d.getMonth() / 3) + 1;
      const qEnd = new Date(d.getFullYear(), d.getMonth() + 3, 0);
      const isCurrentQ = todayDate >= d && todayDate <= qEnd;

      const scaleCol = document.createElement('div');
      scaleCol.className = `gantt-scale-day ${isCurrentQ ? 'is-today' : ''}`;
      scaleCol.style.width = `${colWidth}px`;
      scaleCol.style.minWidth = `${colWidth}px`;
      scaleCol.innerHTML = `
        <span style="font-size:10px; text-transform:uppercase; color:var(--brand-amber); font-weight:700;">${d.getFullYear()}</span>
        <span style="font-weight:700; font-size:12px;">Q${qNum} · ${d.toLocaleDateString('en-US', { month: 'short' })}–${qEnd.toLocaleDateString('en-US', { month: 'short' })}</span>
      `;
      scaleHeader.appendChild(scaleCol);

      const line = document.createElement('div');
      line.className = `gantt-grid-col-line ${isCurrentQ ? 'is-today' : ''}`;
      line.style.width = `${colWidth}px`;
      line.style.minWidth = `${colWidth}px`;
      gridLines.appendChild(line);
    } else if (isMonths) {
      const d = new Date(startDate.getFullYear(), startDate.getMonth() + i, 1, 0, 0, 0, 0);
      const isCurrentMonth = d.getFullYear() === todayDate.getFullYear() && d.getMonth() === todayDate.getMonth();

      const scaleCol = document.createElement('div');
      scaleCol.className = `gantt-scale-day ${isCurrentMonth ? 'is-today' : ''}`;
      scaleCol.style.width = `${colWidth}px`;
      scaleCol.style.minWidth = `${colWidth}px`;
      scaleCol.innerHTML = `
        <span style="font-size:10px; text-transform:uppercase; color:var(--brand-amber); font-weight:700;">${d.getFullYear()}</span>
        <span style="font-weight:700; font-size:12px;">${d.toLocaleDateString('en-US', { month: 'long' })}</span>
      `;
      scaleHeader.appendChild(scaleCol);

      const line = document.createElement('div');
      line.className = `gantt-grid-col-line ${isCurrentMonth ? 'is-today' : ''}`;
      line.style.width = `${colWidth}px`;
      line.style.minWidth = `${colWidth}px`;
      gridLines.appendChild(line);
    } else if (isWeeks) {
      const d = window.addLocalDays(startDate, i * 7);
      const weekEnd = window.addLocalDays(d, 6);
      const isCurrentWeek = todayDate >= d && todayDate <= weekEnd;
      const weekNum = Math.ceil((((d.getTime() - new Date(d.getFullYear(), 0, 1).getTime()) / 86400000) + new Date(d.getFullYear(), 0, 1).getDay() + 1) / 7);
      const monthDayStr = `${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} – ${weekEnd.toLocaleDateString('en-US', { day: 'numeric' })}`;

      const scaleCol = document.createElement('div');
      scaleCol.className = `gantt-scale-day ${isCurrentWeek ? 'is-today' : ''}`;
      scaleCol.style.width = `${colWidth}px`;
      scaleCol.style.minWidth = `${colWidth}px`;
      scaleCol.innerHTML = `
        <span style="font-size:10px; text-transform:uppercase; color:var(--brand-amber); font-weight:600;">W${weekNum} · ${d.getFullYear()}</span>
        <span style="font-weight:700; font-size:11px;">${monthDayStr}</span>
      `;
      scaleHeader.appendChild(scaleCol);

      const line = document.createElement('div');
      line.className = `gantt-grid-col-line ${isCurrentWeek ? 'is-today' : ''}`;
      line.style.width = `${colWidth}px`;
      line.style.minWidth = `${colWidth}px`;
      gridLines.appendChild(line);
    } else {
      const d = window.addLocalDays(startDate, i);
      const dateStr = window.toLocalDateStr(d);
      const isToday = dateStr === todayStr;
      const isWeekend = d.getDay() === 0 || d.getDay() === 6;
      const showMonthTag = i === 0 || d.getDate() === 1;
      const topLabel = showMonthTag
        ? d.toLocaleDateString('en-US', { month: 'short' }).toUpperCase()
        : d.toLocaleDateString('en-US', { weekday: 'narrow' });

      const scaleCol = document.createElement('div');
      scaleCol.className = `gantt-scale-day ${isToday ? 'is-today' : ''} ${isWeekend ? 'is-weekend' : ''}`;
      scaleCol.style.width = `${colWidth}px`;
      scaleCol.style.minWidth = `${colWidth}px`;
      scaleCol.title = d.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
      scaleCol.innerHTML = `
        <span style="font-size:9.5px; text-transform:uppercase; color:${showMonthTag ? 'var(--brand-amber)' : (isWeekend ? 'var(--text-muted)' : 'var(--text-secondary)')}; font-weight:${showMonthTag ? '800' : '600'};">${topLabel}</span>
        <span style="font-weight:700; font-size:12px; color:${isToday ? 'var(--brand-amber)' : 'var(--text-primary)'};">${d.getDate()}</span>
      `;
      scaleHeader.appendChild(scaleCol);

      const line = document.createElement('div');
      line.className = `gantt-grid-col-line ${isToday ? 'is-today' : ''} ${isWeekend ? 'is-weekend' : ''}`;
      line.style.width = `${colWidth}px`;
      line.style.minWidth = `${colWidth}px`;
      gridLines.appendChild(line);
    }
  }

  // Render continuous ClickUp Today vertical marker line if Today falls within timeline range
  const todayPx = dateToPx(todayStr);
  if (todayPx !== null && todayPx >= 0 && todayPx <= totalTimelineWidth) {
    const todayLine = document.createElement('div');
    todayLine.className = 'gantt-today-line';
    todayLine.id = 'gantt-today-marker-line';
    todayLine.style.left = `${Math.round(todayPx + (ganttZoomMode === 'days' ? dayUnitPx / 2 : 0))}px`;
    todayLine.innerHTML = `<span class="gantt-today-badge">TODAY</span>`;
    timelineBody.appendChild(todayLine);
  }

  // 2. Empty State
  if (displayTasks.length === 0) {
    const depCountEl = document.getElementById('gantt-dep-count-text');
    if (depCountEl) depCountEl.innerText = '0 links';
    sidebarBody.innerHTML = '';
    appendGanttActivityForm(sidebarBody);
    timelineBody.innerHTML = '';
    const empty = document.createElement('div');
    empty.className = 'gantt-empty-plan';
    const heading = document.createElement('strong');
    heading.textContent = selectedProject ? 'Adaugă prima activitate' : 'Alege proiectul pe care vrei să îl planifici';
    const help = document.createElement('p');
    help.textContent = selectedProject
      ? 'Completează denumirea și datele în tabel. Bara apare alături după salvare.'
      : 'Alege un proiect de mai sus sau apasă „Plan nou”, apoi adaugă activitățile cu datele lor.';
    empty.append(heading, help);
    timelineBody.append(empty);
    return;
  }

  let draggedGanttTaskId = null;
  const barPositions = new Map();
  const groupBarPositions = new Map();
  const subtaskBarPositions = [];
  let currentRowTop = 0;

  const criticalPathInfo = window.computeGanttCriticalPath(displayTasks);

  // Helper to attach interactive ClickUp dependency drag anchors to any bar or milestone element
  const attachDependencyAnchors = (hostEl, task) => {
    const startDepAnchor = document.createElement('div');
    startDepAnchor.className = 'gantt-dep-anchor left';
    startDepAnchor.title = 'Drag from Start to link dependency (SS / SF)';
    startDepAnchor.setAttribute('data-task-id', task.id);
    startDepAnchor.setAttribute('data-end', 'start');
    startDepAnchor.innerHTML = '●';

    const finishDepAnchor = document.createElement('div');
    finishDepAnchor.className = 'gantt-dep-anchor right';
    finishDepAnchor.title = 'Drag from Finish to link dependency (FS / FF)';
    finishDepAnchor.setAttribute('data-task-id', task.id);
    finishDepAnchor.setAttribute('data-end', 'finish');
    finishDepAnchor.innerHTML = '●';

    hostEl.appendChild(startDepAnchor);
    hostEl.appendChild(finishDepAnchor);

    const initDepAnchorDrag = (srcEnd, anchorEvt) => {
      anchorEvt.preventDefault();
      anchorEvt.stopPropagation();

      timelineBody.classList.add('is-linking-dependency');

      const srcPos = barPositions.get(task.id);
      const startX = srcPos
        ? (srcEnd === 'start' ? srcPos.left : srcPos.left + srcPos.width)
        : (anchorEvt.clientX - timelineBody.getBoundingClientRect().left);
      const startY = srcPos
        ? ((srcPos.timeRow && srcPos.timeRow.offsetHeight > 0) ? (srcPos.timeRow.offsetTop + srcPos.timeRow.offsetHeight / 2) : srcPos.centerY)
        : (anchorEvt.clientY - timelineBody.getBoundingClientRect().top);

      let tempSvg = document.getElementById('gantt-temp-dep-svg');
      if (!tempSvg) {
        tempSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        tempSvg.id = 'gantt-temp-dep-svg';
        tempSvg.style.position = 'absolute';
        tempSvg.style.inset = '0';
        tempSvg.style.width = `${totalTimelineWidth}px`;
        tempSvg.style.height = `${Math.max(currentRowTop + 80, timelineBody.scrollHeight || 500)}px`;
        tempSvg.style.overflow = 'visible';
        tempSvg.style.pointerEvents = 'none';
        tempSvg.style.zIndex = '40';
        timelineBody.appendChild(tempSvg);
      }

      tempSvg.innerHTML = `
        <defs>
          <marker id="dep-temp-arrow" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto">
            <path d="M 0 1.2 L 8.5 5 L 0 8.8 z" fill="#10b981"/>
          </marker>
        </defs>
      `;

      const tempPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      tempPath.setAttribute('stroke', '#10b981');
      tempPath.setAttribute('stroke-width', '2.5');
      tempPath.setAttribute('stroke-dasharray', '5,4');
      tempPath.setAttribute('fill', 'none');
      tempPath.setAttribute('marker-end', 'url(#dep-temp-arrow)');
      tempSvg.appendChild(tempPath);

      let tooltip = document.createElement('div');
      tooltip.className = 'gantt-drag-tooltip';
      tooltip.innerText = `Drag to another task to link from "${task.title}"`;
      document.body.appendChild(tooltip);

      let hoveredTargetAnchor = null;
      let hoveredTargetBar = null;
      let resolvedTargetTaskId = null;
      let resolvedTargetEnd = 'start';

      const clearTargetHighlights = () => {
        if (hoveredTargetAnchor) hoveredTargetAnchor.classList.remove('target-hover');
        if (hoveredTargetBar) hoveredTargetBar.classList.remove('dep-drop-target');
        hoveredTargetAnchor = null;
        hoveredTargetBar = null;
        resolvedTargetTaskId = null;
      };

      const onAnchorMove = (moveEvt) => {
        const bodyRect = timelineBody.getBoundingClientRect();
        let curX = moveEvt.clientX - bodyRect.left;
        let curY = moveEvt.clientY - bodyRect.top;

        clearTargetHighlights();

        const elUnder = document.elementFromPoint(moveEvt.clientX, moveEvt.clientY);
        const anchorUnder = elUnder ? elUnder.closest('.gantt-dep-anchor') : null;
        const barUnder = elUnder ? elUnder.closest('.gantt-bar, .gantt-milestone-marker') : null;
        const sideRowUnder = elUnder ? elUnder.closest('.gantt-sidebar-row[data-task-id]') : null;

        if (anchorUnder && anchorUnder.getAttribute('data-task-id') !== task.id) {
          hoveredTargetAnchor = anchorUnder;
          hoveredTargetAnchor.classList.add('target-hover');
          resolvedTargetTaskId = anchorUnder.getAttribute('data-task-id');
          resolvedTargetEnd = anchorUnder.getAttribute('data-end') || 'start';
        } else if (barUnder && barUnder.getAttribute('data-task-id') && barUnder.getAttribute('data-task-id') !== task.id) {
          hoveredTargetBar = barUnder;
          hoveredTargetBar.classList.add('dep-drop-target');
          resolvedTargetTaskId = barUnder.getAttribute('data-task-id');
          const bRect = barUnder.getBoundingClientRect();
          const relRatio = bRect.width > 0 ? (moveEvt.clientX - bRect.left) / bRect.width : 0;
          resolvedTargetEnd = relRatio > 0.72 ? 'finish' : 'start';
          const matchingAnchor = barUnder.querySelector(`.gantt-dep-anchor.${resolvedTargetEnd === 'finish' ? 'right' : 'left'}`);
          if (matchingAnchor) {
            hoveredTargetAnchor = matchingAnchor;
            hoveredTargetAnchor.classList.add('target-hover');
          }
        } else if (sideRowUnder && sideRowUnder.getAttribute('data-task-id') !== task.id) {
          hoveredTargetBar = sideRowUnder;
          hoveredTargetBar.classList.add('dep-drop-target');
          resolvedTargetTaskId = sideRowUnder.getAttribute('data-task-id');
          resolvedTargetEnd = 'start';
        }

        let previewRelType = 'FS';
        if (srcEnd === 'start' && resolvedTargetEnd === 'start') previewRelType = 'SS';
        else if (srcEnd === 'finish' && resolvedTargetEnd === 'finish') previewRelType = 'FF';
        else if (srcEnd === 'start' && resolvedTargetEnd === 'finish') previewRelType = 'SF';

        if (resolvedTargetTaskId && barPositions.has(resolvedTargetTaskId)) {
          const tgtPos = barPositions.get(resolvedTargetTaskId);
          curX = resolvedTargetEnd === 'finish' ? (tgtPos.left + tgtPos.width) : tgtPos.left;
          curY = (tgtPos.timeRow && tgtPos.timeRow.offsetHeight > 0)
            ? (tgtPos.timeRow.offsetTop + tgtPos.timeRow.offsetHeight / 2)
            : tgtPos.centerY;
          const tgtTask = tgtPos.task;
          tooltip.innerText = `Link ${previewRelType}: "${task.title}" → "${tgtTask?.title || resolvedTargetTaskId}"`;
        } else {
          tooltip.innerText = `Drag onto any task bar to link (${srcEnd === 'finish' ? 'FS / FF' : 'SS / SF'})`;
        }

        tooltip.style.left = `${moveEvt.clientX}px`;
        tooltip.style.top = `${moveEvt.clientY - 18}px`;

        const { d } = window.buildClickUpDependencyPath(startX, startY, curX, curY, previewRelType);
        tempPath.setAttribute('d', d);
      };

      const onAnchorUp = async () => {
        window.removeEventListener('pointermove', onAnchorMove);
        window.removeEventListener('pointerup', onAnchorUp);
        timelineBody.classList.remove('is-linking-dependency');
        if (tempSvg) tempSvg.remove();
        if (tooltip) tooltip.remove();

        const targetTaskId = resolvedTargetTaskId;
        const targetEnd = resolvedTargetEnd;
        clearTargetHighlights();

        if (targetTaskId && targetTaskId !== task.id) {
          let relType = 'FS';
          if (srcEnd === 'start' && targetEnd === 'start') relType = 'SS';
          else if (srcEnd === 'finish' && targetEnd === 'finish') relType = 'FF';
          else if (srcEnd === 'start' && targetEnd === 'finish') relType = 'SF';

          const tgtTask = (allLoadedTasks || []).find(t => t.id === targetTaskId) || (activeTasks || []).find(t => t.id === targetTaskId);
          if (tgtTask) {
            let deps = window.normalizeTaskDependencies(tgtTask.depends_on);
            const existingIdx = deps.findIndex(d => d.taskId === task.id);
            if (existingIdx >= 0) {
              deps[existingIdx].type = relType;
            } else {
              deps.push({ taskId: task.id, type: relType, strictness: 'hard', lag: 0 });
            }
            const serialized = JSON.stringify(deps);
            tgtTask.depends_on = deps;
            const activeCopy = (activeTasks || []).find(t => t.id === targetTaskId);
            if (activeCopy && activeCopy !== tgtTask) activeCopy.depends_on = deps;
            const loadedCopy = (allLoadedTasks || []).find(t => t.id === targetTaskId);
            if (loadedCopy && loadedCopy !== tgtTask) loadedCopy.depends_on = deps;

            saveCachedTasks(true);
            renderGantt();

            await fetch(`/api/workspaces/${activeWorkspaceId}/tasks/${tgtTask.id}`, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ depends_on: serialized })
            }).catch(() => {});

            showToast(`Linked ${relType} dependency: "${task.title}" → "${tgtTask.title}"`, 'success');
          }
        }
      };

      window.addEventListener('pointermove', onAnchorMove, { passive: false });
      window.addEventListener('pointerup', onAnchorUp);
    };

    startDepAnchor.onpointerdown = (e) => initDepAnchorDrag('start', e);
    finishDepAnchor.onpointerdown = (e) => initDepAnchorDrag('finish', e);
  };

  // Helper to highlight connected dependency SVG lines when hovering a task
  const highlightTaskDependencyLines = (taskId, highlight) => {
    document.querySelectorAll(`.gantt-dep-connector-group[data-src-id="${taskId}"], .gantt-dep-connector-group[data-tgt-id="${taskId}"]`).forEach(g => {
      g.classList.toggle('is-highlighted', highlight);
    });
  };

  // Helper to render a single task in Gantt
  const renderSingleTaskRow = (task, idx, groupName = null) => {
    const taskRowTop = currentRowTop;
    const taskRowHeight = 44;
    const taskCenterY = taskRowTop + 22;
    currentRowTop += taskRowHeight;

    const isCriticalTask = criticalPathInfo.taskIds.has(task.id);

    const sideRow = document.createElement('div');
    sideRow.className = `gantt-sidebar-row ${ganttCriticalPathActive && isCriticalTask ? 'is-critical-path-active' : ''}`;
    sideRow.id = `gantt-side-${task.id}`;
    sideRow.setAttribute('data-task-id', task.id);
    sideRow.setAttribute('draggable', 'true');

    const colorStyles = window.getTaskColorStyles(task);
    sideRow.style.background = colorStyles.bg;
    sideRow.style.borderColor = colorStyles.borderColor;

    sideRow.ondragstart = (e) => {
      draggedGanttTaskId = task.id;
      window.setDraggedTask(e, task.id, 'gantt');
      sideRow.classList.add('is-dragging');
    };

    sideRow.ondragover = (e) => e.preventDefault();

    sideRow.ondrop = (e) => {
      e.preventDefault();
      sideRow.classList.remove('is-dragging');
      if (!draggedGanttTaskId || draggedGanttTaskId === task.id) return;
      const srcIdx = activeTasks.findIndex(t => t.id === draggedGanttTaskId);
      const tgtIdx = activeTasks.findIndex(t => t.id === task.id);
      if (srcIdx >= 0 && tgtIdx >= 0) {
        const [moved] = activeTasks.splice(srcIdx, 1);
        activeTasks.splice(tgtIdx, 0, moved);
        renderGantt();
        if (activeView === 'list') renderList();
        showToast(`Reordered "${moved.title}" in Gantt`, 'info');
      }
      draggedGanttTaskId = null;
    };

    sideRow.ondragend = () => {
      sideRow.classList.remove('is-dragging');
      draggedGanttTaskId = null;
    };

    sideRow.onclick = () => openTaskDrawer(task);
    sideRow.oncontextmenu = (e) => {
      e.preventDefault();
      e.stopPropagation();
      window.openTaskContextMenu(e, task.id);
    };

    const assigneeShort = task.assignee_name ? task.assignee_name.split(' ')[0] : (task.assignee || 'Vlad');
    const swimlaneShort = task.swimlane ? task.swimlane.replace(/^[\p{Emoji}\p{Extended_Pictographic}\u200d\uFE0F\s]+/gu, '').trim().split(' ')[0] : 'Core';

    const deps = window.getEffectiveTaskDependencies(task, displayTasks);
    const hasConflict = deps.some(dep => {
      if (dep.strictness !== 'hard') return false;
      const srcTask = displayTasks.find(t => t.id === dep.taskId);
      return srcTask ? window.isDependencyViolated(srcTask, task, dep) : false;
    });

    let depLabel = '';
    if (deps.length) {
      depLabel = `<span style="color:${hasConflict ? '#f43f5e' : 'var(--brand-amber)'}; font-size:10px; display:inline-flex; align-items:center; gap:2px; font-family:var(--font-mono); font-weight:700;" title="${hasConflict ? 'Schedule conflict with prerequisite task' : `${deps.length} prerequisite link(s)`}">${hasConflict ? '⚠' : window.getLineIcon('link', 10)} ${deps.length}</span>`;
    }

    let subtasks = [];
    try { subtasks = typeof task.subtasks === 'string' ? JSON.parse(task.subtasks) : (task.subtasks || []); } catch (e) {}
    const visibleSubtasks = (subtasks || []).filter(st => st && st.show_on_timeline !== false);
    const isTaskSubtasksCollapsed = ganttCollapsedTaskSubtasks.has(task.id);

    const isDone = task.status === 'done';
    const isMilestone = Boolean(task.is_milestone) || (task.tags && (typeof task.tags === 'string' ? task.tags.includes('milestone') : Array.isArray(task.tags) && task.tags.includes('milestone')));

    const subtaskToggleBtnHtml = (ganttShowSubtasks && visibleSubtasks.length > 0)
      ? `<button type="button" class="btn-icon-subtle" onclick="window.toggleGanttTaskSubtasksCollapse('${task.id}', event)" title="${isTaskSubtasksCollapsed ? 'Expand subtasks' : 'Collapse subtasks'}" style="padding:0 2px; font-size:9px; color:var(--text-muted);">${isTaskSubtasksCollapsed ? '▸' : '▾'}</button>`
      : '';

    const drafts = getGanttPlannerState().taskDrafts;
    if (!drafts.has(task.id)) drafts.set(task.id, {});
    const editor = createGanttEditorRow(task, {
      members: teamMembers || [], draft: drafts.get(task.id), saving: getGanttPlannerState().pending.has(task.id), onMessage: showGanttMessage,
      onSave: fields => saveGanttActivity(task, fields), onOpen: openTaskDrawer
    });
    const titleInput = editor.querySelector('[data-field="title"]');
    titleInput.title = task.title || '';
    const titleCell = document.createElement('div');
    titleCell.className = 'gantt-title-cell';
    titleInput.replaceWith(titleCell);
    titleCell.append(titleInput);
    if (subtaskToggleBtnHtml) titleCell.insertAdjacentHTML('afterbegin', subtaskToggleBtnHtml);
    sideRow.append(editor);
    sidebarBody.appendChild(sideRow);

    const timeRow = document.createElement('div');
    timeRow.className = 'gantt-timeline-row';
    timeRow.id = `gantt-row-${task.id}`;
    timeRow.style.width = `${totalTimelineWidth}px`;
    timeRow.oncontextmenu = (e) => {
      if (!e.target.closest('.gantt-bar') && !e.target.closest('.gantt-milestone-marker')) {
        e.preventDefault();
        e.stopPropagation();
        const rect = timelineBody.getBoundingClientRect();
        const clickX = e.clientX - rect.left;
        const dateStr = pxToDateStr(clickX);
        window.openViewContextMenu(e, 'gantt', { date: dateStr, task });
      }
    };

    // Calculate inclusive start & due pixel positions
    let leftPx = dateToPx(task.start_date);
    let rightPx = task.due_date ? (dateToPx(task.due_date) + dayUnitPx) : null;

    const defaultSpanPx = Math.max(dayUnitPx, dayUnitPx * 3);

    if (leftPx === null && rightPx === null) {
      leftPx = Math.round((4 + (idx % 6) * 3) * dayUnitPx);
      rightPx = leftPx + defaultSpanPx;
    } else if (leftPx === null && rightPx !== null) {
      leftPx = Math.max(0, rightPx - defaultSpanPx);
    } else if (leftPx !== null && rightPx === null) {
      rightPx = leftPx + defaultSpanPx;
    }

    if (rightPx < leftPx) {
      const tmp = leftPx;
      leftPx = rightPx;
      rightPx = tmp + dayUnitPx;
    }

    const minBarWidth = isQuarters ? 48 : (isMonths ? 54 : (isWeeks ? 38 : Math.max(36, Math.round(dayUnitPx))));
    const widthPx = Math.max(minBarWidth, Math.round(rightPx - leftPx));

    const completedSubs = subtasks.filter(s => s.done).length;
    const progressPct = subtasks.length ? Math.round((completedSubs / subtasks.length) * 100) : (task.status === 'done' ? 100 : (task.status === 'in_review' ? 80 : (task.status === 'in_progress' ? 45 : 0)));

    if (isMilestone) {
      // Milestone Diamond Marker with ClickUp dependency ports & horizontal drag
      const milestoneEl = document.createElement('div');
      milestoneEl.className = `gantt-milestone-marker ${isCriticalTask ? 'is-critical-path' : ''}`;
      milestoneEl.id = `gantt-bar-${task.id}`;
      milestoneEl.setAttribute('data-task-id', task.id);
      milestoneEl.style.left = `${leftPx}px`;
      milestoneEl.innerHTML = `
        <div class="gantt-milestone-diamond" style="${task.color ? `background:${task.color};` : ''}"></div>
        <div class="gantt-milestone-label">
          <span>${escapeHtml(task.title)}</span>
          <span class="gantt-milestone-date-text" style="font-size:10px; color:var(--text-muted); font-family:var(--font-mono);">(${task.due_date || task.start_date || 'Milestone'})</span>
        </div>
      `;
      attachDependencyAnchors(milestoneEl, task);

      const syncMilestoneHover = (highlight) => {
        sideRow.classList.toggle('highlighted', highlight);
        milestoneEl.classList.toggle('highlighted', highlight);
        highlightTaskDependencyLines(task.id, highlight);
      };
      sideRow.onmouseenter = () => syncMilestoneHover(true);
      sideRow.onmouseleave = () => syncMilestoneHover(false);
      milestoneEl.onmouseenter = () => syncMilestoneHover(true);
      milestoneEl.onmouseleave = () => syncMilestoneHover(false);

      let wasMilestoneDragged = false;
      milestoneEl.addEventListener('pointerdown', (e) => {
        if (e.button && e.button !== 0) return;
        if (e.target.closest('.gantt-dep-anchor')) return;
        e.preventDefault();
        e.stopPropagation();
        wasMilestoneDragged = false;

        const pointerId = e.pointerId;
        const initialClientX = e.clientX;
        const initialLeft = parseFloat(milestoneEl.style.left) || 0;
        let currentLeft = initialLeft;
        let tooltip = null;

        const onMove = (moveEvt) => {
          const deltaX = moveEvt.clientX - initialClientX;
          if (!wasMilestoneDragged && Math.abs(deltaX) <= 3) return;
          moveEvt.preventDefault();
          if (!wasMilestoneDragged) {
            wasMilestoneDragged = true;
            try { e.target.setPointerCapture(pointerId); } catch (err) {}
            milestoneEl.classList.add('is-dragging');
            tooltip = document.createElement('div');
            tooltip.className = 'gantt-drag-tooltip';
            document.body.appendChild(tooltip);
          }
          currentLeft = Math.max(0, Math.round(initialLeft + deltaX));
          milestoneEl.style.left = `${currentLeft}px`;
          const dateStr = pxToDateStr(currentLeft);
          const posEntry = barPositions.get(task.id);
          if (posEntry) {
            posEntry.left = currentLeft;
            posEntry.right = currentLeft + 18;
          }
          renderGanttDependencyCurves(barPositions, groupBarPositions, subtaskBarPositions, criticalPathInfo);
          if (tooltip) {
            tooltip.innerText = `◆ ${dateStr}`;
            tooltip.style.left = `${moveEvt.clientX}px`;
            tooltip.style.top = `${moveEvt.clientY - 16}px`;
          }
        };

        const onUp = async () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          try { e.target.releasePointerCapture(pointerId); } catch (err) {}
          milestoneEl.classList.remove('is-dragging');
          if (tooltip) tooltip.remove();
          if (!wasMilestoneDragged) return;

          const updatedDate = pxToDateStr(currentLeft);
          task.start_date = updatedDate;
          task.due_date = updatedDate;
          const liveTask = (allLoadedTasks || []).find(t => t.id === task.id);
          if (liveTask && liveTask !== task) {
            liveTask.start_date = updatedDate;
            liveTask.due_date = updatedDate;
          }
          if (window.cascadePrimaveraSchedule) {
            window.cascadePrimaveraSchedule(task.id, new Set());
          }
          saveCachedTasks(true);
          renderGantt();
          if (activeView === 'list') renderList();
          try {
            await fetch(`/api/workspaces/${activeWorkspaceId}/tasks/${task.id}`, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ start_date: updatedDate, due_date: updatedDate })
            });
          } catch (err) {}
        };

        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      });

      milestoneEl.onclick = (e) => {
        if (e.target.closest('.gantt-dep-anchor')) return;
        if (!wasMilestoneDragged) openTaskDrawer(task);
        wasMilestoneDragged = false;
      };
      timeRow.appendChild(milestoneEl);
      barPositions.set(task.id, {
        left: leftPx,
        width: 18,
        right: leftPx + 18,
        rowTop: taskRowTop,
        rowHeight: taskRowHeight,
        centerY: taskCenterY,
        timeRow,
        barEl: milestoneEl,
        sideRow,
        task,
        isMilestone: true,
        groupName
      });
    } else {
      // Calculate inclusive task duration in days
      const getTaskDuration = (t) => {
        if (t.start_date && t.due_date) {
          const diff = window.diffLocalDays(t.start_date, t.due_date);
          return Math.max(1, Math.abs(diff) + 1);
        }
        return Math.max(1, Math.round(widthPx / dayUnitPx));
      };
      const durationDays = getTaskDuration(task);

      // Standard Gantt Bar
      const bar = document.createElement('div');
      bar.className = `gantt-bar ${isCriticalTask ? 'is-critical-path' : ''} ${ganttCriticalPathActive && isCriticalTask ? 'is-critical-path-active' : ''}`;
      bar.id = `gantt-bar-${task.id}`;
      bar.setAttribute('data-task-id', task.id);
      bar.style.left = `${leftPx}px`;
      bar.style.width = `${widthPx}px`;
      if (task.color) {
        bar.style.borderColor = task.color;
      }
      bar.title = `${task.title} (${task.start_date || 'Start'} → ${task.due_date || 'Due'} · ${durationDays}d, ${progressPct}% completed)`;

      const leftHandle = document.createElement('div');
      leftHandle.className = 'gantt-bar-handle left';
      const rightHandle = document.createElement('div');
      rightHandle.className = 'gantt-bar-handle right';

      bar.innerHTML = `
        <div class="gantt-bar-progress" style="width:${progressPct}%; ${task.color ? `background:${task.color}40;` : ''}"></div>
        <div class="gantt-bar-label">
          ${isDone ? `<span style="color:var(--accent-green);">${window.getLineIcon('check', 11)}</span>` : `<span class="dot-indicator" style="width:6px; height:6px; border-radius:50%; ${task.color ? `background:${task.color};` : ''}"></span>`}
          <span style="${isDone ? 'text-decoration:line-through; opacity:0.8;' : ''}">${escapeHtml(task.title)}</span>
          ${widthPx > 105 ? `<span style="font-size:9.5px; opacity:0.75; font-family:var(--font-mono); margin-left:auto;">${progressPct}%</span>` : ''}
        </div>
      `;
      bar.prepend(leftHandle);
      bar.appendChild(rightHandle);

      // Duration label to the right of the task bar (e.g. 10d)
      const sideDuration = document.createElement('span');
      sideDuration.className = 'gantt-bar-side-duration';
      sideDuration.id = `gantt-duration-${task.id}`;
      sideDuration.innerText = `${durationDays}d`;
      sideDuration.title = `Duration: ${durationDays} day${durationDays === 1 ? '' : 's'} (${task.start_date || 'Start'} → ${task.due_date || 'Due'})`;
      bar.appendChild(sideDuration);

      // Attach ClickUp Interactive Dependency Drag Anchors
      attachDependencyAnchors(bar, task);

      const syncHover = (highlight) => {
        sideRow.classList.toggle('highlighted', highlight);
        bar.classList.toggle('highlighted', highlight);
        highlightTaskDependencyLines(task.id, highlight);
      };
      sideRow.onmouseenter = () => syncHover(true);
      sideRow.onmouseleave = () => syncHover(false);
      bar.onmouseenter = () => syncHover(true);
      bar.onmouseleave = () => syncHover(false);

      bar.addEventListener('pointerdown', (e) => {
        if (e.button && e.button !== 0) return;
        if (e.target.closest('.gantt-dep-anchor') || e.target.closest('.gantt-bar-handle')) return;
        document.querySelectorAll('.gantt-bar.highlighted, .gantt-sidebar-row.highlighted').forEach(el => {
          if (el !== bar && el !== sideRow) el.classList.remove('highlighted');
        });
        sideRow.classList.add('highlighted');
        bar.classList.add('highlighted');
        initBarDrag('move', e);
      });

      let wasDragged = false;
      bar.onclick = (e) => {
        e.stopPropagation();
        if (e.target.closest('.gantt-dep-anchor')) return;
        if (!wasDragged) openTaskDrawer(task);
        wasDragged = false;
      };
      bar.oncontextmenu = (e) => {
        e.preventDefault();
        e.stopPropagation();
        window.openTaskContextMenu(e, task.id);
      };

      // Pointer Drag Handler with Live 60fps Dependency Curve Re-routing
      const initBarDrag = (mode, startEvt) => {
        startEvt.preventDefault();
        startEvt.stopPropagation();
        wasDragged = false;

        const pointerId = startEvt.pointerId;
        const initialClientX = startEvt.clientX;
        const initialLeft = parseFloat(bar.style.left) || 0;
        const initialWidth = parseFloat(bar.style.width) || minBarWidth;
        const initialDurationDays = getTaskDuration(task);

        let currentLeft = initialLeft;
        let currentWidth = initialWidth;
        let tooltip = null;

        const ensureDragStarted = (clientX, clientY) => {
          if (wasDragged) return;
          wasDragged = true;
          try { startEvt.target.setPointerCapture(pointerId); } catch (err) {}
          bar.classList.add('is-dragging');
          tooltip = document.createElement('div');
          tooltip.className = 'gantt-drag-tooltip';
          document.body.appendChild(tooltip);
          updateTooltip(currentLeft, currentWidth, clientX, clientY);
        };

        const resolveDatesFromGeometry = (left, width) => {
          const sStr = pxToDateStr(left);
          if (mode === 'move') {
            const eDate = window.addLocalDays(sStr, Math.max(0, initialDurationDays - 1));
            return { startStr: sStr, dueStr: window.toLocalDateStr(eDate), dayCount: initialDurationDays };
          }
          const spanDays = Math.max(1, Math.round(width / dayUnitPx));
          const eDate = window.addLocalDays(sStr, spanDays - 1);
          return { startStr: sStr, dueStr: window.toLocalDateStr(eDate), dayCount: spanDays };
        };

        const updateTooltip = (left, width, clientX, clientY) => {
          if (!tooltip) return;
          const { startStr, dueStr, dayCount } = resolveDatesFromGeometry(left, width);
          tooltip.innerText = `${startStr} → ${dueStr} (${dayCount}d)`;
          tooltip.style.left = `${clientX}px`;
          tooltip.style.top = `${clientY - 16}px`;
          if (sideDuration) sideDuration.innerText = `${dayCount}d`;
        };

        const onPointerMove = (moveEvt) => {
          const deltaX = moveEvt.clientX - initialClientX;
          if (!wasDragged && Math.abs(deltaX) <= 3) return;
          moveEvt.preventDefault();
          ensureDragStarted(moveEvt.clientX, moveEvt.clientY);

          if (mode === 'move') {
            currentLeft = Math.max(0, Math.round(initialLeft + deltaX));
            bar.style.left = `${currentLeft}px`;
          } else if (mode === 'resize-right') {
            currentWidth = Math.max(minBarWidth, Math.round(initialWidth + deltaX));
            bar.style.width = `${currentWidth}px`;
          } else if (mode === 'resize-left') {
            const maxLeft = initialLeft + initialWidth - minBarWidth;
            currentLeft = Math.max(0, Math.min(maxLeft, Math.round(initialLeft + deltaX)));
            currentWidth = Math.round(initialWidth - (currentLeft - initialLeft));
            bar.style.left = `${currentLeft}px`;
            bar.style.width = `${currentWidth}px`;
          }

          // Live update barPositions & redraw SVG dependency curves at 60fps
          const posEntry = barPositions.get(task.id);
          if (posEntry) {
            posEntry.left = currentLeft;
            posEntry.width = currentWidth;
            posEntry.right = currentLeft + currentWidth;
          }
          renderGanttDependencyCurves(barPositions, groupBarPositions, subtaskBarPositions, criticalPathInfo);
          updateTooltip(currentLeft, currentWidth, moveEvt.clientX, moveEvt.clientY);
        };

        const onPointerUp = async () => {
          window.removeEventListener('pointermove', onPointerMove);
          window.removeEventListener('pointerup', onPointerUp);
          try { startEvt.target.releasePointerCapture(pointerId); } catch (err) {}
          bar.classList.remove('is-dragging');
          if (tooltip) {
            tooltip.remove();
            tooltip = null;
          }

          // Plain click without dragging: do NOT mutate task dates or wipe DOM
          if (!wasDragged) return;

          const { startStr: updatedStartDate, dueStr: updatedDueDate } = resolveDatesFromGeometry(currentLeft, currentWidth);

          task.start_date = updatedStartDate;
          task.due_date = updatedDueDate;
          try {
            const liveTask = (allLoadedTasks || []).find(t => t.id === task.id);
            if (liveTask && liveTask !== task) {
              liveTask.start_date = updatedStartDate;
              liveTask.due_date = updatedDueDate;
            }
          } catch (e) {}

          if (window.cascadePrimaveraSchedule) {
            window.cascadePrimaveraSchedule(task.id, new Set());
          }

          saveCachedTasks(true);
          renderGantt();
          if (activeView === 'list') renderList();

          try {
            const saveRes = await fetch(`/api/workspaces/${activeWorkspaceId}/tasks/${task.id}`, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ start_date: updatedStartDate, due_date: updatedDueDate }),
            });
            if (!saveRes.ok) throw new Error(`timeline save failed (${saveRes.status})`);
            showToast(`Updated timeline for "${task.title}": ${updatedStartDate} → ${updatedDueDate}`, 'success');
          } catch (err) {
            showToast('Failed to save updated task timeline', 'danger');
            try { await loadTasks(); } catch (e) {}
          }
        };

        window.addEventListener('pointermove', onPointerMove);
        window.addEventListener('pointerup', onPointerUp);
      };

      leftHandle.onpointerdown = (e) => initBarDrag('resize-left', e);
      rightHandle.onpointerdown = (e) => initBarDrag('resize-right', e);

      timeRow.appendChild(bar);
      barPositions.set(task.id, {
        left: leftPx,
        width: widthPx,
        right: leftPx + widthPx,
        rowTop: taskRowTop,
        rowHeight: taskRowHeight,
        centerY: taskCenterY,
        timeRow,
        barEl: bar,
        sideRow,
        task,
        isMilestone: false,
        groupName
      });
    }

    timelineBody.appendChild(timeRow);

    // 3. Render Nested Subtasks Breakdown with Sequential Step Connectors
    if (ganttShowSubtasks && visibleSubtasks.length && !isTaskSubtasksCollapsed) {
      const subChain = [];
      visibleSubtasks.forEach((st, sIdx) => {
        const subRowTop = currentRowTop;
        const subRowHeight = 36;
        const subCenterY = subRowTop + 18;
        currentRowTop += subRowHeight;

        const safeSubTitle = escapeHtml(st.title || 'Subtask');

        const subSideRow = document.createElement('div');
        subSideRow.className = 'gantt-sidebar-row subtask-sidebar-row';
        subSideRow.onclick = () => openTaskDrawer(task);
        subSideRow.innerHTML = `
          <span style="color:var(--brand-amber); font-size:10px; margin-left:14px;">↳</span>
          <span class="gantt-row-title" style="font-size:11.5px; ${st.done ? 'text-decoration:line-through; color:var(--text-muted);' : ''}" title="${safeSubTitle}">${safeSubTitle}</span>
          <span style="font-size:9.5px; font-family:var(--font-mono); padding:1px 5px; border-radius:4px; background:${st.done ? 'rgba(16,185,129,0.12)' : 'rgba(255,255,255,0.05)'}; color:${st.done ? '#10b981' : 'var(--text-muted)'};">${st.done ? 'DONE' : `STEP ${sIdx + 1}`}</span>
        `;
        sidebarBody.appendChild(subSideRow);

        const subTimeRow = document.createElement('div');
        subTimeRow.className = 'gantt-timeline-row subtask-timeline-row';
        subTimeRow.style.width = `${totalTimelineWidth}px`;

        const subFraction = 1 / visibleSubtasks.length;
        const sliceWidth = Math.max(24, subFraction * widthPx);
        const subLeft = Math.round(leftPx + (sIdx * sliceWidth));
        const subWidth = Math.max(28, Math.round(sliceWidth - (visibleSubtasks.length > 1 ? 4 : 0)));

        const subBar = document.createElement('div');
        subBar.className = 'gantt-bar subtask-bar';
        subBar.style.left = `${subLeft}px`;
        subBar.style.width = `${subWidth}px`;
        if (task.color) {
          subBar.style.borderColor = `${task.color}88`;
        }
        subBar.onclick = (e) => {
          e.stopPropagation();
          openTaskDrawer(task);
        };
        subBar.innerHTML = `
          <div class="gantt-bar-progress" style="width:${st.done ? '100%' : '0%'}; background:${st.done ? 'rgba(16,185,129,0.28)' : 'transparent'};"></div>
          <div class="gantt-bar-label" style="font-size:10px;">
            <span style="color:${st.done ? '#10b981' : 'var(--brand-amber)'};">${st.done ? '✓' : '↳'}</span>
            <span>${safeSubTitle}</span>
          </div>
        `;
        subTimeRow.appendChild(subBar);
        timelineBody.appendChild(subTimeRow);

        subChain.push({
          parentTaskId: task.id,
          subtaskId: st.id || `${task.id}_st_${sIdx}`,
          left: subLeft,
          width: subWidth,
          right: subLeft + subWidth,
          centerY: subCenterY,
          timeRow: subTimeRow,
          done: Boolean(st.done)
        });
      });

      if (subChain.length > 0) {
        subtaskBarPositions.push({
          parentTaskId: task.id,
          steps: subChain
        });
      }
    }
  };

  // Execution of Tasks & Grouping (Swimlanes / Status / Priority / Flat)
  if (ganttGroupingMode !== 'flat') {
    const groups = {};
    displayTasks.forEach(t => {
      const grpKey = window.getGanttTaskGroupKey(t, ganttGroupingMode) || 'General Tasks';
      if (!groups[grpKey]) groups[grpKey] = [];
      groups[grpKey].push(t);
    });

    Object.entries(groups).forEach(([groupName, groupTasks]) => {
      const isCollapsed = ganttCollapsedGroups.has(groupName);
      const groupRowTop = currentRowTop;
      const groupRowHeight = 34;
      const groupCenterY = groupRowTop + 17;
      currentRowTop += groupRowHeight;

      // Find min start and max due across group tasks
      let minLeft = Infinity;
      let maxRight = -Infinity;
      let earliestDateStr = null;
      let latestDateStr = null;
      groupTasks.forEach(t => {
        const l = dateToPx(t.start_date || t.due_date);
        const r = t.due_date ? (dateToPx(t.due_date) + dayUnitPx) : (l !== null ? l + dayUnitPx : null);
        if (l !== null && l < minLeft) {
          minLeft = l;
          earliestDateStr = t.start_date || t.due_date;
        }
        if (r !== null && r > maxRight) {
          maxRight = r;
          latestDateStr = t.due_date || t.start_date;
        }
      });

      let groupDays = 0;
      if (earliestDateStr && latestDateStr) {
        groupDays = Math.max(1, Math.abs(window.diffLocalDays(earliestDateStr, latestDateStr)) + 1);
      } else if (minLeft !== Infinity && maxRight !== -Infinity) {
        groupDays = Math.max(1, Math.round((maxRight - minLeft) / dayUnitPx));
      }

      // Group Header in Sidebar
      const groupHeader = document.createElement('div');
      groupHeader.className = 'gantt-sidebar-group';
      groupHeader.onclick = () => window.toggleGanttGroupCollapse(groupName);
      groupHeader.innerHTML = `
        <div style="display:flex; align-items:center; gap:6px; overflow:hidden;">
          <span style="font-size:10px; color:var(--brand-amber);">${isCollapsed ? '▶' : '▼'}</span>
          <span style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(groupName)}</span>
        </div>
        <div style="display:flex; align-items:center; gap:6px; flex-shrink:0;">
          ${groupDays > 0 ? `<span style="font-size:9.5px; color:var(--brand-amber); font-weight:700; font-family:var(--font-mono); padding:1px 5px; border-radius:3px; background:rgba(245,158,11,0.12); border:1px solid rgba(245,158,11,0.3);">${groupDays}d</span>` : ''}
          <span style="font-size:10px; color:var(--text-muted); font-family:var(--font-mono);">${groupTasks.length} items</span>
        </div>
      `;
      sidebarBody.appendChild(groupHeader);

      // Group Aggregate Span in Timeline (Primavera P6 / ClickUp Summary Rollup Bar)
      const groupTimeRow = document.createElement('div');
      groupTimeRow.className = 'gantt-timeline-group-row';
      groupTimeRow.style.width = `${totalTimelineWidth}px`;

      if (minLeft !== Infinity && maxRight !== -Infinity && maxRight > minLeft) {
        const groupSpanWidth = Math.max(24, Math.round(maxRight - minLeft));
        const groupSpanBar = document.createElement('div');
        groupSpanBar.className = 'gantt-timeline-group-bar';
        groupSpanBar.style.left = `${minLeft}px`;
        groupSpanBar.style.width = `${groupSpanWidth}px`;
        groupSpanBar.title = `Phase Span: ${groupName} — ${groupDays} days total (${earliestDateStr || 'Start'} → ${latestDateStr || 'End'}) across ${groupTasks.length} tasks`;

        if (groupSpanWidth >= 64) {
          const innerLabel = document.createElement('div');
          innerLabel.className = 'gantt-group-bar-inner';
          innerLabel.style.cssText = 'display:flex; align-items:center; justify-content:center; height:100%; font-size:9.5px; font-weight:800; font-family:var(--font-mono); color:#18181b; pointer-events:none; white-space:nowrap; overflow:hidden; letter-spacing:0.02em;';
          innerLabel.innerText = `${groupDays}d total`;
          groupSpanBar.appendChild(innerLabel);
        }

        const groupSideLabel = document.createElement('span');
        groupSideLabel.className = 'gantt-group-side-duration';
        groupSideLabel.style.cssText = 'position:absolute; left:calc(100% + 14px); top:50%; transform:translateY(-50%); font-size:10.5px; font-weight:800; color:var(--brand-amber); font-family:var(--font-mono); white-space:nowrap; pointer-events:none; display:inline-flex; align-items:center; gap:3px;';
        groupSideLabel.innerHTML = `<span>${groupDays}d</span><span style="font-size:9px; opacity:0.75; font-weight:500;">total</span>`;
        groupSpanBar.appendChild(groupSideLabel);

        groupTimeRow.appendChild(groupSpanBar);
        groupBarPositions.set(groupName, {
          left: minLeft,
          width: groupSpanWidth,
          right: minLeft + groupSpanWidth,
          rowTop: groupRowTop,
          rowHeight: groupRowHeight,
          centerY: groupCenterY,
          timeRow: groupTimeRow,
          barEl: groupSpanBar,
          groupName
        });
      }
      timelineBody.appendChild(groupTimeRow);

      // Render items if expanded
      if (!isCollapsed) {
        groupTasks.forEach((t, i) => renderSingleTaskRow(t, i, groupName));
      }
    });
  } else {
    displayTasks.forEach((t, i) => renderSingleTaskRow(t, i, null));
  }

  appendGanttActivityForm(sidebarBody);

  const totalCanvasHeight = Math.max(currentRowTop + 56, 380);
  timelineBody.style.minHeight = `${totalCanvasHeight}px`;
  gridLines.style.height = `${totalCanvasHeight}px`;

  // 4. Render ClickUp Stepped SVG Dependency Connectors between Dependent Tasks & Subtasks
  renderGanttDependencyCurves(barPositions, groupBarPositions, subtaskBarPositions, criticalPathInfo);

  // 5. Timeline Body Drop & Double-Click Handler for Instant Task Creation
  timelineBody.ondblclick = (e) => {
    if (e.target.closest('.gantt-bar') || e.target.closest('.gantt-milestone-marker') || e.target.closest('.gantt-dep-connector-group')) return;
    const rect = timelineBody.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const targetDate = pxToDateStr(clickX);
    openCreateTaskModal({ start_date: targetDate, due_date: targetDate });
  };

  timelineBody.ondragover = (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  };
  timelineBody.ondrop = async (e) => {
    e.preventDefault();
    const taskId = e.dataTransfer.getData('text/plain') || window.__draggedTaskId;
    if (taskId) {
      const rect = timelineBody.getBoundingClientRect();
      const dropX = e.clientX - rect.left;
      const targetDate = pxToDateStr(dropX);
      const dragCtx = window.__draggedTaskContext;
      const isCross = (isSplitModeActive && dragCtx?.sourceView && dragCtx.sourceView !== 'gantt') || e.altKey;

      if (isCross) {
        await window.cloneTaskToView(taskId, `Gantt Timeline (${targetDate})`, { start_date: targetDate, due_date: targetDate });
      } else {
        await updateTaskDates(taskId, targetDate, targetDate);
        showToast(`Moved task start date to ${targetDate}`, 'success');
      }
    }
  };

  // Auto-scroll to first task cluster or Today once per workspace load so bars are immediately in view
  const scrollScope = `${activeWorkspaceId}:${selectedProject}`;
  if (timelineArea && ganttInitialScrollDoneForWs !== scrollScope && displayTasks.length > 0) {
    ganttInitialScrollDoneForWs = scrollScope;
    requestAnimationFrame(() => {
      let minBarX = Infinity;
      barPositions.forEach(pos => {
        if (pos.left < minBarX) minBarX = pos.left;
      });
      if (Number.isFinite(minBarX) && minBarX > timelineArea.clientWidth * 0.65) {
        timelineArea.scrollLeft = Math.max(0, minBarX - 100);
      }
    });
  }
  if (focusedTaskId && focusedField) {
    const nextInput = document.getElementById(`gantt-side-${focusedTaskId}`)?.querySelector(`[data-field="${focusedField}"]`);
    nextInput?.focus({ preventScroll: true });
    if (nextInput && focusedSelection) nextInput.setSelectionRange(...focusedSelection);
  }
}

function renderGanttDependencyCurves(barPositions, groupBarPositions = new Map(), subtaskBarPositions = [], criticalPathInfo = null) {
  const timelineBody = document.getElementById('gantt-timeline-body');
  if (!timelineBody) return;

  const existingSvg = document.getElementById('gantt-dependencies-svg');
  if (existingSvg) existingSvg.remove();

  const totalWidth = parseFloat(timelineBody.style.width) || timelineBody.scrollWidth || 2000;
  const totalHeight = parseFloat(timelineBody.style.minHeight) || timelineBody.scrollHeight || 600;

  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.id = 'gantt-dependencies-svg';
  svg.setAttribute('width', `${totalWidth}`);
  svg.setAttribute('height', `${totalHeight}`);
  svg.style.position = 'absolute';
  svg.style.left = '0';
  svg.style.top = '0';
  svg.style.width = `${totalWidth}px`;
  svg.style.height = `${totalHeight}px`;
  svg.style.overflow = 'visible';
  svg.style.pointerEvents = 'none';
  svg.style.zIndex = '14';

  svg.innerHTML = `
    <defs>
      <marker id="dep-arrow-hard" viewBox="0 0 10 10" refX="7.5" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto">
        <path d="M 0 1.2 L 8.5 5 L 0 8.8 z" fill="#f59e0b"/>
      </marker>
      <marker id="dep-arrow-soft" viewBox="0 0 10 10" refX="7.5" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto">
        <path d="M 0 1.2 L 8.5 5 L 0 8.8 z" fill="#38bdf8"/>
      </marker>
      <marker id="dep-arrow-conflict" viewBox="0 0 10 10" refX="7.5" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto">
        <path d="M 0 1.2 L 8.5 5 L 0 8.8 z" fill="#f43f5e"/>
      </marker>
      <marker id="dep-arrow-subtask" viewBox="0 0 10 10" refX="7.5" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto">
        <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#10b981"/>
      </marker>
    </defs>
  `;

  const resolveTaskAnchorPos = (tId) => {
    if (barPositions.has(tId)) return barPositions.get(tId);
    // Fallback to collapsed group summary bar if the task is inside a collapsed group
    const tObj = (activeTasks || []).find(t => t.id === tId) || (allLoadedTasks || []).find(t => t.id === tId);
    if (tObj && ganttGroupingMode !== 'flat') {
      const grp = window.getGanttTaskGroupKey(tObj, ganttGroupingMode) || 'General Tasks';
      if (ganttCollapsedGroups.has(grp) && groupBarPositions.has(grp)) {
        return groupBarPositions.get(grp);
      }
    }
    return null;
  };

  const getRowCenterY = (pos) => {
    if (pos.timeRow && pos.timeRow.offsetHeight > 0 && pos.timeRow.offsetTop > 0) {
      return pos.timeRow.offsetTop + pos.timeRow.offsetHeight / 2;
    }
    return pos.centerY ?? 22;
  };

  // Clear previous .has-right-dep state before recalculating active right-port connectors
  barPositions.forEach(pos => {
    if (pos.barEl) pos.barEl.classList.remove('has-right-dep');
  });

  // 1. Render subtle ClickUp subtask chain step connectors when subtasks are expanded
  if (Array.isArray(subtaskBarPositions) && subtaskBarPositions.length > 0) {
    subtaskBarPositions.forEach(group => {
      const parentPos = barPositions.get(group.parentTaskId);
      const steps = group.steps || [];
      if (parentPos && steps.length > 0) {
        // Connect parent start to first subtask start
        const first = steps[0];
        const pY = getRowCenterY(parentPos);
        const fY = (first.timeRow && first.timeRow.offsetHeight > 0 && first.timeRow.offsetTop > 0)
          ? (first.timeRow.offsetTop + first.timeRow.offsetHeight / 2)
          : first.centerY;
        const { d: parentToFirstD } = window.buildClickUpDependencyPath(parentPos.left, pY, first.left, fY, 'SS', { stub: 10, cornerRadius: 4 });
        const pPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        pPath.setAttribute('d', parentToFirstD);
        pPath.setAttribute('stroke', 'rgba(16, 185, 129, 0.45)');
        pPath.setAttribute('stroke-width', '1.35');
        pPath.setAttribute('stroke-dasharray', '3,3');
        pPath.setAttribute('fill', 'none');
        pPath.setAttribute('marker-end', 'url(#dep-arrow-subtask)');
        svg.appendChild(pPath);
      }

      for (let i = 0; i < steps.length - 1; i++) {
        const s1 = steps[i];
        const s2 = steps[i + 1];
        const y1 = (s1.timeRow && s1.timeRow.offsetHeight > 0 && s1.timeRow.offsetTop > 0)
          ? (s1.timeRow.offsetTop + s1.timeRow.offsetHeight / 2)
          : s1.centerY;
        const y2 = (s2.timeRow && s2.timeRow.offsetHeight > 0 && s2.timeRow.offsetTop > 0)
          ? (s2.timeRow.offsetTop + s2.timeRow.offsetHeight / 2)
          : s2.centerY;
        const { d } = window.buildClickUpDependencyPath(s1.left + s1.width, y1, s2.left, y2, 'FS', { stub: 10, cornerRadius: 4, gutterOffset: 18 });
        const stPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        stPath.setAttribute('d', d);
        stPath.setAttribute('stroke', 'rgba(16, 185, 129, 0.55)');
        stPath.setAttribute('stroke-width', '1.4');
        stPath.setAttribute('fill', 'none');
        stPath.setAttribute('marker-end', 'url(#dep-arrow-subtask)');
        svg.appendChild(stPath);
      }
    });
  }

  // 2. Render Primary Task Dependency Connectors (FS / SS / FF / SF)
  const pool = (activeTasks && activeTasks.length) ? activeTasks : (allLoadedTasks || []);
  let renderedLinksCount = 0;
  let conflictLinksCount = 0;

  pool.forEach((task) => {
    const deps = window.getEffectiveTaskDependencies(task, pool);
    if (!deps.length) return;

    const tgtPos = resolveTaskAnchorPos(task.id);
    if (!tgtPos) return;

    deps.forEach((dep) => {
      const srcPos = resolveTaskAnchorPos(dep.taskId);
      if (!srcPos || srcPos === tgtPos) return;

      const relType = dep.type || 'FS';
      if ((relType === 'FS' || relType === 'FF') && srcPos.barEl) {
        srcPos.barEl.classList.add('has-right-dep');
      }
      if ((relType === 'FF' || relType === 'SF') && tgtPos.barEl) {
        tgtPos.barEl.classList.add('has-right-dep');
      }

      const srcTask = srcPos.task || pool.find(t => t.id === dep.taskId);
      const isHard = dep.strictness === 'hard';
      const isConflict = isHard && srcTask && window.isDependencyViolated(srcTask, task, dep);
      const edgeKey = `${dep.taskId}->${task.id}`;
      const isCriticalEdge = Boolean(criticalPathInfo && criticalPathInfo.edgeKeys && criticalPathInfo.edgeKeys.has(edgeKey));

      renderedLinksCount++;
      if (isConflict) conflictLinksCount++;

      let strokeColor = isHard ? '#f59e0b' : '#38bdf8';
      let markerId = isHard ? 'url(#dep-arrow-hard)' : 'url(#dep-arrow-soft)';
      if (isConflict || (ganttCriticalPathActive && isCriticalEdge)) {
        strokeColor = '#f43f5e';
        markerId = 'url(#dep-arrow-conflict)';
      }

      // Calculate anchor coordinates according to Primavera / ClickUp relationship:
      // FS: src right -> tgt left
      // SS: src left  -> tgt left
      // FF: src right -> tgt right
      // SF: src left  -> tgt right
      let x1 = srcPos.left + srcPos.width;
      const y1 = getRowCenterY(srcPos);
      let x2 = tgtPos.left;
      const y2 = getRowCenterY(tgtPos);

      if (relType === 'SS') {
        x1 = srcPos.left;
        x2 = tgtPos.left;
      } else if (relType === 'FF') {
        x1 = srcPos.left + srcPos.width;
        x2 = tgtPos.left + tgtPos.width;
      } else if (relType === 'SF') {
        x1 = srcPos.left;
        x2 = tgtPos.left + tgtPos.width;
      }

      const { d: dStr, badgeX, badgeY } = window.buildClickUpDependencyPath(x1, y1, x2, y2, relType, {
        stub: 16,
        cornerRadius: 6,
        gutterOffset: 22
      });

      const connGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      connGroup.setAttribute('class', `gantt-dep-connector-group ${isCriticalEdge ? 'is-critical-dep' : ''} ${isConflict ? 'is-conflict-dep' : ''}`);
      connGroup.setAttribute('data-src-id', dep.taskId);
      connGroup.setAttribute('data-tgt-id', task.id);
      connGroup.setAttribute('data-dep-type', dep.type || 'FS');

      // Wide transparent hit path so clicking/hovering any part of the line is effortless
      const hitPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      hitPath.setAttribute('class', 'gantt-dep-hit-path');
      hitPath.setAttribute('d', dStr);
      hitPath.setAttribute('stroke', 'transparent');
      hitPath.setAttribute('stroke-width', '14');
      hitPath.setAttribute('fill', 'none');
      hitPath.style.pointerEvents = 'stroke';
      hitPath.style.cursor = 'pointer';

      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('class', 'gantt-dep-visible-path');
      path.setAttribute('d', dStr);
      path.setAttribute('stroke', strokeColor);
      path.setAttribute('stroke-width', (isConflict || (ganttCriticalPathActive && isCriticalEdge)) ? '2.4' : (isHard ? '2' : '1.75'));
      path.setAttribute('fill', 'none');
      path.style.color = strokeColor;
      if (!isHard && !isConflict) path.setAttribute('stroke-dasharray', '5,4');
      path.setAttribute('marker-end', markerId);
      path.setAttribute('opacity', (ganttCriticalPathActive && !isCriticalEdge) ? '0.35' : '0.92');

      // Source port dot
      const srcDot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      srcDot.setAttribute('cx', `${x1}`);
      srcDot.setAttribute('cy', `${y1}`);
      srcDot.setAttribute('r', '3.2');
      srcDot.setAttribute('fill', strokeColor);

      // Interactive Type & Lag Badge on connector segment
      const badgeG = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      badgeG.setAttribute('class', 'gantt-dep-badge');
      badgeG.style.pointerEvents = 'auto';
      badgeG.style.cursor = 'pointer';

      const lagLabel = dep.lag ? ` ${dep.lag > 0 ? '+' : ''}${dep.lag}d` : '';
      const textVal = `${isConflict ? '! ' : ''}${dep.type || 'FS'}${lagLabel}`;
      const badgeW = Math.max(28, Math.round(textVal.length * 6.4 + 12));
      const badgeH = 16;

      badgeG.innerHTML = `
        <rect x="${(badgeX - badgeW / 2).toFixed(1)}" y="${(badgeY - badgeH / 2).toFixed(1)}" width="${badgeW}" height="${badgeH}" rx="4" fill="var(--bg-surface-elevated, #141820)" stroke="${strokeColor}" stroke-width="1.2"/>
        <text x="${badgeX.toFixed(1)}" y="${(badgeY + 3.5).toFixed(1)}" text-anchor="middle" fill="${strokeColor}" font-size="9.5" font-weight="800" font-family="var(--font-mono, monospace)">${textVal}</text>
      `;

      const setGroupHover = (hovering) => {
        connGroup.classList.toggle('is-highlighted', hovering);
        if (srcPos.barEl) srcPos.barEl.classList.toggle('dep-connected-highlight', hovering);
        if (tgtPos.barEl) tgtPos.barEl.classList.toggle('dep-connected-highlight', hovering);
      };

      hitPath.onmouseenter = () => setGroupHover(true);
      hitPath.onmouseleave = () => setGroupHover(false);
      badgeG.onmouseenter = () => setGroupHover(true);
      badgeG.onmouseleave = () => setGroupHover(false);

      const handleOpenInspector = (e) => {
        e.stopPropagation();
        e.preventDefault();
        window.openGanttDependencyPopover(dep.taskId, task.id, e.clientX, e.clientY);
      };
      hitPath.onclick = handleOpenInspector;
      badgeG.onclick = handleOpenInspector;

      connGroup.appendChild(hitPath);
      connGroup.appendChild(path);
      connGroup.appendChild(srcDot);
      connGroup.appendChild(badgeG);
      svg.appendChild(connGroup);
    });
  });

  // Update toolbar dependency summary pill
  const depSummaryPill = document.getElementById('gantt-dep-summary-pill');
  const depCountText = document.getElementById('gantt-dep-count-text');
  if (depCountText) {
    depCountText.innerText = conflictLinksCount > 0
      ? `${renderedLinksCount} link${renderedLinksCount === 1 ? '' : 's'} · ${conflictLinksCount} conflict${conflictLinksCount === 1 ? '' : 's'}`
      : `${renderedLinksCount} link${renderedLinksCount === 1 ? '' : 's'}`;
  }
  if (depSummaryPill) {
    depSummaryPill.classList.toggle('has-conflicts', conflictLinksCount > 0);
  }

  timelineBody.appendChild(svg);
}

// TEAM MEMBER REASSIGNMENT PICKER
let targetPickerTaskId = null;

window.quickReassignTask = (taskId, e) => {
  if (e) e.stopPropagation();
  const task = (allLoadedTasks || []).find(t => t.id === taskId) || (activeTasks || []).find(t => t.id === taskId);
  if (!task) return;

  targetPickerTaskId = taskId;
  const sub = document.getElementById('picker-task-title-sub');
  if (sub) sub.innerText = `Reassigning: "${task.title}"`;

  const searchInput = document.getElementById('reassign-member-search');
  if (searchInput) searchInput.value = '';

  filterTeamMemberPicker('');

  const modal = document.getElementById('team-member-picker-modal-overlay');
  if (modal) modal.style.display = 'flex';
  setTimeout(() => searchInput?.focus(), 50);
};
window.quickReassignGanttTask = window.quickReassignTask;

window.closeTeamMemberPickerModal = () => {
  const modal = document.getElementById('team-member-picker-modal-overlay');
  if (modal) modal.style.display = 'none';
  targetPickerTaskId = null;
};

window.filterTeamMemberPicker = (query) => {
  const container = document.getElementById('reassign-members-list');
  if (!container) return;

  const task = (allLoadedTasks || []).find(t => t.id === targetPickerTaskId) || (activeTasks || []).find(t => t.id === targetPickerTaskId);
  const curAssignee = task ? (task.assignee_name || task.assignee || '').toLowerCase() : '';
  const q = (query || '').toLowerCase().trim();

  const filtered = teamMembers.filter(m => {
    if (!q) return true;
    return m.name.toLowerCase().includes(q) || m.role.toLowerCase().includes(q) || m.email.toLowerCase().includes(q);
  });

  if (filtered.length === 0) {
    container.innerHTML = `<div style="padding:16px; text-align:center; color:var(--text-muted); font-size:12px;">No teammates matching "${query}"</div>`;
    return;
  }

  container.innerHTML = filtered.map(m => {
    const isSelected = curAssignee === m.name.toLowerCase() || curAssignee === m.id.toLowerCase();
    const avatarContent = m.is_ai 
      ? window.getLineIcon(m.id === 'ai_lumina' ? 'bot' : m.id === 'ai_hermes' ? 'zap' : 'chart', 15)
      : `<span style="font-weight:700; font-size:11px; color:${m.color};">${m.name.substring(0, 2).toUpperCase()}</span>`;
    return `
      <div class="team-member-picker-row ${isSelected ? 'selected' : ''}" onclick="selectTeamMemberForTask('${m.name}')" style="display:flex; align-items:center; justify-content:space-between; padding:8px 12px; border-radius:8px; background:var(--bg-surface); border:1px solid ${isSelected ? 'var(--brand-amber)' : 'var(--border-subtle)'}; cursor:pointer; transition:all 0.12s ease;">
        <div style="display:flex; align-items:center; gap:10px;">
          <div class="member-avatar-chip" style="background:${m.color}25; border:1px solid ${m.color}66; width:32px; height:32px; border-radius:50%; display:flex; align-items:center; justify-content:center;">
            ${avatarContent}
          </div>
          <div>
            <div style="font-weight:700; font-size:13px; color:var(--text-primary); display:flex; align-items:center; gap:6px;">
              <span>${m.name}</span>
              ${isSelected ? window.getLineIcon('check', 13) : ''}
            </div>
            <div style="font-size:11px; color:var(--text-muted);">${m.email}</div>
          </div>
        </div>
        <span class="member-role-badge" style="font-size:10.5px; padding:2px 8px; border-radius:12px; background:rgba(255,255,255,0.06); color:var(--text-secondary); border:1px solid rgba(255,255,255,0.09);">${m.role}</span>
      </div>
    `;
  }).join('');
};

window.selectTeamMemberForTask = async (memberName) => {
  if (!targetPickerTaskId) return;
  const task = (allLoadedTasks || []).find(t => t.id === targetPickerTaskId) || (activeTasks || []).find(t => t.id === targetPickerTaskId);
  if (!task) return;

  task.assignee_name = memberName;
  task.assignee = memberName.toLowerCase().split(' ')[0];

  await fetch(`/api/workspaces/${activeWorkspaceId}/tasks/${task.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ assignee_name: memberName }),
  }).catch(() => {});

  showToast(`Reassigned "${task.title}" to ${memberName}`, 'success');
  closeTeamMemberPickerModal();
  renderKanban();
  renderList();
  renderGantt();
  renderCalendar();
};

// UNIVERSAL TAG & PROJECT ALLOCATOR
let targetTagPickerTaskId = null;

window.quickReallocateTag = (taskId, e) => {
  if (e) e.stopPropagation();
  const task = (allLoadedTasks || []).find(t => t.id === taskId) || (activeTasks || []).find(t => t.id === taskId);
  if (!task) return;

  targetTagPickerTaskId = taskId;
  const sub = document.getElementById('tag-picker-task-title-sub');
  if (sub) sub.innerText = `Tagging: "${task.title}"`;

  const searchInput = document.getElementById('tag-picker-search-input');
  if (searchInput) searchInput.value = '';

  renderTagPickerGrid('');

  const modal = document.getElementById('tag-picker-modal-overlay');
  if (modal) modal.style.display = 'flex';
  setTimeout(() => searchInput?.focus(), 50);
};
window.quickReallocateSwimlane = window.quickReallocateTag;

window.closeTagPickerModal = () => {
  const modal = document.getElementById('tag-picker-modal-overlay');
  if (modal) modal.style.display = 'none';
  targetTagPickerTaskId = null;
};

window.renderTagPickerGrid = (query) => {
  const grid = document.getElementById('tag-picker-tags-grid');
  const createPrompt = document.getElementById('tag-picker-create-prompt');
  const createLabel = document.getElementById('tag-picker-create-label');
  if (!grid) return;

  const task = (allLoadedTasks || []).find(t => t.id === targetTagPickerTaskId) || (activeTasks || []).find(t => t.id === targetTagPickerTaskId);
  let taskTags = [];
  try { taskTags = typeof task?.tags === 'string' ? JSON.parse(task.tags) : (task?.tags || []); } catch(e) {}
  const currentProject = task ? (task.swimlane || '') : '';

  const q = (query || '').toLowerCase().trim();
  const allDictTags = window.tagDictionary || [];

  const matched = allDictTags.filter(t => !q || t.label.toLowerCase().includes(q));

  if (createPrompt) {
    if (q && !allDictTags.some(t => t.label.toLowerCase() === q)) {
      createPrompt.style.display = 'flex';
      if (createLabel) createLabel.innerText = `+ Create new tag "${query.trim()}"`;
    } else {
      createPrompt.style.display = 'none';
    }
  }

  if (matched.length === 0) {
    grid.innerHTML = `<div style="padding:12px; color:var(--text-muted); font-size:12px;">No matching tags found. Press Enter to create.</div>`;
    return;
  }

  grid.innerHTML = matched.map(tag => {
    const isTagApplied = taskTags.some(t => t.toLowerCase() === tag.label.toLowerCase());
    const isMainProject = currentProject.toLowerCase() === tag.label.toLowerCase();
    const isActive = isTagApplied || isMainProject;

    return `
      <div class="tag-picker-badge-card" onclick="selectTagForTask('${tag.label}')" style="display:flex; align-items:center; gap:8px; padding:6px 12px; border-radius:8px; background:${tag.color}15; border:1px solid ${isActive ? tag.color : tag.color + '40'}; cursor:pointer; transition:all 0.12s ease; ${isActive ? 'box-shadow:0 0 8px ' + tag.color + '40;' : ''}">
        <span style="width:9px; height:9px; border-radius:50%; background:${tag.color};"></span>
        <span style="font-weight:700; font-size:12.5px; color:${tag.color};">${tag.label}</span>
        ${isActive ? `<span style="display:inline-flex; align-items:center; color:${tag.color};">${window.getLineIcon('check', 11)}</span>` : ''}
      </div>
    `;
  }).join('');
};

window.selectTagForTask = async (tagLabel) => {
  if (!targetTagPickerTaskId) return;
  const task = (allLoadedTasks || []).find(t => t.id === targetTagPickerTaskId) || (activeTasks || []).find(t => t.id === targetTagPickerTaskId);
  if (!task) return;

  let taskTags = [];
  try { taskTags = typeof task.tags === 'string' ? JSON.parse(task.tags) : (task.tags || []); } catch(e) {}

  if (!taskTags.includes(tagLabel)) {
    taskTags.push(tagLabel);
  }
  task.tags = taskTags;
  task.swimlane = tagLabel; // Also updates project/swimlane

  await fetch(`/api/workspaces/${activeWorkspaceId}/tasks/${task.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      swimlane: tagLabel,
      tags: JSON.stringify(taskTags)
    }),
  }).catch(() => {});

  showToast(`Tagged "${task.title}" with [${tagLabel}]`, 'success');
  closeTagPickerModal();
  renderKanban();
  renderList();
  renderGantt();
  renderCalendar();
};

window.quickCreateTagFromPicker = async () => {
  const input = document.getElementById('tag-picker-search-input');
  const val = input ? input.value.trim() : '';
  if (!val) return;

  const defaultColors = ['#f59e0b', '#3b82f6', '#10b981', '#ec4899', '#8b5cf6', '#06b6d4', '#ef4444'];
  const pickedColor = defaultColors[window.tagDictionary.length % defaultColors.length];

  if (!window.tagDictionary.some(t => t.label.toLowerCase() === val.toLowerCase())) {
    window.tagDictionary.push({
      id: `tag_${Date.now()}`,
      label: val,
      color: pickedColor,
      category: 'initiative',
      lead_role: 'Lead Architect',
      lead_user: (typeof currentUserName !== 'undefined' && currentUserName) ? currentUserName : 'Vlad'
    });
    saveTagDictionary();
  }

  await selectTagForTask(val);
};

// ==========================================================================
// ZED & WINDOWS-STYLE DUAL-PANE SPLIT WORKSPACE ENGINE
// ==========================================================================
let isSplitModeActive = false;
window.isSplitModeActive = false;
let splitLeftView = 'kanban';
let splitRightView = 'gantt';
let splitOrientation = 'vertical'; // 'vertical' (side-by-side) or 'horizontal' (stacked rows)
let splitLeftWidthRatio = 50;

const ALL_VIEWPORT_PANEL_IDS = [
  'panel-kanban', 'panel-gantt', 'panel-board', 'panel-timeline', 'panel-list',
  'panel-calendar', 'panel-page', 'panel-docs', 'panel-blobs', 'panel-mcp',
  'panel-topology', 'panel-rocks', 'panel-meetings', 'panel-scorecard',
  'panel-vision', 'panel-feedback', 'panel-org', 'panel-team', 'panel-howto'
];

const SPLIT_SUPPORTED_VIEWS = [
  'kanban', 'gantt', 'list', 'calendar', 'timeline', 'board', 'page', 'docs',
  'mcp', 'blobs', 'topology', 'rocks', 'meetings', 'scorecard', 'vision',
  'feedback', 'org', 'team', 'howto'
];

window.toggleSplitViewMode = () => {
  if (isSplitModeActive) {
    window.closeSplitViewMode();
  } else {
    window.openSplitViewMode();
  }
};

window.openSplitViewMode = (leftView = null, rightView = null, orientation = null) => {
  isSplitModeActive = true;
  window.isSplitModeActive = true;
  if (orientation) splitOrientation = orientation;
  if (window.innerWidth <= 768) splitOrientation = 'horizontal';
  if (leftView) splitLeftView = leftView;
  else splitLeftView = activeView === 'board' ? 'board' : (activeView === 'gantt' ? 'gantt' : (activeView === 'calendar' ? 'calendar' : 'kanban'));
  
  if (rightView) splitRightView = rightView;
  else splitRightView = splitLeftView === 'gantt' ? 'calendar' : (splitLeftView === 'calendar' ? 'gantt' : (splitLeftView === 'board' ? 'kanban' : 'gantt'));

  document.getElementById('main-viewport-container')?.classList.add('split-mode-active');

  const wrapper = document.getElementById('split-viewport-wrapper');
  if (wrapper) {
    wrapper.style.display = 'flex';
    if (splitOrientation === 'horizontal') {
      wrapper.classList.add('orientation-horizontal');
      wrapper.classList.remove('orientation-vertical');
    } else {
      wrapper.classList.add('orientation-vertical');
      wrapper.classList.remove('orientation-horizontal');
    }
  }
  const tabSplit = document.getElementById('tab-split');
  if (tabSplit) {
    tabSplit.classList.add('active');
    tabSplit.setAttribute('aria-selected', 'true');
  }

  const leftSelect = document.getElementById('split-pane-left-select');
  const rightSelect = document.getElementById('split-pane-right-select');
  if (leftSelect) leftSelect.value = splitLeftView;
  if (rightSelect) rightSelect.value = splitRightView;

  document.getElementById('btn-split-vertical')?.classList.toggle('active', splitOrientation === 'vertical');
  document.getElementById('btn-split-horizontal')?.classList.toggle('active', splitOrientation === 'horizontal');

  renderSplitPanes();
  initSplitResizer();
  showToast(`Split View: ${splitLeftView.toUpperCase()} + ${splitRightView.toUpperCase()} (${splitOrientation === 'horizontal' ? 'Stacked' : 'Side-by-Side'})`, 'info');
};

window.setSplitOrientation = (orientation) => {
  if (window.innerWidth <= 768) orientation = 'horizontal';
  splitOrientation = orientation;
  const wrapper = document.getElementById('split-viewport-wrapper');
  if (wrapper) {
    if (orientation === 'horizontal') {
      wrapper.classList.add('orientation-horizontal');
      wrapper.classList.remove('orientation-vertical');
    } else {
      wrapper.classList.add('orientation-vertical');
      wrapper.classList.remove('orientation-horizontal');
    }
  }
  document.getElementById('btn-split-vertical')?.classList.toggle('active', orientation === 'vertical');
  document.getElementById('btn-split-horizontal')?.classList.toggle('active', orientation === 'horizontal');

  const leftIcon = document.getElementById('split-pane-left-icon');
  const rightIcon = document.getElementById('split-pane-right-icon');
  if (leftIcon) leftIcon.innerText = orientation === 'horizontal' ? '⬓' : '◧';
  if (rightIcon) rightIcon.innerText = orientation === 'horizontal' ? '⬒' : '◨';

  const resizerHandle = document.querySelector('.split-resizer-handle');
  if (resizerHandle) resizerHandle.innerText = orientation === 'horizontal' ? '⋯' : '⋮';

  if (splitLeftView === 'gantt' || splitRightView === 'gantt') renderGantt();
  if (splitLeftView === 'board' || splitRightView === 'board') {
    if (canvasInstance) {
      canvasInstance.updateActionToolbarPosition();
      canvasInstance.renderTransform();
    }
  }
  showToast(`Split Layout: ${orientation === 'horizontal' ? 'Stacked Rows (Top / Bottom)' : 'Side-by-Side Columns (Left / Right)'}`, 'info');
};

window.applySplitPreset = (val) => {
  if (!val) return;
  const [left, right] = val.split(',');
  if (left && right) {
    window.openSplitViewMode(left, right, splitOrientation);
  }
};

window.closeSplitViewMode = () => {
  isSplitModeActive = false;
  window.isSplitModeActive = false;
  const wrapper = document.getElementById('split-viewport-wrapper');
  if (wrapper) wrapper.style.display = 'none';
  const tabSplit = document.getElementById('tab-split');
  if (tabSplit) {
    tabSplit.classList.remove('active');
    tabSplit.setAttribute('aria-selected', 'false');
  }

  // Re-attach all panels back to #main-viewport-container
  const mainContainer = document.getElementById('main-viewport-container');
  if (mainContainer) {
    mainContainer.classList.remove('split-mode-active');
    ALL_VIEWPORT_PANEL_IDS.forEach(id => {
      const el = document.getElementById(id);
      if (el && el.parentElement !== mainContainer) {
        mainContainer.appendChild(el);
        el.style.display = '';
      }
    });
  }

  switchView(activeView || 'kanban');
  showToast('Single View Restored', 'info');
};

window.closeSplitPane = (paneToClose) => {
  const remainingView = paneToClose === 'left' ? splitRightView : splitLeftView;
  window.closeSplitViewMode();
  window.switchView(remainingView);
  showToast(`Closed ${paneToClose.toUpperCase()} frame. Restored ${remainingView.toUpperCase()}!`, 'info');
};

window.maximizeSplitPane = (pane) => {
  const viewToMaximize = pane === 'left' ? splitLeftView : splitRightView;
  window.closeSplitViewMode();
  window.switchView(viewToMaximize);
  showToast(`Maximized ${viewToMaximize.toUpperCase()}!`, 'info');
};

window.handlePaneHeaderDragStart = (e, pane) => {
  e.dataTransfer.setData('application/pmtool-pane', pane);
  e.dataTransfer.setData('text/plain', pane === 'left' ? splitLeftView : splitRightView);
  window.__draggedViewTab = pane === 'left' ? splitLeftView : splitRightView;
  const overlay = document.getElementById('snap-dock-overlay');
  if (overlay) overlay.style.display = 'grid';
};

window.handlePaneDrop = (e, targetPane) => {
  if (e && e.preventDefault) e.preventDefault();
  const overlay = document.getElementById('snap-dock-overlay');
  if (overlay) overlay.style.display = 'none';

  let draggedPane = null;
  let viewName = null;
  if (e && e.dataTransfer && typeof e.dataTransfer.getData === 'function') {
    try {
      const p = e.dataTransfer.getData('application/pmtool-pane');
      if (p === 'left' || p === 'right') draggedPane = p;
      viewName = e.dataTransfer.getData('application/pmtool-view') || e.dataTransfer.getData('text/plain');
    } catch (err) {}
  }
  if (!viewName) viewName = window.__draggedViewTab;

  if (draggedPane) {
    if (draggedPane !== targetPane) window.swapSplitPanes();
    return;
  }

  if (viewName && SPLIT_SUPPORTED_VIEWS.includes(viewName)) {
    window.onSplitPaneViewChange(targetPane, viewName);
    showToast(`Set ${targetPane.toUpperCase()} frame to ${viewName.toUpperCase()}`, 'success');
  }
};

window.onSplitPaneViewChange = (pane, viewName) => {
  if (pane === 'left') {
    if (viewName === splitRightView) {
      splitRightView = splitLeftView;
    }
    splitLeftView = viewName;
  } else {
    if (viewName === splitLeftView) {
      splitLeftView = splitRightView;
    }
    splitRightView = viewName;
  }
  const leftSelect = document.getElementById('split-pane-left-select');
  const rightSelect = document.getElementById('split-pane-right-select');
  if (leftSelect) leftSelect.value = splitLeftView;
  if (rightSelect) rightSelect.value = splitRightView;
  renderSplitPanes();
};

window.swapSplitPanes = () => {
  const temp = splitLeftView;
  splitLeftView = splitRightView;
  splitRightView = temp;
  const leftSelect = document.getElementById('split-pane-left-select');
  const rightSelect = document.getElementById('split-pane-right-select');
  if (leftSelect) leftSelect.value = splitLeftView;
  if (rightSelect) rightSelect.value = splitRightView;
  renderSplitPanes();
  showToast('Swapped left and right frames', 'info');
};

window.setSplitRatio = (ratioPct) => {
  splitLeftWidthRatio = ratioPct;
  document.documentElement.style.setProperty('--split-left-width', `${ratioPct}%`);
  if (canvasInstance) {
    canvasInstance.updateActionToolbarPosition();
    canvasInstance.renderTransform();
  }
  if (splitLeftView === 'gantt' || splitRightView === 'gantt') renderGantt();
};

// Windows-Style Tab Dragging & Snap Zones
window.handleViewTabDragStart = (e, viewName) => {
  e.dataTransfer.setData('text/plain', viewName);
  e.dataTransfer.setData('application/pmtool-view', viewName);
  window.__draggedViewTab = viewName;
  const overlay = document.getElementById('snap-dock-overlay');
  if (overlay) overlay.style.display = 'grid';
};

window.handleViewTabDragEnd = (e) => {
  const overlay = document.getElementById('snap-dock-overlay');
  if (overlay) overlay.style.display = 'none';
  window.__draggedViewTab = null;
  document.querySelectorAll('.split-pane').forEach(p => p.classList.remove('pane-drag-over'));
};

window.handleSnapDragOver = (e, zone) => {
  e.preventDefault();
  e.dataTransfer.dropEffect = 'copy';
  e.currentTarget.classList.add('snap-hover');
};

window.handleSnapDragLeave = (e) => {
  e.currentTarget.classList.remove('snap-hover');
};

window.handleSnapDrop = (e, zone) => {
  e.preventDefault();
  e.currentTarget.classList.remove('snap-hover');
  const overlay = document.getElementById('snap-dock-overlay');
  if (overlay) overlay.style.display = 'none';
  const viewName = e.dataTransfer.getData('application/pmtool-view') || e.dataTransfer.getData('text/plain') || window.__draggedViewTab || 'gantt';
  window.snapSplitView(viewName, zone);
};

window.snapSplitView = (viewName, zone) => {
  const currentMain = activeView || 'kanban';
  if (zone === 'left') {
    window.openSplitViewMode(viewName, currentMain === viewName ? 'gantt' : currentMain, 'vertical');
  } else if (zone === 'right') {
    window.openSplitViewMode(currentMain === viewName ? 'kanban' : currentMain, viewName, 'vertical');
  } else if (zone === 'top') {
    window.openSplitViewMode(viewName, currentMain === viewName ? 'gantt' : currentMain, 'horizontal');
  } else if (zone === 'bottom') {
    window.openSplitViewMode(currentMain === viewName ? 'kanban' : currentMain, viewName, 'horizontal');
  }
  showToast(`Snapped ${viewName.toUpperCase()} to ${zone.toUpperCase()} (${zone === 'top' || zone === 'bottom' ? 'Stacked Rows' : 'Side-by-Side'})`, 'success');
};

// Cross-Pane Task Drag & Clone Engine
window.cloneTaskToView = async (taskId, targetView, extraProps = {}) => {
  const src = (allLoadedTasks || []).find(t => t.id === taskId) || (activeTasks || []).find(t => t.id === taskId);
  if (!src) return null;
  const copyTitle = extraProps.preserveTitle ? src.title : (src.title.endsWith('(Copy)') ? src.title : `${src.title} (Copy)`);
  const cloned = {
    ...JSON.parse(JSON.stringify(src)),
    id: `tsk_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
    title: copyTitle,
    ...extraProps
  };
  delete cloned.preserveTitle;
  
  if (!activeTasks.some(t => t.id === cloned.id)) activeTasks.push(cloned);
  if (!allLoadedTasks.some(t => t.id === cloned.id)) allLoadedTasks.push(cloned);

  try {
    await fetch(`/api/workspaces/${activeWorkspaceId}/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(cloned)
    });
  } catch (e) {}

  if (isSplitModeActive) {
    renderSplitPanes();
  } else {
    if (activeView === 'kanban') renderKanban();
    if (activeView === 'gantt') renderGantt();
    if (activeView === 'list') renderList();
    if (activeView === 'calendar') renderCalendar();
  }
  showToast(`Cloned "${cloned.title}" to ${targetView}`, 'success');
  return cloned;
};

function renderSplitPanes() {
  const leftBody = document.getElementById('split-pane-left-body');
  const rightBody = document.getElementById('split-pane-right-body');
  const mainContainer = document.getElementById('main-viewport-container');
  if (!leftBody || !rightBody || !mainContainer) return;

  const leftPanel = document.getElementById(`panel-${splitLeftView}`);
  const rightPanel = document.getElementById(`panel-${splitRightView}`);

  // Re-parent other panels back to mainContainer to preserve state & DOM trees and strictly hide them
  ALL_VIEWPORT_PANEL_IDS.forEach(id => {
    const el = document.getElementById(id);
    if (el && el !== leftPanel && el !== rightPanel) {
      if (el.parentElement !== mainContainer) {
        mainContainer.appendChild(el);
      }
      el.style.display = 'none';
      el.classList.remove('active');
    }
  });

  if (leftPanel) {
    leftPanel.classList.add('active');
    leftPanel.style.display = 'flex';
    leftBody.appendChild(leftPanel);
  }
  if (rightPanel) {
    rightPanel.classList.add('active');
    rightPanel.style.display = 'flex';
    rightBody.appendChild(rightPanel);
  }

  if (splitLeftView === 'kanban' || splitRightView === 'kanban') renderKanban();
  if (splitLeftView === 'gantt' || splitRightView === 'gantt') renderGantt();
  if (splitLeftView === 'list' || splitRightView === 'list') renderList();
  if (splitLeftView === 'calendar' || splitRightView === 'calendar') renderCalendar();
  if (splitLeftView === 'topology' || splitRightView === 'topology') renderTagTopologyView();
  if (splitLeftView === 'docs' || splitRightView === 'docs') loadDocs?.();
  if (splitLeftView === 'blobs' || splitRightView === 'blobs') loadR2Blobs?.();
  if (splitLeftView === 'mcp' || splitRightView === 'mcp') window.onMcpToolChange?.();
  if (splitLeftView === 'team' || splitRightView === 'team') window.renderTeamDirectoryView?.();
  if (splitLeftView === 'howto' || splitRightView === 'howto') window.renderHowToView?.();
  if (splitLeftView === 'rocks' || splitRightView === 'rocks') {
    window.renderRocksUI?.();
    window.loadRocksData?.();
  }
  if (splitLeftView === 'meetings' || splitRightView === 'meetings') {
    window.loadMeetingsData?.();
  }
  if (splitLeftView === 'scorecard' || splitRightView === 'scorecard') {
    window.loadScorecardData?.();
  }
  if (splitLeftView === 'vision' || splitRightView === 'vision') {
    window.renderVisionView?.();
    window.loadVisionData?.();
  }
  if (splitLeftView === 'feedback' || splitRightView === 'feedback') {
    window.loadFeedbackData?.();
    window.renderFeedbackUI?.();
  }
  if (splitLeftView === 'org' || splitRightView === 'org') {
    window.loadOrgData?.();
    window.renderOrgUI?.();
  }
  if (splitLeftView === 'board' || splitRightView === 'board') {
    if (canvasInstance) {
      canvasInstance.updateActionToolbarPosition();
      canvasInstance.renderTransform();
    }
  }
}

function initSplitResizer() {
  const resizer = document.getElementById('split-resizer');
  const indicator = document.getElementById('split-resize-indicator');
  if (!resizer || resizer._hasInit) return;
  resizer._hasInit = true;

  let isResizing = false;
  resizer.addEventListener('pointerdown', (e) => {
    isResizing = true;
    resizer.classList.add('is-resizing');
    document.body.style.cursor = splitOrientation === 'horizontal' ? 'row-resize' : 'col-resize';
    document.body.style.userSelect = 'none';
    if (indicator) {
      indicator.style.display = 'block';
      indicator.innerText = splitOrientation === 'horizontal'
        ? `Top: ${splitLeftWidthRatio}% · Bottom: ${100 - splitLeftWidthRatio}%`
        : `Left: ${splitLeftWidthRatio}% · Right: ${100 - splitLeftWidthRatio}%`;
    }
  });

  window.addEventListener('pointermove', (e) => {
    if (!isResizing) return;
    const wrapperEl = document.getElementById('split-viewport-wrapper');
    if (!wrapperEl) return;
    const containerRect = wrapperEl.getBoundingClientRect();
    if (splitOrientation === 'horizontal') {
      const mouseY = e.clientY - containerRect.top;
      const pct = Math.max(15, Math.min(85, Math.round((mouseY / containerRect.height) * 100)));
      window.setSplitRatio(pct);
      if (indicator) indicator.innerText = `Top: ${pct}% · Bottom: ${100 - pct}%`;
    } else {
      const mouseX = e.clientX - containerRect.left;
      const pct = Math.max(15, Math.min(85, Math.round((mouseX / containerRect.width) * 100)));
      window.setSplitRatio(pct);
      if (indicator) indicator.innerText = `Left: ${pct}% · Right: ${100 - pct}%`;
    }
  });

  window.addEventListener('pointerup', () => {
    if (isResizing) {
      isResizing = false;
      resizer.classList.remove('is-resizing');
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      if (indicator) {
        setTimeout(() => { if (!isResizing) indicator.style.display = 'none'; }, 600);
      }
    }
  });
}

// 7. APPLE CALENDAR VIEW ENGINE (macOS / iOS HIG Standard)
let calendarViewMode = 'month'; // 'month' | 'week' | 'day' | 'agenda'
let calendarSwimlaneFilter = '';
let selectedCalendarDayDate = new Date().toISOString().split('T')[0];

function initCalendar() {
  window.calendarToday = () => {
    calendarDate = new Date();
    selectedCalendarDayDate = new Date().toISOString().split('T')[0];
    renderCalendar();
    showToast('Jumped to Today', 'info');
  };

  window.calendarPrevMonth = () => {
    if (calendarViewMode === 'day') {
      calendarDate.setDate(calendarDate.getDate() - 1);
    } else if (calendarViewMode === 'week') {
      calendarDate.setDate(calendarDate.getDate() - 7);
    } else {
      calendarDate.setMonth(calendarDate.getMonth() - 1);
    }
    renderCalendar();
  };

  window.calendarNextMonth = () => {
    if (calendarViewMode === 'day') {
      calendarDate.setDate(calendarDate.getDate() + 1);
    } else if (calendarViewMode === 'week') {
      calendarDate.setDate(calendarDate.getDate() + 7);
    } else {
      calendarDate.setMonth(calendarDate.getMonth() + 1);
    }
    renderCalendar();
  };

  window.setCalendarMode = (mode) => {
    calendarViewMode = mode;
    ['month', 'week', 'day', 'agenda'].forEach(m => {
      const btn = document.getElementById(`cal-mode-${m}`);
      if (btn) btn.classList.toggle('active', m === mode);
      const container = document.getElementById(`calendar-${m}-container`);
      if (container) {
        container.style.display = m === mode ? 'block' : 'none';
        container.classList.toggle('active', m === mode);
      }
    });
    renderCalendar();
  };

  window.onCalendarFilterChange = () => {
    const select = document.getElementById('cal-filter-swimlane');
    calendarSwimlaneFilter = select ? select.value : '';
    renderCalendar();
  };

  window.openCreateTaskForCurrentDate = () => {
    const dStr = selectedCalendarDayDate || new Date().toISOString().split('T')[0];
    openCreateTaskModal({ start_date: dStr, due_date: dStr });
  };
}

function renderCalendar() {
  populateCalendarFilterSwimlanes();

  if (calendarViewMode === 'week') {
    renderAppleCalendarWeek();
  } else if (calendarViewMode === 'day') {
    renderAppleCalendarDay();
  } else if (calendarViewMode === 'agenda') {
    renderAppleCalendarAgenda();
  } else {
    renderAppleCalendarMonth();
  }
  window.renderCalendarEngineUI?.();
}

function populateCalendarFilterSwimlanes() {
  const select = document.getElementById('cal-filter-swimlane');
  if (!select || select.options.length > 1) return;
  customSwimlanes.forEach(sl => {
    const opt = document.createElement('option');
    opt.value = sl;
    opt.innerText = sl;
    select.appendChild(opt);
  });
}

function getDayTasks(dateStr) {
  const filter = calendarSwimlaneFilter || document.getElementById('cal-filter-swimlane')?.value || '';
  return activeTasks.filter(t => {
    if (filter && t.swimlane !== filter) return false;
    if (t.due_date === dateStr || t.start_date === dateStr) return true;
    if (t.start_date && t.due_date && t.start_date <= dateStr && dateStr <= t.due_date) return true;
    return false;
  });
}

function getDayMeetings(dateStr) {
  const meetings = window.meetingsState?.meetings || [];
  return meetings.filter(m => {
    if (!m || !m.scheduledAt) return false;
    const mDate = m.scheduledAt.split('T')[0];
    return mDate === dateStr;
  });
}

function createCalendarMeetingPill(meeting) {
  const metaByType = {
    l10: { color: '#a855f7', label: 'L10', bg: 'rgba(168, 85, 247, 0.16)', border: 'rgba(168, 85, 247, 0.45)' },
    quarterly_pulsing: { color: '#f59e0b', label: 'Quarterly', bg: 'rgba(245, 158, 11, 0.16)', border: 'rgba(245, 158, 11, 0.45)' },
    one_on_one: { color: '#10b981', label: '1-on-1', bg: 'rgba(16, 185, 129, 0.16)', border: 'rgba(16, 185, 129, 0.45)' },
    standup: { color: '#0ea5e9', label: 'Standup', bg: 'rgba(14, 165, 233, 0.16)', border: 'rgba(14, 165, 233, 0.45)' }
  };
  const meta = metaByType[meeting.meetingType] || { color: '#8b5cf6', label: 'Meeting', bg: 'rgba(139, 92, 246, 0.16)', border: 'rgba(139, 92, 246, 0.45)' };
  const isDone = meeting.status === 'completed';
  const isRunning = meeting.status === 'in_progress';
  const safeTitle = escapeHtml(meeting.title || 'Meeting Session');

  let timeStr = '';
  if (meeting.scheduledAt && meeting.scheduledAt.includes('T')) {
    const timePart = meeting.scheduledAt.split('T')[1].slice(0, 5);
    if (timePart) timeStr = ` [${timePart}]`;
  }

  const pill = document.createElement('div');
  pill.className = `cal-task-pill cal-meeting-pill ${isDone ? 'done' : ''} ${isRunning ? 'running' : ''}`;
  pill.style.background = meta.bg;
  pill.style.border = `1px solid ${meta.border}`;
  pill.title = `${meeting.title} (${meta.label})${timeStr} - ${(meeting.status || 'planned').toUpperCase()}`;

  pill.innerHTML = `
    <span style="display:inline-flex; align-items:center; justify-content:center; width:5px; height:5px; border-radius:50%; background:${meta.color}; flex-shrink:0; ${isRunning ? 'box-shadow: 0 0 6px ' + meta.color + ';' : ''}"></span>
    <span style="font-size:9px; font-weight:700; color:${meta.color}; text-transform:uppercase; letter-spacing:0.3px; flex-shrink:0;">${meta.label}</span>
    <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap; flex:1; font-weight:600; color:var(--text-primary); ${isDone ? 'text-decoration:line-through; opacity:0.75;' : ''}">${safeTitle}</span>
  `;

  pill.onclick = (e) => {
    e.stopPropagation();
    if (typeof window.switchView === 'function') {
      window.switchView('meetings');
    }
    if (typeof window.openMeetingRunner === 'function') {
      window.openMeetingRunner(meeting.id);
    }
  };

  return pill;
}

function renderAppleCalendarMonth() {
  const monthTitle = document.getElementById('calendar-current-month');
  const grid = document.getElementById('calendar-days-grid');
  if (!monthTitle || !grid) return;

  const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const y = calendarDate.getFullYear();
  const m = calendarDate.getMonth();
  monthTitle.innerText = `${monthNames[m]} ${y}`;

  grid.innerHTML = '';

  const firstDay = new Date(y, m, 1).getDay();
  const startDay = (firstDay === 0 ? 6 : firstDay - 1);
  const daysInMonth = new Date(y, m + 1, 0).getDate();
  const daysInPrevMonth = new Date(y, m, 0).getDate();
  const todayStr = new Date().toISOString().split('T')[0];

  // Prev Month Days
  for (let i = startDay - 1; i >= 0; i--) {
    const dNum = daysInPrevMonth - i;
    const prevM = m === 0 ? 11 : m - 1;
    const prevY = m === 0 ? y - 1 : y;
    const dStr = dNum < 10 ? `0${dNum}` : `${dNum}`;
    const mStr = (prevM + 1) < 10 ? `0${prevM + 1}` : `${prevM + 1}`;
    const dateStr = `${prevY}-${mStr}-${dStr}`;

    const cell = document.createElement('div');
    cell.className = 'cal-day-cell other-month';
    cell.innerHTML = `
      <div class="cal-day-top-row">
        <span class="cal-day-number">${dNum}</span>
      </div>
    `;
    attachCalendarCellDrop(cell, dateStr);
    grid.appendChild(cell);
  }

  // Current Month Days
  for (let d = 1; d <= daysInMonth; d++) {
    const dStr = d < 10 ? `0${d}` : `${d}`;
    const mStr = (m + 1) < 10 ? `0${m + 1}` : `${m + 1}`;
    const dateStr = `${y}-${mStr}-${dStr}`;
    const isToday = dateStr === todayStr;

    const cell = document.createElement('div');
    cell.className = `cal-day-cell ${isToday ? 'today' : ''}`;
    cell.onclick = () => openCalendarDayModal(dateStr);
    cell.ondblclick = (e) => {
      e.stopPropagation();
      quickAddTask('todo');
      const dInp = document.getElementById('task-due-date');
      if (dInp) dInp.value = dateStr;
    };
    cell.oncontextmenu = (e) => {
      if (!e.target.closest('.cal-task-pill')) {
        e.preventDefault();
        e.stopPropagation();
        window.openViewContextMenu(e, 'calendar', { date: dateStr });
      }
    };

    const topRow = document.createElement('div');
    topRow.className = 'cal-day-top-row';
    topRow.innerHTML = `
      <span class="cal-day-number" title="${dateStr}">${d}</span>
    `;
    cell.appendChild(topRow);

    attachCalendarCellDrop(cell, dateStr);

    const dayTasks = getDayTasks(dateStr);
    const dayMeetings = getDayMeetings(dateStr);
    const MAX_VISIBLE = 3;

    const allItems = [
      ...dayMeetings.map(m => ({ type: 'meeting', data: m })),
      ...dayTasks.map(t => ({ type: 'task', data: t }))
    ];

    const visibleItems = allItems.slice(0, MAX_VISIBLE);
    visibleItems.forEach(item => {
      if (item.type === 'meeting') {
        cell.appendChild(createCalendarMeetingPill(item.data));
      } else {
        cell.appendChild(createCalendarTaskPill(item.data));
      }
    });

    if (allItems.length > MAX_VISIBLE) {
      const moreCount = allItems.length - MAX_VISIBLE;
      const morePill = document.createElement('div');
      morePill.className = 'cal-more-pill';
      morePill.innerText = `+${moreCount} more`;
      morePill.onclick = (e) => {
        e.stopPropagation();
        openCalendarDayModal(dateStr);
      };
      cell.appendChild(morePill);
    }

    grid.appendChild(cell);
  }

  // Trailing Days
  const totalRendered = startDay + daysInMonth;
  const trailingDays = (7 - (totalRendered % 7)) % 7;
  for (let d = 1; d <= trailingDays; d++) {
    const nextM = m === 11 ? 0 : m + 1;
    const nextY = m === 11 ? y + 1 : y;
    const dStr = d < 10 ? `0${d}` : `${d}`;
    const mStr = (nextM + 1) < 10 ? `0${nextM + 1}` : `${nextM + 1}`;
    const dateStr = `${nextY}-${mStr}-${dStr}`;

    const cell = document.createElement('div');
    cell.className = 'cal-day-cell other-month';
    cell.innerHTML = `
      <div class="cal-day-top-row">
        <span class="cal-day-number">${d}</span>
      </div>
    `;
    attachCalendarCellDrop(cell, dateStr);
    grid.appendChild(cell);
  }
}

function createCalendarTaskPill(task) {
  const taskColor = task.color || '#3b82f6';
  const isDone = task.status === 'done';
  const safeTitle = escapeHtml(task.title || 'Untitled Task');
  const safePriority = escapeHtml((task.priority || 'MED').toUpperCase());

  const pill = document.createElement('div');
  pill.className = `cal-task-pill ${isDone ? 'done' : ''}`;
  pill.draggable = true;
  pill.style.background = `${escapeHtml(taskColor)}18`;
  pill.style.border = `1px solid ${escapeHtml(taskColor)}45`;
  pill.title = `${task.title} [${safePriority}]`;

  pill.innerHTML = `
    <span style="width:5px; height:5px; border-radius:50%; background:${escapeHtml(taskColor)}; flex-shrink:0;"></span>
    <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap; flex:1; font-weight:600; color:var(--text-primary); ${isDone ? 'text-decoration:line-through; opacity:0.75;' : ''}">${safeTitle}</span>
  `;

  pill.onclick = (e) => {
    e.stopPropagation();
    openTaskDrawer(task);
  };

  pill.oncontextmenu = (e) => {
    e.preventDefault();
    e.stopPropagation();
    window.openTaskContextMenu(e, task.id);
  };

  pill.ondragstart = (e) => {
    e.dataTransfer.setData('text/plain', task.id);
    window.__draggedTaskContext = { taskId: task.id, sourceView: 'calendar' };
  };

  attachCalendarPillTouchDrag(pill, task);
  return pill;
}

let isTouchDraggingPill = false;
let touchPillGhostEl = null;
let touchPillTimer = null;

function attachCalendarPillTouchDrag(pill, task) {
  let sx = 0, sy = 0;
  pill.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1) return;
    sx = e.touches[0].clientX;
    sy = e.touches[0].clientY;
    clearTimeout(touchPillTimer);
    touchPillTimer = setTimeout(() => {
      isTouchDraggingPill = true;
      navigator.vibrate?.(25);
      touchPillGhostEl = pill.cloneNode(true);
      touchPillGhostEl.className = 'cal-task-pill touch-drag-ghost';
      touchPillGhostEl.style.width = `${pill.offsetWidth}px`;
      touchPillGhostEl.style.left = `${sx}px`;
      touchPillGhostEl.style.top = `${sy}px`;
      document.body.appendChild(touchPillGhostEl);
      pill.classList.add('is-touch-dragging');
    }, 220);
  }, { passive: true });

  pill.addEventListener('touchmove', (e) => {
    if (e.touches.length !== 1) return;
    const tx = e.touches[0].clientX, ty = e.touches[0].clientY;
    if (!isTouchDraggingPill) {
      if (Math.abs(tx - sx) > 8 || Math.abs(ty - sy) > 8) clearTimeout(touchPillTimer);
      return;
    }
    if (e.cancelable) e.preventDefault();
    if (touchPillGhostEl) {
      touchPillGhostEl.style.left = `${tx}px`;
      touchPillGhostEl.style.top = `${ty}px`;
    }
    document.querySelectorAll('.cal-touch-drag-over').forEach(el => el.classList.remove('cal-touch-drag-over'));
    const under = document.elementFromPoint(tx, ty);
    const cell = under?.closest('[data-date]');
    if (cell) cell.classList.add('cal-touch-drag-over');
  }, { passive: false });

  const end = async (e) => {
    clearTimeout(touchPillTimer);
    if (!isTouchDraggingPill) return;
    isTouchDraggingPill = false;
    if (touchPillGhostEl) { touchPillGhostEl.remove(); touchPillGhostEl = null; }
    pill.classList.remove('is-touch-dragging');
    document.querySelectorAll('.cal-touch-drag-over').forEach(el => el.classList.remove('cal-touch-drag-over'));
    const t = e.changedTouches ? e.changedTouches[0] : null;
    if (!t) return;
    const cell = document.elementFromPoint(t.clientX, t.clientY)?.closest('[data-date]');
    const dateStr = cell?.getAttribute('data-date');
    if (dateStr) {
      await updateTaskDueDate(task.id, dateStr);
    }
  };
  pill.addEventListener('touchend', end);
  pill.addEventListener('touchcancel', end);
}

function attachCalendarCellDrop(cell, dateStr) {
  cell.dataset.date = dateStr;
  cell.ondragover = (e) => e.preventDefault();
  cell.ondrop = async (e) => {
    e.preventDefault();
    const taskId = e.dataTransfer.getData('text/plain');
    if (taskId) {
      const dragCtx = window.__draggedTaskContext;
      const isCrossView = isSplitModeActive && (dragCtx?.sourceView && dragCtx.sourceView !== 'calendar') || e.altKey;
      if (isCrossView) {
        await window.cloneTaskToView(taskId, `Calendar (${dateStr})`, { start_date: dateStr, due_date: dateStr });
      } else {
        await updateTaskDueDate(taskId, dateStr);
      }
    }
  };
}

function renderAppleCalendarWeek() {
  const container = document.getElementById('calendar-week-grid');
  const monthTitle = document.getElementById('calendar-current-month');
  if (!container) return;
  container.innerHTML = '';

  const cur = new Date(calendarDate);
  const dayOfWeek = cur.getDay();
  const startOfWeek = new Date(cur);
  startOfWeek.setDate(cur.getDate() - dayOfWeek);

  const endOfWeek = new Date(startOfWeek);
  endOfWeek.setDate(startOfWeek.getDate() + 6);

  if (monthTitle) {
    monthTitle.innerText = `${startOfWeek.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} – ${endOfWeek.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`;
  }

  const todayStr = new Date().toISOString().split('T')[0];

  for (let i = 0; i < 7; i++) {
    const d = new Date(startOfWeek);
    d.setDate(startOfWeek.getDate() + i);
    const dateStr = d.toISOString().split('T')[0];
    const isToday = dateStr === todayStr;

    const col = document.createElement('div');
    col.className = `cal-week-col ${isToday ? 'today' : ''}`;
    col.innerHTML = `
      <div class="cal-week-col-header" style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid rgba(255,255,255,0.06); padding-bottom:8px; margin-bottom:8px;">
        <div>
          <div style="font-size:11px; text-transform:uppercase; color:var(--text-muted); font-weight:700;">${d.toLocaleDateString('en-US', { weekday: 'short' })}</div>
          <span class="cal-day-number ${isToday ? 'today' : ''}" style="${isToday ? 'background:#ff3b30; color:#fff; font-weight:700;' : ''}">${d.getDate()}</span>
        </div>
        <button class="btn-ghost" onclick="event.stopPropagation(); openCalendarDayModal('${dateStr}')" style="padding:2px 6px; font-size:11px;" title="Add or View Tasks">+</button>
      </div>
      <div class="cal-week-tasks-body" style="display:flex; flex-direction:column; gap:6px; flex:1; overflow-y:auto;"></div>
    `;

    const tasksBody = col.querySelector('.cal-week-tasks-body');
    const dayTasks = getDayTasks(dateStr);
    const dayMeetings = getDayMeetings(dateStr);

    if (dayTasks.length === 0 && dayMeetings.length === 0) {
      tasksBody.innerHTML = '<div style="font-size:11px; color:var(--text-faint); text-align:center; padding:16px 0;">No items</div>';
    } else {
      // 1. Render Meetings
      dayMeetings.forEach(m => {
        const metaByType = {
          l10: { color: '#a855f7', label: 'L10 Meeting', bg: 'rgba(168, 85, 247, 0.14)', border: 'rgba(168, 85, 247, 0.4)' },
          quarterly_pulsing: { color: '#f59e0b', label: 'Quarterly Pulsing', bg: 'rgba(245, 158, 11, 0.14)', border: 'rgba(245, 158, 11, 0.4)' },
          one_on_one: { color: '#10b981', label: '1-on-1 Session', bg: 'rgba(16, 185, 129, 0.14)', border: 'rgba(16, 185, 129, 0.4)' },
          standup: { color: '#0ea5e9', label: 'Daily Standup', bg: 'rgba(14, 165, 233, 0.14)', border: 'rgba(14, 165, 233, 0.4)' }
        };
        const meta = metaByType[m.meetingType] || { color: '#8b5cf6', label: 'Meeting', bg: 'rgba(139, 92, 246, 0.14)', border: 'rgba(139, 92, 246, 0.4)' };
        const isDone = m.status === 'completed';
        const isRunning = m.status === 'in_progress';
        let timePart = '';
        if (m.scheduledAt && m.scheduledAt.includes('T')) {
          timePart = m.scheduledAt.split('T')[1].slice(0, 5);
        }

        const card = document.createElement('div');
        card.style.background = meta.bg;
        card.style.border = `1px solid ${meta.border}`;
        card.style.borderRadius = '6px';
        card.style.padding = '6px 8px';
        card.style.cursor = 'pointer';
        card.style.transition = 'transform 0.1s ease';
        card.innerHTML = `
          <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:3px;">
            <span style="font-size:9.5px; font-weight:700; color:${meta.color}; background:${meta.border}; padding:1px 5px; border-radius:3px; text-transform:uppercase;">${meta.label}</span>
            ${timePart ? `<span style="font-size:10px; color:var(--text-muted); font-family:var(--font-mono, monospace);">${timePart}</span>` : ''}
          </div>
          <div style="font-size:12px; font-weight:600; color:var(--text-primary); ${isDone ? 'text-decoration:line-through; opacity:0.7;' : ''}">${escapeHtml(m.title)}</div>
          <div style="display:flex; justify-content:space-between; align-items:center; margin-top:4px; font-size:10px; color:${meta.color};">
            <span>${isRunning ? '● Live Now' : isDone ? '✓ Completed' : 'Scheduled'}</span>
            <span style="font-weight:600;">${isDone ? 'Recap ↗' : 'Run ↗'}</span>
          </div>
        `;
        card.onclick = (e) => {
          e.stopPropagation();
          if (typeof window.switchView === 'function') window.switchView('meetings');
          if (typeof window.openMeetingRunner === 'function') window.openMeetingRunner(m.id);
        };
        tasksBody.appendChild(card);
      });

      // 2. Render Tasks
      dayTasks.forEach(t => {
        const card = document.createElement('div');
        const c = t.color || '#3b82f6';
        card.style.background = `${c}15`;
        card.style.border = `1px solid ${c}40`;
        card.style.borderRadius = '6px';
        card.style.padding = '6px 8px';
        card.style.cursor = 'pointer';
        card.innerHTML = `
          <div style="font-size:12px; font-weight:600; color:var(--text-primary); ${t.status === 'done' ? 'text-decoration:line-through; opacity:0.7;' : ''}">${escapeHtml(t.title)}</div>
          <div style="display:flex; justify-content:space-between; align-items:center; margin-top:4px; font-size:10.5px; color:var(--text-muted);">
            <span style="display:inline-flex; align-items:center; gap:3px;">${window.getLineIcon('folder', 11)} ${escapeHtml(t.swimlane || 'General')}</span>
            <span class="priority-pill priority-${t.priority}" style="font-size:10px;">${(t.priority || 'MED').toUpperCase()}</span>
          </div>
        `;
        card.onclick = () => openTaskDrawer(t);
        tasksBody.appendChild(card);
      });
    }

    attachCalendarCellDrop(col, dateStr);
    col.onclick = () => openCalendarDayModal(dateStr);
    container.appendChild(col);
  }
}

function renderAppleCalendarDay() {
  const container = document.getElementById('calendar-day-focus');
  const monthTitle = document.getElementById('calendar-current-month');
  if (!container) return;

  const dateStr = calendarDate.toISOString().split('T')[0];
  const dayName = calendarDate.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  if (monthTitle) monthTitle.innerText = dayName;

  const dayTasks = getDayTasks(dateStr);
  const dayMeetings = getDayMeetings(dateStr);
  const doneTasks = dayTasks.filter(t => t.status === 'done').length;
  const doneMeetings = dayMeetings.filter(m => m.status === 'completed').length;

  container.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid var(--border-subtle); padding-bottom:14px; flex-wrap:wrap; gap:10px;">
      <div>
        <div style="font-size:20px; font-weight:700; color:var(--text-primary);">${dayName}</div>
        <div style="font-size:12px; color:var(--text-muted); margin-top:2px;">
          ${dayTasks.length} task${dayTasks.length === 1 ? '' : 's'} (${doneTasks} completed)${dayMeetings.length > 0 ? ` · ${dayMeetings.length} meeting${dayMeetings.length === 1 ? '' : 's'} (${doneMeetings} completed)` : ''}
        </div>
      </div>
      <div style="display:flex; align-items:center; gap:8px;">
        <button class="btn-secondary" onclick="window.openScheduleMeetingModal('${dateStr}')" style="display:inline-flex; align-items:center; gap:6px; border-color:rgba(168,85,247,0.3); color:#c084fc;">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line></svg>
          + Schedule Meeting
        </button>
        <button class="btn-primary" onclick="openCreateTaskModal({ start_date: '${dateStr}', due_date: '${dateStr}' })">+ Add Task on this Day</button>
      </div>
    </div>

    <div style="display:flex; flex-direction:column; gap:12px; margin-top:10px;">
      ${dayMeetings.length > 0 ? `
        <div style="display:flex; flex-direction:column; gap:8px;">
          <div style="font-size:11.5px; font-weight:700; text-transform:uppercase; letter-spacing:0.6px; color:var(--text-muted); display:flex; align-items:center; gap:6px;">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line></svg>
            <span>Scheduled Meetings & Sessions (${dayMeetings.length})</span>
          </div>
          <div style="display:flex; flex-direction:column; gap:8px;">
            ${dayMeetings.map(m => {
              const metaByType = {
                l10: { color: '#a855f7', label: 'Level 10 Meeting', bg: 'rgba(168, 85, 247, 0.12)', border: 'rgba(168, 85, 247, 0.35)' },
                quarterly_pulsing: { color: '#f59e0b', label: 'Quarterly Pulsing', bg: 'rgba(245, 158, 11, 0.12)', border: 'rgba(245, 158, 11, 0.35)' },
                one_on_one: { color: '#10b981', label: '1-on-1 Session', bg: 'rgba(16, 185, 129, 0.12)', border: 'rgba(16, 185, 129, 0.35)' },
                standup: { color: '#0ea5e9', label: 'Daily Standup', bg: 'rgba(14, 165, 233, 0.12)', border: 'rgba(14, 165, 233, 0.35)' }
              };
              const meta = metaByType[m.meetingType] || { color: '#8b5cf6', label: 'Meeting', bg: 'rgba(139, 92, 246, 0.12)', border: 'rgba(139, 92, 246, 0.35)' };
              const isCompleted = m.status === 'completed';
              const isRunning = m.status === 'in_progress';
              const timePart = m.scheduledAt && m.scheduledAt.includes('T') ? m.scheduledAt.split('T')[1].slice(0, 5) : '';
              return `
                <div style="display:flex; align-items:center; justify-content:space-between; background:${meta.bg}; border:1px solid ${meta.border}; border-radius:8px; padding:12px 14px; cursor:pointer;" onclick="if(window.switchView)window.switchView('meetings'); if(window.openMeetingRunner)window.openMeetingRunner('${m.id}');">
                  <div style="display:flex; align-items:center; gap:12px;">
                    <div style="width:36px; height:36px; border-radius:8px; background:${meta.border}; display:flex; align-items:center; justify-content:center; color:${meta.color}; font-weight:700; font-size:12px; flex-shrink:0;">
                      ${meta.label.slice(0, 3)}
                    </div>
                    <div>
                      <div style="font-size:14px; font-weight:600; color:var(--text-primary); ${isCompleted ? 'text-decoration:line-through; opacity:0.7;' : ''}">${escapeHtml(m.title)}</div>
                      <div style="font-size:11.5px; color:var(--text-muted); margin-top:2px; display:inline-flex; align-items:center; gap:6px;">
                        <span>${meta.label}</span>
                        ${timePart ? `· <span style="font-family:var(--font-mono, monospace);">${timePart}</span>` : ''}
                        <span>· ${(m.sections || []).length} agenda sections</span>
                      </div>
                    </div>
                  </div>
                  <div style="display:flex; align-items:center; gap:10px;">
                    <span class="badge" style="${isCompleted ? 'background:rgba(16,185,129,0.15); color:#10b981; border:1px solid rgba(16,185,129,0.3);' : isRunning ? 'background:rgba(168,85,247,0.2); color:#c084fc; border:1px solid rgba(168,85,247,0.4);' : 'background:rgba(255,255,255,0.06); color:var(--text-secondary);'}">
                      ${isRunning ? '● LIVE NOW' : (m.status || 'planned').toUpperCase()}
                    </span>
                    <button class="btn-secondary" style="font-size:12px; padding:4px 10px; color:${meta.color}; border-color:${meta.border};">
                      ${isCompleted ? 'View Recap ↗' : 'Run Session ↗'}
                    </button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      ` : ''}

      ${dayTasks.length === 0 && dayMeetings.length === 0 ? `
        <div style="padding:40px; text-align:center; color:var(--text-muted);">
          <div style="margin-bottom:8px; display:inline-flex; justify-content:center;">${window.getLineIcon('calendar', 28)}</div>
          <div>No tasks or meetings scheduled for ${dayName}. Enjoy your focus time or schedule a new session.</div>
        </div>
      ` : dayTasks.length > 0 ? `
        <div style="display:flex; flex-direction:column; gap:8px;">
          ${dayMeetings.length > 0 ? `
            <div style="font-size:11.5px; font-weight:700; text-transform:uppercase; letter-spacing:0.6px; color:var(--text-muted); display:flex; align-items:center; gap:6px; margin-top:6px;">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 11 12 14 22 4"></polyline><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path></svg>
              <span>Tasks (${dayTasks.length})</span>
            </div>
          ` : ''}
          ${dayTasks.map(t => {
            const c = t.color || '#3b82f6';
            const isDone = t.status === 'done';
            return `
              <div style="display:flex; align-items:center; justify-content:space-between; background:var(--bg-surface-elevated); border:1px solid var(--border-default); border-radius:8px; padding:10px 14px; cursor:pointer;" onclick="openTaskDrawerById('${t.id}')">
                <div style="display:flex; align-items:center; gap:10px;">
                  <input type="checkbox" aria-label="Mark ${escapeHtml(t.title)} as done" ${isDone ? 'checked' : ''} onclick="event.stopPropagation(); toggleCalendarTaskDone('${t.id}', this.checked)">
                  <div>
                    <div style="font-size:13.5px; font-weight:600; color:var(--text-primary); ${isDone ? 'text-decoration:line-through; opacity:0.7;' : ''}">${escapeHtml(t.title)}</div>
                    <div style="font-size:11.5px; color:var(--text-muted); margin-top:2px; display:inline-flex; align-items:center; gap:4px;">
                      ${window.getLineIcon('folder', 11)} <span>${escapeHtml(t.swimlane || 'General')}</span> · ${window.getLineIcon('user', 11)} <span>${escapeHtml(t.assignee || 'Vlad')}</span>
                    </div>
                  </div>
                </div>
                <div style="display:flex; align-items:center; gap:8px;">
                  <span class="priority-pill priority-${t.priority}">${(t.priority || 'med').toUpperCase()}</span>
                  <span class="badge" style="font-size:11px;">${(t.status || 'todo').toUpperCase()}</span>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      ` : ''}
    </div>
  `;
}

function renderAppleCalendarAgenda() {
  const container = document.getElementById('calendar-agenda-list');
  const monthTitle = document.getElementById('calendar-current-month');
  if (!container) return;

  if (monthTitle) {
    monthTitle.innerText = `${calendarDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })} (Agenda View)`;
  }

  container.innerHTML = '';

  const dateMap = new Map();
  activeTasks.forEach(t => {
    const d = t.due_date || t.start_date;
    if (d) {
      if (!dateMap.has(d)) dateMap.set(d, { tasks: [], meetings: [] });
      dateMap.get(d).tasks.push(t);
    }
  });

  const meetings = window.meetingsState?.meetings || [];
  meetings.forEach(m => {
    if (m.scheduledAt) {
      const d = m.scheduledAt.split('T')[0];
      if (d) {
        if (!dateMap.has(d)) dateMap.set(d, { tasks: [], meetings: [] });
        dateMap.get(d).meetings.push(m);
      }
    }
  });

  const sortedDates = Array.from(dateMap.keys()).sort();

  if (sortedDates.length === 0) {
    container.innerHTML = '<div style="padding:40px; text-align:center; color:var(--text-muted);">No dated tasks or meetings found in workspace.</div>';
    return;
  }

  sortedDates.forEach(dStr => {
    const { tasks, meetings: dayM } = dateMap.get(dStr);
    const dateObj = new Date(dStr + 'T00:00:00');
    const formatted = dateObj.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
    const totalItems = tasks.length + dayM.length;

    const group = document.createElement('div');
    group.className = 'cal-agenda-group';
    group.innerHTML = `
      <div class="cal-agenda-group-header" style="display:flex; align-items:center; gap:6px;">
        <span style="display:inline-flex; align-items:center; gap:4px;">${window.getLineIcon('calendar', 12)} ${formatted}</span>
        <span style="font-size:11px; color:var(--text-muted); font-weight:500;">(${totalItems} item${totalItems === 1 ? '' : 's'})</span>
      </div>
      <div class="cal-agenda-items" style="display:flex; flex-direction:column; gap:6px;">
        ${dayM.map(m => {
          const metaByType = {
            l10: { color: '#a855f7', label: 'L10', bg: 'rgba(168, 85, 247, 0.12)', border: 'rgba(168, 85, 247, 0.35)' },
            quarterly_pulsing: { color: '#f59e0b', label: 'Quarterly', bg: 'rgba(245, 158, 11, 0.12)', border: 'rgba(245, 158, 11, 0.35)' },
            one_on_one: { color: '#10b981', label: '1-on-1', bg: 'rgba(16, 185, 129, 0.12)', border: 'rgba(16, 185, 129, 0.35)' },
            standup: { color: '#0ea5e9', label: 'Standup', bg: 'rgba(14, 165, 233, 0.12)', border: 'rgba(14, 165, 233, 0.35)' }
          };
          const meta = metaByType[m.meetingType] || { color: '#8b5cf6', label: 'Meeting', bg: 'rgba(139, 92, 246, 0.12)', border: 'rgba(139, 92, 246, 0.35)' };
          const isDone = m.status === 'completed';
          const timePart = m.scheduledAt && m.scheduledAt.includes('T') ? m.scheduledAt.split('T')[1].slice(0, 5) : '';
          return `
            <div class="cal-modal-meeting-item" style="display:flex; align-items:center; justify-content:space-between; background:${meta.bg}; border:1px solid ${meta.border}; border-radius:6px; padding:7px 10px; cursor:pointer;" onclick="if(window.switchView)window.switchView('meetings'); if(window.openMeetingRunner)window.openMeetingRunner('${m.id}');">
              <div style="display:flex; align-items:center; gap:8px; flex:1; min-width:0;">
                <span style="font-size:10px; font-weight:700; color:${meta.color}; background:${meta.border}; padding:1px 6px; border-radius:4px; text-transform:uppercase;">${meta.label}</span>
                <span style="font-size:12.5px; font-weight:600; color:var(--text-primary); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; ${isDone ? 'text-decoration:line-through; opacity:0.7;' : ''}">${escapeHtml(m.title)}</span>
              </div>
              <div style="display:flex; align-items:center; gap:8px; flex-shrink:0;">
                ${timePart ? `<span style="font-size:11px; color:var(--text-muted); font-family:var(--font-mono, monospace);">${timePart}</span>` : ''}
                <span class="badge" style="font-size:10px; text-transform:uppercase; ${isDone ? 'background:rgba(16,185,129,0.15); color:#10b981; border:1px solid rgba(16,185,129,0.3);' : 'background:rgba(168,85,247,0.15); color:#a855f7; border:1px solid rgba(168,85,247,0.3);'}">${m.status}</span>
                <button class="btn-ghost" style="padding:2px 6px; font-size:11px; color:${meta.color};">${isDone ? 'Recap ↗' : 'Run ↗'}</button>
              </div>
            </div>
          `;
        }).join('')}
        ${tasks.map(t => {
          const c = t.color || '#3b82f6';
          const isDone = t.status === 'done';
          return `
            <div class="cal-modal-task-item" onclick="openTaskDrawerById('${t.id}')">
              <div style="display:flex; align-items:center; gap:8px; flex:1;">
                <input type="checkbox" aria-label="Mark ${escapeHtml(t.title)} as done" ${isDone ? 'checked' : ''} onclick="event.stopPropagation(); toggleCalendarTaskDone('${t.id}', this.checked)">
                <span style="font-size:12.5px; font-weight:600; color:var(--text-primary); ${isDone ? 'text-decoration:line-through; opacity:0.7;' : ''}">${escapeHtml(t.title)}</span>
              </div>
              <div style="display:flex; align-items:center; gap:6px;">
                <span style="font-size:11px; color:var(--text-muted); display:inline-flex; align-items:center; gap:3px;">${window.getLineIcon('folder', 10)} ${escapeHtml(t.swimlane || 'General')}</span>
                <span class="priority-pill priority-${t.priority}" style="font-size:10px;">${(t.priority || 'MED').toUpperCase()}</span>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
    container.appendChild(group);
  });
}

// Apple Day Quickview Modal Methods
window.openCalendarDayModal = (dateStr) => {
  selectedCalendarDayDate = dateStr;
  const modal = document.getElementById('calendar-day-modal-overlay');
  const badge = document.getElementById('cal-modal-day-badge');
  const title = document.getElementById('cal-modal-date-title');
  const count = document.getElementById('cal-modal-task-count');
  const list = document.getElementById('cal-modal-tasks-list');

  const d = new Date(dateStr + 'T00:00:00');
  const dayNum = d.getDate();
  const fullDateText = d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });

  if (badge) badge.innerText = `${dayNum}`;
  if (title) title.innerText = fullDateText;

  const dayTasks = getDayTasks(dateStr);
  const dayMeetings = getDayMeetings(dateStr);
  if (count) {
    count.innerText = `${dayTasks.length} task${dayTasks.length === 1 ? '' : 's'}${dayMeetings.length > 0 ? ` · ${dayMeetings.length} meeting${dayMeetings.length === 1 ? '' : 's'}` : ''} scheduled`;
  }

  if (list) {
    if (dayTasks.length === 0 && dayMeetings.length === 0) {
      list.innerHTML = `<div style="padding:18px; text-align:center; color:var(--text-muted); font-size:12px;">No tasks or meetings scheduled on this day.</div>`;
    } else {
      let html = '';
      if (dayMeetings.length > 0) {
        html += `
          <div style="margin-bottom:8px;">
            <div style="font-size:11px; font-weight:700; text-transform:uppercase; letter-spacing:0.5px; color:var(--text-muted); margin-bottom:6px; display:flex; align-items:center; gap:5px;">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line></svg>
              <span>Meetings & Sessions (${dayMeetings.length})</span>
            </div>
            <div style="display:flex; flex-direction:column; gap:6px;">
              ${dayMeetings.map(m => {
                const metaByType = {
                  l10: { color: '#a855f7', label: 'L10', bg: 'rgba(168, 85, 247, 0.12)', border: 'rgba(168, 85, 247, 0.35)' },
                  quarterly_pulsing: { color: '#f59e0b', label: 'Quarterly', bg: 'rgba(245, 158, 11, 0.12)', border: 'rgba(245, 158, 11, 0.35)' },
                  one_on_one: { color: '#10b981', label: '1-on-1', bg: 'rgba(16, 185, 129, 0.12)', border: 'rgba(16, 185, 129, 0.35)' },
                  standup: { color: '#0ea5e9', label: 'Standup', bg: 'rgba(14, 165, 233, 0.12)', border: 'rgba(14, 165, 233, 0.35)' }
                };
                const meta = metaByType[m.meetingType] || { color: '#8b5cf6', label: 'Meeting', bg: 'rgba(139, 92, 246, 0.12)', border: 'rgba(139, 92, 246, 0.35)' };
                const isCompleted = m.status === 'completed';
                const timePart = m.scheduledAt && m.scheduledAt.includes('T') ? m.scheduledAt.split('T')[1].slice(0, 5) : '';
                return `
                  <div class="cal-modal-meeting-item" style="display:flex; align-items:center; justify-content:space-between; background:${meta.bg}; border:1px solid ${meta.border}; border-radius:6px; padding:7px 10px; cursor:pointer;" onclick="closeCalendarDayModal(); if(window.switchView)window.switchView('meetings'); if(window.openMeetingRunner)window.openMeetingRunner('${m.id}');">
                    <div style="display:flex; align-items:center; gap:8px; flex:1; min-width:0;">
                      <span style="font-size:10px; font-weight:700; color:${meta.color}; background:${meta.border}; padding:1px 6px; border-radius:4px; text-transform:uppercase;">${meta.label}</span>
                      <span style="font-size:12.5px; font-weight:600; color:var(--text-primary); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; ${isCompleted ? 'text-decoration:line-through; opacity:0.7;' : ''}">${escapeHtml(m.title)}</span>
                    </div>
                    <div style="display:flex; align-items:center; gap:8px; flex-shrink:0;">
                      ${timePart ? `<span style="font-size:11px; color:var(--text-muted); font-family:var(--font-mono, monospace);">${timePart}</span>` : ''}
                      <span class="badge" style="font-size:10px; text-transform:uppercase; ${isCompleted ? 'background:rgba(16,185,129,0.15); color:#10b981; border:1px solid rgba(16,185,129,0.3);' : 'background:rgba(168,85,247,0.15); color:#a855f7; border:1px solid rgba(168,85,247,0.3);'}">${m.status}</span>
                      <button class="btn-ghost" style="padding:2px 6px; font-size:11px; color:${meta.color};" title="Open Meeting Runner">${isCompleted ? 'Recap ↗' : 'Run ↗'}</button>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        `;
      }

      if (dayTasks.length > 0) {
        if (dayMeetings.length > 0) {
          html += `
            <div style="font-size:11px; font-weight:700; text-transform:uppercase; letter-spacing:0.5px; color:var(--text-muted); margin:8px 0 6px 0; display:flex; align-items:center; gap:5px;">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 11 12 14 22 4"></polyline><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path></svg>
              <span>Tasks (${dayTasks.length})</span>
            </div>
          `;
        }
        html += dayTasks.map(t => {
          const c = t.color || '#3b82f6';
          const isDone = t.status === 'done';
          return `
            <div class="cal-modal-task-item" onclick="closeCalendarDayModal(); openTaskDrawerById('${t.id}')">
              <div style="display:flex; align-items:center; gap:8px; flex:1;">
                <input type="checkbox" aria-label="Mark ${escapeHtml(t.title)} as done" ${isDone ? 'checked' : ''} onclick="event.stopPropagation(); toggleCalendarTaskDone('${t.id}', this.checked)">
                <span style="font-size:12.5px; font-weight:600; color:var(--text-primary); ${isDone ? 'text-decoration:line-through; opacity:0.7;' : ''}">${escapeHtml(t.title)}</span>
              </div>
              <div style="display:flex; align-items:center; gap:6px;">
                <span class="priority-pill priority-${t.priority}" style="font-size:10px;">${(t.priority || 'MED').toUpperCase()}</span>
              </div>
            </div>
          `;
        }).join('');
      }

      list.innerHTML = html;
    }
  }

  const input = document.getElementById('cal-modal-new-title');
  if (input) input.value = '';

  if (modal) modal.style.display = 'flex';
};

window.closeCalendarDayModal = () => {
  const modal = document.getElementById('calendar-day-modal-overlay');
  if (modal) modal.style.display = 'none';
};

window.addQuickTaskOnDate = async () => {
  const input = document.getElementById('cal-modal-new-title');
  const title = input ? input.value.trim() : '';
  if (!title) return;

  const dateStr = selectedCalendarDayDate || new Date().toISOString().split('T')[0];
  await fetch(`/api/workspaces/${activeWorkspaceId}/tasks`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title,
      start_date: dateStr,
      due_date: dateStr,
      priority: 'low',
      status: 'todo',
      swimlane: calendarSwimlaneFilter || 'Core Engine & Isolates'
    }),
  });

  if (input) input.value = '';
  showToast(`Created task on ${dateStr}`, 'success');
  await loadTasks();
  openCalendarDayModal(dateStr);
};

window.openFullTaskModalForDate = () => {
  closeCalendarDayModal();
  const dateStr = selectedCalendarDayDate || new Date().toISOString().split('T')[0];
  openCreateTaskModal({ start_date: dateStr, due_date: dateStr, swimlane: calendarSwimlaneFilter || 'Core Engine & Isolates' });
};

window.toggleCalendarTaskDone = async (taskId, checked) => {
  const newStatus = checked ? 'done' : 'in_progress';
  if (checked) {
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      try { navigator.vibrate(15); } catch (e) {}
    }
  }
  await fetch(`/api/workspaces/${activeWorkspaceId}/tasks/${taskId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: newStatus }),
  });
  showToast(`Task marked ${checked ? 'done' : 'active'}`, checked ? 'success' : 'info');
  await loadTasks();
  if (selectedCalendarDayDate) {
    const modal = document.getElementById('calendar-day-modal-overlay');
    if (modal && modal.style.display !== 'none') {
      openCalendarDayModal(selectedCalendarDayDate);
    }
  }
};

async function updateTaskStatus(taskId, newStatus) {
  // 1. Instant Optimistic UI Update (0ms)
  const localTask = (allLoadedTasks || []).find(t => t.id === taskId) || (activeTasks || []).find(t => t.id === taskId);
  if (localTask) {
    localTask.status = newStatus;
    saveCachedTasks(true);
    applyFiltersAndRender();
    if (newStatus === 'done') {
      setTimeout(() => {
        const cardEl = document.getElementById(`kanban-card-${taskId}`);
        if (cardEl) {
          cardEl.classList.add('task-done-celebrate');
          setTimeout(() => cardEl.classList.remove('task-done-celebrate'), 400);
        }
      }, 50);
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        try { navigator.vibrate(15); } catch (e) {}
      }
    }
  }
  showToast(`Task moved to ${newStatus.replace('_', ' ')}`, newStatus === 'done' ? 'success' : 'info');

  // 2. Background Sync
  try {
    await fetch(`/api/workspaces/${activeWorkspaceId}/tasks/${taskId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: newStatus }),
    });
  } catch (e) {
    showToast('Error syncing task status', 'danger');
  }
}

async function updateTaskDueDate(taskId, newDueDate) {
  const localTask = (allLoadedTasks || []).find(t => t.id === taskId) || (activeTasks || []).find(t => t.id === taskId);
  if (localTask) {
    localTask.due_date = newDueDate;
    saveCachedTasks(true);
    applyFiltersAndRender();
  }
  showToast(`Reprogramat pe ${newDueDate}`, 'success');

  try {
    await fetch(`/api/workspaces/${activeWorkspaceId}/tasks/${taskId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ due_date: newDueDate }),
    });
  } catch (e) {
    showToast('Error rescheduling', 'danger');
  }
}

async function updateTaskDates(taskId, startDate, dueDate) {
  const localTask = (allLoadedTasks || []).find(t => t.id === taskId) || (activeTasks || []).find(t => t.id === taskId);
  if (localTask) {
    localTask.start_date = startDate;
    localTask.due_date = dueDate;
    saveCachedTasks(true);
    applyFiltersAndRender();
  }

  try {
    await fetch(`/api/workspaces/${activeWorkspaceId}/tasks/${taskId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ start_date: startDate, due_date: dueDate }),
    });
  } catch (e) {}
}

async function updateTaskSwimlane(taskId, swimlane) {
  const localTask = (allLoadedTasks || []).find(t => t.id === taskId) || (activeTasks || []).find(t => t.id === taskId);
  if (localTask) {
    localTask.swimlane = swimlane;
    saveCachedTasks(true);
    applyFiltersAndRender();
  }
  showToast(`Moved to board "${swimlane}"`, 'info');

  try {
    await fetch(`/api/workspaces/${activeWorkspaceId}/tasks/${taskId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ swimlane }),
    });
  } catch (e) {}
}

window.moveTaskToBoard = async (taskId, targetBoardName, targetStatus = null) => {
  const patchPayload = { swimlane: targetBoardName };
  if (targetStatus) {
    patchPayload.status = targetStatus;
  }

  // 1. Instant Optimistic In-Memory State & UI Update (0ms)
  const localTask = (allLoadedTasks || []).find(t => t.id === taskId) || (activeTasks || []).find(t => t.id === taskId);
  if (localTask) {
    let taskTags = [];
    try { taskTags = typeof localTask.tags === 'string' ? JSON.parse(localTask.tags) : (localTask.tags || []); } catch(err) {}
    const rootTagLabels = (tagDictionary || []).filter(td => !td.parent_tag_id).map(td => td.label);
    taskTags = taskTags.filter(tg => !rootTagLabels.includes(tg));
    taskTags.push(targetBoardName);
    // A header drop must stay idempotent: never store the same tag twice,
    // no matter how often the card is dropped on the same board.
    taskTags = [...new Set(taskTags)];
    patchPayload.tags = JSON.stringify(taskTags);

    Object.assign(localTask, patchPayload);
    saveCachedTasks(true);
    applyFiltersAndRender();
  }

  showToast(`Task moved to "${targetBoardName}"`, 'info');

  // 2. Background Asynchronous Persistence
  fetch(`/api/workspaces/${activeWorkspaceId}/tasks/${taskId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patchPayload),
  }).catch(() => {
    showToast('Error saving task move', 'danger');
  });
};

window.toggleTaskDone = async (taskId, checked) => {
  await updateTaskStatus(taskId, checked ? 'done' : 'todo');
  if (checked) {
    showToast('Milestone completed! Great work.', 'success');
  } else {
    showToast('Milestone moved back to active', 'info');
  }
};

// 9. TASK MODAL & TASK DRAWER ENGINE
let modalSubtasks = [];
let modalTags = ['Sprint'];

window.renderModalSubtasks = () => {
  const container = document.getElementById('modal-subtask-list');
  if (!container) return;
  container.innerHTML = '';
  modalSubtasks.forEach((sub, idx) => {
    const item = document.createElement('div');
    item.style.display = 'flex';
    item.style.alignItems = 'center';
    item.style.justifyContent = 'space-between';
    item.style.background = 'var(--bg-surface)';
    item.style.padding = '4px 8px';
    item.style.borderRadius = 'var(--radius-sm)';
    item.innerHTML = `
      <span style="font-size:12px;">${sub.title}</span>
      <div style="display:flex; align-items:center; gap:6px;">
        <label style="font-size:10px; color:var(--text-muted); cursor:pointer;">
          <input type="checkbox" ${sub.show_on_timeline !== false ? 'checked' : ''} onchange="modalSubtasks[${idx}].show_on_timeline = this.checked"> Timeline
        </label>
        <button type="button" class="drawer-close-btn" style="padding:0; font-size:14px;" onclick="removeModalSubtask(${idx})">×</button>
      </div>
    `;
    container.appendChild(item);
  });
};

window.addModalSubtask = () => {
  const input = document.getElementById('modal-new-subtask-input');
  if (!input || !input.value.trim()) return;
  const timelineCheckbox = document.getElementById('modal-subtask-timeline');
  const showOnTimeline = timelineCheckbox ? timelineCheckbox.checked : true;
  modalSubtasks.push({ id: `st_${Date.now()}`, title: input.value.trim(), done: false, show_on_timeline: showOnTimeline });
  input.value = '';
  renderModalSubtasks();
};
window.addSubtaskToNewTask = window.addModalSubtask;

window.removeModalSubtask = (idx) => {
  modalSubtasks.splice(idx, 1);
  renderModalSubtasks();
};

window.toggleModalTag = (el, tag) => {
  const isActive = el.classList.toggle('active');
  if (isActive) {
    if (!modalTags.includes(tag)) modalTags.push(tag);
  } else {
    modalTags = modalTags.filter(t => t !== tag);
  }
};

window.openCreateTaskModal = (opts = {}) => {
  const modal = document.getElementById('create-task-modal-overlay');
  if (!modal) return;
  window.saveFocusTrigger();

  const defaultDates = window.getDefaultTaskDates ? window.getDefaultTaskDates() : { start_date: '', due_date: '', estimate_hours: 8 };
  const targetStart = opts.start_date || defaultDates.start_date;
  const targetDue = opts.due_date || (opts.start_date ? opts.start_date : defaultDates.due_date);
  const targetEstimate = opts.estimate_hours !== undefined ? opts.estimate_hours : defaultDates.estimate_hours;

  const titleEl = document.getElementById('create-task-modal-title');
  if (titleEl) {
    titleEl.innerText = opts.due_date ? `Schedule Task for ${opts.due_date}` : 'Create New Task';
  }

  const titleInput = document.getElementById('new-task-title-input');
  if (titleInput) {
    titleInput.value = opts.title || '';
    setTimeout(() => titleInput.focus(), 50);
  }

  const descInput = document.getElementById('new-task-desc-input');
  if (descInput) descInput.value = opts.description || '';

  const statusSelect = document.getElementById('new-task-status-select');
  if (statusSelect) statusSelect.value = opts.status || 'todo';

  const prioritySelect = document.getElementById('new-task-priority-select');
  if (prioritySelect) prioritySelect.value = opts.priority || 'low';

  const startInput = document.getElementById('new-task-start-input');
  if (startInput) startInput.value = targetStart;

  const dueInput = document.getElementById('new-task-due-input');
  if (dueInput) dueInput.value = targetDue;

  const estimateInput = document.getElementById('new-task-estimate-input');
  if (estimateInput) estimateInput.value = targetEstimate;

  populateSwimlaneSelects();
  const swimlaneSelect = document.getElementById('new-task-swimlane-select');
  if (swimlaneSelect) swimlaneSelect.value = opts.swimlane || customSwimlanes[0] || 'General';

  modalSubtasks = [];
  modalTags = ['Sprint'];
  renderModalSubtasks();

  modal.classList.add('active');
};

window.closeCreateTaskModal = () => {
  document.getElementById('create-task-modal-overlay')?.classList.remove('active');
  window.restoreFocusTrigger();
};

let createTaskPending = false;
window.submitCreateTaskModal = async () => {
  if (createTaskPending) return;
  const title = document.getElementById('new-task-title-input')?.value?.trim();
  if (!title) {
    document.getElementById('new-task-title-input')?.focus();
    return;
  }

  const defaultDates = window.getDefaultTaskDates ? window.getDefaultTaskDates() : { start_date: '', due_date: '', estimate_hours: 8 };
  const description = document.getElementById('new-task-desc-input')?.value?.trim() || null;
  const status = document.getElementById('new-task-status-select')?.value || 'todo';
  const priority = document.getElementById('new-task-priority-select')?.value || 'low';
  const start_date = document.getElementById('new-task-start-input')?.value || defaultDates.start_date;
  const due_date = document.getElementById('new-task-due-input')?.value || defaultDates.due_date;
  const assignee_name = document.getElementById('new-task-assignee-input')?.value?.trim() || 'Vlad';
  const swimlane = document.getElementById('new-task-swimlane-select')?.value || customSwimlanes[0] || 'General';
  const estimate_hours = Number(document.getElementById('new-task-estimate-input')?.value) || defaultDates.estimate_hours;

  const submit = document.getElementById('create-task-submit-btn');
  createTaskPending = true;
  if (submit) { submit.disabled = true; submit.setAttribute('aria-busy', 'true'); submit.textContent = 'Creating…'; }
  try {
    const res = await fetch(`/api/workspaces/${activeWorkspaceId}/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title,
        description,
        status,
        priority,
        start_date,
        due_date,
        swimlane,
        assignee_name,
        estimate_hours,
        subtasks: JSON.stringify(modalSubtasks),
        tags: JSON.stringify(modalTags),
      }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => null);
      throw new Error(data?.error || 'Could not create task. Try again.');
    }

    showToast(`Task "${title}" created successfully!`, 'success');
    closeCreateTaskModal();
    loadTasks();
  } catch (error) {
    showToast(error.message || 'Could not create task. Try again.', 'error');
  } finally {
    createTaskPending = false;
    if (submit) { submit.disabled = false; submit.removeAttribute('aria-busy'); submit.textContent = 'Create Task'; }
  }
};

window.quickAddTask = (status = 'todo') => {
  const defaultDates = window.getDefaultTaskDates ? window.getDefaultTaskDates() : { start_date: '', due_date: '', estimate_hours: 8 };
  if (typeof activeView !== 'undefined' && activeView === 'gantt') {
    openCreateTaskModal({ start_date: defaultDates.start_date, due_date: defaultDates.due_date, estimate_hours: defaultDates.estimate_hours, status: typeof status === 'string' ? status : 'todo' });
    return;
  }
  if (typeof activeView !== 'undefined' && activeView === 'calendar') {
    if (typeof window.openCreateTaskForCurrentDate === 'function') {
      window.openCreateTaskForCurrentDate();
      return;
    }
  }
  openCreateTaskModal({
    status: typeof status === 'string' ? status : 'todo',
    start_date: defaultDates.start_date,
    due_date: defaultDates.due_date,
    estimate_hours: defaultDates.estimate_hours
  });
};

window.quickAddTaskOnDate = (dateStr) => {
  openCreateTaskModal({ due_date: dateStr, status: 'todo' });
};

// 9. TEAM MANAGEMENT & CLOUDFLARE ZERO TRUST SSO USER MANAGEMENT
let currentUserSession = {
  id: 'usr_founder_vollko',
  name: 'Vlad',
  email: 'founder@vollko.example',
  avatarUrl: 'https://avatar.vercel.sh/vlad',
  authProvider: 'cloudflare-access-sso'
};

let teamMembers = [
  { id: 'usr_founder_demo', name: 'Vlad', role: 'super_admin', job_title: 'Founder', department: 'Founders', avatar: 'V', color: '#f59e0b', email: 'founder@example.com', is_ai: false, metrics: { totalTasks: 0, completedTasks: 0, inProgressTasks: 0, todoTasks: 0, completionRate: 100 } },
  { id: 'usr_cofounder_demo', name: 'Alice', role: 'super_admin', job_title: 'Founder', department: 'Founders', avatar: 'A', color: '#ec4899', email: 'cofounder@example.com', is_ai: false, metrics: { totalTasks: 0, completedTasks: 0, inProgressTasks: 0, todoTasks: 0, completionRate: 100 } },
  { id: 'usr_founder_vollko', name: 'Vlad', role: 'super_admin', job_title: 'Founder', department: 'Founders', avatar: 'V', color: '#f59e0b', email: 'founder@vollko.example', is_ai: false, metrics: { totalTasks: 0, completedTasks: 0, inProgressTasks: 0, todoTasks: 0, completionRate: 100 } },
  { id: 'usr_cofounder_vollko', name: 'Alice', role: 'super_admin', job_title: 'Founder', department: 'Founders', avatar: 'A', color: '#10b981', email: 'cofounder@vollko.example', is_ai: false, metrics: { totalTasks: 0, completedTasks: 0, inProgressTasks: 0, todoTasks: 0, completionRate: 100 } },
  { id: 'usr_agent_antigravity', name: 'Antigravity AI', role: 'ai_agent', job_title: 'Autonomous Engineering Agent', department: 'AI & Autonomous Systems', avatar: '🤖', color: '#c084fc', email: 'antigravity@agent.vollko.example', is_ai: true, metrics: { totalTasks: 0, completedTasks: 0, inProgressTasks: 0, todoTasks: 0, completionRate: 100 } },
  { id: 'usr_agent_hermes', name: 'Hermes AI', role: 'ai_agent', job_title: 'Serverless AI Agent', department: 'AI & Autonomous Systems', avatar: '🤖', color: '#c084fc', email: 'hermes@agent.vollko.example', is_ai: true, metrics: { totalTasks: 0, completedTasks: 0, inProgressTasks: 0, todoTasks: 0, completionRate: 100 } }
];
window.teamMembers = teamMembers;
window.getTeamMembers = () => teamMembers;

let activeTeamRoleFilter = 'all';
let activeTeamDepartmentFilter = 'all';

window.toggleUserProfileDropdown = (e) => {
  if (e) e.stopPropagation();
  const popover = document.getElementById('user-profile-popover');
  if (!popover) return;
  const isVisible = popover.style.display === 'flex';
  popover.style.display = isVisible ? 'none' : 'flex';
  document.getElementById('header-user-profile-btn')?.setAttribute('aria-expanded', String(!isVisible));
};

window.closeUserProfileDropdown = () => {
  const popover = document.getElementById('user-profile-popover');
  if (popover) popover.style.display = 'none';
  document.getElementById('header-user-profile-btn')?.setAttribute('aria-expanded', 'false');
};

document.addEventListener('click', (e) => {
  const wrapper = document.querySelector('.user-profile-dropdown-wrapper');
  if (wrapper && !wrapper.contains(e.target)) {
    window.closeUserProfileDropdown();
  }
});

// Load Current User and Dynamic Team from Cloudflare D1
window.loadCurrentUserAndTeam = async () => {
  try {
    const res = await fetch('/api/auth/me');
    if (res.ok) {
      const data = await res.json();
      if (data) {
        currentUserSession = {
          ...currentUserSession,
          ...(data.user || {}),
          authenticated: data.authenticated !== false,
          authProvider: data.authProvider
        };
        // Bind the stable backend identity everywhere: drag context, websocket
        // presence and task assignment must use the real user, not a random id.
        if (data.authenticated && data.user && data.user.id && data.user.id !== 'usr_anonymous') {
          currentUserId = data.user.id;
          currentUserName = data.user.name || currentUserName;
        }
        try {
          localStorage.setItem('pmtool_cached_user_session', JSON.stringify(currentUserSession));
        } catch (e) {}
        updateUserProfileUI();
      }
    }
  } catch (err) {
    console.warn('Failed to load active SSO profile:', err);
  }

  const isAuthed = currentUserSession.authenticated === true && currentUserSession.id !== 'usr_anonymous';
  if (!isAuthed) return;

  try {
    const usersRes = await fetch('/api/users');
    if (usersRes.ok) {
      const uData = await usersRes.json();
      if (uData.users && uData.users.length > 0) {
        const colors = ['#f59e0b', '#ec4899', '#38bdf8', '#10b981', '#c084fc', '#eab308', '#06b6d4', '#8b5cf6', '#14b8a6'];
        teamMembers = uData.users.map((u, i) => {
          const isAi = Boolean(u.is_ai || u.id.startsWith('agent_') || u.id.startsWith('ai_') || u.id.includes('agent') || u.role === 'ai_assistant' || u.role === 'ai_agent');
          return {
            id: u.id,
            name: u.name,
            email: u.email,
            role: u.role || (isAi ? 'ai_agent' : 'member'),
            job_title: u.job_title || (isAi ? 'Autonomous Engineering Agent' : 'Team Member'),
            department: u.department || (isAi ? 'AI & Autonomous Systems' : 'Operations'),
            status: u.status || 'active',
            avatar_url: u.avatar_url,
            avatar: isAi ? '🤖' : (u.name || 'U').substring(0, 2).toUpperCase(),
            color: isAi ? '#c084fc' : colors[i % colors.length],
            is_ai: isAi,
            metrics: u.metrics || { totalTasks: 0, completedTasks: 0, inProgressTasks: 0, todoTasks: 0, completionRate: 100 }
          };
        });
        try {
          localStorage.setItem('pmtool_cached_team_members', JSON.stringify(teamMembers));
        } catch (e) {}
        window.teamMembers = teamMembers;
        populateTeamSelectors();
        if (activeView === 'team') {
          window.renderTeamDirectoryView();
        }
      }
    }
  } catch (err) {
    console.warn('Failed to sync team from D1:', err);
  }
};

function updateUserProfileUI() {
  const isAuth = currentUserSession.authenticated === true && currentUserSession.id !== 'usr_anonymous';
  const shortName = isAuth ? (currentUserSession.name || 'User').split(' ')[0] : 'Sign In';
  const initial = isAuth ? (shortName.substring(0, 1).toUpperCase() || 'U') : '?';
  
  // Toggle Full-Screen Zero Trust Authentication Gate
  const gateOverlay = document.getElementById('zero-trust-gate-overlay');
  if (gateOverlay) {
    gateOverlay.style.display = isAuth ? 'none' : 'flex';
  }

  const headerAvatar = document.getElementById('header-user-avatar');
  const headerName = document.getElementById('header-user-name');
  const popoverAvatar = document.getElementById('popover-user-avatar');
  const popoverName = document.getElementById('popover-user-name');
  const popoverEmail = document.getElementById('popover-user-email');
  const popoverRoleBadge = document.getElementById('popover-user-role-badge');
  const ssoDesc = document.getElementById('sso-session-desc');
  const ssoIndicator = document.getElementById('header-cf-sso-indicator');

  if (headerAvatar) headerAvatar.innerText = initial;
  if (headerName) headerName.innerText = shortName;
  if (popoverAvatar) popoverAvatar.innerText = initial;
  if (popoverName) popoverName.innerText = isAuth ? currentUserSession.name : 'Guest (Not Authenticated)';
  if (popoverEmail) popoverEmail.innerText = isAuth ? currentUserSession.email : 'Invite or SSO required for editor access';
  if (popoverRoleBadge) {
    if (isAuth) {
      const roleLabel = (currentUserSession.role || 'MEMBER').replace('_', ' ').toUpperCase();
      popoverRoleBadge.innerText = roleLabel;
      popoverRoleBadge.style.background = 'rgba(245,158,11,0.15)';
      popoverRoleBadge.style.color = 'var(--brand-amber)';
    } else {
      popoverRoleBadge.innerText = 'UNAUTHENTICATED';
      popoverRoleBadge.style.background = 'rgba(239,68,68,0.15)';
      popoverRoleBadge.style.color = '#ef4444';
    }
  }
  if (ssoDesc) {
    ssoDesc.innerText = isAuth
      ? `Active Identity: ${currentUserSession.email} (${currentUserSession.authProvider})`
      : 'Sign in with Cloudflare Zero Trust, credentials, or claim an invitation link.';
  }
  if (ssoIndicator) {
    if (!isAuth) {
      ssoIndicator.style.background = '#ef4444';
    } else {
      ssoIndicator.style.background = currentUserSession.authProvider === 'cloudflare-access-sso' ? '#10b981' : '#f59e0b';
    }
  }
}

window.submitGateLogin = async () => {
  const email = document.getElementById('gate-login-email')?.value?.trim();
  const password = document.getElementById('gate-login-password')?.value || '';
  const errorEl = document.getElementById('gate-auth-error');
  const submit = document.querySelector('#gate-view-login button[type="submit"]');
  if (submit?.disabled) return;
  if (errorEl) errorEl.style.display = 'none';

  if (!email) {
    if (errorEl) { errorEl.innerText = 'Enter your email address'; errorEl.style.display = 'block'; }
    return;
  }

  if (!password || password.length < 6) {
    if (errorEl) { errorEl.innerText = 'Enter your account password (minimum 6 characters)'; errorEl.style.display = 'block'; }
    return;
  }

  const submitLabel = submit?.textContent;
  if (submit) { submit.disabled = true; submit.textContent = 'Signing in…'; }
  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json();
    if (!res.ok || data.error) {
      if (errorEl) { errorEl.innerText = data.error || 'Sign-in error'; errorEl.style.display = 'block'; }
      return;
    }

    if (data.token) {
      localStorage.setItem('pmtool_session', data.token);
      document.cookie = `pmtool_session=${data.token}; path=/; max-age=2592000; SameSite=Lax`;
    }

    if (data.user) {
      currentUserSession = { ...currentUserSession, ...data.user, authenticated: true };
    }

    showToast(`Bun venit, ${data.user?.name || 'User'}!`, 'success');
    updateUserProfileUI();
    await window.loadCurrentUserAndTeam();
    if (typeof loadWorkspaces === 'function') await loadWorkspaces();
  } catch (err) {
    if (errorEl) { errorEl.innerText = 'Could not connect. Check your connection and try again.'; errorEl.style.display = 'block'; }
  } finally {
    if (submit) { submit.disabled = false; submit.textContent = submitLabel; }
  }
};

window.openLoginView = () => {
  const loginView = document.getElementById('gate-view-login');
  const forgotView = document.getElementById('gate-view-forgot');
  const resetView = document.getElementById('gate-view-reset');
  if (loginView) loginView.style.display = 'flex';
  if (forgotView) forgotView.style.display = 'none';
  if (resetView) resetView.style.display = 'none';
};

window.openForgotPasswordView = () => {
  const loginView = document.getElementById('gate-view-login');
  const forgotView = document.getElementById('gate-view-forgot');
  const resetView = document.getElementById('gate-view-reset');
  if (loginView) loginView.style.display = 'none';
  if (forgotView) forgotView.style.display = 'flex';
  if (resetView) resetView.style.display = 'none';
  const errEl = document.getElementById('gate-forgot-error');
  const succEl = document.getElementById('gate-forgot-success');
  if (errEl) errEl.style.display = 'none';
  if (succEl) succEl.style.display = 'none';
};

window.submitForgotPassword = async () => {
  const email = document.getElementById('gate-forgot-email')?.value?.trim();
  const errorEl = document.getElementById('gate-forgot-error');
  const successEl = document.getElementById('gate-forgot-success');
  const btn = document.getElementById('gate-forgot-submit-btn');

  if (errorEl) errorEl.style.display = 'none';
  if (successEl) successEl.style.display = 'none';

  if (!email) {
    if (errorEl) { errorEl.innerText = 'Enter your email address'; errorEl.style.display = 'block'; }
    return;
  }

  if (btn) { btn.disabled = true; btn.innerText = 'Sending email...'; }

  try {
    const res = await fetch('/api/auth/forgot-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    const data = await res.json();
    if (!res.ok || data.error) {
      if (errorEl) { errorEl.innerText = data.error || 'Error sending email'; errorEl.style.display = 'block'; }
      return;
    }

    if (successEl) {
      successEl.innerText = data.message || 'Email sent! Check your inbox for the reset link.';
      successEl.style.display = 'block';
    }
    showToast('Reset instructions sent by email!', 'success');
  } catch (err) {
    if (errorEl) { errorEl.innerText = 'Network error communicating with the server.'; errorEl.style.display = 'block'; }
  } finally {
    if (btn) { btn.disabled = false; btn.innerText = 'Send Password Reset Link by Email ➔'; }
  }
};

window.openResetPasswordView = (token) => {
  const gateOverlay = document.getElementById('zero-trust-gate-overlay');
  if (gateOverlay) gateOverlay.style.display = 'flex';

  const loginView = document.getElementById('gate-view-login');
  const forgotView = document.getElementById('gate-view-forgot');
  const resetView = document.getElementById('gate-view-reset');
  if (loginView) loginView.style.display = 'none';
  if (forgotView) forgotView.style.display = 'none';
  if (resetView) resetView.style.display = 'flex';

  const tokenInput = document.getElementById('gate-reset-token');
  if (tokenInput) tokenInput.value = token;
};

window.submitResetPassword = async () => {
  const token = document.getElementById('gate-reset-token')?.value?.trim();
  const newPassword = document.getElementById('gate-reset-new-password')?.value || '';
  const confirmPassword = document.getElementById('gate-reset-confirm-password')?.value || '';
  const errorEl = document.getElementById('gate-reset-error');

  if (errorEl) errorEl.style.display = 'none';

  if (!newPassword || newPassword.length < 8) {
    if (errorEl) { errorEl.innerText = 'Use at least 8 characters for your new password.'; errorEl.style.display = 'block'; }
    return;
  }

  if (newPassword !== confirmPassword) {
    if (errorEl) { errorEl.innerText = 'Parolele introduse nu coincid'; errorEl.style.display = 'block'; }
    return;
  }

  try {
    const res = await fetch('/api/auth/reset-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, newPassword }),
    });
    const data = await res.json();
    if (!res.ok || data.error) {
      if (errorEl) { errorEl.innerText = data.error || 'Error resetting password'; errorEl.style.display = 'block'; }
      return;
    }

    if (data.token) {
      localStorage.setItem('pmtool_session', data.token);
      document.cookie = `pmtool_session=${data.token}; path=/; max-age=2592000; SameSite=Lax`;
    }

    if (data.user) {
      currentUserSession = { ...currentUserSession, ...data.user, authenticated: true };
    }

    showToast('Password set successfully! Signed in.', 'success');
    history.replaceState(null, document.title, window.location.pathname);
    updateUserProfileUI();
    await window.loadCurrentUserAndTeam();
    if (typeof loadWorkspaces === 'function') await loadWorkspaces();
  } catch (err) {
    if (errorEl) { errorEl.innerText = 'Network error updating password'; errorEl.style.display = 'block'; }
  }
};

// 11. TEAM DIRECTORY & USER MANAGEMENT VIEW RENDERER
window.renderTeamDirectoryView = () => {
  const container = document.getElementById('team-directory-cards-container');
  const metricsGrid = document.getElementById('team-metrics-grid');
  if (!container) return;

  const searchQuery = (document.getElementById('team-view-search-input')?.value || '').toLowerCase().trim();

  // 1. Calculate Aggregate Metrics
  const totalMembers = teamMembers.length;
  const activeMembers = teamMembers.filter(m => m.status !== 'suspended').length;
  const totalTasksAssigned = teamMembers.reduce((acc, m) => acc + (m.metrics?.totalTasks || 0), 0);
  const totalTasksCompleted = teamMembers.reduce((acc, m) => acc + (m.metrics?.completedTasks || 0), 0);
  const avgCompletionRate = totalTasksAssigned > 0 ? Math.round((totalTasksCompleted / totalTasksAssigned) * 100) : 100;

  if (metricsGrid) {
    metricsGrid.innerHTML = `
      <div class="team-stat-card" style="background:var(--bg-surface-elevated); padding:12px 16px; border-radius:var(--radius-lg); border:1px solid var(--border-subtle); display:flex; align-items:center; gap:12px;">
        <div style="width:36px; height:36px; border-radius:8px; background:rgba(59,130,246,0.15); color:#3b82f6; display:flex; align-items:center; justify-content:center; flex-shrink:0;">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>
        </div>
        <div>
          <div style="font-size:11px; font-weight:700; color:var(--text-muted); text-transform:uppercase; letter-spacing:0.5px;">Total Teammates</div>
          <div style="font-size:20px; font-weight:800; color:var(--text-primary);">${totalMembers} <span style="font-size:12px; color:#10b981; font-weight:600;">(Unlimited Seats)</span></div>
        </div>
      </div>

      <div class="team-stat-card" style="background:var(--bg-surface-elevated); padding:12px 16px; border-radius:var(--radius-lg); border:1px solid var(--border-subtle); display:flex; align-items:center; gap:12px;">
        <div style="width:36px; height:36px; border-radius:8px; background:rgba(16,185,129,0.15); color:#10b981; display:flex; align-items:center; justify-content:center; flex-shrink:0;">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>
        </div>
        <div>
          <div style="font-size:11px; font-weight:700; color:var(--text-muted); text-transform:uppercase; letter-spacing:0.5px;">Active Status</div>
          <div style="font-size:20px; font-weight:800; color:var(--text-primary);">${activeMembers} / ${totalMembers} <span style="font-size:11px; color:var(--text-muted); font-weight:500;">Active Now</span></div>
        </div>
      </div>

      <div class="team-stat-card" style="background:var(--bg-surface-elevated); padding:12px 16px; border-radius:var(--radius-lg); border:1px solid var(--border-subtle); display:flex; align-items:center; gap:12px;">
        <div style="width:36px; height:36px; border-radius:8px; background:rgba(245,158,11,0.15); color:#f59e0b; display:flex; align-items:center; justify-content:center; flex-shrink:0;">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="8" y1="6" x2="21" y2="6"></line><line x1="8" y1="12" x2="21" y2="12"></line><line x1="8" y1="18" x2="21" y2="18"></line><line x1="3" y1="6" x2="3.01" y2="6"></line><line x1="3" y1="12" x2="3.01" y2="12"></line><line x1="3" y1="18" x2="3.01" y2="18"></line></svg>
        </div>
        <div>
          <div style="font-size:11px; font-weight:700; color:var(--text-muted); text-transform:uppercase; letter-spacing:0.5px;">Workload Allocation</div>
          <div style="font-size:20px; font-weight:800; color:var(--text-primary);">${totalTasksAssigned} <span style="font-size:11px; color:var(--text-muted); font-weight:500;">Tasks in Flight</span></div>
        </div>
      </div>

      <div class="team-stat-card" style="background:var(--bg-surface-elevated); padding:12px 16px; border-radius:var(--radius-lg); border:1px solid var(--border-subtle); display:flex; align-items:center; gap:12px;">
        <div style="width:36px; height:36px; border-radius:8px; background:rgba(192,132,252,0.15); color:#c084fc; display:flex; align-items:center; justify-content:center; flex-shrink:0;">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>
        </div>
        <div>
          <div style="font-size:11px; font-weight:700; color:var(--text-muted); text-transform:uppercase; letter-spacing:0.5px;">Throughput Rate</div>
          <div style="font-size:20px; font-weight:800; color:var(--text-primary);">${avgCompletionRate}% <span style="font-size:11px; color:#10b981; font-weight:600;">(${totalTasksCompleted} Done)</span></div>
        </div>
      </div>
    `;
  }

  // 2. Populate Department Dropdown Filter
  const deptSelect = document.getElementById('team-department-filter-select');
  if (deptSelect) {
    const departments = Array.from(new Set(teamMembers.map(m => m.department || 'Operations')));
    const currentVal = deptSelect.value || 'all';
    deptSelect.innerHTML = `<option value="all">All Departments</option>` + departments.map(d => `<option value="${escapeHtml(d)}" ${d === currentVal ? 'selected' : ''}>${escapeHtml(d)}</option>`).join('');
  }

  // 3. Update Category Filter Counts
  const countAll = document.getElementById('count-role-all');
  const countAdmin = document.getElementById('count-role-admin');
  const countMember = document.getElementById('count-role-member');
  const countAi = document.getElementById('count-role-ai');
  const countGuest = document.getElementById('count-role-guest');

  if (countAll) countAll.innerText = teamMembers.length;
  if (countAdmin) countAdmin.innerText = teamMembers.filter(m => m.role === 'admin' || m.role === 'super_admin').length;
  if (countMember) countMember.innerText = teamMembers.filter(m => m.role === 'member').length;
  if (countAi) countAi.innerText = teamMembers.filter(m => m.is_ai || m.role === 'ai_assistant' || m.role === 'ai_agent').length;
  if (countGuest) countGuest.innerText = teamMembers.filter(m => m.role === 'guest').length;

  // 4. Filter Members
  const filteredMembers = teamMembers.filter(m => {
    const matchesSearch = !searchQuery || 
      m.name.toLowerCase().includes(searchQuery) ||
      m.email.toLowerCase().includes(searchQuery) ||
      (m.job_title && m.job_title.toLowerCase().includes(searchQuery)) ||
      (m.department && m.department.toLowerCase().includes(searchQuery)) ||
      (m.role && m.role.toLowerCase().includes(searchQuery));

    let matchesRole = true;
    if (activeTeamRoleFilter === 'admin') matchesRole = m.role === 'admin' || m.role === 'super_admin';
    else if (activeTeamRoleFilter === 'member') matchesRole = m.role === 'member';
    else if (activeTeamRoleFilter === 'ai_assistant' || activeTeamRoleFilter === 'ai_agent') matchesRole = m.is_ai || m.role === 'ai_assistant' || m.role === 'ai_agent';
    else if (activeTeamRoleFilter === 'guest') matchesRole = m.role === 'guest';

    let matchesDept = true;
    if (activeTeamDepartmentFilter && activeTeamDepartmentFilter !== 'all') {
      matchesDept = (m.department || '').toLowerCase() === activeTeamDepartmentFilter.toLowerCase();
    }

    return matchesSearch && matchesRole && matchesDept;
  });

  if (filteredMembers.length === 0) {
    container.innerHTML = `
      <div style="grid-column: 1 / -1; text-align:center; padding:40px 20px; background:var(--bg-surface); border:1px dashed var(--border-subtle); border-radius:var(--radius-lg);">
        <div style="font-size:14px; font-weight:700; color:var(--text-secondary); margin-bottom:4px;">No team members found matching your search</div>
        <div style="font-size:12px; color:var(--text-muted); margin-bottom:12px;">Try adjusting your query or inviting a new member.</div>
        <button class="btn-primary" onclick="window.openTeamManagementModal()">+ Add New Member</button>
      </div>
    `;
    return;
  }

  // 5. Render Member Cards
  container.innerHTML = filteredMembers.map(m => {
    const isCurrent = currentUserSession && (currentUserSession.id === m.id || currentUserSession.email === m.email || (currentUserSession.name === m.name));
    const roleColors = {
      super_admin: { bg: 'rgba(245,158,11,0.15)', color: '#f59e0b', label: 'Super Admin' },
      admin: { bg: 'rgba(56,189,248,0.15)', color: '#38bdf8', label: 'Admin' },
      member: { bg: 'rgba(16,185,129,0.15)', color: '#10b981', label: 'Member' },
      ai_assistant: { bg: 'rgba(192,132,252,0.15)', color: '#c084fc', label: 'AI Agent' },
      ai_agent: { bg: 'rgba(192,132,252,0.15)', color: '#c084fc', label: 'AI Agent' },
      guest: { bg: 'rgba(148,163,184,0.15)', color: '#94a3b8', label: 'Guest' }
    };
    const roleStyle = roleColors[m.role] || roleColors.member;
    const taskTotal = m.metrics?.totalTasks || 0;
    const taskDone = m.metrics?.completedTasks || 0;
    const taskInProgress = m.metrics?.inProgressTasks || 0;
    const pct = taskTotal > 0 ? Math.round((taskDone / taskTotal) * 100) : 0;

    return `
      <div class="team-member-card" style="background:var(--bg-surface-elevated); border:1px solid ${isCurrent ? 'var(--brand-amber)' : 'var(--border-subtle)'}; border-radius:var(--radius-lg); padding:16px; display:flex; flex-direction:column; gap:12px; box-shadow:var(--shadow-md); transition:all 0.15s ease; position:relative;">
        ${isCurrent ? `<span style="position:absolute; top:12px; right:12px; font-size:9.5px; font-weight:800; background:rgba(245,158,11,0.2); color:var(--brand-amber); padding:2px 6px; border-radius:4px;">YOU</span>` : ''}

        <!-- Top Row: Avatar, Name, Email, Role -->
        <div style="display:flex; align-items:flex-start; gap:12px;">
          <div style="position:relative;">
            <div class="member-avatar-large" style="width:44px; height:44px; border-radius:50%; background:${m.color}22; border:2px solid ${m.color}88; color:${m.color}; display:flex; align-items:center; justify-content:center; font-weight:800; font-size:16px;">
              ${escapeHtml(m.avatar || m.name.substring(0, 2).toUpperCase())}
            </div>
            <span style="position:absolute; bottom:0; right:0; width:10px; height:10px; border-radius:50%; background:${m.status === 'suspended' ? '#ef4444' : '#10b981'}; border:2px solid var(--bg-surface-elevated);" title="${m.status === 'suspended' ? 'Suspended' : 'Online & Active'}"></span>
          </div>

          <div style="flex:1; overflow:hidden; padding-right:${isCurrent ? '36px' : '0'};">
            <div style="font-weight:700; font-size:14px; color:var(--text-primary); text-overflow:ellipsis; overflow:hidden; white-space:nowrap;">
              ${escapeHtml(m.name)}
            </div>
            <div style="font-size:11.5px; color:var(--text-muted); text-overflow:ellipsis; overflow:hidden; white-space:nowrap; margin-bottom:4px;">
              ${escapeHtml(m.email)}
            </div>
            <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
              <span style="font-size:10px; font-weight:700; padding:2px 6px; border-radius:4px; background:${roleStyle.bg}; color:${roleStyle.color}; border:1px solid ${roleStyle.color}40;">
                ${roleStyle.label}
              </span>
              <span style="font-size:10.5px; color:var(--text-secondary); background:var(--bg-surface); padding:2px 6px; border-radius:4px; border:1px solid var(--border-subtle);">
                ${escapeHtml(m.job_title || 'Team Member')}
              </span>
            </div>
          </div>
        </div>

        <!-- Middle Row: Department & Workload Progress -->
        <div style="background:var(--bg-surface); padding:10px 12px; border-radius:var(--radius-md); border:1px solid var(--border-subtle); display:flex; flex-direction:column; gap:6px;">
          <div style="display:flex; justify-content:space-between; align-items:center; font-size:11px;">
            <span style="color:var(--text-muted); font-weight:600;">Department: <strong style="color:var(--text-primary);">${escapeHtml(m.department || 'Operations')}</strong></span>
            <div style="display:flex; align-items:center; gap:6px;">
              ${taskInProgress >= 5 ? `<span style="font-size:9px; font-weight:700; color:#f59e0b; background:rgba(245,158,11,0.15); padding:1px 5px; border-radius:3px; border:1px solid rgba(245,158,11,0.3);">High Load</span>` : ''}
              <span style="color:var(--text-secondary); font-weight:700;">${taskDone}/${taskTotal} Tasks</span>
            </div>
          </div>
          <div style="width:100%; height:6px; border-radius:3px; background:var(--bg-app); overflow:hidden;">
            <div style="width:100%; height:100%; background:${m.color}; border-radius:3px; transform-origin:left; transform:scaleX(${pct / 100}); transition:transform 0.25s cubic-bezier(0.16, 1, 0.3, 1);"></div>
          </div>
          <div style="display:flex; justify-content:space-between; align-items:center; font-size:10.5px; color:var(--text-muted);">
            <span>${taskInProgress} In Progress</span>
            <span>${pct}% Completed</span>
          </div>
        </div>

        <!-- Action Buttons -->
        <div style="display:flex; align-items:center; gap:6px; margin-top:auto; padding-top:4px;">
          <button class="btn-secondary" onclick="window.filterTasksByMember('${escapeHtml(m.name)}')" style="flex:1; justify-content:center; font-size:11.5px; padding:6px 10px;" title="View tasks assigned to ${escapeHtml(m.name)}">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="8" y1="6" x2="21" y2="6"></line><line x1="8" y1="12" x2="21" y2="12"></line><line x1="8" y1="18" x2="21" y2="18"></line></svg>
            <span>View Tasks (${taskTotal})</span>
          </button>
          
          <button class="btn-icon-subtle" onclick="window.openEditUserModal('${m.id}')" style="padding:6px;" title="Edit profile / role">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>
          </button>

          <button class="btn-icon-subtle" onclick="window.deleteTeamMember('${m.id}')" style="color:var(--accent-clay); padding:6px;" title="Remove member from organization">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
          </button>
        </div>
      </div>
    `;
  }).join('');
};

window.setTeamRoleFilter = (role) => {
  activeTeamRoleFilter = role;
  document.querySelectorAll('#team-role-filter-tabs .filter-pill-btn').forEach(btn => {
    btn.classList.toggle('active', btn.getAttribute('data-role') === role);
  });
  window.renderTeamDirectoryView();
};

window.setTeamDepartmentFilter = (dept) => {
  activeTeamDepartmentFilter = dept;
  window.renderTeamDirectoryView();
};

window.filterTasksByMember = (memberName) => {
  window.setAssigneeFilter(memberName);
  window.switchView('kanban');
  showToast(`Filtering board for ${memberName}'s tasks`, 'info');
};

// FAST ACCOUNT SWITCHER
window.switchActiveTeammate = async (userId) => {
  if (!userId) return;
  try {
    const res = await fetch('/api/auth/switch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user_id: userId })
    });
    if (res.ok) {
      const data = await res.json();
      if (data.user) {
        currentUserSession = { ...currentUserSession, ...data.user, authProvider: 'session-token' };
        if (data.token) {
          localStorage.setItem('pmtool_session', data.token);
        }
        updateUserProfileUI();
        showToast(`Switched active identity to ${data.user.name}`, 'success');
        window.closeUserProfileDropdown();
        loadTasks();
        if (activeView === 'team') {
          window.renderTeamDirectoryView();
        }
      }
    } else {
      // Fallback local memory switch
      const member = teamMembers.find(m => m.id === userId);
      if (member) {
        currentUserSession = { ...currentUserSession, id: member.id, name: member.name, email: member.email, role: member.role };
        updateUserProfileUI();
        showToast(`Switched active identity to ${member.name}`, 'success');
        window.closeUserProfileDropdown();
        loadTasks();
      }
    }
  } catch (e) {
    console.warn('Switch account error:', e);
  }
};

// AUTH MODAL LOGIC (Sign in / Register / Magic Link)
window.openAuthModal = (tab = 'login') => {
  window.switchAuthTab(tab);
  document.getElementById('auth-error-banner').style.display = 'none';
  document.getElementById('auth-success-banner').style.display = 'none';
  document.getElementById('auth-modal-overlay').style.display = 'flex';
};

window.closeAuthModal = () => {
  const modal = document.getElementById('auth-modal-overlay');
  if (modal) modal.style.display = 'none';
};

window.switchAuthTab = (tab) => {
  document.querySelectorAll('#auth-modal-overlay .filter-pill-btn').forEach(b => b.classList.remove('active'));
  document.getElementById(`auth-tab-${tab}`)?.classList.add('active');

  const titleEl = document.getElementById('auth-modal-title');
  const formLogin = document.getElementById('auth-form-login');
  const formReg = document.getElementById('auth-form-register');
  const formMagic = document.getElementById('auth-form-magic');

  if (formLogin) formLogin.style.display = tab === 'login' ? 'flex' : 'none';
  if (formReg) formReg.style.display = tab === 'register' ? 'flex' : 'none';
  if (formMagic) formMagic.style.display = tab === 'magic' ? 'flex' : 'none';

  if (titleEl) {
    if (tab === 'login') titleEl.innerText = 'Sign In to PMTool';
    else if (tab === 'register') titleEl.innerText = 'Create New Account';
    else titleEl.innerText = 'Passwordless Magic Link';
  }
};

window.submitLogin = async () => {
  const email = document.getElementById('login-email')?.value?.trim();
  const password = document.getElementById('login-password')?.value || '';
  const errBanner = document.getElementById('auth-error-banner');

  if (!email) return;

  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    const data = await res.json();
    if (!res.ok) {
      if (errBanner) {
        errBanner.innerText = data.error || 'Login failed';
        errBanner.style.display = 'block';
        const card = document.querySelector('#auth-modal-overlay .modal-card') || document.querySelector('#auth-modal-overlay > div');
        if (card) {
          card.classList.remove('modal-shake');
          void card.offsetWidth;
          card.classList.add('modal-shake');
        }
      }
      return;
    }

    if (data.token) {
      localStorage.setItem('pmtool_session', data.token);
    }
    if (data.user) {
      currentUserSession = { ...currentUserSession, ...data.user, authProvider: 'session-token' };
      updateUserProfileUI();
    }
    showToast(`Welcome back, ${data.user?.name || email}!`, 'success');
    window.closeAuthModal();
    window.loadCurrentUserAndTeam();
    loadTasks();
  } catch (err) {
    if (errBanner) {
      errBanner.innerText = err.message || 'Network error';
      errBanner.style.display = 'block';
    }
  }
};

window.submitRegister = async () => {
  const name = document.getElementById('reg-name')?.value?.trim();
  const email = document.getElementById('reg-email')?.value?.trim();
  const password = document.getElementById('reg-password')?.value || '';
  const job_title = document.getElementById('reg-job-title')?.value?.trim() || 'Team Member';
  const department = document.getElementById('reg-department')?.value || 'Engineering';
  const role = document.getElementById('reg-role')?.value || 'member';
  const errBanner = document.getElementById('auth-error-banner');

  if (!name || !email) return;

  try {
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, password, job_title, department, role })
    });
    const data = await res.json();
    if (!res.ok) {
      if (errBanner) {
        errBanner.innerText = data.error || 'Registration failed';
        errBanner.style.display = 'block';
      }
      return;
    }

    if (data.token) {
      localStorage.setItem('pmtool_session', data.token);
    }
    if (data.user) {
      currentUserSession = { ...currentUserSession, ...data.user, authProvider: 'session-token' };
      updateUserProfileUI();
    }
    showToast(`Account created for ${name}!`, 'success');
    window.closeAuthModal();
    window.loadCurrentUserAndTeam();
    loadTasks();
  } catch (err) {
    if (errBanner) {
      errBanner.innerText = err.message || 'Network error';
      errBanner.style.display = 'block';
    }
  }
};

window.submitMagicLink = async () => {
  const email = document.getElementById('magic-email')?.value?.trim();
  const errBanner = document.getElementById('auth-error-banner');
  const succBanner = document.getElementById('auth-success-banner');

  if (!email) return;

  try {
    const res = await fetch('/api/auth/magic-link', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email })
    });
    const data = await res.json();
    if (!res.ok) {
      if (errBanner) {
        errBanner.innerText = data.error || 'Failed to generate magic link';
        errBanner.style.display = 'block';
      }
      return;
    }

    if (succBanner) {
      succBanner.innerHTML = `Magic link generated! <a href="${data.magicUrl}" style="color:#10b981; font-weight:700;">Click here to sign in</a>`;
      succBanner.style.display = 'block';
    }
    showToast('Magic sign-in link generated', 'success');
  } catch (err) {
    if (errBanner) {
      errBanner.innerText = err.message || 'Network error';
      errBanner.style.display = 'block';
    }
  }
};

window.handleSignOut = async () => {
  localStorage.removeItem('pmtool_session');
  localStorage.removeItem('pmtool_cached_user_session');
  localStorage.removeItem('pmtool_cached_team_members');
  try {
    await fetch('/api/auth/logout', { method: 'POST' });
  } catch (e) {}
  showToast('Signed out of PMTool', 'info');
  window.location.reload();
};

// PROFILE EDITOR MODAL
window.openProfileEditorModal = () => {
  window.editingTeamMemberId = null;

  const nameInput = document.getElementById('edit-profile-name');
  const jobInput = document.getElementById('edit-profile-job');
  const deptInput = document.getElementById('edit-profile-dept');
  const avatarInput = document.getElementById('edit-profile-avatar');

  if (nameInput) nameInput.value = currentUserSession.name || '';
  if (jobInput) jobInput.value = currentUserSession.jobTitle || '';
  if (deptInput) deptInput.value = currentUserSession.department || '';
  if (avatarInput) avatarInput.value = currentUserSession.avatarUrl || '';

  const title = document.getElementById('profile-editor-title');
  const subtitle = document.getElementById('profile-editor-subtitle');
  if (title) title.innerText = 'Edit Profile & Settings';
  if (subtitle) subtitle.innerText = 'Update personal display metadata';

  const modal = document.getElementById('profile-editor-modal-overlay');
  if (modal) modal.style.display = 'flex';
};

window.openEditUserModal = (memberId) => {
  const member = (teamMembers || []).find(t => t.id === memberId);
  if (!member) return;
  window.editingTeamMemberId = memberId;

  const nameInput = document.getElementById('edit-profile-name');
  const jobInput = document.getElementById('edit-profile-job');
  const deptInput = document.getElementById('edit-profile-dept');
  const avatarInput = document.getElementById('edit-profile-avatar');

  if (nameInput) nameInput.value = member.name || '';
  if (jobInput) jobInput.value = member.job_title || '';
  if (deptInput) deptInput.value = member.department || '';
  if (avatarInput) avatarInput.value = member.avatar_url || '';

  const title = document.getElementById('profile-editor-title');
  const subtitle = document.getElementById('profile-editor-subtitle');
  if (title) title.innerText = 'Edit Team Member';
  if (subtitle) subtitle.innerText = `Update ${member.name}'s profile & role`;

  const modal = document.getElementById('profile-editor-modal-overlay');
  if (modal) modal.style.display = 'flex';
};

window.closeProfileEditorModal = () => {
  window.editingTeamMemberId = null;
  const modal = document.getElementById('profile-editor-modal-overlay');
  if (modal) modal.style.display = 'none';
};

window.saveUserProfile = async () => {
  const name = document.getElementById('edit-profile-name')?.value?.trim();
  const job_title = document.getElementById('edit-profile-job')?.value?.trim();
  const department = document.getElementById('edit-profile-dept')?.value?.trim();
  const avatar_url = document.getElementById('edit-profile-avatar')?.value?.trim();

  if (!name) {
    showToast('Name cannot be empty', 'warning');
    return;
  }

  const targetId = window.editingTeamMemberId;
  const isEditingMember = Boolean(targetId);

  try {
    const res = await fetch(
      isEditingMember ? `/api/users/${targetId}` : '/api/auth/profile',
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, job_title, department, avatar_url })
      }
    );
    if (res.ok) {
      const data = await res.json();
      if (isEditingMember) {
        showToast(`Updated ${name}'s profile`, 'success');
      } else if (data.user) {
        currentUserSession = { ...currentUserSession, ...data.user };
        updateUserProfileUI();
        showToast('Profile updated successfully!', 'success');
      }
      window.closeProfileEditorModal();
      window.loadCurrentUserAndTeam();
    } else {
      const errData = await res.json().catch(() => ({}));
      showToast(errData.error || 'Failed to update profile', 'error');
    }
  } catch (e) {
    console.warn('Failed to update profile:', e);
    showToast('Network error while saving profile', 'error');
  }
};

window.openTeamManagementModal = () => {
  const modal = document.getElementById('team-management-modal-overlay');
  if (!modal) return;
  modal.style.display = 'flex';
  window.switchTeamMgmtTab('invite');
  window.loadPendingInvites();
  const feedback = document.getElementById('invite-feedback-banner');
  if (feedback) feedback.style.display = 'none';
};

window.closeTeamManagementModal = () => {
  const modal = document.getElementById('team-management-modal-overlay');
  if (modal) modal.style.display = 'none';
};

window.submitAddNewMember = async () => {
  const name = document.getElementById('new-member-name')?.value?.trim();
  const email = document.getElementById('new-member-email')?.value?.trim();
  const jobTitle = document.getElementById('new-member-role')?.value?.trim() || 'Team Member';

  if (!name) {
    showToast("Enter the member's full name", 'error');
    return;
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    showToast('Enter a valid email address', 'error');
    return;
  }

  const role = jobTitle.toLowerCase().includes('guest') ? 'guest' : 'member';
  const isAi = jobTitle.toLowerCase().includes('ai');
  const department = isAi ? 'AI & Automation' : (jobTitle.includes('Client') ? 'Client Success' : 'Operations');

  try {
    const res = await fetch('/api/users', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': localStorage.getItem('pmtool_session') ? `Bearer ${localStorage.getItem('pmtool_session')}` : ''
      },
      body: JSON.stringify({ name, email, role, job_title: jobTitle, department })
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Could not add the member', 'error');
      return;
    }

    document.getElementById('new-member-name').value = '';
    document.getElementById('new-member-email').value = '';
    showToast(`Member added: ${name} (${jobTitle})`, 'success');
    window.loadCurrentUserAndTeam?.();
    window.renderTeamDirectoryView?.();
  } catch (err) {
    showToast('Network error adding the member', 'error');
  }
};

window.switchTeamMgmtTab = (tab) => {
  document.querySelectorAll('#team-management-modal-overlay .filter-pill-btn').forEach(b => b.classList.remove('active'));
  document.getElementById(`team-mgmt-tab-${tab}`)?.classList.add('active');

  const formInvite = document.getElementById('team-mgmt-form-invite');
  const listPending = document.getElementById('team-mgmt-list-pending');
  const viewPolicies = document.getElementById('team-mgmt-view-policies');

  if (formInvite) formInvite.style.display = tab === 'invite' ? 'flex' : 'none';
  if (listPending) listPending.style.display = tab === 'pending' ? 'flex' : 'none';
  if (viewPolicies) viewPolicies.style.display = tab === 'policies' ? 'flex' : 'none';

  if (tab === 'pending') {
    window.loadPendingInvites();
  }
};

window.submitTeammateInvite = async () => {
  const email = document.getElementById('invite-email')?.value?.trim();
  const name = document.getElementById('invite-name')?.value?.trim();
  const role = document.getElementById('invite-role')?.value || 'member';
  const job_title = document.getElementById('invite-job-title')?.value?.trim() || 'Team Member';
  const department = document.getElementById('invite-department')?.value || 'Engineering';
  const feedback = document.getElementById('invite-feedback-banner');
  const linkBox = document.getElementById('generated-invite-box');
  const linkInput = document.getElementById('generated-invite-url');

  if (!email) return;

  try {
    const res = await fetch('/api/users/invite', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': localStorage.getItem('pmtool_session') ? `Bearer ${localStorage.getItem('pmtool_session')}` : ''
      },
      body: JSON.stringify({ email, name, role, job_title, department, workspace_id: (typeof activeWorkspaceId !== 'undefined' ? activeWorkspaceId : null) || 'ws_main' })
    });
    const data = await res.json();
    if (!res.ok) {
      if (feedback) {
        feedback.innerText = data.error || 'Failed to send invite';
        feedback.style.background = 'rgba(239,68,68,0.15)';
        feedback.style.color = '#ef4444';
        feedback.style.display = 'block';
      }
      return;
    }

    if (linkBox && linkInput) {
      const fullUrl = `${window.location.origin}/#invite=${data.token}`;
      linkInput.value = fullUrl;
      linkBox.style.display = 'flex';
      navigator.clipboard?.writeText(fullUrl).catch(() => {});
    }

    if (feedback) {
      feedback.innerText = `✅ Invitation created for ${email}! Shareable link copied to clipboard.`;
      feedback.style.background = 'rgba(16,185,129,0.15)';
      feedback.style.color = '#10b981';
      feedback.style.display = 'block';
    }

    showToast(`Invite created for ${email}!`, 'success');
    window.loadPendingInvites();
    window.loadCurrentUserAndTeam();
  } catch (err) {
    if (feedback) {
      feedback.innerText = err.message || 'Network error';
      feedback.style.background = 'rgba(239,68,68,0.15)';
      feedback.style.color = '#ef4444';
      feedback.style.display = 'block';
    }
  }
};

window.copyGeneratedInviteUrl = () => {
  const urlInput = document.getElementById('generated-invite-url');
  if (urlInput && urlInput.value) {
    navigator.clipboard.writeText(urlInput.value).then(() => {
      showToast('Invitation link copied to clipboard!', 'success');
    });
  }
};

window.loadPendingInvites = async () => {
  const container = document.getElementById('team-mgmt-list-pending');
  const countBadge = document.getElementById('pending-invites-count');
  if (!container) return;

  try {
    const res = await fetch('/api/users/invites', {
      headers: {
        'Authorization': localStorage.getItem('pmtool_session') ? `Bearer ${localStorage.getItem('pmtool_session')}` : ''
      }
    });
    if (res.ok) {
      const data = await res.json();
      const invites = data.invites || [];
      if (countBadge) countBadge.innerText = invites.length;

      if (invites.length === 0) {
        container.innerHTML = `<div style="text-align:center; padding:20px; color:var(--text-muted); font-size:12px;">No active pending invitations. Click "+ Send Invite" to invite teammates.</div>`;
        return;
      }

      container.innerHTML = invites.map(inv => `
        <div style="background:var(--bg-surface); padding:8px 12px; border-radius:var(--radius-md); border:1px solid var(--border-subtle); display:flex; justify-content:space-between; align-items:center;">
          <div>
            <div style="font-weight:700; font-size:12.5px; color:var(--text-primary);">${escapeHtml(inv.email)}</div>
            <div style="font-size:11px; color:var(--text-muted);">Role: <strong style="color:#10b981;">${inv.role}</strong> · Expires: ${new Date(inv.expires_at).toLocaleDateString()}</div>
          </div>
          <div style="display:flex; gap:6px;">
            <button class="btn-secondary" onclick="navigator.clipboard.writeText('${window.location.origin}/#invite=${inv.token}'); showToast('Invite link copied!', 'success');" style="padding:3px 8px; font-size:11px;">Copy Link</button>
            <button class="btn-icon-subtle" onclick="window.revokeTeammateInvite('${inv.token}')" style="color:var(--accent-clay); padding:4px;" title="Revoke invite">×</button>
          </div>
        </div>
      `).join('');
    }
  } catch (e) {
    console.warn('Failed to load invites:', e);
  }
};

window.revokeTeammateInvite = async (token) => {
  try {
    const res = await fetch(`/api/users/invites/${token}`, {
      method: 'DELETE',
      headers: {
        'Authorization': localStorage.getItem('pmtool_session') ? `Bearer ${localStorage.getItem('pmtool_session')}` : ''
      }
    });
    if (res.ok) {
      showToast('Invitation revoked', 'info');
      window.loadPendingInvites();
    }
  } catch (e) {
    console.warn('Failed to revoke invite:', e);
  }
};

// CLAIM INVITATION FLOW
window.openClaimInviteModal = async (token) => {
  if (!token) {
    window.showCustomPrompt({
      title: 'Accept an invitation',
      desc: 'Paste the invitation link or code from your email.',
      placeholder: 'Invitation link or code',
      confirmText: 'Continue',
      onConfirm: (value) => {
        let code = value.trim();
        try {
          const link = new URL(code);
          code = link.searchParams.get('invite') || new URLSearchParams(link.hash.slice(1)).get('invite') || '';
        } catch {}
        if (code) window.openClaimInviteModal(code);
        else showToast('Paste a valid invitation link or code.', 'warning');
      }
    });
    return;
  }
  const modal = document.getElementById('claim-invite-modal-overlay');
  const tokenInput = document.getElementById('claim-invite-token');
  const emailInput = document.getElementById('claim-invite-email');
  const subtitle = document.getElementById('claim-invite-subtitle');
  const errBanner = document.getElementById('claim-invite-error');

  if (errBanner) errBanner.style.display = 'none';

  try {
    const res = await fetch(`/api/auth/invite/${token}`);
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Invite link is invalid or expired', 'warning');
      return;
    }

    if (tokenInput) tokenInput.value = token;
    if (emailInput) emailInput.value = data.invite?.email || '';
    if (subtitle) subtitle.innerText = `You have been invited to PMTool as a ${data.invite?.role?.toUpperCase() || 'MEMBER'}`;

    if (modal) modal.style.display = 'flex';
  } catch (e) {
    console.warn('Failed to inspect invite:', e);
  }
};

window.closeClaimInviteModal = () => {
  const modal = document.getElementById('claim-invite-modal-overlay');
  if (modal) modal.style.display = 'none';
  if (window.location.hash.startsWith('#invite=')) {
    history.replaceState(null, document.title, window.location.pathname + window.location.search);
  }
};

window.submitClaimInvite = async () => {
  const token = document.getElementById('claim-invite-token')?.value;
  const name = document.getElementById('claim-invite-name')?.value?.trim();
  const password = document.getElementById('claim-invite-password')?.value || '';
  const job_title = document.getElementById('claim-invite-job')?.value?.trim() || 'Team Member';
  const department = document.getElementById('claim-invite-dept')?.value?.trim() || 'Operations';
  const errBanner = document.getElementById('claim-invite-error');

  if (!token || !name) {
    if (errBanner) {
      errBanner.innerText = 'Please enter your full name';
      errBanner.style.display = 'block';
    }
    return;
  }

  try {
    const res = await fetch('/api/auth/claim-invite', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, name, password, job_title, department })
    });
    const data = await res.json();
    if (!res.ok) {
      if (errBanner) {
        errBanner.innerText = data.error || 'Failed to claim invite';
        errBanner.style.display = 'block';
      }
      return;
    }

    if (data.token) {
      localStorage.setItem('pmtool_session', data.token);
    }
    if (data.user) {
      currentUserSession = { ...currentUserSession, ...data.user, authProvider: 'session-token' };
      updateUserProfileUI();
    }

    showToast(`Welcome to PMTool, ${name}!`, 'success');
    window.closeClaimInviteModal();
    window.loadCurrentUserAndTeam();
    loadTasks();
  } catch (err) {
    if (errBanner) {
      errBanner.innerText = err.message || 'Network error';
      errBanner.style.display = 'block';
    }
  }
};

function renderTeamMembersList() {
  populateTeamSelectors();
}

window.deleteTeamMember = async (id) => {
  teamMembers = teamMembers.filter(m => m.id !== id);
  showToast('Member removed', 'info');
  if (activeView === 'team') {
    window.renderTeamDirectoryView();
  }
  try {
    await fetch(`/api/users/${id}`, { method: 'DELETE' });
  } catch (e) {}
  if (activeView === 'team') {
    window.renderTeamDirectoryView();
  }
};

function populateTeamSelectors() {
  const headerSelect = document.getElementById('user-role-select');
  if (headerSelect) {
    const cur = headerSelect.value;
    headerSelect.innerHTML = teamMembers.map(m => {
      const isAi = m.is_ai || m.role === 'ai_agent' || m.role === 'ai_assistant';
      const prefix = isAi ? '🤖 ' : '';
      const emailSuffix = m.email ? ` · ${m.email}` : '';
      return `<option value="${m.id}">${prefix}${m.name} (${m.job_title || m.role}${emailSuffix})</option>`;
    }).join('');
    if (teamMembers.find(m => m.id === cur)) headerSelect.value = cur;
  }

  const drawerAssigneeSelect = document.getElementById('drawer-task-assignee-select');
  if (drawerAssigneeSelect) {
    const curVal = drawerAssigneeSelect.value;
    drawerAssigneeSelect.innerHTML = teamMembers.map(m => {
      const isAi = m.is_ai || m.role === 'ai_agent' || m.role === 'ai_assistant';
      const prefix = isAi ? '🤖 ' : '';
      return `<option value="${m.name}">${prefix}${m.name} (${m.job_title || m.role})</option>`;
    }).join('');
    if (curVal) drawerAssigneeSelect.value = curVal;
  }

  // Populate dynamic assignee filter in the filter popover
  const assigneeFilterList = document.getElementById('popover-assignee-filter-list');
  if (assigneeFilterList) {
    assigneeFilterList.innerHTML = `
      <button class="filter-pill-btn ${activeAssigneeFilter === 'all' ? 'active' : ''}" data-assignee="all" onclick="setAssigneeFilter('all', this)">All</button>
    ` + teamMembers.map(m => `
      <button class="filter-pill-btn ${activeAssigneeFilter === m.name ? 'active' : ''}" data-assignee="${escapeHtml(m.name)}" onclick="setAssigneeFilter('${escapeHtml(m.name)}', this)" style="display:inline-flex; align-items:center; gap:4px;">
        <span style="width:6px; height:6px; border-radius:50%; background:${m.color};"></span>
        <span>${escapeHtml(m.name.split(' ')[0])}</span>
      </button>
    `).join('');
  }
}

// 9.1 TASK DETAIL DRAWER & VIEW MODES (ClickUp / Linear Luxury Standard)
let currentTaskDrawerViewMode = localStorage.getItem('pmtool_drawer_mode') || 'fullscreen'; // Default to full-width fullscreen per user request
let taskTimerInterval = null;
let taskTimerSeconds = 0;
let isTaskTimerRunning = false;

window.setTaskDrawerViewMode = (mode) => {
  currentTaskDrawerViewMode = mode;
  try { localStorage.setItem('pmtool_drawer_mode', mode); } catch(e) {}
  const overlay = document.getElementById('task-drawer-overlay');
  if (!overlay) return;
  overlay.classList.remove('mode-slide', 'mode-fullscreen');
  if (mode === 'slide') overlay.classList.add('mode-slide');
  if (mode === 'fullscreen') overlay.classList.add('mode-fullscreen');

  document.querySelectorAll('.task-view-mode-toggle button').forEach(b => b.classList.remove('active'));
  document.getElementById(`btn-drawermode-${mode}`)?.classList.add('active');
};

window.toggleTimerPopover = (e) => {
  if (e) e.stopPropagation();
  const pop = document.getElementById('drawer-timer-popover');
  const ctx = document.getElementById('drawer-timer-context-menu');
  if (ctx) ctx.style.display = 'none';
  if (!pop) return;
  pop.style.display = pop.style.display === 'none' ? 'block' : 'none';
};

window.hideTimerPopover = () => {
  const pop = document.getElementById('drawer-timer-popover');
  if (pop) pop.style.display = 'none';
  const ctx = document.getElementById('drawer-timer-context-menu');
  if (ctx) ctx.style.display = 'none';
};

window.handleTimerContextMenu = (e) => {
  if (e) {
    e.preventDefault();
    e.stopPropagation();
  }
  const pop = document.getElementById('drawer-timer-popover');
  if (pop) pop.style.display = 'none';
  const ctx = document.getElementById('drawer-timer-context-menu');
  if (!ctx) return;
  const label = document.getElementById('drawer-timer-ctx-toggle-label');
  const icon = document.getElementById('drawer-timer-ctx-toggle-icon');
  if (label) label.innerText = isTaskTimerRunning ? 'Pause Timer' : 'Start Timer';
  if (icon) icon.innerText = isTaskTimerRunning ? '⏸' : '▶';
  ctx.style.display = ctx.style.display === 'none' ? 'block' : 'none';
};

window.timerContextToggle = () => {
  window.toggleTaskTimer();
  const ctx = document.getElementById('drawer-timer-context-menu');
  if (ctx) ctx.style.display = 'none';
};

window.timerContextReset = () => {
  window.resetTaskTimer();
  const ctx = document.getElementById('drawer-timer-context-menu');
  if (ctx) ctx.style.display = 'none';
};

window.timerContextHide = () => {
  window.hideTimerPopover();
};

window.toggleTaskTimer = () => {
  const btn = document.getElementById('btn-task-timer-toggle');
  if (!isTaskTimerRunning) {
    isTaskTimerRunning = true;
    if (btn) {
      btn.innerText = '⏸ Pause';
      btn.style.background = 'rgba(239, 68, 68, 0.2)';
      btn.style.color = '#ef4444';
    }
    taskTimerInterval = setInterval(() => {
      taskTimerSeconds++;
      updateTaskTimerDisplay();
    }, 1000);
    updateTaskTimerDisplay();
    showToast('⏱️ Stopwatch started', 'info');
  } else {
    isTaskTimerRunning = false;
    if (btn) {
      btn.innerText = '▶ Start';
      btn.style.background = '';
      btn.style.color = '';
    }
    clearInterval(taskTimerInterval);
    updateTaskTimerDisplay();
    showToast('⏱️ Stopwatch paused', 'info');
  }
};

window.resetTaskTimer = () => {
  isTaskTimerRunning = false;
  clearInterval(taskTimerInterval);
  taskTimerSeconds = 0;
  updateTaskTimerDisplay();
  const btn = document.getElementById('btn-task-timer-toggle');
  if (btn) {
    btn.innerText = '▶ Start';
    btn.style.background = '';
    btn.style.color = '';
  }
};

function updateTaskTimerDisplay() {
  const disp = document.getElementById('task-timer-display');
  const badge = document.getElementById('drawer-timer-live-badge');
  const triggerBtn = document.getElementById('drawer-btn-timer-trigger');
  const hrs = Math.floor(taskTimerSeconds / 3600).toString().padStart(2, '0');
  const mins = Math.floor((taskTimerSeconds % 3600) / 60).toString().padStart(2, '0');
  const secs = (taskTimerSeconds % 60).toString().padStart(2, '0');
  const formatted = `${hrs}:${mins}:${secs}`;
  if (disp) disp.innerText = formatted;
  if (badge) {
    badge.innerText = formatted;
    badge.style.display = (taskTimerSeconds > 0 || isTaskTimerRunning) ? 'inline-block' : 'none';
  }
  if (triggerBtn) {
    if (isTaskTimerRunning) {
      triggerBtn.classList.add('timer-running');
    } else {
      triggerBtn.classList.remove('timer-running');
    }
  }
}

window.switchDrawerTab = (tab) => {
  const secDetails = document.getElementById('drawer-section-details');
  const secActivity = document.getElementById('drawer-section-activity');
  const tabDetails = document.getElementById('drawer-tab-details');
  const tabActivity = document.getElementById('drawer-tab-activity');

  if (tab === 'details') {
    if (secDetails) secDetails.style.display = 'flex';
    if (secActivity) secActivity.style.display = 'none';
    tabDetails?.classList.add('active');
    tabActivity?.classList.remove('active');
    renderDrawerDetailsOverview();
  } else {
    if (secDetails) secDetails.style.display = 'none';
    if (secActivity) secActivity.style.display = 'flex';
    tabDetails?.classList.remove('active');
    tabActivity?.classList.add('active');
    renderDrawerActivityTrail();
  }
};

function renderDrawerDetailsOverview() {
  const container = document.getElementById('drawer-section-details');
  if (!container || !editingTask) return;

  const isAiAssignee = Boolean(
    (editingTask.assignee_id && (editingTask.assignee_id.includes('agent') || editingTask.assignee_id.startsWith('usr_agent'))) ||
    (editingTask.assignee_name && (editingTask.assignee_name.includes('AI') || editingTask.assignee_name.includes('Agent')))
  );

  let subtaskTotal = 0;
  let subtaskDone = 0;
  try {
    const stList = typeof currentTaskSubtasks === 'string' ? JSON.parse(currentTaskSubtasks) : currentTaskSubtasks;
    if (Array.isArray(stList)) {
      subtaskTotal = stList.length;
      subtaskDone = stList.filter(s => s.done).length;
    }
  } catch {}

  const docId = editingTask.doc_id || currentTaskDocId;

  container.innerHTML = `
    <div style="display:flex; flex-direction:column; gap:10px; width:100%; padding:4px 0;">
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
        <div style="padding:10px; border-radius:6px; background:rgba(255,255,255,0.03); border:1px solid var(--border-subtle);">
          <div style="font-size:10px; text-transform:uppercase; color:var(--text-muted); margin-bottom:4px; font-weight:600;">Assignee</div>
          <div style="display:flex; align-items:center; gap:6px; font-size:12.5px; font-weight:500; color:var(--text-primary);">
            <span>${isAiAssignee ? '🤖' : '👤'}</span>
            <span>${escapeHtml(editingTask.assignee_name || 'Unassigned')}</span>
            ${isAiAssignee ? '<span style="font-size:9.5px; padding:1px 5px; border-radius:3px; background:rgba(192,132,252,0.15); color:#c084fc; border:1px solid rgba(192,132,252,0.3);">AI Citizen</span>' : ''}
          </div>
        </div>
        <div style="padding:10px; border-radius:6px; background:rgba(255,255,255,0.03); border:1px solid var(--border-subtle);">
          <div style="font-size:10px; text-transform:uppercase; color:var(--text-muted); margin-bottom:4px; font-weight:600;">Subtasks Progress</div>
          <div style="font-size:12.5px; font-weight:500; color:var(--text-primary);">
            ${subtaskTotal > 0 ? `${subtaskDone} of ${subtaskTotal} completed (${Math.round((subtaskDone / subtaskTotal) * 100)}%)` : 'No subtasks yet'}
          </div>
        </div>
      </div>

      <div style="padding:10px; border-radius:6px; background:rgba(255,255,255,0.03); border:1px solid var(--border-subtle);">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
          <div style="font-size:10px; text-transform:uppercase; color:var(--text-muted); font-weight:600;">Linked Architecture & Spec Document</div>
          ${docId ? '<span style="font-size:10px; color:#38bdf8;">Linked</span>' : '<span style="font-size:10px; color:var(--text-muted);">None</span>'}
        </div>
        ${docId ? `
          <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-top:6px;">
            <div style="display:flex; align-items:center; gap:6px; font-size:12px; color:var(--text-primary);">
              <span>📄</span>
              <code style="background:rgba(255,255,255,0.06); padding:2px 6px; border-radius:4px; font-size:11px;">${escapeHtml(docId)}</code>
            </div>
            <button onclick="openDocById('${escapeHtml(docId)}')" class="btn-subtle" style="font-size:11px; padding:3px 8px; border-radius:4px; cursor:pointer;">
              Open Spec →
            </button>
          </div>
        ` : `
          <div style="font-size:11.5px; color:var(--text-muted); margin-top:4px;">
            Use the Document selector above to link this task to an affine architectural spec or application plan.
          </div>
        `}
      </div>
    </div>
  `;
}

async function renderDrawerActivityTrail() {
  const container = document.getElementById('drawer-activity-list');
  if (!container || !editingTask) return;

  const currentTaskId = editingTask.id;
  const currentWsId = activeWorkspaceId;

  try {
    const res = await fetch(`/api/workspaces/${currentWsId}/tasks/${currentTaskId}/comments`);
    const data = res.ok ? await res.json() : { comments: [] };
    const comments = data.comments || [];

    const baseEvents = [
      {
        icon: window.getLineIcon ? window.getLineIcon('doc', 12) : '📌',
        user: editingTask.assignee_name || currentUserName,
        text: `Created task "${editingTask.title}"`,
        time: editingTask.created_at ? editingTask.created_at.slice(0, 16).replace('T', ' ') : 'Earlier',
        isAi: false,
        isComment: false
      }
    ];

    const stageConfig = {
      planning: { label: '📋 Planning', color: '#38bdf8' },
      implementation: { label: '⚡ Implementation', color: '#c084fc' },
      testing: { label: '🧪 Testing', color: '#f59e0b' },
      verification: { label: '🛡️ Verification', color: '#10b981' },
      completed: { label: '✅ Completed', color: '#10b981' },
      blocked: { label: '🚫 Blocked', color: '#ef4444' }
    };

    const commentItems = comments.map(c => {
      const isAi = Boolean(c.is_ai || c.user_role === 'ai_agent' || c.user_role === 'ai_assistant' || (c.user_name && c.user_name.includes('AI')));
      const stageInfo = c.stage ? stageConfig[c.stage] : null;

      return {
        id: c.id,
        icon: isAi ? '🤖' : (window.getLineIcon ? window.getLineIcon('chat', 12) : '💬'),
        user: c.user_name || (isAi ? 'Antigravity AI' : 'User'),
        userRole: c.user_role,
        isAi,
        stage: stageInfo,
        text: c.content,
        time: c.created_at ? c.created_at.slice(0, 16).replace('T', ' ') : 'Just now',
        isComment: true
      };
    });

    const allItems = [...baseEvents, ...commentItems];

    container.innerHTML = allItems.map(a => {
      if (a.isComment) {
        const aiBadge = a.isAi
          ? `<span style="font-size:10px; font-weight:700; color:#c084fc; background:rgba(192,132,252,0.12); padding:1px 5px; border-radius:3px; margin-left:4px; border:1px solid rgba(192,132,252,0.3);">AI AGENT</span>`
          : '';
        const stageBadge = a.stage
          ? `<span style="font-size:10px; font-weight:600; color:${a.stage.color}; background:${a.stage.color}15; padding:1px 6px; border-radius:3px; margin-left:4px; border:1px solid ${a.stage.color}30;">${a.stage.label}</span>`
          : '';

        return `
          <div class="activity-item" style="display:flex; flex-direction:column; gap:4px; padding:8px; border-radius:6px; background:rgba(255,255,255,0.02); border:1px solid var(--border-subtle); margin-bottom:6px;">
            <div style="display:flex; align-items:center; justify-content:space-between;">
              <div style="display:inline-flex; align-items:center; gap:6px;">
                <span style="font-size:13px;">${a.icon}</span>
                <span style="font-weight:700; font-size:12px; color:var(--text-primary);">${escapeHtml(a.user)}</span>
                ${aiBadge}
                ${stageBadge}
              </div>
              <div style="display:inline-flex; align-items:center; gap:8px;">
                <span class="activity-item-time" style="font-size:11px; color:var(--text-muted);">${escapeHtml(a.time)}</span>
                <button onclick="deleteTaskDrawerComment('${a.id}')" title="Delete note" style="background:none; border:none; color:var(--text-muted); cursor:pointer; font-size:14px; padding:0 2px; line-height:1;">&times;</button>
              </div>
            </div>
            <div style="font-size:12px; color:var(--text-secondary); white-space:pre-wrap; line-height:1.4; padding-left:19px;">${escapeHtml(a.text)}</div>
          </div>
        `;
      } else {
        return `
          <div class="activity-item" style="display:flex; align-items:center; gap:8px; padding:4px 0; font-size:11.5px;">
            <span style="display:inline-flex; align-items:center;">${a.icon}</span>
            <div style="flex:1;">
              <span style="font-weight:600; color:var(--text-primary);">${escapeHtml(a.user)}</span>
              <span style="color:var(--text-secondary);"> · ${escapeHtml(a.text)}</span>
            </div>
            <span class="activity-item-time" style="color:var(--text-muted);">${escapeHtml(a.time)}</span>
          </div>
        `;
      }
    }).join('');
  } catch (err) {
    console.warn('Failed to load activity trail:', err);
    container.innerHTML = `<div style="font-size:11.5px; color:var(--text-muted); padding:4px 0;">Activity trail synced.</div>`;
  }
}

window.postTaskDrawerComment = async () => {
  if (!editingTask) return;
  const contentEl = document.getElementById('drawer-new-comment-content');
  const stageEl = document.getElementById('drawer-new-comment-stage');
  const content = contentEl?.value?.trim();
  if (!content) return;

  const stageVal = stageEl?.value || 'comment';
  const stage = stageVal === 'comment' ? undefined : stageVal;
  const commentType = stage ? 'mid_implementation' : 'comment';

  try {
    const res = await fetch(`/api/workspaces/${activeWorkspaceId}/tasks/${editingTask.id}/comments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        content,
        stage,
        comment_type: commentType
      })
    });
    if (res.ok) {
      if (contentEl) contentEl.value = '';
      await renderDrawerActivityTrail();
    }
  } catch (e) {
    console.error('Failed to post comment:', e);
  }
};

window.deleteTaskDrawerComment = async (commentId) => {
  if (!editingTask || !commentId) return;
  try {
    const res = await fetch(`/api/workspaces/${activeWorkspaceId}/tasks/${editingTask.id}/comments/${commentId}`, {
      method: 'DELETE'
    });
    if (res.ok) {
      await renderDrawerActivityTrail();
    }
  } catch (e) {
    console.error('Failed to delete comment:', e);
  }
};

function initTaskDrawer() {
  initDrawerDragAndDrop();
  initGlobalDrawerPopoverDismissal();

  window.closeTaskDrawer = () => {
    document.getElementById('task-drawer-overlay')?.classList.remove('active');
    editingTask = null;
    if (isTaskTimerRunning) {
      window.toggleTaskTimer();
    }
    window.restoreFocusTrigger();
  };

  window.saveTaskDrawer = async () => {
    if (!editingTask) return;
    const title = document.getElementById('drawer-task-title').value;
    const description = document.getElementById('drawer-task-desc').value;
    const status = document.getElementById('drawer-task-status').value;
    const priority = document.getElementById('drawer-task-priority').value;
    const start_date = document.getElementById('drawer-task-start').value;
    const due_date = document.getElementById('drawer-task-due').value;
    const swimlane = document.getElementById('drawer-task-swimlane').value;
    const assignee_name = document.getElementById('drawer-task-assignee-select')?.value || 'Vlad';
    const estimate_hours = Number(document.getElementById('drawer-task-estimate')?.value || 0);

    // Persist to backend and memory
    editingTask.title = title;
    editingTask.description = description;
    editingTask.status = status;
    editingTask.priority = priority;
    editingTask.start_date = start_date || null;
    editingTask.due_date = due_date || null;
    editingTask.swimlane = swimlane || 'Core Engine & Isolates';
    editingTask.assignee_name = assignee_name;
    editingTask.color = currentTaskColor;
    editingTask.color_mode = currentTaskColorMode;
    editingTask.doc_id = currentTaskDocId || null;
    editingTask.depends_on = JSON.stringify(currentTaskDependencies);
    editingTask.subtasks = JSON.stringify(currentSubtasks);
    editingTask.tags = [...new Set(currentTags)];
    editingTask.attachments = currentTaskAttachments;
    editingTask.estimate_hours = estimate_hours;
    saveCachedTasks(true);
    applyFiltersAndRender();

    await fetch(`/api/workspaces/${activeWorkspaceId}/tasks/${editingTask.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title,
        description,
        status,
        priority,
        start_date: start_date || null,
        due_date: due_date || null,
        swimlane: swimlane || 'Core Engine & Isolates',
        assignee_name,
        color: currentTaskColor,
        color_mode: currentTaskColorMode,
        doc_id: currentTaskDocId || null,
        depends_on: JSON.stringify(currentTaskDependencies),
        subtasks: JSON.stringify(currentSubtasks),
        tags: JSON.stringify([...new Set(currentTags)]),
        attachments: JSON.stringify(currentTaskAttachments),
        estimate_hours,
      }),
    });

    // Synchronize task back to EOS Rocks if this is a Rock task
    const isRockTask = editingTask.id && (editingTask.id.startsWith('tsk_rock_') || (editingTask.tags && (typeof editingTask.tags === 'string' ? editingTask.tags : JSON.stringify(editingTask.tags)).includes('Rock')));
    if (isRockTask) {
      const rockId = editingTask.id.startsWith('tsk_rock_') ? editingTask.id.replace('tsk_rock_', '') : editingTask.id;
      if (rockId) {
        const rockType = document.getElementById('drawer-rock-type')?.value || 'company';
        const rockTrackStatus = document.getElementById('drawer-rock-track-status')?.value || (status === 'done' ? 'complete' : (status === 'todo' ? 'off_track' : 'on_track'));
        const rockQuarter = document.getElementById('drawer-rock-quarter')?.value || 'Q1 2026';
        const teamId = document.getElementById('drawer-rock-team')?.value || (typeof window.getActiveRocksTeamId === 'function' ? window.getActiveRocksTeamId() : 'leadership');

        // Optimistically update memory in rocksState if loaded
        if (window.rocksState?.data?.rocks) {
          const r = window.rocksState.data.rocks.find(item => item.id === rockId);
          if (r) {
            r.title = title;
            r.description = description;
            r.ownerName = assignee_name;
            r.dueDate = due_date || '2026-03-31';
            r.status = rockTrackStatus;
            r.type = rockType;
            r.quarter = rockQuarter;
            r.milestones = (currentSubtasks || []).map(st => ({
              id: st.id || `ms_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
              title: st.title,
              status: st.done ? 'completed' : 'pending',
              dueDate: st.due_date || due_date || '2026-03-31'
            }));
            if (typeof window.renderRocksUI === 'function') {
              window.renderRocksUI();
            }
          }
        }

        fetch(`/api/workspaces/${activeWorkspaceId}/rocks/items/${rockId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            teamId,
            title,
            description,
            ownerName: assignee_name,
            dueDate: due_date || '2026-03-31',
            status: rockTrackStatus,
            type: rockType,
            quarter: rockQuarter,
            milestones: (currentSubtasks || []).map(st => ({
              id: st.id || `ms_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
              title: st.title,
              status: st.done ? 'completed' : 'pending',
              dueDate: st.due_date || due_date || '2026-03-31'
            }))
          })
        }).then(() => {
          if (typeof window.loadRocksData === 'function') {
            window.loadRocksData();
          }
        }).catch(err => console.warn('Failed to sync task changes back to rock:', err));
      }
    }

    showToast('Task updated successfully', 'success');
    closeTaskDrawer();
    loadTasks();
  };

  window.deleteTaskFromDrawer = () => {
    if (!editingTask) return;
    window.showCustomConfirm({
      title: 'Delete Task',
      desc: `Are you sure you want to permanently delete task "${editingTask.title}"? This cannot be undone.`,
      confirmText: 'Delete Task',
      danger: true,
      onConfirm: async () => {
        const delId = editingTask.id;
        activeTasks = activeTasks.filter(t => t.id !== delId);
        allLoadedTasks = allLoadedTasks.filter(t => t.id !== delId);
        saveCachedTasks(true);
        applyFiltersAndRender();
        await fetch(`/api/workspaces/${activeWorkspaceId}/tasks/${delId}`, {
          method: 'DELETE',
        });

        // Also delete from Rocks if it's a Rock
        if (delId && delId.startsWith('tsk_rock_')) {
          const rockId = delId.replace('tsk_rock_', '');
          const teamId = (typeof window.getActiveRocksTeamId === 'function' ? window.getActiveRocksTeamId() : 'leadership');
          fetch(`/api/workspaces/${activeWorkspaceId}/rocks/items/${rockId}?teamId=${teamId}`, {
            method: 'DELETE'
          }).then(() => {
            if (typeof window.loadRocksData === 'function') {
              window.loadRocksData();
            }
          }).catch(() => {});
        }

        showToast('Task deleted', 'info');
        closeTaskDrawer();
        loadTasks();
      }
    });
  };

  window.addSubtaskFromInput = () => {
    const input = document.getElementById('new-subtask-title');
    const val = input ? input.value.trim() : '';
    if (!val) return;
    const timelineCheckbox = document.getElementById('new-subtask-timeline');
    const showOnTimeline = timelineCheckbox ? timelineCheckbox.checked : true;
    currentSubtasks.push({ id: `st_${Date.now()}`, title: val, done: false, show_on_timeline: showOnTimeline });
    if (input) input.value = '';
    renderDrawerSubtasks();
  };

  window.toggleSubtask = (idx, checked) => {
    if (currentSubtasks[idx]) {
      currentSubtasks[idx].done = checked;
      renderDrawerSubtasks();
    }
  };

  window.toggleSubtaskTimeline = (idx, checked) => {
    if (currentSubtasks[idx]) {
      currentSubtasks[idx].show_on_timeline = checked;
      renderDrawerSubtasks();
    }
  };

  window.removeSubtask = (idx) => {
    currentSubtasks.splice(idx, 1);
    renderDrawerSubtasks();
  };

  window.uploadTaskDrawerAttachment = (event) => {
    const file = event.target?.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target?.result;
      if (dataUrl) {
        currentTaskAttachments.push({ id: `att_${Date.now()}`, name: file.name, url: dataUrl });
        renderDrawerAttachments();
        showToast('Image attached to task', 'success');
      }
    };
    reader.readAsDataURL(file);
    event.target.value = '';
  };

  window.removeTaskAttachment = (idx) => {
    currentTaskAttachments.splice(idx, 1);
    renderDrawerAttachments();
  };

  window.addTagFromInput = (e) => {
    if (e.key === 'Enter') {
      const input = document.getElementById('new-tag-input');
      const val = input ? input.value.trim() : '';
      if (val && !currentTags.includes(val)) {
        currentTags.push(val);
        // Also register in dictionary if not present
        if (!tagDictionary.some(t => t.label.toLowerCase() === val.toLowerCase())) {
          tagDictionary.push({ id: `tag_${Date.now()}`, label: val, color: '#3b82f6' });
          saveTagDictionary();
        }
        if (input) input.value = '';
        renderDrawerTags();
      }
    }
  };

  window.removeTag = (idx) => {
    currentTags.splice(idx, 1);
    renderDrawerTags();
  };
}

function initGlobalTaskPasteListener() {
  window.addEventListener('paste', (e) => {
    const drawer = document.getElementById('task-drawer-overlay');
    const isDrawerOpen = drawer && drawer.classList.contains('active');
    if (!isDrawerOpen) return;

    const items = e.clipboardData?.items;
    if (!items) return;

    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith('image/')) {
        e.preventDefault();
        const file = items[i].getAsFile();
        if (!file) continue;

        const reader = new FileReader();
        reader.onload = (event) => {
          const dataUrl = event.target?.result;
          if (dataUrl) {
            currentTaskAttachments.push({ id: `att_${Date.now()}`, name: 'Pasted Screenshot', url: dataUrl });
            renderDrawerAttachments();
            showToast('Screenshot pasted into task attachments', 'success');
          }
        };
        reader.readAsDataURL(file);
        break;
      }
    }
  });
}

window.openTaskDrawer = function(task) {
  openTaskDrawer(task);
};

const TASK_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6', '#ef4444', '#06b6d4', '#64748b'];
let currentTaskColorMode = 'tint';

function openTaskDrawer(task) {
  if (!task) return;
  window.saveFocusTrigger();
  editingTask = task;
  populateTeamSelectors();
  setTaskDrawerViewMode(currentTaskDrawerViewMode || 'fullscreen');
  window.hideTimerPopover();
  const cp = document.getElementById('drawer-color-chooser-popover'); if (cp) cp.style.display = 'none';
  const lp = document.getElementById('drawer-link-doc-popover'); if (lp) lp.style.display = 'none';
  const dp = document.getElementById('drawer-dependency-add-panel'); if (dp) dp.style.display = 'none';

  document.getElementById('drawer-task-title').value = task.title || '';
  document.getElementById('drawer-task-desc').value = task.description || '';
  const statusEl = document.getElementById('drawer-task-status');
  if (statusEl) {
    statusEl.value = task.status || 'todo';
    statusEl.onchange = () => {
      const val = statusEl.value;
      if (editingTask) editingTask.status = val;
      updateDrawerDoneBtn();
      const rockTrack = document.getElementById('drawer-rock-track-status');
      if (rockTrack) {
        rockTrack.value = val === 'done' ? 'complete' : (val === 'todo' || val === 'backlog' ? 'off_track' : 'on_track');
      }
    };
  }
  document.getElementById('drawer-task-priority').value = task.priority || 'low';
  document.getElementById('drawer-task-start').value = task.start_date || '';
  document.getElementById('drawer-task-due').value = task.due_date || '';
  document.getElementById('drawer-task-swimlane').value = task.swimlane || 'ERP Rollout & Digitalization';

  currentTaskColor = task.color || '#3b82f6';
  currentTaskColorMode = task.color_mode || 'tint';
  currentTaskDocId = task.doc_id || '';

  const colorModeSelect = document.getElementById('drawer-task-color-mode');
  if (colorModeSelect) colorModeSelect.value = currentTaskColorMode;

  const badgeSwimlane = document.getElementById('drawer-swimlane-badge');
  if (badgeSwimlane) badgeSwimlane.innerText = task.swimlane || 'ERP Rollout & Digitalization';

  const badgeId = document.getElementById('drawer-task-id-badge');
  if (badgeId) badgeId.innerText = `TASK #${task.id ? task.id.substring(0, 6) : 'NEW'}`;

  const assigneeSelect = document.getElementById('drawer-task-assignee-select');
  if (assigneeSelect && task.assignee_name) {
    if (!Array.from(assigneeSelect.options).some(opt => opt.value === task.assignee_name)) {
      const opt = document.createElement('option');
      opt.value = task.assignee_name;
      opt.textContent = `${task.assignee_name} (Team Member)`;
      assigneeSelect.appendChild(opt);
    }
    assigneeSelect.value = task.assignee_name;
  }

  const estimateEl = document.getElementById('drawer-task-estimate');
  if (estimateEl) estimateEl.value = task.estimate_hours || '';

  try {
    currentSubtasks = typeof task.subtasks === 'string' ? JSON.parse(task.subtasks) : (task.subtasks || []);
  } catch (e) { currentSubtasks = []; }

  try {
    currentTags = typeof task.tags === 'string' ? JSON.parse(task.tags) : (task.tags || []);
  } catch (e) { currentTags = []; }

  try {
    currentTaskDependencies = typeof task.depends_on === 'string' ? JSON.parse(task.depends_on) : (task.depends_on || []);
  } catch (e) { currentTaskDependencies = []; }

  try {
    currentTaskAttachments = typeof task.attachments === 'string' ? JSON.parse(task.attachments) : (task.attachments || []);
  } catch (e) { currentTaskAttachments = []; }

  renderDrawerColorSwatches();
  renderDrawerDocSelector();
  renderDrawerDependencies();
  renderDrawerSubtasks();
  renderDrawerTags();
  renderDrawerAttachments();
  renderDrawerRockConfig();
  updateDrawerDoneBtn();

  switchDrawerTab('activity');
  document.getElementById('task-drawer-overlay')?.classList.add('active');
}

function renderDrawerRockConfig() {
  const isRock = (editingTask?.id && editingTask.id.startsWith('tsk_rock_')) ||
                 (currentTags && currentTags.some(t => typeof t === 'string' && (t.toLowerCase() === 'rock' || t.toLowerCase() === 'eos-rock' || t.toLowerCase().includes('rock'))));

  const rockCard = document.getElementById('drawer-rock-config-card');
  const toggleBtn = document.getElementById('drawer-btn-mark-as-rock');
  const toggleIcon = document.getElementById('drawer-rock-toggle-icon');
  const toggleText = document.getElementById('drawer-rock-toggle-text');
  const subtasksTitleSpan = document.getElementById('drawer-subtasks-heading') || document.querySelector('#drawer-section-details .drawer-field-group label.drawer-label');

  if (toggleBtn) {
    if (isRock) {
      toggleBtn.style.background = 'rgba(232, 93, 42, 0.2)';
      toggleBtn.style.borderColor = 'rgba(232, 93, 42, 0.5)';
      toggleBtn.style.color = '#E85D2A';
      if (toggleText) toggleText.innerText = 'Rock Active';
    } else {
      toggleBtn.style.background = '';
      toggleBtn.style.borderColor = '';
      toggleBtn.style.color = '';
      if (toggleText) toggleText.innerText = 'Mark as Rock';
    }
  }

  if (rockCard) {
    rockCard.style.display = isRock ? 'flex' : 'none';
  }

  if (isRock) {
    const rockId = editingTask?.id ? (editingTask.id.startsWith('tsk_rock_') ? editingTask.id.replace('tsk_rock_', '') : editingTask.id) : null;
    const rock = (window.rocksState?.data?.rocks || []).find(r => r.id === rockId || r.id === editingTask?.id);

    const typeSelect = document.getElementById('drawer-rock-type');
    if (typeSelect) {
      if (rock?.type) {
        typeSelect.value = rock.type;
      } else if (currentTags.some(t => typeof t === 'string' && t.toLowerCase().includes('individual'))) {
        typeSelect.value = 'individual';
      } else {
        typeSelect.value = 'company';
      }
    }

    const trackStatusSelect = document.getElementById('drawer-rock-track-status');
    if (trackStatusSelect) {
      if (rock?.status) {
        trackStatusSelect.value = rock.status;
      } else {
        trackStatusSelect.value = editingTask.status === 'done' ? 'complete' : (editingTask.status === 'todo' ? 'off_track' : 'on_track');
      }
    }

    const quarterSelect = document.getElementById('drawer-rock-quarter');
    if (quarterSelect) {
      quarterSelect.value = rock?.quarter || window.rocksState?.currentQuarter || 'Q1 2026';
    }

    const teamSelect = document.getElementById('drawer-rock-team');
    if (teamSelect) {
      teamSelect.value = rock?.teamId || window.rocksState?.teamId || 'leadership';
    }

    if (subtasksTitleSpan && subtasksTitleSpan.innerText.includes('Subtasks')) {
      subtasksTitleSpan.innerText = 'Milestones & Timeline Progress (EOS Traction)';
    }
  } else {
    if (subtasksTitleSpan && subtasksTitleSpan.innerText.includes('Milestones')) {
      subtasksTitleSpan.innerText = 'Subtasks & Timeline Hierarchy';
    }
  }
}

window.drawerToggleRockTag = () => {
  if (!editingTask) return;
  const isRock = currentTags.some(t => typeof t === 'string' && (t.toLowerCase() === 'rock' || t.toLowerCase() === 'eos-rock' || t.toLowerCase().includes('rock')));
  if (isRock) {
    currentTags = currentTags.filter(t => typeof t === 'string' && !t.toLowerCase().includes('rock'));
    showToast('Rock configuration removed from task', 'info');
  } else {
    if (!currentTags.includes('Rock')) currentTags.push('Rock');
    const type = document.getElementById('drawer-rock-type')?.value || 'company';
    const scopeTag = type === 'company' ? 'Company rock' : 'Individual rock';
    if (!currentTags.includes(scopeTag)) currentTags.push(scopeTag);
    const quarter = document.getElementById('drawer-rock-quarter')?.value || 'Q1 2026';
    if (!currentTags.includes(quarter)) currentTags.push(quarter);
    currentTaskColor = '#E85D2A';
    const swimlaneSelect = document.getElementById('drawer-task-swimlane');
    if (swimlaneSelect && (!swimlaneSelect.value || swimlaneSelect.value === 'Core Engine & Isolates' || swimlaneSelect.value === 'ERP Rollout & Digitalization')) {
      if (!Array.from(swimlaneSelect.options).some(o => o.value === 'Quarterly Rocks')) {
        const opt = document.createElement('option');
        opt.value = 'Quarterly Rocks';
        opt.textContent = 'Quarterly Rocks';
        swimlaneSelect.appendChild(opt);
      }
      swimlaneSelect.value = 'Quarterly Rocks';
    }
    showToast('Task marked as EOS Quarterly Rock! 🪨', 'success');
  }
  renderDrawerTags();
  renderDrawerRockConfig();
};

window.onDrawerRockStatusChange = (val) => {
  const statusSelect = document.getElementById('drawer-task-status');
  if (!statusSelect) return;
  if (val === 'complete') statusSelect.value = 'done';
  else if (val === 'off_track') statusSelect.value = 'todo';
  else statusSelect.value = 'in_progress';
  if (editingTask) editingTask.status = statusSelect.value;
  updateDrawerDoneBtn();
};

window.onDrawerRockPropertyChange = () => {
  const type = document.getElementById('drawer-rock-type')?.value || 'company';
  currentTags = currentTags.filter(t => t !== 'Company rock' && t !== 'Individual rock');
  currentTags.push(type === 'company' ? 'Company rock' : 'Individual rock');
  renderDrawerTags();
};

window.drawerDropRockToIssues = () => {
  if (!editingTask) return;
  const rockId = editingTask.id.startsWith('tsk_rock_') ? editingTask.id.replace('tsk_rock_', '') : editingTask.id;
  if (typeof window.openDropToIssuesModal === 'function') {
    window.openDropToIssuesModal(rockId);
  } else {
    showToast(`Dropped "${editingTask.title}" to Issues List`, 'info');
  }
};

function updateDrawerDoneBtn() {
  const btn = document.getElementById('drawer-btn-toggle-done');
  const label = document.getElementById('drawer-done-label');
  if (!btn || !label || !editingTask) return;
  const isDone = editingTask.status === 'done';
  label.innerText = isDone ? 'Completed' : 'Mark Done';
  if (isDone) {
    btn.style.background = 'rgba(16,185,129,0.22)';
    btn.style.borderColor = '#10b981';
    btn.style.color = '#10b981';
  } else {
    btn.style.background = 'rgba(16,185,129,0.08)';
    btn.style.borderColor = 'rgba(16,185,129,0.3)';
    btn.style.color = '#10b981';
  }
}

window.drawerToggleTaskDone = async () => {
  if (!editingTask) return;
  const isDone = editingTask.status === 'done';
  const newStatus = isDone ? 'todo' : 'done';
  editingTask.status = newStatus;
  
  const statusSelect = document.getElementById('drawer-task-status');
  if (statusSelect) statusSelect.value = newStatus;

  const rockTrackSelect = document.getElementById('drawer-rock-track-status');
  if (rockTrackSelect) rockTrackSelect.value = isDone ? 'off_track' : 'complete';
  
  updateDrawerDoneBtn();
  applyFiltersAndRender();
  await updateTaskStatus(editingTask.id, newStatus);
  showToast(isDone ? `Reopened: "${editingTask.title}"` : `Completed: "${editingTask.title}"`, 'success');
};

window.toggleDrawerColorChooser = (e) => {
  if (e) e.stopPropagation();
  const pop = document.getElementById('drawer-color-chooser-popover');
  if (!pop) return;
  pop.style.display = pop.style.display === 'none' ? 'block' : 'none';
};

function renderDrawerColorSwatches() {
  const indicator = document.getElementById('drawer-color-indicator');
  if (indicator) {
    indicator.style.backgroundColor = currentTaskColor || '#3b82f6';
    indicator.title = `Color accent: ${currentTaskColor || '#3b82f6'} (click to change)`;
  }
  const container = document.getElementById('drawer-task-color-swatches');
  if (!container) return;
  container.innerHTML = TASK_COLORS.map(c => `
    <span class="task-color-dot ${c === currentTaskColor ? 'active' : ''}" style="background:${c};" onclick="setTaskDrawerColor('${c}')" title="${c}">
      ${c === currentTaskColor ? '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>' : ''}
    </span>
  `).join('');
}

window.setTaskDrawerColor = (color) => {
  currentTaskColor = color;
  renderDrawerColorSwatches();
  const pop = document.getElementById('drawer-color-chooser-popover');
  if (pop) pop.style.display = 'none';
};

window.onTaskColorModeChange = (mode) => {
  currentTaskColorMode = mode;
};

window.toggleLinkDocDropdown = (e) => {
  if (e) e.stopPropagation();
  const pop = document.getElementById('drawer-link-doc-popover');
  if (!pop) return;
  pop.style.display = pop.style.display === 'none' ? 'block' : 'none';
};

function renderDrawerDocSelector() {
  const select = document.getElementById('drawer-task-doc-select');
  const container = document.getElementById('drawer-linked-doc-container');
  const titleSpan = document.getElementById('drawer-linked-doc-title-text');

  if (select) {
    select.innerHTML = '<option value="">No Document</option>' + (activeLoadedDocs || []).map(d => `
      <option value="${d.id}" ${d.id === currentTaskDocId ? 'selected' : ''}>Doc: ${escapeHtml(d.title)}</option>
    `).join('');
    if (currentTaskDocId) select.value = currentTaskDocId;
  }

  if (currentTaskDocId) {
    const doc = (activeLoadedDocs || []).find(d => d.id === currentTaskDocId);
    const docTitle = doc ? doc.title : 'Attached Document';
    if (titleSpan) titleSpan.innerText = docTitle;
    if (container) container.style.display = 'flex';
  } else {
    if (container) container.style.display = 'none';
  }
}

window.onTaskLinkedDocChange = (docId) => {
  currentTaskDocId = docId;
  renderDrawerDocSelector();
  const pop = document.getElementById('drawer-link-doc-popover');
  if (pop) pop.style.display = 'none';
  showToast(docId ? 'Document linked to task' : 'Document unlinked', 'info');
};

window.unlinkTaskDocFromDrawer = () => {
  currentTaskDocId = '';
  const select = document.getElementById('drawer-task-doc-select');
  if (select) select.value = '';
  renderDrawerDocSelector();
  showToast('Document unlinked', 'info');
};

window.openLinkedDocFromDrawer = () => {
  if (!currentTaskDocId) return;
  if (typeof closeTaskDrawer === 'function') closeTaskDrawer();
  if (typeof window.openDocById === 'function') window.openDocById(currentTaskDocId);
};

window.toggleAddDependencyPicker = () => {
  const panel = document.getElementById('drawer-dependency-add-panel');
  if (!panel) return;
  panel.style.display = panel.style.display === 'none' ? 'block' : 'none';
  const select = document.getElementById('drawer-add-dependency-select');
  if (select && panel.style.display === 'block') select.focus();
};

function renderDrawerDependencies() {
  const list = document.getElementById('drawer-dependencies-list');
  const select = document.getElementById('drawer-add-dependency-select');
  if (!list || !select) return;

  const deps = window.normalizeTaskDependencies(currentTaskDependencies);

  if (deps.length === 0) {
    list.innerHTML = `
      <div class="dependency-empty-state">
        <button type="button" class="btn-subtle-dep-add" onclick="window.toggleAddDependencyPicker()">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="16"></line><line x1="8" y1="12" x2="16" y2="12"></line></svg>
          <span>Add prerequisite or blocker...</span>
        </button>
      </div>
    `;
  } else {
    list.innerHTML = deps.map((dep, idx) => {
      const depTask = (allLoadedTasks || []).find(t => t.id === dep.taskId);
      const title = depTask ? depTask.title : dep.taskId;
      const isHard = dep.strictness === 'hard';
      const status = depTask ? (depTask.status || 'todo') : '';
      const bg = isHard ? 'rgba(245,158,11,0.12)' : 'rgba(56,189,248,0.12)';
      const border = isHard ? 'rgba(245,158,11,0.4)' : 'rgba(56,189,248,0.4)';
      const color = isHard ? 'var(--brand-amber)' : 'var(--accent-sky)';

      return `
        <span class="tag-badge-removable dep-chip-badge" style="background:${bg}; color:${color}; border:1px solid ${border};" onclick="openTaskDrawerById('${dep.taskId}')" title="Prerequisite: ${escapeHtml(title)} (click to view)">
          <span style="font-weight:700; font-size:10px;">${isHard ? '⛔ Blocked by' : '🔗 Depends on'}</span>
          <span class="dep-chip-title">${escapeHtml(title)}</span>
          ${status ? `<span class="dep-chip-status">${status}</span>` : ''}
          <span class="tag-remove-x" onclick="event.stopPropagation(); removeDependency(${idx})" title="Remove dependency">×</span>
        </span>
      `;
    }).join('');
  }

  const currentDepTaskIds = deps.map(d => d.taskId);
  const availableTasks = (allLoadedTasks || []).filter(t => editingTask && t.id !== editingTask.id && !currentDepTaskIds.includes(t.id));
  select.innerHTML = '<option value="">Select prerequisite task...</option>' + availableTasks.map(t => `
    <option value="${t.id}">[${(t.priority || 'MED').toUpperCase()}] ${escapeHtml(t.title)}</option>
  `).join('');
}

window.addDependencyFromDrawer = () => {
  const select = document.getElementById('drawer-add-dependency-select');
  const typeSelect = document.getElementById('drawer-dep-type-select');
  const strictnessSelect = document.getElementById('drawer-dep-strictness-select');
  const lagInput = document.getElementById('drawer-dep-lag-input');

  const depId = select ? select.value : '';
  const type = typeSelect ? typeSelect.value : 'FS';
  const strictness = strictnessSelect ? strictnessSelect.value : 'hard';
  const lag = Number(lagInput?.value) || 0;

  if (!depId) return;

  let deps = window.normalizeTaskDependencies(currentTaskDependencies);
  if (!deps.some(d => d.taskId === depId)) {
    deps.push({ taskId: depId, type, strictness, lag });
    currentTaskDependencies = deps;
    if (editingTask) {
      const serialized = JSON.stringify(deps);
      editingTask.depends_on = serialized;
      const inAll = (allLoadedTasks || []).find(t => t.id === editingTask.id);
      if (inAll) inAll.depends_on = serialized;
      const inAct = (activeTasks || []).find(t => t.id === editingTask.id);
      if (inAct) inAct.depends_on = serialized;
      saveCachedTasks(true);
      applyFiltersAndRender();
      fetch(`/api/workspaces/${activeWorkspaceId}/tasks/${editingTask.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ depends_on: serialized }),
      }).catch(() => {});
    }
    renderDrawerDependencies();
    showToast(`Linked ${type} (${strictness}, ${lag >= 0 ? '+' : ''}${lag}d) dependency`, 'info');
    const panel = document.getElementById('drawer-dependency-add-panel');
    if (panel) panel.style.display = 'none';
  }
};

window.removeDependency = (idx) => {
  let deps = window.normalizeTaskDependencies(currentTaskDependencies);
  deps.splice(idx, 1);
  currentTaskDependencies = deps;
  if (editingTask) {
    const serialized = JSON.stringify(deps);
    editingTask.depends_on = serialized;
    const inAll = (allLoadedTasks || []).find(t => t.id === editingTask.id);
    if (inAll) inAll.depends_on = serialized;
    const inAct = (activeTasks || []).find(t => t.id === editingTask.id);
    if (inAct) inAct.depends_on = serialized;
    saveCachedTasks(true);
    applyFiltersAndRender();
    fetch(`/api/workspaces/${activeWorkspaceId}/tasks/${editingTask.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ depends_on: serialized }),
    }).catch(() => {});
  }
  renderDrawerDependencies();
};

function renderDrawerSubtasks() {
  const container = document.getElementById('drawer-subtasks-list');
  if (!container) return;
  container.innerHTML = '';

  const completed = currentSubtasks.filter(s => s.done).length;
  const total = currentSubtasks.length;
  const pct = total ? Math.round((completed / total) * 100) : 0;
  const progText = document.getElementById('drawer-subtasks-progress-text');
  const progFill = document.getElementById('drawer-subtasks-progress-fill');
  if (progText) progText.innerText = `${completed}/${total} (${pct}%)`;
  if (progFill) {
    progFill.style.width = `${pct}%`;
    progFill.classList.toggle('all-done', pct === 100 && total > 0);
  }

  currentSubtasks.forEach((st, idx) => {
    const row = document.createElement('div');
    row.className = 'subtask-row';
    row.innerHTML = `
      <div style="display:flex; align-items:center; gap:8px; flex:1; min-width:0;">
        <input type="checkbox" aria-label="Mark ${escapeHtml(st.title)} as done" ${st.done ? 'checked' : ''} onchange="toggleSubtask(${idx}, this.checked)">
        <span class="subtask-label ${st.done ? 'done' : ''}" id="subtask-title-${idx}" title="Double-click to rename" ondblclick="window.editSubtaskTitleInline(${idx})">${escapeHtml(st.title)}</span>
      </div>
      <div style="display:flex; align-items:center; gap:6px;">
        <label style="font-size:10px; color:var(--text-muted); cursor:pointer;">
          <input type="checkbox" ${st.show_on_timeline !== false ? 'checked' : ''} onchange="toggleSubtaskTimeline(${idx}, this.checked)"> Timeline
        </label>
        <button class="subtask-del-btn" onclick="removeSubtask(${idx})" title="Delete subtask">×</button>
      </div>
    `;
    container.appendChild(row);
  });
}

window.editSubtaskTitleInline = (idx) => {
  const label = document.getElementById(`subtask-title-${idx}`);
  if (!label || !currentSubtasks[idx]) return;
  const oldTitle = currentSubtasks[idx].title;
  const input = document.createElement('input');
  input.type = 'text';
  input.value = oldTitle;
  input.className = 'add-subtask-input';
  input.setAttribute('aria-label', 'Subtask title');
  input.dataset.dialogInlineEdit = '';
  input.style.padding = '2px 6px';
  input.style.fontSize = '12.5px';
  input.style.margin = '0';
  input.style.flex = '1';

  const finishEdit = () => {
    const newTitle = input.value.trim();
    if (newTitle && newTitle !== oldTitle) {
      currentSubtasks[idx].title = newTitle;
    }
    renderDrawerSubtasks();
  };

  input.onblur = finishEdit;
  input.onkeydown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      finishEdit();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      input.onblur = null;
      renderDrawerSubtasks();
    }
  };

  label.replaceWith(input);
  input.focus();
  input.select();
};

function renderDrawerTags() {
  const container = document.getElementById('drawer-tags-list');
  if (!container) return;
  container.innerHTML = '';

  const isSystemEosTag = (tag) => {
    if (typeof tag !== 'string') return false;
    const lower = tag.trim().toLowerCase();
    return lower === 'rock' || lower === 'eos-rock' || lower === 'company rock' || lower === 'individual rock' || lower === 'company-rock' || lower === 'individual-rock' || /^q[1-4]\s*20\d\d$/i.test(lower);
  };

  const isRock = (editingTask?.id && editingTask.id.startsWith('tsk_rock_')) ||
                 (currentTags && currentTags.some(t => typeof t === 'string' && (t.toLowerCase() === 'rock' || t.toLowerCase() === 'eos-rock')));

  currentTags.forEach((t, idx) => {
    if (isRock && isSystemEosTag(t)) return;
    const meta = window.getTagMeta(t);
    const badge = document.createElement('span');
    badge.className = 'tag-badge-removable';
    badge.style.background = `${meta.color}20`;
    badge.style.color = meta.color;
    badge.style.border = `1px solid ${meta.color}45`;
    badge.innerHTML = `
      <span>${meta.label}</span>
      <span class="tag-remove-x" onclick="removeTag(${idx})">×</span>
    `;
    container.appendChild(badge);
  });

  const input = document.createElement('input');
  input.id = 'new-tag-input';
  input.setAttribute('aria-label', 'New task tag');
  input.className = 'tag-add-input';
  input.placeholder = '+ Tag (Enter)';
  input.onkeydown = (e) => addTagFromInput(e);
  container.appendChild(input);
}

function renderDrawerAttachments() {
  const container = document.getElementById('drawer-attachments-gallery');
  const section = document.getElementById('drawer-attachments-section');
  if (!container) return;
  container.innerHTML = '';

  if (!currentTaskAttachments || currentTaskAttachments.length === 0) {
    if (section) section.style.display = 'none';
    return;
  }

  if (section) section.style.display = 'flex';

  currentTaskAttachments.forEach((att, idx) => {
    const thumb = document.createElement('div');
    thumb.className = 'task-attachment-thumb';
    thumb.innerHTML = `
      <img src="${att.url}" class="task-attachment-img" title="${escapeHtml(att.name || 'Attachment')}" onclick="window.open('${att.url}', '_blank')">
      <button class="task-attachment-del" onclick="event.stopPropagation(); removeTaskAttachment(${idx})" title="Remove attachment">×</button>
    `;
    container.appendChild(thumb);
  });
}

function initDrawerDragAndDrop() {
  const drawer = document.getElementById('task-drawer-card');
  const overlay = document.getElementById('drawer-drag-overlay');
  if (!drawer) return;

  let dragCounter = 0;

  drawer.addEventListener('dragenter', (e) => {
    e.preventDefault();
    dragCounter++;
    if (overlay) overlay.style.display = 'flex';
  });

  drawer.addEventListener('dragover', (e) => {
    e.preventDefault();
  });

  drawer.addEventListener('dragleave', (e) => {
    e.preventDefault();
    dragCounter--;
    if (dragCounter <= 0) {
      dragCounter = 0;
      if (overlay) overlay.style.display = 'none';
    }
  });

  drawer.addEventListener('drop', (e) => {
    e.preventDefault();
    dragCounter = 0;
    if (overlay) overlay.style.display = 'none';

    const files = e.dataTransfer?.files;
    if (!files || files.length === 0) return;

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      if (file.type.startsWith('image/')) {
        const reader = new FileReader();
        reader.onload = (event) => {
          const dataUrl = event.target?.result;
          if (dataUrl) {
            currentTaskAttachments.push({ id: `att_${Date.now()}_${i}`, name: file.name, url: dataUrl });
            renderDrawerAttachments();
            showToast(`Attached "${file.name}"`, 'success');
          }
        };
        reader.readAsDataURL(file);
      }
    }
  });
}

function initGlobalDrawerPopoverDismissal() {
  window.addEventListener('click', (e) => {
    const colorPop = document.getElementById('drawer-color-chooser-popover');
    if (colorPop && colorPop.style.display !== 'none' && !colorPop.contains(e.target) && !e.target.closest('#drawer-color-indicator')) {
      colorPop.style.display = 'none';
    }

    const timerPop = document.getElementById('drawer-timer-popover');
    if (timerPop && timerPop.style.display !== 'none' && !timerPop.contains(e.target) && !e.target.closest('#drawer-btn-timer-trigger')) {
      timerPop.style.display = 'none';
    }

    const timerCtx = document.getElementById('drawer-timer-context-menu');
    if (timerCtx && timerCtx.style.display !== 'none' && !timerCtx.contains(e.target) && !e.target.closest('#drawer-btn-timer-trigger')) {
      timerCtx.style.display = 'none';
    }

    const docPop = document.getElementById('drawer-link-doc-popover');
    if (docPop && docPop.style.display !== 'none' && !docPop.contains(e.target) && !e.target.closest('#drawer-btn-link-doc-trigger')) {
      docPop.style.display = 'none';
    }
  });
}

// 9. UNIVERSAL TAG DICTIONARY MODAL ENGINE
window.openTagManagerModal = () => {
  renderTagManagerList();
  renderTagManagerColorPicker();
  const modal = document.getElementById('tag-manager-modal-overlay');
  if (modal) modal.style.display = 'flex';
};

window.closeTagManagerModal = () => {
  const modal = document.getElementById('tag-manager-modal-overlay');
  if (modal) modal.style.display = 'none';
  renderKanban();
  renderList();
  renderDocsCatalog();
};

let selectedNewTagColor = '#3b82f6';
function renderTagManagerColorPicker() {
  const container = document.getElementById('new-dict-tag-colors');
  if (!container) return;
  const colors = ['#3b82f6', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6', '#ef4444', '#06b6d4', '#14b8a6', '#64748b'];
  container.innerHTML = colors.map(c => `
    <span class="dict-color-picker-dot ${c === selectedNewTagColor ? 'active' : ''}" style="background:${c};" onclick="selectNewDictTagColor('${c}')"></span>
  `).join('');
}

window.selectNewDictTagColor = (color) => {
  selectedNewTagColor = color;
  renderTagManagerColorPicker();
};

function renderTagManagerList() {
  const container = document.getElementById('tag-manager-list');
  if (!container) return;
  container.innerHTML = tagDictionary.map((t) => {
    const taskCount = (allLoadedTasks || []).filter(task => {
      let taskTags = [];
      try { taskTags = typeof task.tags === 'string' ? JSON.parse(task.tags) : (task.tags || []); } catch (err) {}
      return taskTags.includes(t.label) || task.swimlane === t.label;
    }).length;

    const escapedTagId = t.id.replace(/'/g, "\\'");

    return `
      <div class="tag-dict-item" style="display:flex; align-items:center; gap:8px; padding:6px 10px; background:var(--bg-surface-elevated); border:1px solid var(--border-subtle); border-radius:var(--radius-md); margin-bottom:6px;">
        <div style="width:14px; height:14px; border-radius:50%; background:${t.color}; cursor:pointer; flex-shrink:0; border:2px solid var(--bg-surface);" onclick="window.cycleTagColor('${escapedTagId}')" title="Click to change color"></div>
        <input type="text" class="tag-inline-rename-input" value="${t.label}" onchange="window.updateTagLabel('${escapedTagId}', this.value)" style="flex:1; min-width:120px; font-weight:600; font-size:12px;" title="Edit tag name inline">
        <select aria-label="Tag category" onchange="window.updateTagCategory('${escapedTagId}', this.value)" class="workspace-select-btn" style="padding:2px 6px; font-size:11px; max-width:130px;" title="Change category">
          ${categoryDictionary.map(c => `<option value="${c.id}" ${((t.category === 'project' || !t.category) ? 'initiative' : t.category) === c.id ? 'selected' : ''}>${c.label}</option>`).join('')}
        </select>
        <span style="font-size:10px; color:var(--text-muted); padding:2px 6px; border-radius:10px; background:var(--bg-surface); white-space:nowrap;">${taskCount} tasks</span>
        <button class="btn-icon-subtle danger" onclick="window.deleteTagDictionaryItem('${escapedTagId}')" style="width:24px; height:24px; padding:0; font-size:12px; font-weight:700; border-radius:4px;" title="Delete Tag">✕</button>
      </div>
    `;
  }).join('');
}

window.cycleTagColor = (tagId) => {
  const tag = tagDictionary.find(t => t.id === tagId);
  if (!tag) return;
  const colors = ['#3b82f6', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6', '#ef4444', '#06b6d4', '#14b8a6', '#64748b'];
  const curIdx = colors.indexOf(tag.color);
  const nextColor = colors[(curIdx + 1) % colors.length];
  window.updateTagColor(tagId, nextColor);
};

window.addNewTagFromModal = () => {
  const input = document.getElementById('new-dict-tag-label');
  const label = input ? input.value.trim() : '';
  if (!label) return;
  const id = `tag_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
  tagDictionary.push({ id, label, color: selectedNewTagColor, category: 'initiative', lead_role: 'Lead Architect', lead_user: currentUserName || 'Vlad' });
  saveTagDictionary();
  if (input) input.value = '';
  renderTagManagerList();
  if (window.renderTopologyCatalog) window.renderTopologyCatalog();
  applyFiltersAndRender();
  showToast(`Created tag "${label}"`, 'success');
};

window.updateTagLabel = async (tagId, newLabel) => {
  const clean = (newLabel || '').trim();
  if (!clean) return;
  const tag = tagDictionary.find(t => t.id === tagId);
  if (!tag || tag.label === clean) return;
  
  const oldLabel = tag.label;
  tag.label = clean;
  saveTagDictionary();

  // Cascade to tasks in memory and D1
  let changedTasks = 0;
  for (const task of allLoadedTasks) {
    let taskTags = [];
    try { taskTags = typeof task.tags === 'string' ? JSON.parse(task.tags) : (task.tags || []); } catch(e) {}
    let updated = false;
    const newTags = taskTags.map(t => {
      if (t === oldLabel) { updated = true; return clean; }
      return t;
    });
    let newSwimlane = task.swimlane;
    if (task.swimlane === oldLabel) {
      newSwimlane = clean;
      updated = true;
    }
    if (updated) {
      task.tags = JSON.stringify(newTags);
      task.swimlane = newSwimlane;
      changedTasks++;
      try {
        await fetch(`/api/workspaces/${activeWorkspaceId}/tasks/${task.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tags: task.tags, swimlane: task.swimlane })
        });
      } catch(e) {}
    }
  }

  // Update customSwimlanes if present
  const swIdx = customSwimlanes.indexOf(oldLabel);
  if (swIdx >= 0) {
    customSwimlanes[swIdx] = clean;
    localStorage.setItem('pmtool_custom_swimlanes', JSON.stringify(customSwimlanes));
  }

  applyFiltersAndRender();
  if (window.renderTopologyCatalog) window.renderTopologyCatalog();
  if (window.renderTagManagerList) window.renderTagManagerList();
  showToast(`Tag renamed to "${clean}" (${changedTasks} tasks updated)`, 'success');
};

window.updateTagCategory = (tagId, categoryId) => {
  const tag = tagDictionary.find(t => t.id === tagId);
  if (tag) {
    tag.category = categoryId;
    saveTagDictionary();
    applyFiltersAndRender();
    if (window.renderTopologyCatalog) window.renderTopologyCatalog();
    if (window.renderTagManagerList) window.renderTagManagerList();
    showToast(`Category updated for "${tag.label}"`, 'info');
  }
};

window.updateTagRole = (tagId, role) => {
  const tag = tagDictionary.find(t => t.id === tagId);
  if (tag) {
    tag.lead_role = role;
    saveTagDictionary();
    applyFiltersAndRender();
    if (window.renderTopologyCatalog) window.renderTopologyCatalog();
    if (window.renderTagManagerList) window.renderTagManagerList();
    showToast(`Role updated for "${tag.label}"`, 'info');
  }
};

window.updateTagColor = (tagId, newColor) => {
  const tag = tagDictionary.find(t => t.id === tagId);
  if (tag) {
    tag.color = newColor;
    saveTagDictionary();
    renderTagManagerList();
    if (window.renderTopologyCatalog) window.renderTopologyCatalog();
    applyFiltersAndRender();
    showToast(`Color updated for "${tag.label}"`, 'info');
  }
};

window.deleteTagDictionaryItem = (tagId) => {
  const tag = tagDictionary.find(t => t.id === tagId);
  tagDictionary = tagDictionary.filter(t => t.id !== tagId);
  saveTagDictionary();
  renderTagManagerList();
  if (window.renderTopologyCatalog) window.renderTopologyCatalog();
  applyFiltersAndRender();
  showToast(`Deleted tag "${tag ? tag.label : tagId}"`, 'info');
};

// 10. AFFiNE DUAL-MODE DOCUMENT & KNOWLEDGE BASE ENGINE
let newDocMode = 'page';
let newDocTemplate = 'blank';
let activeLoadedDocs = [];

const DOC_TEMPLATES = {
  blank: {
    title: 'Untitled Document',
    content: 'Start writing your project specifications, notes, or tasks here...\n\n- [ ] Initial milestone\n- [ ] Architecture review'
  },
  rfc: {
    title: 'Architecture RFC: Cloudflare Edge Optimization',
    content: `## 1. Context & Motivation\nDescribe the technical challenge and business motivation.\n\n## 2. Technical Architecture & Invariants\n- **Cloudflare Workers**: Edge routing and zero-trust identity propagation.\n- **Durable Objects**: In-memory Yjs CRDT real-time rooms.\n- **D1 SQLite**: Serverless relational storage for tasks and workspace records.\n\n## 3. Milestones & Task Deliverables\n- [ ] Design API contracts\n- [ ] Implement Durable Object hibernation\n- [ ] Run end-to-end integration test suite`
  },
  prd: {
    title: 'Product Requirements Document (PRD)',
    content: `## 1. Executive Summary\nClear vision and user value proposition.\n\n## 2. Target Persona & User Stories\n- As a PM, I want a dual-mode document editor that seamlessly switches to whiteboard.\n- As an engineer, I want fast keyboard shortcuts and Gantt timelines.`
  },
  standup: {
    title: 'Sprint Standup & Planning Review',
    content: `## 1. Sprint Objectives\n- [ ] Ship malleable Gantt chart\n- [ ] Upgrade Edgeless Whiteboard to AFFiNE standard\n- [ ] Deploy custom task creation modal\n\n## 2. Key Highlights & Decisions\n- Replaced all browser-native prompts with high-fidelity modals.\n- Added live bi-directional sync between Kanban, Gantt, and Whiteboard.`
  }
};

const DOC_ICONS = ['doc', 'target', 'zap', 'package', 'tree', 'chart', 'shield', 'settings'];
let currentDocIconIdx = 0;

window.cycleDocIcon = () => {
  currentDocIconIdx = (currentDocIconIdx + 1) % DOC_ICONS.length;
  const icon = DOC_ICONS[currentDocIconIdx];
  const iconEl = document.getElementById('doc-emoji-icon');
  if (iconEl) iconEl.innerHTML = window.getLineIcon(icon, 18);
};

window.setDocEditorView = (mode) => {
  const textarea = document.getElementById('doc-editor-textarea');
  const preview = document.getElementById('doc-preview-area');
  const btnSrc = document.getElementById('btn-doc-mode-source');
  const btnPrev = document.getElementById('btn-doc-mode-preview');

  if (mode === 'preview') {
    btnSrc?.classList.remove('active');
    btnPrev?.classList.add('active');
    if (textarea) textarea.style.display = 'none';
    if (preview) {
      preview.classList.add('active');
      preview.style.display = 'block';
      renderMarkdownPreview(textarea?.value || '');
    }
  } else {
    btnSrc?.classList.add('active');
    btnPrev?.classList.remove('active');
    if (textarea) textarea.style.display = 'block';
    if (preview) {
      preview.classList.remove('active');
      preview.style.display = 'none';
    }
  }
};

window.renderMarkdownPreview = (text) => {
  const preview = document.getElementById('doc-preview-area');
  if (!preview) return;

  // First escape raw HTML to prevent stored XSS attacks
  let safeText = escapeHtml(text || '');

  let html = safeText
    .replace(/^### (.*$)/gim, '<h3 style="color:var(--brand-amber); margin:12px 0 6px;">$1</h3>')
    .replace(/^## (.*$)/gim, '<h2 style="color:var(--text-primary); border-bottom:1px solid var(--border-subtle); padding-bottom:4px; margin:16px 0 8px;">$1</h2>')
    .replace(/^# (.*$)/gim, '<h1 style="color:var(--text-primary); margin:20px 0 10px;">$1</h1>')
    .replace(/\*\*(.*)\*\*/gim, '<b>$1</b>')
    .replace(/\*(.*)\*/gim, '<i>$1</i>')
    .replace(/`([^`]+)`/gim, '<code>$1</code>')
    .replace(/^- \[x\] (.*$)/gim, '<div style="display:flex; align-items:center; gap:8px; margin:4px 0;"><input type="checkbox" checked disabled> <span style="text-decoration:line-through; opacity:0.7;">$1</span></div>')
    .replace(/^- \[ \] (.*$)/gim, '<div style="display:flex; align-items:center; gap:8px; margin:4px 0;"><input type="checkbox" disabled> <span>$1</span></div>')
    .replace(/^- (.*$)/gim, '<li style="margin-left:20px; color:var(--text-primary);">$1</li>')
    .replace(/\n\n/gim, '<br/><br/>')
    .replace(/\n/gim, '<br/>');

  preview.innerHTML = html;
};

window.onDocTitleChange = () => {
  const title = document.getElementById('doc-editor-title')?.value || 'Untitled Document';
  const breadcrumb = document.getElementById('doc-breadcrumb-title');
  if (breadcrumb) breadcrumb.innerText = title;
  const doc = activeLoadedDocs.find(d => d.id === currentDocId);
  if (doc) doc.title = title;
};

window.onDocProjectChange = (proj) => {
  const doc = activeLoadedDocs.find(d => d.id === currentDocId);
  if (doc) {
    doc.swimlane = proj;
    showToast(`Assigned document to "${proj || 'General'}"`, 'info');
  }
};

window.openDocTagSelector = () => {
  openTagManagerModal();
};

window.copyCurrentDocReference = () => {
  if (!currentDocId) return;
  const doc = activeLoadedDocs.find(d => d.id === currentDocId);
  const title = doc ? doc.title : 'Document';
  const refText = `[Doc: ${title}](pmtool://doc/${currentDocId})`;
  navigator.clipboard.writeText(refText).catch(() => {});
  showToast(`Copied reference: ${refText}`, 'success');
};

window.copyDocReference = (docId, e) => {
  if (e) e.stopPropagation();
  const doc = activeLoadedDocs.find(d => d.id === docId);
  const title = doc ? doc.title : 'Document';
  const refText = `[Doc: ${title}](pmtool://doc/${docId})`;
  navigator.clipboard.writeText(refText).catch(() => {});
  showToast(`Copied reference: ${refText}`, 'success');
};

window.exportDocAsMarkdown = () => {
  const title = document.getElementById('doc-editor-title')?.value || 'Document';
  const content = document.getElementById('doc-editor-textarea')?.value || '';
  const blob = new Blob([`# ${title}\n\n${content}`], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${title.replace(/[^a-z0-9]/gi, '_')}.md`;
  a.click();
  URL.revokeObjectURL(url);
  showToast(`Exported "${title}.md"`, 'success');
};

window.exportAllDocsPrompt = () => {
  if (!activeLoadedDocs || activeLoadedDocs.length === 0) {
    showToast('No documents found to export', 'info');
    return;
  }
  let compiledMarkdown = `# Workspace Knowledge Base Export\n*Exported on: ${new Date().toLocaleString()}*\n\n---\n\n`;
  activeLoadedDocs.forEach(d => {
    compiledMarkdown += `\n# ${d.title}\n**Mode:** ${d.mode || 'page'} | **Project:** ${d.swimlane || 'General'} | **ID:** \`${d.id}\`\n\n${d.summary ? `> ${d.summary}\n\n` : ''}${d.content || DOC_TEMPLATES[d.template || 'blank']?.content || 'No content'}\n\n---\n`;
  });

  const blob = new Blob([compiledMarkdown], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `PMTool-All-Documents-${activeWorkspaceId}.md`;
  a.click();
  URL.revokeObjectURL(url);
  showToast(`Bulk exported ${activeLoadedDocs.length} documents!`, 'success');
};

window.deleteDoc = (docId, e) => {
  if (e) e.stopPropagation();
  const doc = activeLoadedDocs.find(d => d.id === docId);
  const docTitle = doc ? doc.title : 'Document';
  window.showCustomConfirm({
    title: 'Delete Document',
    desc: `Are you sure you want to permanently delete "${docTitle}"?`,
    confirmText: 'Delete Document',
    danger: true,
    onConfirm: async () => {
      activeLoadedDocs = activeLoadedDocs.filter(d => d.id !== docId);
      try {
        await fetch(`/api/workspaces/${activeWorkspaceId}/docs/${docId}`, { method: 'DELETE' });
      } catch (err) {}
      renderDocsCatalog();
      showToast(`Document "${docTitle}" deleted`, 'info');
    }
  });
};

window.deleteCurrentDoc = () => {
  if (currentDocId) {
    window.deleteDoc(currentDocId);
    switchView('docs');
  }
};

window.selectDocCreateMode = (mode) => {
  newDocMode = mode;
  document.getElementById('doc-mode-pill-page')?.classList.toggle('active', mode === 'page');
  document.getElementById('doc-mode-pill-edgeless')?.classList.toggle('active', mode === 'edgeless');
};

window.selectDocTemplate = (tmplKey) => {
  newDocTemplate = tmplKey;
  ['blank', 'rfc', 'prd', 'standup'].forEach(k => {
    document.getElementById(`tmpl-${k}`)?.classList.toggle('active', k === tmplKey);
  });
  const tmpl = DOC_TEMPLATES[tmplKey];
  const titleInput = document.getElementById('new-doc-title-input');
  if (titleInput && (!titleInput.value || Object.values(DOC_TEMPLATES).some(t => t.title === titleInput.value))) {
    titleInput.value = tmpl.title;
  }
};

window.openCreateDocModal = () => {
  const modal = document.getElementById('create-doc-modal-overlay');
  if (!modal) return;
  const titleInput = document.getElementById('new-doc-title-input');
  if (titleInput) {
    titleInput.value = DOC_TEMPLATES[newDocTemplate].title;
    setTimeout(() => titleInput.focus(), 50);
  }
  modal.classList.add('active');
};

window.closeCreateDocModal = () => {
  document.getElementById('create-doc-modal-overlay')?.classList.remove('active');
};

let createDocPending = false;
window.submitCreateDocModal = async () => {
  if (createDocPending) return;
  const title = document.getElementById('new-doc-title-input')?.value?.trim() || DOC_TEMPLATES[newDocTemplate].title;
  const templateData = DOC_TEMPLATES[newDocTemplate];
  const mode = newDocMode;

  const submit = document.getElementById('create-doc-submit-btn');
  createDocPending = true;
  if (submit) { submit.disabled = true; submit.setAttribute('aria-busy', 'true'); submit.textContent = 'Creating…'; }
  try {
    const res = await fetch(`/api/workspaces/${activeWorkspaceId}/docs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title,
        mode,
        summary: templateData.content.substring(0, 120) + '...',
      }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.doc?.id) throw new Error(data?.error || 'Could not create document. Try again.');
    const createdDocId = data.doc.id;

    closeCreateDocModal();
    showToast(`Document "${title}" created!`, 'success');
    await loadDocs();
    if (!activeLoadedDocs.some(doc => doc.id === createdDocId)) activeLoadedDocs.push(data.doc);

    if (mode === 'edgeless') {
      switchView('board');
    } else {
      openDoc(createdDocId, title, templateData.content);
      document.getElementById('doc-editor-textarea')?.dispatchEvent(new Event('input', { bubbles: true }));
    }
  } catch (error) {
    showToast(error.message || 'Could not create document. Try again.', 'error');
  } finally {
    createDocPending = false;
    if (submit) { submit.disabled = false; submit.removeAttribute('aria-busy'); submit.textContent = 'Create Document'; }
  }
};

window.openDocById = (docId) => {
  if (!docId) return;
  if (typeof closeTaskDrawer === 'function') closeTaskDrawer();
  const doc = (activeLoadedDocs || []).find(d => d.id === docId);
  if (doc) {
    openDoc(doc.id, doc.title, doc.content || DOC_TEMPLATES[doc.template || 'blank']?.content || 'Document content...');
  } else {
    fetch(`/api/workspaces/${activeWorkspaceId}/docs/${encodeURIComponent(docId)}`)
      .then(res => res.ok ? res.json() : null)
      .then(data => {
        if (data?.doc) {
          openDoc(data.doc.id, data.doc.title, data.doc.content || 'Document content...');
        } else {
          showToast('Document not found', 'info');
        }
      })
      .catch(() => showToast('Document not found', 'info'));
  }
};
window.openDocumentById = window.openDocById;

window.openDoc = (docId, title = 'Document', content = null) => {
  // Flush unsaved edits of the previous doc before its text leaves the editor
  if (typeof docDirtyDocId !== 'undefined' && docDirtyDocId && docDirtyDocId !== docId) {
    flushDocSave();
  }
  currentDocId = docId;
  const titleField = document.getElementById('doc-editor-title');
  const area = document.getElementById('doc-editor-textarea');
  const breadcrumb = document.getElementById('doc-breadcrumb-title');
  const projSelect = document.getElementById('doc-project-select');

  if (titleField) titleField.value = title;
  if (breadcrumb) breadcrumb.innerText = title;
  if (area && content !== null) {
    area.value = content;
    updateDocWordCount();
    if (typeof setDocSaveStatus === 'function') setDocSaveStatus('saved');
  }

  const doc = activeLoadedDocs.find(d => d.id === docId);
  if (projSelect && doc) {
    projSelect.value = doc.swimlane || '';
  }

  switchView('page');

  // The docs catalog carries metadata only; the body lives in the sync
  // store. Without this refill, a doc reopened after reload shows template
  // text instead of what the user actually wrote.
  if (!doc || !doc.content) {
    hydrateOpenDocContent(docId, content);
  }
};

async function hydrateOpenDocContent(docId, openedWith) {
  try {
    const res = await fetch(`/api/workspaces/${activeWorkspaceId}/docs/${encodeURIComponent(docId)}`);
    if (!res.ok) return;
    const data = await res.json();
    const body = data.doc?.content;
    if (typeof body !== 'string' || !body) return;
    const local = (typeof activeLoadedDocs !== 'undefined' ? activeLoadedDocs : []).find(d => d.id === docId);
    if (local) local.content = body;
    // Fill the editor only if this doc is still open and the user has not
    // typed anything different meanwhile.
    if (currentDocId !== docId) return;
    const area = document.getElementById('doc-editor-textarea');
    if (area && (area.value === openedWith || area.value === '' || area.value == null)) {
      area.value = body;
      if (typeof updateDocWordCount === 'function') updateDocWordCount();
      if (typeof setDocSaveStatus === 'function') setDocSaveStatus('saved');
    }
  } catch (e) { /* keep the opened text; autosave guard avoids 404 loops */ }
}

async function loadDocs() {
  try {
    const res = await fetch(`/api/workspaces/${activeWorkspaceId}/docs`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (data.docs && data.docs.length) {
      activeLoadedDocs = data.docs;
    } else {
      // Empty workspace: show the real empty state (with a working
      // "+ New Document" CTA), never phantom docs that 404 on open/save.
      activeLoadedDocs = [];
    }
  } catch (e) {
    // Backend unreachable: keep the last known list instead of inventing
    // docs that do not exist server-side.
    if (typeof showToast === 'function') showToast('Could not load documents — showing cached list', 'error');
  }
  renderDocsCatalog();
  populateDocsFilterTags();
}

function populateDocsFilterTags() {
  const select = document.getElementById('docs-filter-tag');
  if (!select) return;
  select.innerHTML = '<option value="">All Tags</option>' + tagDictionary.map(t => `
    <option value="${t.label}">${t.label}</option>
  `).join('');
}

window.filterDocsCatalog = () => {
  renderDocsCatalog();
};

function renderDocsCatalog() {
  const listEl = document.getElementById('docs-grid-list') || document.getElementById('docs-list-view');
  if (!listEl) return;
  listEl.innerHTML = '';

  const projFilter = document.getElementById('docs-filter-project')?.value || '';
  const tagFilter = document.getElementById('docs-filter-tag')?.value || '';

  const filteredDocs = activeLoadedDocs.filter(d => {
    if (projFilter && d.swimlane !== projFilter) return false;
    if (tagFilter) {
      let tags = [];
      try { tags = typeof d.tags === 'string' ? JSON.parse(d.tags) : (d.tags || []); } catch (e) {}
      if (!tags.some(t => t.toLowerCase() === tagFilter.toLowerCase())) return false;
    }
    return true;
  });

  if (filteredDocs.length === 0) {
    listEl.innerHTML = `
      <div style="grid-column:1/-1; padding:48px 16px; text-align:center; color:var(--text-muted); display:flex; flex-direction:column; align-items:center; gap:8px;">
        <div style="opacity:0.6;">${window.getLineIcon('doc', 32)}</div>
        <div style="font-size:14px; font-weight:600; color:var(--text-primary);">No documents found</div>
        <div style="font-size:12px; color:var(--text-secondary);">Create a new specification, RFC, architecture document, or whiteboard canvas.</div>
        <button type="button" class="btn-primary" onclick="openCreateDocModal()" style="margin-top:8px; font-size:12px; display:inline-flex; align-items:center; gap:4px;">
          <span>+ Create Document</span>
        </button>
      </div>
    `;
    return;
  }

  filteredDocs.forEach(d => {
    let tags = [];
    try { tags = typeof d.tags === 'string' ? JSON.parse(d.tags) : (d.tags || []); } catch (e) {}
    const tagsHtml = tags.map(t => {
      const meta = window.getTagMeta(t);
      return `<span class="tag-badge" style="background:${meta.color}20; color:${meta.color}; border:1px solid ${meta.color}45; font-size:10px;">${meta.label}</span>`;
    }).join('');

    const card = document.createElement('div');
    card.className = 'doc-card doc-item-card';
    card.style.background = 'var(--bg-surface-elevated)';
    card.style.border = '1px solid var(--border-default)';
    card.style.borderRadius = 'var(--radius-md)';
    card.style.padding = '14px';
    card.style.cursor = 'pointer';
    card.style.display = 'flex';
    card.style.flexDirection = 'column';
    card.style.gap = '8px';
    card.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center;">
        <div style="display:flex; align-items:center; gap:6px;">
          <span style="display:flex; align-items:center; color:var(--brand-amber);">${d.mode === 'edgeless' ? window.getLineIcon('canvas', 18) : window.getLineIcon('doc', 18)}</span>
          <span class="priority-pill priority-low" style="font-size:10px;">${d.mode || 'page'}</span>
        </div>
        <div style="display:flex; align-items:center; gap:4px;">
          <button class="btn-icon-subtle" onclick="window.copyDocReference('${d.id}', event)" title="Copy Reference ID ([Doc](pmtool://...))" style="font-size:12px; padding:2px 6px; display:inline-flex; align-items:center;">${window.getLineIcon('copy', 12)}</button>
          <button class="btn-icon-subtle" onclick="window.deleteDoc('${d.id}', event)" title="Delete Document" style="font-size:12px; padding:2px 6px; color:var(--accent-clay); display:inline-flex; align-items:center;">${window.getLineIcon('trash', 12)}</button>
        </div>
      </div>
      <div style="font-weight:700; font-size:14px; color:var(--text-primary); line-height:1.3;">${d.title}</div>
      <div style="font-size:11.5px; color:var(--text-muted); line-height:1.4; flex:1;">${d.summary || 'No summary'}</div>
      ${d.swimlane ? `<div style="font-size:10.5px; color:var(--brand-amber); font-weight:600; display:flex; align-items:center; gap:4px;">${window.getLineIcon('folder', 11)} <span>${d.swimlane}</span></div>` : ''}
      ${tags.length ? `<div style="display:flex; gap:4px; flex-wrap:wrap;">${tagsHtml}</div>` : ''}
    `;
    card.onclick = () => openDoc(d.id, d.title, d.content || DOC_TEMPLATES.rfc.content);
    listEl.appendChild(card);
  });
}

window.toggleDocEdgelessMode = () => {
  switchView('board');
  showToast('Switched to Edgeless Whiteboard view', 'info');
};

window.insertDocMarkdown = (prefix, suffix = '') => {
  const area = document.getElementById('doc-editor-textarea');
  if (!area) return;
  const start = area.selectionStart;
  const end = area.selectionEnd;
  const text = area.value;
  const selected = text.substring(start, end);
  const replacement = prefix + (selected || 'text') + suffix;
  area.value = text.substring(0, start) + replacement + text.substring(end);
  area.focus();
  area.selectionStart = start + prefix.length;
  area.selectionEnd = start + replacement.length - suffix.length;
  updateDocWordCount();
};

function updateDocWordCount() {
  const area = document.getElementById('doc-editor-textarea');
  const countEl = document.getElementById('doc-word-count');
  if (!area || !countEl) return;
  const words = area.value.trim().split(/\s+/).filter(Boolean).length;
  const readTime = Math.max(1, Math.ceil(words / 200));
  countEl.innerText = `${words} words · ${readTime} min read`;
}

let docSaveTimer = null;
let docSaveInFlight = false;
let docDirtyDocId = null;

function setDocSaveStatus(state) {
  const footer = document.querySelector('.doc-meta-footer');
  if (!footer) return;
  let el = document.getElementById('doc-save-status');
  if (!el) {
    el = document.createElement('span');
    el.id = 'doc-save-status';
    el.style.cssText = 'font-weight:600;';
    footer.prepend(el);
  }
  if (state === 'saving') {
    el.innerText = 'Saving…';
    el.style.color = 'var(--brand-amber)';
  } else if (state === 'saved') {
    el.innerText = 'All changes saved';
    el.style.color = 'var(--text-muted)';
  } else if (state === 'error') {
    el.innerText = 'Save failed — retrying';
    el.style.color = 'var(--brand-red, #f87171)';
  } else {
    el.innerText = 'Unsaved changes';
    el.style.color = 'var(--brand-amber)';
  }
}

async function flushDocSave() {
  const area = document.getElementById('doc-editor-textarea');
  if (!area || !docDirtyDocId || docSaveInFlight) return false;
  const docId = docDirtyDocId;
  // Never autosave to a doc the backend does not know (stale default id,
  // deleted doc): that 404-loops and loses the user's text on reload.
  const known = (typeof activeLoadedDocs !== 'undefined' ? activeLoadedDocs : []).some(d => d.id === docId);
  if (!known) {
    setDocSaveStatus('error');
    return false;
  }
  docSaveInFlight = true;
  setDocSaveStatus('saving');
  try {
    const res = await fetch(`/api/workspaces/${activeWorkspaceId}/docs/${encodeURIComponent(docId)}/content`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: area.value }),
      keepalive: true,
    });
    if (!res.ok) throw new Error('save rejected');
    if (docDirtyDocId === docId) docDirtyDocId = null;
    const local = (typeof activeLoadedDocs !== 'undefined' ? activeLoadedDocs : []).find(d => d.id === docId);
    if (local) local.content = area.value;
    setDocSaveStatus('saved');
    return true;
  } catch (e) {
    setDocSaveStatus('error');
    return false;
  } finally {
    docSaveInFlight = false;
  }
}

function initDocAutoSave() {
  const area = document.getElementById('doc-editor-textarea');
  if (!area || area.dataset.autosaveBound) return;
  area.dataset.autosaveBound = '1';
  area.addEventListener('input', () => {
    updateDocWordCount();
    docDirtyDocId = currentDocId;
    setDocSaveStatus('dirty');
    clearTimeout(docSaveTimer);
    docSaveTimer = setTimeout(() => { flushDocSave(); }, 1200);
  });
  area.addEventListener('blur', () => { flushDocSave(); });
  window.addEventListener('beforeunload', () => { flushDocSave(); });
}

window.toggleDocOutline = () => {
  const drawer = document.getElementById('doc-outline-drawer');
  if (!drawer) return;
  const isCurrentlyActive = drawer.classList.contains('active');
  if (!isCurrentlyActive) {
    drawer.classList.add('active');
    const text = document.getElementById('doc-editor-textarea')?.value || '';
    const lines = text.split('\n');
    const headings = [];
    lines.forEach((line, idx) => {
      const h1 = line.match(/^#\s+(.*)/);
      const h2 = line.match(/^##\s+(.*)/);
      const h3 = line.match(/^###\s+(.*)/);
      if (h1) headings.push({ level: 1, text: h1[1], line: idx });
      else if (h2) headings.push({ level: 2, text: h2[1], line: idx });
      else if (h3) headings.push({ level: 3, text: h3[1], line: idx });
    });

    if (headings.length === 0) {
      drawer.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px; font-weight:700; font-size:12px; color:var(--text-secondary);">
          <span>DOCUMENT OUTLINE</span>
          <button class="btn-ghost" style="padding:2px 6px; cursor:pointer;" onclick="toggleDocOutline()">
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
          </button>
        </div>
        <div style="font-size:12px; color:var(--text-muted); font-style:italic;">No headings found in document.</div>
      `;
    } else {
      drawer.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px; font-weight:700; font-size:12px; color:var(--text-secondary);">
          <span>DOCUMENT OUTLINE (${headings.length})</span>
          <button class="btn-ghost" style="padding:2px 6px; cursor:pointer;" onclick="toggleDocOutline()">
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
          </button>
        </div>
        <div style="display:flex; flex-direction:column; gap:4px; max-height:220px; overflow-y:auto;">
          ${headings.map(h => `
            <div class="outline-item level-${h.level}" onclick="jumpToDocLine(${h.line})">
              ${h.level === 1 ? '• ' : h.level === 2 ? '- ' : '· '}${h.text}
            </div>
          `).join('')}
        </div>
      `;
    }
  } else {
    drawer.classList.remove('active');
  }
};

window.jumpToDocLine = (lineIdx) => {
  const textarea = document.getElementById('doc-editor-textarea');
  if (!textarea) return;
  const lines = textarea.value.split('\n');
  let charPos = 0;
  for (let i = 0; i < lineIdx && i < lines.length; i++) {
    charPos += lines[i].length + 1;
  }
  textarea.focus();
  textarea.setSelectionRange(charPos, charPos + (lines[lineIdx]?.length || 0));
};

window.insertSlashOption = (prefix) => {
  insertDocMarkdown(prefix);
  const slashMenu = document.getElementById('doc-slash-menu');
  if (slashMenu) slashMenu.style.display = 'none';
};

// 11. PRESENTATION MODE
let slideIndex = 0;
let slideNodes = [];

window.startPresentationMode = () => {
  if (!canvasInstance) return;
  slideNodes = Array.from(canvasInstance.elements.values()).filter(e => e.type === 'shape' || e.type === 'note' || e.type === 'tasklist');
  if (slideNodes.length === 0) {
    showToast('No frames, notes, or units to present. Add some nodes first!', 'info');
    return;
  }
  slideIndex = 0;
  document.getElementById('presentation-slide-bar')?.classList.add('active');
  goToSlide(0);
};

window.exitPresentationMode = () => {
  document.getElementById('presentation-slide-bar')?.classList.remove('active');
  canvasInstance?.zoomReset();
};

window.nextSlide = () => {
  if (slideNodes.length === 0) return;
  slideIndex = (slideIndex + 1) % slideNodes.length;
  goToSlide(slideIndex);
};

window.prevSlide = () => {
  if (slideNodes.length === 0) return;
  slideIndex = (slideIndex - 1 + slideNodes.length) % slideNodes.length;
  goToSlide(slideIndex);
};

function goToSlide(idx) {
  const node = slideNodes[idx];
  if (!node || !canvasInstance) return;
  const indicator = document.getElementById('presentation-slide-indicator');
  if (indicator) indicator.innerText = `Slide ${idx + 1} / ${slideNodes.length}`;

  const rect = canvasInstance.viewport.getBoundingClientRect();
  const targetZoom = 1.25;
  const targetX = (rect.width / 2) - (node.x + (node.width || 180) / 2) * targetZoom;
  const targetY = (rect.height / 2) - (node.y + (node.height || 120) / 2) * targetZoom;
  if (canvasInstance.tweenCamera) {
    canvasInstance.tweenCamera(targetX, targetY, targetZoom, 380);
  } else {
    canvasInstance.camera.zoom = targetZoom;
    canvasInstance.camera.x = targetX;
    canvasInstance.camera.y = targetY;
    canvasInstance.renderTransform();
  }
}

window.addEventListener('keydown', (e) => {
  const presBar = document.getElementById('presentation-slide-bar');
  if (presBar && presBar.classList.contains('active')) {
    if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') {
      e.preventDefault();
      window.nextSlide();
    } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
      e.preventDefault();
      window.prevSlide();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      window.exitPresentationMode();
    }
  }
});

// 12. WHITEBOARD TEMPLATES & CONTEXT ACTIONS
window.toggleCanvasTemplatesPopover = () => {
  const popover = document.getElementById('canvas-templates-popover');
  popover?.classList.toggle('active');
};

window.insertCanvasTemplate = (type) => {
  document.getElementById('canvas-templates-popover')?.classList.remove('active');
  if (window.canvasInstance) {
    window.canvasInstance.insertTemplate(type);
    showToast(`Inserted template: ${type.toUpperCase()}`, 'success');
  }
};

window.changeSelectedNodeColor = (color) => {
  if (window.canvasInstance) {
    window.canvasInstance.changeSelectedColor(color);
  }
};

window.duplicateSelectedCanvasNode = () => {
  if (window.canvasInstance) {
    window.canvasInstance.duplicateSelected();
    showToast('Duplicated node', 'info');
  }
};

window.deleteSelectedCanvasNode = () => {
  if (window.canvasInstance) {
    window.canvasInstance.deleteSelected();
    showToast('Deleted node', 'info');
  }
};

// ==========================================
// UNIVERSAL CONTEXT MENU ENGINE (All Views)
// ==========================================
let activeContextMenuTaskId = null;
let activeContextMenuView = null;
let activeContextMenuExtra = null;

window.openTaskContextMenu = (e, taskId) => {
  if (e) {
    e.preventDefault();
    e.stopPropagation();
  }
  window.closeAllContextMenus();
  
  const task = (allLoadedTasks || []).find(t => t.id === taskId) || (activeTasks || []).find(t => t.id === taskId);
  if (!task) return;

  activeContextMenuTaskId = taskId;

  const menu = document.getElementById('universal-task-context-menu');
  if (!menu) return;

  const titleEl = document.getElementById('ctx-task-header-title');
  if (titleEl) titleEl.innerText = task.title || 'Task';

  const prioEl = document.getElementById('ctx-task-header-prio');
  if (prioEl) {
    prioEl.innerText = (task.priority || 'low').toUpperCase();
    prioEl.className = `priority-pill priority-${task.priority || 'low'}`;
  }

  const menuWidth = 240;
  const menuHeight = 360;
  const clientX = e?.clientX || window.innerWidth / 2;
  const clientY = e?.clientY || window.innerHeight / 2;
  const posX = Math.min(window.innerWidth - menuWidth - 12, Math.max(12, clientX));
  const posY = Math.min(window.innerHeight - menuHeight - 12, Math.max(12, clientY));

  menu.style.left = `${posX}px`;
  menu.style.top = `${posY}px`;
  menu.classList.add('active');
  menu.style.display = 'flex';
};

window.closeTaskContextMenu = () => {
  const menu = document.getElementById('universal-task-context-menu');
  if (menu) {
    menu.classList.remove('active');
    menu.style.display = 'none';
  }
  activeContextMenuTaskId = null;
};

window.openViewContextMenu = (e, viewName, extraContext = {}) => {
  if (e) {
    if (e.target.closest('.task-card') || e.target.closest('tr[draggable]') || e.target.closest('.gantt-bar') || e.target.closest('.gantt-milestone-marker') || e.target.closest('.gantt-dep-connector-group') || e.target.closest('.gantt-timeline-bar') || e.target.closest('.gantt-sidebar-row') || e.target.closest('.cal-task-pill') || e.target.closest('input') || e.target.closest('button')) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
  }
  window.closeAllContextMenus();

  activeContextMenuView = viewName;
  activeContextMenuExtra = extraContext;

  const menu = document.getElementById('universal-view-context-menu');
  const titleEl = document.getElementById('ctx-view-header-title');
  const container = document.getElementById('ctx-view-dynamic-actions');
  if (!menu || !container) return;

  if (titleEl) {
    const viewTitles = {
      kanban: 'Kanban Board · Actions',
      gantt: 'Gantt · Acțiuni',
      list: 'Table List · Actions',
      calendar: 'Calendar · Actions',
      page: 'Document & Notes · Actions',
      topology: 'Tag Topology · Actions'
    };
    titleEl.innerText = viewTitles[viewName] || 'Workspace Actions';
  }

  let actionsHtml = '';

  if (viewName === 'kanban') {
    const defaultStatus = extraContext.status || 'todo';
    const defaultSwimlane = extraContext.swimlane || customSwimlanes[0] || 'General';
    actionsHtml = `
      <button class="col-action-btn" onclick="window.ctxViewCreateTask('${defaultStatus}', '${defaultSwimlane}')">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
        <span>Add New Task</span>
      </button>
      <button class="col-action-btn" onclick="window.openAddKanbanColumnModal(); window.closeViewContextMenu();">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75"><rect x="3" y="3" width="18" height="18" rx="2"></rect><line x1="9" y1="3" x2="9" y2="21"></line></svg>
        <span>Add Status Column</span>
      </button>
      <button class="col-action-btn" onclick="window.openAddSwimlaneModal(); window.closeViewContextMenu();">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75"><rect x="3" y="3" width="7" height="7"></rect><rect x="14" y="3" width="7" height="7"></rect><rect x="14" y="14" width="7" height="7"></rect><rect x="3" y="14" width="7" height="7"></rect></svg>
        <span>Add Row / Initiative</span>
      </button>
      <div style="height:1px; background:var(--border-subtle); margin:4px 0;"></div>
      <button class="col-action-btn" onclick="window.showAllKanbanColumns(); window.closeViewContextMenu();">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>
        <span>Show All Columns</span>
      </button>
    `;
  } else if (viewName === 'gantt') {
    const targetDate = extraContext.date || new Date().toISOString().split('T')[0];
    actionsHtml = `
      <button class="col-action-btn" onclick="window.ctxViewCreateTaskOnDate('${targetDate}')">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>
        <span>Create Task on ${targetDate}</span>
      </button>
      <button class="col-action-btn" onclick="window.toggleGanttCriticalPath(); window.closeViewContextMenu();">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon></svg>
        <span>${ganttCriticalPathActive ? 'Disable Critical Path' : 'Highlight Critical Path'}</span>
      </button>
      <button class="col-action-btn" onclick="window.autoLinkGanttSequentialTasks(); window.closeViewContextMenu();">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path></svg>
        <span>Chain Tasks in Groups</span>
      </button>
      <button class="col-action-btn" onclick="window.autoScheduleGanttDependencies(); window.closeViewContextMenu();">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75"><polyline points="23 4 23 10 17 10"></polyline><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"></path></svg>
        <span>Auto-Schedule Dependencies</span>
      </button>
      <div style="height:1px; background:var(--border-subtle); margin:4px 0;"></div>
      <button class="col-action-btn" onclick="window.setGanttZoomMode(ganttZoomMode === 'days' ? 'weeks' : 'days'); window.closeViewContextMenu();">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line><line x1="11" y1="8" x2="11" y2="14"></line><line x1="8" y1="11" x2="14" y2="11"></line></svg>
        <span>Toggle Scale (${ganttZoomMode === 'days' ? 'Days → Weeks' : 'Weeks → Days'})</span>
      </button>
      <button class="col-action-btn" onclick="window.toggleGanttSubtasks(); window.closeViewContextMenu();">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75"><polyline points="9 11 12 14 22 4"></polyline><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path></svg>
        <span>${ganttShowSubtasks ? 'Hide Subtasks' : 'Show Subtasks'}</span>
      </button>
      <button class="col-action-btn" onclick="window.jumpGanttToToday(); window.closeViewContextMenu();">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>
        <span>Go to Today</span>
      </button>
    `;
  } else if (viewName === 'list') {
    actionsHtml = `
      <button class="col-action-btn" onclick="quickAddTask('todo'); window.closeViewContextMenu();">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
        <span>Add New Task Row</span>
      </button>
      <button class="col-action-btn" onclick="window.openAddTableColumnModal(); window.closeViewContextMenu();">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75"><path d="M12 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7m0-18H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h7m0-18v18"></path></svg>
        <span>Customize Table Columns</span>
      </button>
      <div style="height:1px; background:var(--border-subtle); margin:4px 0;"></div>
      <button class="col-action-btn" onclick="window.onGroupByChange(currentGroupBy === 'swimlane' ? 'priority' : 'swimlane'); window.closeViewContextMenu();">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75"><line x1="8" y1="6" x2="21" y2="6"></line><line x1="8" y1="12" x2="21" y2="12"></line><line x1="8" y1="18" x2="21" y2="18"></line></svg>
        <span>Group by ${currentGroupBy === 'swimlane' ? 'Priority' : 'Initiative'}</span>
      </button>
    `;
  } else if (viewName === 'calendar') {
    const targetDate = extraContext.date || new Date().toISOString().split('T')[0];
    actionsHtml = `
      <button class="col-action-btn" onclick="window.quickAddTaskOnDate('${targetDate}'); window.closeViewContextMenu();">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>
        <span>Schedule Task on ${targetDate}</span>
      </button>
      <button class="col-action-btn" onclick="calendarDate = new Date(); renderCalendar(); window.closeViewContextMenu();">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>
        <span>Current Month (Today)</span>
      </button>
    `;
  } else {
    actionsHtml = `
      <button class="col-action-btn" onclick="quickAddTask('todo'); window.closeViewContextMenu();">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
        <span>Create New Task</span>
      </button>
    `;
  }

  container.innerHTML = actionsHtml;

  const menuWidth = 220;
  const menuHeight = 220;
  const clientX = e?.clientX || window.innerWidth / 2;
  const clientY = e?.clientY || window.innerHeight / 2;
  const posX = Math.min(window.innerWidth - menuWidth - 12, Math.max(12, clientX));
  const posY = Math.min(window.innerHeight - menuHeight - 12, Math.max(12, clientY));

  menu.style.left = `${posX}px`;
  menu.style.top = `${posY}px`;
  menu.classList.add('active');
  menu.style.display = 'flex';
};

window.closeViewContextMenu = () => {
  const menu = document.getElementById('universal-view-context-menu');
  if (menu) {
    menu.classList.remove('active');
    menu.style.display = 'none';
  }
  activeContextMenuView = null;
  activeContextMenuExtra = null;
};

window.closeAllContextMenus = () => {
  window.closeTaskContextMenu();
  window.closeViewContextMenu();
  window.closeWhiteboardContextMenu();
  window.closeKanbanColumnsMenu();
  window.closeColumnOptionsPopover();
};

// Task Action Callbacks from Context Menu
window.ctxQuickRenameTask = () => {
  const taskId = activeContextMenuTaskId;
  window.closeTaskContextMenu();
  if (!taskId) return;
  const task = (allLoadedTasks || []).find(t => t.id === taskId) || (activeTasks || []).find(t => t.id === taskId);
  if (!task) return;

  window.showCustomPrompt({
    title: 'Rename Task',
    desc: 'Enter a new title for this task:',
    value: task.title,
    confirmText: 'Rename',
    onConfirm: async (newTitle) => {
      if (newTitle && newTitle.trim() && newTitle.trim() !== task.title) {
        task.title = newTitle.trim();
        await fetch(`/api/workspaces/${activeWorkspaceId}/tasks/${task.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title: task.title }),
        });
        applyFiltersAndRender();
        showToast(`Task renamed: "${task.title}"`, 'success');
      }
    }
  });
};

window.ctxOpenTaskDrawer = () => {
  const taskId = activeContextMenuTaskId;
  window.closeTaskContextMenu();
  if (!taskId) return;
  openTaskDrawerById(taskId);
};

window.ctxSetTaskStatus = async (status) => {
  const taskId = activeContextMenuTaskId;
  window.closeTaskContextMenu();
  if (!taskId) return;
  await updateTaskStatus(taskId, status);
};

window.ctxSetTaskPriority = async (prio) => {
  const taskId = activeContextMenuTaskId;
  window.closeTaskContextMenu();
  if (!taskId) return;
  const task = (allLoadedTasks || []).find(t => t.id === taskId) || (activeTasks || []).find(t => t.id === taskId);
  if (task) {
    task.priority = prio;
    await fetch(`/api/workspaces/${activeWorkspaceId}/tasks/${task.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ priority: prio }),
    });
    applyFiltersAndRender();
    showToast(`Priority set to: ${prio.toUpperCase()}`, 'info');
  }
};

window.ctxReassignTask = (e) => {
  const taskId = activeContextMenuTaskId;
  window.closeTaskContextMenu();
  if (!taskId) return;
  quickReassignTask(taskId, e);
};

window.ctxAddSubtask = () => {
  const taskId = activeContextMenuTaskId;
  window.closeTaskContextMenu();
  if (!taskId) return;
  const task = (allLoadedTasks || []).find(t => t.id === taskId) || (activeTasks || []).find(t => t.id === taskId);
  if (!task) return;

  window.showCustomPrompt({
    title: 'Add Subtask',
    desc: `Add a checklist item to "${task.title}":`,
    placeholder: 'Subtask title...',
    confirmText: 'Add Subtask',
    onConfirm: async (title) => {
      if (title && title.trim()) {
        let subtasks = [];
        try { subtasks = typeof task.subtasks === 'string' ? JSON.parse(task.subtasks) : (task.subtasks || []); } catch(e) {}
        subtasks.push({ id: `st_${Date.now()}`, title: title.trim(), done: false, show_on_timeline: true });
        task.subtasks = JSON.stringify(subtasks);
        await fetch(`/api/workspaces/${activeWorkspaceId}/tasks/${task.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ subtasks: task.subtasks }),
        });
        applyFiltersAndRender();
        showToast(`Subtask added: "${title.trim()}"`, 'success');
      }
    }
  });
};

window.ctxDuplicateTask = async () => {
  const taskId = activeContextMenuTaskId;
  window.closeTaskContextMenu();
  if (!taskId) return;
  const task = (allLoadedTasks || []).find(t => t.id === taskId) || (activeTasks || []).find(t => t.id === taskId);
  if (!task) return;

  const duplicated = {
    ...task,
    id: `tsk_${Math.random().toString(36).substring(2, 10)}`,
    title: `${task.title} (Copie)`,
    created_at: new Date().toISOString()
  };
  await fetch(`/api/workspaces/${activeWorkspaceId}/tasks`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(duplicated)
  });
  allLoadedTasks.unshift(duplicated);
  applyFiltersAndRender();
  showToast(`Task duplicat: "${duplicated.title}"`, 'success');
};

window.ctxCopyTaskId = () => {
  const taskId = activeContextMenuTaskId;
  window.closeTaskContextMenu();
  if (!taskId) return;
  navigator.clipboard.writeText(taskId);
  showToast(`ID copied to clipboard: ${taskId}`, 'info');
};

window.ctxDeleteTask = () => {
  const taskId = activeContextMenuTaskId;
  window.closeTaskContextMenu();
  if (!taskId) return;
  window.quickDeleteTask(taskId);
};

window.ctxViewCreateTask = (status = 'todo', swimlane = '') => {
  window.closeViewContextMenu();
  openCreateTaskModal({ status, swimlane });
};

window.ctxViewCreateTaskOnDate = (dateStr) => {
  window.closeViewContextMenu();
  openCreateTaskModal({ due_date: dateStr, start_date: dateStr, status: 'todo' });
};

// Whiteboard Context Actions Menu (AFFiNE / Figma Grade)
window.openWhiteboardContextMenu = (e, hasSelectedNode) => {
  const menu = document.getElementById('whiteboard-context-menu');
  if (!menu) return;

  const nodeSec = document.getElementById('wb-ctx-node-section');
  if (nodeSec) {
    nodeSec.style.display = hasSelectedNode ? 'block' : 'none';
  }

  const menuWidth = 220;
  const menuHeight = hasSelectedNode ? 340 : 220;
  const posX = Math.min(window.innerWidth - menuWidth - 10, Math.max(10, e.clientX));
  const posY = Math.min(window.innerHeight - menuHeight - 10, Math.max(10, e.clientY));

  menu.style.left = `${posX}px`;
  menu.style.top = `${posY}px`;
  menu.classList.add('active');
  menu.style.display = 'flex';
};

window.closeWhiteboardContextMenu = () => {
  const menu = document.getElementById('whiteboard-context-menu');
  if (menu) {
    menu.classList.remove('active');
    menu.style.display = 'none';
  }
};

window.createContextNote = (color = 'yellow') => {
  window.closeWhiteboardContextMenu();
  if (!window.canvasInstance) return;
  const pos = window.__ctxMenuPos?.worldPos || window.canvasInstance.screenToWorld(window.innerWidth / 2, window.innerHeight / 2);
  const note = window.canvasInstance.createNote(pos.x - 90, pos.y - 60, 'Quick Note', 'Add details...', color);
  window.canvasInstance.selectElement(note);
};

window.createContextTaskList = () => {
  window.closeWhiteboardContextMenu();
  if (!window.canvasInstance) return;
  const pos = window.__ctxMenuPos?.worldPos || window.canvasInstance.screenToWorld(window.innerWidth / 2, window.innerHeight / 2);
  const list = window.canvasInstance.createTaskList(pos.x - 120, pos.y - 80, 'Sprint Action Checklist', [
    { title: 'Define Architecture Milestones', done: false },
    { title: 'Coordinate Edge Verification', done: false }
  ]);
  window.canvasInstance.selectElement(list);
};

window.createContextTextBlock = () => {
  window.closeWhiteboardContextMenu();
  if (!window.canvasInstance) return;
  const pos = window.__ctxMenuPos?.worldPos || window.canvasInstance.screenToWorld(window.innerWidth / 2, window.innerHeight / 2);
  const text = window.canvasInstance.createTextBlock(pos.x - 60, pos.y - 20, 'Header or Concept');
  window.canvasInstance.selectElement(text);
};

window.createContextShape = (shapeType = 'rect') => {
  window.closeWhiteboardContextMenu();
  if (!window.canvasInstance) return;
  const pos = window.__ctxMenuPos?.worldPos || window.canvasInstance.screenToWorld(window.innerWidth / 2, window.innerHeight / 2);
  const shape = window.canvasInstance.createShape(pos.x - 80, pos.y - 40, `shape-${shapeType}`);
  window.canvasInstance.selectElement(shape);
};

window.convertSelectedNodeToTask = async () => {
  if (!window.canvasInstance || !window.canvasInstance.selectedElement) return;
  const selEl = window.canvasInstance.selectedElement;
  const id = selEl.id;
  const data = window.canvasInstance.elements.get(id);
  if (!data) return;

  const rawTitle = (data.title || data.label || data.text || '').trim();
  const title = rawTitle || 'Process Task';
  const desc = data.body || `Originated from Whiteboard element ${id}`;
  const currentX = data.x;
  const currentY = data.y;

  try {
    const res = await fetch(`/api/workspaces/${activeWorkspaceId}/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title,
        description: desc,
        status: 'todo',
        priority: 'high',
        swimlane: data.swimlane || 'Core Engine & Isolates',
        tags: JSON.stringify(['Whiteboard', 'Sprint']),
      }),
    });
    const json = await res.json();
    const taskObj = json.task || {
      id: `task_${Date.now()}`,
      title,
      description: desc,
      status: 'todo',
      priority: 'high',
      swimlane: data.swimlane || 'Core Engine & Isolates'
    };

    window.canvasInstance.removeElement(id);
    window.canvasInstance.createTaskNode(currentX, currentY, taskObj);
    showToast(`Converted to Task: "${title}"`, 'success');
    loadTasks();
  } catch (err) {
    const fallbackTask = {
      id: `task_${Date.now()}`,
      title,
      description: desc,
      status: 'todo',
      priority: 'high',
      swimlane: data.swimlane || 'Core Engine & Isolates'
    };
    window.canvasInstance.removeElement(id);
    window.canvasInstance.createTaskNode(currentX, currentY, fallbackTask);
    showToast(`Converted to Task: "${title}"`, 'success');
  }
};

window.convertSelectedNodeToDoc = async () => {
  if (!window.canvasInstance || !window.canvasInstance.selectedElement) return;
  const selEl = window.canvasInstance.selectedElement;
  const id = selEl.id;
  const data = window.canvasInstance.elements.get(id);
  if (!data) return;

  const rawTitle = (data.title || data.label || data.text || '').trim();
  const title = rawTitle || 'Architecture Document';
  const content = data.body ? `# ${title}\n\n${data.body}\n\n## Discussion & Strategy\n- Created from Whiteboard note ${id}\n` : `# ${title}\n\nDetailed specifications and action items.\n`;
  const currentX = data.x;
  const currentY = data.y;

  try {
    const res = await fetch(`/api/workspaces/${activeWorkspaceId}/docs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title,
        content,
        project: data.swimlane || 'Core Engine & Isolates',
        tags: JSON.stringify(['Edgeless', 'Whiteboard'])
      })
    });
    const json = await res.json();
    const docObj = json.doc || {
      id: `doc_${Date.now()}`,
      title,
      content,
      project: data.swimlane || 'Core Engine & Isolates'
    };

    window.canvasInstance.removeElement(id);
    window.canvasInstance.createDocCard(currentX, currentY, docObj);
    showToast(`Converted to Document: "${title}"`, 'success');
    loadDocs();
  } catch (err) {
    const fallbackDoc = {
      id: `doc_${Date.now()}`,
      title,
      content,
      project: data.swimlane || 'Core Engine & Isolates'
    };
    window.canvasInstance.removeElement(id);
    window.canvasInstance.createDocCard(currentX, currentY, fallbackDoc);
    showToast(`Converted to Document: "${title}"`, 'success');
  }
};

window.openDocEmbedModal = () => {
  const modal = document.getElementById('doc-embed-modal-overlay');
  const container = document.getElementById('doc-embed-list-container');
  if (!modal || !container) return;

  const docs = activeLoadedDocs || [];
  if (docs.length === 0) {
    container.innerHTML = `<div style="text-align:center; padding:20px; color:var(--text-muted); font-size:12px;">No documents created yet. Create a document in Docs first!</div>`;
  } else {
    container.innerHTML = docs.map(d => `
      <div class="template-item-card" onclick="window.embedDocOnCanvas('${d.id}')" style="cursor:pointer; display:flex; align-items:center; gap:10px; padding:10px 12px; background:var(--bg-surface); border:1px solid var(--border-default); border-radius:var(--radius-md); margin-bottom:6px;">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" style="color:var(--brand-amber);"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line></svg>
        <div style="flex:1;">
          <div style="font-weight:700; font-size:12.5px;">${d.title || 'Untitled'}</div>
          <div style="font-size:11px; color:var(--text-muted);">${(d.content || '').substring(0, 70)}...</div>
        </div>
        <button class="btn-primary" style="padding:3px 8px; font-size:11px;">Embed</button>
      </div>
    `).join('');
  }

  modal.style.display = 'flex';
};

window.closeDocEmbedModal = () => {
  const modal = document.getElementById('doc-embed-modal-overlay');
  if (modal) modal.style.display = 'none';
};

window.embedDocOnCanvas = (docId) => {
  window.closeDocEmbedModal();
  const doc = (activeLoadedDocs || []).find(d => d.id === docId);
  if (!doc || !canvasInstance) return;
  const centerWorld = canvasInstance.screenToWorld(canvasInstance.viewport.clientWidth / 2, canvasInstance.viewport.clientHeight / 2);
  canvasInstance.createDocCard(Math.round(centerWorld.x - 140), Math.round(centerWorld.y - 60), doc);
  showToast(`Embedded "${doc.title}" onto Whiteboard`, 'success');
};

window.toggleCollaboratorPresence = () => {
  if (!canvasInstance) return;
  const active = canvasInstance.toggleCollaboratorsPresence();
  const btn = document.getElementById('tool-btn-presence');
  if (btn) {
    if (active) btn.classList.add('active');
    else btn.classList.remove('active');
  }
  showToast(active ? 'Multiplayer live team cursors enabled' : 'Multiplayer live cursors disabled', 'info');
};

window.startCanvasArrowFromSelected = () => {
  if (!canvasInstance || !canvasInstance.selectedElement) {
    showToast('Select an element first to create an arrow connector', 'info');
    return;
  }
  canvasInstance.startConnectorFromSelected();
};

window.changeSelectedArrowMode = (mode) => {
  canvasInstance?.changeSelectedArrowMode(mode);
};

window.toggleSelectedArrowDashed = () => {
  canvasInstance?.toggleSelectedArrowDashed();
};

window.cycleSelectedArrowhead = () => {
  canvasInstance?.cycleSelectedArrowhead();
};

window.changeSelectedArrowColor = (color) => {
  canvasInstance?.changeSelectedArrowColor(color);
};

window.editSelectedArrowLabel = () => {
  canvasInstance?.editSelectedArrowLabel();
};

window.deleteSelectedArrow = () => {
  canvasInstance?.deleteSelectedArrow();
};

window.insertMindmapChildFromSelected = (direction = 'right') => {
  if (!canvasInstance || !canvasInstance.selectedElement) {
    showToast('Select a node first to create a mindmap branch', 'info');
    return;
  }
  canvasInstance.insertMindmapChild(canvasInstance.selectedElement.id, direction);
};

window.exportWhiteboardSnapshot = () => {
  const svgLayer = document.getElementById('canvas-svg-layer');
  if (!svgLayer) return;
  const serializer = new XMLSerializer();
  const svgStr = serializer.serializeToString(svgLayer);
  const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `whiteboard-snapshot-${Date.now()}.svg`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast('Exported Whiteboard Snapshot as SVG!', 'success');
};

// Canvas Zoom Controls
window.canvasZoomIn = () => canvasInstance?.zoomIn();
window.canvasZoomOut = () => canvasInstance?.zoomOut();
window.canvasZoomReset = () => canvasInstance?.zoomReset();
window.canvasFitToScreen = () => {
  canvasInstance?.fitToScreen();
  showToast('Fit whiteboard to screen', 'info');
};

window.openCanvasAICopilot = () => {
  openAiPromptModal();
};

// 13. MCP SERVER GATEWAY CONSOLE
const MCP_TOOL_TEMPLATES = {
  search_docs: JSON.stringify({ query: "Architecture" }, null, 2),
  create_task: JSON.stringify({ title: "Edge Worker Invariant Check", priority: "high", status: "todo" }, null, 2),
  create_doc: JSON.stringify({ title: "Zero-Trust Architecture Spec", mode: "page", content: "Detailed RFC content..." }, null, 2),
  append_to_doc: JSON.stringify({ docId: "doc_root", content: "\n\n- [ ] Verified on Cloudflare Edge" }, null, 2)
};

function initMcpConsole() {
  window.onMcpToolChange = () => {
    const tool = document.getElementById('mcp-tool-select')?.value;
    const input = document.getElementById('mcp-params-input');
    if (input && tool && MCP_TOOL_TEMPLATES[tool]) {
      input.value = MCP_TOOL_TEMPLATES[tool];
    }
  };

  window.runMcpToolCall = async () => {
    const tool = document.getElementById('mcp-tool-select')?.value || 'search_docs';
    const rawParams = document.getElementById('mcp-params-input')?.value || '{}';
    let params = {};
    try { params = JSON.parse(rawParams); } catch(e) {}

    const outputBox = document.getElementById('mcp-output-box');
    if (outputBox) outputBox.innerText = 'Executing MCP tool on edge isolate...';

    try {
      const res = await fetch('/mcp/tools/call', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: tool, arguments: { workspaceId: activeWorkspaceId, ...params } })
      });
      const json = await res.json();
      if (outputBox) outputBox.innerText = JSON.stringify(json, null, 2);
      showToast(`MCP Tool "${tool}" executed successfully`, 'success');
    } catch(err) {
      if (outputBox) outputBox.innerText = `Error: ${err.message}`;
    }
  };

  window.onMcpToolChange();
}

// 14. CLOUDFLARE R2 OBJECT STORAGE UPLOADER
function initBlobUploader() {
  window.uploadR2Blob = async (event) => {
    const file = event.target?.files?.[0] || event.dataTransfer?.files?.[0];
    if (!file) return;

    const key = `attachment_${Date.now()}_${file.name}`;
    try {
      await fetch(`/api/workspaces/${activeWorkspaceId}/blobs/${key}`, {
        method: 'PUT',
        headers: { 'Content-Type': file.type || 'application/octet-stream' },
        body: file,
      });
      showToast(`Uploaded "${file.name}" to Cloudflare R2!`, 'success');
      loadR2Blobs();
    } catch (e) {
      showToast('Failed to upload file to R2', 'danger');
    }
  };
}

window.deleteR2Blob = (key) => {
  if (!key) return;
  window.showCustomConfirm({
    title: 'Delete File',
    desc: `Permanently delete "${key}" from Cloudflare R2? This cannot be undone.`,
    confirmText: 'Delete File',
    danger: true,
    onConfirm: async () => {
      await fetch(`/api/workspaces/${activeWorkspaceId}/blobs/${encodeURIComponent(key)}`, { method: 'DELETE' });
      showToast('File deleted from R2', 'info');
      loadR2Blobs();
    }
  });
};

async function loadR2Blobs() {
  try {
    const res = await fetch(`/api/workspaces/${activeWorkspaceId}/blobs`);
    const data = await res.json();
    const gallery = document.getElementById('r2-files-gallery');
    if (gallery) {
      if (!data.blobs || data.blobs.length === 0) {
        gallery.innerHTML = `
          <div style="text-align:center; padding:24px; color:var(--text-muted); font-size:12px;">
            No binary assets uploaded yet in this workspace.
          </div>
        `;
      } else {
        gallery.innerHTML = data.blobs.map(b => `
          <div style="display:flex; justify-content:space-between; align-items:center; background:var(--bg-surface-elevated); padding:10px 14px; border-radius:var(--radius-md); border:1px solid var(--border-subtle); box-shadow:var(--shadow-sm);">
            <div style="display:flex; align-items:center; gap:10px;">
              <span style="display:inline-flex; align-items:center; color:var(--brand-amber);">${window.getLineIcon('package', 16)}</span>
              <div>
                <div style="font-weight:600; font-size:13px; color:var(--text-primary);">${b.key}</div>
                <div style="font-size:11px; color:var(--text-muted); font-family:var(--font-mono);">${Math.round(b.size_bytes / 1024)} KB · Cloudflare R2</div>
              </div>
            </div>
            <div style="display:flex; gap:6px;">
              <a href="/api/workspaces/${activeWorkspaceId}/blobs/${encodeURIComponent(b.key)}" target="_blank" class="btn-secondary" style="padding:4px 10px; font-size:11.5px;">Download</a>
              <button type="button" class="btn-secondary" data-blob-key="${escapeHtml(b.key)}" onclick="window.deleteR2Blob(this.dataset.blobKey)" title="Delete ${escapeHtml(b.key)} from R2" aria-label="Delete ${escapeHtml(b.key)} from R2" style="padding:4px 10px; font-size:11.5px; color:var(--brand-red, #f87171);">Delete</button>
            </div>
          </div>
        `).join('');
      }
    }
  } catch (e) {}
}

// ==========================================================================
// 11. TAG TOPOLOGY, MINDMAP GRAPH & PIVOT MATRIX ENGINE
// ==========================================================================
let topologySubMode = 'hierarchy'; // 'hierarchy' | 'catalog' | 'tree' | 'matrix'
let topologyPivotBy = 'category'; // 'category' | 'lead_role' | 'hierarchy'
let activeEditingTopoTagId = null;
let currentTopoMetaTags = [];
let currentTopoTagColor = '#3b82f6';

window.setTopologySubMode = (mode) => {
  topologySubMode = mode;
  document.querySelectorAll('#panel-topology .gantt-zoom-btn').forEach(b => b.classList.remove('active'));
  document.getElementById(`topology-submode-${mode}`)?.classList.add('active');

  const hierarchyEl = document.getElementById('topology-hierarchy-container');
  const treeEl = document.getElementById('topology-tree-container');
  const matrixEl = document.getElementById('topology-matrix-container');
  const catalogEl = document.getElementById('topology-catalog-container');

  if (hierarchyEl) hierarchyEl.style.display = mode === 'hierarchy' ? 'block' : 'none';
  if (treeEl) treeEl.style.display = mode === 'tree' ? 'block' : 'none';
  if (matrixEl) matrixEl.style.display = mode === 'matrix' ? 'flex' : 'none';
  if (catalogEl) catalogEl.style.display = mode === 'catalog' ? 'block' : 'none';

  renderTagTopologyView();
};

window.onTopologyPivotChange = (val) => {
  topologyPivotBy = val;
  renderTagTopologyView();
  showToast(`Pivoted topology by: ${val === 'category' ? 'Meta-Categorys' : val === 'lead_role' ? 'Lead Roles' : 'Parent-Child Hierarchy'}`, 'info');
};

window.renderTagTopologyView = () => {
  syncTagDictionaryFromTasksAndBoards();
  if (topologySubMode === 'hierarchy') {
    renderTopologyHierarchyOutliner();
  } else if (topologySubMode === 'tree') {
    renderTopologyTreeGraph();
  } else if (topologySubMode === 'matrix') {
    renderTopologyMatrix();
  } else {
    renderTopologyCatalog();
  }
};

window.addNewRootProject = () => {
  const input = document.getElementById('new-root-project-input') || document.getElementById('new-root-tag-input');
  const label = input ? input.value.trim() : '';
  if (!label) return;
  const id = `tag_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
  const colors = ['#f59e0b', '#3b82f6', '#10b981', '#ec4899', '#8b5cf6', '#06b6d4'];
  const color = colors[tagDictionary.length % colors.length];
  tagDictionary.push({ id, label, color, category: 'initiative', parent_tag_id: null, lead_role: 'Lead Architect', lead_user: (typeof currentUserName !== 'undefined' && currentUserName) ? currentUserName : 'Vlad' });
  if (!customSwimlanes.includes(label)) customSwimlanes.push(label);
  saveTagDictionary();
  localStorage.setItem('pmtool_custom_swimlanes', JSON.stringify(customSwimlanes));
  if (input) input.value = '';
  applyFiltersAndRender();
  if (window.renderTagTopologyView) window.renderTagTopologyView();
  showToast(`New project / list created: "${label}"`, 'success');
};

window.quickAddSubTag = (parentId, parentLabel) => {
  window.showCustomPrompt({
    title: 'New Sub-Tag / Workstream',
    desc: `Enter the name of the new sub-tag under "${parentLabel}":`,
    placeholder: 'Sub-tag label (e.g. Backend API, Auth)...',
    confirmText: 'Create Sub-Tag',
    onConfirm: (label) => {
      if (!label || !label.trim()) return;
      const clean = label.trim();
      const id = `tag_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
      const parent = tagDictionary.find(t => t.id === parentId);
      const color = parent ? parent.color : '#3b82f6';
      tagDictionary.push({ id, label: clean, color, category: parent?.category || 'initiative', parent_tag_id: parentId, lead_role: parent?.lead_role || 'Lead Architect', lead_user: (typeof currentUserName !== 'undefined' && currentUserName) ? currentUserName : 'Vlad' });
      saveTagDictionary();
      applyFiltersAndRender();
      if (window.renderTagTopologyView) window.renderTagTopologyView();
      showToast(`Sub-tag "${clean}" added to "${parentLabel}"`, 'success');
    }
  });
};

window.updateTagParent = (tagId, newParentId) => {
  const tag = tagDictionary.find(t => t.id === tagId);
  if (tag) {
    tag.parent_tag_id = newParentId || null;
    saveTagDictionary();
    applyFiltersAndRender();
    if (window.renderTagTopologyView) window.renderTagTopologyView();
    showToast(`Parent relationship updated for "${tag.label}"`, 'info');
  }
};

window.moveTagToGroup = (tagId, groupKind, groupId, groupLabel) => {
  const tag = tagDictionary.find(t => t.id === tagId);
  if (!tag) return false;

  if (groupKind === 'category') {
    if (((tag.category === 'project' || !tag.category) ? 'initiative' : tag.category) === groupId) return false;
    tag.category = groupId;
  } else if (groupKind === 'lead_role') {
    if ((tag.lead_role || 'Lead Architect') === groupId) return false;
    tag.lead_role = groupId;
  } else if (groupKind === 'general') {
    const isUncat = !categoryDictionary.some(c => c.id === ((tag.category === 'project' || !tag.category) ? 'initiative' : tag.category));
    if (isUncat) return false;
    tag.category = 'general';
  } else if (groupKind === 'hierarchy') {
    const newParentId = groupId || null;
    if (newParentId === tag.id) return false;
    let cursor = newParentId;
    while (cursor) {
      if (cursor === tag.id) {
        showToast(`Cannot move "${tag.label}" inside its own subtree`, 'danger');
        if (window.renderTagTopologyView) window.renderTagTopologyView();
        return false;
      }
      const ancestor = tagDictionary.find(t => t.id === cursor);
      cursor = ancestor ? ancestor.parent_tag_id : null;
    }
    if ((tag.parent_tag_id || null) === newParentId) return false;
    tag.parent_tag_id = newParentId;
  } else {
    return false;
  }

  saveTagDictionary();
  applyFiltersAndRender();
  if (window.renderTagTopologyView) window.renderTagTopologyView();
  const dest = groupLabel || groupId || 'General & Other Tags';
  showToast(`Moved tag "${tag.label}" to ${dest}`, 'info');
  return true;
};

function renderTopologyHierarchyOutliner() {
  const container = document.getElementById('topology-hierarchy-container');
  if (!container) return;

  const searchInput = document.getElementById('topology-search-input');
  const query = (searchInput?.value || '').toLowerCase().trim();

  const rootTags = tagDictionary.filter(t => !t.parent_tag_id || !tagDictionary.some(p => p.id === t.parent_tag_id));

  container.innerHTML = `
    <div style="display:flex; flex-direction:column; gap:14px; max-width:980px; margin:0 auto; padding-bottom:40px;">
      
      <!-- Explanatory Unified Tag Concept Banner -->
      <div style="display:flex; align-items:center; justify-content:space-between; background:var(--bg-surface-elevated); border:1px solid var(--border-default); border-radius:var(--radius-lg); padding:12px 18px;">
        <div style="display:flex; align-items:center; gap:10px;">
          <div style="width:32px; height:32px; border-radius:8px; background:var(--brand-amber-tint); display:flex; align-items:center; justify-content:center; color:var(--brand-amber); flex-shrink:0;">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><path d="M12 16v-4"></path><path d="M12 8h.01"></path></svg>
          </div>
          <div>
            <div style="font-weight:700; font-size:13px; color:var(--text-primary);">Universal Tag Architecture & Hierarchy</div>
            <div style="font-size:11.5px; color:var(--text-secondary);">Every List or Project is a <b>Root Tag (Level 1)</b>, and workflows/modules are <b>Sub-Tags (Level 2)</b>. Everything is unified and directly editable.</div>
          </div>
        </div>
      </div>

      <!-- Quick Add New Project / Root Tag Form -->
      <div style="display:flex; gap:8px; align-items:center; background:var(--bg-surface); border:1px solid var(--border-default); border-radius:var(--radius-lg); padding:10px 14px;">
        <span style="font-weight:700; font-size:12px; color:var(--brand-amber); white-space:nowrap;">+ New Project / List:</span>
        <input type="text" id="new-root-project-input" aria-label="New project or list name" class="search-input" placeholder="Enter the title of the new project / list (e.g. Strategy 2026, Security)..." style="flex:1;" onkeydown="if(event.key==='Enter'){addNewRootProject();}">
        <button class="btn-primary" type="button" onclick="addNewRootProject()" style="padding:4px 14px; font-size:12px;">+ Add</button>
      </div>

      <!-- Projects Hierarchy List -->
      <div style="display:flex; flex-direction:column; gap:12px;">
        ${rootTags.map(rt => {
          const childTags = tagDictionary.filter(t => t.parent_tag_id === rt.id || t.parent_tag_id === rt.label);
          
          if (query && !rt.label.toLowerCase().includes(query) && !childTags.some(c => c.label.toLowerCase().includes(query))) {
            return '';
          }

          const totalConnected = (allLoadedTasks || []).filter(task => {
            let taskTags = [];
            try { taskTags = typeof task.tags === 'string' ? JSON.parse(task.tags) : (task.tags || []); } catch(e) {}
            if (taskTags.includes(rt.label) || task.swimlane === rt.label) return true;
            return childTags.some(ct => taskTags.includes(ct.label) || task.swimlane === ct.label);
          }).length;

          const escapedRootId = rt.id.replace(/'/g, "\\'");
          const escapedRootLabel = rt.label.replace(/'/g, "\\'");

          return `
            <div class="project-hierarchy-card" style="background:var(--bg-surface); border:1px solid var(--border-default); border-radius:var(--radius-lg); overflow:hidden; box-shadow:var(--shadow-sm);">
              
              <!-- Root Project Header Bar -->
              <div style="display:flex; justify-content:space-between; align-items:center; padding:10px 14px; background:var(--bg-surface-elevated); border-bottom:1px solid var(--border-subtle); flex-wrap:wrap; gap:8px;">
                <div style="display:flex; align-items:center; gap:8px; flex:1; min-width:0; flex-wrap:wrap;">
                  <div style="width:14px; height:14px; border-radius:50%; background:${rt.color}; cursor:pointer; flex-shrink:0; border:2px solid var(--bg-surface);" onclick="window.cycleTagColor('${escapedRootId}')" title="Change color"></div>
                  <span style="font-size:9.5px; text-transform:uppercase; font-weight:800; color:var(--brand-amber); padding:2px 6px; border-radius:3px; background:var(--brand-amber-tint); letter-spacing:0.5px;">PROJECT / LIST</span>
                  <input type="text" class="tag-inline-rename-input" value="${rt.label}" onchange="window.updateTagLabel('${escapedRootId}', this.value)" style="font-weight:700; font-size:14px; flex:1 1 160px; min-width:0;" title="Rename the project directly">
                  <span style="font-size:11px; color:var(--text-muted); padding:2px 7px; border-radius:10px; background:var(--bg-surface); white-space:nowrap;">${totalConnected} tasks total</span>
                </div>
                <div style="display:flex; align-items:center; gap:6px;">
                  <button class="btn-secondary" onclick="window.quickAddSubTag('${escapedRootId}', '${escapedRootLabel}')" style="padding:3px 10px; font-size:11.5px; color:var(--brand-amber); font-weight:600;" title="Add a subordinate sub-tag / module">+ Sub-Tag</button>
                  <button class="btn-secondary" onclick="window.filterByTag('${escapedRootLabel}')" style="padding:3px 8px; font-size:11px;" title="Filter the workspace for this project">Filter</button>
                  <button class="btn-icon-subtle danger" onclick="window.deleteTagDictionaryItem('${escapedRootId}')" style="width:26px; height:26px; padding:0; font-size:13px; font-weight:700; border-radius:4px;" title="Delete this project">✕</button>
                </div>
              </div>

              <!-- Subordinate Child Tags List -->
              <div style="display:flex; flex-direction:column; gap:6px; padding:10px 14px 10px 28px; background:var(--bg-surface);">
                ${childTags.length === 0 ? `
                  <div style="font-size:11.5px; color:var(--text-muted); font-style:italic; padding:6px 0;">No sub-tags. Press "+ Sub-Tag" to create workflows or components under this project.</div>
                ` : childTags.map(ct => {
                  const childTaskCount = (allLoadedTasks || []).filter(task => {
                    let taskTags = [];
                    try { taskTags = typeof task.tags === 'string' ? JSON.parse(task.tags) : (task.tags || []); } catch(e) {}
                    return taskTags.includes(ct.label) || task.swimlane === ct.label;
                  }).length;

                  const escapedChildId = ct.id.replace(/'/g, "\\'");
                  const escapedChildLabel = ct.label.replace(/'/g, "\\'");

                  return `
                    <div class="topology-child-item" style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:8px; padding:6px 10px; background:var(--bg-surface-elevated); border:1px solid var(--border-subtle); border-radius:var(--radius-md); transition:all 0.12s ease;">
                      <div style="display:flex; flex-wrap:wrap; align-items:center; gap:8px; flex:1; min-width:0; max-width:100%;">
                        <span style="color:var(--text-muted); font-size:13px; font-family:monospace;">└──</span>
                        <div style="width:11px; height:11px; border-radius:50%; background:${ct.color}; cursor:pointer; flex-shrink:0;" onclick="window.cycleTagColor('${escapedChildId}')" title="Change color"></div>
                        <input type="text" class="tag-inline-rename-input" value="${ct.label}" onchange="window.updateTagLabel('${escapedChildId}', this.value)" style="font-weight:600; font-size:12px; flex:1 1 100px; min-width:0;" title="Rename the sub-tag">
                        <span style="font-size:9px; color:var(--text-muted); background:var(--bg-surface); padding:1px 5px; border-radius:3px; border:1px solid var(--border-subtle);">SUB-WORKSTREAM</span>
                        <span style="font-size:10.5px; color:var(--brand-amber); cursor:pointer;" onclick="window.filterByTag('${escapedChildLabel}')" title="Filter">${childTaskCount} tasks</span>
                      </div>
                      <div class="topology-child-actions" style="display:flex; align-items:center; gap:6px;">
                        <select onchange="window.updateTagParent('${escapedChildId}', this.value)" class="workspace-select-btn" style="padding:2px 6px; font-size:10.5px;" title="Change parent project">
                          ${rootTags.map(r => `<option value="${r.id}" ${r.id===rt.id?'selected':''}>Parent: ${r.label}</option>`).join('')}
                        </select>
                        <button class="btn-icon-subtle danger" onclick="window.deleteTagDictionaryItem('${escapedChildId}')" style="width:24px; height:24px; padding:0; font-size:12px; font-weight:700; border-radius:4px;" title="Delete the sub-tag">✕</button>
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>

            </div>
          `;
        }).join('')}
      </div>

    </div>
  `;
}


function renderTopologyTreeGraph() {
  const container = document.getElementById('topology-nodes-layer');
  const svg = document.getElementById('topology-svg-canvas');
  const searchInput = document.getElementById('topology-search-input');
  const query = (searchInput?.value || '').toLowerCase().trim();

  if (!container || !svg) return;
  container.innerHTML = '';
  svg.innerHTML = `
    <defs>
      <linearGradient id="topo-grad" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#f59e0b" stop-opacity="0.6"/>
        <stop offset="100%" stop-color="#38bdf8" stop-opacity="0.8"/>
      </linearGradient>
    </defs>
  `;

  // 1. Build Groups dynamically based on topologyPivotBy
  const groups = new Map();
  if (topologyPivotBy === 'lead_role') {
    const roles = Array.from(new Set(tagDictionary.map(t => t.lead_role || 'Lead Architect')));
    roles.forEach(r => {
      groups.set(r, {
        title: r,
        icon: 'user',
        color: 'var(--brand-amber)',
        kind: 'lead_role',
        groupId: r,
        tags: tagDictionary.filter(t => (t.lead_role || 'Lead Architect') === r)
      });
    });
  } else if (topologyPivotBy === 'hierarchy') {
    // Root parent tags as hubs, with child tags nested
    const rootTags = tagDictionary.filter(t => !t.parent_tag_id || !tagDictionary.some(p => p.id === t.parent_tag_id));
    rootTags.forEach(rt => {
      const childTags = tagDictionary.filter(t => t.parent_tag_id === rt.id || t.parent_tag_id === rt.label);
      groups.set(rt.label, {
        title: `${rt.label} (Domain Hub)`,
        icon: 'target',
        color: rt.color || 'var(--brand-amber)',
        kind: 'hierarchy',
        groupId: rt.id,
        tags: [rt, ...childTags]
      });
    });
  } else {
    // 'category' (default)
    categoryDictionary.forEach(cat => {
      groups.set(cat.label, {
        title: cat.label,
        icon: cat.icon || 'target',
        color: cat.color || 'var(--brand-amber)',
        kind: 'category',
        groupId: cat.id,
        tags: tagDictionary.filter(t => {
          const c = (t.category === 'project' || !t.category) ? 'initiative' : t.category;
          return c === cat.id;
        })
      });
    });
    const uncat = tagDictionary.filter(t => {
      const c = (t.category === 'project' || !t.category) ? 'initiative' : t.category;
      return !categoryDictionary.some(cd => cd.id === c);
    });
    if (uncat.length) {
      groups.set('General & Other Tags', {
        title: 'General & Other Tags',
        icon: 'tag',
        color: '#64748b',
        kind: 'general',
        groupId: 'general',
        tags: uncat
      });
    }
  }

  let groupY = 40;
  const hubX = 40;
  const tagColX = 360;
  const taskColX = 740;

  groups.forEach((groupData) => {
    const matchingTags = groupData.tags.filter(t => !query || t.label.toLowerCase().includes(query) || (t.meta_tags || []).some(m => m.toLowerCase().includes(query)));
    if (!matchingTags.length && query) return;
    if (!matchingTags.length && !query && topologyPivotBy !== 'category') return;

    const groupStartY = groupY;

    // Render Group Hub Node
    const hubNode = document.createElement('div');
    hubNode.className = 'topology-hub-node';
    hubNode.style.left = `${hubX}px`;
    hubNode.style.top = `${groupStartY}px`;
    hubNode.innerHTML = `
      <div style="font-weight:700; font-size:13px; color:${groupData.color}; display:flex; align-items:center; gap:6px;">
        <span style="display:flex; align-items:center;">${window.getLineIcon(groupData.icon || 'target', 13)}</span>
        <span>${groupData.title}</span>
      </div>
      <div style="font-size:10.5px; color:var(--text-muted);">${matchingTags.length} active tags</div>
    `;
    hubNode.ondragover = (e) => {
      const hasTagPayload = (e.dataTransfer.types || []).includes('text/tag-id') || window.__draggedTagId;
      if (!hasTagPayload) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      hubNode.classList.add('drag-over');
    };
    hubNode.ondragleave = () => hubNode.classList.remove('drag-over');
    hubNode.ondrop = (e) => {
      const tagId = e.dataTransfer.getData('text/tag-id') || window.__draggedTagId;
      window.__draggedTagId = null;
      if (!tagId) return;
      e.preventDefault();
      hubNode.classList.remove('drag-over');
      window.moveTagToGroup(tagId, groupData.kind, groupData.groupId, groupData.title);
    };
    container.appendChild(hubNode);

    let currentTagY = groupStartY;

    matchingTags.forEach(tag => {
      // Find connected active tasks
      const connectedTasks = (allLoadedTasks || activeTasks || []).filter(task => {
        let taskTags = [];
        try { taskTags = typeof task.tags === 'string' ? JSON.parse(task.tags) : (task.tags || []); } catch (e) {}
        return taskTags.includes(tag.label) || taskTags.includes(tag.id) || (task.swimlane && task.swimlane.toLowerCase().includes(tag.label.toLowerCase()));
      });

      const tagNode = document.createElement('div');
      tagNode.className = 'topology-tag-node';
      tagNode.id = `topo-node-${tag.id}`;
      tagNode.style.left = `${tagColX}px`;
      tagNode.style.top = `${currentTagY}px`;
      tagNode.style.borderColor = tag.color;
      tagNode.draggable = true;
      tagNode.ondragstart = (e) => {
        e.dataTransfer.setData('text/tag-id', tag.id);
        e.dataTransfer.effectAllowed = 'move';
        window.__draggedTagId = tag.id;
      };
      tagNode.ondragend = () => { window.__draggedTagId = null; };

      // Meta-tags HTML
      const metaPills = (tag.meta_tags || []).map(m => `
        <span style="font-size:9.5px; background:rgba(255,255,255,0.06); padding:1px 5px; border-radius:3px; color:var(--text-muted);">#${m}</span>
      `).join('');

      tagNode.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <div style="display:flex; align-items:center; gap:6px;">
            <span style="width:10px; height:10px; border-radius:50%; background:${tag.color};"></span>
            <span style="font-weight:700; font-size:12.5px;">${tag.label}</span>
          </div>
          <span style="font-size:10px; font-weight:700; background:${tag.color}25; color:${tag.color}; padding:2px 6px; border-radius:10px;">${connectedTasks.length} tasks</span>
        </div>
        <div style="display:flex; align-items:center; gap:6px; font-size:11px; color:var(--text-secondary);">
          <span style="display:inline-flex; align-items:center; gap:3px;">${window.getLineIcon('user', 11)} ${tag.lead_user || 'Vlad'}</span>
          <span style="font-size:9.5px; opacity:0.8;">(${tag.lead_role || 'Lead Architect'})</span>
        </div>
        ${metaPills ? `<div style="display:flex; gap:4px; flex-wrap:wrap; margin-top:2px;">${metaPills}</div>` : ''}
        <div style="display:flex; gap:6px; margin-top:4px;">
          <button class="btn-secondary" style="padding:1px 6px; font-size:10.5px; display:inline-flex; align-items:center; gap:3px;" onclick="event.stopPropagation(); window.openEditTagTopologyModal('${tag.id}')">${window.getLineIcon('settings', 10)} Configure</button>
          <button class="btn-secondary" style="padding:1px 6px; font-size:10.5px; display:inline-flex; align-items:center; gap:3px;" onclick="event.stopPropagation(); window.quickAddTask('todo')">${window.getLineIcon('plus', 10)} Task</button>
        </div>
      `;

      tagNode.onclick = () => window.openEditTagTopologyModal(tag.id);

      // Interactive hover dependency delight
      tagNode.onmouseenter = () => {
        const allNodes = container.querySelectorAll('.topology-tag-node, .topology-task-leaf, .topology-group-hub');
        const allPaths = svgCanvas.querySelectorAll('path');
        allNodes.forEach(n => n.classList.add('topology-node-dimmed'));
        allPaths.forEach(p => p.classList.add('topology-path-dimmed'));
        tagNode.classList.remove('topology-node-dimmed');
        tagNode.classList.add('topology-node-highlighted');
        connectedTasks.forEach(ct => {
          const leaf = document.getElementById(`topo-task-${ct.id}`);
          if (leaf) {
            leaf.classList.remove('topology-node-dimmed');
            leaf.classList.add('topology-node-highlighted');
          }
          const p = document.getElementById(`topo-path-${tag.id}-${ct.id}`);
          if (p) {
            p.classList.remove('topology-path-dimmed');
            p.classList.add('topology-path-highlighted');
          }
        });
      };
      tagNode.onmouseleave = () => {
        const allNodes = container.querySelectorAll('.topology-tag-node, .topology-task-leaf, .topology-group-hub');
        const allPaths = svgCanvas.querySelectorAll('path');
        allNodes.forEach(n => { n.classList.remove('topology-node-dimmed'); n.classList.remove('topology-node-highlighted'); });
        allPaths.forEach(p => { p.classList.remove('topology-path-dimmed'); p.classList.remove('topology-path-highlighted'); });
      };

      // Drag over handler on Tag Node
      tagNode.ondragover = (e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; tagNode.classList.add('drag-over'); };
      tagNode.ondragleave = () => tagNode.classList.remove('drag-over');
      tagNode.ondrop = async (e) => {
        e.preventDefault();
        tagNode.classList.remove('drag-over');
        const draggedTagId = e.dataTransfer.getData('text/tag-id') || window.__draggedTagId;
        window.__draggedTagId = null;
        if (draggedTagId && draggedTagId !== tag.id) {
          if (topologyPivotBy === 'hierarchy') {
            const targetIsChild = tag.parent_tag_id && tagDictionary.some(p => p.id === tag.parent_tag_id);
            const destId = targetIsChild ? tag.parent_tag_id : tag.id;
            const destTag = tagDictionary.find(t => t.id === destId);
            window.moveTagToGroup(draggedTagId, 'hierarchy', destId, destTag ? destTag.label : tag.label);
          } else if (topologyPivotBy === 'lead_role') {
            window.moveTagToGroup(draggedTagId, 'lead_role', tag.lead_role || 'Lead Architect', tag.lead_role || 'Lead Architect');
          } else {
            const catId = categoryDictionary.some(c => c.id === ((tag.category === 'project' || !tag.category) ? 'initiative' : tag.category)) ? ((tag.category === 'project' || !tag.category) ? 'initiative' : tag.category) : 'initiative';
            if (catId === 'general') {
              window.moveTagToGroup(draggedTagId, 'general', 'general', 'General & Other Tags');
            } else {
              window.moveTagToGroup(draggedTagId, 'category', catId, window.getCategoryMeta(catId).label);
            }
          }
          return;
        }
        const taskId = e.dataTransfer.getData('text/plain') || window.__draggedTaskId;
        if (taskId) {
          const targetTask = (allLoadedTasks || []).find(t => t.id === taskId);
          if (targetTask) {
            let taskTags = [];
            try { taskTags = typeof targetTask.tags === 'string' ? JSON.parse(targetTask.tags) : (targetTask.tags || []); } catch (err) {}
            if (!taskTags.includes(tag.label)) {
              taskTags.push(tag.label);
              targetTask.tags = taskTags;
              await fetch(`/api/workspaces/${activeWorkspaceId}/tasks/${taskId}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ tags: JSON.stringify(taskTags) })
              }).catch(() => {});
              showToast(`Allocated tag "${tag.label}" to "${targetTask.title}"!`, 'success');
              loadTasks();
              renderTagTopologyView();
            }
          }
        }
      };

      container.appendChild(tagNode);

      // Draw SVG connector line from Hub Node to Tag Node
      const hubRectY = groupStartY + 25;
      const tagRectY = currentTagY + 25;
      const hubEdgeX = hubX + 220;
      const tagEdgeX = tagColX;
      const dx1 = Math.max(30, (tagEdgeX - hubEdgeX) / 2);

      const path1 = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path1.setAttribute('d', `M ${hubEdgeX} ${hubRectY} C ${hubEdgeX + dx1} ${hubRectY}, ${tagEdgeX - dx1} ${tagRectY}, ${tagEdgeX} ${tagRectY}`);
      path1.setAttribute('stroke', tag.color || '#f59e0b');
      path1.setAttribute('stroke-width', '2');
      path1.setAttribute('stroke-dasharray', '4,4');
      path1.setAttribute('fill', 'none');
      path1.setAttribute('opacity', '0.75');
      svg.appendChild(path1);

      // Render Connected Task Nodes
      let taskY = currentTagY;
      const visibleTasks = connectedTasks.slice(0, 4);
      visibleTasks.forEach(task => {
        const taskPill = document.createElement('div');
        taskPill.className = 'topology-task-pill';
        taskPill.style.position = 'absolute';
        taskPill.style.left = `${taskColX}px`;
        taskPill.style.top = `${taskY}px`;
        taskPill.style.minWidth = '220px';
        taskPill.draggable = true;
        taskPill.ondragstart = (e) => window.setDraggedTask(e, task.id, 'topology');
        taskPill.onclick = () => openTaskDrawer(task);

        taskPill.innerHTML = `
          <span style="font-size:10px; font-weight:700; color:var(--brand-amber);">[${(task.priority || 'MED').toUpperCase()}]</span>
          <span style="flex:1; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${task.title}</span>
          <span style="font-size:10px; color:var(--text-muted);">${(task.status || 'todo').toUpperCase()}</span>
        `;
        container.appendChild(taskPill);

        const tagRightX = tagColX + 210;
        const taskLeftX = taskColX;
        const dx2 = Math.max(20, (taskLeftX - tagRightX) / 2);

        const path2 = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path2.setAttribute('d', `M ${tagRightX} ${tagRectY} C ${tagRightX + dx2} ${tagRectY}, ${taskLeftX - dx2} ${taskY + 14}, ${taskLeftX} ${taskY + 14}`);
        path2.setAttribute('stroke', tag.color || '#38bdf8');
        path2.setAttribute('stroke-width', '1.5');
        path2.setAttribute('fill', 'none');
        path2.setAttribute('opacity', '0.6');
        svg.appendChild(path2);

        taskY += 36;
      });

      currentTagY = Math.max(currentTagY + 110, taskY + 20);
    });

    groupY = Math.max(groupY + 180, currentTagY + 40);
  });
}

function renderTopologyMatrix() {
  const container = document.getElementById('topology-matrix-container');
  if (!container) return;
  container.innerHTML = '';

  let cols = [];
  if (topologyPivotBy === 'lead_role') {
    const roles = Array.from(new Set(tagDictionary.map(t => t.lead_role || 'Lead Architect')));
    cols = roles.map(r => ({
      id: r,
      label: r,
      color: '#f59e0b',
      icon: 'user',
      tags: tagDictionary.filter(t => (t.lead_role || 'Lead Architect') === r)
    }));
  } else if (topologyPivotBy === 'hierarchy') {
    const rootTags = tagDictionary.filter(t => !t.parent_tag_id || !tagDictionary.some(p => p.id === t.parent_tag_id));
    cols = rootTags.map(rt => ({
      id: rt.id,
      label: rt.label,
      color: rt.color || '#f59e0b',
      icon: 'target',
      tags: [rt, ...tagDictionary.filter(t => t.parent_tag_id === rt.id || t.parent_tag_id === rt.label)]
    }));
  } else {
    cols = categoryDictionary.map(cat => ({
      id: cat.id,
      label: cat.label,
      color: cat.color,
      icon: cat.icon || 'target',
      tags: tagDictionary.filter(t => {
        const c = (t.category === 'project' || !t.category) ? 'initiative' : t.category;
        return c === cat.id;
      })
    }));
  }

  cols.forEach(colData => {
    const col = document.createElement('div');
    col.className = 'topology-matrix-col';
    const catIconSvg = window.getLineIcon(colData.icon || 'target', 14);

    col.innerHTML = `
      <div class="topology-matrix-header">
        <div style="display:flex; align-items:center; gap:6px;">
          <span style="color:${colData.color}; display:flex; align-items:center;">${catIconSvg}</span>
          <span>${colData.label}</span>
        </div>
        <div style="display:flex; align-items:center; gap:6px;">
          <span style="font-size:11px; background:var(--bg-surface-elevated); padding:2px 8px; border-radius:10px; color:var(--text-muted);">${colData.tags.length}</span>
          <button class="btn-icon-subtle" onclick="openCategoryManagerModal()" title="Edit Category" style="padding:2px 4px; display:inline-flex; align-items:center;">${window.getLineIcon('settings', 11)}</button>
        </div>
      </div>
      <div class="topology-matrix-cards" id="topo-matrix-cards-${colData.id}"></div>
    `;

    const cardsContainer = col.querySelector('.topology-matrix-cards');
    if (cardsContainer) {
      cardsContainer.ondragover = (e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; };
      cardsContainer.ondrop = (e) => {
        e.preventDefault();
        const tagId = e.dataTransfer.getData('text/tag-id') || window.__draggedTagId;
        window.__draggedTagId = null;
        if (tagId) {
          const tag = tagDictionary.find(t => t.id === tagId);
          if (tag) {
            if (topologyPivotBy === 'category') {
              window.moveTagToGroup(tag.id, 'category', colData.id, colData.label);
            } else if (topologyPivotBy === 'lead_role') {
              window.moveTagToGroup(tag.id, 'lead_role', colData.id, colData.label);
            } else if (topologyPivotBy === 'hierarchy') {
              window.moveTagToGroup(tag.id, 'hierarchy', colData.id, colData.label);
            }
          }
        }
      };

      colData.tags.forEach(tag => {
        const card = document.createElement('div');
        card.className = 'topology-card';
        card.draggable = true;
        card.ondragstart = (e) => {
          e.dataTransfer.setData('text/tag-id', tag.id);
          e.dataTransfer.effectAllowed = 'move';
          window.__draggedTagId = tag.id;
        };
        card.ondragend = () => { window.__draggedTagId = null; };
        card.onclick = () => window.openEditTagTopologyModal(tag.id);

        const connectedCount = (allLoadedTasks || []).filter(task => {
          let taskTags = [];
          try { taskTags = typeof task.tags === 'string' ? JSON.parse(task.tags) : (task.tags || []); } catch (err) {}
          return taskTags.includes(tag.label);
        }).length;

        card.innerHTML = `
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
            <div style="display:flex; align-items:center; gap:6px;">
              <span style="width:9px; height:9px; border-radius:50%; background:${tag.color};"></span>
              <span style="font-weight:700; font-size:12.5px;">${tag.label}</span>
            </div>
            <span style="font-size:10px; background:${tag.color}20; color:${tag.color}; padding:2px 6px; border-radius:10px;">${connectedCount} tasks</span>
          </div>
          <div style="display:flex; align-items:center; gap:4px; font-size:11px; color:var(--text-secondary); margin-bottom:6px;">
            <span style="display:inline-flex; align-items:center; gap:3px;">${window.getLineIcon('user', 10)} ${tag.lead_user || 'Vlad'}</span>
            <span style="font-size:9.5px; opacity:0.8;">(${tag.lead_role || 'Lead Architect'})</span>
          </div>
          ${(tag.meta_tags || []).length ? `
            <div style="display:flex; gap:4px; flex-wrap:wrap;">
              ${tag.meta_tags.map(m => `<span style="font-size:9.5px; background:rgba(255,255,255,0.05); padding:1px 5px; border-radius:3px; color:var(--text-muted);">#${m}</span>`).join('')}
            </div>
          ` : ''}
        `;
        cardsContainer.appendChild(card);
      });
    }

    container.appendChild(col);
  });
}

function renderTopologyCatalog() {
  const container = document.getElementById('topology-catalog-container');
  if (!container) return;

  container.innerHTML = `
    <div style="background:var(--bg-surface-elevated); border:1px solid var(--border-default); border-radius:var(--radius-lg); overflow:hidden;">
      <table class="task-table" style="width:100%;">
        <thead>
          <tr>
            <th>Tag / Label</th>
            <th>Meta-Category</th>
            <th>Lead Owner & Role</th>
            <th>Parent Tag</th>
            <th>Linked Tasks</th>
            <th style="text-align:right;">Actions</th>
          </tr>
        </thead>
        <tbody>
          ${tagDictionary.map(tag => {
            const connectedCount = (allLoadedTasks || []).filter(task => {
              let taskTags = [];
              try { taskTags = typeof task.tags === 'string' ? JSON.parse(task.tags) : (task.tags || []); } catch (err) {}
              return taskTags.includes(tag.label) || task.swimlane === tag.label;
            }).length;

            const escapedTagId = tag.id.replace(/'/g, "\\'");
            const escapedLabel = tag.label.replace(/'/g, "\\'");

            return `
              <tr>
                <td>
                  <div style="display:flex; align-items:center; gap:8px;">
                    <div style="width:12px; height:12px; border-radius:50%; background:${tag.color}; cursor:pointer; flex-shrink:0; border:2px solid var(--bg-surface);" onclick="window.cycleTagColor('${escapedTagId}')" title="Click to change color"></div>
                    <input type="text" class="tag-inline-rename-input" value="${tag.label}" onchange="window.updateTagLabel('${escapedTagId}', this.value)" style="font-weight:600; font-size:12.5px; width:180px;" title="Click to rename tag">
                  </div>
                </td>
                <td>
                  <select aria-label="Tag category" onchange="window.updateTagCategory('${escapedTagId}', this.value)" class="workspace-select-btn" style="padding:2px 6px; font-size:11.5px;">
                    ${categoryDictionary.map(c => `<option value="${c.id}" ${((tag.category === 'project' || !tag.category) ? 'initiative' : tag.category) === c.id ? 'selected' : ''}>${c.label}</option>`).join('')}
                  </select>
                </td>
                <td>
                  <select aria-label="Tag lead role" onchange="window.updateTagRole('${escapedTagId}', this.value)" class="workspace-select-btn" style="padding:2px 6px; font-size:11.5px;">
                    ${Array.from(new Set([
                      tag.lead_role || 'Lead Architect',
                      'Lead Architect',
                      'Engineering Lead',
                      'Product Manager',
                      'Security Officer',
                      ...(teamMembers || []).map(m => m.name)
                    ])).filter(Boolean).map(r => `<option value="${r}" ${(tag.lead_role || 'Lead Architect') === r ? 'selected' : ''}>${r}</option>`).join('')}
                  </select>
                </td>
                <td>
                  <select onchange="window.moveTagToGroup('${escapedTagId}', 'hierarchy', this.value || null)" class="workspace-select-btn" style="padding:2px 6px; font-size:11.5px;" title="Change parent tag">
                    <option value="" ${!tag.parent_tag_id ? 'selected' : ''}>- (root)</option>
                    ${tagDictionary.filter(r => r.id !== tag.id).map(r => `<option value="${r.id}" ${r.id === tag.parent_tag_id ? 'selected' : ''}>${r.label}</option>`).join('')}
                  </select>
                </td>
                <td>
                  <span style="font-weight:700; color:var(--brand-amber); cursor:pointer; font-size:11.5px; padding:2px 6px; border-radius:4px; background:var(--brand-amber-tint);" onclick="window.filterByTag('${escapedLabel}')" title="Click to filter workspace for this tag">${connectedCount} tasks</span>
                </td>
                <td style="text-align:right;">
                  <div style="display:inline-flex; align-items:center; gap:4px;">
                    <button class="btn-secondary" style="padding:2px 8px; font-size:11px;" onclick="window.openEditTagTopologyModal('${escapedTagId}')">Full Details</button>
                    <button class="btn-icon-subtle danger" onclick="window.deleteTagDictionaryItem('${escapedTagId}')" style="width:24px; height:24px; padding:0; font-size:12px; font-weight:700; border-radius:4px;" title="Delete Tag">✕</button>
                  </div>
                </td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    </div>
  `;
}

window.filterByTag = (tag) => {
  activeTagFilters.clear();
  activeTagFilters.add(tag);
  switchView('kanban');
  applyFiltersAndRender();
  showToast(`Filtering enabled for "${tag}"`, 'info');
};

window.openCreateTagTopologyModal = () => {
  activeEditingTopoTagId = null;
  currentTopoMetaTags = [];
  currentTopoTagColor = TASK_COLORS[0];

  const title = document.getElementById('tag-topology-modal-title');
  if (title) title.innerText = '+ Create New Topology Tag';
  const idEl = document.getElementById('topo-tag-id');
  if (idEl) idEl.value = '';
  const labelEl = document.getElementById('topo-tag-label');
  if (labelEl) labelEl.value = '';
  const userEl = document.getElementById('topo-tag-lead-user');
  if (userEl) userEl.value = 'Vlad';
  const roleEl = document.getElementById('topo-tag-lead-role');
  if (roleEl) roleEl.value = 'Lead Architect';
  const descEl = document.getElementById('topo-tag-description');
  if (descEl) descEl.value = '';
  const delBtn = document.getElementById('btn-topo-delete-tag');
  if (delBtn) delBtn.style.display = 'none';

  populateCategoryDropdowns();
  populateTopologyParentSelect('');
  renderTopologyColors();
  renderTopologyMetaTagsList();

  const modal = document.getElementById('tag-topology-editor-modal');
  if (modal) {
    modal.classList.add('active');
    modal.style.display = 'flex';
  }
};

window.openEditTagTopologyModal = (tagId) => {
  const tag = tagDictionary.find(t => t.id === tagId);
  if (!tag) return;

  activeEditingTopoTagId = tagId;
  currentTopoMetaTags = [...(tag.meta_tags || [])];
  currentTopoTagColor = tag.color || '#3b82f6';

  const title = document.getElementById('tag-topology-modal-title');
  if (title) title.innerText = `Configure Tag Topology: "${tag.label}"`;
  const idEl = document.getElementById('topo-tag-id');
  if (idEl) idEl.value = tag.id;
  const labelEl = document.getElementById('topo-tag-label');
  if (labelEl) labelEl.value = tag.label;
  const userEl = document.getElementById('topo-tag-lead-user');
  if (userEl) userEl.value = tag.lead_user || 'Vlad';
  const roleEl = document.getElementById('topo-tag-lead-role');
  if (roleEl) roleEl.value = tag.lead_role || 'Lead Architect';
  const descEl = document.getElementById('topo-tag-description');
  if (descEl) descEl.value = tag.description || '';
  const delBtn = document.getElementById('btn-topo-delete-tag');
  if (delBtn) delBtn.style.display = 'inline-block';

  populateCategoryDropdowns(((tag.category === 'project' || !tag.category) ? 'initiative' : tag.category));
  populateTopologyParentSelect(tag.parent_tag_id || '', tag.id);
  renderTopologyColors();
  renderTopologyMetaTagsList();

  const modal = document.getElementById('tag-topology-editor-modal');
  if (modal) {
    modal.classList.add('active');
    modal.style.display = 'flex';
  }
};

window.closeTagTopologyModal = () => {
  const modal = document.getElementById('tag-topology-editor-modal');
  if (modal) {
    modal.classList.remove('active');
    modal.style.display = 'none';
  }
};

function populateTopologyParentSelect(selectedParentId, currentTagId = '') {
  const select = document.getElementById('topo-tag-parent');
  if (!select) return;

  const availableParents = tagDictionary.filter(t => t.id !== currentTagId);
  select.innerHTML = '<option value="">None (Top-Level Root Tag)</option>' + availableParents.map(t => {
    const catMeta = window.getCategoryMeta(t.category);
    return `<option value="${t.id}" ${t.id === selectedParentId ? 'selected' : ''}>${t.label} (${catMeta.label})</option>`;
  }).join('');
}

function renderTopologyColors() {
  const container = document.getElementById('topo-tag-colors');
  if (!container) return;
  container.innerHTML = TASK_COLORS.map(c => `
    <span class="task-color-dot ${c === currentTopoTagColor ? 'active' : ''}" style="background:${c}; cursor:pointer;" onclick="setTopologyTagColor('${c}')"></span>
  `).join('');
}

window.setTopologyTagColor = (color) => {
  currentTopoTagColor = color;
  renderTopologyColors();
};

function renderTopologyMetaTagsList() {
  const container = document.getElementById('topo-meta-tags-container');
  if (!container) return;
  container.innerHTML = currentTopoMetaTags.map((meta, idx) => `
    <span class="tag-badge-removable" style="background:var(--brand-amber-tint); color:var(--brand-amber); border:1px solid rgba(245,158,11,0.3); padding:2px 8px; border-radius:4px;">
      <span>#${meta}</span>
      <span class="tag-remove-x" onclick="removeMetaTagFromCurrent(${idx})">×</span>
    </span>
  `).join('');
}

window.addMetaTagToCurrent = () => {
  const input = document.getElementById('topo-new-metatag');
  const val = (input?.value || '').replace(/^#/, '').trim();
  if (val && !currentTopoMetaTags.includes(val)) {
    currentTopoMetaTags.push(val);
    if (input) input.value = '';
    renderTopologyMetaTagsList();
  }
};

window.removeMetaTagFromCurrent = (idx) => {
  currentTopoMetaTags.splice(idx, 1);
  renderTopologyMetaTagsList();
};

window.saveTagTopologyModal = () => {
  const label = document.getElementById('topo-tag-label')?.value?.trim();
  if (!label) return;

  const category = document.getElementById('topo-tag-category')?.value || 'initiative';
  const lead_user = document.getElementById('topo-tag-lead-user')?.value || 'Vlad';
  const lead_role = document.getElementById('topo-tag-lead-role')?.value || 'Lead Architect';
  const parent_tag_id = document.getElementById('topo-tag-parent')?.value || null;
  const description = document.getElementById('topo-tag-description')?.value || '';

  if (activeEditingTopoTagId) {
    const tag = tagDictionary.find(t => t.id === activeEditingTopoTagId);
    if (tag) {
      tag.label = label;
      tag.color = currentTopoTagColor;
      tag.category = category;
      tag.lead_user = lead_user;
      tag.lead_role = lead_role;
      tag.parent_tag_id = parent_tag_id;
      tag.meta_tags = [...currentTopoMetaTags];
      tag.description = description;
    }
  } else {
    const newId = `tag_${Date.now()}`;
    tagDictionary.push({
      id: newId,
      label,
      color: currentTopoTagColor,
      category,
      lead_user,
      lead_role,
      parent_tag_id,
      meta_tags: [...currentTopoMetaTags],
      description
    });
  }

  saveTagDictionary();
  closeTagTopologyModal();
  showToast(`Saved Tag Topology: "${label}"`, 'success');
  renderTagTopologyView();
  applyFiltersAndRender();
};

window.deleteCurrentTopologyTag = () => {
  if (!activeEditingTopoTagId) return;
  tagDictionary = tagDictionary.filter(t => t.id !== activeEditingTopoTagId);
  saveTagDictionary();
  closeTagTopologyModal();
  showToast('Deleted tag from dictionary', 'info');
  renderTagTopologyView();
  applyFiltersAndRender();
};

// ==========================================================================
// 12. CATEGORY MANAGER MODAL (ADD, EDIT, DELETE CATEGORIES)
// ==========================================================================
let currentEditingCategoryId = null;
let currentCatColor = '#f59e0b';

window.openCategoryManagerModal = () => {
  currentEditingCategoryId = null;
  currentCatColor = TASK_COLORS[0];
  resetCategoryModalForm();
  renderCategoryManagerList();
  renderCategoryColors();

  const modal = document.getElementById('category-manager-modal');
  if (modal) {
    modal.classList.add('active');
    modal.style.display = 'flex';
  }
};

window.closeCategoryManagerModal = () => {
  const modal = document.getElementById('category-manager-modal');
  if (modal) {
    modal.classList.remove('active');
    modal.style.display = 'none';
  }
};

function resetCategoryModalForm() {
  currentEditingCategoryId = null;
  const title = document.getElementById('cat-editor-form-title');
  if (title) title.innerText = '+ Add New Category';
  const idEl = document.getElementById('edit-cat-id');
  if (idEl) idEl.value = '';
  const labelEl = document.getElementById('new-cat-label');
  if (labelEl) labelEl.value = '';
  const descEl = document.getElementById('new-cat-desc');
  if (descEl) descEl.value = '';
  const iconEl = document.getElementById('new-cat-icon');
  if (iconEl) iconEl.value = 'target';
}

function renderCategoryColors() {
  const container = document.getElementById('new-cat-colors');
  if (!container) return;
  container.innerHTML = TASK_COLORS.map(c => `
    <span class="task-color-dot ${c === currentCatColor ? 'active' : ''}" style="background:${c}; cursor:pointer;" onclick="setCategoryColor('${c}')"></span>
  `).join('');
}

window.setCategoryColor = (c) => {
  currentCatColor = c;
  renderCategoryColors();
};

function renderCategoryManagerList() {
  const listEl = document.getElementById('category-manager-list');
  if (!listEl) return;

  listEl.innerHTML = categoryDictionary.map(cat => {
    const count = tagDictionary.filter(t => ((t.category === 'project' || !t.category) ? 'initiative' : t.category) === cat.id).length;
    const iconSvg = window.getLineIcon(cat.icon || 'target', 14);

    return `
      <div style="display:flex; justify-content:space-between; align-items:center; background:var(--bg-surface); border:1px solid var(--border-default); border-radius:var(--radius-md); padding:10px 12px;">
        <div style="display:flex; align-items:center; gap:10px;">
          <span style="color:${cat.color}; display:flex; align-items:center;">${iconSvg}</span>
          <div>
            <div style="display:flex; align-items:center; gap:6px;">
              <span style="font-weight:700; font-size:12.5px;">${cat.label}</span>
              <span style="font-size:10px; background:${cat.color}20; color:${cat.color}; padding:1px 6px; border-radius:8px;">${count} tags</span>
            </div>
            <div style="font-size:11px; color:var(--text-muted);">${cat.description || 'No description'}</div>
          </div>
        </div>
        <div style="display:flex; align-items:center; gap:6px;">
          <button class="btn-secondary" style="padding:2px 8px; font-size:11px;" onclick="editCategoryInModal('${cat.id}')">Edit</button>
          <button class="btn-secondary" style="padding:2px 8px; font-size:11px; color:var(--accent-clay);" onclick="deleteCategory('${cat.id}')" ${categoryDictionary.length <= 1 ? 'disabled' : ''}>Delete</button>
        </div>
      </div>
    `;
  }).join('');
}

window.editCategoryInModal = (catId) => {
  const cat = categoryDictionary.find(c => c.id === catId);
  if (!cat) return;

  currentEditingCategoryId = cat.id;
  currentCatColor = cat.color || '#f59e0b';

  const title = document.getElementById('cat-editor-form-title');
  if (title) title.innerText = `Edit Category: "${cat.label}"`;
  const idEl = document.getElementById('edit-cat-id');
  if (idEl) idEl.value = cat.id;
  const labelEl = document.getElementById('new-cat-label');
  if (labelEl) labelEl.value = cat.label;
  const descEl = document.getElementById('new-cat-desc');
  if (descEl) descEl.value = cat.description || '';
  const iconEl = document.getElementById('new-cat-icon');
  if (iconEl) iconEl.value = cat.icon || 'target';

  renderCategoryColors();
  const modal = document.getElementById('category-manager-modal');
  if (modal && modal.style.display !== 'flex') {
    modal.classList.add('active');
    modal.style.display = 'flex';
  }
};

window.saveCategoryFromModal = () => {
  const label = document.getElementById('new-cat-label')?.value?.trim();
  if (!label) return;

  const desc = document.getElementById('new-cat-desc')?.value?.trim() || '';
  const icon = document.getElementById('new-cat-icon')?.value || 'target';

  if (currentEditingCategoryId) {
    const cat = categoryDictionary.find(c => c.id === currentEditingCategoryId);
    if (cat) {
      cat.label = label;
      cat.description = desc;
      cat.icon = icon;
      cat.color = currentCatColor;
    }
  } else {
    const newId = `cat_${Date.now()}`;
    categoryDictionary.push({
      id: newId,
      label,
      description: desc,
      icon,
      color: currentCatColor
    });
  }

  saveCategoryDictionary();
  resetCategoryModalForm();
  renderCategoryManagerList();
  showToast(`Saved Category: "${label}"`, 'success');
};

window.deleteCategory = (catId) => {
  if (categoryDictionary.length <= 1) {
    showToast('Cannot delete the only remaining category', 'danger');
    return;
  }
  const fallbackCat = categoryDictionary.find(c => c.id !== catId)?.id || 'initiative';
  tagDictionary.forEach(t => {
    if (t.category === catId) t.category = fallbackCat;
  });
  saveTagDictionary();

  categoryDictionary = categoryDictionary.filter(c => c.id !== catId);
  saveCategoryDictionary();
  resetCategoryModalForm();
  renderCategoryManagerList();
  showToast('Category deleted and tags reallocated', 'info');
};

function populateCategoryDropdowns(selectedCatId = '') {
  const topoSelect = document.getElementById('topo-tag-category');
  if (topoSelect) {
    const rawVal = selectedCatId || topoSelect.value;
    const curVal = (rawVal === 'project' || !rawVal) ? 'initiative' : rawVal;
    topoSelect.innerHTML = categoryDictionary.map(c => `
      <option value="${c.id}" ${c.id === curVal ? 'selected' : ''}>${c.label}</option>
    `).join('');
  }
}
window.populateCategoryDropdowns = populateCategoryDropdowns;

// 12. SIDEBAR REORDERING DRAG & DROP ENGINE
const SIDEBAR_PHASE_FALLBACK_MAP = {
  'nav-board': 'ideate',
  'nav-page': 'ideate',
  'nav-docs': 'ideate',
  'nav-gantt': 'ideate',
  'nav-kanban': 'execute',
  'nav-list': 'execute',
  'nav-calendar': 'execute',
  'nav-topology': 'execute',
  'nav-mcp': 'execute',
  'nav-blobs': 'execute',
  'nav-vision': 'align',
  'nav-rocks': 'align',
  'nav-scorecard': 'align',
  'nav-meetings': 'align',
  'nav-org': 'align',
  'nav-feedback': 'align',
  'nav-howto': 'align'
};

function syncSidebarPhaseStructure(container, savedOrder = null) {
  if (!container) return;
  const phases = ['ideate', 'execute', 'align'];
  const labels = Array.from(container.querySelectorAll('.sidebar-phase-label'));
  labels.forEach((lbl, idx) => {
    if (!lbl.getAttribute('data-sidebar-phase') && phases[idx]) {
      lbl.setAttribute('data-sidebar-phase', phases[idx]);
    }
  });

  const allItems = Array.from(container.querySelectorAll('.sidebar-item'));
  allItems.forEach(item => {
    if (!item.getAttribute('data-sidebar-phase') && SIDEBAR_PHASE_FALLBACK_MAP[item.id]) {
      item.setAttribute('data-sidebar-phase', SIDEBAR_PHASE_FALLBACK_MAP[item.id]);
    }
  });

  const hasSavedOrder = Array.isArray(savedOrder) && savedOrder.length > 0;
  const orderIndex = hasSavedOrder ? new Map(savedOrder.map((id, idx) => [id, idx])) : null;

  phases.forEach((phase, phaseIdx) => {
    const label = container.querySelector(`.sidebar-phase-label[data-sidebar-phase="${phase}"]`) || labels[phaseIdx];
    if (label && container.contains(label)) {
      container.appendChild(label);
    }
    const phaseItems = allItems.filter(
      item => (item.getAttribute('data-sidebar-phase') || SIDEBAR_PHASE_FALLBACK_MAP[item.id] || 'execute') === phase
    );
    if (orderIndex) {
      phaseItems.sort((a, b) => {
        const ia = orderIndex.has(a.id) ? orderIndex.get(a.id) : 9999 + allItems.indexOf(a);
        const ib = orderIndex.has(b.id) ? orderIndex.get(b.id) : 9999 + allItems.indexOf(b);
        return ia - ib;
      });
    }
    phaseItems.forEach(item => container.appendChild(item));
  });
}

function initSidebarDragAndDrop() {
  const container = document.getElementById('main-sidebar-nav') || document.querySelector('.sidebar-list');
  if (!container) return;

  // Restore saved order while preserving phase headers
  try {
    const savedOrder = JSON.parse(localStorage.getItem('pmtool_nav_order_v2') || '[]');
    if (Array.isArray(savedOrder) && savedOrder.length) {
      syncSidebarPhaseStructure(container, savedOrder);
    } else {
      syncSidebarPhaseStructure(container, null);
    }
  } catch (e) {
    syncSidebarPhaseStructure(container, null);
  }

  container.querySelectorAll('.sidebar-item').forEach(item => {
    item.setAttribute('draggable', 'true');
    if (item.dataset.dndBound === 'true') return;
    item.dataset.dndBound = 'true';

    item.addEventListener('dragstart', (e) => {
      container._draggedItem = item;
      item.classList.add('nav-dragging');
      if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', item.id);
      }
      window.__draggedViewType = item.id.replace('nav-', '');
    });

    item.addEventListener('dragend', () => {
      if (container._draggedItem) container._draggedItem.classList.remove('nav-dragging');
      container._draggedItem = null;
      container.querySelectorAll('.sidebar-item').forEach(i => i.classList.remove('drag-over-top', 'drag-over-bottom'));
    });

    item.addEventListener('dragover', (e) => {
      e.preventDefault();
      const draggedItem = container._draggedItem;
      if (!draggedItem || draggedItem === item) return;
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';

      const rect = item.getBoundingClientRect();
      const midY = rect.top + rect.height / 2;
      if (e.clientY < midY) {
        item.classList.add('drag-over-top');
        item.classList.remove('drag-over-bottom');
      } else {
        item.classList.add('drag-over-bottom');
        item.classList.remove('drag-over-top');
      }
    });

    item.addEventListener('dragleave', () => {
      item.classList.remove('drag-over-top', 'drag-over-bottom');
    });

    item.addEventListener('drop', (e) => {
      e.preventDefault();
      item.classList.remove('drag-over-top', 'drag-over-bottom');
      const draggedItem = container._draggedItem;
      if (!draggedItem || draggedItem === item) return;

      const targetPhase = item.getAttribute('data-sidebar-phase') || SIDEBAR_PHASE_FALLBACK_MAP[item.id];
      if (targetPhase) {
        draggedItem.setAttribute('data-sidebar-phase', targetPhase);
      }

      const rect = item.getBoundingClientRect();
      const midY = rect.top + rect.height / 2;
      if (e.clientY < midY) {
        container.insertBefore(draggedItem, item);
      } else {
        container.insertBefore(draggedItem, item.nextSibling);
      }

      syncSidebarPhaseStructure(container, null);
      const order = Array.from(container.querySelectorAll('.sidebar-item')).map(i => i.id);
      localStorage.setItem('pmtool_nav_order_v2', JSON.stringify(order));
      showToast('Sidebar navigation reordered', 'info');
    });
  });
}
window.initSidebarDragAndDrop = initSidebarDragAndDrop;

// Auto-initialize sidebar drag and drop
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => initSidebarDragAndDrop());
} else {
  initSidebarDragAndDrop();
}

