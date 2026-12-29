// PMTool — Story-Driven Interactive End-to-End DEMO Tour Controller
// Narrative Scenario: Enterprise Digital Transformation & Edge AI Rollout
// From Preliminary Discovery Kickoff Session -> Structuring Dependencies -> Building Strategic Gantt Timeline -> Agile Execution

export const DEMO_STEPS = [
  {
    id: 'intro_welcome',
    phase: 'PHASE 1: INITIATION & PRE-TIMELINE DISCOVERY',
    category: 'EDGE ARCHITECTURE & WORKSPACE',
    title: 'Prologue: Enterprise Project Challenges & PMTool Vision',
    problem: 'Over 70% of enterprise projects exceed budget or fail due to lack of initial alignment and rigid tools fragmented across spreadsheets, Jira boards, and chat channels.',
    solution: 'PMTool delivers a unified, ultra-fast workspace at the Edge (Cloudflare Isolates + Yjs CRDTs), providing complete visual freedom before enforcing rigid timeline deadlines.',
    interaction: 'Preparing workspace, validating real-time CRDT sync, and performing instant view switching with zero page reloads.',
    duration: 8500,
    tags: ['Cloudflare Isolates', 'Yjs CRDTs', '0ms Cold-Start', 'D1 Distributed SQLite'],
    targetSelector: '.header-mode-nav',
    spotlightText: 'Multi-View Edge Navigation',
    action: async () => {
      if (window.isSplitModeActive) window.closeSplitViewMode?.();
      window.closeTaskDrawer?.();
      window.closeGroupFilterPopover?.();
      window.switchView?.('kanban');
    }
  },
  {
    id: 'kickoff_discovery_session',
    phase: 'PHASE 1: INITIATION & PRE-TIMELINE DISCOVERY',
    category: 'KICKOFF & BRAINSTORMING DISCOVERY',
    title: 'Kickoff Discovery Session: Multidisciplinary Alignment',
    problem: 'In project kickoff hours, each stakeholder speaks a different language: the Architect demands sub-5ms latency, Security requires Zero-Trust, and the PM needs milestone dates. Forcing ideas into rigid tables immediately blocks dialogue and misses critical constraints.',
    solution: 'The infinite Edgeless Whiteboard: a freeform visual canvas where colored sticky notes instantly capture each department’s ideas (Isolate Architecture, Zero-Trust Token, D1 Durability), ensuring no requirement is left behind.',
    interaction: 'Switching to Whiteboard, smoothly centering on the architecture pillar, and activating the radiant spotlight on the first kickoff node.',
    duration: 13000, // EXTRA TIME ALLOCATED - DEEP DIVE
    tags: ['Kickoff Discovery', 'Colored Sticky Notes', 'Preliminary Items', 'Freeform Brainstorming'],
    targetSelector: () => document.getElementById('n_arch') || document.getElementById('panel-board'),
    spotlightText: 'Kickoff Pillars on Whiteboard',
    action: async () => {
      window.switchView?.('board');
      if (window.canvasInstance) {
        window.canvasInstance.renderTransform?.();
        window.canvasInstance.panToNode?.('n_arch', 400);
        window.canvasInstance.highlightNode?.('n_arch');
      }
    }
  },
  {
    id: 'wbs_notes_triage',
    phase: 'PHASE 1: INITIATION & PRE-TIMELINE DISCOVERY',
    category: 'WBS BREAKDOWN & STRUCTURING',
    title: 'Notes Triage: From Brainstorming to WBS Work Packages',
    problem: 'A board full of sticky notes quickly turns into visual clutter if thoughts are not triaged and organized into structured Work Breakdown Structure (WBS) packages with clear acceptance criteria.',
    solution: 'Grouping notes into concrete deliverable lists (Sprint 1 Tasks) and separating the MVP core (D1 Schema, Canvas, Roadmap) from advanced optimizations (0ms Hibernation), establishing a rock-solid Scope Baseline.',
    interaction: 'Panning to the structured task list (Sprint 1 Tasks) and spotlighting work items agreed upon by the entire team.',
    duration: 12500, // EXTRA TIME ALLOCATED - DEEP DIVE
    tags: ['WBS Structure', 'Notes Triage', 'Work Packages', 'Scope Baseline MVP'],
    targetSelector: () => document.getElementById('tlist_initial') || document.getElementById('panel-board'),
    spotlightText: 'WBS Work Packages (Sprint 1)',
    action: async () => {
      window.switchView?.('board');
      if (window.canvasInstance) {
        window.canvasInstance.panToNode?.('tlist_initial', 400);
        window.canvasInstance.highlightNode?.('tlist_initial');
      }
    }
  },
  {
    id: 'dependencies_structuring',
    phase: 'PHASE 1: INITIATION & PRE-TIMELINE DISCOVERY',
    category: 'DEPENDENCIES & CONSTRAINTS MAPPING',
    title: 'Mapping Logical Precedence: What Depends on What Before the Calendar?',
    problem: 'Teams often start drawing schedules before understanding technical constraints. If frontend work begins before the D1 schema or security token exists, the project hits massive engineering roadblocks.',
    solution: 'Smart directional Bézier connectors on the canvas. They establish Finish-to-Start precedence directly in the discovery session, providing complete clarity on sequence before fixing dates.',
    interaction: 'Tracing and pulsing active connectors between Architecture, Security, and Work Packages on the Whiteboard.',
    duration: 12000, // EXTRA TIME ALLOCATED - DEEP DIVE
    tags: ['Preliminary Dependencies', 'Smart Connectors', 'Bézier Trajectories', 'Logical Precedence'],
    targetSelector: () => document.getElementById('canvas-svg-layer') || document.getElementById('panel-board'),
    spotlightText: 'Connectors & Directional Arrows',
    action: async () => {
      window.switchView?.('board');
      if (window.canvasInstance) {
        if (typeof window.canvasInstance.createConnector === 'function') {
          window.canvasInstance.createConnector('n_arch', 'n_auth', '#f59e0b', 'curve', 'solid', 'end', 'Secures');
          window.canvasInstance.createConnector('n_auth', 'tlist_initial', '#10b981', 'curve', 'solid', 'end', 'Unlocks');
        }
        window.canvasInstance.renderArrows?.();
        const arrows = window.canvasInstance.arrows || [];
        if (arrows.length > 0 && typeof window.canvasInstance.pulseArrow === 'function') {
          window.canvasInstance.pulseArrow(arrows[0].id);
        }
      }
    }
  },
  {
    id: 'effort_estimation_gates',
    phase: 'PHASE 1: INITIATION & PRE-TIMELINE DISCOVERY',
    category: 'EFFORT ESTIMATION & VALIDATION GATES',
    title: 'Effort Estimation & Approval Gates (Gate 0: Executive Review)',
    problem: 'Without preliminary effort estimation and clear Go / No-Go decision gates, jumping straight to Gantt produces unrealistic schedules that sponsors cannot validate or commit to.',
    solution: 'Allocating high-level effort estimates to WBS packages and establishing review milestones during discovery, ensuring unanimous agreement before scheduling.',
    interaction: 'Panning across the optimization and durability pillar, validating the full discovery scope before transitioning to Timeline.',
    duration: 11500, // EXTRA TIME ALLOCATED - DEEP DIVE
    tags: ['Effort Estimation', 'Approval Gates', 'Gate 0 Review', 'Gantt Readiness'],
    targetSelector: () => document.getElementById('s_hib') || document.getElementById('panel-board'),
    spotlightText: 'Approval Gates & Effort Estimates',
    action: async () => {
      window.switchView?.('board');
      if (window.canvasInstance) {
        window.canvasInstance.panToNode?.('s_hib', 400);
        window.canvasInstance.highlightNode?.('s_hib');
      }
    }
  },
  {
    id: 'gantt_construction',
    phase: 'PHASE 2: STRATEGIC GANTT TIMELINE',
    category: 'PROJECT TIMELINE CONSTRUCTION',
    title: 'Constructing Gantt Schedules: Transforming Ideas into Time',
    problem: 'Transitioning from raw board ideas to a calendar schedule with firm deadlines is where 70% of project plans collapse due to vague durations and scheduling guesswork.',
    solution: 'The Gantt Timeline automatically translates work packages into interactive duration bars along the time axis, allowing effortless resizing, start/finish adjustments, and calendar day alignment.',
    interaction: 'Switching to Gantt Timeline, enabling Days zoom scale, and auto-scrolling to the Today marker.',
    duration: 13500, // EXTRA TIME ALLOCATED - DEEP DIVE
    tags: ['Gantt Construction', 'Interactive Time Bars', 'Days/Weeks Zoom', 'Timeline Scaling'],
    targetSelector: '#panel-gantt',
    spotlightText: 'Gantt Chart & Time Axis',
    action: async () => {
      window.switchView?.('gantt');
      window.setGanttZoom?.('days');
      setTimeout(() => window.ganttScrollToToday?.(), 150);
    }
  },
  {
    id: 'gantt_critical_path',
    phase: 'PHASE 2: STRATEGIC GANTT TIMELINE',
    category: 'CRITICAL PATH & PRIMAVERA ENGINE',
    title: 'Critical Path & Cascading Auto-Scheduling (Primavera Engine)',
    problem: 'When an early phase slips by 2 days, manually recalculating 50 dependent tasks takes hours and introduces severe scheduling misalignments.',
    solution: 'Cascading auto-scheduling algorithm (Primavera critical path engine). Adjusting any upstream Gantt bar dynamically shifts all downstream dependencies with zero manual calculations.',
    interaction: 'Switching to Weeks zoom scale for high-level executive perspective and spotlighting the Auto-Schedule engine.',
    duration: 12000, // EXTRA TIME ALLOCATED - DEEP DIVE
    tags: ['Primavera Algorithm', 'Critical Path', 'Cascading Auto-Schedule', 'Blocker Prevention'],
    targetSelector: '.gantt-top-toolbar',
    spotlightText: 'Gantt Toolbar & Auto-Scheduling',
    action: async () => {
      window.switchView?.('gantt');
      window.setGanttZoom?.('weeks');
    }
  },
  {
    id: 'gantt_milestones',
    phase: 'PHASE 2: STRATEGIC GANTT TIMELINE',
    category: 'STRATEGIC MILESTONES & DELIVERABLES',
    title: 'Setting & Filtering Key Milestones for Stakeholders',
    problem: 'Executives and investors do not have time to inspect hundreds of subtasks; they need a concise view of approval gates and major deliverable milestones.',
    solution: 'Dedicated Milestones filter (highlighted with golden diamond ◆). Instantly isolates the defining decision and release points of the initiative.',
    interaction: 'Toggling Milestones Only filter in Gantt toolbar and spotlighting golden executive decision diamonds.',
    duration: 10500, // EXTRA TIME ALLOCATED
    tags: ['Milestones ◆', 'Executive Reporting', 'Decision Gates', 'Milestone Filter'],
    targetSelector: '#gantt-milestones-only-btn',
    spotlightText: 'Milestones Filter ◆',
    action: async () => {
      window.switchView?.('gantt');
      const btn = document.getElementById('gantt-milestones-only-btn');
      if (btn && !btn.classList.contains('active')) {
        window.toggleGanttMilestonesOnly?.();
      }
    },
    cleanup: async () => {
      const btn = document.getElementById('gantt-milestones-only-btn');
      if (btn && btn.classList.contains('active')) {
        window.toggleGanttMilestonesOnly?.();
      }
    }
  },
  {
    id: 'kanban_execution',
    phase: 'PHASE 3: AGILE EXECUTION & CONTROL',
    category: 'KANBAN WORKFLOW & SWIMLANES',
    title: 'Transition to Daily Execution (Kanban & Swimlanes)',
    problem: 'Gantt plans often sit forgotten in static files while developers work in another tool. A costly disconnect forms between strategy and day-to-day execution.',
    solution: 'Native 1:1 synchronization via CRDTs. Tasks in Gantt are identical to Kanban cards. When a task status changes to In Progress, the timeline updates live without refreshing.',
    interaction: 'Seamlessly switching to the Kanban board with status columns and project swimlanes.',
    duration: 8500,
    tags: ['1:1 Synchronization', 'Status Columns', 'Multiple Swimlanes', 'Drag & Drop'],
    targetSelector: '#panel-kanban',
    spotlightText: 'Kanban Board & Workflow Columns',
    action: async () => {
      window.switchView?.('kanban');
    }
  },
  {
    id: 'task_drawer_deepdive',
    phase: 'PHASE 3: AGILE EXECUTION & CONTROL',
    category: 'CENTRALIZED TASK DETAILS',
    title: 'Task Anatomy: Checklists, Dependencies & R2 Attachments',
    problem: 'Technical specs get lost in Slack threads and large files expire on costly third-party hosts, leaving engineers without clear requirements.',
    solution: 'Comprehensive slide-out Task Drawer: markdown descriptions, dynamic progress checklists, assignee allocation, priority, and zero-egress large file storage via Cloudflare R2.',
    interaction: 'Opening full task drawer displaying subtasks, dependencies, and collaborative activity log.',
    duration: 9000,
    tags: ['Task Drawer', 'Dynamic Checklists', 'Zero-Egress R2 Storage', 'Audit & Comments'],
    targetSelector: '#task-drawer',
    spotlightText: 'Task Drawer & Full Details',
    action: async () => {
      window.switchView?.('kanban');
      const tasks = window.allLoadedTasks || [];
      const task = (tasks && tasks.length > 0) ? tasks[0] : {
        id: 'demo_task_1',
        title: '[Edge DevOps] Configure Cloudflare Turnstile & Isolate Architecture',
        description: 'Optimize Turnstile verification and secure API endpoints with sub-5ms latency.',
        status: 'in_progress',
        priority: 'high',
        swimlane: 'Frontend UI',
        assignee_name: 'Vlad',
        due_date: new Date(Date.now() + 86400000).toISOString().split('T')[0]
      };
      window.openTaskDrawer?.(task);
    },
    cleanup: async () => {
      window.closeTaskDrawer?.();
    }
  },
  {
    id: 'list_inline_productivity',
    phase: 'PHASE 3: AGILE EXECUTION & CONTROL',
    category: 'SPREADSHEET-STYLE FAST TRIAGE',
    title: 'High-Velocity Triage: Dense Tables & Inline Quick-Add',
    problem: 'Creating small daily tasks through heavy modal dialogs creates friction, causing teams to skip tracking operational details.',
    solution: 'High-density tabular view with direct inline cell editing and quick-add capabilities, auto-assigning next-day calendar scheduling.',
    interaction: 'Switching to List mode and highlighting dense table rows for rapid keyboard-first triage.',
    duration: 8000,
    tags: ['Fast Triage', 'Inline Editing', 'Quick-Add Button', 'Auto 1-Day Scheduling'],
    targetSelector: '#panel-list',
    spotlightText: 'Dense Tables & Quick-Add',
    action: async () => {
      window.closeTaskDrawer?.();
      window.switchView?.('list');
    }
  },
  {
    id: 'calendar_deadline_control',
    phase: 'PHASE 3: AGILE EXECUTION & CONTROL',
    category: 'DEADLINE VISIBILITY & OVERDUE DETECTION',
    title: 'Monthly Calendar & Delivery Deadline Tracking',
    problem: 'Teams often discover delays only after deadlines pass, when it is too late to take corrective action.',
    solution: 'The monthly calendar grid visually emphasizes critical due dates and highlights overdue tasks, providing deep inspection in a single click.',
    interaction: 'Switching to Calendar view and spotlighting monthly distribution of project deliverables.',
    duration: 7500,
    tags: ['Monthly Calendar', 'Overdue Alerts', 'Deadlines', 'Daily Schedule'],
    targetSelector: '#panel-calendar',
    spotlightText: 'Monthly Calendar & Agenda',
    action: async () => {
      window.switchView?.('calendar');
    }
  },
  {
    id: 'docs_sop_knowledge',
    phase: 'PHASE 3: AGILE EXECUTION & CONTROL',
    category: 'KNOWLEDGE BASE & SPECIFICATIONS',
    title: 'Documenting Decisions: Standard Operating Procedures with Live Preview',
    problem: 'Architecture decisions and specs remain trapped in individual memory; team handoffs stall projects due to missing documentation.',
    solution: 'Fully integrated native Markdown document editor with synchronized split-pane real-time preview and auto-saving to Cloudflare D1.',
    interaction: 'Switching to Documents / Page view with split editor and live preview.',
    duration: 7500,
    tags: ['Markdown Editor', 'Live Split Preview', 'Operational SOP', 'Knowledge Base'],
    targetSelector: '#panel-page',
    spotlightText: 'Markdown Editor & SOPs',
    action: async () => {
      window.switchView?.('page');
    }
  },
  {
    id: 'split_view_multiframe',
    phase: 'PHASE 4: MULTI-TASKING & GOVERNANCE',
    category: 'PARALLEL MULTI-FRAME PRODUCTIVITY',
    title: 'Parallel Split-View: Real-Time Kanban + Gantt Alignment',
    problem: 'Constantly switching between execution boards and planning timelines breaks focus and prevents managers from seeing immediate impacts.',
    solution: 'Dual-frame split view: Kanban on the left and Gantt on the right, with a draggable 50/50 splitter and instantaneous two-way synchronization.',
    interaction: 'Activating parallel split-screen (Kanban + Gantt) with responsive divider.',
    duration: 11000, // EXTRA TIME ALLOCATED
    tags: ['Dual Parallel Frames', 'Simultaneous Gantt + Kanban', 'Zero Context Switch', 'Zed Layout'],
    targetSelector: '#split-viewport-wrapper',
    spotlightText: 'Parallel Split-View: Execution + Timeline',
    action: async () => {
      window.openSplitViewMode?.('kanban', 'gantt', 'vertical');
    },
    cleanup: async () => {
      window.closeSplitViewMode?.();
    }
  },
  {
    id: 'tag_topology_matrix',
    phase: 'PHASE 4: MULTI-TASKING & GOVERNANCE',
    category: '4D GOVERNANCE & TAXONOMY',
    title: 'Strategic 4D Topology: Projects, Domains, Roles',
    problem: 'Traditional tag systems degrade into messy, duplicate keyword lists without clear ownership or decision-making hierarchy.',
    solution: 'Rigorous 4D taxonomy matrix: Projects, Business Domains, Risk Tiers, and Decision Roles (COO, AI Agent, PM), ensuring complete governance.',
    interaction: 'Switching to Tag Topology view and highlighting the universal tag matrix.',
    duration: 8000,
    tags: ['4D Taxonomy', 'Executive Roles', 'Operational Domains', 'Clear Governance'],
    targetSelector: '#panel-topology',
    spotlightText: 'Topology & Tag Matrix',
    action: async () => {
      if (window.isSplitModeActive) window.closeSplitViewMode?.();
      window.switchView?.('topology');
    }
  },
  {
    id: 'mcp_ai_agents_collaboration',
    phase: 'PHASE 4: MULTI-TASKING & GOVERNANCE',
    category: 'HUMAN + AI COLLABORATION & MCP PROTOCOL',
    title: 'Hybrid Collaboration with AI Agents & Native MCP Protocol (/mcp)',
    problem: 'Over 30% of team time is lost to administrative overhead: drafting status reports, meeting summaries, and compliance checks.',
    solution: 'Native Model Context Protocol endpoint (/mcp): intelligent agent teammates (Claude, Antigravity, Gemini) query state, audit progress, and invoke JSON-RPC tools autonomously.',
    interaction: 'Switching to the AI Gateway & MCP console, showing the live agent bridge.',
    duration: 8500,
    tags: ['MCP Protocol', 'JSON-RPC Tooling', 'Hybrid AI Agents', 'Zero Trust SSO'],
    targetSelector: '#panel-mcp',
    spotlightText: 'AI Gateway & Native MCP Endpoint',
    action: async () => {
      window.switchView?.('mcp');
    }
  },
  {
    id: 'recap_project_success',
    phase: 'PHASE 4: MULTI-TASKING & GOVERNANCE',
    category: 'PROJECT SUCCESS & PORTABLE DATA',
    title: 'Epilogue: Project Delivered on Time with Zero Edge Overhead',
    problem: 'Lock-in fears from closed proprietary vendors and sluggish legacy servers with cold-start delays.',
    solution: 'PMTool provides full data portability (complete JSON export/import), global edge distribution, and instantaneous real-time sync on Cloudflare Isolates.',
    interaction: 'Returning to main Kanban board and confirming completion of the guided tour.',
    duration: 8000,
    tags: ['Portable Data', 'JSON Export', 'Sub-5ms Latency', 'Alt+D to Replay'],
    targetSelector: '#btn-demo-tour-launch',
    spotlightText: 'Tour Complete — Replay or Explore',
    action: async () => {
      window.switchView?.('kanban');
    }
  }
];

export class DemoTourController {
  constructor(steps = DEMO_STEPS) {
    this.steps = steps;
    this.currentIndex = 0;
    this.isRunning = false;
    this.isPaused = false;
    this.speed = 1.0; // 1x, 1.5x, 2x
    this.baseStepDuration = 8000; // ms default
    this.stepStartTime = 0;
    this.elapsedInStep = 0;
    this.stepTimer = null;
    this.progressInterval = null;
    this.savedState = null;
    this._boundKeyHandler = this.handleKeyDown.bind(this);
    this._boundResizeHandler = this.handleResize.bind(this);
  }

  get currentDuration() {
    const step = this.steps[this.currentIndex];
    const baseDuration = (step && typeof step.duration === 'number') ? step.duration : this.baseStepDuration;
    return Math.round(baseDuration / this.speed);
  }

  async start(startIndex = 0) {
    if (this.isRunning) return;

    this.savedState = {
      activeView: window.activeView || 'kanban',
      isSplit: Boolean(window.isSplitModeActive),
    };

    this.isRunning = true;
    this.isPaused = false;
    this.currentIndex = Math.max(0, Math.min(startIndex, this.steps.length - 1));
    this.elapsedInStep = 0;

    const container = document.getElementById('demo-tour-container');
    if (container) {
      container.style.display = 'block';
    }

    const launchBtn = document.getElementById('btn-demo-tour-launch');
    if (launchBtn) {
      launchBtn.classList.add('demo-active');
    }

    this.renderPills();
    window.addEventListener('keydown', this._boundKeyHandler, true);
    window.addEventListener('resize', this._boundResizeHandler, { passive: true });

    await this.goToStep(this.currentIndex);
  }

  async stop() {
    if (!this.isRunning) return;

    this.clearTimers();
    this.isRunning = false;
    this.isPaused = false;

    // Run cleanup of current step if any
    const curStep = this.steps[this.currentIndex];
    if (curStep && typeof curStep.cleanup === 'function') {
      try {
        await curStep.cleanup();
      } catch (e) {
        console.warn('Demo cleanup warning:', e);
      }
    }

    // Ensure drawers, modals, split view are cleanly closed
    window.closeTaskDrawer?.();
    window.closeGroupFilterPopover?.();
    if (window.isSplitModeActive) {
      window.closeSplitViewMode?.();
    }

    // Hide overlay
    const container = document.getElementById('demo-tour-container');
    if (container) {
      container.style.display = 'none';
    }

    const launchBtn = document.getElementById('btn-demo-tour-launch');
    if (launchBtn) {
      launchBtn.classList.remove('demo-active');
    }

    window.removeEventListener('keydown', this._boundKeyHandler, true);
    window.removeEventListener('resize', this._boundResizeHandler);

    // Return to kanban or previous view
    const targetView = this.savedState?.activeView || 'kanban';
    window.switchView?.(targetView);

    window.showToast?.('Demo tour finished.', 'info');
  }

  togglePlayPause() {
    if (!this.isRunning) {
      this.start();
      return;
    }

    if (this.isPaused) {
      this.resume();
    } else {
      this.pause();
    }
  }

  pause() {
    if (!this.isRunning || this.isPaused) return;
    this.isPaused = true;
    this.elapsedInStep += Date.now() - this.stepStartTime;
    this.clearTimers();
    this.updatePlayPauseUI();
  }

  resume() {
    if (!this.isRunning || !this.isPaused) return;
    this.isPaused = false;
    this.stepStartTime = Date.now();
    this.startTimers();
    this.updatePlayPauseUI();
  }

  setSpeed(speedMultiplier) {
    this.speed = speedMultiplier;
    document.querySelectorAll('.demo-speed-btn').forEach(btn => {
      const isThis = btn.id === `demo-speed-${speedMultiplier === 1.5 ? '15x' : (speedMultiplier + 'x')}`;
      btn.classList.toggle('active', isThis);
    });

    if (this.isRunning && !this.isPaused) {
      // Recalculate remaining time smoothly
      this.clearTimers();
      this.startTimers();
    }
    window.showToast?.(`Presentation speed: ${speedMultiplier}x`, 'info');
  }

  async next() {
    if (!this.isRunning) return;
    const nextIdx = (this.currentIndex + 1) % this.steps.length;
    await this.goToStep(nextIdx);
  }

  async prev() {
    if (!this.isRunning) return;
    const prevIdx = (this.currentIndex - 1 + this.steps.length) % this.steps.length;
    await this.goToStep(prevIdx);
  }

  async restart() {
    await this.goToStep(0);
    if (this.isPaused) this.resume();
  }

  async goToStep(index) {
    this.clearTimers();

    // Run cleanup of previous step
    const prevStep = this.steps[this.currentIndex];
    if (prevStep && prevStep !== this.steps[index] && typeof prevStep.cleanup === 'function') {
      try {
        await prevStep.cleanup();
      } catch (e) {
        console.warn('Demo step cleanup warning:', e);
      }
    }

    this.currentIndex = index;
    this.elapsedInStep = 0;
    this.stepStartTime = Date.now();

    const step = this.steps[index];
    if (!step) return;

    // Execute step action
    if (typeof step.action === 'function') {
      try {
        await step.action();
      } catch (e) {
        console.warn('Demo step action error:', e);
      }
    }

    // Update HUD & pills immediately for instantaneous UI feedback
    this.updateHUD(step);
    this.updatePills();
    this.updatePlayPauseUI();

    // Small delay to let DOM render before spotlight calculation
    setTimeout(() => {
      this.updateSpotlight(step);

      if (!this.isPaused) {
        this.startTimers();
      }
    }, 100);
  }

  startTimers() {
    this.clearTimers();

    const duration = this.currentDuration;
    const remaining = Math.max(200, duration - this.elapsedInStep);

    // Step transition timer
    this.stepTimer = setTimeout(async () => {
      const nextIdx = this.currentIndex + 1;
      if (nextIdx < this.steps.length) {
        await this.goToStep(nextIdx);
      } else {
        // Last step reached, pause in place
        this.pause();
      }
    }, remaining);

    // Progress bar update loop (60fps animation)
    const progressFill = document.getElementById('demo-step-progress-fill');
    this.progressInterval = setInterval(() => {
      if (this.isPaused) return;
      const currentElapsed = this.elapsedInStep + (Date.now() - this.stepStartTime);
      const percent = Math.min(100, Math.max(0, (currentElapsed / duration) * 100));
      if (progressFill) {
        progressFill.style.width = `${percent}%`;
      }
    }, 35);
  }

  clearTimers() {
    if (this.stepTimer) {
      clearTimeout(this.stepTimer);
      this.stepTimer = null;
    }
    if (this.progressInterval) {
      clearInterval(this.progressInterval);
      this.progressInterval = null;
    }
  }

  updateHUD(step) {
    const phaseEl = document.getElementById('demo-step-phase');
    const extraTimeEl = document.getElementById('demo-extra-time-badge');
    const categoryEl = document.getElementById('demo-step-category');
    const titleEl = document.getElementById('demo-step-title');
    const problemEl = document.getElementById('demo-step-problem');
    const solutionEl = document.getElementById('demo-step-solution');
    const interactionEl = document.getElementById('demo-step-interaction');
    const tagsEl = document.getElementById('demo-step-tags');
    const counterEl = document.getElementById('demo-hud-step-counter');

    if (phaseEl) phaseEl.textContent = step.phase || 'PROJECT PHASE';
    if (categoryEl) categoryEl.textContent = step.category || 'PMTOOL FEATURE';
    if (titleEl) titleEl.textContent = step.title || '';

    // Extra Time Badge
    if (extraTimeEl) {
      const isExtra = typeof step.duration === 'number' && step.duration >= 10000;
      extraTimeEl.style.display = isExtra ? 'inline-flex' : 'none';
      if (isExtra) {
        extraTimeEl.textContent = `⏱ DEEP DIVE (${Math.round(step.duration / 1000)}s)`;
      }
    }

    // Problem & Solution
    if (problemEl) problemEl.textContent = step.problem || '';
    if (solutionEl) solutionEl.textContent = step.solution || '';
    if (interactionEl) interactionEl.textContent = step.interaction || '';

    if (counterEl) counterEl.textContent = `Step ${this.currentIndex + 1} of ${this.steps.length}`;

    if (tagsEl && step.tags) {
      tagsEl.innerHTML = step.tags.map(t => `<span class="demo-tag-pill">${window.escapeHtml?.(t) || t}</span>`).join('');
    }
  }

  updatePlayPauseUI() {
    const playBtn = document.getElementById('demo-btn-play-pause');
    const iconEl = document.getElementById('demo-play-icon');
    const labelEl = document.getElementById('demo-play-label');
    const modeTextEl = document.getElementById('demo-hud-mode-text');

    if (this.isPaused) {
      if (iconEl) iconEl.textContent = '▶';
      if (labelEl) labelEl.textContent = 'Resume';
      if (modeTextEl) modeTextEl.textContent = 'PAUSED (Press Play or Space)';
      playBtn?.classList.add('paused');
    } else {
      if (iconEl) iconEl.textContent = '⏸';
      if (labelEl) labelEl.textContent = 'Pause';
      if (modeTextEl) modeTextEl.textContent = 'DEMO AUTOPLAY ACTIVE';
      playBtn?.classList.remove('paused');
    }
  }

  renderPills() {
    const bar = document.getElementById('demo-step-pills-bar');
    if (!bar) return;

    bar.innerHTML = this.steps.map((step, idx) => {
      const isPast = idx < this.currentIndex;
      const isCurrent = idx === this.currentIndex;
      const statusClass = isCurrent ? 'current' : (isPast ? 'completed' : '');
      const safeTitle = (window.escapeHtml?.(step.title) || step.title).replace(/"/g, '&quot;');
      return `<button class="demo-step-dot ${statusClass}" data-step-index="${idx}" onclick="window.goToDemoStep(${idx})" title="Step ${idx + 1}: ${safeTitle}"></button>`;
    }).join('');
  }

  updatePills() {
    document.querySelectorAll('.demo-step-dot').forEach(dot => {
      const idx = parseInt(dot.getAttribute('data-step-index'), 10);
      dot.classList.toggle('current', idx === this.currentIndex);
      dot.classList.toggle('completed', idx < this.currentIndex);
    });
  }

  updateSpotlight(step) {
    const spotlight = document.getElementById('demo-spotlight-box');
    const badgeText = document.getElementById('demo-spotlight-text');
    if (!spotlight) return;

    if (badgeText && step.spotlightText) {
      badgeText.textContent = step.spotlightText;
    }

    let el = null;
    if (typeof step.targetSelector === 'function') {
      el = step.targetSelector();
    } else if (typeof step.targetSelector === 'string') {
      el = document.querySelector(step.targetSelector);
    }

    if (!el || el.offsetParent === null) {
      // Element not in DOM or not visible: softly hide spotlight
      spotlight.style.opacity = '0';
      return;
    }

    // Check if element is inside viewport or needs soft scroll
    const rect = el.getBoundingClientRect();
    if (rect.top < 0 || rect.bottom > window.innerHeight) {
      try {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } catch (e) {
        // fallback
      }
    }

    const updatedRect = el.getBoundingClientRect();
    const padding = 8;
    const top = Math.max(0, updatedRect.top - padding);
    const left = Math.max(0, updatedRect.left - padding);
    const width = Math.min(window.innerWidth - left, updatedRect.width + padding * 2);
    const height = Math.min(window.innerHeight - top, updatedRect.height + padding * 2);

    spotlight.style.top = `${top}px`;
    spotlight.style.left = `${left}px`;
    spotlight.style.width = `${Math.max(40, width)}px`;
    spotlight.style.height = `${Math.max(30, height)}px`;
    spotlight.style.opacity = '1';
  }

  handleKeyDown(e) {
    if (!this.isRunning) return;

    // Ignore if typing in text input/textarea
    const isInput = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName) || document.activeElement?.isContentEditable;
    if (isInput) return;

    if (e.code === 'Space') {
      e.preventDefault();
      e.stopPropagation();
      this.togglePlayPause();
      return;
    }

    if (e.key === 'ArrowRight') {
      e.preventDefault();
      e.stopPropagation();
      this.next();
      return;
    }

    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      e.stopPropagation();
      this.prev();
      return;
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      this.stop();
      return;
    }
  }

  handleResize() {
    if (!this.isRunning) return;
    const step = this.steps[this.currentIndex];
    if (step) {
      this.updateSpotlight(step);
    }
  }
}

// Global Singleton Instance
export const demoTourInstance = new DemoTourController(DEMO_STEPS);

export function initDemoTour() {
  window.demoTourInstance = demoTourInstance;
  window.startDemoTour = (stepIndex = 0) => demoTourInstance.start(stepIndex);
  window.stopDemoTour = () => demoTourInstance.stop();
  window.toggleDemoPlayPause = () => demoTourInstance.togglePlayPause();
  window.nextDemoStep = () => demoTourInstance.next();
  window.prevDemoStep = () => demoTourInstance.prev();
  window.restartDemoTour = () => demoTourInstance.restart();
  window.setDemoSpeed = (speed) => demoTourInstance.setSpeed(speed);
  window.goToDemoStep = (index) => demoTourInstance.goToStep(index);
}
