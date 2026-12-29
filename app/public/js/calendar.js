/**
 * ============================================================================
 * PMTOOL CALENDAR & MEETING SYNCHRONIZATION ENGINE (Milestone 2)
 * Pure Edge-Native Multi-Provider Sync, AES-256-GCM, Availability & iCal
 * Obsidian & Warm Amber Theme (#08090a, #101214, #15181b, #f59e0b)
 * ============================================================================
 */

(function () {
  'use strict';

  // Global state for Calendar Engine
  window.calendarEngineState = {
    connections: [],
    events: [],
    availabilitySlots: [],
    isLoading: false,
    selectedDate: new Date().toISOString().split('T')[0]
  };

  /**
   * Helper: Escape HTML to prevent XSS
   */
  function escapeHTML(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  /**
   * Fetch connected accounts from the backend API
   */
  async function fetchConnections() {
    try {
      const res = await fetch('/api/calendar/connections');
      if (res.ok) {
        const data = await res.json();
        window.calendarEngineState.connections = data.connections || [];
      } else {
        window.calendarEngineState.connections = [];
      }
    } catch (err) {
      console.warn('[CalendarEngine] Failed to fetch connections:', err);
      window.calendarEngineState.connections = [];
    }
    updateSyncBadge();
  }

  /**
   * Update the badge showing connected accounts count
   */
  function updateSyncBadge() {
    const badge = document.getElementById('cal-sync-count-badge');
    if (!badge) return;
    const count = window.calendarEngineState.connections.length;
    badge.textContent = count > 0 ? `${count} Connected` : 'Sync Offline';
    badge.className = `cal-sync-badge ${count > 0 ? 'connected' : 'disconnected'}`;
  }

  /**
   * Injects synchronization controls into the Apple Calendar header bar
   */
  function injectToolbarControls() {
    const monthBar = document.querySelector('.calendar-month-bar');
    if (!monthBar) return;

    let syncControls = document.getElementById('calendar-engine-sync-controls');
    if (!syncControls) {
      syncControls = document.createElement('div');
      syncControls.id = 'calendar-engine-sync-controls';
      syncControls.className = 'cal-toolbar-actions-group';
      syncControls.style.display = 'inline-flex';
      syncControls.style.alignItems = 'center';
      syncControls.style.gap = '8px';
      syncControls.style.marginLeft = '12px';

      syncControls.innerHTML = `
        <button class="cal-btn cal-btn-secondary" id="btn-cal-open-sync" onclick="window.openCalendarSyncModal()" title="Manage Calendar Integrations & Providers">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"/>
          </svg>
          <span>Sync Accounts</span>
          <span class="cal-sync-badge disconnected" id="cal-sync-count-badge" style="margin-left:4px; font-size:10px; padding:2px 6px; border-radius:10px; background:rgba(255,255,255,0.06); border:1px solid rgba(255,255,255,0.1);">0 Connected</span>
        </button>

        <button class="cal-btn cal-btn-amber" id="btn-cal-find-availability" onclick="window.openCalendarAvailabilityModal()" title="Find Mutual Free/Busy Time Slots Across Team">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="12" cy="12" r="10"></circle>
            <polyline points="12 6 12 12 16 14"></polyline>
          </svg>
          <span>Find Availability</span>
        </button>

        <button class="cal-btn cal-btn-secondary" id="btn-cal-export-ics" onclick="window.exportCalendarIcs()" title="Export RFC 5545 iCalendar (.ics) feed">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
            <polyline points="7 10 12 15 17 10"></polyline>
            <line x1="12" y1="15" x2="12" y2="3"></line>
          </svg>
          <span>Export .ICS</span>
        </button>
      `;

      // Insert right before the project filter dropdown or append to monthBar
      const rightGroup = monthBar.querySelector('div[style*="gap:8px"]') || monthBar;
      rightGroup.parentNode.insertBefore(syncControls, rightGroup);
    }
  }

  /**
   * Main entry point for initializing / rendering Calendar Engine UI
   */
  window.renderCalendarEngineUI = function () {
    injectToolbarControls();
    fetchConnections();
  };

  /**
   * Open the Calendar Integrations & Connections Modal
   */
  window.openCalendarSyncModal = async function () {
    await fetchConnections();
    const connections = window.calendarEngineState.connections || [];

    const googleConn = connections.find(c => c.provider === 'google');
    const msConn = connections.find(c => c.provider === 'microsoft');
    const mockConn = connections.find(c => c.provider === 'mock');

    const modalHtml = `
      <div class="modal-overlay cal-modal-backdrop active" id="calendar-sync-modal" role="dialog" aria-modal="true" aria-label="Calendar Sync Engine" onclick="if(event.target===this) window.closeCalendarSyncModal()">
        <div class="cal-modal-card" style="width:580px;">
          <div class="cal-modal-header">
            <div style="display:flex; align-items:center; gap:8px;">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                <line x1="16" y1="2" x2="16" y2="6"></line>
                <line x1="8" y1="2" x2="8" y2="6"></line>
                <line x1="3" y1="10" x2="21" y2="10"></line>
              </svg>
              <h3 class="cal-modal-title">Calendar & Meeting Sync Engine</h3>
            </div>
            <button class="cal-btn cal-btn-secondary" style="padding:2px 8px; font-size:16px;" onclick="window.closeCalendarSyncModal()">✕</button>
          </div>

          <div class="cal-modal-body">
            <p style="font-size:12.5px; color:var(--cal-text-secondary); margin:0 0 8px 0; line-height:1.5;">
              Connect your calendar accounts with hardware-accelerated <strong>AES-256-GCM</strong> token encryption. Sync schedules, schedule Google Meet / Teams calls, and auto-couple EOS meetings into PMTool.
            </p>

            <!-- 1. Google Calendar -->
            <div class="cal-provider-card">
              <div class="cal-provider-info">
                <div class="cal-provider-icon" style="background:#ea4335; border-radius:6px; color:#fff; font-weight:700; font-size:11px;">G</div>
                <div>
                  <div class="cal-provider-name">Google Calendar</div>
                  <div class="cal-provider-status ${googleConn ? 'connected' : ''}">
                    ${googleConn ? `Connected (${escapeHTML(googleConn.email || 'OAuth Active')})` : 'Not connected'}
                  </div>
                </div>
              </div>
              <div style="display:flex; gap:6px;">
                ${googleConn ? `
                  <button class="cal-btn cal-btn-secondary" style="padding:4px 10px; font-size:11.5px;" onclick="window.syncCalendarConnection('${googleConn.id}')">Sync Now</button>
                  <button class="cal-btn cal-btn-secondary" style="padding:4px 10px; font-size:11.5px; color:#ef4444;" onclick="window.disconnectCalendarConnection('${googleConn.id}')">Disconnect</button>
                ` : `
                  <button class="cal-btn cal-btn-amber" style="padding:5px 12px; font-size:12px;" onclick="window.initiateOAuth('google')">Connect Google</button>
                `}
              </div>
            </div>

            <!-- 2. Microsoft 365 -->
            <div class="cal-provider-card">
              <div class="cal-provider-info">
                <div class="cal-provider-icon" style="background:#0078d4; border-radius:6px; color:#fff; font-weight:700; font-size:11px;">M</div>
                <div>
                  <div class="cal-provider-name">Microsoft 365 (Teams / Outlook)</div>
                  <div class="cal-provider-status ${msConn ? 'connected' : ''}">
                    ${msConn ? `Connected (${escapeHTML(msConn.email || 'Active')})` : 'Not connected'}
                  </div>
                </div>
              </div>
              <div style="display:flex; gap:6px;">
                ${msConn ? `
                  <button class="cal-btn cal-btn-secondary" style="padding:4px 10px; font-size:11.5px;" onclick="window.syncCalendarConnection('${msConn.id}')">Sync Now</button>
                  <button class="cal-btn cal-btn-secondary" style="padding:4px 10px; font-size:11.5px; color:#ef4444;" onclick="window.disconnectCalendarConnection('${msConn.id}')">Disconnect</button>
                ` : `
                  <button class="cal-btn cal-btn-amber" style="padding:5px 12px; font-size:12px;" onclick="window.initiateOAuth('microsoft')">Connect Microsoft</button>
                `}
              </div>
            </div>

            <!-- 3. Mock Provider (Local / Test Mode) -->
            <div class="cal-provider-card">
              <div class="cal-provider-info">
                <div class="cal-provider-icon" style="background:#10b981; border-radius:6px; color:#fff; font-weight:700; font-size:11px;">⚡</div>
                <div>
                  <div class="cal-provider-name">Mock Provider (Fast Local Dev)</div>
                  <div class="cal-provider-status ${mockConn ? 'connected' : ''}">
                    ${mockConn ? `Connected (${escapeHTML(mockConn.email || 'mock@example.com')})` : 'Simulated provider with zero credentials'}
                  </div>
                </div>
              </div>
              <div style="display:flex; gap:6px;">
                ${mockConn ? `
                  <button class="cal-btn cal-btn-secondary" style="padding:4px 10px; font-size:11.5px;" onclick="window.syncCalendarConnection('${mockConn.id}')">Sync Now</button>
                  <button class="cal-btn cal-btn-secondary" style="padding:4px 10px; font-size:11.5px; color:#ef4444;" onclick="window.disconnectCalendarConnection('${mockConn.id}')">Disconnect</button>
                ` : `
                  <button class="cal-btn cal-btn-secondary" style="padding:5px 12px; font-size:12px;" onclick="window.connectMockProvider()">Connect Mock</button>
                `}
              </div>
            </div>

            <!-- 4. RFC 5545 iCalendar Subscription -->
            <div class="cal-field-group" style="background:var(--cal-bg-elevated); padding:12px; border-radius:8px; border:1px solid var(--cal-border);">
              <div style="display:flex; justify-content:space-between; align-items:center;">
                <label class="cal-label" style="font-weight:700; color:var(--cal-amber);">RFC 5545 iCalendar Feed Subscription</label>
                <button class="cal-btn cal-btn-secondary" style="padding:2px 8px; font-size:11px;" onclick="window.copyIcalFeedUrl()">Copy Feed URL</button>
              </div>
              <input type="text" id="cal-ical-feed-url" aria-label="Calendar subscription URL" class="cal-input" readonly value="${window.location.origin}/api/calendar/export/ics?calendarId=default" style="font-family:monospace; font-size:11px; margin-top:6px;">
              <span style="font-size:10.5px; color:var(--cal-text-muted); margin-top:4px;">Subscribe to this live feed in Apple Calendar, Outlook, or Thunderbird.</span>
            </div>
          </div>

          <div class="cal-modal-footer">
            <button class="cal-btn cal-btn-secondary" onclick="window.closeCalendarSyncModal()">Close</button>
          </div>
        </div>
      </div>
    `;

    document.getElementById('calendar-sync-modal')?.remove();
    document.body.insertAdjacentHTML('beforeend', modalHtml);
  };

  /**
   * Close the sync modal
   */
  window.closeCalendarSyncModal = function () {
    document.getElementById('calendar-sync-modal')?.remove();
  };

  /**
   * Initiate OAuth flow for Google or Microsoft
   */
  window.initiateOAuth = async function (provider) {
    try {
      const res = await fetch(`/api/calendar/auth/${provider}/login?format=json`);
      if (res.ok) {
        const data = await res.json();
        const url = data.authUrl || data.url;
        if (url) {
          window.location.href = url;
          return;
        }
      }
      // Fallback direct navigation
      window.location.href = `/api/calendar/auth/${provider}/login`;
    } catch (err) {
      console.error('[CalendarEngine] OAuth error:', err);
      if (typeof window.showToast === 'function') {
        window.showToast(`Failed to initiate ${provider} OAuth`, 'error');
      }
    }
  };

  /**
   * Connect Built-In Mock Provider
   */
  window.connectMockProvider = async function () {
    try {
      const res = await fetch('/api/calendar/connections', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: 'mock',
          email: 'mock-user@vollko.example',
          accessToken: 'mock_access_token',
          refreshToken: 'mock_refresh_token',
          expiresAt: Date.now() + 3600000
        })
      });
      if (res.ok) {
        if (typeof window.showToast === 'function') {
          window.showToast('Mock Calendar Provider Connected', 'success');
        }
        await window.openCalendarSyncModal();
        updateSyncBadge();
      } else {
        const errData = await res.json().catch(() => ({}));
        if (typeof window.showToast === 'function') {
          window.showToast(errData.error || 'Failed to connect mock provider', 'error');
        }
      }
    } catch (err) {
      console.error('[CalendarEngine] Mock connect error:', err);
    }
  };

  /**
   * Sync a specific calendar connection
   */
  window.syncCalendarConnection = async function (connectionId) {
    try {
      if (typeof window.showToast === 'function') {
        window.showToast('Synchronizing calendar events...', 'info');
      }
      const res = await fetch(`/api/calendar/sync/${connectionId}`, { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        if (typeof window.showToast === 'function') {
          window.showToast(`Synced ${data.upserted || 0} events successfully`, 'success');
        }
        if (typeof window.renderCalendar === 'function') {
          window.renderCalendar();
        }
      } else {
        if (typeof window.showToast === 'function') {
          window.showToast('Sync completed with warnings', 'warning');
        }
      }
    } catch (err) {
      console.error('[CalendarEngine] Sync error:', err);
      if (typeof window.showToast === 'function') {
        window.showToast('Sync request failed', 'error');
      }
    }
  };

  /**
   * Disconnect a calendar account
   */
  window.disconnectCalendarConnection = async function (connectionId) {
    const doDisconnect = async () => {
      try {
        const res = await fetch(`/api/calendar/connections/${connectionId}`, { method: 'DELETE' });
        if (res.ok) {
          if (typeof window.showToast === 'function') {
            window.showToast('Calendar connection removed', 'info');
          }
          await window.openCalendarSyncModal();
          updateSyncBadge();
        }
      } catch (err) {
        console.error('[CalendarEngine] Disconnect error:', err);
      }
    };

    if (typeof window.showCustomConfirm === 'function') {
      window.showCustomConfirm({
        title: 'Disconnect Calendar Account',
        desc: 'Are you sure you want to disconnect this calendar integration? Synchronized remote events will no longer be refreshed.',
        confirmText: 'Disconnect',
        danger: true,
        onConfirm: doDisconnect,
      });
    } else if (confirm('Are you sure you want to disconnect this calendar account?')) {
      doDisconnect();
    }
  };

  /**
   * Copy the iCalendar webcal feed URL to clipboard
   */
  window.copyIcalFeedUrl = function () {
    const input = document.getElementById('cal-ical-feed-url');
    if (input) {
      input.select();
      navigator.clipboard?.writeText(input.value);
      if (typeof window.showToast === 'function') {
        window.showToast('iCal Feed URL copied to clipboard', 'success');
      }
    }
  };

  /**
   * Open the Mutual Availability Slot Finder Modal
   */
  window.openCalendarAvailabilityModal = function () {
    const today = new Date();
    const nextWeek = new Date(Date.now() + 7 * 86400000);
    const startStr = today.toISOString().split('T')[0];
    const endStr = nextWeek.toISOString().split('T')[0];

    const modalHtml = `
      <div class="modal-overlay cal-modal-backdrop active" id="calendar-availability-modal" role="dialog" aria-modal="true" aria-label="Mutual Availability & Free/Busy Engine" onclick="if(event.target===this) window.closeCalendarAvailabilityModal()">
        <div class="cal-modal-card" style="width:640px;">
          <div class="cal-modal-header">
            <div style="display:flex; align-items:center; gap:8px;">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="12" cy="12" r="10"></circle>
                <polyline points="12 6 12 12 16 14"></polyline>
              </svg>
              <h3 class="cal-modal-title">Mutual Availability & Free/Busy Engine</h3>
            </div>
            <button class="cal-btn cal-btn-secondary" style="padding:2px 8px; font-size:16px;" onclick="window.closeCalendarAvailabilityModal()">✕</button>
          </div>

          <div class="cal-modal-body">
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:12px;">
              <div class="cal-field-group">
                <label for="avail-start-date" class="cal-label">Start Date</label>
                <input type="date" id="avail-start-date" class="cal-input" value="${startStr}">
              </div>
              <div class="cal-field-group">
                <label for="avail-end-date" class="cal-label">End Date</label>
                <input type="date" id="avail-end-date" class="cal-input" value="${endStr}">
              </div>
            </div>

            <div style="display:grid; grid-template-columns:1fr 1fr; gap:12px;">
              <div class="cal-field-group">
                <label for="avail-slot-duration" class="cal-label">Slot Duration</label>
                <select id="avail-slot-duration" class="cal-select">
                  <option value="15">15 minutes</option>
                  <option value="30" selected>30 minutes (Standard)</option>
                  <option value="45">45 minutes</option>
                  <option value="60">60 minutes (1 hour)</option>
                  <option value="90">90 minutes (Level 10)</option>
                </select>
              </div>
              <div class="cal-field-group">
                <label for="avail-buffer-mins" class="cal-label">Buffer Between Slots</label>
                <select id="avail-buffer-mins" class="cal-select">
                  <option value="0" selected>No Buffer (0m)</option>
                  <option value="5">5 minutes</option>
                  <option value="10">10 minutes</option>
                  <option value="15">15 minutes</option>
                </select>
              </div>
            </div>

            <div class="cal-field-group">
              <label for="avail-attendees" class="cal-label">Attendees (Emails or IDs)</label>
              <input type="text" id="avail-attendees" class="cal-input" placeholder="e.g. founder@vollko.example, cofounder@vollko.example" value="">
            </div>

            <div style="display:flex; justify-content:flex-end;">
              <button class="cal-btn cal-btn-amber" onclick="window.calculateAvailabilitySlots()">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <polygon points="5 3 19 12 5 21 5 3"></polygon>
                </svg>
                <span>Calculate Mutual Free Slots</span>
              </button>
            </div>

            <!-- Slot Results Container -->
            <div id="avail-results-container" style="margin-top:12px; max-height:240px; overflow-y:auto; border-top:1px solid var(--cal-border); padding-top:10px;">
              <div style="text-align:center; font-size:12px; color:var(--cal-text-muted); padding:16px;">
                Configure the parameters above and click "Calculate Mutual Free Slots" to evaluate schedule intersections.
              </div>
            </div>
          </div>

          <div class="cal-modal-footer">
            <button class="cal-btn cal-btn-secondary" onclick="window.closeCalendarAvailabilityModal()">Close</button>
          </div>
        </div>
      </div>
    `;

    document.getElementById('calendar-availability-modal')?.remove();
    document.body.insertAdjacentHTML('beforeend', modalHtml);
  };

  /**
   * Close the availability modal
   */
  window.closeCalendarAvailabilityModal = function () {
    document.getElementById('calendar-availability-modal')?.remove();
  };

  /**
   * Calculate Mutual Availability Slots via POST /api/calendar/availability
   */
  window.calculateAvailabilitySlots = async function () {
    const startDate = document.getElementById('avail-start-date')?.value;
    const endDate = document.getElementById('avail-end-date')?.value;
    const duration = parseInt(document.getElementById('avail-slot-duration')?.value || '30', 10);
    const buffer = parseInt(document.getElementById('avail-buffer-mins')?.value || '0', 10);
    const attendeesStr = document.getElementById('avail-attendees')?.value || '';
    const attendees = attendeesStr.split(',').map(s => s.trim()).filter(Boolean);

    const resultsContainer = document.getElementById('avail-results-container');
    if (resultsContainer) {
      if (typeof window.renderLoadingState === 'function') {
        window.renderLoadingState(resultsContainer, { type: 'spinner', message: 'Evaluating discrete schedule intervals...' });
      } else {
        resultsContainer.innerHTML = `
          <div style="display:flex; align-items:center; justify-content:center; gap:8px; padding:20px; color:var(--cal-amber);">
            <span>Evaluating discrete schedule intervals...</span>
          </div>
        `;
      }
    }

    try {
      const payload = {
        attendeeEmails: attendees,
        timeMin: `${startDate}T00:00:00.000Z`,
        timeMax: `${endDate}T23:59:59.000Z`,
        slotDurationMinutes: duration,
        bufferMinutes: buffer,
        workingHours: [
          { dayOfWeek: 1, startTime: '09:00', endTime: '17:00' },
          { dayOfWeek: 2, startTime: '09:00', endTime: '17:00' },
          { dayOfWeek: 3, startTime: '09:00', endTime: '17:00' },
          { dayOfWeek: 4, startTime: '09:00', endTime: '17:00' },
          { dayOfWeek: 5, startTime: '09:00', endTime: '17:00' }
        ]
      };

      const res = await fetch('/api/calendar/availability', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        throw new Error(`Server returned HTTP ${res.status}`);
      }

      const data = await res.json();
      const slots = data.slots || [];
      window.calendarEngineState.availabilitySlots = slots;

      if (!resultsContainer) return;

      if (slots.length === 0) {
        if (typeof window.renderEmptyState === 'function') {
          window.renderEmptyState(resultsContainer, {
            title: 'No Mutual Free Slots Discovered',
            description: 'No mutual free slots found matching the specified working hours and durations.',
            icon: 'calendar'
          });
        } else {
          resultsContainer.innerHTML = `
            <div style="text-align:center; padding:20px; color:var(--cal-text-muted); font-size:12px;">
              No mutual free slots found matching the specified working hours and durations.
            </div>
          `;
        }
        return;
      }

      let html = `
        <div style="font-size:12px; font-weight:700; color:var(--cal-amber); margin-bottom:8px;">
          ${slots.length} Free Slot${slots.length === 1 ? '' : 's'} Discovered:
        </div>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
      `;

      slots.slice(0, 24).forEach((slot, idx) => {
        const start = new Date(slot.start);
        const end = new Date(slot.end);
        const dateStr = start.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
        const timeStr = `${start.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} – ${end.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;

        html += `
          <div style="background:var(--cal-bg-elevated); border:1px solid var(--cal-border); border-radius:6px; padding:8px 10px; display:flex; justify-content:space-between; align-items:center;">
            <div>
              <div style="font-size:11px; font-weight:700; color:var(--cal-text-primary);">${escapeHTML(dateStr)}</div>
              <div style="font-size:11px; color:var(--cal-text-secondary);">${escapeHTML(timeStr)}</div>
            </div>
            <button class="cal-btn cal-btn-amber" style="padding:3px 8px; font-size:11px;" onclick="window.bookAvailableSlot('${slot.start}', '${slot.end}')">Book</button>
          </div>
        `;
      });

      html += `</div>`;
      resultsContainer.innerHTML = html;

    } catch (err) {
      console.error('[CalendarEngine] Availability calculation failed:', err);
      if (resultsContainer) {
        if (typeof window.renderErrorState === 'function') {
          window.renderErrorState(resultsContainer, {
            error: err,
            message: 'Calculation failed: ' + (err.message || 'Unknown error'),
            onRetry: () => window.calculateAvailabilitySlots()
          });
        } else {
          resultsContainer.innerHTML = `
            <div style="text-align:center; padding:16px; color:#ef4444; font-size:12px;">
              Calculation failed: ${escapeHTML(err.message || 'Unknown error')}
            </div>
          `;
        }
      }
    }
  };

  /**
   * Book a discovered slot by launching the meeting creation flow
   */
  window.bookAvailableSlot = function (startIso, endIso) {
    window.closeCalendarAvailabilityModal();
    const datePart = startIso.split('T')[0];
    if (typeof window.openScheduleMeetingModal === 'function') {
      window.openScheduleMeetingModal(datePart, 'l10');
    } else if (typeof window.openCreateTaskModal === 'function') {
      window.openCreateTaskModal({ start_date: datePart, due_date: datePart, title: 'Meeting Session' });
    }
    if (typeof window.showToast === 'function') {
      window.showToast(`Selected slot at ${datePart}`, 'info');
    }
  };

  /**
   * Trigger direct RFC 5545 .ics download
   */
  window.exportCalendarIcs = function () {
    const calendarId = 'default';
    const exportUrl = `/api/calendar/export/ics?calendarId=${encodeURIComponent(calendarId)}`;
    const a = document.createElement('a');
    a.href = exportUrl;
    a.download = 'pmtool-calendar.ics';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);

    if (typeof window.showToast === 'function') {
      window.showToast('Downloaded pmtool-calendar.ics feed', 'success');
    }
  };

  // Auto-init on script load
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      window.renderCalendarEngineUI();
    });
  } else {
    window.renderCalendarEngineUI();
  }

})();
