/**
 * ============================================================================
 * PMTOOL EOS LEVEL 10 MEETINGS ENGINE
 * Live Agenda Runner, Countdown Timers, IDS Solving, To-Do Sync & Recap Hub
 * ============================================================================
 */

(function () {
  'use strict';

  const DEFAULT_MEETINGS = [];

  window.meetingsState = {
    meetings: [...DEFAULT_MEETINGS],
    currentMeeting: null,
    activeFilter: 'all',
    activeViewMode: 'hub', // 'hub' | 'runner'
    timerInterval: null,
    overallTimerInterval: null,
    sectionRemainingSeconds: 0,
    sectionElapsedSeconds: 0,
    meetingElapsedSeconds: 0,
    isTimerPaused: false,
    cachedScorecards: null,
    cachedRocks: null,
    activeIDSIssues: [],
  };

  /**
   * Helper: Escape HTML string safely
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
   * Helper: Format seconds to MM:SS
   */
  function formatMMSS(totalSeconds) {
    const isNegative = totalSeconds < 0;
    const absSecs = Math.abs(totalSeconds);
    const mins = Math.floor(absSecs / 60);
    const secs = absSecs % 60;
    const pad = (n) => String(n).padStart(2, '0');
    return `${isNegative ? '-' : ''}${pad(mins)}:${pad(secs)}`;
  }

  /**
   * Helper: Get current active workspace ID from app state
   */
  function getActiveWorkspaceId() {
    return window.activeWorkspaceId || window.currentWorkspaceId || window.currentWorkspace?.id || localStorage.getItem('pmtool_active_workspace') || 'ws_main';
  }

  /**
   * Helper: Show Toast notification
   */
  function notify(msg, type = 'info') {
    if (window.showToast) {
      window.showToast(msg, type);
    } else {
      console.log(`[Meetings ${type}]: ${msg}`);
    }
  }

  /**
   * Load Meetings Data from API
   */
  window.loadMeetingsData = async function (forceRefresh = false) {
    const wsId = getActiveWorkspaceId();
    const panel = document.getElementById('panel-meetings');
    if (!panel) return;

    // 1. Render immediately with local / seeded meetings
    if (window.meetingsState.activeViewMode === 'runner' && window.meetingsState.currentMeeting) {
      renderMeetingRunner();
    } else {
      renderMeetingsDashboard();
    }

    // 2. Fetch fresh meetings from server
    try {
      const res = await fetch(`/api/workspaces/${encodeURIComponent(wsId)}/meetings`);
      if (res.ok) {
        const payload = await res.json();
        if (payload.success && Array.isArray(payload.data)) {
          window.meetingsState.meetings = payload.data;
          if (window.meetingsState.activeViewMode === 'runner' && window.meetingsState.currentMeeting) {
            renderMeetingRunner();
          } else {
            renderMeetingsDashboard();
          }
        }
      } else {
        throw new Error(`HTTP ${res.status}: Failed to load meetings`);
      }
    } catch (err) {
      console.warn('Failed to load meetings from server, using fallback:', err);
      if (!window.meetingsState.meetings || window.meetingsState.meetings.length === 0) {
        if (typeof window.renderErrorState === 'function') {
          window.renderErrorState(panel, {
            error: err,
            message: 'Failed to load Level 10 meetings from server.',
            onRetry: () => window.loadMeetingsData(true)
          });
        }
      }
    }

    // Prefetch Scorecard and Rocks for instant live runner handoff
    prefetchScorecardsAndRocks(wsId);
  };

  /**
   * Prefetch Scorecards & Rocks in background
   */
  async function prefetchScorecardsAndRocks(wsId) {
    try {
      const [scRes, rkRes] = await Promise.all([
        fetch(`/api/workspaces/${encodeURIComponent(wsId)}/scorecards`).catch(() => null),
        fetch(`/api/workspaces/${encodeURIComponent(wsId)}/rocks`).catch(() => null),
      ]);
      if (scRes && scRes.ok) {
        const d = await scRes.json();
        if (d.success && d.data) window.meetingsState.cachedScorecards = d.data;
      }
      if (rkRes && rkRes.ok) {
        const d = await rkRes.json();
        if (d.success && d.data) window.meetingsState.cachedRocks = d.data;
      }
    } catch (e) {
      // Non-blocking
    }
  }

  const CADENCE_META = {
    all: {
      title: 'Level 10 & Cadence Meetings',
      subtitle: 'EOS Weekly Meeting Pulse, IDS Problem Solving Track & 7-Day Action Commitments',
      bannerBadge: 'All Cadences',
      bannerTitle: 'The Complete EOS Meeting Pulse System',
      pills: ['Weekly Level 10s', 'Quarterly Pulsing', '1-on-1 Sessions', 'Daily Standups', 'Same Agenda & Focus'],
      stat1Num: '90m',
      stat1Label: 'L10 DURATION',
      stat2Num: '7-Day',
      stat2Label: 'TO-DO CADENCE',
      stat3Num: '1 - 10',
      stat3Label: 'MEETING RATING',
      primaryBtnText: '+ Start Meeting',
      startFn: "window.startMeetingByType('l10')",
      emptyUpcoming: 'No upcoming sessions scheduled in this view.',
      emptyCtaText: 'Schedule or start a session above to maintain team execution rhythm.',
    },
    l10: {
      title: 'Level 10 Meetings',
      subtitle: 'EOS Weekly Meeting Pulse, IDS Problem Solving Track & 7-Day Action Commitments',
      bannerBadge: '90 Minutes Weekly',
      bannerTitle: 'The EOS Level 10 Meeting Pulse',
      pills: ['Same Day Each Week', 'Same Time', 'Same Agenda', 'Starts On Time', 'Ends On Time'],
      stat1Num: '60m',
      stat1Label: 'DEDICATED TO IDS',
      stat2Num: '7-Day',
      stat2Label: 'TO-DO COMMITMENTS',
      stat3Num: '1 - 10',
      stat3Label: 'MEETING RATING',
      primaryBtnText: '+ Start Level 10 Meeting',
      startFn: "window.startMeetingByType('l10')",
      emptyUpcoming: 'No upcoming Level 10 sessions scheduled.',
      emptyCtaText: 'Click "+ Start Level 10 Meeting" above to begin your leadership sync.',
    },
    quarterly_pulsing: {
      title: 'Quarterly Pulsing Sessions',
      subtitle: 'Full-Day EOS Strategic Alignment, Vision Refresh & Next-Quarter Rocks Setting',
      bannerBadge: 'Full Day Quarterly',
      bannerTitle: 'EOS Quarterly Pulsing & Vision Reset',
      pills: ['Previous Quarter Review', 'V/TO Vision Check', 'Next Quarter Rocks', 'Deep Strategic IDS', 'Rollout & Next Steps'],
      stat1Num: 'Full Day',
      stat1Label: 'STRATEGY CADENCE',
      stat2Num: '90-Day',
      stat2Label: 'ROCK EXECUTION',
      stat3Num: '100%',
      stat3Label: 'VISION ALIGNMENT',
      primaryBtnText: '+ Start Quarterly Pulsing',
      startFn: "window.startMeetingByType('quarterly_pulsing')",
      emptyUpcoming: 'No upcoming Quarterly Pulsing sessions scheduled.',
      emptyCtaText: 'Click "+ Start Quarterly Pulsing" above to run your quarterly executive strategy sync.',
    },
    one_on_one: {
      title: '1-on-1 Sessions',
      subtitle: 'Bi-Weekly Direct Report Alignment, Career Development, Feedback & Wellbeing',
      bannerBadge: '45 Minutes Bi-Weekly',
      bannerTitle: 'Leadership & Direct Report 1-on-1 Sync',
      pills: ['Personal Check-in', 'Priorities & Blockers', 'Two-Way Feedback', 'Action Commitments', 'Uninterrupted Time'],
      stat1Num: '45m',
      stat1Label: 'TARGET DURATION',
      stat2Num: '2-Way',
      stat2Label: 'GROWTH FEEDBACK',
      stat3Num: '100%',
      stat3Label: 'ATTENDANCE GOAL',
      primaryBtnText: '+ Start 1-on-1 Session',
      startFn: "window.startMeetingByType('one_on_one')",
      emptyUpcoming: 'No upcoming 1-on-1 sessions scheduled.',
      emptyCtaText: 'Click "+ Start 1-on-1 Session" above to begin a personalized alignment meeting.',
    },
    standup: {
      title: 'Daily Standups',
      subtitle: '15-Minute Daily Team Sync for High-Velocity Execution & Blocker Removal',
      bannerBadge: '15 Minutes Daily',
      bannerTitle: 'Daily High-Velocity Standup Pulse',
      pills: ['Yesterday Wins', 'Today Priorities', 'Blockers Raised', 'Strict 15m Cap', 'Immediate Hand-offs'],
      stat1Num: '15m',
      stat1Label: 'TIME-BOXED',
      stat2Num: 'Daily',
      stat2Label: 'SYNC FREQUENCY',
      stat3Num: '0',
      stat3Label: 'UNSOLVED BLOCKERS',
      primaryBtnText: '+ Start Daily Standup',
      startFn: "window.startMeetingByType('standup')",
      emptyUpcoming: 'No upcoming Standup sessions scheduled.',
      emptyCtaText: 'Click "+ Start Daily Standup" above to run your daily team check-in.',
    },
  };

  /**
   * Render Main Meetings Hub / Dashboard
   */
  function renderMeetingsDashboard() {
    const panel = document.getElementById('panel-meetings');
    if (!panel) return;

    const meetings = window.meetingsState.meetings || [];
    const filter = window.meetingsState.activeFilter || 'all';
    const meta = CADENCE_META[filter] || CADENCE_META.all;

    const filtered = meetings.filter((m) => {
      if (filter === 'all') return true;
      return m.meetingType === filter;
    });

    const upcoming = filtered.filter((m) => m.status !== 'completed');
    const past = filtered.filter((m) => m.status === 'completed');

    panel.innerHTML = `
      <!-- Header Bar -->
      <div class="meetings-header-bar">
        <div class="meetings-header-top-row">
          <div class="meetings-title-group">
            <div class="meetings-brand-icon">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                <line x1="16" y1="2" x2="16" y2="6"></line>
                <line x1="8" y1="2" x2="8" y2="6"></line>
                <line x1="3" y1="10" x2="21" y2="10"></line>
                <circle cx="12" cy="15" r="2"></circle>
              </svg>
            </div>
            <div>
              <div style="display:flex; align-items:center; gap:8px;">
                <span class="meetings-title-text">${meta.title}</span>
                <span class="meetings-count-badge">${filtered.length} Sessions</span>
              </div>
              <div class="meetings-subtitle-text">${meta.subtitle}</div>
            </div>
          </div>
          <div class="meetings-header-top-actions">
            <button class="meeting-pill-btn" onclick="window.openScheduleMeetingModal(undefined, '${filter !== 'all' ? filter : 'l10'}')" title="Schedule a new session">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line></svg>
              Schedule Meeting
            </button>
            <button class="btn-meeting-primary" onclick="${meta.startFn}" title="Launch session">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg>
              ${meta.primaryBtnText}
            </button>
          </div>
        </div>

        <!-- Filter Row -->
        <div class="meetings-filter-row">
          <div class="meetings-filter-left">
            <button class="meeting-pill-btn ${filter === 'all' ? 'active' : ''}" onclick="window.setMeetingFilter('all')">All Meetings (${meetings.length})</button>
            <button class="meeting-pill-btn ${filter === 'l10' ? 'active' : ''}" onclick="window.setMeetingFilter('l10')">Level 10 (Weekly)</button>
            <button class="meeting-pill-btn ${filter === 'one_on_one' ? 'active' : ''}" onclick="window.setMeetingFilter('one_on_one')">1-on-1 Sessions</button>
            <button class="meeting-pill-btn ${filter === 'quarterly_pulsing' ? 'active' : ''}" onclick="window.setMeetingFilter('quarterly_pulsing')">Quarterly Pulsing</button>
            <button class="meeting-pill-btn ${filter === 'standup' ? 'active' : ''}" onclick="window.setMeetingFilter('standup')">Standups</button>
          </div>
          <div class="meetings-filter-right">
            <button class="meeting-pill-btn" onclick="window.loadMeetingsData(true)" title="Refresh data">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"/></svg>
              Refresh
            </button>
          </div>
        </div>
      </div>

      <!-- Main Content Container -->
      <div class="meetings-main-content">
        <!-- Cadence Card -->
        <div class="meeting-cadence-card">
          <div class="cadence-info-left">
            <div class="cadence-icon-badge">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="12" cy="12" r="10"></circle>
                <polyline points="12 6 12 12 16 14"></polyline>
              </svg>
            </div>
            <div>
              <div class="cadence-text-title">
                ${meta.bannerTitle}
                <span style="font-size:11px; background:rgba(16,185,129,0.15); color:#34d399; padding:2px 8px; border-radius:9999px; font-weight:600; border:1px solid rgba(16,185,129,0.3);">${meta.bannerBadge}</span>
              </div>
              <div class="cadence-rules-row">
                ${meta.pills.map((p) => `<span class="cadence-rule-pill"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"></polyline></svg> ${p}</span>`).join('')}
              </div>
            </div>
          </div>
          <div class="cadence-stats-right">
            <div class="cadence-stat-box">
              <div class="cadence-stat-value">${meta.stat1Num}</div>
              <div class="cadence-stat-label">${meta.stat1Label}</div>
            </div>
            <div class="cadence-stat-box">
              <div class="cadence-stat-value">${meta.stat2Num}</div>
              <div class="cadence-stat-label">${meta.stat2Label}</div>
            </div>
            <div class="cadence-stat-box">
              <div class="cadence-stat-value">${meta.stat3Num}</div>
              <div class="cadence-stat-label">${meta.stat3Label}</div>
            </div>
          </div>
        </div>

        <!-- Upcoming / In Progress Meetings -->
        <div>
          <div class="meetings-section-title">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg>
            Active & Upcoming Sessions (${upcoming.length})
          </div>
          <div class="meetings-grid">
            ${upcoming.length === 0 ? renderEmptyState(meta.emptyUpcoming, meta.emptyCtaText) : upcoming.map((m) => renderMeetingCard(m)).join('')}
          </div>
        </div>

        <!-- Past Completed Meetings History -->
        ${past.length > 0 ? `
          <div style="margin-top:10px;">
            <div class="meetings-section-title">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"></polyline></svg>
              Completed Meetings History (${past.length})
            </div>
            <div class="meetings-grid">
              ${past.map((m) => renderMeetingCard(m)).join('')}
            </div>
          </div>
        ` : ''}
      </div>
    `;
  }

  /**
   * Helper: Render single Meeting Card
   */
  function renderMeetingCard(m) {
    const isLive = m.status === 'in_progress';
    const isCompleted = m.status === 'completed';
    const typeLabel = m.meetingType === 'l10' ? 'Level 10 (90m)' : m.meetingType === 'one_on_one' ? '1-on-1 (45m)' : m.meetingType === 'quarterly_pulsing' ? 'Quarterly Pulsing' : 'Standup (15m)';
    const dateStr = m.scheduledAt ? new Date(m.scheduledAt).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Scheduled Weekly';
    const actionCount = m.actionItems ? m.actionItems.length : 0;
    const completedActionCount = m.actionItems ? m.actionItems.filter((a) => a.isCompleted).length : 0;
    const avgRating = m.averageRating ? m.averageRating.toFixed(1) : null;

    return `
      <div class="meeting-card ${isLive ? 'is-live' : ''}">
        <div class="meeting-card-top">
          <span class="meeting-card-type-badge type-${m.meetingType}">${typeLabel}</span>
          <span class="meeting-card-status-badge status-${m.status}">
            ${isLive ? '<span class="runner-live-dot" style="width:6px; height:6px;"></span> LIVE' : isCompleted ? '✓ Completed' : 'Planned'}
          </span>
        </div>

        <div class="meeting-card-title">${escapeHTML(m.title)}</div>
        <div class="meeting-card-schedule">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line></svg>
          ${dateStr}
        </div>

        <div class="meeting-card-metrics-row">
          <span>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 11 12 14 22 4"></polyline><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path></svg>
            ${completedActionCount}/${actionCount} To-Dos
          </span>
          <span>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="8" y1="6" x2="21" y2="6"></line><line x1="8" y1="12" x2="21" y2="12"></line><line x1="8" y1="18" x2="21" y2="18"></line></svg>
            ${m.sections ? m.sections.length : 7} Sections
          </span>
          ${avgRating ? `
            <span class="meeting-card-rating-badge">
              ⭐ ${avgRating}/10 Rating
            </span>
          ` : ''}
        </div>

        <div class="meeting-card-actions">
          <div style="display:flex; align-items:center; gap:6px;">
            ${isCompleted ? `
              <button class="meeting-pill-btn" onclick="window.openMeetingRecapModal('${m.id}')" title="View Markdown & HTML Email Recap">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline></svg>
                Recap
              </button>
              <a href="/api/workspaces/${encodeURIComponent(getActiveWorkspaceId())}/meetings/${m.id}/ics" download class="meeting-pill-btn" title="Download iCal (.ics)">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
                .ics
              </a>
            ` : `
              <button class="btn-meeting-primary" style="padding:4px 10px; font-size:11.5px;" onclick="window.launchMeetingRunner('${m.id}')" title="${isLive ? 'Rejoin meeting runner' : 'Start and run meeting'}">
                <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg>
                ${isLive ? 'Resume Runner' : 'Run Meeting'}
              </button>
              <a href="/api/workspaces/${encodeURIComponent(getActiveWorkspaceId())}/meetings/${m.id}/ics" download class="meeting-pill-btn" title="Add to Calendar (.ics)">
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line></svg>
                iCal
              </a>
            `}
          </div>
          <button class="meeting-pill-btn" style="padding:4px 8px; color:#ef4444; border-color:transparent;" onclick="window.deleteMeeting('${m.id}')" title="Delete meeting">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
          </button>
        </div>
      </div>
    `;
  }

  function renderEmptyState(text, cta) {
    if (typeof window.renderEmptyState === 'function') {
      const temp = document.createElement('div');
      window.renderEmptyState(temp, {
        title: text || 'No meetings found',
        description: cta || 'Click "+ Schedule Meeting" above to start a session and keep the team aligned.',
        actionText: '+ Schedule Meeting',
        onAction: () => window.openScheduleMeetingModal?.(),
        icon: 'calendar'
      });
      const first = temp.firstElementChild;
      if (first) {
        first.style.gridColumn = '1 / -1';
        return first.outerHTML;
      }
    }
    return `
      <div style="grid-column:1 / -1; padding:32px; text-align:center; background:var(--bg-surface, #15181b); border:1px dashed var(--border-default, #282e35); border-radius:10px; color:var(--text-muted, #64748b);">
        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" style="margin-bottom:8px; opacity:0.6;"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>
        <div style="font-size:14px; font-weight:600; color:var(--text-primary, #f8fafc);">${text}</div>
        <div style="font-size:12px; margin-top:4px;">${cta || 'Click above to start a session and keep the team aligned.'}</div>
      </div>
    `;
  }

  /**
   * Filter Switcher
   */
  window.setMeetingFilter = function (filter) {
    window.meetingsState.activeFilter = filter;
    renderMeetingsDashboard();
  };
  window.filterMeetings = window.setMeetingFilter;

  /**
   * Start Meeting by Type (l10, quarterly_pulsing, one_on_one, standup)
   */
  window.startMeetingByType = async function (meetingType = 'l10') {
    const wsId = getActiveWorkspaceId();
    const typeTitles = {
      l10: `Weekly Leadership Level 10 Meeting (${new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric' })})`,
      quarterly_pulsing: `Q${Math.floor(new Date().getMonth() / 3) + 1} Strategic Alignment & Rock Setting Session`,
      one_on_one: `Product & Engineering Leadership 1-on-1 (${new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric' })})`,
      standup: `Daily Team Standup (${new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric' })})`,
    };
    const title = typeTitles[meetingType] || `Level 10 Meeting (${new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric' })})`;

    try {
      const res = await fetch(`/api/workspaces/${encodeURIComponent(wsId)}/meetings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          meetingType,
          teamId: 'leadership',
          scheduledAt: new Date().toISOString(),
        }),
      });

      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const payload = await res.json();
      if (payload.success && payload.data) {
        notify(`${title} initiated!`, 'success');
        window.launchMeetingRunner(payload.data.id);
      }
    } catch (err) {
      console.error('Failed to create meeting:', err);
      notify('Failed to start meeting: ' + err.message, 'error');
    }
  };

  window.startNewL10Meeting = function () {
    return window.startMeetingByType('l10');
  };

  /**
   * Delete Meeting
   */
  window.deleteMeeting = async function (meetingId) {
    if (!confirm('Are you sure you want to delete this meeting?')) return;
    const wsId = getActiveWorkspaceId();
    try {
      const res = await fetch(`/api/workspaces/${encodeURIComponent(wsId)}/meetings/${encodeURIComponent(meetingId)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        notify('Meeting removed', 'info');
        window.meetingsState.meetings = window.meetingsState.meetings.filter((m) => m.id !== meetingId);
        renderMeetingsDashboard();
      }
    } catch (err) {
      notify('Failed to delete meeting: ' + err.message, 'error');
    }
  };

  /**
   * Launch Meeting Runner Mode
   */
  window.launchMeetingRunner = async function (meetingId) {
    const wsId = getActiveWorkspaceId();
    try {
      // 1. Fetch meeting
      const res = await fetch(`/api/workspaces/${encodeURIComponent(wsId)}/meetings/${encodeURIComponent(meetingId)}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const payload = await res.json();
      const meeting = payload.data;

      // 2. If planned, set to in_progress via /start
      if (meeting.status === 'planned') {
        const startRes = await fetch(`/api/workspaces/${encodeURIComponent(wsId)}/meetings/${encodeURIComponent(meetingId)}/start`, {
          method: 'POST',
        });
        if (startRes.ok) {
          const startPayload = await startRes.json();
          window.meetingsState.currentMeeting = startPayload.data;
        } else {
          window.meetingsState.currentMeeting = meeting;
        }
      } else {
        window.meetingsState.currentMeeting = meeting;
      }

      const activeMtg = window.meetingsState.currentMeeting;
      if (activeMtg && Array.isArray(activeMtg.idsIssues) && activeMtg.idsIssues.length > 0) {
        window.meetingsState.activeIDSIssues = activeMtg.idsIssues.map((i) => ({ ...i }));
      }

      window.meetingsState.activeViewMode = 'runner';
      initRunnerTimers();
      renderMeetingRunner();
    } catch (err) {
      notify('Could not launch meeting runner: ' + err.message, 'error');
    }
  };

  /**
   * Initialize Section & Overall Timers
   */
  function initRunnerTimers() {
    clearInterval(window.meetingsState.timerInterval);
    clearInterval(window.meetingsState.overallTimerInterval);

    const meeting = window.meetingsState.currentMeeting;
    if (!meeting) return;

    const currentSecIdx = meeting.currentSectionIndex || 0;
    const currentSection = meeting.sections?.[currentSecIdx];
    const allocMinutes = currentSection ? currentSection.allocatedMinutes : 5;

    window.meetingsState.sectionRemainingSeconds = allocMinutes * 60;
    window.meetingsState.sectionElapsedSeconds = 0;
    window.meetingsState.meetingElapsedSeconds = 0;
    window.meetingsState.isTimerPaused = false;

    // Section countdown timer tick
    window.meetingsState.timerInterval = setInterval(() => {
      const digitsEl = document.getElementById('runner-countdown-digits');
      if (!digitsEl || !digitsEl.isConnected) {
        clearInterval(window.meetingsState.timerInterval);
        window.meetingsState.timerInterval = null;
        return;
      }
      if (window.meetingsState.isTimerPaused) return;

      window.meetingsState.sectionRemainingSeconds--;
      window.meetingsState.sectionElapsedSeconds++;
      window.meetingsState.meetingElapsedSeconds++;

      updateRunnerTimerUI();
    }, 1000);
  }

  /**
   * Update Runner Timer DOM Nodes in real-time
   */
  function updateRunnerTimerUI() {
    const rem = window.meetingsState.sectionRemainingSeconds;
    const digitsEl = document.getElementById('runner-countdown-digits');
    const fillEl = document.getElementById('runner-countdown-fill');
    const totalTimerEl = document.getElementById('runner-total-elapsed-text');

    if (digitsEl) {
      digitsEl.textContent = formatMMSS(rem);
      digitsEl.className = 'countdown-digits' + (rem < 0 ? ' danger' : rem <= 60 ? ' warning' : '');
    }

    if (fillEl && window.meetingsState.currentMeeting) {
      const curIdx = window.meetingsState.currentMeeting.currentSectionIndex || 0;
      const curSec = window.meetingsState.currentMeeting.sections?.[curIdx];
      const totalSec = (curSec?.allocatedMinutes || 5) * 60;
      const scale = Math.max(0, Math.min(1, rem / totalSec));
      fillEl.style.transform = `scaleX(${scale})`;
      fillEl.className = 'countdown-progress-fill' + (rem < 0 ? ' danger' : rem <= 60 ? ' warning' : '');
    }

    if (totalTimerEl) {
      totalTimerEl.textContent = formatMMSS(window.meetingsState.meetingElapsedSeconds);
    }
  }

  /**
   * Render Active Live Meeting Runner UI
   */
  function renderMeetingRunner() {
    const panel = document.getElementById('panel-meetings');
    const meeting = window.meetingsState.currentMeeting;
    if (!panel || !meeting) return;

    const sections = meeting.sections || [];
    const activeIdx = meeting.currentSectionIndex || 0;
    const activeSection = sections[activeIdx] || { title: 'L10 Agenda', allocatedMinutes: 5 };

    panel.innerHTML = `
      <div class="meeting-runner-container">
        <!-- Top Bar -->
        <div class="runner-top-bar">
          <div class="runner-title-group">
            <span class="runner-live-dot"></span>
            <div>
              <div class="runner-title-text">${escapeHTML(meeting.title)}</div>
              <div style="font-size:11.5px; color:#94a3b8;">Section ${activeIdx + 1} of ${sections.length}: ${escapeHTML(activeSection.title)}</div>
            </div>
          </div>
          <div style="display:flex; align-items:center; gap:12px;">
            <div class="runner-overall-timer-pill" title="Total meeting elapsed time">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>
              Total: <span id="runner-total-elapsed-text">${formatMMSS(window.meetingsState.meetingElapsedSeconds)}</span> / ${sections.reduce((acc, s) => acc + (s.allocatedMinutes || 0), 0) || 90}:00
            </div>
            <button class="meeting-pill-btn" onclick="window.exitRunnerToHub()" title="Return to meetings dashboard without stopping">
              Exit Runner
            </button>
            <button class="btn-meeting-danger" onclick="window.concludeCurrentMeeting()" title="Conclude meeting and review ratings">
              Conclude Meeting
            </button>
          </div>
        </div>

        <!-- 7-Section Stepper Navigation -->
        <div class="runner-stepper-bar">
          ${sections
            .map((sec, idx) => {
              const isCompleted = sec.isCompleted || idx < activeIdx;
              const isActive = idx === activeIdx;
              return `
              <div class="runner-step-item ${isActive ? 'active' : isCompleted ? 'completed' : ''}" onclick="window.jumpToSection(${idx})">
                <span class="step-num-badge">${isCompleted && !isActive ? '✓' : idx + 1}</span>
                <span>${escapeHTML(sec.title.split('(')[0].trim())}</span>
                <span class="step-duration-tag">${sec.allocatedMinutes}m</span>
              </div>
            `;
            })
            .join('')}
        </div>

        <!-- Main Body: Split Layout -->
        <div class="runner-body-layout">
          <!-- Left Workspace -->
          <div class="runner-workspace-panel" id="runner-active-section-panel">
            ${renderSectionWorkspace(activeIdx, activeSection, meeting)}
          </div>

          <!-- Right Sidebar: Big Timer & Global Quick Controls -->
          <div class="runner-side-controls">
            <!-- Big Countdown Card -->
            <div class="runner-countdown-card">
              <div style="font-size:12px; font-weight:600; text-transform:uppercase; color:#94a3b8; letter-spacing:0.5px;">
                ${escapeHTML(activeSection.title)} Timer
              </div>
              <div class="countdown-digits" id="runner-countdown-digits">
                ${formatMMSS(window.meetingsState.sectionRemainingSeconds)}
              </div>
              <div class="countdown-progress-bar-wrap">
                <div class="countdown-progress-fill" id="runner-countdown-fill" style="width: 100%;"></div>
              </div>

              <div class="countdown-timer-buttons">
                <button class="btn-timer-icon" onclick="window.toggleTimerPause()" id="btn-timer-pause" title="Pause / Resume Timer">
                  ${window.meetingsState.isTimerPaused ? '▶' : '⏸'}
                </button>
                <button class="btn-timer-icon" onclick="window.adjustTimerSeconds(-60)" title="Subtract 1 minute">-1m</button>
                <button class="btn-timer-icon" onclick="window.adjustTimerSeconds(60)" title="Add 1 minute">+1m</button>
                <button class="btn-timer-icon" onclick="window.resetCurrentSectionTimer()" title="Reset to allocated time">↺</button>
              </div>
            </div>

            <!-- Advance Section Action Button -->
            <button class="btn-meeting-primary" style="padding:12px; justify-content:center; font-size:14px;" onclick="window.advanceToNextSection()">
              Advance to Next Section ⏭
            </button>

            <!-- Quick Add Action Item (To-Do) -->
            <div style="background:#171926; border:1px solid rgba(255,255,255,0.07); border-radius:10px; padding:16px; display:flex; flex-direction:column; gap:10px;">
              <div style="font-size:12px; font-weight:700; text-transform:uppercase; color:#fbbf24; letter-spacing:0.5px; display:flex; align-items:center; gap:6px;">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 11 12 14 22 4"></polyline><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path></svg>
                7-Day Action Item (To-Do)
              </div>
              <input type="text" id="quick-action-task-input" aria-label="Action item title" class="meeting-form-input" placeholder="What needs to get done?" onkeydown="if(event.key==='Enter') window.submitQuickActionItem();" style="font-size:12px; padding:6px 10px;" />
              <div style="display:grid; grid-template-columns: 1fr 1fr; gap:6px;">
                <input type="text" id="quick-action-assignee-input" aria-label="Action item owner" class="meeting-form-input" placeholder="Owner (e.g. Vlad)" style="font-size:11px; padding:4px 8px;" />
                <input type="date" id="quick-action-due-input" aria-label="Action item due date" class="meeting-form-input" style="font-size:11px; padding:4px 8px;" />
              </div>
              <button class="meeting-pill-btn" style="justify-content:center; background:rgba(245,158,11,0.12); color:#fbbf24; border-color:rgba(245,158,11,0.3);" onclick="window.submitQuickActionItem()">
                + Commit To-Do (Syncs to PMTool)
              </button>
            </div>

            <!-- Running Action Items Count -->
            <div style="font-size:12px; color:#94a3b8; display:flex; align-items:center; justify-content:space-between; padding:8px 12px; background:#161827; border-radius:6px;">
              <span>Action Items Created Today:</span>
              <span style="font-weight:700; color:#ffffff;" id="runner-action-count-badge">${meeting.actionItems ? meeting.actionItems.length : 0}</span>
            </div>
          </div>
        </div>
      </div>
    `;

    // Set default due date to 7 days from now
    const dueEl = document.getElementById('quick-action-due-input');
    if (dueEl && !dueEl.value) {
      const d = new Date();
      d.setDate(d.getDate() + 7);
      dueEl.value = d.toISOString().split('T')[0];
    }
  }

  /**
   * Render Section Content Workspace according to EOS L10 Agenda
   */
  function renderSectionWorkspace(activeIdx, section, meeting) {
    const titleLower = (section.title || '').toLowerCase();

    // 1. V/TO / Vision (Quarterly Pulsing)
    if (titleLower.includes('v/to') || titleLower.includes('vision')) {
      return `
        <div class="section-intro-card" style="border-color: rgba(245, 158, 11, 0.35);">
          <div class="section-intro-title">${activeIdx + 1}. ${escapeHTML(section.title)} (${section.allocatedMinutes} Minutes)</div>
          <div class="section-intro-desc">
            Review the 2-page Vision/Traction Organizer. Ensure 100% leadership alignment on Core Values, Core Focus, 10-Year Target, Marketing Strategy, and 3-Year Picture.
          </div>
        </div>

        <div style="background:#171926; border:1px solid rgba(255,255,255,0.07); border-radius:10px; padding:20px; display:flex; flex-direction:column; gap:14px;">
          <div style="display:flex; align-items:center; justify-content:space-between;">
            <div style="font-size:14px; font-weight:700; color:#f1f5f9;">Vision / Traction Organizer (V/TO) Alignment</div>
            <button class="meeting-pill-btn" onclick="if(window.switchView) window.switchView('vision');" title="Jump to full Vision screen">
              Open Vision Module ↗
            </button>
          </div>
          <div style="display:grid; grid-template-columns: 1fr 1fr; gap:12px;">
            <div style="background:#131522; padding:12px; border-radius:8px; border:1px solid rgba(255,255,255,0.06);">
              <div style="font-size:11px; font-weight:700; text-transform:uppercase; color:#94a3b8; margin-bottom:4px;">Core Focus</div>
              <div style="font-size:13px; color:#e2e8f0;">Architecting cloud-native enterprise intelligence and high-velocity workflow systems.</div>
            </div>
            <div style="background:#131522; padding:12px; border-radius:8px; border:1px solid rgba(255,255,255,0.06);">
              <div style="font-size:11px; font-weight:700; text-transform:uppercase; color:#94a3b8; margin-bottom:4px;">10-Year Target</div>
              <div style="font-size:13px; color:#fbbf24; font-weight:600;">$50M ARR • Industry-standard edge execution platform for distributed teams.</div>
            </div>
          </div>
          <div style="display:flex; flex-direction:column; gap:8px; margin-top:6px;">
            <label style="display:flex; align-items:center; gap:10px; font-size:13px; color:#cbd5e1; cursor:pointer;">
              <input type="checkbox" style="accent-color:#f59e0b;" checked />
              <span>Core Values confirmed: Autonomous Mastery, Uncompromising Velocity, Client Obsession.</span>
            </label>
            <label style="display:flex; align-items:center; gap:10px; font-size:13px; color:#cbd5e1; cursor:pointer;">
              <input type="checkbox" style="accent-color:#f59e0b;" checked />
              <span>3-Year Picture & 1-Year Goals reaffirmed and calibrated.</span>
            </label>
          </div>
          <div style="margin-top:10px;">
            <label for="section-notes-input" class="meeting-form-label">Vision Alignment & Strategy Discussion Notes:</label>
            <textarea id="section-notes-input" class="meeting-form-textarea" rows="4" placeholder="Record vision calibration notes and decisions...">${escapeHTML(section.notes || '')}</textarea>
          </div>
        </div>
      `;
    }

    // 2. Scorecard Review
    if (titleLower.includes('scorecard')) {
      return `
        <div class="section-intro-card">
          <div class="section-intro-title">${activeIdx + 1}. ${escapeHTML(section.title)} (${section.allocatedMinutes} Minutes)</div>
          <div class="section-intro-desc">
            Review weekly measurables. Reporting ONLY: is each number On Track or Off Track? Do not discuss or problem-solve yet. If off-track, drop it directly into IDS!
          </div>
        </div>

        <div style="display:flex; flex-direction:column; gap:10px;">
          ${renderScorecardLiveList()}
        </div>

        <div style="margin-top:10px;">
          <label for="section-notes-input" class="meeting-form-label">Scorecard Section Notes:</label>
          <textarea id="section-notes-input" class="meeting-form-textarea" rows="3" placeholder="Key metric notes...">${escapeHTML(section.notes || '')}</textarea>
        </div>
      `;
    }

    // 3. Rock Review / Establish Rocks
    if (titleLower.includes('rock')) {
      return `
        <div class="section-intro-card">
          <div class="section-intro-title">${activeIdx + 1}. ${escapeHTML(section.title)} (${section.allocatedMinutes} Minutes)</div>
          <div class="section-intro-desc">
            Review 90-day priorities. Reporting ONLY: each owner simply states "On Track" or "Off Track". If off-track, drop it directly into IDS!
          </div>
        </div>

        <div style="display:flex; flex-direction:column; gap:10px;">
          ${renderRocksLiveList()}
        </div>

        <div style="margin-top:10px;">
          <label for="section-notes-input" class="meeting-form-label">Rock Review Notes:</label>
          <textarea id="section-notes-input" class="meeting-form-textarea" rows="3" placeholder="Milestone highlights...">${escapeHTML(section.notes || '')}</textarea>
        </div>
      `;
    }

    // 4. Headlines
    if (titleLower.includes('headline')) {
      return `
        <div class="section-intro-card">
          <div class="section-intro-title">${activeIdx + 1}. ${escapeHTML(section.title)} (${section.allocatedMinutes} Minutes)</div>
          <div class="section-intro-desc">
            Quick sharing of customer feedback, team achievements, or alerts. If an item requires team discussion or action, drop it into IDS.
          </div>
        </div>

        <div style="background:#171926; border:1px solid rgba(255,255,255,0.07); border-radius:10px; padding:18px; display:flex; flex-direction:column; gap:12px;">
          <div style="font-size:13.5px; font-weight:600; color:#f1f5f9;">Add a Headline:</div>
          <div style="display:flex; gap:8px;">
            <input type="text" id="headline-text-input" class="meeting-form-input" placeholder="e.g. Acme Corp upgraded to Enterprise Tier..." style="flex:1;" onkeydown="if(event.key==='Enter') window.addHeadlineItem();" />
            <button class="meeting-pill-btn" onclick="window.addHeadlineItem()">+ Add Headline</button>
          </div>
          <div id="headlines-list-container" style="display:flex; flex-direction:column; gap:8px; margin-top:8px;">
            <div class="ids-issue-item">
              <span style="font-size:13px; color:#cbd5e1;">⭐ Mobile SDK release adopted by 14 enterprise clients with 0 churn</span>
              <button class="meeting-pill-btn" style="padding:2px 8px; font-size:11px;" onclick="window.dropTextToIDS('Mobile SDK release adopted by 14 enterprise clients')">Push to IDS</button>
            </div>
            <div class="ids-issue-item">
              <span style="font-size:13px; color:#cbd5e1;">⚠️ Customer Support SLA fell to 94% on Thursday due to DNS migration</span>
              <button class="meeting-pill-btn" style="padding:2px 8px; font-size:11px; color:#f59e0b; border-color:rgba(245,158,11,0.3);" onclick="window.dropTextToIDS('Customer Support SLA fell to 94% on Thursday due to DNS migration')">Drop into IDS</button>
            </div>
          </div>
        </div>

        <div style="margin-top:10px;">
          <label for="section-notes-input" class="meeting-form-label">Headlines Notes:</label>
          <textarea id="section-notes-input" class="meeting-form-textarea" rows="3" placeholder="Headlines notes...">${escapeHTML(section.notes || '')}</textarea>
        </div>
      `;
    }

    // 5. IDS (Identify, Discuss, Solve) / Issues
    if (titleLower.includes('ids') || titleLower.includes('issue')) {
      return `
        <div class="section-intro-card" style="border-color: rgba(245, 158, 11, 0.35); box-shadow: inset 0 1px 0 rgba(245, 158, 11, 0.25);">
          <div class="section-intro-title">${activeIdx + 1}. ${escapeHTML(section.title)} (${section.allocatedMinutes} Minutes)</div>
          <div class="section-intro-desc">
            The heart of problem solving. Spend the majority of your time solving the top 3 issues forever.
            <br><b>1. Identify:</b> Uncover the real root cause, not just the symptom.
            <br><b>2. Discuss:</b> Open, honest dialogue. Everyone speaks once before anyone speaks twice.
            <br><b>3. Solve:</b> Agree on an action step and assign a 7-day To-Do.
          </div>
        </div>

        <div class="ids-add-box">
          <input type="text" id="new-ids-issue-input" class="ids-input" placeholder="Type a new issue to solve and press Enter..." onkeydown="if(event.key==='Enter') window.submitNewIDSIssue();" />
          <button class="btn-meeting-primary" style="padding:4px 12px; font-size:12px;" onclick="window.submitNewIDSIssue()">+ Add Issue</button>
        </div>

        <div class="ids-container" id="ids-issues-container">
          ${renderIDSIssuesList()}
        </div>

        <div style="margin-top:10px;">
          <label for="section-notes-input" class="meeting-form-label">IDS Discussion Notes & Root Cause Analysis:</label>
          <textarea id="section-notes-input" class="meeting-form-textarea" rows="5" placeholder="Document the root cause and resolution agreement...">${escapeHTML(section.notes || '')}</textarea>
        </div>
      `;
    }

    // 6. To-Do / Action Items / Next Steps
    if (titleLower.includes('to-do') || titleLower.includes('action') || titleLower.includes('next steps') || titleLower.includes('rollout')) {
      return `
        <div class="section-intro-card">
          <div class="section-intro-title">${activeIdx + 1}. ${escapeHTML(section.title)} (${section.allocatedMinutes} Minutes)</div>
          <div class="section-intro-desc">
            Review 7-day action items and commitments. Target is >90% completion rate. Mark items done, push forward, or assign new followups.
          </div>
        </div>

        <div class="action-items-table-wrap">
          ${renderActionItemsReviewTable(meeting)}
        </div>

        <div style="margin-top:10px;">
          <label for="section-notes-input" class="meeting-form-label">Action Items & Commitments Notes:</label>
          <textarea id="section-notes-input" class="meeting-form-textarea" rows="3" placeholder="Action item followups...">${escapeHTML(section.notes || '')}</textarea>
        </div>
      `;
    }

    // 7. Check-in & Wellbeing (1-on-1)
    if (titleLower.includes('check-in') || titleLower.includes('wellbeing')) {
      return `
        <div class="section-intro-card">
          <div class="section-intro-title">${activeIdx + 1}. ${escapeHTML(section.title)} (${section.allocatedMinutes} Minutes)</div>
          <div class="section-intro-desc">
            Personal check-in, energy levels, capacity calibration, and mental health check. Build trust and mutual understanding.
          </div>
        </div>
        <div style="background:#171926; border:1px solid rgba(255,255,255,0.07); border-radius:10px; padding:20px; display:flex; flex-direction:column; gap:14px;">
          <div style="font-size:14px; font-weight:600; color:#f1f5f9;">Wellbeing & Bandwidth Calibration:</div>
          <div style="display:grid; grid-template-columns: 1fr 1fr 1fr; gap:12px;">
            <div style="background:#131522; padding:12px; border-radius:8px; border:1px solid rgba(255,255,255,0.06); text-align:center;">
              <div style="font-size:11px; color:#94a3b8; font-weight:700; text-transform:uppercase;">Energy Level</div>
              <div style="font-size:20px; font-weight:700; color:#10b981; margin-top:4px;">9 / 10</div>
            </div>
            <div style="background:#131522; padding:12px; border-radius:8px; border:1px solid rgba(255,255,255,0.06); text-align:center;">
              <div style="font-size:11px; color:#94a3b8; font-weight:700; text-transform:uppercase;">Bandwidth</div>
              <div style="font-size:20px; font-weight:700; color:#3b82f6; margin-top:4px;">Optimal</div>
            </div>
            <div style="background:#131522; padding:12px; border-radius:8px; border:1px solid rgba(255,255,255,0.06); text-align:center;">
              <div style="font-size:11px; color:#94a3b8; font-weight:700; text-transform:uppercase;">Morale</div>
              <div style="font-size:20px; font-weight:700; color:#fbbf24; margin-top:4px;">High</div>
            </div>
          </div>
          <div style="margin-top:10px;">
            <label for="section-notes-input" class="meeting-form-label">Check-in Notes & Personal Context:</label>
            <textarea id="section-notes-input" class="meeting-form-textarea" rows="4" placeholder="Notes on energy, challenges, personal wins...">${escapeHTML(section.notes || '')}</textarea>
          </div>
        </div>
      `;
    }

    // 8. Priorities & Blockers / Standup
    if (titleLower.includes('priorit') || titleLower.includes('blocker') || titleLower.includes('achievement')) {
      return `
        <div class="section-intro-card">
          <div class="section-intro-title">${activeIdx + 1}. ${escapeHTML(section.title)} (${section.allocatedMinutes} Minutes)</div>
          <div class="section-intro-desc">
            Align on current high-leverage initiatives, deliverables, dependencies, and immediate blockers.
          </div>
        </div>
        <div style="background:#171926; border:1px solid rgba(255,255,255,0.07); border-radius:10px; padding:20px; display:flex; flex-direction:column; gap:14px;">
          <div style="font-size:14px; font-weight:600; color:#f1f5f9;">Focus & Blocker Review:</div>
          <div style="display:flex; flex-direction:column; gap:8px;">
            <label style="display:flex; align-items:center; gap:10px; font-size:13px; color:#cbd5e1; cursor:pointer;">
              <input type="checkbox" style="accent-color:#3b82f6;" checked />
              <span>Sprint priorities aligned with 90-day Rocks and milestone commitments.</span>
            </label>
            <label style="display:flex; align-items:center; gap:10px; font-size:13px; color:#cbd5e1; cursor:pointer;">
              <input type="checkbox" style="accent-color:#3b82f6;" checked />
              <span>External cross-team dependencies identified and confirmed.</span>
            </label>
          </div>
          <div style="margin-top:10px;">
            <label for="section-notes-input" class="meeting-form-label">Priorities & Blocker Discussion Notes:</label>
            <textarea id="section-notes-input" class="meeting-form-textarea" rows="4" placeholder="Document specific priorities and unblocking plans...">${escapeHTML(section.notes || '')}</textarea>
          </div>
        </div>
      `;
    }

    // 9. Feedback (1-on-1)
    if (titleLower.includes('feedback')) {
      return `
        <div class="section-intro-card">
          <div class="section-intro-title">${activeIdx + 1}. ${escapeHTML(section.title)} (${section.allocatedMinutes} Minutes)</div>
          <div class="section-intro-desc">
            Two-way transparent feedback. Both manager and direct report share actionable praise, coaching, and alignment observations.
          </div>
        </div>
        <div style="background:#171926; border:1px solid rgba(255,255,255,0.07); border-radius:10px; padding:20px; display:flex; flex-direction:column; gap:14px;">
          <div style="font-size:14px; font-weight:600; color:#f1f5f9;">Two-Way Feedback Prompts:</div>
          <div style="display:grid; grid-template-columns: 1fr 1fr; gap:12px;">
            <div style="background:#131522; padding:12px; border-radius:8px; border:1px solid rgba(255,255,255,0.06);">
              <div style="font-size:12px; font-weight:700; color:#fbbf24; margin-bottom:4px;">What's Working Well?</div>
              <div style="font-size:12px; color:#94a3b8;">Specific examples of impact, leadership, proactive communication, or ownership.</div>
            </div>
            <div style="background:#131522; padding:12px; border-radius:8px; border:1px solid rgba(255,255,255,0.06);">
              <div style="font-size:12px; font-weight:700; color:#38bdf8; margin-bottom:4px;">How Can We Improve?</div>
              <div style="font-size:12px; color:#94a3b8;">Constructive observations, coaching, support required, or process adjustments.</div>
            </div>
          </div>
          <div style="margin-top:10px;">
            <label for="section-notes-input" class="meeting-form-label">Feedback & Coaching Notes:</label>
            <textarea id="section-notes-input" class="meeting-form-textarea" rows="4" placeholder="Document feedback given and received...">${escapeHTML(section.notes || '')}</textarea>
          </div>
        </div>
      `;
    }

    // 10. Conclude / Rating
    if (titleLower.includes('conclude') || titleLower.includes('rating') || activeIdx === (meeting.sections.length - 1)) {
      return `
        <div class="section-intro-card">
          <div class="section-intro-title">${activeIdx + 1}. ${escapeHTML(section.title)} (${section.allocatedMinutes} Minutes)</div>
          <div class="section-intro-desc">
            Recap To-Dos created today, agree on cascading messages, and rate the meeting 1 to 10. The team goal is an average rating of 8 or higher.
          </div>
        </div>

        <!-- Recap Action Items created today -->
        <div style="background:#171926; border:1px solid rgba(255,255,255,0.07); border-radius:10px; padding:18px; display:flex; flex-direction:column; gap:12px;">
          <div style="font-size:14px; font-weight:700; color:#fbbf24;">Recap Action Items (7-Day To-Dos Created Today):</div>
          <div class="action-items-table-wrap">
            ${renderActionItemsReviewTable(meeting)}
          </div>
        </div>

        <!-- Cascading Messages -->
        <div style="background:#171926; border:1px solid rgba(255,255,255,0.07); border-radius:10px; padding:18px; display:flex; flex-direction:column; gap:8px;">
          <label for="cascading-messages-input" class="meeting-form-label">Cascading Messages (Who needs to be told what?):</label>
          <textarea id="cascading-messages-input" class="meeting-form-textarea" rows="3" placeholder="Messages to share with company or specific departments..."></textarea>
        </div>

        <!-- Meeting Rating 1-10 -->
        <div style="background:#171926; border:1px solid rgba(255,255,255,0.07); border-radius:10px; padding:18px; display:flex; flex-direction:column; gap:12px;">
          <div style="font-size:14px; font-weight:700; color:#ffffff; display:flex; align-items:center; justify-content:space-between;">
            <span>Meeting Rating (1–10):</span>
            <span id="average-rating-display" style="color:#fbbf24; font-size:16px;">
              Average: ${meeting.averageRating ? meeting.averageRating.toFixed(1) : '9.0'}/10
            </span>
          </div>
          <div class="ratings-container" id="conclude-ratings-box">
            ${renderRatingsSubmissionRows(meeting)}
          </div>
        </div>

        <!-- Finalize Button -->
        <div style="display:flex; justify-content:flex-end; gap:12px; margin-top:10px;">
          <button class="btn-meeting-primary" style="padding:10px 24px; font-size:14px;" onclick="window.concludeCurrentMeeting()">
            ✓ Complete Meeting & View Recap
          </button>
        </div>
      `;
    }

    // Default Segue / Good News / fallback
    return `
      <div class="section-intro-card">
        <div class="section-intro-title">${activeIdx + 1}. ${escapeHTML(section.title)} (${section.allocatedMinutes} Minutes)</div>
        <div class="section-intro-desc">
          Transition into the meeting. Share personal and professional wins. Connect as humans and clear your minds.
        </div>
      </div>

      <div style="background:#171926; border:1px solid rgba(255,255,255,0.07); border-radius:10px; padding:20px; display:flex; flex-direction:column; gap:14px;">
        <div style="font-size:14px; font-weight:600; color:#f1f5f9;">Session Checklist:</div>
        <div style="display:flex; flex-direction:column; gap:8px;">
          <label style="display:flex; align-items:center; gap:10px; font-size:13px; color:#cbd5e1; cursor:pointer;">
            <input type="checkbox" style="accent-color:#f59e0b;" checked />
            <span>Personal Good News: Share non-work highlights, family wins, hobbies.</span>
          </label>
          <label style="display:flex; align-items:center; gap:10px; font-size:13px; color:#cbd5e1; cursor:pointer;">
            <input type="checkbox" style="accent-color:#f59e0b;" checked />
            <span>Professional Good News: Client praises, released features, milestones hit.</span>
          </label>
        </div>

        <label for="section-notes-input" class="meeting-form-label" style="margin-top:10px;">Session Notes:</label>
        <textarea id="section-notes-input" class="meeting-form-textarea" rows="4" placeholder="Record notes...">${escapeHTML(section.notes || '')}</textarea>
      </div>
    `;
  }

  /**
   * Helper: Render Scorecards Live in Section 1
   */
  function renderScorecardLiveList() {
    const sc = window.meetingsState.cachedScorecards;
    const measurables = sc && sc.measurables && sc.measurables.length > 0 ? sc.measurables : [
      { id: 'm1', title: 'Weekly Revenue ($)', target: '$80,000', owner: { name: 'Alice' }, status: 'on_track' },
      { id: 'm2', title: 'Qualified Demo Calls', target: '25', owner: { name: 'Vlad' }, status: 'on_track' },
    ];

    return measurables
      .map((m) => {
        const title = m.title || m.name || 'Measurable';
        const owner = (typeof m.owner === 'object' && m.owner ? m.owner.name : m.owner) || 'Team';
        const goalStr = m.goal || (m.operator && m.target !== undefined ? `${m.operator} ${m.target}` : (m.target || 'N/A'));

        let isOff = m.status === 'off_track';
        if (m.entries && m.target !== undefined) {
          const entryKeys = Object.keys(m.entries).sort().reverse();
          if (entryKeys.length > 0) {
            const latestVal = parseFloat(m.entries[entryKeys[0]]);
            const targetVal = parseFloat(m.target);
            if (!isNaN(latestVal) && !isNaN(targetVal)) {
              const op = m.operator || '>=';
              if (op === '>=' && latestVal < targetVal) isOff = true;
              else if (op === '<=' && latestVal > targetVal) isOff = true;
              else if (op === '>' && latestVal <= targetVal) isOff = true;
              else if (op === '<' && latestVal >= targetVal) isOff = true;
              else if (op === '=' && latestVal !== targetVal) isOff = true;
              else isOff = false;
            }
          }
        }

        return `
        <div class="ids-issue-item">
          <div style="display:flex; align-items:center; gap:12px; flex:1;">
            <span style="font-size:11px; padding:2px 8px; border-radius:4px; font-weight:600; ${isOff ? 'background:rgba(239,68,68,0.15); color:#f87171;' : 'background:rgba(16,185,129,0.15); color:#34d399;'}">
              ${isOff ? 'OFF TRACK' : 'ON TRACK'}
            </span>
            <span style="font-weight:600; font-size:13.5px; color:#f1f5f9;">${escapeHTML(title)}</span>
            <span style="font-size:12px; color:#94a3b8;">Goal: ${escapeHTML(goalStr)}</span>
            <span style="font-size:11.5px; color:#64748b;">(Owner: ${escapeHTML(owner)})</span>
          </div>
          ${
            isOff
              ? `
            <button class="btn-solve-issue" style="background:rgba(245,158,11,0.15); color:#fbbf24; border-color:rgba(245,158,11,0.3);" data-name="${escapeHTML(title)}" onclick="window.dropScorecardToIDS(this.getAttribute('data-name'))">
              + Drop into IDS
            </button>
          `
              : `
            <span style="font-size:11.5px; color:#10b981;">✓ On Pace</span>
          `
          }
        </div>
      `;
      })
      .join('');
  }

  /**
   * Helper: Render Rocks Live in Section 2
   */
  function renderRocksLiveList() {
    const rk = window.meetingsState.cachedRocks;
    const rocks = rk && rk.rocks && rk.rocks.length > 0 ? rk.rocks : [
      { id: 'r1', title: 'Complete Cloudflare Turnstile & SSO Integration', ownerName: 'Alice', status: 'on_track', progress: 85 },
      { id: 'r2', title: 'Launch Enterprise Knowledge Base & Wiki Engine', ownerName: 'Vlad', status: 'on_track', progress: 40 },
    ];

    return rocks
      .map((r) => {
        const isOff = r.status === 'off_track';
        const title = r.title || 'Quarterly Rock';
        const owner = r.ownerName || (typeof r.owner === 'object' && r.owner ? r.owner.name : r.owner) || 'Team';
        const progress = r.progress !== undefined
          ? r.progress
          : (r.status === 'complete'
              ? 100
              : (Array.isArray(r.milestones) && r.milestones.length > 0
                  ? Math.round((r.milestones.filter((ms) => ms.status === 'completed').length / r.milestones.length) * 100)
                  : (r.status === 'on_track' ? 65 : 25)));

        return `
        <div class="ids-issue-item">
          <div style="display:flex; align-items:center; gap:12px; flex:1;">
            <span style="font-size:11px; padding:2px 8px; border-radius:4px; font-weight:600; ${isOff ? 'background:rgba(239,68,68,0.15); color:#f87171;' : 'background:rgba(16,185,129,0.15); color:#34d399;'}">
              ${isOff ? 'OFF TRACK' : 'ON TRACK'}
            </span>
            <span style="font-weight:600; font-size:13.5px; color:#f1f5f9;">${escapeHTML(title)}</span>
            <span style="font-size:12px; color:#94a3b8;">${progress}% Complete</span>
            <span style="font-size:11.5px; color:#64748b;">(Owner: ${escapeHTML(owner)})</span>
          </div>
          ${
            isOff
              ? `
            <button class="btn-solve-issue" style="background:rgba(245,158,11,0.15); color:#fbbf24; border-color:rgba(245,158,11,0.3);" data-title="${escapeHTML(title)}" onclick="window.dropRockToIDS(this.getAttribute('data-title'))">
              + Drop into IDS
            </button>
          `
              : `
            <span style="font-size:11.5px; color:#10b981;">✓ On Pace</span>
          `
          }
        </div>
      `;
      })
      .join('');
  }

  /**
   * Helper: Render Action Items Review Table
   */
  function renderActionItemsReviewTable(meeting) {
    const items = meeting.actionItems || [];
    if (items.length === 0) {
      return `<div style="padding:16px; text-align:center; color:#64748b; font-size:12.5px;">No action items recorded for this session yet.</div>`;
    }

    return items
      .map(
        (item) => `
      <div class="action-item-row ${item.isCompleted ? 'completed' : ''}">
        <input type="checkbox" ${item.isCompleted ? 'checked' : ''} onchange="window.toggleActionItem('${item.id}', this.checked)" style="accent-color:#10b981; cursor:pointer;" />
        <span class="action-item-title">${escapeHTML(item.task)}</span>
        <span class="action-item-assignee">👤 ${escapeHTML(item.assigneeName || 'Unassigned')}</span>
        <span class="action-item-due">📅 ${item.dueDate || '7 Days'}</span>
      </div>
    `
      )
      .join('');
  }

  /**
   * Helper: Render IDS Issues List
   */
  function renderIDSIssuesList() {
    const issues = window.meetingsState.activeIDSIssues || [];
    if (issues.length === 0) {
      return `<div style="padding:24px; text-align:center; color:#64748b; font-size:13px;">No issues on the list. Good job, or add issues using the input above!</div>`;
    }

    return issues
      .map((issue, idx) => {
        return `
        <div class="ids-issue-item ${issue.isSolved ? 'action-item-row completed' : ''}">
          <span class="ids-rank-badge">#${idx + 1}</span>
          <span class="ids-issue-text">${escapeHTML(issue.text)}</span>
          <div style="display:flex; align-items:center; gap:6px;">
            <button class="btn-solve-issue" onclick="window.markIssueSolved(${idx})">
              ${issue.isSolved ? 'Solved ✓' : '✓ Mark Solved'}
            </button>
            <button class="meeting-pill-btn" style="padding:4px 8px; color:#ef4444; border-color:transparent;" onclick="window.removeIDSIssue(${idx})">
              ✕
            </button>
          </div>
        </div>
      `;
      })
      .join('');
  }

  /**
   * Helper: Render Rating submission rows
   */
  function renderRatingsSubmissionRows(meeting) {
    const attendees = window.teamMembers && window.teamMembers.length > 0
      ? Array.from(new Set(window.teamMembers.map((m) => m.name)))
      : ['Vlad', 'Alice'];
    return attendees
      .map((att) => {
        return `
        <div class="rating-row">
          <div class="rating-attendee-name">👤 ${att}</div>
          <div class="rating-input-group">
            <span style="font-size:12px; color:#94a3b8;">Rating:</span>
            <select class="rating-score-select" onchange="window.recordAttendeeRating('${att}', this.value)">
              <option value="10">10 / 10</option>
              <option value="9" selected>9 / 10</option>
              <option value="8">8 / 10</option>
              <option value="7">7 / 10 (Off Track)</option>
              <option value="6">6 / 10 (Off Track)</option>
              <option value="5">5 / 10</option>
            </select>
          </div>
        </div>
      `;
      })
      .join('');
  }

  // --- Runner Actions & Interactions ---

  window.toggleTimerPause = function () {
    window.meetingsState.isTimerPaused = !window.meetingsState.isTimerPaused;
    const btn = document.getElementById('btn-timer-pause');
    if (btn) btn.textContent = window.meetingsState.isTimerPaused ? '▶' : '⏸';
  };

  window.adjustTimerSeconds = function (seconds) {
    window.meetingsState.sectionRemainingSeconds += seconds;
    updateRunnerTimerUI();
  };

  window.resetCurrentSectionTimer = function () {
    const meeting = window.meetingsState.currentMeeting;
    if (!meeting) return;
    const curIdx = meeting.currentSectionIndex || 0;
    const curSec = meeting.sections?.[curIdx];
    const mins = curSec ? curSec.allocatedMinutes : 5;
    window.meetingsState.sectionRemainingSeconds = mins * 60;
    updateRunnerTimerUI();
  };

  window.jumpToSection = function (index) {
    saveCurrentSectionNotes();
    if (!window.meetingsState.currentMeeting) return;
    window.meetingsState.currentMeeting.currentSectionIndex = index;
    initRunnerTimers();
    renderMeetingRunner();
  };

  window.advanceToNextSection = async function () {
    saveCurrentSectionNotes();
    const meeting = window.meetingsState.currentMeeting;
    if (!meeting) return;

    const curIdx = meeting.currentSectionIndex || 0;
    const nextIdx = curIdx + 1;
    const wsId = getActiveWorkspaceId();

    if (nextIdx >= (meeting.sections ? meeting.sections.length : 7)) {
      window.concludeCurrentMeeting();
      return;
    }

    try {
      const res = await fetch(`/api/workspaces/${encodeURIComponent(wsId)}/meetings/${encodeURIComponent(meeting.id)}/advance-section`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nextSectionIndex: nextIdx,
          notes: document.getElementById('section-notes-input')?.value || '',
        }),
      });

      if (res.ok) {
        const payload = await res.json();
        window.meetingsState.currentMeeting = payload.data;
      } else {
        meeting.currentSectionIndex = nextIdx;
      }
    } catch (e) {
      meeting.currentSectionIndex = nextIdx;
    }

    initRunnerTimers();
    renderMeetingRunner();
  };

  function saveCurrentSectionNotes() {
    const notesEl = document.getElementById('section-notes-input');
    const meeting = window.meetingsState.currentMeeting;
    if (!notesEl || !meeting) return;
    const curIdx = meeting.currentSectionIndex || 0;
    if (meeting.sections && meeting.sections[curIdx]) {
      meeting.sections[curIdx].notes = notesEl.value;
    }
  }

  window.exitRunnerToHub = function () {
    window.meetingsState.activeViewMode = 'hub';
    clearInterval(window.meetingsState.timerInterval);
    renderMeetingsDashboard();
  };

  // --- Action Item Creation & Sync ---

  window.submitQuickActionItem = async function () {
    const taskInput = document.getElementById('quick-action-task-input');
    const assigneeInput = document.getElementById('quick-action-assignee-input');
    const dueInput = document.getElementById('quick-action-due-input');

    if (!taskInput || !taskInput.value.trim()) {
      notify('Please specify the action item task.', 'warning');
      return;
    }

    const taskText = taskInput.value.trim();
    const assignee = assigneeInput ? assigneeInput.value.trim() || 'Vlad' : 'Vlad';
    const dueDate = dueInput ? dueInput.value : '';
    const wsId = getActiveWorkspaceId();
    const meeting = window.meetingsState.currentMeeting;

    if (!meeting) return;

    try {
      const res = await fetch(`/api/workspaces/${encodeURIComponent(wsId)}/meetings/${encodeURIComponent(meeting.id)}/action-items`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          task: taskText,
          assigneeName: assignee,
          dueDate,
        }),
      });

      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const payload = await res.json();
      if (payload.success) {
        if (Array.isArray(payload.actionItems)) {
          meeting.actionItems = payload.actionItems;
        } else if (payload.data) {
          meeting.actionItems = meeting.actionItems || [];
          meeting.actionItems.push(payload.data);
        }
        notify('Action item synced to PMTool tasks!', 'success');
        taskInput.value = '';

        // Update badge and active panel table
        const countBadge = document.getElementById('runner-action-count-badge');
        if (countBadge) countBadge.textContent = meeting.actionItems.length;

        // If currently in Section 4 or 6, re-render
        if (meeting.currentSectionIndex === 4 || meeting.currentSectionIndex === 6) {
          renderMeetingRunner();
        }
      }
    } catch (err) {
      notify('Failed to create action item: ' + err.message, 'error');
    }
  };

  window.toggleActionItem = async function (actId, isCompleted) {
    const wsId = getActiveWorkspaceId();
    const meeting = window.meetingsState.currentMeeting;
    if (!meeting) return;

    try {
      const res = await fetch(`/api/workspaces/${encodeURIComponent(wsId)}/meetings/${encodeURIComponent(meeting.id)}/action-items/${encodeURIComponent(actId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isCompleted }),
      });

      if (res.ok) {
        const item = meeting.actionItems?.find((a) => a.id === actId);
        if (item) item.isCompleted = isCompleted;
      }
    } catch (e) {
      console.warn(e);
    }
  };

  // --- IDS Operations ---

  async function syncIDSIssuesToBackend() {
    const meeting = window.meetingsState.currentMeeting;
    const wsId = getActiveWorkspaceId();
    if (!meeting?.id) return;
    try {
      await fetch(`/api/workspaces/${encodeURIComponent(wsId)}/meetings/${encodeURIComponent(meeting.id)}/ids-issues`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idsIssues: window.meetingsState.activeIDSIssues || [] }),
      });
    } catch (e) {
      console.warn('Failed to sync IDS issues to backend:', e);
    }
  }

  window.submitNewIDSIssue = function () {
    const input = document.getElementById('new-ids-issue-input');
    if (!input || !input.value.trim()) return;
    window.meetingsState.activeIDSIssues.push({ text: input.value.trim(), isSolved: false });
    input.value = '';
    const container = document.getElementById('ids-issues-container');
    if (container) container.innerHTML = renderIDSIssuesList();
    notify('Issue added to IDS board', 'info');
    syncIDSIssuesToBackend();
  };

  window.dropScorecardToIDS = function (metricName) {
    window.meetingsState.activeIDSIssues.unshift({
      text: `[Scorecard Off Track]: ${metricName} fell below weekly target`,
      isSolved: false,
    });
    notify(`Dropped "${metricName}" into IDS!`, 'info');
    syncIDSIssuesToBackend();
  };

  window.dropRockToIDS = function (rockTitle) {
    window.meetingsState.activeIDSIssues.unshift({
      text: `[Rock Off Track]: ${rockTitle} behind schedule`,
      isSolved: false,
    });
    notify(`Dropped "${rockTitle}" into IDS!`, 'info');
    syncIDSIssuesToBackend();
  };

  window.dropTextToIDS = function (text) {
    window.meetingsState.activeIDSIssues.unshift({ text, isSolved: false });
    notify('Headline dropped into IDS!', 'info');
    syncIDSIssuesToBackend();
  };

  window.markIssueSolved = function (idx) {
    if (window.meetingsState.activeIDSIssues[idx]) {
      window.meetingsState.activeIDSIssues[idx].isSolved = !window.meetingsState.activeIDSIssues[idx].isSolved;
      const container = document.getElementById('ids-issues-container');
      if (container) container.innerHTML = renderIDSIssuesList();
      syncIDSIssuesToBackend();
    }
  };

  window.removeIDSIssue = function (idx) {
    window.meetingsState.activeIDSIssues.splice(idx, 1);
    const container = document.getElementById('ids-issues-container');
    if (container) container.innerHTML = renderIDSIssuesList();
    syncIDSIssuesToBackend();
  };

  window.addHeadlineItem = function () {
    const input = document.getElementById('headline-text-input');
    if (!input || !input.value.trim()) return;
    const txt = input.value.trim();
    input.value = '';
    const container = document.getElementById('headlines-list-container');
    if (container) {
      const div = document.createElement('div');
      div.className = 'ids-issue-item';
      div.innerHTML = `
        <span style="font-size:13px; color:#cbd5e1;">📰 ${escapeHTML(txt)}</span>
        <button class="meeting-pill-btn" style="padding:2px 8px; font-size:11px;" data-text="${escapeHTML(txt)}" onclick="window.dropTextToIDS(this.getAttribute('data-text'))">Push to IDS</button>
      `;
      container.appendChild(div);
    }
  };

  // --- Ratings & Conclude ---

  window.recordAttendeeRating = async function (userName, scoreStr) {
    const score = parseInt(scoreStr, 10);
    const meeting = window.meetingsState.currentMeeting;
    const wsId = getActiveWorkspaceId();
    if (!meeting) return;

    try {
      const res = await fetch(`/api/workspaces/${encodeURIComponent(wsId)}/meetings/${encodeURIComponent(meeting.id)}/ratings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userName,
          userEmail: `${userName.toLowerCase()}@vollko.example`,
          rating: score,
        }),
      });

      if (res.ok) {
        const payload = await res.json();
        meeting.averageRating = payload.averageRating !== undefined ? payload.averageRating : payload.data?.averageRating;
        const avgEl = document.getElementById('average-rating-display');
        if (avgEl) {
          avgEl.textContent = `Average: ${meeting.averageRating !== undefined && meeting.averageRating !== null ? Number(meeting.averageRating).toFixed(1) : '—'}/10`;
        }
      }
    } catch (e) {
      console.warn(e);
    }
  };

  window.concludeCurrentMeeting = async function () {
    const meeting = window.meetingsState.currentMeeting;
    const wsId = getActiveWorkspaceId();
    if (!meeting) return;

    clearInterval(window.meetingsState.timerInterval);
    clearInterval(window.meetingsState.overallTimerInterval);

    try {
      const res = await fetch(`/api/workspaces/${encodeURIComponent(wsId)}/meetings/${encodeURIComponent(meeting.id)}/conclude`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          notes: document.getElementById('section-notes-input')?.value || '',
          cascadingMessages: document.getElementById('cascading-messages-input')?.value || '',
          idsIssues: window.meetingsState.activeIDSIssues || [],
        }),
      });

      if (res.ok) {
        notify('Meeting successfully completed!', 'success');
        window.openMeetingRecapModal(meeting.id);
        window.loadMeetingsData();
      }
    } catch (err) {
      notify('Failed to finalize meeting: ' + err.message, 'error');
    }
  };

  // --- Recap Modal & Calendar Export ---

  window.openMeetingRecapModal = async function (meetingId) {
    const wsId = getActiveWorkspaceId();
    try {
      const res = await fetch(`/api/workspaces/${encodeURIComponent(wsId)}/meetings/${encodeURIComponent(meetingId)}/recap`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const payload = await res.json();
      const data = payload.data;

      const avgStr = data.averageRating !== undefined && data.averageRating !== null ? Number(data.averageRating).toFixed(1) + '/10' : 'N/A';
      if (typeof window.saveFocusTrigger === 'function') window.saveFocusTrigger();
      const modalHtml = `
        <div class="modal-overlay meeting-modal-overlay active" id="meeting-recap-modal" role="dialog" aria-modal="true" aria-label="Meeting Executive Recap" onclick="if(event.target===this) window.closeMeetingRecapModal()">
          <div class="meeting-modal-card">
            <div class="meeting-modal-header">
              <div class="meeting-modal-title">Meeting Executive Recap: ${escapeHTML(data.title)}</div>
              <button class="meeting-pill-btn" onclick="window.closeMeetingRecapModal()">✕</button>
            </div>
            <div class="meeting-modal-body">
              <div style="display:flex; align-items:center; gap:16px; background:#181a29; padding:12px 16px; border-radius:8px;">
                <span style="font-size:13px; color:#cbd5e1;">⭐ Average Rating: <b style="color:#fbbf24;">${avgStr}</b></span>
                <span style="font-size:13px; color:#cbd5e1;">⏱ Duration: <b>${data.durationMinutes} minutes</b></span>
                <span style="font-size:13px; color:#cbd5e1;">🎯 To-Dos Created: <b>${data.actionItems ? data.actionItems.length : 0}</b></span>
              </div>

              <div style="display:flex; gap:8px; border-bottom:1px solid rgba(255,255,255,0.08); padding-bottom:8px;">
                <button class="meeting-pill-btn active" id="btn-tab-recap-md" onclick="window.toggleRecapTab('md')">Markdown Summary</button>
                <button class="meeting-pill-btn" id="btn-tab-recap-html" onclick="window.toggleRecapTab('html')">Email HTML Preview</button>
              </div>

              <div class="recap-preview-pane" id="recap-content-md">${escapeHTML(data.markdown)}</div>
              <div class="recap-preview-pane" id="recap-content-html" style="display:none; background:#ffffff; color:#1e293b;">${data.html}</div>
            </div>
            <div class="meeting-modal-footer">
              <button class="meeting-pill-btn" onclick="navigator.clipboard.writeText(document.getElementById('recap-content-md').innerText); window.showToast('Markdown copied to clipboard!','success');">
                Copy Markdown
              </button>
              <a href="/api/workspaces/${encodeURIComponent(wsId)}/meetings/${meetingId}/ics" download class="meeting-pill-btn" style="color:#fbbf24; border-color:rgba(245,158,11,0.3);">
                Download .ics Calendar
              </a>
              <button class="btn-meeting-primary" onclick="window.closeMeetingRecapModal()">Done</button>
            </div>
          </div>
        </div>
      `;

      // Remove existing if any
      document.getElementById('meeting-recap-modal')?.remove();
      document.body.insertAdjacentHTML('beforeend', modalHtml);
    } catch (err) {
      notify('Could not load meeting recap: ' + err.message, 'error');
    }
  };

  window.toggleRecapTab = function (tab) {
    const mdEl = document.getElementById('recap-content-md');
    const htmlEl = document.getElementById('recap-content-html');
    const btnMd = document.getElementById('btn-tab-recap-md');
    const btnHtml = document.getElementById('btn-tab-recap-html');

    if (tab === 'md') {
      if (mdEl) mdEl.style.display = 'block';
      if (htmlEl) htmlEl.style.display = 'none';
      btnMd?.classList.add('active');
      btnHtml?.classList.remove('active');
    } else {
      if (mdEl) mdEl.style.display = 'none';
      if (htmlEl) htmlEl.style.display = 'block';
      btnMd?.classList.remove('active');
      btnHtml?.classList.add('active');
    }
  };

  window.closeMeetingRecapModal = function () {
    document.getElementById('meeting-recap-modal')?.remove();
    if (typeof window.restoreFocusTrigger === 'function') window.restoreFocusTrigger();
  };

  // --- Schedule Meeting Modal ---

  window.openScheduleMeetingModal = function (defaultDateStr, defaultType) {
    const activeFilter = window.meetingsState.activeFilter;
    const selectedType = defaultType || (activeFilter && activeFilter !== 'all' ? activeFilter : 'l10');

    const defaultTitles = {
      l10: 'Weekly Leadership Level 10 Meeting',
      quarterly_pulsing: 'Q2 Strategic Alignment & Rock Setting Session',
      one_on_one: 'Leadership & Direct Report 1-on-1 Sync',
      standup: 'Daily Team Standup',
    };
    const defaultTitle = defaultTitles[selectedType] || 'Weekly Leadership Level 10 Meeting';

    if (typeof window.saveFocusTrigger === 'function') window.saveFocusTrigger();
    const modalHtml = `
      <div class="modal-overlay meeting-modal-overlay active" id="schedule-meeting-modal" role="dialog" aria-modal="true" aria-label="Schedule New Session" onclick="if(event.target===this) window.closeScheduleMeetingModal()">
        <div class="meeting-modal-card">
          <div class="meeting-modal-header">
            <div class="meeting-modal-title">Schedule New Session</div>
            <button class="meeting-pill-btn" onclick="window.closeScheduleMeetingModal()">✕</button>
          </div>
          <div class="meeting-modal-body">
            <div class="meeting-form-group">
              <label for="sched-title-input" class="meeting-form-label">Meeting Title</label>
              <input type="text" id="sched-title-input" class="meeting-form-input" value="${escapeHTML(defaultTitle)}" />
            </div>
            <div class="meeting-form-group">
              <label for="sched-type-select" class="meeting-form-label">Meeting Type & Agenda Template</label>
              <select id="sched-type-select" class="meeting-form-select" onchange="
                const titles = { l10: 'Weekly Leadership Level 10 Meeting', quarterly_pulsing: 'Q2 Strategic Alignment & Rock Setting Session', one_on_one: 'Leadership & Direct Report 1-on-1 Sync', standup: 'Daily Team Standup' };
                const inp = document.getElementById('sched-title-input');
                if (inp) inp.value = titles[this.value] || 'Meeting Session';
              ">
                <option value="l10" ${selectedType === 'l10' ? 'selected' : ''}>Level 10 (90 mins — Segue, Scorecard, Rocks, Headlines, To-Dos, IDS, Conclude)</option>
                <option value="one_on_one" ${selectedType === 'one_on_one' ? 'selected' : ''}>1-on-1 Session (45 mins — Check-in, Priorities, Feedback, Commitments)</option>
                <option value="quarterly_pulsing" ${selectedType === 'quarterly_pulsing' ? 'selected' : ''}>Quarterly Pulsing (1-Day — V/TO Alignment, Next Quarter Rocks, Deep IDS)</option>
                <option value="standup" ${selectedType === 'standup' ? 'selected' : ''}>Standup (15 mins — Achievements, Priorities, Blockers)</option>
              </select>
            </div>
            <div style="display:grid; grid-template-columns: 1fr 1fr; gap:12px;">
              <div class="meeting-form-group">
                <label for="sched-datetime-input" class="meeting-form-label">Date & Time</label>
                <input type="datetime-local" id="sched-datetime-input" class="meeting-form-input" />
              </div>
              <div class="meeting-form-group">
                <label for="sched-team-select" class="meeting-form-label">Team / Department</label>
                <select id="sched-team-select" class="meeting-form-select">
                  <option value="leadership" selected>[LT] Leadership Team</option>
                  <option value="engineering">[ENG] Engineering & Product</option>
                  <option value="marketing">[MKT] Growth & Marketing</option>
                  <option value="sales">[REV] Sales & Revenue</option>
                  <option value="operations">[OPS] Operations & People</option>
                </select>
              </div>
            </div>
          </div>
          <div class="meeting-modal-footer">
            <button class="meeting-pill-btn" onclick="window.closeScheduleMeetingModal()">Cancel</button>
            <button class="btn-meeting-primary" onclick="window.confirmScheduleMeeting()">Schedule & Create</button>
          </div>
        </div>
      </div>
    `;

    document.getElementById('schedule-meeting-modal')?.remove();
    document.body.insertAdjacentHTML('beforeend', modalHtml);

    const dateEl = document.getElementById('sched-datetime-input');
    if (dateEl) {
      if (defaultDateStr) {
        dateEl.value = `${defaultDateStr}T09:00`;
      } else {
        const nextTue = new Date();
        nextTue.setDate(nextTue.getDate() + ((2 + 7 - nextTue.getDay()) % 7 || 7));
        nextTue.setHours(9, 0, 0, 0);
        dateEl.value = nextTue.toISOString().slice(0, 16);
      }
    }
  };

  window.confirmScheduleMeeting = async function () {
    const title = document.getElementById('sched-title-input')?.value || 'Meeting';
    const meetingType = document.getElementById('sched-type-select')?.value || 'l10';
    const scheduledAt = document.getElementById('sched-datetime-input')?.value;
    const teamId = document.getElementById('sched-team-select')?.value || 'leadership';
    const wsId = getActiveWorkspaceId();

    try {
      const res = await fetch(`/api/workspaces/${encodeURIComponent(wsId)}/meetings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          meetingType,
          scheduledAt: scheduledAt ? new Date(scheduledAt).toISOString() : new Date().toISOString(),
          teamId,
        }),
      });

      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      notify('Session scheduled successfully!', 'success');
      window.closeScheduleMeetingModal();
      await window.loadMeetingsData(true);

      // Trigger calendar view refresh if active
      if (typeof window.renderCalendar === 'function') {
        window.renderCalendar();
      }
      if (window.selectedCalendarDayDate && typeof window.openCalendarDayModal === 'function') {
        window.openCalendarDayModal(window.selectedCalendarDayDate);
      }
    } catch (err) {
      notify('Failed to schedule session: ' + err.message, 'error');
    }
  };

  window.closeScheduleMeetingModal = function () {
    document.getElementById('schedule-meeting-modal')?.remove();
    if (typeof window.restoreFocusTrigger === 'function') window.restoreFocusTrigger();
  };

  try {
    Object.defineProperty(window, 'allMeetings', {
      get: () => window.meetingsState?.meetings || [],
      configurable: true,
    });
  } catch {}
})();
