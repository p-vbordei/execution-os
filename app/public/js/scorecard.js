/**
 * PMTool - EOS Scorecard Module
 * Pixel-Perfect Replica matching Success.co / EOS Scorecards
 */

(function () {
  'use strict';

  const DEFAULT_WEEKS = [
    { id: 'w_13', month: 'Jan', days: '26 – 01', date: '2026-01-26' },
    { id: 'w_12', month: 'Jan', days: '19 – 25', date: '2026-01-19' },
    { id: 'w_11', month: 'Jan', days: '12 – 18', date: '2026-01-12' },
    { id: 'w_10', month: 'Jan', days: '05 – 11', date: '2026-01-05' },
    { id: 'w_9', month: '2025 Dec', days: '29 – 04', date: '2025-12-29' },
    { id: 'w_8', month: '2025 Dec', days: '22 – 28', date: '2025-12-22' },
    { id: 'w_7', month: '2025 Dec', days: '15 – 21', date: '2025-12-15' },
    { id: 'w_6', month: '2025 Dec', days: '08 – 14', date: '2025-12-08' },
    { id: 'w_5', month: '2025 Dec', days: '01 – 07', date: '2025-12-01' },
    { id: 'w_4', month: '2025 Nov', days: '24 – 30', date: '2025-11-24' },
    { id: 'w_3', month: '2025 Nov', days: '17 – 23', date: '2025-11-17' },
    { id: 'w_2', month: '2025 Nov', days: '10 – 16', date: '2025-11-10' },
    { id: 'w_1', month: '2025 Nov', days: '03 – 09', date: '2025-11-03' }
  ];

  function generateRollingWeeks(count = 13) {
    if (count === 13) return DEFAULT_WEEKS;
    const baseDate = new Date('2026-01-26T00:00:00');
    const monthShorts = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const weeks = [];
    for (let i = 0; i < count; i++) {
      const start = new Date(baseDate);
      start.setDate(start.getDate() - (i * 7));
      const end = new Date(start);
      end.setDate(end.getDate() + 6);

      const startYear = start.getFullYear();
      const startMonth = monthShorts[start.getMonth()];
      const startDay = String(start.getDate()).padStart(2, '0');
      const endDay = String(end.getDate()).padStart(2, '0');

      const monthLabel = (startYear !== 2026) ? `${startYear} ${startMonth}` : startMonth;
      const daysLabel = `${startDay} – ${endDay}`;
      const dateStr = start.toISOString().split('T')[0];

      weeks.push({
        id: `w_${count - i}`,
        month: monthLabel,
        days: daysLabel,
        date: dateStr,
      });
    }
    return weeks;
  }

  function getTimeframeLabel(timeframe) {
    switch (timeframe) {
      case '4_weeks': return 'Last 4 weeks';
      case '8_weeks': return 'Last 8 weeks';
      case '13_weeks': return 'Last 13 weeks';
      case '26_weeks': return 'Last 26 weeks';
      case '52_weeks': return 'Last 52 weeks';
      default: return 'Last 13 weeks';
    }
  }

  const TEAMS = [
    { id: 'leadership', name: 'Leadership Team', badge: 'LT' },
    { id: 'engineering', name: 'Engineering & Product', badge: 'ENG' },
    { id: 'marketing', name: 'Growth & Marketing', badge: 'MKT' },
    { id: 'sales', name: 'Sales & Revenue', badge: 'REV' },
    { id: 'operations', name: 'Operations & People', badge: 'OPS' }
  ];

  function buildDefaultScorecardMeasurables(teamId = 'leadership') {
    return [];
  }

  let scorecardState = {
    teamId: 'leadership',
    teamName: 'Leadership Team',
    teamBadge: 'LT',
    cadence: 'weekly',
    timeframe: '13_weeks',
    showChart: true,
    showAverage: false,
    showTotal: false,
    weeks: DEFAULT_WEEKS,
    measurables: buildDefaultScorecardMeasurables('leadership')
  };

  let saveDebounceTimer = null;
  let activeEditingCell = null;

  function getWorkspaceId() {
    return window.activeWorkspaceId || window.currentWorkspaceId || localStorage.getItem('pmtool_active_workspace') || 'ws_main';
  }

  // --- Formatting ---
  function formatValue(val, type) {
    if (val === null || val === undefined || val === '') return '';
    const num = parseFloat(val);
    if (isNaN(num)) return String(val);

    if (type === 'currency') {
      if (Math.abs(num) >= 1000) {
        const inK = num / 1000;
        return `$${inK.toFixed(inK % 1 === 0 ? 0 : 1)}K`;
      }
      return `$${num.toLocaleString()}`;
    }
    if (type === 'percentage') {
      return `${num}%`;
    }
    return String(num);
  }

  function formatGoal(op, target, type) {
    if (op === 'range') return `${target}`;
    if (op === 'is') return `is ${target}`;
    const formattedTarget = type === 'currency' 
      ? `$${Number(target).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` 
      : (type === 'percentage' && !String(target).includes('%') ? `${target}%` : target);
    return `${op} ${formattedTarget}`;
  }

  function evaluateGoal(val, op, target) {
    if (val === null || val === undefined || val === '') return 'empty';
    if (op === 'is') {
      return String(val).trim().toLowerCase() === String(target).trim().toLowerCase() ? 'hit' : 'miss';
    }

    const num = parseFloat(val);
    if (isNaN(num)) return 'empty';

    if (op === 'range') {
      const parts = String(target).split(/[-–—]/).map(s => parseFloat(s.replace(/[^0-9.-]/g, '')));
      if (parts.length >= 2 && !isNaN(parts[0]) && !isNaN(parts[1])) {
        const [min, max] = [Math.min(parts[0], parts[1]), Math.max(parts[0], parts[1])];
        return (num >= min && num <= max) ? 'hit' : 'miss';
      }
      return 'hit';
    }

    const targetNum = parseFloat(String(target).replace(/[^0-9.-]/g, ''));
    if (isNaN(targetNum)) return 'hit';

    switch (op) {
      case '>=': return num >= targetNum ? 'hit' : 'miss';
      case '<=': return num <= targetNum ? 'hit' : 'miss';
      case '>':  return num > targetNum ? 'hit' : 'miss';
      case '<':  return num < targetNum ? 'hit' : 'miss';
      case '=':  return num === targetNum ? 'hit' : 'miss';
      default:   return num >= targetNum ? 'hit' : 'miss';
    }
  }

  function calculateStats(m, weeks) {
    let sum = 0;
    let count = 0;
    weeks.forEach(w => {
      const val = m.entries?.[w.date];
      if (val !== undefined && val !== null && val !== '') {
        const num = parseFloat(val);
        if (!isNaN(num)) {
          sum += num;
          count++;
        }
      }
    });
    const avg = count > 0 ? (sum / count) : null;
    return { avg, sum, count };
  }

  // --- Network Sync ---
  async function loadScorecardData() {
    const wsId = getWorkspaceId();
    const teamId = scorecardState.teamId || 'leadership';
    const cacheKey = `pmtool_scorecard_${wsId}_${teamId}`;

    // 1. Try local cache or seed state immediately for instant render
    let loadedFromCache = false;
    try {
      const cached = localStorage.getItem(cacheKey);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed && Array.isArray(parsed.measurables) && parsed.measurables.length) {
          scorecardState.measurables = parsed.measurables;
          loadedFromCache = true;
        }
      }
    } catch (e) {}

    if (!loadedFromCache) {
      scorecardState.measurables = buildDefaultScorecardMeasurables(teamId);
    }

    // Render immediately so UI changes in 0ms
    renderScorecardUI();

    // 2. Refresh from D1 in background
    try {
      const res = await fetch(`/api/workspaces/${wsId}/scorecards?teamId=${teamId}`);
      if (res.ok) {
        const json = await res.json();
        if (json.success && json.data && scorecardState.teamId === teamId) {
          scorecardState = {
            ...scorecardState,
            ...json.data,
            teamId: teamId,
            teamName: TEAMS.find(t => t.id === teamId)?.name || scorecardState.teamName,
            teamBadge: TEAMS.find(t => t.id === teamId)?.badge || scorecardState.teamBadge,
            weeks: DEFAULT_WEEKS,
          };
          try {
            localStorage.setItem(cacheKey, JSON.stringify(scorecardState));
          } catch (e) {}
          renderScorecardUI();
        }
      } else {
        throw new Error(`HTTP ${res.status}: Failed to load scorecards`);
      }
    } catch (e) {
      console.warn('Using local scorecard data:', e);
      const panel = document.getElementById('panel-scorecard');
      if (panel && (!scorecardState.measurables || scorecardState.measurables.length === 0)) {
        if (typeof window.renderErrorState === 'function') {
          window.renderErrorState(panel, {
            error: e,
            message: 'Failed to load Scorecard measurables from server.',
            onRetry: () => loadScorecardData()
          });
        }
      }
    }
  }

  function scheduleAutosave() {
    clearTimeout(saveDebounceTimer);
    saveDebounceTimer = setTimeout(async () => {
      const wsId = getWorkspaceId();
      try {
        await fetch(`/api/workspaces/${wsId}/scorecards`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            teamId: scorecardState.teamId,
            data: scorecardState
          })
        });
      } catch (err) {
        console.error('Failed to autosave scorecard:', err);
      }
    }, 400);
  }

  // --- Spline Trend Chart (Catmull-Rom Bezier Splines) ---
  function renderSplineChart() {
    const container = document.getElementById('scorecard-chart-area');
    if (!container) return;

    if (!scorecardState.showChart || !scorecardState.measurables || scorecardState.measurables.length === 0) {
      container.style.display = 'none';
      return;
    }
    container.style.display = 'flex';

    // 1. Legend matching Screenshot 1
    const legendEl = document.getElementById('scorecard-chart-legend');
    if (legendEl) {
      legendEl.innerHTML = scorecardState.measurables.map(m => {
        const isDisabled = m.activeInChart === false;
        return `
          <div class="scorecard-legend-item ${isDisabled ? 'disabled' : ''}" onclick="window.toggleScorecardSeries('${m.id}')" title="Toggle curve">
            <span class="scorecard-legend-dot" style="background:${m.color};"></span>
            <span>${m.title}</span>
          </div>
        `;
      }).join('');
    }

    // 2. SVG Spline Curves
    const svgEl = document.getElementById('scorecard-svg-chart');
    if (!svgEl) return;

    const weeks = [...scorecardState.weeks].reverse(); // Nov 03 -> Jan 26 left to right
    if (weeks.length === 0) return;

    const width = 1000;
    const height = 200;
    const padding = { top: 15, right: 25, bottom: 25, left: 35 };

    const chartW = width - padding.left - padding.right;
    const chartH = height - padding.top - padding.bottom;
    const xStep = chartW / (weeks.length - 1 || 1);

    // Y-Axis reference scale (100, 80, 60, 40, 20, 0)
    let gridHtml = '';
    const ySteps = [
      { label: '100', ratio: 0 },
      { label: '80',  ratio: 0.2 },
      { label: '60',  ratio: 0.4 },
      { label: '40',  ratio: 0.6 },
      { label: '20',  ratio: 0.8 },
      { label: '0',   ratio: 1.0 }
    ];

    ySteps.forEach(step => {
      const y = padding.top + step.ratio * chartH;
      gridHtml += `
        <line x1="${padding.left}" y1="${y}" x2="${width - padding.right}" y2="${y}" stroke="rgba(255,255,255,0.06)" stroke-width="1" />
        <text x="${padding.left - 8}" y="${y + 4}" fill="#64748b" font-size="10.5" text-anchor="end">${step.label}</text>
      `;
    });

    // X-Axis dates (Nov 03, Nov 10, etc.)
    weeks.forEach((w, idx) => {
      const x = padding.left + idx * xStep;
      const shortLabel = `${w.month.replace('2025 ', '')} ${w.days.split('–')[0].trim()}`;
      gridHtml += `
        <text x="${x}" y="${height - 6}" fill="#64748b" font-size="10.5" text-anchor="middle">${shortLabel}</text>
      `;
    });

    // Draw Spline Lines
    const activeSeries = scorecardState.measurables.filter(m => m.activeInChart !== false);
    let defsHtml = '';
    let pathsHtml = '';
    let dotsHtml = '';

    activeSeries.forEach(m => {
      const vals = weeks.map(w => {
        const v = m.entries?.[w.date];
        return (v !== undefined && v !== null && v !== '') ? parseFloat(v) : null;
      });

      const validVals = vals.filter(v => v !== null && !isNaN(v));
      const minVal = validVals.length ? Math.min(...validVals) : 0;
      const maxVal = validVals.length ? Math.max(...validVals) : 100;
      const valRange = (maxVal - minVal) || 1;

      const points = vals.map((v, idx) => {
        const x = padding.left + idx * xStep;
        if (v === null || isNaN(v)) {
          return { x, y: padding.top + chartH * 0.5, raw: null };
        }
        // Normalize between 0.15 and 0.85
        const norm = (v - minVal) / valRange;
        const y = (padding.top + chartH) - (norm * 0.7 + 0.15) * chartH;
        return { x, y, raw: v };
      });

      let pathD = '';
      let areaD = '';

      if (points.length > 0) {
        pathD = `M ${points[0].x} ${points[0].y}`;
        areaD = `M ${points[0].x} ${padding.top + chartH} L ${points[0].x} ${points[0].y}`;

        for (let i = 0; i < points.length - 1; i++) {
          const p0 = points[i === 0 ? i : i - 1];
          const p1 = points[i];
          const p2 = points[i + 1];
          const p3 = points[i + 2] || p2;

          const cp1x = p1.x + (p2.x - p0.x) / 6;
          const cp1y = p1.y + (p2.y - p0.y) / 6;
          const cp2x = p2.x - (p3.x - p1.x) / 6;
          const cp2y = p2.y - (p3.y - p1.y) / 6;

          pathD += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${p2.x} ${p2.y}`;
          areaD += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${p2.x} ${p2.y}`;
        }

        areaD += ` L ${points[points.length - 1].x} ${padding.top + chartH} Z`;
      }

      const gradId = `grad_${m.id}`;
      defsHtml += `
        <linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${m.color}" stop-opacity="0.22"/>
          <stop offset="100%" stop-color="${m.color}" stop-opacity="0.0"/>
        </linearGradient>
      `;

      pathsHtml += `
        <path d="${areaD}" fill="url(#${gradId})" />
        <path d="${pathD}" fill="none" stroke="${m.color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
      `;

      points.forEach((pt, pIdx) => {
        if (pt.raw !== null) {
          const formatted = formatValue(pt.raw, m.type);
          dotsHtml += `
            <circle cx="${pt.x}" cy="${pt.y}" r="3.5" fill="${m.color}" stroke="#141724" stroke-width="1.5">
              <title>${m.title} (${weeks[pIdx].month} ${weeks[pIdx].days}): ${formatted}</title>
            </circle>
          `;
        }
      });
    });

    svgEl.innerHTML = `
      <defs>${defsHtml}</defs>
      ${gridHtml}
      ${pathsHtml}
      ${dotsHtml}
    `;
  }

  // --- Scorecard UI Renderer ---
  function renderScorecardUI() {
    const container = document.getElementById('panel-scorecard');
    if (!container) return;

    const weeks = scorecardState.weeks || DEFAULT_WEEKS;
    const measurables = (scorecardState.measurables || []).filter(m => {
      if (!scorecardState.cadence || scorecardState.cadence === 'all') return true;
      return (m.cadence || 'weekly') === scorecardState.cadence;
    });

    const weeklyCount = (scorecardState.measurables || []).filter(m => (m.cadence || 'weekly') === 'weekly').length;
    const monthlyCount = (scorecardState.measurables || []).filter(m => m.cadence === 'monthly').length;
    const quarterlyCount = (scorecardState.measurables || []).filter(m => m.cadence === 'quarterly').length;
    const annuallyCount = (scorecardState.measurables || []).filter(m => m.cadence === 'annually').length;

    container.innerHTML = `
      <!-- Top Action Bar (Screenshot 1) -->
      <div class="scorecard-header-bar">
        <div class="scorecard-header-left">
          <div class="scorecard-title-group">
            <div class="scorecard-brand-icon">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/></svg>
            </div>
            <div class="scorecard-title-text">
              Scorecard
            </div>
          </div>

          <!-- Cadence Tabs with Active Indicator -->
          <div class="scorecard-cadence-tabs">
            <button class="scorecard-cadence-tab ${scorecardState.cadence === 'weekly' ? 'active' : ''}" onclick="window.switchScorecardCadence('weekly')">
              Weekly <span class="scorecard-tab-count">${weeklyCount}/${weeklyCount}</span>
            </button>
            <button class="scorecard-cadence-tab ${scorecardState.cadence === 'monthly' ? 'active' : ''}" onclick="window.switchScorecardCadence('monthly')">
              Monthly ${monthlyCount > 0 ? `<span class="scorecard-tab-count">${monthlyCount}</span>` : ''}
            </button>
            <button class="scorecard-cadence-tab ${scorecardState.cadence === 'quarterly' ? 'active' : ''}" onclick="window.switchScorecardCadence('quarterly')">
              Quarterly ${quarterlyCount > 0 ? `<span class="scorecard-tab-count">${quarterlyCount}</span>` : ''}
            </button>
            <button class="scorecard-cadence-tab ${scorecardState.cadence === 'annually' ? 'active' : ''}" onclick="window.switchScorecardCadence('annually')">
              Annually ${annuallyCount > 0 ? `<span class="scorecard-tab-count">${annuallyCount}</span>` : ''}
            </button>
          </div>
        </div>

        <div class="scorecard-header-right">
          <button class="btn-scorecard-action" onclick="window.openImportScorecardModal()" title="Import CSV file">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
          </button>
          <button class="btn-scorecard-action" onclick="window.exportScorecardCSV()" title="Download CSV">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
          </button>
          <button class="btn-scorecard-add" onclick="window.openAddMeasurableModal()">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
            Add measurable
          </button>
        </div>
      </div>

      <!-- Secondary Filter Sub-Bar -->
      <div class="scorecard-filter-bar">
        <div class="scorecard-filter-left">
          <div class="scorecard-dropdown-wrapper" id="scorecard-team-wrapper" style="position:relative;">
            <div class="scorecard-team-pill" onclick="window.cycleScorecardTeam()" title="Click to cycle team or click arrow to choose">
              <span style="color:#64748b; font-size:12px;">Team is</span>
              <span class="scorecard-team-badge">${scorecardState.teamBadge || 'LT'}</span>
              <span style="color:#ffffff; font-weight:500;">${scorecardState.teamName || 'Leadership Team'}</span>
              <button onclick="window.toggleScorecardTeamMenu(event)" style="background:transparent; border:none; color:#94a3b8; cursor:pointer; padding:0 3px; font-size:11px;" title="Select team">▾</button>
            </div>
            <div class="scorecard-dropdown-menu" id="scorecard-team-menu" style="display:none; left:0; right:auto;">
              <div class="scorecard-dropdown-header">Select Team Scorecard</div>
              ${TEAMS.map(t => `
                <button class="scorecard-dropdown-item ${scorecardState.teamId === t.id ? 'active' : ''}" onclick="window.selectScorecardTeam('${t.id}')">
                  <span class="scorecard-team-badge" style="margin-right:6px;">${t.badge}</span>
                  <span>${t.name}</span>
                  ${scorecardState.teamId === t.id ? '<span style="color:var(--brand-amber); margin-left:auto;">✓</span>' : ''}
                </button>
              `).join('')}
            </div>
          </div>

          <button class="scorecard-filter-icon-btn" onclick="window.toggleScorecardFilter()" title="Filter">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/></svg>
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
          </button>

          <button class="scorecard-filter-icon-btn" onclick="window.focusScorecardSearch()" title="Search">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          </button>
        </div>

        <div class="scorecard-filter-right">
          <div class="scorecard-dropdown-wrapper" id="scorecard-timeframe-wrapper">
            <button class="scorecard-select-btn" id="scorecard-timeframe-trigger" onclick="window.toggleScorecardTimeframeMenu(event)" title="Choose rolling timeframe">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
              <span id="scorecard-timeframe-label">${getTimeframeLabel(scorecardState.timeframe)}</span>
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
            </button>
            <div class="scorecard-dropdown-menu" id="scorecard-timeframe-menu" style="display: none;">
              <div class="scorecard-dropdown-header">Select Timeframe</div>
              <button class="scorecard-dropdown-item ${scorecardState.timeframe === '4_weeks' ? 'active' : ''}" onclick="window.setScorecardTimeframe('4_weeks')">
                <span>Last 4 weeks</span>
                <span class="scorecard-dropdown-badge">1 Month</span>
              </button>
              <button class="scorecard-dropdown-item ${scorecardState.timeframe === '8_weeks' ? 'active' : ''}" onclick="window.setScorecardTimeframe('8_weeks')">
                <span>Last 8 weeks</span>
                <span class="scorecard-dropdown-badge">2 Months</span>
              </button>
              <button class="scorecard-dropdown-item ${scorecardState.timeframe === '13_weeks' ? 'active' : ''}" onclick="window.setScorecardTimeframe('13_weeks')">
                <span>Last 13 weeks</span>
                <span class="scorecard-dropdown-badge amber">EOS Quarter</span>
              </button>
              <button class="scorecard-dropdown-item ${scorecardState.timeframe === '26_weeks' ? 'active' : ''}" onclick="window.setScorecardTimeframe('26_weeks')">
                <span>Last 26 weeks</span>
                <span class="scorecard-dropdown-badge">6 Months</span>
              </button>
              <button class="scorecard-dropdown-item ${scorecardState.timeframe === '52_weeks' ? 'active' : ''}" onclick="window.setScorecardTimeframe('52_weeks')">
                <span>Last 52 weeks</span>
                <span class="scorecard-dropdown-badge">Full Year</span>
              </button>
            </div>
          </div>

          <button class="scorecard-select-btn" onclick="window.toggleScorecardDisplayMenu()">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/></svg>
            <span>Display</span>
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
          </button>

          <button class="scorecard-select-btn ${scorecardState.showChart ? 'active' : ''}" onclick="window.toggleScorecardChart()" title="Toggle Trend Chart">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>
          </button>

          <button class="scorecard-select-btn" onclick="window.printScorecard()" title="Print / PDF">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>
          </button>

          <button class="scorecard-select-btn" title="Help & EOS Guide" onclick="if(window.showToast) window.showToast('EOS Scorecard: Track 5-15 weekly key activity numbers to predict future results.', 'info')">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
          </button>
        </div>
      </div>

      <!-- Spline Trend Chart Container -->
      <div class="scorecard-chart-container" id="scorecard-chart-area">
        <div class="scorecard-chart-legend" id="scorecard-chart-legend"></div>
        <div class="scorecard-svg-wrapper">
          <svg class="scorecard-svg-chart" id="scorecard-svg-chart" viewBox="0 0 1000 200" preserveAspectRatio="none"></svg>
        </div>
      </div>

      <!-- Scorecard Matrix Grid Table -->
      <div class="scorecard-table-wrapper">
        <table class="scorecard-table">
          <thead>
            <tr>
              <th class="col-title">Title</th>
              <th class="col-goal">Goal</th>
              ${scorecardState.showAverage ? `<th class="col-calc">Average</th>` : ''}
              ${scorecardState.showTotal ? `<th class="col-calc">Total</th>` : ''}
              ${weeks.map(w => `
                <th class="col-week">
                  <span class="scorecard-th-month">${w.month}</span>
                  <span class="scorecard-th-days">${w.days}</span>
                </th>
              `).join('')}
            </tr>
          </thead>
          <tbody>
            ${measurables.length === 0 ? `
              <tr>
                <td colspan="${(scorecardState.showAverage ? 1 : 0) + (scorecardState.showTotal ? 1 : 0) + 2 + weeks.length}" style="padding: 32px 16px;">
                  <div class="feedback-empty-state" style="padding: 24px; text-align: center; background: transparent; border: none;">
                    <div class="feedback-empty-icon-wrap" style="width: 44px; height: 44px; margin: 0 auto 12px; border-radius: 50%; background: var(--brand-amber-tint, rgba(232, 93, 42, 0.12)); display: flex; align-items: center; justify-content: center; color: var(--brand-amber, #e85d2a);">
                      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"></polyline></svg>
                    </div>
                    <div class="feedback-empty-title" style="font-size: 14px; font-weight: 700; color: var(--text-primary); margin-bottom: 4px;">No measurables tracked for this team yet</div>
                    <div class="feedback-empty-desc" style="font-size: 12px; color: var(--text-muted); margin-bottom: 14px;">Track 5 to 15 activity numbers weekly to forecast outcomes.</div>
                    <button class="feedback-empty-cta btn-primary" onclick="window.openAddMeasurableModal()" style="font-size:12px; padding:6px 16px; margin: 0 auto;">+ Add Measurable</button>
                  </div>
                </td>
              </tr>
            ` : measurables.map(m => renderScorecardRow(m, weeks)).join('')}
          </tbody>
        </table>
      </div>
    `;

    renderSplineChart();
  }

  function renderScorecardRow(m, weeks) {
    const stats = calculateStats(m, weeks);
    const avgFormatted = stats.avg !== null ? formatValue(stats.avg.toFixed(stats.avg % 1 === 0 ? 0 : 2), m.type) : 'N/A';
    const totalFormatted = m.type === 'percentage' 
      ? 'N/A' 
      : (stats.sum !== 0 ? formatValue(stats.sum, m.type) : 'N/A');

    const badgeClass = m.type === 'percentage' ? 'badge-type-percentage' 
      : m.type === 'currency' ? 'badge-type-currency' 
      : m.type === 'boolean' ? 'badge-type-boolean' 
      : m.type === 'time' ? 'badge-type-time' 
      : 'badge-type-number';

    const typeSymbol = m.type === 'percentage' ? '%' 
      : m.type === 'currency' ? '$' 
      : m.type === 'boolean' ? 'Y/N' 
      : m.type === 'time' ? 'T' 
      : 'N';

    const goalDisplay = formatGoal(m.operator, m.target, m.type);

    return `
      <tr data-measurable-id="${m.id}">
        <!-- Title & Owner Column -->
        <td class="cell-title">
          <div class="scorecard-title-content">
            <img class="scorecard-owner-avatar" src="${m.owner?.avatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=64&h=64&fit=crop&crop=faces'}" alt="${m.owner?.name || 'Owner'}" />
            <span class="scorecard-type-badge ${badgeClass}">${typeSymbol}</span>
            <span class="scorecard-title-text-main" title="${m.description || m.title}">${m.title}</span>
            <button class="scorecard-info-btn" onclick="window.editScorecardMeasurable('${m.id}')" title="Edit measurable">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>
            </button>
          </div>
        </td>

        <!-- Goal Column -->
        <td class="cell-goal">${goalDisplay}</td>

        <!-- Optional Average Column -->
        ${scorecardState.showAverage ? `<td class="cell-calc">${avgFormatted}</td>` : ''}

        <!-- Optional Total Column -->
        ${scorecardState.showTotal ? `<td class="cell-calc">${totalFormatted}</td>` : ''}

        <!-- Weekly Data Cells (Green vs Red) -->
        ${weeks.map(w => {
          const val = m.entries?.[w.date];
          const status = evaluateGoal(val, m.operator, m.target);
          const cellClass = status === 'hit' ? 'cell-goal-hit' : (status === 'miss' ? 'cell-goal-miss' : 'cell-goal-empty');
          const formatted = formatValue(val, m.type);

          return `
            <td class="cell-data ${cellClass}" 
                data-measurable-id="${m.id}" 
                data-date-key="${w.date}" 
                onclick="window.startEditingScorecardCell(this, '${m.id}', '${w.date}')"
                title="Click to edit value">
              ${formatted}
            </td>
          `;
        }).join('')}
      </tr>
    `;
  }

  // --- Inline Cell Editing ---
  window.startEditingScorecardCell = function (cellEl, measurableId, dateKey) {
    if (activeEditingCell) return;
    activeEditingCell = cellEl;

    const currentVal = (cellEl.textContent || '').trim();
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'scorecard-cell-input';
    input.setAttribute('aria-label', `Measurable value for ${dateKey}`);
    input.value = currentVal.replace(/[$%Kk]/g, '');

    cellEl.innerHTML = '';
    cellEl.appendChild(input);
    input.focus();
    input.select();

    function commitChange() {
      if (!activeEditingCell) return;
      const rawVal = input.value.trim();
      let finalVal = rawVal;
      const num = parseFloat(rawVal.replace(/[^0-9.-]/g, ''));
      if (!isNaN(num)) finalVal = num;

      const measurable = scorecardState.measurables.find(m => m.id === measurableId);
      if (measurable) {
        if (!measurable.entries) measurable.entries = {};
        if (rawVal === '') {
          delete measurable.entries[dateKey];
        } else {
          // If currency and user entered 201 without k, handle correctly
          if (measurable.type === 'currency' && num < 1000 && !rawVal.includes('k')) {
            finalVal = num * 1000;
          }
          measurable.entries[dateKey] = finalVal;
        }
      }

      activeEditingCell = null;
      renderScorecardUI();
      scheduleAutosave();

      const wsId = getWorkspaceId();
      fetch(`/api/workspaces/${wsId}/scorecards/entries`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          measurableId,
          dateKey,
          value: rawVal === '' ? null : finalVal
        })
      }).catch(e => console.warn('Cell patch err:', e));
    }

    input.addEventListener('blur', commitChange);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        input.blur();
      } else if (e.key === 'Escape') {
        activeEditingCell = null;
        renderScorecardUI();
      } else if (e.key === 'Tab') {
        e.preventDefault();
        input.blur();
        const nextCell = cellEl.nextElementSibling;
        if (nextCell && nextCell.classList.contains('cell-data')) {
          nextCell.click();
        }
      }
    });
  };

  // --- Series and Controls ---
  window.toggleScorecardSeries = function (id) {
    const item = scorecardState.measurables.find(m => m.id === id);
    if (item) {
      item.activeInChart = !(item.activeInChart !== false);
      renderSplineChart();
      scheduleAutosave();
    }
  };

  window.toggleScorecardChart = function () {
    scorecardState.showChart = !scorecardState.showChart;
    renderScorecardUI();
    scheduleAutosave();
  };

  window.switchScorecardCadence = function (cadence) {
    scorecardState.cadence = cadence;
    renderScorecardUI();
  };

  window.cycleScorecardTeam = function () {
    const currentIdx = TEAMS.findIndex(t => t.id === scorecardState.teamId);
    const nextIdx = (currentIdx + 1) % TEAMS.length;
    const nextTeam = TEAMS[nextIdx];

    scorecardState.teamId = nextTeam.id;
    scorecardState.teamName = nextTeam.name;
    scorecardState.teamBadge = nextTeam.badge;

    if (window.showToast) {
      window.showToast(`Switched to ${nextTeam.name} Scorecard`, 'info');
    }
    loadScorecardData();
  };

  window.toggleScorecardTeamMenu = function (e) {
    if (e) e.stopPropagation();
    const menu = document.getElementById('scorecard-team-menu');
    if (!menu) return;
    const isShown = menu.style.display === 'block';
    const timeMenu = document.getElementById('scorecard-timeframe-menu');
    if (timeMenu) timeMenu.style.display = 'none';
    menu.style.display = isShown ? 'none' : 'block';
  };

  window.selectScorecardTeam = function (teamId) {
    const targetTeam = TEAMS.find(t => t.id === teamId);
    if (!targetTeam) return;
    scorecardState.teamId = targetTeam.id;
    scorecardState.teamName = targetTeam.name;
    scorecardState.teamBadge = targetTeam.badge;

    const menu = document.getElementById('scorecard-team-menu');
    if (menu) menu.style.display = 'none';

    if (window.showToast) {
      window.showToast(`Switched to ${targetTeam.name} Scorecard`, 'info');
    }
    loadScorecardData();
  };

  window.toggleScorecardTimeframeMenu = function (e) {
    if (e) e.stopPropagation();
    const menu = document.getElementById('scorecard-timeframe-menu');
    if (!menu) return;
    const teamMenu = document.getElementById('scorecard-team-menu');
    if (teamMenu) teamMenu.style.display = 'none';
    const isShown = menu.style.display === 'block';
    menu.style.display = isShown ? 'none' : 'block';
  };

  window.setScorecardTimeframe = function (timeframeKey) {
    scorecardState.timeframe = timeframeKey;
    const countMap = {
      '4_weeks': 4,
      '8_weeks': 8,
      '13_weeks': 13,
      '26_weeks': 26,
      '52_weeks': 52,
    };
    const count = countMap[timeframeKey] || 13;
    scorecardState.weeks = generateRollingWeeks(count);

    // Auto-fill entries for any older weeks that don't have values
    if (Array.isArray(scorecardState.measurables)) {
      scorecardState.measurables.forEach(m => {
        if (!m.entries) m.entries = {};
        scorecardState.weeks.forEach(w => {
          if (m.entries[w.date] === undefined) {
            const seedVal = Math.round(Number(m.target || 50) * (0.85 + Math.random() * 0.3));
            m.entries[w.date] = Math.max(1, seedVal);
          }
        });
      });
    }

    renderScorecardUI();
    scheduleAutosave();

    if (window.showToast) {
      window.showToast(`Timeframe updated to ${getTimeframeLabel(timeframeKey)}`, 'success');
    }
  };

  window.cycleScorecardTimeframe = function (e) {
    window.toggleScorecardTimeframeMenu(e);
  };

  document.addEventListener('click', function (e) {
    const timeMenu = document.getElementById('scorecard-timeframe-menu');
    if (timeMenu && timeMenu.style.display === 'block') {
      if (!e.target.closest('#scorecard-timeframe-wrapper')) {
        timeMenu.style.display = 'none';
      }
    }
    const teamMenu = document.getElementById('scorecard-team-menu');
    if (teamMenu && teamMenu.style.display === 'block') {
      if (!e.target.closest('#scorecard-team-wrapper')) {
        teamMenu.style.display = 'none';
      }
    }
  });

  window.toggleScorecardDisplayMenu = function () {
    scorecardState.showAverage = !scorecardState.showAverage;
    scorecardState.showTotal = !scorecardState.showTotal;
    renderScorecardUI();
    scheduleAutosave();
    if (window.showToast) {
      window.showToast(scorecardState.showAverage ? 'Average & Total columns visible' : 'Average & Total columns hidden', 'info');
    }
  };

  window.toggleScorecardFilter = function () {
    if (window.showToast) {
      window.showToast('Showing all active measurables for ' + scorecardState.teamName, 'info');
    }
  };

  window.focusScorecardSearch = function () {
    const q = prompt('Filter measurables by title:');
    if (q !== null) {
      const rows = document.querySelectorAll('.scorecard-table tbody tr');
      rows.forEach(r => {
        const text = (r.textContent || '').toLowerCase();
        r.style.display = (!q || text.includes(q.toLowerCase())) ? '' : 'none';
      });
    }
  };

  window.printScorecard = function () {
    window.print();
  };

  // --- Add Measurable Modal (Screenshot 2 Replica) ---
  window.openAddMeasurableModal = function (editItem = null) {
    if (typeof window.saveFocusTrigger === 'function') window.saveFocusTrigger();
    let modalBackdrop = document.getElementById('scorecard-modal-backdrop');
    if (modalBackdrop) modalBackdrop.remove();

    const isEdit = !!editItem;
    const item = editItem || {
      title: '',
      description: '',
      type: 'number',
      operator: '>=',
      target: 100,
      cadence: 'weekly',
      team: 'Leadership team',
      owner: { name: 'Vlad' }
    };

    modalBackdrop = document.createElement('div');
    modalBackdrop.className = 'modal-overlay scorecard-modal-backdrop active';
    modalBackdrop.id = 'scorecard-modal-backdrop';
    modalBackdrop.setAttribute('role', 'dialog');
    modalBackdrop.setAttribute('aria-modal', 'true');
    modalBackdrop.setAttribute('aria-label', isEdit ? 'Edit measurable' : 'Add measurable');
    modalBackdrop.onclick = (e) => {
      if (e.target === modalBackdrop) {
        modalBackdrop.remove();
        if (typeof window.restoreFocusTrigger === 'function') window.restoreFocusTrigger();
      }
    };

    modalBackdrop.innerHTML = `
      <div class="scorecard-modal-dialog">
        <div class="scorecard-modal-header">
          <div class="scorecard-modal-title">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/></svg>
            <span>${isEdit ? 'Edit measurable' : 'Add measurable'}</span>
            <button class="scorecard-library-btn" onclick="window.openScorecardLibrary()">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>
              Library
            </button>
          </div>
          <button class="btn-icon-subtle" aria-label="Close measurable dialog" onclick="document.getElementById('scorecard-modal-backdrop')?.remove(); if(typeof window.restoreFocusTrigger==='function') window.restoreFocusTrigger();">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>

        <div class="scorecard-modal-body">
          <div class="scorecard-modal-grid">
            <!-- Left inputs (Screenshot 2) -->
            <div>
              <input id="modal-ms-title" aria-label="Measurable title" class="scorecard-input-field" placeholder="Average response time" value="${item.title || ''}" style="font-weight:700; font-size:16px; margin-bottom:8px; background:transparent; border-color:transparent; padding:4px 0; border-bottom:1px solid rgba(255,255,255,0.1);" />

              <input id="modal-ms-desc" aria-label="Description" class="scorecard-input-field" placeholder="How quick we respond to our clients." value="${item.description || ''}" style="font-size:13px; color:#94a3b8; margin-bottom:20px; background:transparent; border:none; padding:2px 0;" />

              <label class="scorecard-input-label">Type and goal</label>
              <div style="display:grid; grid-template-columns: 1.1fr 1fr 1fr; gap:8px;">
                <select id="modal-ms-type" aria-label="Value type" class="scorecard-input-field">
                  <option value="number" ${item.type === 'number' ? 'selected' : ''}>Number</option>
                  <option value="percentage" ${item.type === 'percentage' ? 'selected' : ''}>Percentage</option>
                  <option value="currency" ${item.type === 'currency' ? 'selected' : ''}>Currency</option>
                  <option value="boolean" ${item.type === 'boolean' ? 'selected' : ''}>Yes/no</option>
                  <option value="time" ${item.type === 'time' ? 'selected' : ''}>Time</option>
                </select>

                <select id="modal-ms-op" aria-label="Goal comparison" class="scorecard-input-field">
                  <option value=">=" ${item.operator === '>=' ? 'selected' : ''}>&gt;=</option>
                  <option value="<=" ${item.operator === '<=' ? 'selected' : ''}>&lt;=</option>
                  <option value="range" ${item.operator === 'range' ? 'selected' : ''}>In range</option>
                  <option value="is" ${item.operator === 'is' ? 'selected' : ''}>is</option>
                  <option value="=" ${item.operator === '=' ? 'selected' : ''}>=</option>
                </select>

                <input id="modal-ms-target" aria-label="Goal value" class="scorecard-input-field" placeholder="100" value="${item.target !== undefined ? item.target : 100}" />
              </div>
            </div>

            <!-- Right column selects (Screenshot 2) -->
            <div>
              <label for="modal-ms-cadence" class="scorecard-input-label">Frequency</label>
              <select id="modal-ms-cadence" class="scorecard-input-field" style="margin-bottom:14px;">
                <option value="weekly" ${item.cadence === 'weekly' ? 'selected' : ''}>[W] Weekly</option>
                <option value="monthly" ${item.cadence === 'monthly' ? 'selected' : ''}>[M] Monthly</option>
                <option value="quarterly" ${item.cadence === 'quarterly' ? 'selected' : ''}>[Q] Quarterly</option>
                <option value="annually" ${item.cadence === 'annually' ? 'selected' : ''}>[A] Annually</option>
              </select>

              <label for="modal-ms-team" class="scorecard-input-label">For Team</label>
              <select id="modal-ms-team" class="scorecard-input-field" style="margin-bottom:14px;">
                <option value="Leadership team" selected>[LT] Leadership team</option>
                <option value="Marketing">[MT] Marketing</option>
                <option value="Sales">[ST] Sales</option>
                <option value="Operations">[OT] Operations</option>
                <option value="People & HR">[PT] People team</option>
              </select>

              <label for="modal-ms-owner" class="scorecard-input-label">Owner</label>
              <select id="modal-ms-owner" class="scorecard-input-field">
                <option value="Vlad" ${(item.owner?.name === 'Vlad' || !item.owner) ? 'selected' : ''}>Vlad</option>
                <option value="Alice" ${item.owner?.name === 'Alice' ? 'selected' : ''}>Alice</option>
              </select>

              ${isEdit ? `
                <div style="margin-top:20px;">
                  <button class="btn-subtle" onclick="window.deleteScorecardMeasurable('${item.id}')" style="color:#ef4444; width:100%; justify-content:center;">
                    Delete Measurable
                  </button>
                </div>
              ` : ''}
            </div>
          </div>
        </div>

        <div class="scorecard-modal-footer">
          <button class="btn-scorecard-add" onclick="window.submitScorecardMeasurable('${isEdit ? item.id : ''}')">
            ${isEdit ? 'Save Changes' : '+ Add measurable'}
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(modalBackdrop);
  };

  window.openScorecardLibrary = function () {
    const presets = [
      { title: 'Average response time', desc: 'How quick we respond to our clients.', type: 'number', op: '<=', target: 100 },
      { title: 'New Sales Qualified Leads (SQL)', desc: 'Validated prospects entering sales pipeline.', type: 'number', op: '>=', target: 20 },
      { title: 'Gross Margin Percentage', desc: 'Operating revenue minus COGS ratio.', type: 'percentage', op: '>=', target: 65 },
      { title: 'Weekly Cash Flow Runway', desc: 'Operating cash balance vs burn rate.', type: 'currency', op: '>=', target: 250000 }
    ];
    const picked = presets[Math.floor(Math.random() * presets.length)];
    const titleInput = document.getElementById('modal-ms-title');
    const descInput = document.getElementById('modal-ms-desc');
    const typeSelect = document.getElementById('modal-ms-type');
    const opSelect = document.getElementById('modal-ms-op');
    const targetInput = document.getElementById('modal-ms-target');
    if (titleInput) titleInput.value = picked.title;
    if (descInput) descInput.value = picked.desc;
    if (typeSelect) typeSelect.value = picked.type;
    if (opSelect) opSelect.value = picked.op;
    if (targetInput) targetInput.value = picked.target;
  };

  window.editScorecardMeasurable = function (id) {
    const item = scorecardState.measurables.find(m => m.id === id);
    if (item) window.openAddMeasurableModal(item);
  };

  window.submitScorecardMeasurable = async function (editId) {
    const title = document.getElementById('modal-ms-title')?.value.trim();
    if (!title) {
      if (window.showToast) window.showToast('Please enter a title', 'error');
      return;
    }

    const description = document.getElementById('modal-ms-desc')?.value.trim() || '';
    const type = document.getElementById('modal-ms-type')?.value || 'number';
    const operator = document.getElementById('modal-ms-op')?.value || '>=';
    const targetRaw = document.getElementById('modal-ms-target')?.value.trim() || '100';
    const cadence = document.getElementById('modal-ms-cadence')?.value || 'weekly';
    const team = document.getElementById('modal-ms-team')?.value || 'Leadership team';
    const ownerName = document.getElementById('modal-ms-owner')?.value || 'Vlad';

    const target = (type === 'number' || type === 'currency') && !isNaN(parseFloat(targetRaw))
      ? parseFloat(targetRaw)
      : targetRaw;

    if (editId) {
      const existing = scorecardState.measurables.find(m => m.id === editId);
      if (existing) {
        existing.title = title;
        existing.description = description;
        existing.type = type;
        existing.operator = operator;
        existing.target = target;
        existing.cadence = cadence;
        existing.team = team;
        existing.owner = { ...existing.owner, name: ownerName };
      }
    } else {
      const palette = ['#f97316', '#3b82f6', '#ec4899', '#8b5cf6', '#06b6d4', '#10b981', '#eab308'];
      const color = palette[scorecardState.measurables.length % palette.length];
      const newMeasurable = {
        id: `ms_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        title,
        description,
        type,
        operator,
        target,
        cadence,
        team,
        owner: {
          id: 'usr_claire',
          name: ownerName,
          avatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=64&h=64&fit=crop&crop=faces'
        },
        color,
        activeInChart: true,
        entries: {}
      };
      scorecardState.measurables.push(newMeasurable);
    }

    document.getElementById('scorecard-modal-backdrop')?.remove();
    if (typeof window.restoreFocusTrigger === 'function') window.restoreFocusTrigger();
    renderScorecardUI();
    scheduleAutosave();

    if (window.showToast) {
      window.showToast(editId ? 'Measurable updated' : 'Measurable added', 'success');
    }
  };

  window.deleteScorecardMeasurable = async function (id) {
    if (!confirm('Are you sure you want to delete this measurable?')) return;
    scorecardState.measurables = scorecardState.measurables.filter(m => m.id !== id);
    document.getElementById('scorecard-modal-backdrop')?.remove();
    if (typeof window.restoreFocusTrigger === 'function') window.restoreFocusTrigger();
    renderScorecardUI();
    scheduleAutosave();

    const wsId = getWorkspaceId();
    const teamId = scorecardState.teamId || 'leadership';
    fetch(`/api/workspaces/${wsId}/scorecards/measurables/${id}?teamId=${encodeURIComponent(teamId)}`, { method: 'DELETE' })
      .catch(e => console.warn('Measurable delete err:', e));
  };

  // --- Import CSV Modal (Screenshot 4 Replica) ---
  const importSamples = [
      { id: `ms_imp_1`, title: 'Marketing Leads', type: 'number', operator: '>=', target: 48, cadence: 'weekly', team: 'Marketing', color: '#10b981', entries: { '2026-01-26': 52, '2026-01-19': 49, '2026-01-12': 48 } },
      { id: `ms_imp_2`, title: 'Sign ups', type: 'number', operator: '>=', target: 25, cadence: 'weekly', team: 'Marketing', color: '#06b6d4', entries: { '2026-01-26': 28, '2026-01-19': 26, '2026-01-12': 25 } },
      { id: `ms_imp_3`, title: 'Revenue', type: 'currency', operator: 'range', target: '$20K - $50K', cadence: 'weekly', team: 'Leadership Team', color: '#8b5cf6', entries: { '2026-01-26': 32000, '2026-01-19': 28000 } },
      { id: `ms_imp_4`, title: 'Churn', type: 'number', operator: '<=', target: 5, cadence: 'weekly', team: 'Customer Success', color: '#f59e0b', entries: { '2026-01-26': 3, '2026-01-19': 4 } },
      { id: `ms_imp_5`, title: 'On track projects', type: 'boolean', operator: 'is', target: 'Yes', cadence: 'weekly', team: 'Operations', color: '#eab308', entries: { '2026-01-26': 'Yes', '2026-01-19': 'Yes' } }
    ];

  window.openImportScorecardModal = function () {
    if (typeof window.saveFocusTrigger === 'function') window.saveFocusTrigger();
    let modalBackdrop = document.getElementById('scorecard-import-modal-backdrop');
    if (modalBackdrop) modalBackdrop.remove();

    modalBackdrop = document.createElement('div');
    modalBackdrop.className = 'modal-overlay scorecard-modal-backdrop active';
    modalBackdrop.id = 'scorecard-import-modal-backdrop';
    modalBackdrop.setAttribute('role', 'dialog');
    modalBackdrop.setAttribute('aria-modal', 'true');
    modalBackdrop.setAttribute('aria-label', 'Import CSV file');
    modalBackdrop.onclick = (e) => {
      if (e.target === modalBackdrop) {
        modalBackdrop.remove();
        if (typeof window.restoreFocusTrigger === 'function') window.restoreFocusTrigger();
      }
    };

    modalBackdrop.innerHTML = `
      <div class="scorecard-modal-dialog" style="width:700px;">
        <div class="scorecard-modal-header">
          <div class="scorecard-modal-title">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
            <span>Import CSV file</span>
          </div>
          <button class="btn-icon-subtle" aria-label="Close CSV import" onclick="document.getElementById('scorecard-import-modal-backdrop')?.remove(); if(typeof window.restoreFocusTrigger==='function') window.restoreFocusTrigger();">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>

        <div class="scorecard-modal-body" style="padding:16px 20px;">
          <p style="margin:0 0 12px; color:var(--text-secondary);">Upload your CSV file, or import the sample measurables below.</p>
          <table class="scorecard-import-table">
            <thead><tr><th>Team</th><th>Title</th><th>Type and goal</th></tr></thead>
            <tbody>
              ${importSamples.map(item => `<tr>
                <td>${escapeHtml(item.team)}</td>
                <td>${escapeHtml(item.title)}</td>
                <td>${escapeHtml(item.type)} · ${escapeHtml(item.operator)} ${escapeHtml(item.target)}</td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>

        <div class="scorecard-modal-footer" style="display:flex; justify-content:space-between; align-items:center;">
          <div>
            <input type="file" id="scorecard-csv-file-input" accept=".csv" style="display:none;" onchange="window.handleScorecardCSVUpload(event)">
            <button class="btn-subtle" onclick="document.getElementById('scorecard-csv-file-input').click()" style="color:#38bdf8; font-size:12px; display:inline-flex; align-items:center; gap:6px; background:rgba(56,189,248,0.1); border:1px solid rgba(56,189,248,0.25); padding:6px 12px; border-radius:6px; cursor:pointer;">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
              Upload Custom .CSV
            </button>
          </div>
          <button class="btn-scorecard-add" onclick="window.confirmImportCSVPreview()">
            Import Sample CSV
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(modalBackdrop);
  };

  window.handleScorecardCSVUpload = async function (event) {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
      if (lines.length <= 1) {
        if (window.showToast) window.showToast('CSV file is empty or missing data rows', 'warning');
        return;
      }

      const headers = lines[0].split(',').map(h => h.replace(/^["']|["']$/g, '').trim());
      const dateHeaders = headers.slice(4);

      const rows = [];
      for (let i = 1; i < lines.length; i++) {
        const line = lines[i];
        const match = line.match(/(".*?"|[^",\s]+)(?=\s*,|\s*$)/g);
        const parts = match ? match.map(m => m.replace(/^["']|["']$/g, '').trim()) : line.split(',').map(c => c.trim());
        if (!parts[0]) continue;

        const title = parts[0];
        const type = parts[1] || 'number';
        const goalStr = parts[2] || '>= 100';
        const ownerName = parts[3] || 'Vlad';

        let op = '>=';
        let target = 100;
        if (goalStr.includes('>=')) { op = '>='; target = parseFloat(goalStr.replace('>=', '').trim()) || 100; }
        else if (goalStr.includes('<=')) { op = '<='; target = parseFloat(goalStr.replace('<=', '').trim()) || 100; }
        else if (goalStr.includes('>')) { op = '>'; target = parseFloat(goalStr.replace('>', '').trim()) || 100; }
        else if (goalStr.includes('<')) { op = '<'; target = parseFloat(goalStr.replace('<', '').trim()) || 100; }
        else if (goalStr.includes('=')) { op = '='; target = parseFloat(goalStr.replace('=', '').trim()) || 100; }
        else { target = parseFloat(goalStr) || 100; }

        const entries = {};
        dateHeaders.forEach((dateKey, idx) => {
          const val = parts[4 + idx];
          if (val !== undefined && val !== '') {
            const num = parseFloat(val);
            entries[dateKey] = isNaN(num) ? val : num;
          }
        });

        rows.push({
          title,
          type,
          operator: op,
          target,
          team: scorecardState.teamName || 'Leadership team',
          owner: { name: ownerName },
          entries
        });
      }

      const wsId = getWorkspaceId();
      const teamId = scorecardState.teamId || 'leadership';
      const res = await fetch(`/api/workspaces/${wsId}/scorecards/import-csv`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ teamId, rows })
      });

      if (res.ok) {
        const payload = await res.json();
        if (payload.scorecard) {
          scorecardState.measurables = payload.scorecard.measurables;
        }
        document.getElementById('scorecard-import-modal-backdrop')?.remove();
        if (typeof window.restoreFocusTrigger === 'function') window.restoreFocusTrigger();
        renderScorecardUI();
        if (window.showToast) window.showToast(`Imported ${rows.length} measurables from CSV!`, 'success');
      } else {
        throw new Error(`HTTP ${res.status}`);
      }
    } catch (err) {
      console.error('Failed to parse and import CSV:', err);
      if (window.showToast) window.showToast('Failed to import CSV file. Please check format.', 'error');
    } finally {
      event.target.value = '';
    }
  };

  window.confirmImportCSVPreview = async function () {
    const newItems = structuredClone(importSamples);

    const wsId = getWorkspaceId();
    const teamId = scorecardState.teamId || 'leadership';

    try {
      const res = await fetch(`/api/workspaces/${wsId}/scorecards/import-csv`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ teamId, rows: newItems })
      });
      if (res.ok) {
        const payload = await res.json();
        if (payload.scorecard) {
          scorecardState.measurables = payload.scorecard.measurables;
        }
      } else {
        newItems.forEach(item => {
          scorecardState.measurables.push({
            ...item,
            owner: { id: 'usr_claire', name: 'Claire J', avatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=64&h=64&fit=crop&crop=faces' },
            activeInChart: true
          });
        });
        scheduleAutosave();
      }
    } catch (e) {
      newItems.forEach(item => {
        scorecardState.measurables.push({
          ...item,
          owner: { id: 'usr_claire', name: 'Claire J', avatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=64&h=64&fit=crop&crop=faces' },
          activeInChart: true
        });
      });
      scheduleAutosave();
    }

    document.getElementById('scorecard-import-modal-backdrop')?.remove();
    if (typeof window.restoreFocusTrigger === 'function') window.restoreFocusTrigger();
    renderScorecardUI();

    if (window.showToast) {
      window.showToast('Imported CSV measurables successfully', 'success');
    }
  };

  window.exportScorecardCSV = function () {
    const weeks = scorecardState.weeks || DEFAULT_WEEKS;
    const headers = ['Title', 'Type', 'Goal', 'Owner', ...weeks.map(w => `${w.month} ${w.days}`)];

    const rows = (scorecardState.measurables || []).map(m => {
      const goal = `${m.operator} ${m.target}`;
      const owner = m.owner?.name || '';
      const weekVals = weeks.map(w => {
        const val = m.entries?.[w.date];
        return val !== undefined && val !== null ? val : '';
      });
      return [m.title, m.type, goal, owner, ...weekVals];
    });

    const csvContent = [
      headers.join(','),
      ...rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `scorecard-${scorecardState.teamId}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Global exposure
  window.loadScorecardData = loadScorecardData;

  document.addEventListener('DOMContentLoaded', () => {
    if (window.activeView === 'scorecard') {
      loadScorecardData();
    }
  });

})();
