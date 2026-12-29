/**
 * PMTool — EOS V/TO (Vision/Traction Organizer) Implementation
 * Real-time, directly editable, with version history & team switching
 */

(function () {
  'use strict';

  // Build team-specific default V/TO data
  function buildDefaultVisionData(teamId = 'leadership') {
    const normTeam = (teamId || 'leadership').toLowerCase();
    const teamMap = {
      leadership: { name: 'Leadership Team', badge: 'LT' },
      engineering: { name: 'Engineering & Product', badge: 'ENG' },
      sales: { name: 'Sales & Revenue', badge: 'SALES' },
      marketing: { name: 'Growth Marketing', badge: 'MKT' },
      operations: { name: 'Operations & People', badge: 'OPS' },
      finance: { name: 'Finance & Compliance', badge: 'FIN' },
    };
    const team = teamMap[normTeam] || { name: `${teamId.charAt(0).toUpperCase() + teamId.slice(1)} Team`, badge: teamId.slice(0, 3).toUpperCase() };

    return {
      teamId: normTeam,
      teamName: team.name,
      teamBadge: team.badge,
      useWithAllTeams: true,
      coreValues: [],
      coreFocus: {
        purpose: '',
        niche: ''
      },
      tenYearTarget: '',
      marketingStrategy: {
        targetMarket: '',
        uniques: [],
        provenProcess: '',
        guarantee: ''
      },
      threeYearPicture: {
        futureDate: '2029-12-31',
        revenue: { label: 'Revenue', value: '' },
        profit: { label: 'Profit', value: '' },
        measurables: [],
        whatDoesItLookLike: []
      },
      traction: {
        oneYearPlan: {
          futureDate: '2026-12-31',
          revenue: { label: 'Revenue', value: '' },
          profit: { label: 'Profit', value: '' },
          measurables: [],
          goals: []
        },
        quarterlyRocks: {
          futureDate: '2026-03-31',
          revenue: { label: 'Revenue', value: '' },
          profit: { label: 'Profit', value: '' },
          measurables: [],
          rocks: []
        },
        issuesList: []
      }
    };
  }

  const DEFAULT_VISION_DATA = buildDefaultVisionData('leadership');

  // State
  let currentVision = JSON.parse(JSON.stringify(DEFAULT_VISION_DATA));
  let currentTeamId = 'leadership';
  let currentTeamName = 'Leadership Team';
  let currentTeamBadge = 'LT';
  let activeTab = 'vision'; // 'vision' | 'traction'
  let saveDebounceTimer = null;
  let activeHistoryList = [];

  const TEAMS = [
    { id: 'leadership', name: 'Leadership Team', badge: 'LT' },
    { id: 'engineering', name: 'Engineering & Product', badge: 'ENG' },
    { id: 'marketing', name: 'Growth & Marketing', badge: 'MKT' },
    { id: 'sales', name: 'Sales & Revenue', badge: 'REV' },
    { id: 'operations', name: 'Operations & People', badge: 'OPS' }
  ];

  // Helper: Get active workspace
  function getWorkspaceId() {
    return window.activeWorkspaceId || window.currentWorkspaceId || localStorage.getItem('pmtool_active_workspace') || 'ws_main';
  }

  // Deep-merge loaded or cached data with team-specific defaults
  function mergeVisionData(data, targetTeamId = currentTeamId) {
    const effectiveTeamId = data?.teamId || targetTeamId || 'leadership';
    const def = buildDefaultVisionData(effectiveTeamId);
    if (!data || typeof data !== 'object') {
      return JSON.parse(JSON.stringify(def));
    }
    return {
      teamId: data.teamId || def.teamId,
      teamName: data.teamName || def.teamName,
      teamBadge: data.teamBadge || def.teamBadge,
      useWithAllTeams: data.useWithAllTeams !== undefined ? data.useWithAllTeams : def.useWithAllTeams,
      coreValues: Array.isArray(data.coreValues) && data.coreValues.length ? data.coreValues : def.coreValues,
      coreFocus: {
        purpose: data.coreFocus?.purpose ?? def.coreFocus.purpose,
        niche: data.coreFocus?.niche ?? def.coreFocus.niche,
      },
      tenYearTarget: data.tenYearTarget ?? def.tenYearTarget,
      marketingStrategy: {
        targetMarket: data.marketingStrategy?.targetMarket ?? def.marketingStrategy.targetMarket,
        uniques: Array.isArray(data.marketingStrategy?.uniques) && data.marketingStrategy.uniques.length ? data.marketingStrategy.uniques : def.marketingStrategy.uniques,
        provenProcess: data.marketingStrategy?.provenProcess ?? def.marketingStrategy.provenProcess,
        guarantee: data.marketingStrategy?.guarantee ?? def.marketingStrategy.guarantee,
      },
      threeYearPicture: {
        futureDate: data.threeYearPicture?.futureDate ?? def.threeYearPicture.futureDate,
        revenue: {
          label: data.threeYearPicture?.revenue?.label ?? def.threeYearPicture.revenue.label,
          value: data.threeYearPicture?.revenue?.value ?? def.threeYearPicture.revenue.value,
        },
        profit: {
          label: data.threeYearPicture?.profit?.label ?? def.threeYearPicture.profit.label,
          value: data.threeYearPicture?.profit?.value ?? def.threeYearPicture.profit.value,
        },
        measurables: Array.isArray(data.threeYearPicture?.measurables) && data.threeYearPicture.measurables.length ? data.threeYearPicture.measurables : def.threeYearPicture.measurables,
        whatDoesItLookLike: Array.isArray(data.threeYearPicture?.whatDoesItLookLike) && data.threeYearPicture.whatDoesItLookLike.length ? data.threeYearPicture.whatDoesItLookLike : def.threeYearPicture.whatDoesItLookLike,
      },
      traction: {
        oneYearPlan: {
          futureDate: data.traction?.oneYearPlan?.futureDate ?? def.traction.oneYearPlan.futureDate,
          revenue: {
            label: data.traction?.oneYearPlan?.revenue?.label ?? def.traction.oneYearPlan.revenue.label,
            value: data.traction?.oneYearPlan?.revenue?.value ?? def.traction.oneYearPlan.revenue.value,
          },
          profit: {
            label: data.traction?.oneYearPlan?.profit?.label ?? def.traction.oneYearPlan.profit.label,
            value: data.traction?.oneYearPlan?.profit?.value ?? def.traction.oneYearPlan.profit.value,
          },
          measurables: Array.isArray(data.traction?.oneYearPlan?.measurables) && data.traction.oneYearPlan.measurables.length ? data.traction.oneYearPlan.measurables : def.traction.oneYearPlan.measurables,
          goals: Array.isArray(data.traction?.oneYearPlan?.goals) && data.traction.oneYearPlan.goals.length ? data.traction.oneYearPlan.goals : def.traction.oneYearPlan.goals,
        },
        quarterlyRocks: {
          futureDate: data.traction?.quarterlyRocks?.futureDate ?? def.traction.quarterlyRocks.futureDate,
          rocks: Array.isArray(data.traction?.quarterlyRocks?.rocks) && data.traction.quarterlyRocks.rocks.length ? data.traction.quarterlyRocks.rocks : def.traction.quarterlyRocks.rocks,
        },
        issuesList: Array.isArray(data.traction?.issuesList) && data.traction.issuesList.length ? data.traction.issuesList : def.traction.issuesList,
      }
    };
  }

  // Load Vision from API / localStorage
  async function loadVisionData() {
    const wsId = getWorkspaceId();
    const reqTeamId = currentTeamId;
    const cacheKey = `pmtool_vision_${wsId}_${reqTeamId}`;

    // 1. Try cache first, fallback to seeded team defaults immediately
    let loadedFromCache = false;
    try {
      const cached = localStorage.getItem(cacheKey);
      if (cached) {
        currentVision = mergeVisionData(JSON.parse(cached), reqTeamId);
        loadedFromCache = true;
      }
    } catch (e) {}

    if (!loadedFromCache) {
      currentVision = buildDefaultVisionData(reqTeamId);
    }

    // 2. Render immediately so the user experiences instantaneous switching
    renderVisionView();

    // 3. Fetch from D1 Backend asynchronously in background
    try {
      const res = await fetch(`/api/workspaces/${wsId}/vision?teamId=${reqTeamId}`);
      if (res.ok) {
        const json = await res.json();
        if (json.success && json.data && currentTeamId === reqTeamId) {
          currentVision = mergeVisionData(json.data, reqTeamId);
          try {
            localStorage.setItem(cacheKey, JSON.stringify(currentVision));
          } catch (e) {}
          renderVisionView();
        }
      }
    } catch (e) {
      console.warn('Vision backend unreachable, using cached/default state');
    }
  }

  // Save Vision data to D1 & localStorage
  async function saveVisionData(silent = false, snapshotName = null) {
    const wsId = getWorkspaceId();
    const cacheKey = `pmtool_vision_${wsId}_${currentTeamId}`;

    try {
      localStorage.setItem(cacheKey, JSON.stringify(currentVision));
    } catch (e) {}

    try {
      const res = await fetch(`/api/workspaces/${wsId}/vision`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          teamId: currentTeamId,
          data: currentVision,
          snapshotName: snapshotName || null
        })
      });

      if (res.ok && !silent) {
        showSaveToast();
      }
    } catch (e) {
      console.warn('Could not persist vision to cloud D1:', e);
      if (!silent && window.showToast) {
        window.showToast('Saved locally in offline mode', 'info');
      }
    }
  }

  function debouncedSave() {
    clearTimeout(saveDebounceTimer);
    saveDebounceTimer = setTimeout(() => {
      saveVisionData(true);
    }, 500);
  }

  function showSaveToast() {
    const existing = document.getElementById('vto-save-toast');
    if (existing) existing.remove();

    const toast = document.createElement('div');
    toast.id = 'vto-save-toast';
    toast.className = 'vto-save-indicator';
    toast.innerHTML = `
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"></polyline></svg>
      <span>Vision saved</span>
    `;
    document.body.appendChild(toast);

    setTimeout(() => {
      toast.style.transition = 'opacity 0.3s ease, transform 0.3s ease';
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(10px)';
      setTimeout(() => toast.remove(), 300);
    }, 1600);
  }

  // Render Full Vision Interface
  function renderVisionView() {
    const container = document.getElementById('panel-vision');
    if (!container) return;

    try {
      container.innerHTML = `
      <!-- 1. Top Sub-Header Bar -->
      <div class="vision-header-bar">
        <div class="vision-header-left">
          <div class="vision-title-badge">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"></path><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"></path><path d="M4 22h16"></path><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"></path><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"></path><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"></path></svg>
            <span>V/TO</span>
          </div>

          <div class="vision-nav-tabs">
            <button class="vision-nav-tab ${activeTab === 'vision' ? 'active' : ''}" onclick="window.switchVisionTab('vision')">Vision</button>
            <button class="vision-nav-tab ${activeTab === 'traction' ? 'active' : ''}" onclick="window.switchVisionTab('traction')">Traction</button>
          </div>
        </div>

        <div class="vision-actions-right">
          <button class="vision-btn" onclick="window.openManageSectionsModal()" title="Manage visible sections">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path></svg>
            <span>Manage sections</span>
          </button>

          <button class="vision-btn" onclick="window.openVisionHistoryModal()" title="View Version Snapshots and Revert History">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 14 14"></polyline></svg>
            <span>Vision history</span>
          </button>

          <button class="vision-btn" onclick="window.exportVisionPrompt()" title="Print / Export Vision Document">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 6 2 18 2 18 9"></polyline><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"></path><rect x="6" y="14" width="12" height="8"></rect></svg>
            <span>Print ▾</span>
          </button>

          <button class="vision-btn" onclick="window.openVisionHelpModal()" title="V/TO Help & Guide" style="padding:5px 8px;">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"></path><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>
          </button>
        </div>
      </div>

      <!-- 2. Sub-Bar: Team Switcher -->
      <div class="vision-sub-bar">
        <div class="vision-team-selector">
          <button class="vision-team-btn" onclick="window.toggleVisionTeamDropdown(event)" id="vision-team-dropdown-btn">
            <span class="vision-team-badge">${currentTeamBadge}</span>
            <span>${currentTeamName}</span>
            <span style="font-size:10px; opacity:0.6;">▾</span>
          </button>
          <div class="vto-options-menu" id="vision-team-menu" style="display:none; left:0; right:auto;">
            ${TEAMS.map(t => `
              <button class="vto-menu-item" onclick="window.selectVisionTeam('${t.id}', '${t.name}', '${t.badge}')">
                <span style="display:flex; align-items:center; gap:8px;">
                  <span class="vision-team-badge" style="background:${t.id === currentTeamId ? 'var(--vto-orange)' : 'var(--vto-purple-badge)'}">${t.badge}</span>
                  <span>${t.name}</span>
                </span>
                ${t.id === currentTeamId ? '<span style="color:var(--vto-orange);">✓</span>' : ''}
              </button>
            `).join('')}
          </div>
        </div>

        <div style="font-size:11.5px; color:var(--text-muted); display:flex; align-items:center; gap:6px;">
          <span>All fields are directly editable</span>
          <span style="opacity:0.4;">·</span>
          <span>Click any text to edit</span>
        </div>
      </div>

      <!-- 3. Scrollable Content Area -->
      <div class="vision-scroll-container">
        ${activeTab === 'vision' ? renderVisionGrid() : renderTractionGrid()}
      </div>
    `;

      setupInlineEditListeners();
    } catch (err) {
      console.error('Failed to render Vision view:', err);
      container.innerHTML = `
        <div style="padding:40px; text-align:center; color:#94a3b8;">
          <p>Failed to render Vision (V/TO) view.</p>
          <button class="vision-btn" onclick="window.loadVisionData()" style="margin-top:10px; color:var(--vto-orange);">Retry</button>
        </div>
      `;
    }
  }

  // Render Vision 2-Column Grid matching Screenshot 1 & 2
  function renderVisionGrid() {
    const cv = currentVision.coreValues || [];
    const cf = currentVision.coreFocus || {};
    const ms = currentVision.marketingStrategy || {};
    const ty = currentVision.threeYearPicture || {};

    return `
      <div class="vision-grid">
        <!-- LEFT COLUMN: Core Foundation & Strategy -->
        <div class="vision-col">

          <!-- Core Values -->
          <div class="vto-card" id="card-core-values">
            <div class="vto-section-header">
              <div class="vto-section-title">
                <span>Core values</span>
                <span class="vto-info-icon" title="3–7 guiding principles that define your organization's culture">i</span>
              </div>
              <button class="vto-edit-btn" onclick="window.openEditCoreValuesModal()" title="Edit Core Values in modal">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>
                <span>Edit</span>
              </button>
            </div>
            <div class="vto-card-body">
              <div class="vto-values-list">
                ${cv.map((val, idx) => `
                  <div class="vto-value-item">
                    <span class="vto-value-number">${idx + 1}.</span>
                    <div class="vto-value-content">
                      <div class="vto-value-title vto-editable" contenteditable="true" data-path="coreValues.${idx}.title" data-placeholder="Value Title">${escapeHtml(val.title)}</div>
                      <div class="vto-value-desc vto-editable" contenteditable="true" data-path="coreValues.${idx}.description" data-placeholder="Add explanation...">${escapeHtml(val.description)}</div>
                    </div>
                  </div>
                `).join('')}
              </div>
              <button class="btn-icon-subtle" onclick="window.addCoreValueItem()" style="align-self:flex-start; margin-top:4px; font-size:11.5px; color:var(--vto-orange); display:inline-flex; align-items:center; gap:4px; background:transparent; border:none; cursor:pointer;">
                <span>+ Add value</span>
              </button>
            </div>
          </div>

          <!-- Core Focus -->
          <div class="vto-card" id="card-core-focus">
            <div class="vto-section-header">
              <div class="vto-section-title">
                <span>Core focus</span>
                <span class="vto-info-icon" title="Your Purpose, Cause, or Passion, and your specific Niche">i</span>
              </div>
              <button class="vto-edit-btn" onclick="window.openQuickEditModal('Core Focus', 'coreFocus')" title="Edit section">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>
              </button>
            </div>
            <div class="vto-card-body">
              <!-- Purpose / Cause / Passion -->
              <div class="vto-block">
                <div class="vto-block-header">
                  <span class="vto-block-label">Purpose/Cause/Passion</span>
                  <button class="vto-edit-btn" onclick="window.openQuickEditModal('Purpose/Cause/Passion', 'coreFocus.purpose')" title="Edit Purpose">✎</button>
                </div>
                <div class="vto-block-text vto-editable" contenteditable="true" data-path="coreFocus.purpose" data-placeholder="Why does your organization exist?">${escapeHtml(cf.purpose || '')}</div>
              </div>

              <!-- Niche -->
              <div class="vto-block" style="margin-top:8px;">
                <div class="vto-block-header">
                  <span class="vto-block-label">Niche</span>
                  <button class="vto-edit-btn" onclick="window.openQuickEditModal('Niche', 'coreFocus.niche')" title="Edit Niche">✎</button>
                </div>
                <div class="vto-block-text vto-editable" contenteditable="true" data-path="coreFocus.niche" data-placeholder="What do you excel at doing for whom?">${escapeHtml(cf.niche || '')}</div>
              </div>
            </div>
          </div>

          <!-- 10-year target -->
          <div class="vto-card" id="card-10-year-target">
            <div class="vto-section-header">
              <div class="vto-section-title">
                <span>10-year target</span>
                <span class="vto-info-icon" title="Your big, hairy, audacious long-term goal (BHAG)">i</span>
              </div>
              <button class="vto-edit-btn" onclick="window.openQuickEditModal('10-year target', 'tenYearTarget')" title="Edit 10-year target">✎</button>
            </div>
            <div class="vto-card-body">
              <div class="vto-block-text vto-editable" contenteditable="true" data-path="tenYearTarget" data-placeholder="State your clear 10-year goal...">${escapeHtml(currentVision.tenYearTarget || '')}</div>
            </div>
          </div>

          <!-- Marketing Strategy -->
          <div class="vto-card" id="card-marketing-strategy">
            <div class="vto-section-header">
              <div class="vto-section-title">
                <span>Marketing strategy</span>
                <span class="vto-info-icon" title="Target Market, 3 Uniques, Proven Process, and Guarantee">i</span>
              </div>
              <button class="vto-edit-btn" onclick="window.openQuickEditModal('Marketing Strategy', 'marketingStrategy')" title="Edit Marketing Strategy">✎</button>
            </div>
            <div class="vto-card-body">
              <!-- Target market / "The list" -->
              <div class="vto-block">
                <div class="vto-block-header">
                  <span class="vto-block-label">Target market / "The list"</span>
                  <button class="vto-edit-btn" onclick="window.openQuickEditModal('Target Market', 'marketingStrategy.targetMarket')" title="Edit Target market">✎</button>
                </div>
                <div class="vto-block-text vto-editable" contenteditable="true" data-path="marketingStrategy.targetMarket" data-placeholder="Ideal customers, demographics, psychographics, decision makers...">${escapeHtml(ms.targetMarket || '')}</div>
              </div>

              <!-- 3 Uniques -->
              <div class="vto-block" style="margin-top:10px;">
                <div class="vto-block-header">
                  <span class="vto-block-label">3 Uniques</span>
                  <button class="vto-edit-btn" onclick="window.addUniqueItem()" title="Add Unique">+ Add</button>
                </div>
                <div class="vto-values-list">
                  ${(ms.uniques || []).map((u, idx) => `
                    <div class="vto-value-item">
                      <span class="vto-value-number">${idx + 1}.</span>
                      <div class="vto-value-content">
                        <div class="vto-value-title vto-editable" contenteditable="true" data-path="marketingStrategy.uniques.${idx}.title">${escapeHtml(u.title)}</div>
                        <div class="vto-value-desc vto-editable" contenteditable="true" data-path="marketingStrategy.uniques.${idx}.description">${escapeHtml(u.description)}</div>
                      </div>
                    </div>
                  `).join('')}
                </div>
              </div>
            </div>
          </div>

        </div>

        <!-- RIGHT COLUMN: 3-Year Picture -->
        <div class="vision-col">

          <div class="vto-card" id="card-3-year-picture">
            <div class="vto-section-header">
              <div class="vto-section-title">
                <span>3-year picture</span>
                <span class="vto-info-icon" title="Clear definition of where your organization will be 3 years from today">i</span>
              </div>
              <button class="vto-edit-btn" onclick="window.openEditThreeYearModal()" title="Edit 3-Year Picture">✎</button>
            </div>
            <div class="vto-card-body">

              <!-- Future Date -->
              <div class="vto-metric-row">
                <span class="vto-metric-label">Future date</span>
                <span class="vto-metric-value vto-editable" contenteditable="true" data-path="threeYearPicture.futureDate">${escapeHtml(ty.futureDate || 'Aug 10, 2028')}</span>
              </div>

              <!-- Revenue -->
              <div class="vto-metric-row">
                <span class="vto-metric-label vto-editable" contenteditable="true" data-path="threeYearPicture.revenue.label">${escapeHtml(ty.revenue?.label || 'Revenue')}</span>
                <span class="vto-metric-value vto-editable" contenteditable="true" data-path="threeYearPicture.revenue.value">${escapeHtml(ty.revenue?.value || '$20m')}</span>
              </div>

              <!-- Profit -->
              <div class="vto-metric-row">
                <span class="vto-metric-label vto-editable" contenteditable="true" data-path="threeYearPicture.profit.label">${escapeHtml(ty.profit?.label || '18%+m Profit')}</span>
                <span class="vto-metric-value vto-editable" contenteditable="true" data-path="threeYearPicture.profit.value">${escapeHtml(ty.profit?.value || '$4m')}</span>
              </div>

              <!-- Measurables -->
              <div class="vto-block" style="margin-top:8px;">
                <div class="vto-block-header">
                  <span class="vto-block-label">Measurables</span>
                  <button class="vto-edit-btn" onclick="window.addMeasurableItem()">+ Add</button>
                </div>
                <div class="vto-measurables-list">
                  ${(ty.measurables || []).map((m, idx) => `
                    <div class="vto-measurable-item">
                      <span class="vto-editable" contenteditable="true" data-path="threeYearPicture.measurables.${idx}.label" style="font-weight:600; color:var(--text-primary);">${escapeHtml(m.label)}</span>
                      <div style="display:flex; align-items:center;">
                        <span class="vto-badge vto-editable" contenteditable="true" data-path="threeYearPicture.measurables.${idx}.badge">${escapeHtml(m.badge || 'N')}</span>
                        <span class="vto-editable" contenteditable="true" data-path="threeYearPicture.measurables.${idx}.target" style="font-weight:700; color:var(--text-primary);">${escapeHtml(m.target || '')}</span>
                      </div>
                    </div>
                  `).join('')}
                </div>
              </div>

              <!-- What does it look like? -->
              <div class="vto-block" style="margin-top:12px;">
                <div class="vto-block-header">
                  <span class="vto-block-label">What does it look like?</span>
                  <button class="vto-edit-btn" onclick="window.addChecklistItem()">+ Add</button>
                </div>
                <div class="vto-checklist">
                  ${(ty.whatDoesItLookLike || []).map((item, idx) => `
                    <div class="vto-checklist-item ${item.done ? 'done' : ''}">
                      <input type="checkbox" class="vto-checkbox" ${item.done ? 'checked' : ''} onchange="window.toggleChecklistItem(${idx}, this.checked)">
                      <div class="vto-check-text vto-editable" contenteditable="true" data-path="threeYearPicture.whatDoesItLookLike.${idx}.text" style="flex:1;">${escapeHtml(item.text)}</div>
                      <button class="btn-icon-subtle" onclick="window.deleteChecklistItem(${idx})" title="Delete item" style="padding:0 2px; color:var(--text-muted); opacity:0.4; font-size:11px;">×</button>
                    </div>
                  `).join('')}
                </div>
              </div>

            </div>
          </div>

        </div>
      </div>
    `;
  }

  // Render Full EOS Traction Page (1-Year Plan, Quarterly Rocks, Issues List)
  function renderTractionGrid() {
    if (!currentVision.traction) {
      currentVision.traction = JSON.parse(JSON.stringify(DEFAULT_VISION_DATA.traction));
    }
    const tr = currentVision.traction;
    const oy = tr.oneYearPlan || {};
    const qr = tr.quarterlyRocks || {};
    const iss = tr.issuesList || [];

    return `
      <div class="vision-grid">
        <!-- LEFT COLUMN: 1-Year Plan -->
        <div class="vision-col">

          <div class="vto-card" id="card-1-year-plan">
            <div class="vto-section-header">
              <div class="vto-section-title">
                <span>1-year plan</span>
                <span class="vto-info-icon" title="Your annual revenue, profit, measurables, and 3–7 key goals for the next 12 months">i</span>
              </div>
              <button class="vto-edit-btn" onclick="window.openQuickEditModal('1-Year Goals', 'traction.oneYearPlan')" title="Quick edit">✎</button>
            </div>
            <div class="vto-card-body">

              <!-- Future Date -->
              <div class="vto-metric-row">
                <span class="vto-metric-label">Future date</span>
                <span class="vto-metric-value vto-editable" contenteditable="true" data-path="traction.oneYearPlan.futureDate">${escapeHtml(oy.futureDate || 'Dec 31, 2026')}</span>
              </div>

              <!-- Revenue -->
              <div class="vto-metric-row">
                <span class="vto-metric-label vto-editable" contenteditable="true" data-path="traction.oneYearPlan.revenue.label">${escapeHtml(oy.revenue?.label || 'Revenue')}</span>
                <span class="vto-metric-value vto-editable" contenteditable="true" data-path="traction.oneYearPlan.revenue.value">${escapeHtml(oy.revenue?.value || '$8.5m')}</span>
              </div>

              <!-- Profit -->
              <div class="vto-metric-row">
                <span class="vto-metric-label vto-editable" contenteditable="true" data-path="traction.oneYearPlan.profit.label">${escapeHtml(oy.profit?.label || 'Profit (20%)')}</span>
                <span class="vto-metric-value vto-editable" contenteditable="true" data-path="traction.oneYearPlan.profit.value">${escapeHtml(oy.profit?.value || '$1.7m')}</span>
              </div>

              <!-- Measurables -->
              <div class="vto-block" style="margin-top:8px;">
                <div class="vto-block-header">
                  <span class="vto-block-label">Measurables</span>
                  <button class="vto-edit-btn" onclick="window.addOneYearMeasurable()">+ Add</button>
                </div>
                <div class="vto-measurables-list">
                  ${(oy.measurables || []).map((m, idx) => `
                    <div class="vto-measurable-item">
                      <span class="vto-editable" contenteditable="true" data-path="traction.oneYearPlan.measurables.${idx}.label" style="font-weight:600; color:var(--text-primary);">${escapeHtml(m.label)}</span>
                      <div style="display:flex; align-items:center;">
                        <span class="vto-badge vto-editable" contenteditable="true" data-path="traction.oneYearPlan.measurables.${idx}.badge">${escapeHtml(m.badge || '#')}</span>
                        <span class="vto-editable" contenteditable="true" data-path="traction.oneYearPlan.measurables.${idx}.target" style="font-weight:700; color:var(--text-primary);">${escapeHtml(m.target || '')}</span>
                      </div>
                    </div>
                  `).join('')}
                </div>
              </div>

              <!-- Goals for the Year -->
              <div class="vto-block" style="margin-top:12px;">
                <div class="vto-block-header">
                  <span class="vto-block-label">Goals for the year</span>
                  <button class="vto-edit-btn" onclick="window.addOneYearGoal()">+ Add Goal</button>
                </div>
                <div class="vto-checklist">
                  ${(oy.goals || []).map((g, idx) => `
                    <div class="vto-checklist-item ${g.done ? 'done' : ''}">
                      <input type="checkbox" class="vto-checkbox" ${g.done ? 'checked' : ''} onchange="window.toggleOneYearGoal(${idx}, this.checked)">
                      <div class="vto-check-text vto-editable" contenteditable="true" data-path="traction.oneYearPlan.goals.${idx}.text" style="flex:1;">${escapeHtml(g.text)}</div>
                      <button class="btn-icon-subtle" onclick="window.deleteOneYearGoal(${idx})" title="Delete goal" style="padding:0 2px; color:var(--text-muted); opacity:0.4; font-size:11px;">×</button>
                    </div>
                  `).join('')}
                </div>
              </div>

            </div>
          </div>

        </div>

        <!-- RIGHT COLUMN: Quarterly Rocks & Issues List -->
        <div class="vision-col">

          <!-- Quarterly Rocks -->
          <div class="vto-card" id="card-quarterly-rocks">
            <div class="vto-section-header">
              <div class="vto-section-title">
                <span>Rocks (90-day priorities)</span>
                <span class="vto-info-icon" title="3–7 most important priorities for the business this quarter">i</span>
              </div>
              <div style="display:flex; align-items:center; gap:8px;">
                <span class="vto-editable" contenteditable="true" data-path="traction.quarterlyRocks.futureDate" style="font-size:11.5px; color:var(--text-muted); font-weight:600;">${escapeHtml(qr.futureDate || 'Sep 30, 2026')}</span>
                <button class="vto-edit-btn" onclick="window.addRockItem()" title="Add Rock">+ Add Rock</button>
              </div>
            </div>
            <div class="vto-card-body">
              <div style="display:flex; flex-direction:column; gap:8px;">
                ${(qr.rocks || []).map((rock, idx) => `
                  <div class="vto-rock-row">
                    <div class="vto-editable" contenteditable="true" data-path="traction.quarterlyRocks.rocks.${idx}.title" style="font-weight:600; color:var(--text-primary); line-height:1.35;">${escapeHtml(rock.title)}</div>
                    <div class="vto-editable" contenteditable="true" data-path="traction.quarterlyRocks.rocks.${idx}.owner" style="font-size:11.5px; color:var(--text-secondary);">${escapeHtml(rock.owner || 'Unassigned')}</div>
                    <div>
                      <span class="vto-status-badge ${rock.status || 'on_track'}" onclick="window.cycleRockStatus(${idx})" title="Click to cycle status (On Track / Off Track / Complete)">
                        ${formatStatusLabel(rock.status)}
                      </span>
                    </div>
                    <div>
                      <button class="vto-sync-task-btn" onclick="window.syncRockToTask(${idx})" title="Push as task to PMTool Board">
                        + Task
                      </button>
                    </div>
                    <button class="btn-icon-subtle" onclick="window.deleteRockItem(${idx})" title="Delete rock" style="color:var(--text-muted); padding:2px;">×</button>
                  </div>
                `).join('')}
              </div>
            </div>
          </div>

          <!-- Issues List (IDS) -->
          <div class="vto-card" id="card-issues-list">
            <div class="vto-section-header">
              <div class="vto-section-title">
                <span>Issues list (IDS)</span>
                <span class="vto-info-icon" title="Prioritized list of organizational issues to Identify, Discuss, and Solve">i</span>
              </div>
              <button class="vto-edit-btn" onclick="window.addIssueItem()" title="Add Issue">+ Add Issue</button>
            </div>
            <div class="vto-card-body">
              <div style="display:flex; flex-direction:column; gap:8px;">
                ${(iss || []).map((issue, idx) => `
                  <div class="vto-issue-row ${issue.status === 'solved' ? 'solved' : ''}">
                    <div class="vto-priority-badge">#${idx + 1}</div>
                    <div class="vto-issue-text vto-editable" contenteditable="true" data-path="traction.issuesList.${idx}.text" style="color:var(--text-primary); line-height:1.35;">${escapeHtml(issue.text || issue.issue || '')}</div>
                    <div class="vto-editable" contenteditable="true" data-path="traction.issuesList.${idx}.owner" style="font-size:11.5px; color:var(--text-secondary);">${escapeHtml(issue.owner || 'Anyone')}</div>
                    <div>
                      <span class="vto-status-badge ${issue.status === 'solved' ? 'complete' : (issue.status === 'in_progress' ? 'off_track' : 'on_track')}" onclick="window.cycleIssueStatus(${idx})" title="Click to cycle status">
                        ${issue.status === 'solved' ? 'Solved' : (issue.status === 'in_progress' ? 'In Progress' : 'Open')}
                      </span>
                    </div>
                    <button class="btn-icon-subtle" onclick="window.deleteIssueItem(${idx})" title="Delete issue" style="color:var(--text-muted); padding:2px;">×</button>
                  </div>
                `).join('')}
              </div>
            </div>
          </div>

        </div>
      </div>
    `;
  }

  function formatStatusLabel(st) {
    if (st === 'complete') return 'Complete';
    if (st === 'off_track') return 'Off Track';
    return 'On Track';
  }

  // Setup inline editable listeners
  function setupInlineEditListeners() {
    const editables = document.querySelectorAll('.vto-editable');
    editables.forEach(el => {
      el.addEventListener('blur', function () {
        const path = this.getAttribute('data-path');
        if (!path) return;
        const val = this.innerText.trim();
        setObjectValue(currentVision, path, val);
        debouncedSave();
      });

      el.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && !e.shiftKey && this.tagName !== 'DIV') {
          e.preventDefault();
          this.blur();
        }
      });
    });
  }

  // Helper to set nested object value by dotted path
  function setObjectValue(obj, path, value) {
    const parts = path.split('.');
    let cur = obj;
    for (let i = 0; i < parts.length - 1; i++) {
      const p = parts[i];
      if (cur[p] === undefined) {
        cur[p] = {};
      }
      cur = cur[p];
    }
    cur[parts[parts.length - 1]] = value;
  }

  function getObjectValue(obj, path) {
    return path.split('.').reduce((o, i) => (o ? o[i] : undefined), obj);
  }

  function escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // Toggle item in 3-year picture checklist
  window.toggleChecklistItem = function (idx, checked) {
    if (currentVision.threeYearPicture?.whatDoesItLookLike?.[idx]) {
      currentVision.threeYearPicture.whatDoesItLookLike[idx].done = !!checked;
      saveVisionData(true);
      renderVisionView();
    }
  };

  window.deleteChecklistItem = function (idx) {
    if (currentVision.threeYearPicture?.whatDoesItLookLike) {
      currentVision.threeYearPicture.whatDoesItLookLike.splice(idx, 1);
      saveVisionData(true);
      renderVisionView();
    }
  };

  window.addChecklistItem = function () {
    if (!currentVision.threeYearPicture) currentVision.threeYearPicture = {};
    if (!currentVision.threeYearPicture.whatDoesItLookLike) currentVision.threeYearPicture.whatDoesItLookLike = [];
    currentVision.threeYearPicture.whatDoesItLookLike.push({
      id: `look_${Date.now()}`,
      text: 'New milestone bullet',
      done: false
    });
    saveVisionData(true);
    renderVisionView();
  };

  window.addMeasurableItem = function () {
    if (!currentVision.threeYearPicture) currentVision.threeYearPicture = {};
    if (!currentVision.threeYearPicture.measurables) currentVision.threeYearPicture.measurables = [];
    currentVision.threeYearPicture.measurables.push({
      id: `ms_${Date.now()}`,
      label: 'New Metric',
      badge: 'N',
      target: '>= 80'
    });
    saveVisionData(true);
    renderVisionView();
  };

  window.addCoreValueItem = function () {
    if (!currentVision.coreValues) currentVision.coreValues = [];
    currentVision.coreValues.push({
      id: `cv_${Date.now()}`,
      title: 'New Core Value',
      description: 'Define the behavior and mindset that drives success.'
    });
    saveVisionData(true);
    renderVisionView();
  };

  window.addUniqueItem = function () {
    if (!currentVision.marketingStrategy) currentVision.marketingStrategy = {};
    if (!currentVision.marketingStrategy.uniques) currentVision.marketingStrategy.uniques = [];
    currentVision.marketingStrategy.uniques.push({
      id: `uq_${Date.now()}`,
      title: 'Differentiating Unique',
      description: 'Describe why customers choose you over every competitor.'
    });
    saveVisionData(true);
    renderVisionView();
  };

  // =========================================================================
  // TRACTION HANDLERS: 1-Year Goals, Measurables, Rocks & Issues
  // =========================================================================
  window.toggleOneYearGoal = function (idx, checked) {
    if (currentVision.traction?.oneYearPlan?.goals?.[idx]) {
      currentVision.traction.oneYearPlan.goals[idx].done = !!checked;
      saveVisionData(true);
      renderVisionView();
    }
  };

  window.addOneYearGoal = function () {
    if (!currentVision.traction) currentVision.traction = {};
    if (!currentVision.traction.oneYearPlan) currentVision.traction.oneYearPlan = {};
    if (!currentVision.traction.oneYearPlan.goals) currentVision.traction.oneYearPlan.goals = [];
    currentVision.traction.oneYearPlan.goals.push({
      id: `g_${Date.now()}`,
      text: 'New annual strategic goal',
      done: false
    });
    saveVisionData(true);
    renderVisionView();
  };

  window.deleteOneYearGoal = function (idx) {
    if (currentVision.traction?.oneYearPlan?.goals) {
      currentVision.traction.oneYearPlan.goals.splice(idx, 1);
      saveVisionData(true);
      renderVisionView();
    }
  };

  window.addOneYearMeasurable = function () {
    if (!currentVision.traction) currentVision.traction = {};
    if (!currentVision.traction.oneYearPlan) currentVision.traction.oneYearPlan = {};
    if (!currentVision.traction.oneYearPlan.measurables) currentVision.traction.oneYearPlan.measurables = [];
    currentVision.traction.oneYearPlan.measurables.push({
      id: `oy_${Date.now()}`,
      label: 'New Measurable',
      badge: '#',
      target: 'Target value'
    });
    saveVisionData(true);
    renderVisionView();
  };

  window.cycleRockStatus = function (idx) {
    const rock = currentVision.traction?.quarterlyRocks?.rocks?.[idx];
    if (!rock) return;
    const states = ['on_track', 'off_track', 'complete'];
    const curIdx = states.indexOf(rock.status || 'on_track');
    rock.status = states[(curIdx + 1) % states.length];
    saveVisionData(true);
    renderVisionView();
  };

  window.addRockItem = function () {
    if (!currentVision.traction) currentVision.traction = {};
    if (!currentVision.traction.quarterlyRocks) currentVision.traction.quarterlyRocks = {};
    if (!currentVision.traction.quarterlyRocks.rocks) currentVision.traction.quarterlyRocks.rocks = [];
    currentVision.traction.quarterlyRocks.rocks.push({
      id: `rk_${Date.now()}`,
      title: 'New Quarterly Rock priority',
      owner: window.currentUserName || 'Vlad',
      status: 'on_track'
    });
    saveVisionData(true);
    renderVisionView();
  };

  window.deleteRockItem = function (idx) {
    if (currentVision.traction?.quarterlyRocks?.rocks) {
      currentVision.traction.quarterlyRocks.rocks.splice(idx, 1);
      saveVisionData(true);
      renderVisionView();
    }
  };

  window.syncRockToTask = async function (idx) {
    const rock = currentVision.traction?.quarterlyRocks?.rocks?.[idx];
    if (!rock) return;

    const wsId = getWorkspaceId();
    try {
      const res = await fetch(`/api/workspaces/${wsId}/tasks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: `[Rock] ${rock.title}`,
          description: `EOS Quarterly Rock owned by ${rock.owner}. Status: ${rock.status}.`,
          priority: 'low',
          status: rock.status === 'complete' ? 'done' : 'in_progress',
          swimlane: 'Frontend UI',
          tags: JSON.stringify(['EOS', 'Rock'])
        })
      });
      if (res.ok) {
        if (window.showToast) window.showToast(`Synced Rock "${rock.title}" to PMTool Board!`, 'success');
        if (window.loadTasks) window.loadTasks();
      }
    } catch (e) {
      if (window.showToast) window.showToast('Could not sync to tasks', 'error');
    }
  };

  window.cycleIssueStatus = function (idx) {
    const issue = currentVision.traction?.issuesList?.[idx];
    if (!issue) return;
    const states = ['open', 'in_progress', 'solved'];
    const curIdx = states.indexOf(issue.status || 'open');
    issue.status = states[(curIdx + 1) % states.length];
    saveVisionData(true);
    renderVisionView();
  };

  window.addIssueItem = function () {
    if (!currentVision.traction) currentVision.traction = {};
    if (!currentVision.traction.issuesList) currentVision.traction.issuesList = [];
    currentVision.traction.issuesList.push({
      id: `iss_${Date.now()}`,
      priority: currentVision.traction.issuesList.length + 1,
      text: 'New company / team issue to solve',
      owner: window.currentUserName || 'Vlad',
      status: 'open'
    });
    saveVisionData(true);
    renderVisionView();
  };

  window.deleteIssueItem = function (idx) {
    if (currentVision.traction?.issuesList) {
      currentVision.traction.issuesList.splice(idx, 1);
      saveVisionData(true);
      renderVisionView();
    }
  };

  window.switchVisionTab = function (tab) {
    activeTab = tab;
    renderVisionView();
  };

  // Team Switcher
  window.toggleVisionTeamDropdown = function (e) {
    e?.stopPropagation();
    const menu = document.getElementById('vision-team-menu');
    if (menu) {
      menu.style.display = menu.style.display === 'none' ? 'block' : 'none';
    }
  };

  window.selectVisionTeam = function (teamId, teamName, teamBadge) {
    currentTeamId = teamId;
    currentTeamName = teamName;
    currentTeamBadge = teamBadge;
    const menu = document.getElementById('vision-team-menu');
    if (menu) menu.style.display = 'none';
    if (window.showToast) {
      window.showToast(`Switched to ${teamName} V/TO`, 'info');
    }
    loadVisionData();
  };

  document.addEventListener('click', function (e) {
    const menu = document.getElementById('vision-team-menu');
    if (menu && !e.target.closest('#vision-team-dropdown-btn') && !e.target.closest('#vision-team-menu')) {
      menu.style.display = 'none';
    }
  });

  // =========================================================================
  // MODAL: Edit Core Values (Matching Screenshot 3)
  // =========================================================================
  window.openEditCoreValuesModal = function () {
    const existing = document.getElementById('vto-edit-cv-modal');
    if (existing) existing.remove();

    const cvList = JSON.parse(JSON.stringify(currentVision.coreValues || []));
    let useWithAll = currentVision.useWithAllTeams !== false;

    const overlay = document.createElement('div');
    overlay.id = 'vto-edit-cv-modal';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Edit core values');
    overlay.className = 'vto-modal-overlay';
    overlay.innerHTML = `
      <div class="vto-modal-dialog" style="max-width:680px;">
        <div class="vto-modal-header">
          <div class="vto-modal-title">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--brand-amber)" stroke-width="2"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"></path><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"></path><path d="M4 22h16"></path><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"></path><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"></path><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"></path></svg>
            <span>Edit core values</span>
          </div>
          <button class="vto-modal-close" onclick="document.getElementById('vto-edit-cv-modal').remove()">✕</button>
        </div>

        <div class="vto-modal-body">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
            <span style="font-weight:700; font-size:13px; color:var(--text-primary);">Core values</span>
            <div class="vto-toggle-row">
              <label class="vto-switch">
                <input type="checkbox" id="vto-modal-toggle-all" ${useWithAll ? 'checked' : ''}>
                <span class="vto-slider"></span>
              </label>
              <span>USE WITH ALL TEAMS</span>
            </div>
          </div>

          <div class="vto-modal-list" id="vto-cv-items-container">
            ${cvList.map((item, idx) => `
              <div class="vto-modal-list-item" data-idx="${idx}">
                <div class="vto-drag-handle" title="Drag to reorder">⁞⁞</div>
                <input type="text" class="vto-input cv-title-input" aria-label="Core value title" value="${escapeHtml(item.title)}" placeholder="Title">
                <input type="text" class="vto-input cv-desc-input" aria-label="Core value description" value="${escapeHtml(item.description)}" placeholder="Description">
                <button class="btn-icon-subtle" onclick="window.removeCvModalRow(this)" title="Delete value" style="color:var(--text-muted); padding:4px;">🗑</button>
              </div>
            `).join('')}
          </div>

          <button class="vision-btn" onclick="window.addCvModalRow()" style="align-self:flex-start; margin-top:4px;">
            <span>+ Add</span>
          </button>
        </div>

        <div class="vto-modal-footer">
          <button class="vto-btn-primary" onclick="window.saveCvModalChanges()">Finished</button>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);
  };

  window.addCvModalRow = function () {
    const container = document.getElementById('vto-cv-items-container');
    if (!container) return;
    const row = document.createElement('div');
    row.className = 'vto-modal-list-item';
    row.innerHTML = `
      <div class="vto-drag-handle">⁞⁞</div>
      <input type="text" class="vto-input cv-title-input" aria-label="Core value title" value="" placeholder="New Core Value">
      <input type="text" class="vto-input cv-desc-input" aria-label="Core value description" value="" placeholder="Description of value">
      <button class="btn-icon-subtle" onclick="window.removeCvModalRow(this)" style="color:var(--text-muted); padding:4px;">🗑</button>
    `;
    container.appendChild(row);
  };

  window.removeCvModalRow = function (btn) {
    btn.closest('.vto-modal-list-item')?.remove();
  };

  window.saveCvModalChanges = function () {
    const container = document.getElementById('vto-cv-items-container');
    if (!container) return;
    const items = [];
    container.querySelectorAll('.vto-modal-list-item').forEach((row, idx) => {
      const title = row.querySelector('.cv-title-input')?.value.trim();
      const desc = row.querySelector('.cv-desc-input')?.value.trim();
      if (title) {
        items.push({
          id: `cv_${idx + 1}`,
          title: title,
          description: desc || ''
        });
      }
    });

    const toggleAll = document.getElementById('vto-modal-toggle-all')?.checked ?? true;
    currentVision.coreValues = items;
    currentVision.useWithAllTeams = toggleAll;

    document.getElementById('vto-edit-cv-modal')?.remove();
    saveVisionData(false, `Updated Core Values`);
    renderVisionView();
  };

  // =========================================================================
  // MODAL: Quick Section Text Editor (For single or multi-line text blocks)
  // =========================================================================
  window.openQuickEditModal = function (title, path) {
    const existing = document.getElementById('vto-quick-edit-modal');
    if (existing) existing.remove();

    const val = getObjectValue(currentVision, path) || '';

    const overlay = document.createElement('div');
    overlay.id = 'vto-quick-edit-modal';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Edit vision section');
    overlay.className = 'vto-modal-overlay';
    overlay.innerHTML = `
      <div class="vto-modal-dialog" style="max-width:540px;">
        <div class="vto-modal-header">
          <div class="vto-modal-title">
            <span>Edit ${escapeHtml(title)}</span>
          </div>
          <button class="vto-modal-close" onclick="document.getElementById('vto-quick-edit-modal').remove()">✕</button>
        </div>

        <div class="vto-modal-body">
          <textarea class="vto-textarea" id="vto-quick-edit-textarea" aria-label="Section content" style="min-height:140px;">${escapeHtml(typeof val === 'string' ? val : JSON.stringify(val, null, 2))}</textarea>
        </div>

        <div class="vto-modal-footer">
          <button class="btn-secondary" onclick="document.getElementById('vto-quick-edit-modal').remove()">Cancel</button>
          <button class="vto-btn-primary" data-title="${escapeHtml(title)}" onclick="window.saveQuickEditModal('${path}', this.getAttribute('data-title'))">Save Changes</button>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);
    setTimeout(() => {
      document.getElementById('vto-quick-edit-textarea')?.focus();
    }, 50);
  };

  window.saveQuickEditModal = function (path, sectionTitle) {
    const rawTxt = document.getElementById('vto-quick-edit-textarea')?.value.trim();
    if (rawTxt === undefined) return;
    let finalVal = rawTxt;
    if (rawTxt.startsWith('{') || rawTxt.startsWith('[')) {
      try {
        finalVal = JSON.parse(rawTxt);
      } catch (e) {
        // Retain text if JSON parse fails
      }
    }
    setObjectValue(currentVision, path, finalVal);
    document.getElementById('vto-quick-edit-modal')?.remove();
    saveVisionData(false, `Updated ${sectionTitle}`);
    renderVisionView();
  };

  // =========================================================================
  // MODAL: History List (Matching Screenshot 4)
  // =========================================================================
  window.openVisionHistoryModal = async function () {
    const existing = document.getElementById('vto-history-modal');
    if (existing) existing.remove();

    const wsId = getWorkspaceId();
    let history = [];

    try {
      const res = await fetch(`/api/workspaces/${wsId}/vision/history?teamId=${currentTeamId}`);
      if (res.ok) {
        const json = await res.json();
        if (json.success && json.history) {
          history = json.history;
        }
      }
    } catch (e) {}

    // Fallback if empty
    if (!history.length) {
      history = [];
    }

    activeHistoryList = history;

    const overlay = document.createElement('div');
    overlay.id = 'vto-history-modal';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Vision history');
    overlay.className = 'vto-modal-overlay';
    overlay.innerHTML = `
      <div class="vto-modal-dialog" style="max-width:760px;" onclick="window.closeAllHistoryMenus()">
        <div class="vto-modal-header">
          <div class="vto-modal-title">
            <span>History list</span>
          </div>
          <button class="vto-modal-close" onclick="document.getElementById('vto-history-modal').remove()">✕</button>
        </div>

        <div class="vto-modal-body" style="padding:16px 20px;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
            <input type="text" class="vto-input" id="vto-history-search" aria-label="Search saved versions" placeholder="Search version..." oninput="window.filterHistoryRows(this.value)" style="max-width:240px; font-size:12px; padding:4px 8px;">
            <button class="vto-btn-primary" onclick="window.promptSaveVisionSnapshot()" style="padding:6px 12px; font-size:12px;">
              + Save Version Snapshot
            </button>
          </div>

          <table class="vto-history-table">
            <thead>
              <tr>
                <th>Version name</th>
                <th>User</th>
                <th>Created at</th>
                <th style="text-align:right;">Options</th>
              </tr>
            </thead>
            <tbody id="vto-history-tbody">
              ${history.length ? history.map(item => renderHistoryRowHtml(item)).join('') : '<tr><td colspan="4" style="text-align:center; padding:24px; color:var(--text-muted); font-size:13px;">No vision snapshots saved yet. Click "+ Save Version Snapshot" to create your first baseline.</td></tr>'}
            </tbody>
          </table>
        </div>

        <div class="vto-modal-footer" style="justify-content:center; color:var(--text-muted); font-size:11px; gap:16px;">
          <span>← → to navigate</span>
          <span>Press Esc to close</span>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);

    const onEsc = (e) => {
      if (e.key === 'Escape') {
        overlay.remove();
        document.removeEventListener('keydown', onEsc);
      }
    };
    document.addEventListener('keydown', onEsc);
  };

  function renderHistoryRowHtml(item) {
    const formattedDate = formatHistoryDate(item.created_at);
    const userName = item.user_name || (window.currentUser ? window.currentUser.name : 'Vlad');
    const userInitials = userName.split(' ').map(n => n[0]).join('').substring(0, 2);

    return `
      <tr class="vto-hist-row" id="row-${item.id}">
        <td>
          <span class="vto-version-title" id="title-${item.id}">${escapeHtml(item.version_name)}</span>
        </td>
        <td>
          <div class="vto-user-badge">
            <span class="vto-user-avatar">${userInitials}</span>
            <span>${escapeHtml(userName)}</span>
          </div>
        </td>
        <td>
          <span>${formattedDate}</span>
        </td>
        <td style="text-align:right; position:relative;">
          <button class="btn-icon-subtle" onclick="window.toggleHistoryRowMenu(event, '${item.id}')" title="Options" style="padding:4px 8px; font-size:14px;">⋮</button>
          <div class="vto-options-menu" id="menu-${item.id}" style="display:none;" onclick="event.stopPropagation()">
            <button class="vto-menu-item" onclick="window.editHistoryVersionName('${item.id}')">
              <span>✎ Edit</span>
              <span class="menu-num">1</span>
            </button>
            <button class="vto-menu-item" onclick="window.restoreHistoryVersion('${item.id}')">
              <span>↺ Restore</span>
              <span class="menu-num">2</span>
            </button>
            <button class="vto-menu-item danger" onclick="window.deleteHistoryVersion('${item.id}')">
              <span>🗑 Delete</span>
              <span class="menu-num">3</span>
            </button>
          </div>
        </td>
      </tr>
    `;
  }

  function formatHistoryDate(dateStr) {
    if (!dateStr) return 'Recently';
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric'
      }) + ', ' + d.toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit'
      });
    } catch (e) {
      return dateStr;
    }
  }

  window.toggleHistoryRowMenu = function (e, id) {
    e.stopPropagation();
    const all = document.querySelectorAll('.vto-options-menu');
    all.forEach(m => {
      if (m.id !== `menu-${id}`) m.style.display = 'none';
    });
    const menu = document.getElementById(`menu-${id}`);
    if (menu) {
      menu.style.display = menu.style.display === 'none' ? 'block' : 'none';
    }
  };

  window.closeAllHistoryMenus = function () {
    document.querySelectorAll('.vto-options-menu').forEach(m => {
      if (!m.closest('.vision-team-selector')) m.style.display = 'none';
    });
  };

  window.filterHistoryRows = function (query) {
    const q = (query || '').toLowerCase();
    document.querySelectorAll('.vto-hist-row').forEach(row => {
      const text = row.innerText.toLowerCase();
      row.style.display = text.includes(q) ? '' : 'none';
    });
  };

  window.promptSaveVisionSnapshot = function () {
    const name = prompt('Enter a name for this version snapshot:', `V/TO - Q${Math.floor((new Date().getMonth() + 3) / 3)} ${new Date().getFullYear()}`);
    if (!name) return;

    saveVisionData(false, name);
    setTimeout(() => {
      window.openVisionHistoryModal();
    }, 400);
  };

  window.restoreHistoryVersion = async function (id) {
    window.closeAllHistoryMenus();
    const item = activeHistoryList.find(h => h.id === id);
    if (!item) return;

    if (!confirm(`Restore "${item.version_name}"? Current unsaved modifications will be replaced.`)) {
      return;
    }

    const wsId = getWorkspaceId();
    try {
      const res = await fetch(`/api/workspaces/${wsId}/vision/history/${id}/restore`, {
        method: 'POST'
      });
      if (res.ok) {
        const json = await res.json();
        if (json.success && json.data) {
          currentVision = json.data;
        }
      } else {
        if (item.data) {
          currentVision = typeof item.data === 'string' ? JSON.parse(item.data) : item.data;
        }
      }
    } catch (e) {
      if (item.data) {
        currentVision = typeof item.data === 'string' ? JSON.parse(item.data) : item.data;
      }
    }

    saveVisionData(true);
    renderVisionView();
    document.getElementById('vto-history-modal')?.remove();
    if (window.showToast) window.showToast(`Restored version: ${item.version_name}`, 'success');
  };

  window.editHistoryVersionName = async function (id) {
    window.closeAllHistoryMenus();
    const item = activeHistoryList.find(h => h.id === id);
    if (!item) return;

    const newName = prompt('Rename version to:', item.version_name);
    if (!newName || newName === item.version_name) return;

    item.version_name = newName;
    const wsId = getWorkspaceId();
    try {
      await fetch(`/api/workspaces/${wsId}/vision/history/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ versionName: newName })
      });
    } catch (e) {}

    const titleEl = document.getElementById(`title-${id}`);
    if (titleEl) titleEl.innerText = newName;
    if (window.showToast) window.showToast(`Renamed version to "${newName}"`, 'info');
  };

  window.deleteHistoryVersion = async function (id) {
    window.closeAllHistoryMenus();
    const item = activeHistoryList.find(h => h.id === id);
    if (!item) return;

    if (!confirm(`Delete snapshot "${item.version_name}"?`)) return;

    const wsId = getWorkspaceId();
    try {
      await fetch(`/api/workspaces/${wsId}/vision/history/${id}`, {
        method: 'DELETE'
      });
    } catch (e) {}

    document.getElementById(`row-${id}`)?.remove();
    activeHistoryList = activeHistoryList.filter(h => h.id !== id);
    if (window.showToast) window.showToast(`Deleted snapshot`, 'info');
  };

  // Manage sections modal
  window.openManageSectionsModal = function () {
    alert('All core V/TO sections (Core Values, Core Focus, 10-Year Target, Marketing Strategy, 3-Year Picture) are enabled.');
  };

  // Print / Export
  window.exportVisionPrompt = function () {
    const choice = prompt('Choose export format: 1 for Print/PDF, 2 for Markdown, 3 for JSON', '1');
    if (choice === '1') {
      window.print();
    } else if (choice === '2') {
      const md = `# V/TO Vision (${currentTeamName})
## Core Values
${(currentVision.coreValues || []).map((v, i) => `${i + 1}. **${v.title}**: ${v.description}`).join('\n')}

## Core Focus
- **Purpose/Cause/Passion**: ${currentVision.coreFocus?.purpose || ''}
- **Niche**: ${currentVision.coreFocus?.niche || ''}

## 10-Year Target
${currentVision.tenYearTarget || ''}

## Marketing Strategy
- **Target Market**: ${currentVision.marketingStrategy?.targetMarket || ''}
- **3 Uniques**: ${(currentVision.marketingStrategy?.uniques || []).map(u => u.title).join(' | ')}

## 3-Year Picture
- **Future Date**: ${currentVision.threeYearPicture?.futureDate || ''}
- **Revenue**: ${currentVision.threeYearPicture?.revenue?.value || ''}
- **Profit**: ${currentVision.threeYearPicture?.profit?.value || ''}
`;
      const blob = new Blob([md], { type: 'text/markdown' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `VTO-Vision-${currentTeamId}.md`;
      a.click();
    } else if (choice === '3') {
      const blob = new Blob([JSON.stringify(currentVision, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `VTO-Vision-${currentTeamId}.json`;
      a.click();
    }
  };

  // Help modal
  window.openVisionHelpModal = function () {
    alert(`The Vision/Traction Organizer (V/TO) is a proven 2-page business planning tool from EOS (Entrepreneurial Operating System).

Page 1 (Vision):
1. Core Values: Guiding principles
2. Core Focus: Passion & Niche
3. 10-Year Target: The big long-term goal
4. Marketing Strategy: Target market & 3 Uniques
5. 3-Year Picture: Revenue, Profit & Measurables

Each section is directly editable in-place or via the Edit buttons. Use the "Vision history" button to save and restore versions.`);
  };

  // Expose global methods for outside callers
  window.loadVisionData = loadVisionData;
  window.renderVisionView = renderVisionView;

  // Auto-init on page load so panel is ready immediately
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      loadVisionData();
    });
  } else {
    loadVisionData();
  }
})();
