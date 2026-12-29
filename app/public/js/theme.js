/**
 * PMTool - Multi-Theme Engine & Omarchy Styling Controller
 *
 * Manages 6 Omarchy theme presets:
 * - tokyo-night (Default)
 * - catppuccin
 * - nord
 * - gruvbox
 * - solitude
 * - lumon
 */

(function(root) {
  'use strict';

  const ALLOWED_THEMES = [
    'tokyo-night',
    'catppuccin',
    'nord',
    'gruvbox',
    'solitude',
    'lumon',
    'obsidian'
  ];

  const THEME_INFO = {
    'tokyo-night': {
      name: 'Tokyo Night',
      metaColor: '#1a1b26',
      brand: '#9ece6a'
    },
    'catppuccin': {
      name: 'Catppuccin',
      metaColor: '#1e1e2e',
      brand: '#89b4fa'
    },
    'nord': {
      name: 'Nord',
      metaColor: '#2e3440',
      brand: '#81a1c1'
    },
    'gruvbox': {
      name: 'Gruvbox',
      metaColor: '#282828',
      brand: '#7daea3'
    },
    'solitude': {
      name: 'Solitude',
      metaColor: '#101315',
      brand: '#949ea5'
    },
    'lumon': {
      name: 'Lumon',
      metaColor: '#16242d',
      brand: '#8bc9eb'
    },
    'obsidian': {
      name: 'Obsidian',
      metaColor: '#08090a',
      brand: '#f59e0b'
    }
  };

  function getCurrentTheme() {
    if (typeof document !== 'undefined' && document.documentElement) {
      const current = document.documentElement.dataset.theme || document.documentElement.getAttribute('data-theme');
      if (current && ALLOWED_THEMES.includes(current)) {
        return current;
      }
    }
    try {
      const stored = localStorage.getItem('pmtool-theme') || localStorage.getItem('omarchy-site-theme');
      if (stored && ALLOWED_THEMES.includes(stored)) {
        return stored;
      }
    } catch (e) {}
    return 'tokyo-night';
  }

  function applyTheme(themeName, persist = true) {
    if (!ALLOWED_THEMES.includes(themeName)) {
      console.warn(`[ThemeEngine] Invalid theme "${themeName}", falling back to tokyo-night`);
      themeName = 'tokyo-night';
    }

    // Set DOM attributes
    if (typeof document !== 'undefined' && document.documentElement) {
      document.documentElement.setAttribute('data-theme', themeName);
      document.documentElement.dataset.theme = themeName;

      // Update meta theme-color
      const meta = document.getElementById('meta-theme-color');
      if (meta && THEME_INFO[themeName]) {
        meta.setAttribute('content', THEME_INFO[themeName].metaColor);
      }

      // Update active label in header
      const label = document.getElementById('theme-active-label');
      if (label && THEME_INFO[themeName]) {
        label.textContent = THEME_INFO[themeName].name;
      }

      // Update active item in popover
      const items = document.querySelectorAll('.theme-menu-item');
      items.forEach(item => {
        const target = item.getAttribute('data-theme-target');
        const isActive = target === themeName;
        item.classList.toggle('active', isActive);
        item.setAttribute('aria-selected', isActive ? 'true' : 'false');
      });
    }

    // Persist in localStorage
    if (persist) {
      try {
        localStorage.setItem('pmtool-theme', themeName);
      } catch (e) {
        console.warn('[ThemeEngine] Failed to write localStorage:', e);
      }
    }

    // Close menu if open
    closeThemeMenu();

    // Dispatch custom events for components (whiteboard, canvas, charts, etc.)
    if (typeof window !== 'undefined') {
      const eventDetail = {
        theme: themeName,
        info: THEME_INFO[themeName] || null
      };
      window.dispatchEvent(new CustomEvent('themechange', { detail: eventDetail }));
      window.dispatchEvent(new CustomEvent('themechanged', { detail: eventDetail }));
    }

    return themeName;
  }

  function toggleThemeMenu(e) {
    if (e && e.stopPropagation) {
      e.stopPropagation();
    }
    const popover = document.getElementById('theme-menu-popover');
    if (!popover) return;
    const isVisible = popover.style.display === 'flex';
    popover.style.display = isVisible ? 'none' : 'flex';
    if (!isVisible) popover.querySelector('.theme-menu-item.active')?.focus();
    const btn = document.getElementById('btn-theme-switcher');
    if (btn) {
      btn.setAttribute('aria-expanded', isVisible ? 'false' : 'true');
    }
  }

  function closeThemeMenu() {
    const popover = document.getElementById('theme-menu-popover');
    const restoreFocus = popover?.contains(document.activeElement);
    if (popover) {
      popover.style.display = 'none';
    }
    const btn = document.getElementById('btn-theme-switcher');
    if (btn) {
      btn.setAttribute('aria-expanded', 'false');
      if (restoreFocus) btn.focus();
    }
  }

  // Setup click-outside and keyboard listeners
  if (typeof document !== 'undefined') {
    document.addEventListener('click', function(e) {
      const wrapper = document.querySelector('.theme-switcher-wrapper');
      if (wrapper && !wrapper.contains(e.target)) {
        closeThemeMenu();
      }
    });

    document.addEventListener('keydown', function(e) {
      const menu = document.getElementById('theme-menu-popover');
      if (!menu || menu.style.display !== 'flex') return;
      if (e.key === 'Escape') {
        closeThemeMenu();
        document.getElementById('btn-theme-switcher')?.focus();
      } else if (menu.contains(e.target) && ['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) {
        e.preventDefault();
        const items = Array.from(menu.querySelectorAll('.theme-menu-item'));
        const current = items.indexOf(document.activeElement);
        const next = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1
          : (current + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
        items[next]?.focus();
      }
    });

    // Synchronize UI elements once DOM is ready
    function syncThemeUI() {
      const activeTheme = getCurrentTheme();
      const label = document.getElementById('theme-active-label');
      if (label && THEME_INFO[activeTheme]) {
        label.textContent = THEME_INFO[activeTheme].name;
      }
      const items = document.querySelectorAll('.theme-menu-item');
      items.forEach(item => {
        const target = item.getAttribute('data-theme-target');
        const isActive = target === activeTheme;
        item.classList.toggle('active', isActive);
        item.setAttribute('aria-selected', isActive ? 'true' : 'false');
      });
    }

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', syncThemeUI);
    } else {
      syncThemeUI();
    }
  }

  // Expose to window / exports
  root.ThemeEngine = {
    ALLOWED_THEMES,
    THEME_INFO,
    getCurrentTheme,
    applyTheme,
    toggleThemeMenu,
    closeThemeMenu
  };

  root.applyTheme = applyTheme;
  root.toggleThemeMenu = toggleThemeMenu;
  root.closeThemeMenu = closeThemeMenu;
  root.getCurrentTheme = getCurrentTheme;

})(typeof window !== 'undefined' ? window : globalThis);
