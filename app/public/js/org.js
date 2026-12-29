/**
 * PMTool - Org-Engine & EOS Accountability Chart Frontend Controller
 * 
 * Implements the Success.co architecture and Gino Wickman's Traction methodology:
 * 1. Leadership Hierarchy (Visionary -> Integrator -> Functional Heads)
 * 2. Seat Cards with Holder, Avatars, Up to 5 Roles, and GWC Status
 * 3. Multi-Chart Governance (Primary vs Drafts, Clone, Publish)
 * 4. Infinite Pan, Smooth Zoom, Instant Search, Expand/Collapse, and SVG Export
 */

(function () {
  let currentWorkspaceId = 'ws_main';
  let charts = [];
  let currentChart = null;
  let seats = [];
  let layout = null;
  let collapsedSeatIds = new Set();
  let selectedDepartment = 'all';
  let searchQuery = '';
  let viewportObserver = null;

  // Canvas pan & zoom state
  let scale = 1.0;
  let panX = 120;
  let panY = 80;
  let isPanning = false;
  let startMouseX = 0;
  let startMouseY = 0;
  let startPanX = 0;
  let startPanY = 0;

  // Workspace members cache for assignee selector
  let workspaceMembers = [
    { id: 'usr_founder_vollko', name: 'Vlad', avatar: 'https://avatar.vercel.sh/founder%40vollko.example' },
    { id: 'usr_cofounder_vollko', name: 'Alice', avatar: 'https://avatar.vercel.sh/cofounder%40vollko.example' },
    { id: 'usr_founder_demo', name: 'Vlad', avatar: 'https://avatar.vercel.sh/founder%40example.com' },
    { id: 'usr_cofounder_demo', name: 'Alice', avatar: 'https://avatar.vercel.sh/cofounder%40example.com' },
  ];

  /**
   * Loads all charts and primary chart for workspace
   */
  async function loadOrgData(wsIdParam) {
    const wsId = wsIdParam || window.activeWorkspaceId || window.currentWorkspaceId || 'ws_main';
    currentWorkspaceId = wsId;
    const panel = document.getElementById('panel-org');
    try {
      const res = await fetch(`/api/workspaces/${currentWorkspaceId}/org/charts`);
      if (res.ok) {
        const data = await res.json();
        charts = data.charts || [];
      } else {
        throw new Error(`HTTP ${res.status}: Failed to load charts`);
      }

      // Load primary or currently selected chart
      const chartToLoad = currentChart
        ? currentChart.id
        : charts.find((c) => c.is_primary === 1 || c.isPrimary === 1)?.id || 'primary';

      await loadChart(chartToLoad);
    } catch (err) {
      console.error('Failed to load org chart data:', err);
      if (panel && (!seats || seats.length === 0)) {
        if (typeof window.renderErrorState === 'function') {
          window.renderErrorState(panel, {
            error: err,
            message: 'Failed to load Accountability Chart data from server.',
            onRetry: () => loadOrgData(wsIdParam)
          });
        }
      }
    }
  }

  /**
   * Loads specific chart details and layout
   */
  async function loadChart(chartId) {
    try {
      const url =
        chartId === 'primary'
          ? `/api/workspaces/${currentWorkspaceId}/org/charts/primary`
          : `/api/workspaces/${currentWorkspaceId}/org/charts/${chartId}`;

      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        currentChart = data.chart;
        seats = data.seats || [];
        layout = data.layout;
        renderOrgUI();
      } else {
        throw new Error(`HTTP ${res.status}: Failed to load chart details`);
      }
    } catch (err) {
      console.error('Failed to load chart:', err);
      const panel = document.getElementById('panel-org');
      if (panel && (!seats || seats.length === 0)) {
        if (typeof window.renderErrorState === 'function') {
          window.renderErrorState(panel, {
            error: err,
            message: 'Failed to load Accountability Chart layout from server.',
            onRetry: () => loadChart(chartId)
          });
        }
      }
    }
  }

  /**
   * Renders the complete Org-Engine view panel
   */
  function renderOrgUI() {
    const container = document.getElementById('panel-org');
    if (!container) return;

    const isDraft = currentChart && currentChart.is_primary !== 1 && currentChart.isPrimary !== 1;

    container.innerHTML = `
      <!-- 1. Top Toolbar -->
      <header class="org-toolbar">
        <div class="org-toolbar-left">
          <div class="org-title-badge">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polygon points="12 2 2 7 12 12 22 7 12 2"></polygon>
              <polyline points="2 17 12 22 22 17"></polyline>
              <polyline points="2 12 12 17 22 12"></polyline>
            </svg>
            <span>Accountability Chart</span>
          </div>

          <!-- Chart Selector Dropdown -->
          <div class="org-chart-select-wrapper">
            <select class="org-select" id="org-chart-select" aria-label="Accountability chart">
              ${charts
                .map(
                  (c) => `
                <option value="${c.id}" ${currentChart && currentChart.id === c.id ? 'selected' : ''}>
                  ${c.is_primary || c.isPrimary ? '★ ' : '✎ '} ${escapeHtml(c.title || c.name || 'Chart')}
                </option>
              `
                )
                .join('')}
            </select>
          </div>

          ${
            isDraft
              ? `
            <span class="org-draft-pill">
              <span>Draft Mode</span>
            </span>
            <button class="org-btn org-btn-success" id="org-publish-btn" title="Promote this draft to Primary chart">
              Publish to Primary
            </button>
          `
              : `
            <span class="org-draft-pill" style="background: rgba(16, 185, 129, 0.15); color: #34d399; border-color: rgba(16, 185, 129, 0.3);">
              Primary Chart
            </span>
          `
          }

          <!-- Department Filter -->
          <select class="org-select" id="org-dept-filter" aria-label="Filter chart by department" style="margin-left: 8px;">
            <option value="all" ${selectedDepartment === 'all' ? 'selected' : ''}>All Departments</option>
            <option value="Leadership" ${selectedDepartment === 'Leadership' ? 'selected' : ''}>Leadership</option>
            <option value="Sales & Marketing" ${selectedDepartment === 'Sales & Marketing' ? 'selected' : ''}>Sales & Marketing</option>
            <option value="Operations" ${selectedDepartment === 'Operations' ? 'selected' : ''}>Operations</option>
            <option value="Finance & Admin" ${selectedDepartment === 'Finance & Admin' ? 'selected' : ''}>Finance & Admin</option>
            <option value="Client Delivery" ${selectedDepartment === 'Client Delivery' ? 'selected' : ''}>Client Delivery</option>
          </select>
        </div>

        <div class="org-toolbar-right">
          <!-- Instant Search -->
          <div class="org-search-box">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#9ca3af" stroke-width="2">
              <circle cx="11" cy="11" r="8"></circle>
              <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
            </svg>
            <input type="text" class="org-search-input" id="org-search-input" aria-label="Search seats, people and roles" placeholder="Search seats, holders, roles..." value="${escapeHtml(searchQuery)}" />
          </div>

          <!-- Actions -->
          <button class="org-btn org-btn-primary" id="org-add-seat-btn" title="Create a new leadership or functional seat">
            + Add Seat
          </button>
          <button class="org-btn org-btn-secondary" id="org-add-chart-btn" title="Create a new accountability chart or draft scenario">
            + Add Chart
          </button>
          <button class="org-btn org-btn-secondary" id="org-duplicate-btn" title="Create a sandbox draft from this chart">
            Duplicate Draft
          </button>
          <button class="org-btn org-btn-secondary" id="org-export-svg-btn" title="Export as standalone SVG">
            Export SVG
          </button>
        </div>
      </header>

      <!-- 2. Interactive Canvas Viewport -->
      <main class="org-canvas-viewport" id="org-viewport">
        <div class="org-canvas-container" id="org-container" style="transform: translate(${panX}px, ${panY}px) scale(${scale});">
          <!-- Layer 0: SVG Connectors -->
          <svg class="org-connectors-layer" id="org-connectors-svg"></svg>

          <!-- Layer 1: Seat Cards -->
          <div class="org-cards-layer" id="org-cards-layer"></div>
        </div>

        <!-- 3. Bottom-Right HUD Zoom Controls -->
        <div class="org-hud-controls">
          <button class="org-hud-btn" id="org-zoom-out" title="Zoom Out (-)">−</button>
          <span class="org-hud-zoom-label" id="org-zoom-label">${Math.round(scale * 100)}%</span>
          <button class="org-hud-btn" id="org-zoom-in" title="Zoom In (+)">+</button>
          <button class="org-hud-btn" id="org-zoom-reset" title="Reset Zoom (100%)">1:1</button>
          <button class="org-hud-btn" id="org-zoom-fit" title="Fit to Screen">Fit</button>
        </div>
      </main>

      <!-- Slide-Over Drawer Container (Dynamic) -->
      <div id="org-drawer-container"></div>
    `;

    renderCanvasContent();
    bindEvents();
  }

  /**
   * Renders connectors and seat cards within the transformed canvas container
   */
  function renderCanvasContent() {
    const connectorsSvg = document.getElementById('org-connectors-svg');
    const cardsLayer = document.getElementById('org-cards-layer');
    if (!connectorsSvg || !cardsLayer) return;

    if (!layout || !layout.nodes || layout.nodes.length === 0) {
      connectorsSvg.innerHTML = '';
      if (typeof window.renderEmptyState === 'function') {
        const temp = document.createElement('div');
        window.renderEmptyState(temp, {
          title: 'No Seats in this Chart',
          description: 'Establish your EOS leadership hierarchy by creating your Visionary or Root Leadership Seat.',
          actionText: '+ Add Seat',
          onAction: () => window.openAddSeatModal(),
          icon: 'tree'
        });
        const card = temp.firstElementChild;
        if (card) {
          card.style.position = 'absolute';
          card.style.top = '80px';
          card.style.left = '80px';
          card.style.maxWidth = '440px';
          cardsLayer.innerHTML = '';
          cardsLayer.appendChild(card);
          return;
        }
      }
      cardsLayer.innerHTML = `
        <div style="position:absolute; top:80px; left:80px; background:var(--bg-surface, #15181b); border:1px dashed var(--border-default, #282e35); border-radius:12px; padding:32px; text-align:center; max-width:440px; box-shadow:0 8px 24px rgba(0,0,0,0.3);">
          <h3 style="font-size:16px; font-weight:700; color:var(--text-primary, #fff); margin:0 0 6px 0;">No Seats in this Chart</h3>
          <p style="font-size:12.5px; color:var(--text-muted, #9ca3af); line-height:1.5; margin:0 0 16px 0;">
            Establish your EOS leadership hierarchy by creating your Visionary or Root Leadership Seat.
          </p>
          <button class="org-btn org-btn-primary" onclick="window.openAddSeatModal()">+ Add Seat</button>
        </div>
      `;
      return;
    }

    // Filter seats based on department or collapsed subtrees
    const visibleSeatIds = getVisibleSeatIds();
    const visibleNodes = layout.nodes.filter((n) => visibleSeatIds.has(n.id));
    const seatMap = new Map(seats.map((s) => [s.id, s]));

    // Render Connectors
    let svgHtml = '';
    for (const conn of layout.connectors || []) {
      if (visibleSeatIds.has(conn.fromId) && visibleSeatIds.has(conn.toId)) {
        if (!conn.points || conn.points.length < 2) continue;
        const pathData = conn.points
          .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`)
          .join(' ');
        svgHtml += `<path class="org-connector-path" d="${pathData}" id="conn-${conn.fromId}-${conn.toId}" />`;
      }
    }
    connectorsSvg.innerHTML = svgHtml;

    // Render Cards
    let cardsHtml = '';
    let matchCount = 0;
    for (const node of visibleNodes) {
      const seat = seatMap.get(node.id);
      if (!seat) continue;

      const isVisionary = (seat.seatType || seat.seat_type) === 'visionary';
      const isIntegrator = (seat.seatType || seat.seat_type) === 'integrator';
      const isFunctional = (seat.seatType || seat.seat_type) === 'functional';
      const isVacant = seat.is_vacant || seat.isVacant || (!seat.assignee_id && !seat.assigneeId);

      const typeClass = isVisionary
        ? 'visionary-card'
        : isIntegrator
        ? 'integrator-card'
        : isFunctional
        ? 'functional-card'
        : '';

      const vacantClass = isVacant ? 'vacant-seat' : '';

      // Direct reports count
      const directReports = seats.filter(
        (s) => (s.parent_seat_id || s.parentSeatId) === seat.id
      );
      const isCollapsed = collapsedSeatIds.has(seat.id);

      // Search match
      const query = searchQuery.trim().toLowerCase();
      let isMatch = false;
      let isDimmed = false;
      if (query) {
        const titleMatch = (seat.title || '').toLowerCase().includes(query);
        const nameMatch = (seat.assignee_name || seat.assigneeName || '').toLowerCase().includes(query);
        const rolesMatch = (seat.roles || []).some((r) => r.toLowerCase().includes(query));
        isMatch = titleMatch || nameMatch || rolesMatch;
        isDimmed = !isMatch;
      }
      if (isMatch) matchCount++;

      const matchClass = isMatch ? 'search-match' : isDimmed ? 'dimmed' : '';

      let roles = [];
      if (Array.isArray(seat.roles)) roles = seat.roles;
      else if (typeof seat.roles === 'string') {
        try {
          roles = JSON.parse(seat.roles);
        } catch {}
      }

      const rolesListHtml = roles
        .slice(0, 5)
        .map(
          (r) => `
        <li class="org-role-item">
          <span class="org-role-bullet">•</span>
          <span>${escapeHtml(r)}</span>
        </li>
      `
        )
        .join('');

      const assigneeName = seat.assignee_name || seat.assigneeName || (isVacant ? 'Open Seat' : 'Unassigned');
      const initials = getInitials(assigneeName);

      cardsHtml += `
        <div class="org-seat-card ${typeClass} ${vacantClass} ${matchClass}"
             id="card-${seat.id}"
             data-seat-id="${seat.id}"
             style="transform: translate3d(${node.x}px, ${node.y}px, 0); width: ${node.width}px; height: ${node.height}px;">
          
          <!-- Card Header -->
          <div class="org-card-header">
            <span class="org-dept-pill">${escapeHtml(seat.department || 'General')}</span>
            <div class="org-card-actions">
              <button class="org-card-btn edit-seat-btn" data-id="${seat.id}" title="Edit Seat">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M12 20h9"></path>
                  <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path>
                </svg>
              </button>
            </div>
          </div>

          <!-- Seat Title -->
          <h4 class="org-seat-title">${escapeHtml(seat.title)}</h4>

          <!-- Assignee Row -->
          <div class="org-assignee-row">
            ${
              isVacant
                ? `<span class="org-vacant-badge">Open Seat</span>`
                : `
              <div class="org-avatar">
                ${
                  seat.assignee_avatar || seat.assigneeAvatar
                    ? `<img src="${seat.assignee_avatar || seat.assigneeAvatar}" alt="${escapeHtml(assigneeName)}" />`
                    : initials
                }
              </div>
              <span class="org-assignee-name">${escapeHtml(assigneeName)}</span>
            `
            }
          </div>

          <!-- 5 Roles List -->
          <ul class="org-roles-list">
            ${rolesListHtml}
          </ul>

          <!-- Card Footer (GWC status) -->
          <div class="org-card-footer">
            <span class="org-gwc-badge ${seat.gwc_status === 'meets_bar' ? 'meets' : ''}">
              GWC: ${seat.gwc_status === 'meets_bar' ? 'YYY (Meets)' : 'Pending'}
            </span>
          </div>

          <!-- Expand / Collapse Badge for Children -->
          ${
            directReports.length > 0
              ? `
            <div class="org-children-badge toggle-collapse-btn" data-id="${seat.id}" title="${isCollapsed ? 'Expand reports' : 'Collapse reports'}">
              ${isCollapsed ? `+${directReports.length}` : `−${directReports.length}`}
            </div>
          `
              : ''
          }

          <!-- Floating Hover Add Report Button -->
          <div class="org-add-report-btn add-report-btn" data-parent-id="${seat.id}" title="Add Direct Report to ${escapeHtml(seat.title)}">
            +
          </div>
        </div>
      `;
    }

    const trimmedQuery = searchQuery.trim();
    if (trimmedQuery && matchCount === 0) {
      if (typeof window.renderEmptyState === 'function') {
        const temp = document.createElement('div');
        window.renderEmptyState(temp, {
          title: `No seats match "${escapeHtml(trimmedQuery)}"`,
          description: 'Try adjusting your search terms or clear the filter to view all accountability seats.',
          actionText: 'Clear Search',
          onAction: () => {
            searchQuery = '';
            const inp = document.getElementById('org-search-input');
            if (inp) inp.value = '';
            renderCanvasContent();
          },
          icon: 'users'
        });
        const card = temp.firstElementChild;
        if (card) {
          card.style.position = 'absolute';
          card.style.top = '80px';
          card.style.left = '80px';
          card.style.maxWidth = '440px';
          cardsLayer.innerHTML = '';
          cardsLayer.appendChild(card);
          return;
        }
      }
    }

    cardsLayer.innerHTML = cardsHtml;
  }

  /**
   * Computes visible seat IDs taking into account collapsed subtrees and department filter
   */
  function getVisibleSeatIds() {
    const visible = new Set();
    const childrenMap = new Map();

    for (const s of seats) {
      const parentId = s.parent_seat_id || s.parentSeatId;
      if (parentId) {
        if (!childrenMap.has(parentId)) childrenMap.set(parentId, []);
        childrenMap.get(parentId).push(s.id);
      }
    }

    // Traverse from roots down, skipping collapsed branches
    function traverse(seatId) {
      visible.add(seatId);
      if (collapsedSeatIds.has(seatId)) return;
      const children = childrenMap.get(seatId) || [];
      for (const childId of children) {
        traverse(childId);
      }
    }

    const roots = seats.filter((s) => !s.parent_seat_id && !s.parentSeatId);
    for (const r of roots) {
      traverse(r.id);
    }

    // If department filter active, filter visible set
    if (selectedDepartment !== 'all') {
      const deptFiltered = new Set();
      for (const s of seats) {
        if (s.department === selectedDepartment || (selectedDepartment === 'Leadership' && (s.seatType === 'visionary' || s.seatType === 'integrator'))) {
          deptFiltered.add(s.id);
        }
      }
      return new Set([...visible].filter((id) => deptFiltered.has(id)));
    }

    return visible;
  }

  /**
   * Event Listeners & Interactive Handlers
   */
  function bindEvents() {
    const viewport = document.getElementById('org-viewport');
    const container = document.getElementById('org-container');
    if (!viewport || !container) return;
    viewportObserver?.disconnect();
    viewportObserver = new ResizeObserver(() => {
      if (viewport.clientWidth > 0 && viewport.clientWidth < 600) fitToScreen();
    });
    viewportObserver.observe(viewport);

    // Move the chart with a mouse, pen or touch.
    viewport.onpointerdown = (e) => {
      if (!e.isPrimary || e.button !== 0) return;
      if (e.target.closest('.org-seat-card') || e.target.closest('.org-hud-controls')) return;
      viewport.setPointerCapture(e.pointerId);
      isPanning = true;
      viewport.classList.add('panning');
      startMouseX = e.clientX;
      startMouseY = e.clientY;
      startPanX = panX;
      startPanY = panY;

      const onMouseMove = (ev) => {
        if (!isPanning) return;
        const dx = ev.clientX - startMouseX;
        const dy = ev.clientY - startMouseY;
        panX = startPanX + dx;
        panY = startPanY + dy;
        container.style.transform = `translate(${panX}px, ${panY}px) scale(${scale})`;
      };

      const onMouseUp = () => {
        if (isPanning) {
          isPanning = false;
          viewport.classList.remove('panning');
          window.removeEventListener('pointermove', onMouseMove);
          window.removeEventListener('pointerup', onMouseUp);
          window.removeEventListener('pointercancel', onMouseUp);
        }
      };

      window.addEventListener('pointermove', onMouseMove);
      window.addEventListener('pointerup', onMouseUp);
      window.addEventListener('pointercancel', onMouseUp);
    };

    // Zoom (wheel centered at cursor)
    viewport.onwheel = (e) => {
      e.preventDefault();
      const zoomFactor = e.deltaY < 0 ? 1.1 : 0.9;
      const newScale = Math.min(Math.max(scale * zoomFactor, 0.2), 2.5);

      const rect = viewport.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;

      panX = mouseX - (mouseX - panX) * (newScale / scale);
      panY = mouseY - (mouseY - panY) * (newScale / scale);
      scale = newScale;

      container.style.transform = `translate(${panX}px, ${panY}px) scale(${scale})`;
      updateZoomLabel();
    };

    // HUD Zoom Buttons
    document.getElementById('org-zoom-in')?.addEventListener('click', () => {
      scale = Math.min(scale * 1.2, 2.5);
      container.style.transform = `translate(${panX}px, ${panY}px) scale(${scale})`;
      updateZoomLabel();
    });

    document.getElementById('org-zoom-out')?.addEventListener('click', () => {
      scale = Math.max(scale / 1.2, 0.2);
      container.style.transform = `translate(${panX}px, ${panY}px) scale(${scale})`;
      updateZoomLabel();
    });

    document.getElementById('org-zoom-reset')?.addEventListener('click', () => {
      scale = 1.0;
      container.style.transform = `translate(${panX}px, ${panY}px) scale(${scale})`;
      updateZoomLabel();
    });

    document.getElementById('org-zoom-fit')?.addEventListener('click', () => {
      fitToScreen();
    });

    // Chart Switcher
    document.getElementById('org-chart-select')?.addEventListener('change', (e) => {
      loadChart(e.target.value);
    });

    // Department Filter
    document.getElementById('org-dept-filter')?.addEventListener('change', (e) => {
      selectedDepartment = e.target.value;
      renderCanvasContent();
    });

    // Instant Search
    document.getElementById('org-search-input')?.addEventListener('input', (e) => {
      searchQuery = e.target.value;
      renderCanvasContent();
    });

    // Publish to Primary
    document.getElementById('org-publish-btn')?.addEventListener('click', async () => {
      if (!currentChart) return;
      const doPublish = async () => {
        try {
          const res = await fetch(`/api/workspaces/${currentWorkspaceId}/org/charts/${currentChart.id}/publish`, {
            method: 'POST',
          });
          if (res.ok) {
            await loadOrgData(currentWorkspaceId);
            if (typeof window.showToast === 'function') {
              window.showToast(`Chart "${currentChart.title}" promoted to Primary`, 'success');
            }
          }
        } catch (err) {
          if (typeof window.showToast === 'function') {
            window.showToast('Failed to publish chart', 'error');
          }
        }
      };

      if (typeof window.showCustomConfirm === 'function') {
        window.showCustomConfirm({
          title: 'Promote to Primary Chart',
          desc: `Promote "${currentChart.title}" to be the official Primary Accountability Chart for the entire organization?`,
          confirmText: 'Promote to Primary',
          onConfirm: doPublish,
        });
      } else if (confirm(`Promote "${currentChart.title}" to Primary Accountability Chart?`)) {
        doPublish();
      }
    });

    // Duplicate Draft
    document.getElementById('org-duplicate-btn')?.addEventListener('click', async () => {
      if (!currentChart) return;
      const defaultTitle = `${currentChart.title || 'Accountability Chart'} (Scenario Draft)`;

      const doDuplicate = async (newTitle) => {
        if (!newTitle) return;
        try {
          const res = await fetch(`/api/workspaces/${currentWorkspaceId}/org/charts/${currentChart.id}/duplicate`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ newChartName: newTitle }),
          });
          if (res.ok) {
            const data = await res.json();
            await loadOrgData(currentWorkspaceId);
            if (data.chart) await loadChart(data.chart.id);
            if (typeof window.showToast === 'function') {
              window.showToast(`Created draft scenario "${newTitle}"`, 'success');
            }
          }
        } catch (err) {
          if (typeof window.showToast === 'function') {
            window.showToast('Failed to duplicate chart', 'error');
          }
        }
      };

      if (typeof window.showCustomPrompt === 'function') {
        window.showCustomPrompt({
          title: 'Duplicate Accountability Chart',
          desc: 'Create an isolated sandbox draft scenario to model organizational restructuring.',
          value: defaultTitle,
          confirmText: 'Duplicate Draft',
          onConfirm: doDuplicate,
        });
      } else {
        const newTitle = prompt('Enter title for new draft scenario:', defaultTitle);
        doDuplicate(newTitle);
      }
    });

    // Add Chart Button
    document.getElementById('org-add-chart-btn')?.addEventListener('click', () => {
      openAddChartModal();
    });

    // Export SVG
    document.getElementById('org-export-svg-btn')?.addEventListener('click', () => {
      if (!currentChart) return;
      const url = `/api/workspaces/${currentWorkspaceId}/org/charts/${currentChart.id}/export/svg`;
      const a = document.createElement('a');
      a.href = url;
      a.download = `accountability-chart-${currentChart.id}.svg`;
      a.target = '_blank';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      if (typeof window.showToast === 'function') {
        window.showToast('Exported Accountability Chart SVG', 'success');
      }
    });

    // Add Seat Button
    document.getElementById('org-add-seat-btn')?.addEventListener('click', () => {
      openSeatDrawer(null);
    });

    // Delegate Card Clicks (Edit Seat, Toggle Collapse, Add Direct Report)
    viewport.addEventListener('click', (e) => {
      const editBtn = e.target.closest('.edit-seat-btn');
      if (editBtn) {
        e.stopPropagation();
        const seatId = editBtn.dataset.id;
        const seat = seats.find((s) => s.id === seatId);
        if (seat) openSeatDrawer(seat);
        return;
      }

      const collapseBtn = e.target.closest('.toggle-collapse-btn');
      if (collapseBtn) {
        e.stopPropagation();
        const seatId = collapseBtn.dataset.id;
        if (collapsedSeatIds.has(seatId)) collapsedSeatIds.delete(seatId);
        else collapsedSeatIds.add(seatId);
        renderCanvasContent();
        return;
      }

      const addReportBtn = e.target.closest('.add-report-btn');
      if (addReportBtn) {
        e.stopPropagation();
        const parentId = addReportBtn.dataset.parentId;
        openSeatDrawer(null, parentId);
        return;
      }

      const card = e.target.closest('.org-seat-card');
      if (card) {
        const seatId = card.dataset.seatId;
        const seat = seats.find((s) => s.id === seatId);
        if (seat) openSeatDrawer(seat);
      }
    });
  }

  function updateZoomLabel() {
    const label = document.getElementById('org-zoom-label');
    if (label) label.innerText = `${Math.round(scale * 100)}%`;
  }

  function fitToScreen() {
    if (!layout || layout.nodes.length === 0) return;
    const viewport = document.getElementById('org-viewport');
    const container = document.getElementById('org-container');
    if (!viewport || !container) return;

    const vpWidth = viewport.clientWidth || 1000;
    const vpHeight = viewport.clientHeight || 700;

    const margin = vpWidth < 600 ? 24 : 80;
    const fitScaleX = (vpWidth - margin * 2) / layout.totalWidth;
    const fitScaleY = (vpHeight - margin * 2) / layout.totalHeight;
    scale = Math.min(Math.max(Math.min(fitScaleX, fitScaleY), 0.1), 1.2);

    panX = Math.round((vpWidth - layout.totalWidth * scale) / 2);
    panY = Math.round((vpHeight - layout.totalHeight * scale) / 2);

    container.style.transform = `translate(${panX}px, ${panY}px) scale(${scale})`;
    updateZoomLabel();
  }

  /**
   * Opens the slide-over drawer for creating or editing a seat
   */
  function openSeatDrawer(seat, defaultParentId = null) {
    if (typeof window.saveFocusTrigger === 'function') window.saveFocusTrigger();
    const drawerContainer = document.getElementById('org-drawer-container');
    if (!drawerContainer) return;

    const isEdit = !!seat;
    const parentId = seat ? seat.parent_seat_id || seat.parentSeatId : defaultParentId;

    let roles = [];
    if (seat) {
      if (Array.isArray(seat.roles)) roles = [...seat.roles];
      else if (typeof seat.roles === 'string') {
        try {
          roles = JSON.parse(seat.roles);
        } catch {}
      }
    }
    while (roles.length < 5) roles.push('');

    drawerContainer.innerHTML = `
      <div class="modal-overlay org-drawer-overlay active" id="org-drawer-overlay" role="dialog" aria-modal="true" aria-label="${isEdit ? 'Edit Accountability Seat' : 'Add New Seat'}">
        <div class="org-drawer" id="org-drawer">
          <div class="org-drawer-header">
            <h3 class="org-drawer-title">${isEdit ? 'Edit Accountability Seat' : 'Add New Seat'}</h3>
            <button class="org-drawer-close" id="org-drawer-close" aria-label="Close seat details">&times;</button>
          </div>

          <form id="org-seat-form" class="org-drawer-body">
            <div class="org-form-group">
              <label for="seat-title-input" class="org-form-label">Seat Title</label>
              <input type="text" class="org-form-input" id="seat-title-input" required value="${escapeHtml(seat?.title || '')}" placeholder="e.g. VP of Operations" />
            </div>

            <div class="org-form-group">
              <label for="seat-dept-input" class="org-form-label">Department</label>
              <select class="org-form-select" id="seat-dept-input">
                <option value="Leadership" ${seat?.department === 'Leadership' ? 'selected' : ''}>Leadership</option>
                <option value="Sales & Marketing" ${seat?.department === 'Sales & Marketing' ? 'selected' : ''}>Sales & Marketing</option>
                <option value="Operations" ${seat?.department === 'Operations' ? 'selected' : ''}>Operations</option>
                <option value="Finance & Admin" ${seat?.department === 'Finance & Admin' ? 'selected' : ''}>Finance & Admin</option>
                <option value="Client Delivery" ${seat?.department === 'Client Delivery' ? 'selected' : ''}>Client Delivery</option>
              </select>
            </div>

            <div class="org-form-group">
              <label for="seat-parent-input" class="org-form-label">Reports To (Parent Seat)</label>
              <select class="org-form-select" id="seat-parent-input">
                <option value="">None (Top Root Seat)</option>
                ${seats
                  .filter((s) => !seat || s.id !== seat.id)
                  .map(
                    (s) => `
                  <option value="${s.id}" ${parentId === s.id ? 'selected' : ''}>
                    ${escapeHtml(s.title)} (${escapeHtml(s.department)})
                  </option>
                `
                  )
                  .join('')}
              </select>
            </div>

            <div class="org-form-group">
              <label for="seat-assignee-input" class="org-form-label">Seat Holder (Assignee)</label>
              <select class="org-form-select" id="seat-assignee-input">
                <option value="">Vacant Seat (Open)</option>
                ${((window.teamMembers && window.teamMembers.length > 0) ? window.teamMembers : workspaceMembers)
                  .map(
                    (m) => `
                  <option value="${m.id}" ${(seat?.assignee_id || seat?.assigneeId) === m.id ? 'selected' : ''}>
                    ${escapeHtml(m.name)}
                  </option>
                `
                  )
                  .join('')}
              </select>
            </div>

            <div class="org-form-group">
              <label class="org-form-label">5 Core Roles / Responsibilities</label>
              <div class="org-roles-inputs">
                ${roles
                  .slice(0, 5)
                  .map(
                    (r, idx) => `
                  <div class="org-role-row">
                    <span style="font-size: 11px; color: #9ca3af; width: 14px;">${idx + 1}.</span>
                    <input type="text" class="org-form-input role-input" aria-label="Core responsibility ${idx + 1}" value="${escapeHtml(r)}" placeholder="Role accountability ${idx + 1}" style="flex:1;" />
                  </div>
                `
                  )
                  .join('')}
              </div>
            </div>
          </form>

          <div class="org-drawer-footer">
            ${
              isEdit
                ? `
              <button type="button" class="org-btn" style="background: rgba(239, 68, 68, 0.15); color: #f87171; border: 1px solid rgba(239, 68, 68, 0.3);" id="org-delete-seat-btn">
                Delete Seat
              </button>
            `
                : '<div></div>'
            }
            <div style="display:flex; gap: 8px;">
              <button type="button" class="org-btn org-btn-secondary" id="org-drawer-cancel">Cancel</button>
              <button type="button" class="org-btn org-btn-primary" id="org-drawer-save">Save Seat</button>
            </div>
          </div>
        </div>
      </div>
    `;

    // Bind drawer events
    const closeDrawer = () => {
      drawerContainer.innerHTML = '';
      if (typeof window.restoreFocusTrigger === 'function') {
        window.restoreFocusTrigger();
      }
    };

    document.getElementById('org-drawer-overlay').onclick = (e) => {
      if (e.target.id === 'org-drawer-overlay') closeDrawer();
    };
    document.getElementById('org-drawer-close').onclick = closeDrawer;
    document.getElementById('org-drawer-cancel').onclick = closeDrawer;

    // Save Seat
    document.getElementById('org-drawer-save').onclick = async () => {
      const title = document.getElementById('seat-title-input').value.trim();
      if (!title) {
        alert('Seat title is required');
        return;
      }
      const department = document.getElementById('seat-dept-input').value;
      const parentSeatId = document.getElementById('seat-parent-input').value || null;
      const assigneeId = document.getElementById('seat-assignee-input').value || null;
      const allMembers = (window.teamMembers && window.teamMembers.length > 0) ? window.teamMembers : workspaceMembers;
      const assigneeMember = allMembers.find((m) => m.id === assigneeId);

      const roleInputs = Array.from(document.querySelectorAll('.role-input'));
      const submittedRoles = roleInputs.map((i) => i.value.trim()).filter(Boolean);

      if (submittedRoles.length > 5) {
        alert('A seat can have at most 5 core roles');
        return;
      }

      const payload = {
        title,
        department,
        parentSeatId,
        assigneeId,
        assigneeName: assigneeMember?.name || null,
        assigneeAvatar: assigneeMember?.avatar || null,
        roles: submittedRoles,
        isVacant: !assigneeId,
      };

      try {
        if (isEdit) {
          const res = await fetch(
            `/api/workspaces/${currentWorkspaceId}/org/charts/${currentChart.id}/seats/${seat.id}`,
            {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payload),
            }
          );
          if (!res.ok) {
            const errData = await res.json().catch(() => ({}));
            alert(errData.error || 'Failed to update seat');
            return;
          }
        } else {
          const res = await fetch(
            `/api/workspaces/${currentWorkspaceId}/org/charts/${currentChart.id}/seats`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payload),
            }
          );
          if (!res.ok) {
            const errData = await res.json().catch(() => ({}));
            alert(errData.error || 'Failed to create seat');
            return;
          }
        }
        closeDrawer();
        await loadChart(currentChart.id);
      } catch (err) {
        alert('Network error saving seat');
      }
    };

    // Delete Seat
    document.getElementById('org-delete-seat-btn')?.addEventListener('click', async () => {
      if (!seat) return;
      const doDelete = async () => {
        try {
          const res = await fetch(
            `/api/workspaces/${currentWorkspaceId}/org/charts/${currentChart.id}/seats/${seat.id}`,
            { method: 'DELETE' }
          );
          if (res.ok) {
            closeDrawer();
            await loadChart(currentChart.id);
            if (typeof window.showToast === 'function') {
              window.showToast(`Deleted seat "${seat.title}"`, 'info');
            }
          }
        } catch (err) {
          if (typeof window.showToast === 'function') {
            window.showToast('Failed to delete seat', 'error');
          }
        }
      };

      if (typeof window.showCustomConfirm === 'function') {
        window.showCustomConfirm({
          title: 'Delete Accountability Seat',
          desc: `Delete seat "${seat.title}"? Direct reports will be reparented to its supervisor.`,
          confirmText: 'Delete Seat',
          danger: true,
          onConfirm: doDelete,
        });
      } else if (confirm(`Delete seat "${seat.title}"? Direct reports will be reparented.`)) {
        doDelete();
      }
    });
  }

  /**
   * Modal dialog to create a brand new chart or scenario
   */
  function openAddChartModal() {
    if (typeof window.saveFocusTrigger === 'function') window.saveFocusTrigger();
    const closeChartModal = () => {
      document.getElementById('org-add-chart-modal')?.remove();
      if (typeof window.restoreFocusTrigger === 'function') {
        window.restoreFocusTrigger();
      }
    };

    let modal = document.getElementById('org-add-chart-modal');
    if (!modal) {
      modal = document.createElement('div');
      modal.className = 'modal-overlay org-drawer-overlay active';
      modal.id = 'org-add-chart-modal';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.setAttribute('aria-label', 'New Accountability Chart');
      modal.style.display = 'flex';
      modal.style.alignItems = 'center';
      modal.style.justifyContent = 'center';
      modal.style.zIndex = '2200';
      modal.onclick = (e) => {
        if (e.target === modal) closeChartModal();
      };
      document.body.appendChild(modal);
    }
    modal.innerHTML = `
      <div class="org-drawer" style="width: 480px; max-width: 90vw; height: auto; max-height: 85vh; border-radius: 12px; box-shadow: 0 16px 32px rgba(0,0,0,0.5);">
        <div class="org-drawer-header">
          <div style="display:flex; align-items:center; gap:8px;">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" stroke-width="2">
              <polygon points="12 2 2 7 12 12 22 7 12 2"></polygon>
              <polyline points="2 17 12 22 22 17"></polyline>
              <polyline points="2 12 12 17 22 12"></polyline>
            </svg>
            <h3 class="org-drawer-title">New Accountability Chart</h3>
          </div>
          <button class="org-drawer-close" id="org-add-chart-close">&times;</button>
        </div>
        <div class="org-drawer-body" style="padding: 20px; display: flex; flex-direction: column; gap: 14px;">
          <div class="org-form-group">
            <label for="new-chart-title" class="org-form-label">Chart Title</label>
            <input type="text" class="org-form-input" id="new-chart-title" placeholder="e.g. Q4 2026 Growth Scenario" required />
          </div>
          <div class="org-form-group">
            <label for="new-chart-type" class="org-form-label">Chart Type</label>
            <select class="org-form-select" id="new-chart-type">
              <option value="draft" selected>Draft Scenario (Exploratory sandbox)</option>
              <option value="sandbox">Department Sub-Chart</option>
              <option value="vision">Long-term Vision Target</option>
            </select>
          </div>
          <div class="org-form-group">
            <label for="new-chart-desc" class="org-form-label">Description (Optional)</label>
            <textarea class="org-form-input" id="new-chart-desc" rows="2" placeholder="Purpose or context for this organizational chart model..."></textarea>
          </div>
          <div style="display:flex; align-items:center; gap:8px; padding-top:6px; border-top:1px solid rgba(255,255,255,0.06);">
            <input type="checkbox" id="new-chart-seed-eos" checked style="cursor:pointer; accent-color:#f59e0b;" />
            <label for="new-chart-seed-eos" style="font-size:12.5px; color:var(--text-primary, #fff); cursor:pointer;">
              Seed standard EOS hierarchy (Visionary &rarr; Integrator &rarr; 4 Functional Heads)
            </label>
          </div>
        </div>
        <div class="org-drawer-footer" style="padding: 16px 20px;">
          <div></div>
          <div style="display: flex; gap: 8px;">
            <button class="org-btn org-btn-secondary" id="org-add-chart-cancel">Cancel</button>
            <button class="org-btn org-btn-primary" id="save-new-chart-btn">Create Chart</button>
          </div>
        </div>
      </div>
    `;

    document.getElementById('org-add-chart-close').onclick = closeChartModal;
    document.getElementById('org-add-chart-cancel').onclick = closeChartModal;

    document.getElementById('save-new-chart-btn').onclick = async () => {
      const title = document.getElementById('new-chart-title')?.value?.trim();
      const chartType = document.getElementById('new-chart-type')?.value || 'draft';
      const description = document.getElementById('new-chart-desc')?.value?.trim() || undefined;
      const seedEos = document.getElementById('new-chart-seed-eos')?.checked ?? true;

      if (!title) {
        if (typeof window.showToast === 'function') {
          window.showToast('Chart title is required', 'warning');
        } else {
          alert('Chart title is required');
        }
        return;
      }

      try {
        const res = await fetch(`/api/workspaces/${currentWorkspaceId}/org/charts`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title, chartType, description, seedEos }),
        });
        if (res.ok) {
          const data = await res.json();
          closeChartModal();
          await loadOrgData(currentWorkspaceId);
          if (data.chart?.id) {
            await loadChart(data.chart.id);
          }
          if (typeof window.showToast === 'function') {
            window.showToast(`Chart "${title}" created successfully`, 'success');
          }
        } else {
          const err = await res.json().catch(() => ({}));
          if (typeof window.showToast === 'function') {
            window.showToast(err.error || 'Failed to create chart', 'error');
          }
        }
      } catch (err) {
        console.error('Create chart error:', err);
      }
    };
  }

  function getInitials(name) {
    if (!name) return '??';
    const parts = name.trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  // Export to window global
  window.loadOrgData = loadOrgData;
  window.renderOrgUI = renderOrgUI;
  window.renderAccountabilityChart = renderOrgUI;
  window.openAddSeatModal = () => openSeatDrawer(null);
  window.openAddChartModal = openAddChartModal;
  window.closeOrgDrawer = () => {
    const drawerContainer = document.getElementById('org-drawer-container');
    if (drawerContainer) drawerContainer.innerHTML = '';
    document.getElementById('org-add-chart-modal')?.remove();
  };
})();
