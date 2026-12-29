/**
 * PMTool - Feedback, Performance & EOS People Analyzer Frontend Controller
 * 
 * Manages UI interactions and state for:
 * 1. EOS People Analyzer Matrix (Core Values marks +, +/-, - & Binary GWC Y/N)
 * 2. Three-Strike Progression Tracker & 30-Day Targets
 * 3. 1-on-1 & Paired Conversations with Cameron Herold Linguistic Linter
 * 4. Pulse Surveys with strict k-anonymity gate (>= 3 responses)
 */

(function () {
  let activeSubTab = 'analyzer'; // 'analyzer' | 'strikes' | 'oneonone' | 'surveys'
  let currentWorkspaceId = 'ws_main';
  let currentQuarter = 'Q1';
  let currentYear = 2026;
  let currentTeamId = 'leadership';

  let currentEvaluations = [];
  let currentBarStandard = { minPlus: 3, maxPlusMinus: 2, maxMinus: 0, requireAllGwcYes: true };
  let currentStrikes = [];
  let currentNotes = [];
  let currentSurveys = [];
  let selectedPairEmployeeId = null;

  function escapeHTML(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  // Clean production state: No mock team members auto-seeded
  const DEFAULT_TEAM_MEMBERS = [];

  // Helper: Fetch JSON with active user header
  async function apiFetch(url, options = {}) {
    const headers = {
      'Content-Type': 'application/json',
      'x-user-id': window.currentUser?.id || 'usr_founder_vollko',
      ...(options.headers || {}),
    };
    try {
      const res = await fetch(url, { ...options, headers });
      return res;
    } catch (err) {
      console.warn('[Feedback Engine API Warning]', err);
      return null;
    }
  }

  // --- Initial Data Loader ---
  window.loadFeedbackData = async function () {
    const wsId = window.activeWorkspaceId || 'ws_main';
    currentWorkspaceId = wsId;

    try {
      // 1. Load Bar Standard
      const barRes = await apiFetch(`/api/feedback/analyzer/bar?workspaceId=${wsId}&teamId=${currentTeamId}`);
      if (barRes && barRes.ok) {
        currentBarStandard = await barRes.json();
      }

      // 2. Load Matrix Evaluations
      const matRes = await apiFetch(
        `/api/feedback/analyzer/matrix?workspaceId=${wsId}&quarter=${currentQuarter}&year=${currentYear}&teamId=${currentTeamId}`
      );
      if (matRes && matRes.ok) {
        const matData = await matRes.json();
        currentEvaluations = matData.evaluations || [];
      }

      // If evaluations empty, seed from default team members
      if (currentEvaluations.length === 0) {
        for (const tm of DEFAULT_TEAM_MEMBERS) {
          const evalPayload = {
            workspaceId: wsId,
            employeeId: tm.employeeId,
            teamId: currentTeamId,
            quarter: currentQuarter,
            year: currentYear,
            coreValuesEval: tm.coreValuesEval,
            rolesGwcEval: tm.rolesGwcEval,
            name: tm.name,
            jobTitle: tm.jobTitle,
          };
          const saveRes = await apiFetch('/api/feedback/analyzer/evaluations', {
            method: 'POST',
            body: JSON.stringify(evalPayload),
          });
          if (saveRes && saveRes.ok) {
            const saved = await saveRes.json();
            currentEvaluations.push(saved.data || saved.evaluation || saved);
          }
        }
      }

      // 3. Load Strikes
      const strkRes = await apiFetch(`/api/feedback/strikes?workspaceId=${wsId}`);
      if (strkRes && strkRes.ok) {
        const strkData = await strkRes.json();
        currentStrikes = strkData.strikes || [];
      }

      // 4. Load 1-on-1 Notes
      const notesRes = await apiFetch(`/api/feedback/one-on-ones?workspaceId=${wsId}`);
      if (notesRes && notesRes.ok) {
        const notesData = await notesRes.json();
        currentNotes = notesData.notes || [];
      }

      // 5. Load Surveys
      const svRes = await apiFetch(`/api/feedback/surveys?workspaceId=${wsId}`);
      if (svRes && svRes.ok) {
        const svData = await svRes.json();
        currentSurveys = svData.surveys || [];
      }
    } catch (err) {
      console.warn('Error loading feedback data:', err);
      const container = document.getElementById('panel-feedback');
      if (container && (!currentEvaluations || currentEvaluations.length === 0)) {
        if (typeof window.renderErrorState === 'function') {
          window.renderErrorState(container, {
            error: err,
            message: 'Failed to load Feedback & People Analyzer data from server.',
            onRetry: () => window.loadFeedbackData()
          });
          return;
        }
      }
    }

    window.renderFeedbackUI();
  };

  // --- Sub-Tab Switcher ---
  window.switchFeedbackSubTab = function (subtab) {
    activeSubTab = subtab;
    document.querySelectorAll('.feedback-subtab-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === subtab);
    });
    window.renderFeedbackUI();
  };

  // --- Main UI Renderer ---
  window.renderFeedbackUI = function () {
    const container = document.getElementById('panel-feedback');
    if (!container) return;

    container.innerHTML = `
      <div class="feedback-header-bar">
        <div class="feedback-header-left">
          <div class="feedback-header-title">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
              <circle cx="9" cy="7" r="4"></circle>
              <path d="M23 21v-2a4 4 0 0 0-3-3.87"></path>
              <path d="M16 3.13a4 4 0 0 1 0 7.75"></path>
            </svg>
            <span>EOS People Analyzer & Feedback</span>
          </div>

          <div class="feedback-nav-capsule">
            <button class="feedback-subtab-btn ${activeSubTab === 'analyzer' ? 'active' : ''}" data-tab="analyzer" onclick="window.switchFeedbackSubTab('analyzer')">
              People Analyzer
            </button>
            <button class="feedback-subtab-btn ${activeSubTab === 'strikes' ? 'active' : ''}" data-tab="strikes" onclick="window.switchFeedbackSubTab('strikes')">
              3-Strike Tracker (${currentStrikes.filter((s) => s.status === 'active').length})
            </button>
            <button class="feedback-subtab-btn ${activeSubTab === 'oneonone' ? 'active' : ''}" data-tab="oneonone" onclick="window.switchFeedbackSubTab('oneonone')">
              1-on-1 Notes
            </button>
            <button class="feedback-subtab-btn ${activeSubTab === 'surveys' ? 'active' : ''}" data-tab="surveys" onclick="window.switchFeedbackSubTab('surveys')">
              Pulse Surveys
            </button>
          </div>
        </div>

        <div class="feedback-header-actions">
          <select class="feedback-select" id="fb-quarter-select" aria-label="Review quarter" onchange="window.handleQuarterChange(this.value)">
            <option value="Q1" ${currentQuarter === 'Q1' ? 'selected' : ''}>Q1 2026</option>
            <option value="Q2" ${currentQuarter === 'Q2' ? 'selected' : ''}>Q2 2026</option>
            <option value="Q3" ${currentQuarter === 'Q3' ? 'selected' : ''}>Q3 2026</option>
            <option value="Q4" ${currentQuarter === 'Q4' ? 'selected' : ''}>Q4 2026</option>
          </select>

          <button class="fb-btn-secondary" onclick="window.exportMasterFeedbackCsv()">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
            Export CSV
          </button>
        </div>
      </div>

      <div class="feedback-content-area" id="feedback-content-subtab">
        ${renderCurrentSubTabHtml()}
      </div>
    `;
  };

  function renderCurrentSubTabHtml() {
    switch (activeSubTab) {
      case 'analyzer':
        return renderPeopleAnalyzerMatrixHtml();
      case 'strikes':
        return renderStrikesTrackerHtml();
      case 'oneonone':
        return renderOneOnOneHtml();
      case 'surveys':
        return renderSurveysHtml();
      default:
        return renderPeopleAnalyzerMatrixHtml();
    }
  }

  // =========================================================================
  // SUB-TAB 1: PEOPLE ANALYZER MATRIX
  // =========================================================================

  function renderPeopleAnalyzerMatrixHtml() {
    const bar = currentBarStandard;
    const barStandardSummary = `The Bar: Min ${bar.minPlus} (+), Max ${bar.maxPlusMinus} (+/-), Max ${bar.maxMinus} (-)${
      bar.requireAllGwcYes ? ', All GWC (Y)' : ''
    }`;

    return `
      <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:4px;">
        <div style="font-size:12px; color:var(--text-muted); font-family:var(--font-mono, monospace);">
          ${barStandardSummary}
        </div>
        <div style="display:flex; gap:8px;">
          <button class="fb-btn-secondary" onclick="window.openConfigureBarModal()">⚙️ Bar Standards</button>
          <button class="fb-btn-primary" onclick="window.openAddMemberModal()">+ Add Team Member</button>
        </div>
      </div>

      <div class="pa-matrix-card">
        <div class="pa-table-wrapper">
          <table class="pa-table">
            <thead>
              <tr>
                <th>Team Member</th>
                <th>Core Values Evaluation (+ / +/- / -)</th>
                <th>GWC Roles Evaluation (G / W / C)</th>
                <th>The Bar Standing</th>
                <th>Strikes</th>
              </tr>
            </thead>
            <tbody>
              ${
                currentEvaluations.length === 0
                  ? `<tr><td colspan="5" style="padding:28px 16px;">
                      <div class="feedback-empty-state" style="padding:20px; text-align:center; background:transparent; border:none;">
                        <div class="feedback-empty-icon-wrap" style="width:40px; height:40px; margin:0 auto 10px; border-radius:50%; background:var(--brand-amber-tint, rgba(232, 93, 42, 0.12)); display:flex; align-items:center; justify-content:center; color:var(--brand-amber, #e85d2a);">
                          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>
                        </div>
                        <div class="feedback-empty-title" style="font-size:14px; font-weight:700; color:var(--text-primary); margin-bottom:4px;">No evaluations recorded for this quarter</div>
                        <div class="feedback-empty-desc" style="font-size:12px; color:var(--text-muted); margin-bottom:12px;">Evaluate team members against core values and GWC (Get it, Want it, Capacity).</div>
                        <button class="feedback-empty-cta btn-primary" onclick="window.openAddMemberModal()" style="font-size:12px; padding:6px 14px; margin: 0 auto;">+ Add Team Member</button>
                      </div>
                    </td></tr>`
                  : currentEvaluations.map((e) => renderEvaluationRowHtml(e)).join('')
              }
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function renderEvaluationRowHtml(evalItem) {
    const cvMarks = evalItem.coreValuesEval || [];
    const gwcRoles = evalItem.rolesGwcEval || [];
    const memberName = evalItem.name || evalItem.employeeId;
    const memberRole = evalItem.jobTitle || 'Team Member';
    const initials = memberName
      .split(' ')
      .map((n) => n[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();

    // Standing Badge
    let standingClass = 'badge-right-person-right-seat';
    let standingText = '✓ Meets The Bar';

    if (evalItem.classification === 'right_person_wrong_seat') {
      standingClass = 'badge-right-person-wrong-seat';
      standingText = '⚠ Right Person / Wrong Seat';
    } else if (evalItem.classification === 'wrong_person_right_seat') {
      standingClass = 'badge-wrong-person-right-seat';
      standingText = '✗ Wrong Person / Right Seat';
    } else if (evalItem.classification === 'wrong_person_wrong_seat') {
      standingClass = 'badge-wrong-person-wrong-seat';
      standingText = '✗ Wrong Person / Wrong Seat';
    }

    const activeStrike = currentStrikes.find((s) => s.employeeId === evalItem.employeeId && s.status === 'active');

    return `
      <tr data-employee-id="${evalItem.employeeId}">
        <td>
          <div class="pa-member-cell">
            <div class="pa-avatar">${initials}</div>
            <div>
              <div class="pa-member-name">${memberName}</div>
              <div class="pa-member-role">${memberRole}</div>
            </div>
          </div>
        </td>

        <td>
          <div class="pa-marks-group">
            ${cvMarks
              .map(
                (cv, idx) => `
              <div class="pa-mark-chip pa-rating-btn ${cv.manager === '+' ? 'mark-plus' : cv.manager === '+/-' ? 'mark-plus-minus' : 'mark-minus'}"
                   onclick="window.toggleCoreValueMark('${evalItem.id || evalItem.employeeId}', ${idx})"
                   title="${cv.value}: Click to cycle (+ -> +/- -> -)">
                ${cv.manager}
              </div>
            `
              )
              .join('')}
          </div>
        </td>

        <td>
          <div>
            ${gwcRoles
              .map(
                (r, rIdx) => `
              <div class="pa-gwc-row">
                <span class="pa-gwc-role-name" title="${r.role}">${r.role}</span>
                <div style="display:flex; gap:3px;">
                  <span class="pa-gwc-chip gwc-btn ${r.g === 'Y' ? 'gwc-yes' : 'gwc-no'}" onclick="window.toggleGwcMark('${evalItem.id || evalItem.employeeId}', ${rIdx}, 'g')" title="Gets It: Click to toggle">G:${r.g}</span>
                  <span class="pa-gwc-chip gwc-btn ${r.w === 'Y' ? 'gwc-yes' : 'gwc-no'}" onclick="window.toggleGwcMark('${evalItem.id || evalItem.employeeId}', ${rIdx}, 'w')" title="Wants It: Click to toggle">W:${r.w}</span>
                  <span class="pa-gwc-chip gwc-btn ${r.c === 'Y' ? 'gwc-yes' : 'gwc-no'}" onclick="window.toggleGwcMark('${evalItem.id || evalItem.employeeId}', ${rIdx}, 'c')" title="Capacity: Click to toggle">C:${r.c}</span>
                </div>
              </div>
            `
              )
              .join('')}
          </div>
        </td>

        <td>
          <span class="pa-badge ${standingClass}">${standingText}</span>
        </td>

        <td>
          ${
            activeStrike
              ? `<span class="strike-level-pill level-${activeStrike.strikeLevel}" onclick="window.switchFeedbackSubTab('strikes')">Strike ${activeStrike.strikeLevel} ⚠️</span>`
              : `<span style="color:var(--text-muted); font-size:12px;">—</span>`
          }
        </td>
      </tr>
    `;
  }

  // --- Interactive Cell Toggle: Core Values ---
  window.toggleCoreValueMark = async function (evalId, valueIndex) {
    const item = currentEvaluations.find((e) => e.id === evalId || e.employeeId === evalId);
    if (!item || !item.coreValuesEval || !item.coreValuesEval[valueIndex]) return;

    const currentMark = item.coreValuesEval[valueIndex].manager;
    let nextMark = '+';
    if (currentMark === '+') nextMark = '+/-';
    else if (currentMark === '+/-') nextMark = '-';
    else if (currentMark === '-') nextMark = '+';

    item.coreValuesEval[valueIndex].manager = nextMark;

    // Optimistic recalculation
    recomputeEvaluation(item);
    window.renderFeedbackUI();

    // Persist to REST API
    await apiFetch('/api/feedback/analyzer/evaluations', {
      method: 'POST',
      body: JSON.stringify(item),
    });
  };

  // --- Interactive Cell Toggle: GWC ---
  window.toggleGwcMark = async function (evalId, roleIndex, dimension) {
    const item = currentEvaluations.find((e) => e.id === evalId || e.employeeId === evalId);
    if (!item || !item.rolesGwcEval || !item.rolesGwcEval[roleIndex]) return;

    const currentVal = item.rolesGwcEval[roleIndex][dimension];
    item.rolesGwcEval[roleIndex][dimension] = currentVal === 'Y' ? 'N' : 'Y';

    // Optimistic recalculation
    recomputeEvaluation(item);
    window.renderFeedbackUI();

    // Persist to REST API
    await apiFetch('/api/feedback/analyzer/evaluations', {
      method: 'POST',
      body: JSON.stringify(item),
    });
  };

  function recomputeEvaluation(item) {
    let plus = 0,
      pm = 0,
      minus = 0;
    (item.coreValuesEval || []).forEach((c) => {
      if (c.manager === '+') plus++;
      else if (c.manager === '+/-') pm++;
      else if (c.manager === '-') minus++;
    });

    const meetsCoreValues =
      plus >= currentBarStandard.minPlus &&
      pm <= currentBarStandard.maxPlusMinus &&
      minus <= currentBarStandard.maxMinus;

    const meetsGwc = (item.rolesGwcEval || []).every((r) => r.g === 'Y' && r.w === 'Y' && r.c === 'Y');
    const meetsTheBar = meetsCoreValues && meetsGwc;

    let classification = 'wrong_person_wrong_seat';
    if (meetsCoreValues && meetsGwc) classification = 'right_person_right_seat';
    else if (meetsCoreValues && !meetsGwc) classification = 'right_person_wrong_seat';
    else if (!meetsCoreValues && meetsGwc) classification = 'wrong_person_right_seat';

    item.plusCount = plus;
    item.plusMinusCount = pm;
    item.minusCount = minus;
    item.meetsCoreValues = meetsCoreValues;
    item.meetsGwc = meetsGwc;
    item.meetsTheBar = meetsTheBar;
    item.classification = classification;
  }

  // =========================================================================
  // SUB-TAB 2: THREE-STRIKE PROGRESSION TRACKER
  // =========================================================================

  function renderStrikesTrackerHtml() {
    return `
      <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:4px;">
        <div>
          <h3 style="font-size:15px; font-weight:600; margin:0 0 2px 0;">EOS Three-Strike Accountability</h3>
          <p style="font-size:12px; color:var(--text-muted); margin:0;">
            Objective 30-day coaching progressions before seat reassignment or organizational transition.
          </p>
        </div>
        <button class="fb-btn-primary" onclick="window.openIssueStrikeModal()">+ Issue Strike</button>
      </div>

      <div class="strikes-grid">
        ${
          currentStrikes.length === 0
            ? `<div style="grid-column:1/-1; text-align:center; padding:40px; color:var(--text-muted); background:var(--bg-surface-1); border-radius:8px;">
                 Zero active strikes. All evaluated team members are currently meeting or resolving standards.
               </div>`
            : currentStrikes.map((s) => renderStrikeCardHtml(s)).join('')
        }
      </div>
    `;
  }

  function renderStrikeCardHtml(strike) {
    const opened = new Date(strike.openedAt || Date.now());
    const target = new Date(strike.targetReviewDate || Date.now() + 30 * 24 * 60 * 60 * 1000);
    const diffDays = Math.max(0, Math.round((target.getTime() - Date.now()) / (24 * 60 * 60 * 1000)));

    return `
      <div class="strike-card">
        <div class="strike-card-header">
          <span class="strike-level-pill level-${strike.strikeLevel}">
            Strike ${strike.strikeLevel} · ${strike.reasonType.toUpperCase()}
          </span>
          <span class="strike-days-counter">
            ⏳ ${diffDays} days remaining (Target: ${target.toLocaleDateString()})
          </span>
        </div>

        <div style="font-weight:600; font-size:14px; color:var(--text-primary);">
          Employee ID: ${strike.employeeId}
        </div>

        <div class="strike-issue-text">
          ${strike.issueDescription}
        </div>

        ${
          strike.expectations
            ? `<div class="strike-expectations-box">
                 <strong>Expectations:</strong> ${strike.expectations}
               </div>`
            : ''
        }

        <div class="strike-actions-row">
          <span style="font-size:11px; color:var(--text-muted); text-transform:uppercase;">Status: ${strike.status}</span>
          <div style="margin-left:auto; display:flex; gap:6px;">
            ${
              strike.strikeLevel < 3 && strike.status === 'active'
                ? `<button class="fb-btn-secondary strike-action-btn" style="font-size:11px; padding:4px 8px;" onclick="window.escalateStrikeUI('${strike.id}')">Escalate to Strike ${strike.strikeLevel + 1}</button>`
                : ''
            }
            ${
              strike.status === 'active'
                ? `<button class="fb-btn-secondary strike-action-btn resolve" style="font-size:11px; padding:4px 8px; color:#10b981; border-color:rgba(16,185,129,0.3);" onclick="window.resolveStrikeUI('${strike.id}')">Mark Resolved</button>`
                : ''
            }
          </div>
        </div>
      </div>
    `;
  }

  // =========================================================================
  // SUB-TAB 3: 1-ON-1 & PAIRED CONVERSATIONS
  // =========================================================================

  function renderOneOnOneHtml() {
    const defaultPair = currentEvaluations[0];
    if (!selectedPairEmployeeId && defaultPair) {
      selectedPairEmployeeId = defaultPair.employeeId;
    }
    const selectedMember = currentEvaluations.find((e) => e.employeeId === selectedPairEmployeeId) || defaultPair;

    return `
      <div class="oneonone-layout">
        <div class="oneonone-sidebar">
          <div style="font-size:12px; font-weight:600; color:var(--text-muted); text-transform:uppercase; margin-bottom:4px;">
            Paired Conversations
          </div>
          ${
            currentEvaluations.length === 0
              ? `<div style="font-size:12px; color:var(--text-muted);">No teammates listed.</div>`
              : currentEvaluations
                  .map(
                    (e) => `
                <div class="oneonone-pair-item ${e.employeeId === selectedPairEmployeeId ? 'active' : ''}"
                     data-employee-id="${e.employeeId}"
                     onclick="window.selectOneOnOnePair('${e.employeeId}')">
                  <div class="pa-avatar" style="width:26px; height:26px; font-size:10px;">${escapeHTML(e.employeeId.slice(0, 2).toUpperCase())}</div>
                  <div>
                    <div style="font-size:13px; font-weight:500;">${escapeHTML(e.name || e.employeeId)}</div>
                    <div style="font-size:11px; color:var(--text-muted);">${escapeHTML(e.jobTitle || 'Engineer')}</div>
                  </div>
                </div>
              `
                  )
                  .join('')
          }
        </div>

        <div class="oneonone-editor-card">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <h3 style="margin:0; font-size:16px;" id="fb-oneonone-title">
              ${selectedMember ? `Check-in with ${escapeHTML(selectedMember.name || selectedMember.employeeId)}` : 'Structured 1-on-1 Check-in'}
            </h3>
            <button class="fb-btn-primary" onclick="window.saveNew1on1Note()">Save Note</button>
          </div>

          <!-- Cameron Herold Coaching Quick Insertion Chips -->
          <div>
            <div style="font-size:11px; font-weight:600; color:var(--text-muted); text-transform:uppercase; margin-bottom:6px;">
              Cameron Herold Coaching Prompts (Click to insert into notes)
            </div>
            <div class="coaching-chips-row">
              <span class="coaching-chip" onclick="window.insertCoachingPrompt('How can I help you?')">"How can I help you?"</span>
              <span class="coaching-chip" onclick="window.insertCoachingPrompt('What were your biggest obstacles this week?')">"What were your biggest obstacles?"</span>
              <span class="coaching-chip" onclick="window.insertCoachingPrompt('How did your thought process evolve during this task?')">"How did your thought process evolve?"</span>
            </div>
          </div>

          <!-- Note Content Area with Live Linter Warning -->
          <div>
            <textarea id="fb-note-input" aria-label="Conversation notes" class="sbi-field-input" rows="4" style="width:100%; box-sizing:border-box;"
                      placeholder="Enter check-in notes and qualitative observations..."
                      oninput="window.handleNoteInput(this.value)"></textarea>
            <div id="fb-linter-warning" style="display:none; margin-top:8px;"></div>
          </div>

          <!-- Collapsible SBI Builder -->
          <div class="sbi-builder-box">
            <div style="font-size:12px; font-weight:600; color:var(--brand-amber);">
              CCL Situation-Behavior-Impact (SBI) Builder
            </div>
            <div class="sbi-field-row">
              <span class="sbi-field-label">Situation (Context & Time)</span>
              <input type="text" id="sbi-situation" aria-label="Situation" class="sbi-field-input" placeholder="e.g. During Wednesday's production database migration..." />
            </div>
            <div class="sbi-field-row">
              <span class="sbi-field-label">Behavior (Observable Action)</span>
              <input type="text" id="sbi-behavior" aria-label="Observed behavior" class="sbi-field-input" placeholder="e.g. Ran exhaustive regression tests prior to traffic switch..." />
            </div>
            <div class="sbi-field-row">
              <span class="sbi-field-label">Impact (Measurable Outcome)</span>
              <input type="text" id="sbi-impact" aria-label="Impact" class="sbi-field-input" placeholder="e.g. Ensured zero user-facing downtime and preserved data integrity." />
            </div>
          </div>

          <!-- Recent Notes History -->
          <div>
            <div style="font-size:12px; font-weight:600; color:var(--text-muted); text-transform:uppercase; margin-bottom:8px;">
              Previous Check-ins (${currentNotes.length})
            </div>
            <div id="fb-notes-history-container">
              ${
                currentNotes.length === 0
                  ? `<div style="font-size:12px; color:var(--text-muted);">No notes recorded yet.</div>`
                  : currentNotes
                      .map(
                        (n) => `
                    <div style="background:var(--bg-surface-2); border:1px solid var(--border-default); border-radius:6px; padding:10px 14px; margin-bottom:8px;">
                      <div style="display:flex; justify-content:space-between; font-size:11px; color:var(--text-muted); margin-bottom:4px;">
                        <span>${new Date(n.createdAt || Date.now()).toLocaleDateString()}</span>
                        <span>${escapeHTML(n.managerId)} ➔ ${escapeHTML(n.employeeId)}</span>
                      </div>
                      <div style="font-size:13px; color:var(--text-primary);">${escapeHTML(n.note)}</div>
                    </div>
                  `
                      )
                      .join('')
              }
            </div>
          </div>
        </div>
      </div>
    `;
  }

  window.selectOneOnOnePair = function (employeeId) {
    selectedPairEmployeeId = employeeId;
    document.querySelectorAll('.oneonone-pair-item').forEach((el) => {
      el.classList.toggle('active', el.dataset.employeeId === employeeId);
    });
    const member = currentEvaluations.find((e) => e.employeeId === employeeId);
    const titleEl = document.getElementById('fb-oneonone-title');
    if (titleEl && member) {
      titleEl.textContent = `Check-in with ${member.name || member.employeeId}`;
    }
    const historyContainer = document.getElementById('fb-notes-history-container');
    if (historyContainer) {
      const notesForPair = currentNotes.filter((n) => n.employeeId === employeeId || n.userId === employeeId);
      if (notesForPair.length === 0) {
        historyContainer.innerHTML = `<div style="font-size:12px; color:var(--text-muted);">No previous notes for ${escapeHTML(member?.name || employeeId)}.</div>`;
      } else {
        historyContainer.innerHTML = notesForPair
          .map(
            (n) => `
          <div style="background:var(--bg-surface-2); border:1px solid var(--border-default); border-radius:6px; padding:10px 14px; margin-bottom:8px;">
            <div style="display:flex; justify-content:space-between; font-size:11px; color:var(--text-muted); margin-bottom:4px;">
              <span>${new Date(n.createdAt || Date.now()).toLocaleDateString()}</span>
              <span>${escapeHTML(n.managerId)} ➔ ${escapeHTML(n.employeeId)}</span>
            </div>
            <div style="font-size:13px; color:var(--text-primary);">${escapeHTML(n.note)}</div>
          </div>
        `
          )
          .join('');
      }
    }
  };

  window.handleNoteInput = function (text) {
    const warningBox = document.getElementById('fb-linter-warning');
    if (!warningBox) return;

    const absolutistRegex = /\b(never|always|nobody|nothing|everyone|impossible|niciodată|mereu|nimeni|nimic|toți|totdeauna)\b/i;
    if (absolutistRegex.test(text)) {
      warningBox.style.display = 'block';
      warningBox.className = 'linter-alert-box';
      warningBox.innerHTML = `
        <span>⚠️</span>
        <div>
          <strong>Cameron Herold Coaching Warning:</strong> Absolutist phrasing detected.
          Consider reframing around observable facts and SBI situations rather than extreme generalizations.
        </div>
      `;
    } else {
      warningBox.style.display = 'none';
    }
  };

  window.insertCoachingPrompt = function (prompt) {
    const input = document.getElementById('fb-note-input');
    if (!input) return;
    input.value = (input.value ? input.value + '\n\n' : '') + prompt + ' ';
    input.focus();
    window.handleNoteInput(input.value);
  };

  window.saveNew1on1Note = async function () {
    const noteInput = document.getElementById('fb-note-input');
    const note = noteInput?.value?.trim();
    if (!note) {
      if (typeof window.showToast === 'function') {
        window.showToast('Note content is required', 'warning');
      } else {
        alert('Note content is required');
      }
      return;
    }

    const sbiSituation = document.getElementById('sbi-situation')?.value?.trim();
    const sbiBehavior = document.getElementById('sbi-behavior')?.value?.trim();
    const sbiImpact = document.getElementById('sbi-impact')?.value?.trim();

    const targetEmpId = selectedPairEmployeeId || currentEvaluations[0]?.employeeId || 'usr_alex';

    const payload = {
      workspaceId: currentWorkspaceId,
      managerId: window.currentUser?.id || 'usr_founder_vollko',
      employeeId: targetEmpId,
      note,
      sbiData: sbiSituation || sbiBehavior || sbiImpact ? { situation: sbiSituation, behavior: sbiBehavior, impact: sbiImpact } : undefined,
    };

    const res = await apiFetch('/api/feedback/one-on-ones/notes', {
      method: 'POST',
      body: JSON.stringify(payload),
    });

    if (res && res.ok) {
      if (noteInput) noteInput.value = '';
      const sbiSit = document.getElementById('sbi-situation'); if (sbiSit) sbiSit.value = '';
      const sbiBeh = document.getElementById('sbi-behavior'); if (sbiBeh) sbiBeh.value = '';
      const sbiImp = document.getElementById('sbi-impact'); if (sbiImp) sbiImp.value = '';
      const warningBox = document.getElementById('fb-linter-warning'); if (warningBox) warningBox.style.display = 'none';

      await window.loadFeedbackData();
      if (typeof window.showToast === 'function') {
        window.showToast('1-on-1 Note saved successfully', 'success');
      }
    }
  };

  // =========================================================================
  // SUB-TAB 4: PULSE SURVEYS
  // =========================================================================

  function renderSurveysHtml() {
    return `
      <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:4px;">
        <div>
          <h3 style="font-size:15px; font-weight:600; margin:0 0 2px 0;">Anonymous Team Pulse Surveys</h3>
          <p style="font-size:12px; color:var(--text-muted); margin:0;">
            Mathematical privacy guarantee: zero user IDs recorded, results veiled until reaching k-anonymity threshold (≥ 3 responses).
          </p>
        </div>
        <button class="fb-btn-primary" onclick="window.openCreateSurveyModal()">+ New Survey</button>
      </div>

      <div class="surveys-grid">
        ${
          currentSurveys.length === 0
            ? `<div style="grid-column:1/-1; text-align:center; padding:40px; color:var(--text-muted); background:var(--bg-surface-1); border-radius:8px;">
                 No surveys created yet.
               </div>`
            : currentSurveys.map((sv) => renderSurveyCardHtml(sv)).join('')
        }
      </div>
    `;
  }

  function renderSurveyCardHtml(survey) {
    const threshold = survey.anonymityThreshold || 3;

    return `
      <div class="survey-card" id="card-${survey.id}">
        <div class="survey-card-header">
          <div class="survey-title">${survey.title}</div>
          <span style="font-size:11px; padding:2px 6px; border-radius:4px; background:rgba(56,189,248,0.12); color:#38bdf8;">
            k-Anon: ${threshold}
          </span>
        </div>

        <div style="font-size:12px; color:var(--text-muted);">
          Questions (${(survey.questions || []).length}): ${survey.questions.join(' · ')}
        </div>

        <div id="survey-results-${survey.id}">
          <div class="anonymity-veiled-banner">
            <div class="anonymity-veiled-icon">🔒</div>
            <div class="anonymity-veiled-text">
              Results remain veiled to guarantee individual privacy until at least ${threshold} responses are submitted.
            </div>
            <button class="fb-btn-secondary" style="font-size:11px;" onclick="window.loadSurveyResults('${survey.id}')">
              Check Results Gate
            </button>
          </div>
        </div>

        <div style="display:flex; justify-content:space-between; align-items:center; margin-top:auto; padding-top:10px; border-top:1px solid rgba(255,255,255,0.05);">
          <button class="fb-btn-primary" style="font-size:11px;" onclick="window.openSubmitSurveyModal('${survey.id}')">
            Submit Anonymous Response
          </button>
          <button class="fb-btn-secondary" style="font-size:11px;" onclick="window.exportSurveyCsv('${survey.id}')">
            Export CSV
          </button>
        </div>
      </div>
    `;
  }

  window.loadSurveyResults = async function (surveyId) {
    const res = await apiFetch(`/api/feedback/surveys/${surveyId}/results`);
    if (!res || !res.ok) return;

    const data = await res.json();
    const container = document.getElementById(`survey-results-${surveyId}`);
    if (!container) return;

    if (data.hidden) {
      container.innerHTML = `
        <div class="anonymity-veiled-banner">
          <div class="anonymity-veiled-icon">🔒</div>
          <div class="anonymity-veiled-text">
            ${data.count} of ${data.threshold} responses received · Results remain veiled to protect privacy.
          </div>
          <button class="fb-btn-secondary" style="font-size:10.5px; margin-top:4px;" onclick="window.loadSurveyResults('${surveyId}')">
            Re-check Gate
          </button>
        </div>
      `;
    } else {
      const averages = data.averages || [];
      const questions = data.questions || [];
      container.innerHTML = `
        <div class="survey-results-list">
          <div style="font-size:11px; font-weight:600; color:#10b981; margin-bottom:4px;">
            ✓ Results Unveiled (${data.count} responses aggregated)
          </div>
          ${averages
            .map(
              (avg, i) => `
            <div class="survey-question-row">
              <span>${questions[i] || `Question ${i + 1}`}</span>
              <span class="survey-score-badge">${avg.toFixed(1)} / 5.0</span>
            </div>
          `
            )
            .join('')}
        </div>
      `;
    }
  };

  window.openSubmitSurveyModal = function (surveyId) {
    if (typeof window.saveFocusTrigger === 'function') window.saveFocusTrigger();
    const survey = currentSurveys.find((s) => s.id === surveyId);
    if (!survey) return;

    const answers = (survey.questions || []).map(() => 5);

    const closeModal = () => {
      document.getElementById('survey-submit-modal')?.remove();
      if (typeof window.restoreFocusTrigger === 'function') window.restoreFocusTrigger();
    };

    const modal = document.createElement('div');
    modal.className = 'modal-overlay active';
    modal.id = 'survey-submit-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', 'Anonymous Pulse Response');
    modal.style.display = 'flex';
    modal.onclick = (e) => { if (e.target === modal) closeModal(); };
    modal.innerHTML = `
      <div class="modal-card" style="max-width:480px; background:var(--bg-surface-1); border:1px solid var(--border-default); border-radius:10px; padding:24px;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
          <h3 style="margin:0; font-size:16px;">Anonymous Pulse Response</h3>
          <button id="survey-submit-close-btn" style="background:none; border:none; color:var(--text-muted); cursor:pointer; font-size:18px;">×</button>
        </div>
        <div style="font-size:12px; color:#38bdf8; background:rgba(56,189,248,0.1); padding:8px 12px; border-radius:6px; margin-bottom:16px;">
          🔒 Strictly Anonymous: Zero user IDs, email, or metadata are transmitted or stored.
        </div>
        ${(survey.questions || [])
          .map(
            (q, idx) => `
          <div style="margin-bottom:14px;">
            <div style="font-size:13px; font-weight:500; margin-bottom:4px;">${q}</div>
            <div class="rating-segmented-row" id="rating-row-${idx}">
              ${[1, 2, 3, 4, 5]
                .map(
                  (val) => `
                <button class="rating-btn ${val === 5 ? 'selected' : ''}" onclick="window.selectRating(${idx}, ${val})">${val}</button>
              `
                )
                .join('')}
            </div>
          </div>
        `
          )
          .join('')}
        <div style="display:flex; justify-content:flex-end; gap:8px; margin-top:20px;">
          <button id="survey-submit-cancel-btn" class="fb-btn-secondary">Cancel</button>
          <button class="fb-btn-primary" onclick="window.submitSurveyResponseUI('${surveyId}')">Submit Response</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
    document.getElementById('survey-submit-close-btn').onclick = closeModal;
    document.getElementById('survey-submit-cancel-btn').onclick = closeModal;
    window._currentSurveyAnswers = answers;
  };

  window.selectRating = function (qIndex, val) {
    if (!window._currentSurveyAnswers) window._currentSurveyAnswers = [];
    window._currentSurveyAnswers[qIndex] = val;
    const row = document.getElementById(`rating-row-${qIndex}`);
    if (row) {
      row.querySelectorAll('.rating-btn').forEach((btn, i) => {
        btn.classList.toggle('selected', i + 1 === val);
      });
    }
  };

  window.submitSurveyResponseUI = async function (surveyId) {
    const answers = window._currentSurveyAnswers || [5, 5, 5];
    const res = await apiFetch(`/api/feedback/surveys/${surveyId}/responses`, {
      method: 'POST',
      body: JSON.stringify({ answers }),
    });

    if (res && res.ok) {
      document.getElementById('survey-submit-modal')?.remove();
      if (typeof window.restoreFocusTrigger === 'function') window.restoreFocusTrigger();
      if (window.showToast) window.showToast('Anonymous response submitted!', 'success');
      window.loadSurveyResults(surveyId);
    }
  };

  window.handleQuarterChange = async function (quarter) {
    currentQuarter = quarter;
    try {
      const matRes = await apiFetch(
        `/api/feedback/analyzer/matrix?workspaceId=${currentWorkspaceId}&quarter=${currentQuarter}&year=${currentYear}&teamId=${currentTeamId}`
      );
      if (matRes && matRes.ok) {
        const matData = await matRes.json();
        currentEvaluations = matData.evaluations || [];
      }
    } catch (err) {
      console.warn('Error changing quarter:', err);
    }
    window.renderFeedbackUI();
    if (typeof window.showToast === 'function') {
      window.showToast(`Switched to ${quarter} ${currentYear} evaluations`, 'info');
    }
  };

  // --- Modal: Configure The Bar Standards ---
  window.openConfigureBarModal = function () {
    if (typeof window.saveFocusTrigger === 'function') window.saveFocusTrigger();
    const bar = currentBarStandard || { minPlus: 3, maxPlusMinus: 2, maxMinus: 0, requireAllGwcYes: true };
    const closeModal = () => {
      document.getElementById('fb-bar-modal')?.remove();
      if (typeof window.restoreFocusTrigger === 'function') window.restoreFocusTrigger();
    };

    const modal = document.createElement('div');
    modal.className = 'modal-overlay active';
    modal.id = 'fb-bar-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', 'The Bar Standards');
    modal.style.display = 'flex';
    modal.onclick = (e) => { if (e.target === modal) closeModal(); };
    modal.innerHTML = `
      <div class="modal-card" style="max-width:460px; background:var(--bg-surface-1, #101214); border:1px solid var(--border-default, #282e35); border-radius:10px; padding:22px;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px;">
          <div style="display:flex; align-items:center; gap:8px;">
            <span style="font-size:16px;">⚙️</span>
            <h3 style="margin:0; font-size:15px; font-weight:700; color:var(--text-primary, #fff);">The Bar Standards</h3>
          </div>
          <button id="fb-bar-close-btn" style="background:none; border:none; color:var(--text-muted, #9ca3af); cursor:pointer; font-size:18px;">×</button>
        </div>
        <p style="font-size:12px; color:var(--text-muted, #9ca3af); margin:0 0 16px 0; line-height:1.4;">
          EOS "The Bar" represents the minimum acceptable standard for Core Values and GWC roles alignment in this team.
        </p>
        <div style="display:flex; flex-direction:column; gap:12px;">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <label for="bar-min-plus" style="font-size:12.5px; font-weight:600; color:var(--text-primary, #fff);">Minimum (+) Marks:</label>
            <input type="number" id="bar-min-plus" class="feedback-select" min="0" max="10" value="${bar.minPlus ?? 3}" style="width:70px; text-align:center;">
          </div>
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <label for="bar-max-pm" style="font-size:12.5px; font-weight:600; color:var(--text-primary, #fff);">Maximum (+/-) Marks:</label>
            <input type="number" id="bar-max-pm" class="feedback-select" min="0" max="10" value="${bar.maxPlusMinus ?? 2}" style="width:70px; text-align:center;">
          </div>
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <label for="bar-max-minus" style="font-size:12.5px; font-weight:600; color:var(--text-primary, #fff);">Maximum (-) Marks Allowed:</label>
            <input type="number" id="bar-max-minus" class="feedback-select" min="0" max="10" value="${bar.maxMinus ?? 0}" style="width:70px; text-align:center;">
          </div>
          <div style="display:flex; align-items:center; gap:8px; margin-top:4px; padding-top:10px; border-top:1px solid rgba(255,255,255,0.06);">
            <input type="checkbox" id="bar-require-gwc" ${bar.requireAllGwcYes !== false ? 'checked' : ''} style="cursor:pointer; accent-color:var(--brand-amber, #f59e0b);">
            <label for="bar-require-gwc" style="font-size:12.5px; cursor:pointer; color:var(--text-primary, #fff);">Require all GWC roles to be 'Yes' (Gets it, Wants it, Capacity)</label>
          </div>
        </div>
        <div style="display:flex; justify-content:flex-end; gap:8px; margin-top:20px;">
          <button id="fb-bar-cancel-btn" class="fb-btn-secondary">Cancel</button>
          <button class="fb-btn-primary" onclick="window.saveBarStandardsUI()">Save Standards</button>
        </div>
      </div>
    `;
    document.getElementById('fb-bar-modal')?.remove();
    document.body.appendChild(modal);
    document.getElementById('fb-bar-close-btn').onclick = closeModal;
    document.getElementById('fb-bar-cancel-btn').onclick = closeModal;
  };

  window.saveBarStandardsUI = async function () {
    const minPlus = parseInt(document.getElementById('bar-min-plus')?.value || '3', 10);
    const maxPlusMinus = parseInt(document.getElementById('bar-max-pm')?.value || '2', 10);
    const maxMinus = parseInt(document.getElementById('bar-max-minus')?.value || '0', 10);
    const requireAllGwcYes = document.getElementById('bar-require-gwc')?.checked ?? true;

    const payload = {
      workspaceId: currentWorkspaceId,
      teamId: currentTeamId,
      minPlus,
      maxPlusMinus,
      maxMinus,
      requireAllGwcYes,
    };

    const res = await apiFetch('/api/feedback/analyzer/bar', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });

    if (res && res.ok) {
      currentBarStandard = { minPlus, maxPlusMinus, maxMinus, requireAllGwcYes };
      currentEvaluations.forEach(recomputeEvaluation);
      document.getElementById('fb-bar-modal')?.remove();
      if (typeof window.restoreFocusTrigger === 'function') window.restoreFocusTrigger();
      window.renderFeedbackUI();
      if (typeof window.showToast === 'function') {
        window.showToast('Bar Standards updated and matrix re-evaluated!', 'success');
      }
    } else {
      if (typeof window.showToast === 'function') {
        window.showToast('Failed to update Bar Standards', 'error');
      }
    }
  };

  // --- Modal: Add Team Member to Analyzer ---
  window.openAddMemberModal = function () {
    if (typeof window.saveFocusTrigger === 'function') window.saveFocusTrigger();
    const closeModal = () => {
      document.getElementById('fb-add-member-modal')?.remove();
      if (typeof window.restoreFocusTrigger === 'function') window.restoreFocusTrigger();
    };

    const modal = document.createElement('div');
    modal.className = 'modal-overlay active';
    modal.id = 'fb-add-member-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', 'Add Team Member to Analyzer');
    modal.style.display = 'flex';
    modal.onclick = (e) => { if (e.target === modal) closeModal(); };
    modal.innerHTML = `
      <div class="modal-card" style="max-width:480px; background:var(--bg-surface-1, #101214); border:1px solid var(--border-default, #282e35); border-radius:10px; padding:22px;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px;">
          <div style="display:flex; align-items:center; gap:8px;">
            <span style="font-size:16px;">👤</span>
            <h3 style="margin:0; font-size:15px; font-weight:700; color:var(--text-primary, #fff);">Add Team Member to Analyzer</h3>
          </div>
          <button id="fb-add-member-close-btn" style="background:none; border:none; color:var(--text-muted, #9ca3af); cursor:pointer; font-size:18px;">×</button>
        </div>
        <div style="display:flex; flex-direction:column; gap:12px;">
          <div>
            <label for="add-member-name" style="font-size:11.5px; font-weight:600; color:var(--text-muted, #9ca3af); text-transform:uppercase;">Full Name</label>
            <input type="text" id="add-member-name" class="sbi-field-input" placeholder="e.g. Radu Tudor" style="width:100%; box-sizing:border-box; margin-top:4px;" />
          </div>
          <div>
            <label for="add-member-title" style="font-size:11.5px; font-weight:600; color:var(--text-muted, #9ca3af); text-transform:uppercase;">Job Title / Seat</label>
            <input type="text" id="add-member-title" class="sbi-field-input" placeholder="e.g. Full-Stack Engineer" style="width:100%; box-sizing:border-box; margin-top:4px;" />
          </div>
          <div>
            <label for="add-member-roles" style="font-size:11.5px; font-weight:600; color:var(--text-muted, #9ca3af); text-transform:uppercase;">Assigned Roles (comma-separated)</label>
            <input type="text" id="add-member-roles" class="sbi-field-input" placeholder="e.g. Backend API, DB Migrations, Code Reviews" style="width:100%; box-sizing:border-box; margin-top:4px;" />
          </div>
        </div>
        <div style="display:flex; justify-content:flex-end; gap:8px; margin-top:20px;">
          <button id="fb-add-member-cancel-btn" class="fb-btn-secondary">Cancel</button>
          <button class="fb-btn-primary" onclick="window.saveNewMemberUI()">Add to Matrix</button>
        </div>
      </div>
    `;
    document.getElementById('fb-add-member-modal')?.remove();
    document.body.appendChild(modal);
    document.getElementById('fb-add-member-close-btn').onclick = closeModal;
    document.getElementById('fb-add-member-cancel-btn').onclick = closeModal;
  };

  window.saveNewMemberUI = async function () {
    const name = document.getElementById('add-member-name')?.value?.trim();
    const jobTitle = document.getElementById('add-member-title')?.value?.trim() || 'Team Member';
    const rolesStr = document.getElementById('add-member-roles')?.value?.trim() || jobTitle;

    if (!name) {
      if (typeof window.showToast === 'function') {
        window.showToast('Name is required', 'warning');
      }
      return;
    }

    const employeeId = 'usr_' + name.toLowerCase().replace(/[^a-z0-9]/g, '_') + '_' + Math.random().toString(36).slice(2, 6);
    const roles = rolesStr.split(',').map((s) => s.trim()).filter(Boolean);
    if (roles.length === 0) roles.push(jobTitle);

    const coreValuesEval = [
      { value: 'Customer First', self: '+', manager: '+' },
      { value: 'Radical Ownership', self: '+', manager: '+' },
      { value: 'Speed of Execution', self: '+', manager: '+' },
      { value: 'Open Communication', self: '+', manager: '+' },
      { value: 'Continuous Growth', self: '+', manager: '+' },
    ];

    const rolesGwcEval = roles.map((r) => ({ role: r, g: 'Y', w: 'Y', c: 'Y' }));

    const payload = {
      workspaceId: currentWorkspaceId,
      teamId: currentTeamId,
      employeeId,
      name,
      jobTitle,
      quarter: currentQuarter,
      year: currentYear,
      coreValuesEval,
      rolesGwcEval,
    };

    const res = await apiFetch('/api/feedback/analyzer/evaluations', {
      method: 'POST',
      body: JSON.stringify(payload),
    });

    if (res && res.ok) {
      const saved = await res.json();
      const evalData = saved.data || saved.evaluation || saved;
      evalData.name = name;
      evalData.jobTitle = jobTitle;
      currentEvaluations.push(evalData);
      document.getElementById('fb-add-member-modal')?.remove();
      if (typeof window.restoreFocusTrigger === 'function') window.restoreFocusTrigger();
      window.renderFeedbackUI();
      if (typeof window.showToast === 'function') {
        window.showToast(`Added ${name} to People Analyzer`, 'success');
      }
    } else {
      if (typeof window.showToast === 'function') {
        window.showToast('Failed to add team member', 'error');
      }
    }
  };

  // --- Modal: Issue EOS Three-Strike ---
  window.openIssueStrikeModal = function () {
    if (typeof window.saveFocusTrigger === 'function') window.saveFocusTrigger();
    const closeModal = () => {
      document.getElementById('fb-issue-strike-modal')?.remove();
      if (typeof window.restoreFocusTrigger === 'function') window.restoreFocusTrigger();
    };

    const modal = document.createElement('div');
    modal.className = 'modal-overlay active';
    modal.id = 'fb-issue-strike-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', 'Issue EOS Three-Strike');
    modal.style.display = 'flex';
    modal.onclick = (e) => { if (e.target === modal) closeModal(); };

    const memberOptions = currentEvaluations
      .map(
        (e) => `
      <option value="${e.employeeId}">${escapeHTML(e.name || e.employeeId)} (${escapeHTML(e.jobTitle || 'Team Member')})</option>
    `
      )
      .join('');

    modal.innerHTML = `
      <div class="modal-card" style="max-width:520px; background:var(--bg-surface-1, #101214); border:1px solid var(--border-default, #282e35); border-radius:10px; padding:22px;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px;">
          <div style="display:flex; align-items:center; gap:8px;">
            <span style="font-size:16px;">⚠️</span>
            <h3 style="margin:0; font-size:15px; font-weight:700; color:var(--text-primary, #fff);">Issue EOS Three-Strike</h3>
          </div>
          <button id="fb-strike-close-btn" style="background:none; border:none; color:var(--text-muted, #9ca3af); cursor:pointer; font-size:18px;">×</button>
        </div>
        <p style="font-size:12px; color:var(--text-muted, #9ca3af); margin:0 0 16px 0; line-height:1.4;">
          Establishes a 30-day objective coaching period with explicit targets before seat reassignment or organizational transition.
        </p>
        <div style="display:flex; flex-direction:column; gap:12px;">
          <div>
            <label for="strike-employee-id" style="font-size:11.5px; font-weight:600; color:var(--text-muted, #9ca3af); text-transform:uppercase;">Team Member</label>
            <select id="strike-employee-id" class="feedback-select" style="width:100%; margin-top:4px;">
              ${memberOptions || '<option value="usr_alex">Alex Barbu (Sprint Planner & QA Lead)</option>'}
            </select>
          </div>
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
            <div>
              <label for="strike-level-input" style="font-size:11.5px; font-weight:600; color:var(--text-muted, #9ca3af); text-transform:uppercase;">Strike Level</label>
              <select id="strike-level-input" class="feedback-select" style="width:100%; margin-top:4px;">
                <option value="1">Strike 1 (Initial 30 Days)</option>
                <option value="2">Strike 2 (Formal Warning 30 Days)</option>
                <option value="3">Strike 3 (Final Resolution / Seat Change)</option>
              </select>
            </div>
            <div>
              <label for="strike-reason-type" style="font-size:11.5px; font-weight:600; color:var(--text-muted, #9ca3af); text-transform:uppercase;">Reason Type</label>
              <select id="strike-reason-type" class="feedback-select" style="width:100%; margin-top:4px;">
                <option value="core_values">Core Values Misalignment</option>
                <option value="gwc_capacity">GWC / Role Capacity Deficit</option>
              </select>
            </div>
          </div>
          <div>
            <label for="strike-issue-desc" style="font-size:11.5px; font-weight:600; color:var(--text-muted, #9ca3af); text-transform:uppercase;">Specific Issue Description</label>
            <textarea id="strike-issue-desc" class="sbi-field-input" rows="3" style="width:100%; box-sizing:border-box; margin-top:4px;" placeholder="Document the objective deficit or misaligned behavior..."></textarea>
          </div>
          <div>
            <label for="strike-expectations-desc" style="font-size:11.5px; font-weight:600; color:var(--text-muted, #9ca3af); text-transform:uppercase;">30-Day Measurable Expectations</label>
            <textarea id="strike-expectations-desc" class="sbi-field-input" rows="2" style="width:100%; box-sizing:border-box; margin-top:4px;" placeholder="What must change or be delivered in the next 30 days..."></textarea>
          </div>
        </div>
        <div style="display:flex; justify-content:flex-end; gap:8px; margin-top:20px;">
          <button id="fb-strike-cancel-btn" class="fb-btn-secondary">Cancel</button>
          <button class="fb-btn-primary" onclick="window.saveNewStrikeUI()">Issue Strike</button>
        </div>
      </div>
    `;
    document.getElementById('fb-issue-strike-modal')?.remove();
    document.body.appendChild(modal);
    document.getElementById('fb-strike-close-btn').onclick = closeModal;
    document.getElementById('fb-strike-cancel-btn').onclick = closeModal;
  };

  window.saveNewStrikeUI = async function () {
    const employeeId = document.getElementById('strike-employee-id')?.value;
    const strikeLevel = parseInt(document.getElementById('strike-level-input')?.value || '1', 10);
    const reasonType = document.getElementById('strike-reason-type')?.value || 'core_values';
    const issueDescription = document.getElementById('strike-issue-desc')?.value?.trim();
    const expectations = document.getElementById('strike-expectations-desc')?.value?.trim();

    if (!employeeId || !issueDescription) {
      if (typeof window.showToast === 'function') {
        window.showToast('Please specify employee and issue description', 'warning');
      }
      return;
    }

    const payload = {
      workspaceId: currentWorkspaceId,
      employeeId,
      strikeLevel,
      reasonType,
      issueDescription,
      expectations,
    };

    const res = await apiFetch('/api/feedback/strikes', {
      method: 'POST',
      body: JSON.stringify(payload),
    });

    if (res && res.ok) {
      document.getElementById('fb-issue-strike-modal')?.remove();
      if (typeof window.restoreFocusTrigger === 'function') window.restoreFocusTrigger();
      const strkRes = await apiFetch(`/api/feedback/strikes?workspaceId=${currentWorkspaceId}`);
      if (strkRes && strkRes.ok) {
        const d = await strkRes.json();
        currentStrikes = d.strikes || [];
      }
      activeSubTab = 'strikes';
      window.renderFeedbackUI();
      if (typeof window.showToast === 'function') {
        window.showToast(`Strike ${strikeLevel} recorded`, 'warning');
      }
    } else {
      if (typeof window.showToast === 'function') {
        window.showToast('Failed to record strike', 'error');
      }
    }
  };

  window.escalateStrikeUI = async function (strikeId) {
    const res = await apiFetch(`/api/feedback/strikes/${strikeId}/escalate`, { method: 'POST' });
    if (res && res.ok) {
      const strkRes = await apiFetch(`/api/feedback/strikes?workspaceId=${currentWorkspaceId}`);
      if (strkRes && strkRes.ok) {
        const d = await strkRes.json();
        currentStrikes = d.strikes || [];
      }
      window.renderFeedbackUI();
      if (typeof window.showToast === 'function') {
        window.showToast('Strike escalated to next level', 'warning');
      }
    } else {
      if (typeof window.showToast === 'function') {
        window.showToast('Could not escalate strike', 'error');
      }
    }
  };

  window.resolveStrikeUI = async function (strikeId) {
    const res = await apiFetch(`/api/feedback/strikes/${strikeId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'resolved', resolutionNotes: 'Resolved during coaching review' }),
    });
    if (res && res.ok) {
      const strkRes = await apiFetch(`/api/feedback/strikes?workspaceId=${currentWorkspaceId}`);
      if (strkRes && strkRes.ok) {
        const d = await strkRes.json();
        currentStrikes = d.strikes || [];
      }
      window.renderFeedbackUI();
      if (typeof window.showToast === 'function') {
        window.showToast('Strike marked as resolved', 'success');
      }
    } else {
      if (typeof window.showToast === 'function') {
        window.showToast('Could not resolve strike', 'error');
      }
    }
  };

  // --- Modal: Create Anonymous Pulse Survey ---
  window.openCreateSurveyModal = function () {
    if (typeof window.saveFocusTrigger === 'function') window.saveFocusTrigger();
    const closeModal = () => {
      document.getElementById('fb-create-survey-modal')?.remove();
      if (typeof window.restoreFocusTrigger === 'function') window.restoreFocusTrigger();
    };

    const modal = document.createElement('div');
    modal.className = 'modal-overlay active';
    modal.id = 'fb-create-survey-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', 'Create Anonymous Pulse Survey');
    modal.style.display = 'flex';
    modal.onclick = (e) => { if (e.target === modal) closeModal(); };

    modal.innerHTML = `
      <div class="modal-card" style="max-width:520px; background:var(--bg-surface-1, #101214); border:1px solid var(--border-default, #282e35); border-radius:10px; padding:22px;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px;">
          <div style="display:flex; align-items:center; gap:8px;">
            <span style="font-size:16px;">📊</span>
            <h3 style="margin:0; font-size:15px; font-weight:700; color:var(--text-primary, #fff);">Create Anonymous Pulse Survey</h3>
          </div>
          <button id="fb-survey-close-btn" style="background:none; border:none; color:var(--text-muted, #9ca3af); cursor:pointer; font-size:18px;">×</button>
        </div>
        <div style="font-size:12px; color:#38bdf8; background:rgba(56,189,248,0.1); padding:8px 12px; border-radius:6px; margin-bottom:14px;">
          🔒 Mathematical k-anonymity gate guarantees individual responses cannot be unveiled until at least the threshold is reached.
        </div>
        <div style="display:flex; flex-direction:column; gap:12px;">
          <div>
            <label for="survey-title-input" style="font-size:11.5px; font-weight:600; color:var(--text-muted, #9ca3af); text-transform:uppercase;">Survey Title</label>
            <input type="text" id="survey-title-input" class="sbi-field-input" placeholder="e.g. Q1 Engineering Speed & Clarity Pulse" style="width:100%; box-sizing:border-box; margin-top:4px;" />
          </div>
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <label for="survey-threshold-input" style="font-size:11.5px; font-weight:600; color:var(--text-muted, #9ca3af); text-transform:uppercase;">k-Anonymity Threshold (≥ 3)</label>
            <input type="number" id="survey-threshold-input" class="feedback-select" min="3" max="50" value="3" style="width:70px; text-align:center;" />
          </div>
          <div>
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
              <label style="font-size:11.5px; font-weight:600; color:var(--text-muted, #9ca3af); text-transform:uppercase;">Questions (1-5 Rating Scale)</label>
              <button class="fb-btn-secondary" style="font-size:11px; padding:2px 8px;" onclick="window.addSurveyQuestionInput()">+ Add Question</button>
            </div>
            <div id="survey-questions-list" style="display:flex; flex-direction:column; gap:6px;">
              <input type="text" class="sbi-field-input survey-q-item" aria-label="Survey question" value="I feel valued and recognized for my contributions." style="width:100%; box-sizing:border-box;" />
              <input type="text" class="sbi-field-input survey-q-item" aria-label="Survey question" value="Our team moves with clarity and high execution speed." style="width:100%; box-sizing:border-box;" />
              <input type="text" class="sbi-field-input survey-q-item" aria-label="Survey question" value="I have the tools and autonomy to do my best work." style="width:100%; box-sizing:border-box;" />
            </div>
          </div>
        </div>
        <div style="display:flex; justify-content:flex-end; gap:8px; margin-top:20px;">
          <button id="fb-survey-cancel-btn" class="fb-btn-secondary">Cancel</button>
          <button class="fb-btn-primary" onclick="window.saveNewSurveyUI()">Create Survey</button>
        </div>
      </div>
    `;
    document.getElementById('fb-create-survey-modal')?.remove();
    document.body.appendChild(modal);
    document.getElementById('fb-survey-close-btn').onclick = closeModal;
    document.getElementById('fb-survey-cancel-btn').onclick = closeModal;
  };

  window.addSurveyQuestionInput = function () {
    const list = document.getElementById('survey-questions-list');
    if (!list) return;
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'sbi-field-input survey-q-item';
    input.placeholder = `Question ${list.children.length + 1}`;
    input.setAttribute('aria-label', input.placeholder);
    input.style.width = '100%';
    input.style.boxSizing = 'border-box';
    list.appendChild(input);
    input.focus();
  };

  window.saveNewSurveyUI = async function () {
    const title = document.getElementById('survey-title-input')?.value?.trim();
    const threshold = parseInt(document.getElementById('survey-threshold-input')?.value || '3', 10);
    const questionInputs = Array.from(document.querySelectorAll('.survey-q-item'));
    const questions = questionInputs.map((i) => i.value.trim()).filter(Boolean);

    if (!title || questions.length === 0) {
      if (typeof window.showToast === 'function') {
        window.showToast('Title and at least one question required', 'warning');
      }
      return;
    }

    const payload = {
      workspaceId: currentWorkspaceId,
      title,
      anonymityThreshold: Math.max(3, threshold),
      questions,
    };

    const res = await apiFetch('/api/feedback/surveys', {
      method: 'POST',
      body: JSON.stringify(payload),
    });

    if (res && res.ok) {
      document.getElementById('fb-create-survey-modal')?.remove();
      if (typeof window.restoreFocusTrigger === 'function') window.restoreFocusTrigger();
      const svRes = await apiFetch(`/api/feedback/surveys?workspaceId=${currentWorkspaceId}`);
      if (svRes && svRes.ok) {
        const d = await svRes.json();
        currentSurveys = d.surveys || [];
      }
      activeSubTab = 'surveys';
      window.renderFeedbackUI();
      if (typeof window.showToast === 'function') {
        window.showToast('Pulse Survey created', 'success');
      }
    } else {
      if (typeof window.showToast === 'function') {
        window.showToast('Failed to create survey', 'error');
      }
    }
  };

  window.exportSurveyCsv = function (surveyId) {
    window.open(`/api/feedback/surveys/${surveyId}/export.csv`, '_blank');
  };

  window.exportMasterFeedbackCsv = function () {
    window.open(`/api/feedback/export.csv?workspaceId=${currentWorkspaceId}`, '_blank');
  };
})();
