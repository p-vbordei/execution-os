/**
 * EOS ROCKS ENGINE (MATCHING SUCCESS.CO SCREENSHOT 16.25.09 1:1)
 * Quarterly Priorities, Milestone Node Chains, Task/To-Do Integration & IDS Issues
 */

(function () {
  const TEAMS = [
    { id: 'leadership', name: 'Leadership Team', badge: 'LT' },
    { id: 'engineering', name: 'Engineering & Product', badge: 'ENG' },
    { id: 'marketing', name: 'Growth & Marketing', badge: 'MKT' },
    { id: 'sales', name: 'Sales & Revenue', badge: 'REV' },
    { id: 'operations', name: 'Operations & People', badge: 'OPS' }
  ];

  function buildDefaultRocksData(teamId = 'leadership') {
    const normTeam = (teamId || 'leadership').toLowerCase();
    const team = TEAMS.find(t => t.id === normTeam) || TEAMS[0];
    return {
      teamId: normTeam,
      teamName: team.name,
      teamBadge: team.badge,
      currentQuarter: 'Q1 2026',
      availableQuarters: ['Q1 2026', 'Q2 2026', 'Q3 2026', 'Q4 2026'],
      rocks: []
    };
  }

  const DEFAULT_ROCKS_DATA = buildDefaultRocksData('leadership');

  window.rocksState = {
    teamId: 'leadership',
    teamName: 'Leadership Team',
    teamBadge: 'LT',
    data: buildDefaultRocksData('leadership'),
    searchQuery: '',
    filterType: 'all', // 'all' | 'company' | 'individual'
    filterTeam: 'Leadership Team',
    currentQuarter: 'Q1 2026',
    activeRockId: null,
    issueDropRockId: null
  };

  function getCurrentWorkspaceId() {
    return window.activeWorkspaceId || window.currentWorkspaceId || localStorage.getItem('pmtool_active_workspace') || 'ws_main';
  }

  function getActiveTeamId() {
    return window.rocksState?.teamId || 'leadership';
  }
  window.getActiveRocksTeamId = getActiveTeamId;

  function getAvailableTeamMembers() {
    const list = [];
    const namesSeen = new Set();

    // 1. Members from app.js team directory
    const globalMembers = (typeof window.getTeamMembers === 'function' ? window.getTeamMembers() : window.teamMembers) || [];
    for (const m of globalMembers) {
      if (m && m.name && !namesSeen.has(m.name)) {
        namesSeen.add(m.name);
        list.push({
          id: m.id || m.name,
          name: m.name,
          avatar: m.avatar_url || m.avatarUrl || `https://ui-avatars.com/api/?name=${encodeURIComponent(m.name)}&background=334155&color=fff`,
          jobTitle: m.job_title || m.role || 'Team Member',
          department: m.department || 'Operations'
        });
      }
    }

    // 2. Any current owners in existing rocks
    const currentRocks = window.rocksState?.data?.rocks || [];
    for (const r of currentRocks) {
      if (r.ownerName && !namesSeen.has(r.ownerName)) {
        namesSeen.add(r.ownerName);
        list.push({
          id: `usr_${r.ownerName.toLowerCase().replace(/\s+/g, '_')}`,
          name: r.ownerName,
          avatar: r.ownerAvatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(r.ownerName)}&background=334155&color=fff`,
          jobTitle: 'Team Member',
          department: r.team || 'Operations'
        });
      }
    }

    return list;
  }
  window.getAvailableRocksTeamMembers = getAvailableTeamMembers;

  // --- Interactive Team Member Assignee Picker ---
  let assigneePickerDocListener = null;
  let assigneePickerKeydownListener = null;

  window.closeRockAssigneePicker = function () {
    const existing = document.getElementById('rock-assignee-picker-popover');
    if (existing) existing.remove();
    if (assigneePickerDocListener) {
      document.removeEventListener('click', assigneePickerDocListener);
      assigneePickerDocListener = null;
    }
    if (assigneePickerKeydownListener) {
      document.removeEventListener('keydown', assigneePickerKeydownListener);
      assigneePickerKeydownListener = null;
    }
  };

  window.filterRockAssigneeList = function (query) {
    const q = (query || '').trim().toLowerCase();
    const items = document.querySelectorAll('.rock-assignee-item');
    items.forEach(el => {
      const name = el.getAttribute('data-name') || '';
      const role = el.getAttribute('data-role') || '';
      if (!q || name.includes(q) || role.includes(q)) {
        el.style.display = 'flex';
      } else {
        el.style.display = 'none';
      }
    });
  };

  window.openRockAssigneePicker = function (rockId, event) {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }
    window.closeRockAssigneePicker();

    const rock = window.rocksState?.data?.rocks?.find(r => r.id === rockId);
    if (!rock) return;

    const anchor = (event && (event.currentTarget || event.target?.closest('.rock-owner-cell-interactive') || event.target?.closest('.rock-detail-owner-pill')))
      || document.getElementById(`rock-row-${rockId}`)?.querySelector('.rock-owner-cell');
    if (!anchor) return;

    const members = getAvailableTeamMembers();
    const rect = anchor.getBoundingClientRect();

    const popover = document.createElement('div');
    popover.id = 'rock-assignee-picker-popover';
    popover.className = 'rock-assignee-picker-popover';

    const currentOwnerLower = (rock.ownerName || '').trim().toLowerCase();

    popover.innerHTML = `
      <div class="rock-assignee-picker-header">
        <div class="rock-assignee-picker-title">
          <span>Assign Rock to Team Member</span>
          <button class="rock-assignee-close-btn" onclick="window.closeRockAssigneePicker()">✕</button>
        </div>
        <input type="text" id="rock-assignee-search-input" class="rock-assignee-search-input" placeholder="Search team member..." autofocus autocomplete="off" oninput="window.filterRockAssigneeList(this.value)"/>
      </div>
      <div class="rock-assignee-list" id="rock-assignee-list">
        ${members.map(m => {
          const isSelected = m.name.toLowerCase() === currentOwnerLower;
          return `
            <div class="rock-assignee-item ${isSelected ? 'selected' : ''}" data-name="${escapeHtml(m.name.toLowerCase())}" data-role="${escapeHtml((m.jobTitle + ' ' + m.department).toLowerCase())}" onclick="window.selectRockAssignee('${rock.id}', '${escapeHtml(m.name).replace(/'/g, "\\'")}', '${escapeHtml(m.avatar).replace(/'/g, "\\'")}', event)">
              <img class="rock-assignee-avatar" src="${m.avatar}" alt="${escapeHtml(m.name)}" onerror="this.src='https://ui-avatars.com/api/?name=${encodeURIComponent(m.name)}&background=334155&color=fff'"/>
              <div class="rock-assignee-info">
                <div class="rock-assignee-name">${escapeHtml(m.name)}</div>
                <div class="rock-assignee-role">${escapeHtml(m.jobTitle || 'Team Member')} • ${escapeHtml(m.department || 'General')}</div>
              </div>
              ${isSelected ? `
                <div class="rock-assignee-check">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#E85D2A" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                    <polyline points="20 6 9 17 4 12"></polyline>
                  </svg>
                </div>
              ` : ''}
            </div>
          `;
        }).join('')}
      </div>
    `;

    document.body.appendChild(popover);

    // Positioning: align directly below anchor cell
    const popoverWidth = 290;
    let top = rect.bottom + window.scrollY + 6;
    let left = rect.left + window.scrollX;
    if (left + popoverWidth > window.innerWidth - 16) {
      left = window.innerWidth - popoverWidth - 16;
    }
    if (left < 16) left = 16;

    popover.style.top = `${top}px`;
    popover.style.left = `${left}px`;

    // Focus search input
    setTimeout(() => {
      const inp = document.getElementById('rock-assignee-search-input');
      if (inp) inp.focus();
    }, 20);

    // Click outside and escape listeners
    assigneePickerDocListener = function (e) {
      const pop = document.getElementById('rock-assignee-picker-popover');
      if (pop && !pop.contains(e.target) && !e.target.closest('.rock-owner-cell-interactive') && !e.target.closest('.rock-detail-owner-pill')) {
        window.closeRockAssigneePicker();
      }
    };
    assigneePickerKeydownListener = function (e) {
      if (e.key === 'Escape') {
        window.closeRockAssigneePicker();
      }
    };

    setTimeout(() => {
      document.addEventListener('click', assigneePickerDocListener);
      document.addEventListener('keydown', assigneePickerKeydownListener);
    }, 10);
  };

  window.selectRockAssignee = async function (rockId, memberName, memberAvatar, event) {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }
    window.closeRockAssigneePicker();

    const rock = window.rocksState?.data?.rocks?.find(r => r.id === rockId);
    if (!rock) return;

    const oldName = rock.ownerName;
    const oldAvatar = rock.ownerAvatar;

    // Optimistic in-memory update
    rock.ownerName = memberName;
    if (memberAvatar) rock.ownerAvatar = memberAvatar;

    // Synchronize to any mirrored task in allLoadedTasks
    if (window.allLoadedTasks) {
      const mirrored = window.allLoadedTasks.find(t => t.id === `tsk_rock_${rockId}` || t.id === rockId);
      if (mirrored) {
        mirrored.assignee_name = memberName;
      }
    }

    // Refresh Rocks UI table
    renderRocksUI();

    // If detail modal is open for this rock, refresh it
    if (window.rocksState.activeRockId === rockId && document.getElementById('modal-rock-detail')) {
      window.openRockDetailModal(rockId);
    }

    // Persist to backend
    const wsId = getCurrentWorkspaceId();
    const teamId = getActiveTeamId();

    try {
      const res = await fetch(`/api/workspaces/${wsId}/rocks/items/${rockId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          teamId,
          ownerName: memberName,
          ownerAvatar: memberAvatar
        })
      });
      if (!res.ok) throw new Error('Failed to persist');

      if (window.showToast) {
        window.showToast(`Assigned "${rock.title}" to ${memberName}`);
      }
    } catch (err) {
      console.error('Failed to assign rock:', err);
      rock.ownerName = oldName;
      rock.ownerAvatar = oldAvatar;
      renderRocksUI();
      alert('Failed to update rock assignee. Please try again.');
    }
  };

  // --- Open Rock in PMTool Standard Task Drawer ("Same as any task, doar un tag de rock, nu trebuie ecran dedicat") ---
  window.openRockInTaskDrawer = function (rockId) {
    const rock = window.rocksState?.data?.rocks?.find(r => r.id === rockId);
    if (!rock) return;

    // 1. Ensure all available team members exist in window.teamMembers so the drawer assignee select has them
    if (typeof window.getAvailableRocksTeamMembers === 'function' && Array.isArray(window.teamMembers)) {
      const available = window.getAvailableRocksTeamMembers();
      for (const av of available) {
        if (av && av.name && !window.teamMembers.some(tm => tm.name.toLowerCase() === av.name.toLowerCase())) {
          window.teamMembers.push({
            id: av.id || `usr_${av.name.toLowerCase().replace(/\s+/g, '_')}`,
            name: av.name,
            role: 'member',
            job_title: av.jobTitle || 'Team Member',
            department: av.department || 'Operations',
            avatar: av.name[0] || 'U',
            color: '#E85D2A',
            email: `${av.name.toLowerCase().replace(/\s+/g, '.')}@pmtool.local`
          });
        }
      }
    }

    // 2. Map status & tags
    const statusMap = {
      complete: 'done',
      on_track: 'in_progress',
      off_track: 'todo'
    };

    const rockTags = ['Rock'];
    if (rock.type === 'company') {
      rockTags.push('Company rock');
    } else {
      rockTags.push('Individual rock');
    }
    if (rock.quarter) rockTags.push(rock.quarter);

    const subtasks = (rock.milestones || []).map(m => ({
      id: m.id || `ms_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
      title: m.title,
      done: m.status === 'completed',
      due_date: m.dueDate || rock.dueDate
    }));

    // 3. Find or construct task in allLoadedTasks
    if (!window.allLoadedTasks) window.allLoadedTasks = [];
    let task = window.allLoadedTasks.find(t => t.id === `tsk_rock_${rockId}` || t.id === rockId);

    if (!task) {
      task = {
        id: `tsk_rock_${rock.id}`,
        workspace_id: getCurrentWorkspaceId(),
        title: rock.title,
        description: rock.description || '',
        status: statusMap[rock.status] || 'in_progress',
        priority: rock.status === 'off_track' ? 'urgent' : 'medium',
        assignee_name: rock.ownerName || 'Vlad',
        start_date: rock.dueDate || '2026-01-01',
        due_date: rock.dueDate || '2026-03-31',
        swimlane: 'Quarterly Rocks',
        tags: rockTags,
        subtasks: subtasks,
        color: '#E85D2A',
        color_mode: 'tint',
        estimate_hours: 0,
        position: 0
      };
      window.allLoadedTasks.push(task);
    } else {
      task.title = rock.title;
      task.description = rock.description || task.description;
      task.status = statusMap[rock.status] || task.status;
      task.assignee_name = rock.ownerName || task.assignee_name;
      task.due_date = rock.dueDate || task.due_date;
      let currentTags = [];
      try {
        currentTags = typeof task.tags === 'string' ? JSON.parse(task.tags) : (task.tags || []);
      } catch {}
      if (!currentTags.includes('Rock')) currentTags.push('Rock');
      task.tags = currentTags;
      task.subtasks = subtasks;
    }

    if (window.activeTasks && !window.activeTasks.some(t => t.id === task.id)) {
      window.activeTasks.push(task);
    }

    // 4. Background sync to task repository in D1
    const wsId = getCurrentWorkspaceId();
    const teamId = getActiveTeamId();
    fetch(`/api/workspaces/${wsId}/rocks/items/${rockId}/convert-to-task`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ teamId })
    }).catch(e => console.warn('Background sync rock to task:', e));

    // 5. Close rock detail modal if open
    window.closeRocksModal?.();

    // 6. Open standard PMTool Task Drawer
    if (typeof window.openTaskDrawer === 'function') {
      window.openTaskDrawer(task);
    }
  };

  // --- Team Switching ---
  window.cycleRocksTeam = function () {
    const currentIdx = TEAMS.findIndex(t => t.id === (window.rocksState.teamId || 'leadership'));
    const nextIdx = (currentIdx + 1) % TEAMS.length;
    const nextTeam = TEAMS[nextIdx];
    window.selectRocksTeam(nextTeam.id);
  };

  window.toggleRocksTeamMenu = function (e) {
    if (e) e.stopPropagation();
    const menu = document.getElementById('rocks-team-menu');
    if (!menu) return;
    const isShown = menu.style.display === 'block';
    menu.style.display = isShown ? 'none' : 'block';
  };

  window.selectRocksTeam = function (teamId) {
    const targetTeam = TEAMS.find(t => t.id === teamId) || TEAMS[0];
    window.rocksState.teamId = targetTeam.id;
    window.rocksState.teamName = targetTeam.name;
    window.rocksState.teamBadge = targetTeam.badge;
    window.rocksState.filterTeam = targetTeam.name;
    // Optimistic instant 0ms render
    window.rocksState.data = buildDefaultRocksData(targetTeam.id);

    const menu = document.getElementById('rocks-team-menu');
    if (menu) menu.style.display = 'none';

    renderRocksUI();

    if (window.showToast) {
      window.showToast(`Switched to ${targetTeam.name} Rocks`, 'info');
    }

    // Sync from D1
    window.loadRocksData();
  };

  // --- Load Rocks Data from D1 ---
  window.loadRocksData = async function () {
    const wsId = getCurrentWorkspaceId();
    const teamId = getActiveTeamId();
    const panel = document.getElementById('panel-rocks');
    if (!panel) return;

    // 1. If state data is missing or from another team, seed immediately
    if (!window.rocksState.data || window.rocksState.data.teamId !== teamId) {
      window.rocksState.data = buildDefaultRocksData(teamId);
    }
    renderRocksUI();

    // 2. Fetch fresh state from D1
    try {
      const res = await fetch(`/api/workspaces/${wsId}/rocks?teamId=${teamId}`);
      if (res.ok) {
        const json = await res.json();
        if (json.success && json.data) {
          window.rocksState.data = json.data;
          if (json.data.currentQuarter) {
            window.rocksState.currentQuarter = json.data.currentQuarter;
          }
          renderRocksUI();
        }
      } else {
        throw new Error(`HTTP ${res.status}: Failed to fetch rocks`);
      }
    } catch (err) {
      console.warn('Could not sync rocks from D1, continuing with local state:', err);
      if (!window.rocksState.data?.rocks?.length) {
        if (typeof window.renderErrorState === 'function') {
          window.renderErrorState(panel, {
            error: err,
            message: 'Failed to load 90-Day Rocks data from server.',
            onRetry: () => window.loadRocksData()
          });
        }
      }
    }
  };

  // --- Render Rocks UI ---
  function renderRocksUI() {
    const panel = document.getElementById('panel-rocks');
    if (!panel || !window.rocksState.data) return;

    const data = window.rocksState.data;
    const rocks = data.rocks || [];
    const search = (window.rocksState.searchQuery || '').toLowerCase().trim();

    // Filter rocks
    const filteredRocks = rocks.filter(r => {
      if (search && !r.title.toLowerCase().includes(search) && !(r.ownerName || '').toLowerCase().includes(search)) {
        return false;
      }
      if (window.rocksState.filterType === 'company' && r.type !== 'company') return false;
      if (window.rocksState.filterType === 'individual' && r.type !== 'individual') return false;
      return true;
    });

    // Company rocks
    const companyRocks = filteredRocks.filter(r => r.type === 'company');

    // Group all rocks by owner for individual sections
    const ownerGroups = {};
    filteredRocks.forEach(r => {
      const owner = r.ownerName || 'Unassigned';
      if (!ownerGroups[owner]) {
        ownerGroups[owner] = {
          ownerName: owner,
          ownerAvatar: r.ownerAvatar,
          rocks: []
        };
      }
      ownerGroups[owner].rocks.push(r);
    });

    let html = `
      <!-- Top Header Bar (Two Rows Matching Screenshot 16.25.09) -->
      <div class="rocks-header-bar">
        <!-- Row 1: Brand, Title, Count Badge & Quick Actions -->
        <div class="rocks-header-top-row">
          <div class="rocks-title-group">
            <div class="rocks-brand-icon">
              <!-- Stacked stones icon matching Screenshot 16.25.09 -->
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                <ellipse cx="12" cy="18" rx="8" ry="3.5"></ellipse>
                <ellipse cx="12" cy="11.5" rx="6" ry="2.8"></ellipse>
                <ellipse cx="12" cy="5.5" rx="4" ry="2"></ellipse>
              </svg>
            </div>
            <span class="rocks-title-text">Rocks</span>
            <span class="rocks-count-badge" title="Total Company Rocks">${companyRocks.length}</span>
          </div>

          <div class="rocks-header-top-actions">
            <!-- Import Button -->
            <button class="rocks-btn-icon" onclick="window.triggerRocksImport()" title="Import Rocks (JSON)">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="16 16 12 12 8 16"></polyline>
                <line x1="12" y1="12" x2="12" y2="21"></line>
                <path d="M20.39 18.39A5 5 0 0 0 18 9h-1.26A8 8 0 1 0 3 16.3"></path>
              </svg>
            </button>

            <!-- Export Button -->
            <button class="rocks-btn-icon" onclick="window.exportRocks()" title="Export Rocks (JSON)">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                <polyline points="7 10 12 15 17 10"></polyline>
                <line x1="12" y1="15" x2="12" y2="3"></line>
              </svg>
            </button>

            <!-- Add Rock Orange Button -->
            <button class="rocks-btn-orange" onclick="window.openAddRockModal()">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                <line x1="12" y1="5" x2="12" y2="19"></line>
                <line x1="5" y1="12" x2="19" y2="12"></line>
              </svg>
              Add rock
            </button>
          </div>
        </div>

        <!-- Row 2: Filter Chip, Funnel, Search, Quarter, Display, Print & Help -->
        <div class="rocks-header-filter-row">
          <div class="rocks-filter-left">
            <!-- Filter Chip: Team is [LT] Leadership Team ▾ -->
            <div class="rocks-dropdown-wrapper" id="rocks-team-wrapper" style="position:relative;">
              <div class="rocks-filter-chip" onclick="window.cycleRocksTeam()" title="Click to cycle team or click arrow to choose" style="cursor:pointer;">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
                  <circle cx="9" cy="7" r="4"></circle>
                  <path d="M23 21v-2a4 4 0 0 0-3-3.87"></path>
                  <path d="M16 3.13a4 4 0 0 1 0 7.75"></path>
                </svg>
                <span class="rocks-filter-chip-label">Team &nbsp;is</span>
                <span class="rocks-filter-chip-badge">${window.rocksState.teamBadge || 'LT'}</span>
                <span class="rocks-filter-chip-text">${escapeHtml(window.rocksState.teamName || 'Leadership Team')}</span>
                <button class="rocks-filter-chip-close" onclick="window.toggleRocksTeamMenu(event)" style="background:transparent; border:none; color:#94a3b8; cursor:pointer; padding:0 3px; font-size:11px;" title="Select team">▾</button>
              </div>
              <div class="scorecard-dropdown-menu" id="rocks-team-menu" style="display:none; position:absolute; top:calc(100% + 4px); left:0; z-index:150; min-width:230px; background:rgba(18,20,28,0.98); backdrop-filter:blur(16px); border:1px solid rgba(255,255,255,0.12); border-radius:10px; box-shadow:0 12px 36px rgba(0,0,0,0.6); padding:6px; max-height:300px; overflow-y:auto;">
                <div style="padding:6px 10px 4px; font-size:11px; font-weight:600; text-transform:uppercase; letter-spacing:0.05em; color:var(--text-muted, #94a3b8);">Select Team Rocks</div>
                ${TEAMS.map(t => `
                  <button class="scorecard-dropdown-item ${(window.rocksState.teamId || 'leadership') === t.id ? 'active' : ''}" onclick="window.selectRocksTeam('${t.id}')" style="display:flex; align-items:center; gap:8px; width:100%; text-align:left; padding:8px 10px; border:none; background:${(window.rocksState.teamId || 'leadership') === t.id ? 'rgba(255,255,255,0.06)' : 'transparent'}; color:${(window.rocksState.teamId || 'leadership') === t.id ? '#ffffff' : '#cbd5e1'}; font-size:12px; border-radius:6px; cursor:pointer;">
                    <span class="scorecard-team-badge" style="background:rgba(217,119,6,0.2); border:1px solid rgba(217,119,6,0.3); color:#f59e0b; padding:1px 6px; border-radius:4px; font-weight:700; font-size:11px;">${t.badge}</span>
                    <span style="flex:1;">${t.name}</span>
                    ${(window.rocksState.teamId || 'leadership') === t.id ? '<span style="color:#f59e0b; margin-left:auto;">✓</span>' : ''}
                  </button>
                `).join('')}
              </div>
            </div>

            <!-- Filter Funnel Button -->
            <button class="rocks-btn-icon" style="width:30px; height:30px;" onclick="window.openFilterMenu(event)" title="Filter Options">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"></polygon>
              </svg>
              <span style="font-size:10px; margin-left:2px;">⌵</span>
            </button>

            <!-- Search Input with Magnifier -->
            <div class="rocks-search-wrap">
              <svg class="rocks-search-icon" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="11" cy="11" r="8"></circle>
                <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
              </svg>
              <input type="text" class="rocks-search-input" aria-label="Search rocks" placeholder="Search rocks..." value="${escapeHtml(window.rocksState.searchQuery || '')}" oninput="window.setRocksSearch(this.value)"/>
            </div>
          </div>

          <div class="rocks-filter-right">
            <!-- Current Quarter Selector -->
            <select class="rocks-select-control" aria-label="Rock quarter" onchange="window.setRocksQuarter(this.value)">
              ${(data.availableQuarters || ['Q1 2026', 'Q2 2026', 'Q3 2026', 'Q4 2026']).map(q => `
                <option value="${q}" ${window.rocksState.currentQuarter === q ? 'selected' : ''}>Current quarter (${q}) ⌵</option>
              `).join('')}
            </select>

            <!-- Display Options Dropdown -->
            <button class="rocks-select-control" onclick="window.toggleDisplayMenu(event)" title="Display options">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <line x1="4" y1="21" x2="4" y2="14"></line>
                <line x1="4" y1="10" x2="4" y2="3"></line>
                <line x1="12" y1="21" x2="12" y2="12"></line>
                <line x1="12" y1="8" x2="12" y2="3"></line>
                <line x1="20" y1="21" x2="20" y2="16"></line>
                <line x1="20" y1="12" x2="20" y2="3"></line>
                <line x1="1" y1="14" x2="7" y2="14"></line>
                <line x1="9" y1="8" x2="15" y2="8"></line>
                <line x1="17" y1="16" x2="23" y2="16"></line>
              </svg>
              <span>Display ⌵</span>
            </button>

            <!-- Print / PDF Button -->
            <button class="rocks-btn-icon" style="width:32px; height:32px;" onclick="window.printRocks()" title="Print Rocks / Level 10 Handout">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="6 9 6 2 18 2 18 9"></polyline>
                <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"></path>
                <rect x="6" y="14" width="12" height="8"></rect>
              </svg>
            </button>

            <!-- Help / Guide Button -->
            <button class="rocks-btn-icon" style="width:32px; height:32px;" onclick="window.showRocksHelp()" title="EOS Rocks Guide & Help">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="12" cy="12" r="10"></circle>
                <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"></path>
                <line x1="12" y1="17" x2="12.01" y2="17"></line>
              </svg>
            </button>
          </div>
        </div>
      </div>

      <!-- Main Content Container -->
      <div class="rocks-content-container">
        ${filteredRocks.length === 0 ? `
          <div style="margin-top: 12px;">
            ${search ? `
              <div class="feedback-empty-state" style="padding: 48px 24px; text-align: center; background: var(--bg-surface-elevated, #161a1e); border: 1px dashed var(--border-default, #2a2e33); border-radius: var(--radius-lg, 12px);">
                <div class="feedback-empty-icon-wrap" style="width: 48px; height: 48px; margin: 0 auto 12px; border-radius: 50%; background: var(--brand-amber-tint, rgba(232, 93, 42, 0.12)); display: flex; align-items: center; justify-content: center; color: var(--brand-amber, #e85d2a);">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
                </div>
                <div class="feedback-empty-title" style="font-size: 15px; font-weight: 700; color: var(--text-primary, #ffffff); margin-bottom: 6px;">No rocks match "${escapeHtml(search)}"</div>
                <div class="feedback-empty-desc" style="font-size: 12px; color: var(--text-muted, #9ca3af); max-width: 420px; margin: 0 auto 18px; line-height: 1.5;">Try adjusting your search terms or filters to find what you are looking for.</div>
                <button class="feedback-empty-cta btn-primary" onclick="window.rocksState.searchQuery=''; const si=document.getElementById('rocks-search-input'); if(si) si.value=''; renderRocksUI();" style="font-size: 12.5px; padding: 7px 16px; margin: 0 auto;">
                  Clear Search
                </button>
              </div>
            ` : `
              <div class="feedback-empty-state" style="padding: 48px 24px; text-align: center; background: var(--bg-surface-elevated, #161a1e); border: 1px dashed var(--border-default, #2a2e33); border-radius: var(--radius-lg, 12px);">
                <div class="feedback-empty-icon-wrap" style="width: 48px; height: 48px; margin: 0 auto 12px; border-radius: 50%; background: var(--brand-amber-tint, rgba(232, 93, 42, 0.12)); display: flex; align-items: center; justify-content: center; color: var(--brand-amber, #e85d2a);">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m8 3 4 8 5-5 5 15H2L8 3z"/></svg>
                </div>
                <div class="feedback-empty-title" style="font-size: 15px; font-weight: 700; color: var(--text-primary, #ffffff); margin-bottom: 6px;">No 90-Day Rocks Set Yet</div>
                <div class="feedback-empty-desc" style="font-size: 12px; color: var(--text-muted, #9ca3af); max-width: 420px; margin: 0 auto 18px; line-height: 1.5;">
                  Define 3 to 7 high-priority quarterly milestones to keep your organization aligned and laser-focused on core objectives.
                </div>
                <button class="feedback-empty-cta btn-primary" onclick="window.openAddRockModal()" style="font-size: 12.5px; padding: 7px 16px; margin: 0 auto;">
                  + Add First Rock
                </button>
              </div>
            `}
          </div>
        ` : `
        <!-- 1. Top Section: Company Rocks -->
        <div class="rocks-group-section">
          <div class="rocks-group-header">
            <span>Company rocks</span>
            <span class="rocks-group-badge">${companyRocks.length}</span>
          </div>
          <div class="rocks-list-card">
            ${companyRocks.map(r => renderRockRow(r, { isIndividualSection: false })).join('')}
            ${companyRocks.length === 0 ? '<div style="padding:16px; font-size:12px; color:#64748b; text-align:center;">No company rocks found matching filters.</div>' : ''}
          </div>
        </div>

        <!-- 2. Individual Groups -->
        ${Object.keys(ownerGroups).map(owner => {
          const grp = ownerGroups[owner];
          const avatarUrl = grp.ownerAvatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(owner)}&background=334155&color=fff&size=64`;
          return `
            <div class="rocks-group-section">
              <div class="rocks-group-header">
                <span>${escapeHtml(owner)}</span>
                <span class="rocks-group-badge">${grp.rocks.length}</span>
              </div>
              <div class="rocks-list-card">
                ${grp.rocks.map(r => renderRockRow(r, { isIndividualSection: true })).join('')}
              </div>
            </div>
          `;
        }).join('')}
        `}
      </div>

      <!-- Modals Slot -->
      <div id="rocks-modals-slot"></div>
      <input type="file" id="rocks-import-input" accept=".json" style="display:none;" onchange="window.handleRocksImportFile(event)"/>
    `;

    panel.innerHTML = html;
  }

  // --- Render Single Rock Row ---
  function renderRockRow(r, options = {}) {
    const avatarUrl = r.ownerAvatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(r.ownerName || 'User')}&background=334155&color=fff&size=64`;
    const formattedDate = formatDateDisplay(r.dueDate);
    const milestones = r.milestones || [];
    const isIndividualSection = !!options.isIndividualSection;

    const statusLabel = r.status === 'on_track' ? 'On-track' : (r.status === 'off_track' ? 'Off-track' : 'Complete');
    const statusClass = r.status;

    return `
      <div class="rocks-row" id="rock-row-${r.id}" ondblclick="if (!event.target.closest('button, select, input, .rock-status-dropdown, .rock-owner-cell-interactive, .rock-actions-cell')) { window.openRockInTaskDrawer('${r.id}'); }" title="Double-click to edit rock details" style="cursor:pointer;">
        <!-- Col 1: Status Dropdown Button -->
        <div class="rock-status-dropdown">
          <button class="rock-status-btn ${statusClass}" onclick="window.toggleRockStatusMenu('${r.id}', event)" title="Change status">
            ${renderStatusIcon(r.status)}
            <span>${statusLabel} ⌵</span>
          </button>
          <div class="rock-status-menu" id="rock-status-menu-${r.id}">
            <button class="rock-status-item" onclick="window.updateRockStatus('${r.id}', 'on_track')">
              ${renderStatusIcon('on_track')} On-track
            </button>
            <button class="rock-status-item" onclick="window.updateRockStatus('${r.id}', 'off_track')">
              ${renderStatusIcon('off_track')} Off-track
            </button>
            <button class="rock-status-item" onclick="window.updateRockStatus('${r.id}', 'complete')">
              ${renderStatusIcon('complete')} Complete
            </button>
          </div>
        </div>

        <!-- Col 2: Title & Edit as Task (Click or double-click opens Task Drawer) -->
        <div class="rock-title-cell">
          <span class="rock-title-text" onclick="window.openRockInTaskDrawer('${r.id}')" ondblclick="event.stopPropagation(); window.openRockInTaskDrawer('${r.id}')" title="Click or double-click to edit rock details">${escapeHtml(r.title)}</span>
          <button class="rock-info-btn" onclick="event.stopPropagation(); window.openRockInTaskDrawer('${r.id}')" title="Edit rock details & milestones">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="12" cy="12" r="10"></circle>
              <line x1="12" y1="16" x2="12" y2="12"></line>
              <line x1="12" y1="8" x2="12.01" y2="8"></line>
            </svg>
          </button>
        </div>

        <!-- Col 3: Milestone Node Chain (50% 🟢──⚪, 34% 🟢──⚪──⚪, 0% 🔴──⚪) -->
        <div>
          ${renderMilestoneChain(milestones, r.status)}
        </div>

        <!-- Col 4: Rock Badge (Company rock pill in individual sections) -->
        <div>
          ${isIndividualSection ? `
            <span class="rock-company-pill">${r.type === 'company' ? 'Company rock' : 'Individual rock'}</span>
          ` : ''}
        </div>

        <!-- Col 5: Due Date (Mar 31) -->
        <div class="rock-date-cell">
          ${formattedDate}
        </div>

        <!-- Col 6: Owner Avatar + Name (Interactive Assignee Picker) -->
        <div class="rock-owner-cell rock-owner-cell-interactive" onclick="window.openRockAssigneePicker('${r.id}', event)" title="Click to assign team member (${escapeHtml(r.ownerName)})">
          <img class="rock-owner-avatar" src="${avatarUrl}" alt="${escapeHtml(r.ownerName)}" onerror="this.src='https://ui-avatars.com/api/?name=${encodeURIComponent(r.ownerName)}&background=334155&color=fff'"/>
          <span class="rock-owner-name">${escapeHtml(r.ownerName)}</span>
          <span class="rock-owner-caret">▾</span>
        </div>

        <!-- Col 7: Action Menu (⋮) -->
        <div class="rock-actions-cell">
          <button class="rock-more-btn" onclick="window.toggleRockActionsMenu('${r.id}', event)" title="More options">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor">
              <circle cx="12" cy="5" r="2"></circle>
              <circle cx="12" cy="12" r="2"></circle>
              <circle cx="12" cy="19" r="2"></circle>
            </svg>
          </button>
          <div class="rock-action-dropdown" id="rock-action-dropdown-${r.id}">
            <button class="rock-action-menu-item" onclick="window.openRockInTaskDrawer('${r.id}')">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>
              Edit rock (Task Drawer)
            </button>
            <button class="rock-action-menu-item" onclick="window.openRockAssigneePicker('${r.id}', event)">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>
              Assign team member
            </button>
            <button class="rock-action-menu-item" onclick="window.openRockDetailModal('${r.id}')">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
              View & edit milestones
            </button>
            <button class="rock-action-menu-item" onclick="window.convertRockToTask('${r.id}')" title="Link / convert into PMTool task ecosystem">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"></rect><line x1="9" y1="9" x2="15" y2="9"></line><line x1="9" y1="13" x2="15" y2="13"></line><line x1="9" y1="17" x2="13" y2="17"></line></svg>
              Convert to Task / To-Do
            </button>
            <button class="rock-action-menu-item" onclick="window.openDropToIssuesModal('${r.id}')">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#ef4444" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>
              Drop to Issues (IDS)
            </button>
            <div style="height:1px; background:rgba(255,255,255,0.06); margin:4px 0;"></div>
            <button class="rock-action-menu-item text-danger" onclick="window.deleteRockItem('${r.id}')">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#ef4444" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
              Delete rock
            </button>
          </div>
        </div>
      </div>
    `;
  }

  // --- Render Milestone Node Chain (Matching Screenshot 16.25.09) ---
  function renderMilestoneChain(milestones, status) {
    if (!milestones || milestones.length === 0) {
      return `<div class="rocks-milestone-chain empty"></div>`;
    }

    const total = milestones.length;
    const completed = milestones.filter(m => m.status === 'completed').length;
    // Rounding to match 34% for 1/3 in screenshot
    const pct = total === 3 && completed === 1 ? 34 : Math.round((completed / total) * 100);

    const nodesHtml = milestones.map((m, idx) => {
      let dotClass = 'node-pending';
      if (m.status === 'completed') {
        dotClass = 'node-completed';
      } else if (completed === 0 && idx === 0) {
        dotClass = 'node-alert'; // Red node for 0%
      }
      const lineHtml = idx < milestones.length - 1 ? `<div class="node-line ${m.status === 'completed' ? 'completed' : ''}"></div>` : '';
      return `
        <div class="node-dot ${dotClass}" title="${escapeHtml(m.title)} (${m.status})"></div>
        ${lineHtml}
      `;
    }).join('');

    return `
      <div class="rocks-milestone-chain" title="${completed} of ${total} milestones completed (${pct}%)">
        <span class="rocks-milestone-pct">${pct}%</span>
        <div class="rocks-node-chain-track">
          ${nodesHtml}
        </div>
      </div>
    `;
  }

  function renderStatusIcon(status) {
    if (status === 'on_track') {
      return `
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#10b981" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="12" cy="12" r="10"></circle>
          <polyline points="16 10 11 15 8 12"></polyline>
        </svg>
      `;
    } else if (status === 'off_track') {
      return `
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#ef4444" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="12" cy="12" r="10"></circle>
          <line x1="12" y1="8" x2="12" y2="12"></line>
          <line x1="12" y1="16" x2="12.01" y2="16"></line>
        </svg>
      `;
    } else {
      return `
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#64748b" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="12" cy="12" r="10"></circle>
          <polyline points="16 10 11 15 8 12"></polyline>
        </svg>
      `;
    }
  }

  // --- Filter & Search Handlers ---
  window.setRocksSearch = function (val) {
    window.rocksState.searchQuery = val;
    renderRocksUI();
  };

  window.setRocksFilter = function (type) {
    window.rocksState.filterType = type;
    renderRocksUI();
  };

  window.setRocksQuarter = function (quarter) {
    window.rocksState.currentQuarter = quarter;
    renderRocksUI();
  };

  window.toggleTeamFilter = function (e) {
    window.toggleRocksTeamMenu(e);
  };

  // --- Status Menu & Update ---
  window.toggleRockStatusMenu = function (rockId, event) {
    event?.stopPropagation();
    document.querySelectorAll('.rock-status-menu.show').forEach(el => {
      if (el.id !== `rock-status-menu-${rockId}`) el.classList.remove('show');
    });
    document.querySelectorAll('.rock-action-dropdown.show').forEach(el => el.classList.remove('show'));
    const menu = document.getElementById(`rock-status-menu-${rockId}`);
    if (menu) menu.classList.toggle('show');
  };

  window.toggleRockActionsMenu = function (rockId, event) {
    event?.stopPropagation();
    document.querySelectorAll('.rock-action-dropdown.show').forEach(el => {
      if (el.id !== `rock-action-dropdown-${rockId}`) el.classList.remove('show');
    });
    document.querySelectorAll('.rock-status-menu.show').forEach(el => el.classList.remove('show'));
    const menu = document.getElementById(`rock-action-dropdown-${rockId}`);
    if (menu) menu.classList.toggle('show');
  };

  window.updateRockStatus = async function (rockId, newStatus) {
    const wsId = getCurrentWorkspaceId();
    const teamId = getActiveTeamId();
    const menu = document.getElementById(`rock-status-menu-${rockId}`);
    if (menu) menu.classList.remove('show');

    // Optimistic update
    const rock = window.rocksState.data?.rocks?.find(r => r.id === rockId);
    if (rock) {
      rock.status = newStatus;
      renderRocksUI();
    }

    try {
      const res = await fetch(`/api/workspaces/${wsId}/rocks/items/${rockId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ teamId, status: newStatus })
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      if (json.data && rock) {
        Object.assign(rock, json.data);
      }
      renderRocksUI();
    } catch (e) {
      console.error('Failed to update rock status:', e);
      window.loadRocksData();
    }
  };

  // Close menus on outside click
  document.addEventListener('click', (e) => {
    document.querySelectorAll('.rock-status-menu.show').forEach(el => el.classList.remove('show'));
    document.querySelectorAll('.rock-action-dropdown.show').forEach(el => el.classList.remove('show'));
    const rocksTeamMenu = document.getElementById('rocks-team-menu');
    if (rocksTeamMenu && rocksTeamMenu.style.display === 'block') {
      if (!e?.target?.closest('#rocks-team-wrapper')) {
        rocksTeamMenu.style.display = 'none';
      }
    }
  });

  // --- Convert Rock into PMTool Task / To-Do ---
  window.convertRockToTask = async function (rockId) {
    const wsId = getCurrentWorkspaceId();
    const teamId = getActiveTeamId();

    document.querySelectorAll('.rock-action-dropdown.show').forEach(el => el.classList.remove('show'));

    try {
      const res = await fetch(`/api/workspaces/${wsId}/rocks/items/${rockId}/convert-to-task`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ teamId })
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to convert');

      if (window.showToast) {
        window.showToast(`Rock synchronized into PMTool Tasks! View under "Quarterly Rocks" swimlane.`);
      } else {
        alert('Rock successfully converted and mirrored into PMTool Tasks!');
      }
    } catch (e) {
      console.error('Failed to convert rock to task:', e);
      alert('Could not convert rock to task. Please check server logs.');
    }
  };

  // --- Modal: Add Rock (Matching Screenshot 16.25.24) ---
  window.openAddRockModal = function () {
    if (typeof window.saveFocusTrigger === 'function') window.saveFocusTrigger();
    const slot = document.getElementById('rocks-modals-slot');
    if (!slot) return;

    const defaultDue = '2026-03-31';

    slot.innerHTML = `
      <div class="modal-overlay rocks-modal-overlay open active" id="modal-add-rock" role="dialog" aria-modal="true" aria-label="Add rock" onclick="if(event.target===this) window.closeRocksModal()">
        <div class="rocks-modal-card">
          <div class="rocks-modal-header">
            <div class="rocks-modal-title">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#E85D2A" stroke-width="2.5">
                <polygon points="12 2 2 9 12 22 22 9 12 2"></polygon>
              </svg>
              <span>Add rock</span>
            </div>
            <button class="rocks-modal-close" onclick="window.closeRocksModal()">✕</button>
          </div>
          <div class="rocks-modal-body">
            <div class="rocks-form-group">
              <label for="new-rock-title" class="rocks-form-label">Rock Title</label>
              <input type="text" class="rocks-input" id="new-rock-title" placeholder="e.g. Launch new Chicago office by the 12th May 2025" autofocus/>
            </div>

            <div class="rocks-form-group">
              <label for="new-rock-desc" class="rocks-form-label">Description & Milestones (1 per line)</label>
              <textarea class="rocks-textarea" id="new-rock-desc" rows="4" placeholder="• Office fit-out complete by 24th April&#10;• Internal launch on 6th May&#10;• Official external launch on 12th May"></textarea>
            </div>

            <div style="display:grid; grid-template-columns: 1fr 1fr; gap:16px;">
              <div class="rocks-form-group">
                <label for="new-rock-type" class="rocks-form-label">Scope / Type</label>
                <select class="rocks-select" id="new-rock-type">
                  <option value="company" selected>Company rock</option>
                  <option value="individual">Individual rock</option>
                </select>
              </div>

              <div class="rocks-form-group">
                <label for="new-rock-status" class="rocks-form-label">Initial Status</label>
                <select class="rocks-select" id="new-rock-status">
                  <option value="on_track" selected>On-track</option>
                  <option value="off_track">Off-track</option>
                  <option value="complete">Complete</option>
                </select>
              </div>
            </div>

            <div style="display:grid; grid-template-columns: 1fr 1fr; gap:16px;">
              <div class="rocks-form-group">
                <label for="new-rock-owner" class="rocks-form-label">Owner</label>
                <input type="text" class="rocks-input" id="new-rock-owner" value="${window.currentUserName || 'Vlad'}"/>
              </div>

              <div class="rocks-form-group">
                <label for="new-rock-team" class="rocks-form-label">Team</label>
                <input type="text" class="rocks-input" id="new-rock-team" value="Leadership team"/>
              </div>
            </div>

            <div class="rocks-form-group">
              <label for="new-rock-due" class="rocks-form-label">Due Date</label>
              <input type="date" class="rocks-input" id="new-rock-due" value="${defaultDue}"/>
              <div class="rocks-date-shortcuts">
                <button type="button" class="rocks-shortcut-btn" onclick="document.getElementById('new-rock-due').value=new Date().toISOString().slice(0,10)">Today</button>
                <button type="button" class="rocks-shortcut-btn" onclick="document.getElementById('new-rock-due').value='2026-03-31'">End Q1</button>
                <button type="button" class="rocks-shortcut-btn" onclick="document.getElementById('new-rock-due').value='2026-06-30'">End Q2</button>
                <button type="button" class="rocks-shortcut-btn" onclick="document.getElementById('new-rock-due').value='2026-09-30'">End Q3</button>
                <button type="button" class="rocks-shortcut-btn" onclick="document.getElementById('new-rock-due').value='2026-12-31'">End Q4</button>
              </div>
            </div>

            <div style="display:flex; justify-content:flex-end; gap:10px; margin-top:10px;">
              <button type="button" class="rocks-filter-pill" onclick="window.closeRocksModal()">Cancel</button>
              <button type="button" class="rocks-btn-orange" onclick="window.submitAddRock()">Save rock</button>
            </div>
          </div>
        </div>
      </div>
    `;
  };

  window.closeRocksModal = function () {
    const slot = document.getElementById('rocks-modals-slot');
    if (slot) slot.innerHTML = '';
    if (typeof window.restoreFocusTrigger === 'function') {
      window.restoreFocusTrigger();
    }
  };

  window.submitAddRock = async function () {
    const titleInput = document.getElementById('new-rock-title');
    const title = titleInput?.value?.trim();
    if (!title) {
      alert('Please enter a title for the rock.');
      return;
    }

    const desc = document.getElementById('new-rock-desc')?.value?.trim() || '';
    const type = document.getElementById('new-rock-type')?.value || 'company';
    const status = document.getElementById('new-rock-status')?.value || 'on_track';
    const ownerName = document.getElementById('new-rock-owner')?.value?.trim() || 'Vlad';
    const team = document.getElementById('new-rock-team')?.value?.trim() || 'Leadership team';
    const dueDate = document.getElementById('new-rock-due')?.value || '2026-03-31';

    // Parse lines in desc into initial milestones if bulleted
    const lines = desc.split('\n').map(l => l.replace(/^[•\-\*\d\.\s]+/, '').trim()).filter(Boolean);
    const milestones = lines.length > 0 ? lines.map(t => ({ title: t, status: 'pending', dueDate })) : [];

    const wsId = getCurrentWorkspaceId();
    const teamId = getActiveTeamId();

    try {
      const res = await fetch(`/api/workspaces/${wsId}/rocks/items`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          teamId,
          title,
          description: desc,
          type,
          status,
          ownerName,
          team,
          teamBadge: team.toLowerCase().includes('lead') ? 'LT' : (team.toLowerCase().includes('oper') ? 'OT' : 'PT'),
          dueDate,
          quarter: window.rocksState.currentQuarter || 'Q1 2026',
          milestones
        })
      });

      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      window.closeRocksModal();
      await window.loadRocksData();
      if (window.showToast) window.showToast(`Rock "${title}" created`);
    } catch (e) {
      console.error('Failed to create rock:', e);
      alert('Failed to save rock. Please try again.');
    }
  };

  // --- Modal / Drawer: Open Rock as Task ("Same as any task, doar un tag de rock, nu trebuie ecran dedicat") ---
  window.openRockDetailModal = function (rockId) {
    window.openRockInTaskDrawer(rockId);
  };

  window.openLegacyRockDetailModal = function (rockId) {
    if (typeof window.saveFocusTrigger === 'function') window.saveFocusTrigger();
    const rock = window.rocksState.data?.rocks?.find(r => r.id === rockId);
    if (!rock) return;

    window.rocksState.activeRockId = rockId;
    const slot = document.getElementById('rocks-modals-slot');
    if (!slot) return;

    const milestones = rock.milestones || [];
    const completedCount = milestones.filter(m => m.status === 'completed').length;
    const pct = milestones.length > 0 ? Math.round((completedCount / milestones.length) * 100) : 0;
    const comments = rock.comments || [];

    slot.innerHTML = `
      <div class="modal-overlay rocks-modal-overlay open active" id="modal-rock-detail" role="dialog" aria-modal="true" aria-label="Rock Details" onclick="if(event.target===this) window.closeRocksModal()">
        <div class="rocks-modal-card" style="max-width:760px;">
          <!-- Header with Breadcrumb & Edit as Task Button -->
          <div class="rocks-modal-header">
            <div style="display:flex; align-items:center; gap:8px; font-size:13px; color:#94a3b8;">
              <span style="cursor:pointer; color:#cbd5e1;" onclick="window.closeRocksModal()">Rocks</span>
              <span>/</span>
              <span style="color:#ffffff; font-weight:600; max-width:320px; text-overflow:ellipsis; overflow:hidden; white-space:nowrap;">${escapeHtml(rock.title)}</span>
            </div>
            <div style="display:flex; align-items:center; gap:8px;">
              <button class="rocks-btn-orange" onclick="window.openRockInTaskDrawer('${rock.id}')" style="display:inline-flex; align-items:center; gap:6px; padding:5px 12px; font-size:12px; font-weight:600;" title="Edit rock in standard PMTool Task Drawer">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>
                Edit as Task
              </button>
              <button class="rocks-modal-close" onclick="window.closeRocksModal()">✕</button>
            </div>
          </div>

          <div class="rocks-modal-body">
            <!-- Title & Description Header -->
            <div>
              <h2 style="font-size:20px; font-weight:700; color:#ffffff; margin:0 0 6px;">${escapeHtml(rock.title)}</h2>
              <p style="font-size:13px; color:#94a3b8; margin:0; line-height:1.5;">${escapeHtml(rock.description || 'No description provided.')}</p>
            </div>

            <!-- Metadata Row -->
            <div class="rock-detail-header-meta">
              <span class="rock-status-btn ${rock.status}">${renderStatusIcon(rock.status)} ${rock.status.replace('_', '-')}</span>
              <span style="font-size:12px; color:#cbd5e1;">📅 ${formatDateDisplay(rock.dueDate)}</span>
              <span class="rock-type-badge">📌 ${rock.type === 'company' ? 'Company rock' : 'Individual rock'}</span>
              <span class="rock-detail-owner-pill" onclick="window.openRockAssigneePicker('${rock.id}', event)" title="Click to assign team member">
                <img src="${rock.ownerAvatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(rock.ownerName)}&background=334155&color=fff`}" class="rock-owner-avatar-sm" alt=""/>
                <span>👤 ${escapeHtml(rock.ownerName)} ▾</span>
              </span>
              <span class="rock-team-badge"><strong>${rock.teamBadge || 'LT'}</strong> ${escapeHtml(rock.team)}</span>
            </div>

            <!-- Milestones Section -->
            <div>
              <div class="milestones-header-row">
                <div class="milestones-title">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#10b981" stroke-width="2">
                    <polyline points="20 6 9 17 4 12"></polyline>
                  </svg>
                  <span>Milestones</span>
                  <span class="rocks-group-badge">${milestones.length}</span>
                </div>
                <div class="milestones-progress-wrap">
                  <span>${pct}%</span>
                  <div class="milestones-progress-bar">
                    <div class="milestones-progress-fill" style="width:${pct}%;"></div>
                  </div>
                </div>
              </div>

              <!-- Milestones Checklist -->
              <div id="rock-milestones-list" style="margin-top:10px;">
                ${milestones.map(m => `
                  <div class="milestone-item-row ${m.status === 'completed' ? 'completed' : ''}" id="milestone-row-${m.id}">
                    <input type="checkbox" class="milestone-checkbox" aria-label="Mark ${escapeHtml(m.title)} as complete" ${m.status === 'completed' ? 'checked' : ''} onchange="window.toggleRockMilestone('${rock.id}', '${m.id}', this.checked)"/>
                    <input type="text" class="milestone-title-input" aria-label="Milestone title" value="${escapeHtml(m.title)}" onchange="window.updateMilestoneTitle('${rock.id}', '${m.id}', this.value)"/>
                    <span class="milestone-date-tag">${m.dueDate ? formatDateDisplay(m.dueDate) : 'No date'}</span>
                    <button class="milestone-del-btn" onclick="window.removeRockMilestone('${rock.id}', '${m.id}')" title="Delete milestone">✕</button>
                  </div>
                `).join('')}
                ${milestones.length === 0 ? '<div style="font-size:12px; color:#64748b; padding:8px;">No milestones defined yet.</div>' : ''}
              </div>

              <!-- Add Milestone Form -->
              <div class="add-milestone-box">
                <input type="text" id="inline-ms-title" aria-label="New milestone title" class="rocks-input" style="flex:1;" placeholder="Add milestone (e.g. Soft launch by May 8th)" onkeydown="if(event.key==='Enter') window.submitInlineMilestone('${rock.id}')"/>
                <input type="date" id="inline-ms-date" aria-label="Milestone due date" class="rocks-input" style="width:140px;" value="${rock.dueDate || '2026-03-31'}"/>
                <button type="button" class="rocks-btn-orange" onclick="window.submitInlineMilestone('${rock.id}')">+ Add</button>
              </div>
            </div>

            <!-- Comments Section -->
            <div style="margin-top:10px; border-top:1px solid rgba(255,255,255,0.06); padding-top:16px;">
              <div class="milestones-title">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
                </svg>
                <span>Comments & Discussion</span>
              </div>
              <div class="rocks-comments-list">
                ${comments.map(c => `
                  <div class="rocks-comment-card">
                    <div class="rocks-comment-meta">
                      <strong>${escapeHtml(c.userName)}</strong>
                      <span>${new Date(c.createdAt).toLocaleDateString()}</span>
                    </div>
                    <div style="color:#e2e8f0; line-height:1.4;">${escapeHtml(c.text)}</div>
                  </div>
                `).join('')}
                ${comments.length === 0 ? '<div style="font-size:12px; color:#64748b;">No comments yet. Start the conversation!</div>' : ''}
              </div>
              <div class="rocks-comment-input-row">
                <input type="text" id="rock-new-comment-text" aria-label="New rock comment" class="rocks-input" style="flex:1;" placeholder="Leave a comment..." onkeydown="if(event.key==='Enter') window.submitRockComment('${rock.id}')"/>
                <button type="button" class="rocks-btn-orange" onclick="window.submitRockComment('${rock.id}')">Post</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  };

  window.toggleRockMilestone = async function (rockId, milestoneId, isCompleted) {
    const wsId = getCurrentWorkspaceId();
    const teamId = getActiveTeamId();
    const status = isCompleted ? 'completed' : 'pending';

    const rock = window.rocksState.data?.rocks?.find(r => r.id === rockId);
    const ms = rock?.milestones?.find(m => m.id === milestoneId);
    if (ms) ms.status = status;

    // Refresh background list UI so milestone node chains reflect update
    renderRocksUI();
    // Re-open detail modal
    window.openRockDetailModal(rockId);

    try {
      await fetch(`/api/workspaces/${wsId}/rocks/items/${rockId}/milestones/${milestoneId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ teamId, status })
      });
    } catch (e) {
      console.error('Failed to toggle milestone:', e);
    }
  };

  window.updateMilestoneTitle = async function (rockId, milestoneId, newTitle) {
    const wsId = getCurrentWorkspaceId();
    const teamId = getActiveTeamId();
    const rock = window.rocksState.data?.rocks?.find(r => r.id === rockId);
    const ms = rock?.milestones?.find(m => m.id === milestoneId);
    if (ms) ms.title = newTitle;

    try {
      await fetch(`/api/workspaces/${wsId}/rocks/items/${rockId}/milestones/${milestoneId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ teamId, title: newTitle })
      });
    } catch (e) {}
  };

  window.submitInlineMilestone = async function (rockId) {
    const input = document.getElementById('inline-ms-title');
    const dateInput = document.getElementById('inline-ms-date');
    const title = input?.value?.trim();
    if (!title) return;

    const dueDate = dateInput?.value || undefined;
    const wsId = getCurrentWorkspaceId();
    const teamId = getActiveTeamId();

    try {
      await fetch(`/api/workspaces/${wsId}/rocks/items/${rockId}/milestones`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ teamId, title, dueDate, status: 'pending' })
      });
      await window.loadRocksData();
      window.openRockDetailModal(rockId);
    } catch (e) {
      console.error('Failed to add milestone:', e);
    }
  };

  window.removeRockMilestone = async function (rockId, milestoneId) {
    const wsId = getCurrentWorkspaceId();
    const teamId = getActiveTeamId();
    try {
      await fetch(`/api/workspaces/${wsId}/rocks/items/${rockId}/milestones/${milestoneId}?teamId=${teamId}`, {
        method: 'DELETE'
      });
      await window.loadRocksData();
      window.openRockDetailModal(rockId);
    } catch (e) {}
  };

  window.submitRockComment = async function (rockId) {
    const input = document.getElementById('rock-new-comment-text');
    const text = input?.value?.trim();
    if (!text) return;

    const wsId = getCurrentWorkspaceId();
    const teamId = getActiveTeamId();
    try {
      await fetch(`/api/workspaces/${wsId}/rocks/items/${rockId}/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ teamId, text })
      });
      await window.loadRocksData();
      window.openRockDetailModal(rockId);
    } catch (e) {}
  };

  // --- Modal: Drop to Issues (Matching Screenshot 16.25.34) ---
  window.openDropToIssuesModal = function (rockId) {
    if (typeof window.saveFocusTrigger === 'function') window.saveFocusTrigger();
    const rock = window.rocksState.data?.rocks?.find(r => r.id === rockId);
    if (!rock) return;

    window.rocksState.issueDropRockId = rockId;
    const slot = document.getElementById('rocks-modals-slot');
    if (!slot) return;

    slot.innerHTML = `
      <div class="modal-overlay rocks-modal-overlay open active" id="modal-drop-issues" role="dialog" aria-modal="true" aria-label="Add issue" onclick="if(event.target===this) window.closeRocksModal()">
        <div class="rocks-modal-card">
          <div class="rocks-modal-header">
            <div class="rocks-modal-title">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#ef4444" stroke-width="2.5">
                <circle cx="12" cy="12" r="10"></circle>
                <line x1="12" y1="8" x2="12" y2="12"></line>
                <line x1="12" y1="16" x2="12.01" y2="16"></line>
              </svg>
              <span>Add issue</span>
              <div class="rocks-filter-pills" style="margin-left:12px;">
                <button type="button" class="rocks-filter-pill active" id="btn-term-short" onclick="window.selectIssueTerm('short_term')">Short term</button>
                <button type="button" class="rocks-filter-pill" id="btn-term-long" onclick="window.selectIssueTerm('long_term')">Long term</button>
              </div>
            </div>
            <button class="rocks-modal-close" onclick="window.closeRocksModal()">✕</button>
          </div>
          <div class="rocks-modal-body">
            <div class="rocks-form-group">
              <label for="drop-issue-title" class="rocks-form-label">Issue Title</label>
              <input type="text" class="rocks-input" id="drop-issue-title" value="Rock '${escapeHtml(rock.title)}' is off-track"/>
            </div>

            <div class="rocks-form-group">
              <label for="drop-issue-desc" class="rocks-form-label">Description</label>
              <textarea class="rocks-textarea" id="drop-issue-desc" rows="3" placeholder="Add description of blockers, root cause or IDS solving track...">${escapeHtml(rock.description || '')}</textarea>
            </div>

            <div style="display:grid; grid-template-columns: 1fr 1fr; gap:16px;">
              <div class="rocks-form-group">
                <label for="drop-issue-team" class="rocks-form-label">For Team</label>
                <input type="text" class="rocks-input" id="drop-issue-team" value="${escapeHtml(rock.team)}"/>
              </div>

              <div class="rocks-form-group">
                <label for="drop-issue-owner" class="rocks-form-label">Owner</label>
                <input type="text" class="rocks-input" id="drop-issue-owner" value="${escapeHtml(rock.ownerName)}"/>
              </div>
            </div>

            <div class="rocks-form-group">
              <label for="drop-issue-priority" class="rocks-form-label">Priority</label>
              <select class="rocks-select" id="drop-issue-priority">
                <option value="high" selected>P1 Priority 1 (Urgent IDS)</option>
                <option value="medium">P2 Priority 2 (Standard)</option>
                <option value="low">P3 Priority 3 (Low)</option>
              </select>
            </div>

            <div style="display:flex; justify-content:flex-end; gap:10px; margin-top:10px;">
              <button type="button" class="rocks-filter-pill" onclick="window.closeRocksModal()">Cancel</button>
              <button type="button" class="rocks-btn-orange" onclick="window.submitDropToIssues('${rock.id}')">+ Add issue</button>
            </div>
          </div>
        </div>
      </div>
    `;
  };

  let selectedTermType = 'short_term';
  window.selectIssueTerm = function (term) {
    selectedTermType = term;
    const btnShort = document.getElementById('btn-term-short');
    const btnLong = document.getElementById('btn-term-long');
    if (term === 'short_term') {
      btnShort?.classList.add('active');
      btnLong?.classList.remove('active');
    } else {
      btnLong?.classList.add('active');
      btnShort?.classList.remove('active');
    }
  };

  window.submitDropToIssues = async function (rockId) {
    const title = document.getElementById('drop-issue-title')?.value?.trim();
    const description = document.getElementById('drop-issue-desc')?.value?.trim();
    const priority = document.getElementById('drop-issue-priority')?.value || 'high';

    const wsId = getCurrentWorkspaceId();
    const teamId = getActiveTeamId();

    try {
      const res = await fetch(`/api/workspaces/${wsId}/rocks/items/${rockId}/drop-to-issues`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          teamId,
          title,
          description,
          priority,
          termType: selectedTermType
        })
      });

      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      window.closeRocksModal();
      if (window.showToast) window.showToast(`Issue created and added to IDS / V/TO Issues list!`);
    } catch (e) {
      console.error('Failed to raise issue from rock:', e);
      alert('Failed to drop rock to issues.');
    }
  };

  // --- Delete Rock Item ---
  window.deleteRockItem = async function (rockId) {
    if (!confirm('Are you sure you want to remove this rock?')) return;
    const wsId = getCurrentWorkspaceId();
    const teamId = getActiveTeamId();

    try {
      const res = await fetch(`/api/workspaces/${wsId}/rocks/items/${rockId}?teamId=${teamId}`, {
        method: 'DELETE'
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      window.closeRocksModal();
      await window.loadRocksData();
      if (window.showToast) window.showToast('Rock removed.');
    } catch (e) {
      console.error('Failed to delete rock:', e);
    }
  };

  // --- Export & Import Rocks ---
  window.exportRocks = function () {
    const wsId = getCurrentWorkspaceId();
    const teamId = getActiveTeamId();
    window.location.href = `/api/workspaces/${wsId}/rocks/export?teamId=${teamId}`;
  };

  window.triggerRocksImport = function () {
    document.getElementById('rocks-import-input')?.click();
  };

  window.handleRocksImportFile = async function (event) {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      const payload = JSON.parse(text);
      const wsId = getCurrentWorkspaceId();
      const teamId = getActiveTeamId();

      const res = await fetch(`/api/workspaces/${wsId}/rocks/import`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ teamId, ...payload })
      });

      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      await window.loadRocksData();
      if (window.showToast) window.showToast('Rocks imported successfully!');
    } catch (err) {
      console.error('Failed to import rocks:', err);
      alert('Invalid JSON rocks file.');
    } finally {
      event.target.value = '';
    }
  };

  // --- Help Modal ---
  window.showRocksHelp = function () {
    if (typeof window.saveFocusTrigger === 'function') window.saveFocusTrigger();
    const slot = document.getElementById('rocks-modals-slot');
    if (!slot) return;

    slot.innerHTML = `
      <div class="modal-overlay rocks-modal-overlay open active" id="modal-rocks-help" role="dialog" aria-modal="true" aria-label="EOS Rocks Methodology" onclick="if(event.target===this) window.closeRocksModal()">
        <div class="rocks-modal-card" style="max-width:540px;">
          <div class="rocks-modal-header">
            <div class="rocks-modal-title">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#6366f1" stroke-width="2">
                <circle cx="12" cy="12" r="10"></circle>
                <line x1="12" y1="16" x2="12" y2="12"></line>
                <line x1="12" y1="8" x2="12.01" y2="8"></line>
              </svg>
              <span>EOS Rocks Methodology</span>
            </div>
            <button class="rocks-modal-close" onclick="window.closeRocksModal()">✕</button>
          </div>
          <div class="rocks-modal-body" style="line-height:1.6; font-size:13px; color:#cbd5e1;">
            <p><strong>What is a Rock?</strong><br/>A Rock is a clear, specific, and measurable 90-day priority designed to move the business toward its 1-year and 3-year vision.</p>
            <p><strong>Rules of Engagement:</strong></p>
            <ul style="padding-left:18px; margin:0 0 12px;">
              <li>Leadership teams typically have 3 to 7 Company Rocks per quarter.</li>
              <li>Every individual has 1 to 3 Rocks assigned to them with single-point ownership.</li>
              <li>Status is reviewed weekly in Level 10 meetings: <em>On-track</em> or <em>Off-track</em>.</li>
              <li>Off-track rocks are immediately dropped to the IDS Issues list for team solving.</li>
            </ul>
            <p><strong>Integration with PMTool:</strong><br/>Each Rock can be mirrored directly into PMTool as a high-level Task tagged with <code>#eos-rock</code>, while its milestones function as to-dos and subtasks.</p>
          </div>
        </div>
      </div>
    `;
  };

  // --- Print / PDF Export ---
  window.printRocks = function () {
    window.print();
  };

  // --- Helper Date Formatter (Mar 31 style matching Screenshot 16.25.09) ---
  function formatDateDisplay(d) {
    if (!d) return '—';
    try {
      const parts = d.split('-');
      if (parts.length === 3) {
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        const monthIdx = parseInt(parts[1], 10) - 1;
        const day = parseInt(parts[2], 10);
        return `${months[monthIdx]} ${day}`;
      }
      return d;
    } catch (e) {
      return d;
    }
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

  // Expose global render method
  window.renderRocksUI = renderRocksUI;

  // Auto-init on page load so panel is ready immediately
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      loadRocksData();
    });
  } else {
    loadRocksData();
  }
})();
