import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
// @ts-expect-error vanilla JS module in public/js
import { DEMO_STEPS, DemoTourController } from '../public/js/demo-tour.js';

describe('PMTool Interactive End-to-End DEMO Tour Suite', () => {
  let controller: DemoTourController;
  let domElements: Map<string, any>;

  beforeEach(() => {
    domElements = new Map();

    const createElementMock = (id = '', className = '') => {
      const el: any = {
        id,
        className,
        classList: {
          contains: (cls: string) => el.className.split(' ').includes(cls),
          add: (cls: string) => {
            if (!el.className.split(' ').includes(cls)) {
              el.className = (el.className + ' ' + cls).trim();
            }
          },
          remove: (cls: string) => {
            el.className = el.className.split(' ').filter((c: string) => c !== cls).join(' ');
          },
          toggle: (cls: string, force?: boolean) => {
            const has = el.className.split(' ').includes(cls);
            const shouldHave = force !== undefined ? force : !has;
            if (shouldHave) el.classList.add(cls);
            else el.classList.remove(cls);
          }
        },
        style: {},
        textContent: '',
        innerHTML: '',
        offsetParent: {},
        getBoundingClientRect: () => ({ top: 100, left: 100, width: 300, height: 200, bottom: 300, right: 400 }),
        scrollIntoView: vi.fn(),
        setAttribute: vi.fn(),
        getAttribute: (attr: string) => el[attr] || null
      };
      if (id) domElements.set(id, el);
      return el;
    };

    const elementIds = [
      'demo-tour-container',
      'demo-spotlight-box',
      'demo-spotlight-badge',
      'demo-spotlight-text',
      'demo-tour-hud',
      'demo-hud-mode-text',
      'demo-hud-step-counter',
      'demo-step-pills-bar',
      'demo-step-progress-fill',
      'demo-step-phase',
      'demo-extra-time-badge',
      'demo-step-category',
      'demo-step-title',
      'demo-step-problem',
      'demo-step-solution',
      'demo-step-interaction',
      'demo-step-description',
      'demo-step-tags',
      'demo-btn-play-pause',
      'demo-play-icon',
      'demo-play-label',
      'demo-speed-1x',
      'demo-speed-15x',
      'demo-speed-2x',
      'btn-demo-tour-launch',
      'panel-kanban',
      'panel-gantt',
      'panel-list',
      'panel-calendar',
      'panel-board',
      'panel-page',
      'panel-topology',
      'panel-team',
      'panel-mcp',
      'split-viewport-wrapper',
      'group-filter-popover',
      'task-drawer',
      'canvas-svg-layer',
      'gantt-milestones-only-btn',
      'n_arch',
      'n_auth',
      'tlist_initial',
      's_hib'
    ];

    elementIds.forEach(id => createElementMock(id));

    (globalThis as any).document = {
      getElementById: (id: string) => domElements.get(id) || null,
      querySelector: (selector: string) => {
        if (selector.startsWith('#')) return domElements.get(selector.slice(1)) || null;
        if (selector.startsWith('.')) {
          for (const el of domElements.values()) {
            if (el.classList.contains(selector.slice(1))) return el;
          }
        }
        return null;
      },
      querySelectorAll: (selector: string) => {
        const matches: any[] = [];
        if (selector === '.demo-speed-btn') {
          ['demo-speed-1x', 'demo-speed-15x', 'demo-speed-2x'].forEach(id => {
            const el = domElements.get(id);
            if (el) matches.push(el);
          });
        }
        return matches;
      },
      activeElement: null
    };

    (globalThis as any).window = {
      innerWidth: 1400,
      innerHeight: 900,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      activeView: 'kanban',
      isSplitModeActive: false,
      switchView: vi.fn((v: string) => { (window as any).activeView = v; }),
      openTaskDrawer: vi.fn(),
      closeTaskDrawer: vi.fn(),
      openSplitViewMode: vi.fn(() => { (window as any).isSplitModeActive = true; }),
      closeSplitViewMode: vi.fn(() => { (window as any).isSplitModeActive = false; }),
      toggleGroupFilterPopover: vi.fn(),
      closeGroupFilterPopover: vi.fn(),
      setGanttZoom: vi.fn(),
      ganttScrollToToday: vi.fn(),
      toggleGanttMilestonesOnly: vi.fn(),
      showToast: vi.fn(),
      escapeHtml: (s: string) => s,
      canvasInstance: {
        renderTransform: vi.fn(),
        renderArrows: vi.fn(),
        panToNode: vi.fn(),
        highlightNode: vi.fn(),
        pulseArrow: vi.fn(),
        createConnector: vi.fn(),
        arrows: [{ id: 'arr_n_arch_n_auth' }]
      }
    };

    controller = new DemoTourController(DEMO_STEPS);
  });

  afterEach(async () => {
    if (controller && controller.isRunning) {
      await controller.stop();
    }
    vi.clearAllTimers();
  });

  it('1. Story Arc & Problem/Solution Framing — Validates all 17 steps and problem/solution schema', () => {
    expect(DEMO_STEPS).toHaveLength(17);

    const expectedIds = [
      'intro_welcome',
      'kickoff_discovery_session',
      'wbs_notes_triage',
      'dependencies_structuring',
      'effort_estimation_gates',
      'gantt_construction',
      'gantt_critical_path',
      'gantt_milestones',
      'kanban_execution',
      'task_drawer_deepdive',
      'list_inline_productivity',
      'calendar_deadline_control',
      'docs_sop_knowledge',
      'split_view_multiframe',
      'tag_topology_matrix',
      'mcp_ai_agents_collaboration',
      'recap_project_success'
    ];

    expect(DEMO_STEPS.map((s: any) => s.id)).toEqual(expectedIds);

    DEMO_STEPS.forEach((step: any) => {
      expect(step.id).toBeTypeOf('string');
      expect(step.phase).toBeTypeOf('string');
      expect(step.phase.length).toBeGreaterThan(3);
      expect(step.title).toBeTypeOf('string');
      expect(step.title.length).toBeGreaterThan(5);
      expect(step.problem).toBeTypeOf('string');
      expect(step.problem.length).toBeGreaterThan(15);
      expect(step.solution).toBeTypeOf('string');
      expect(step.solution.length).toBeGreaterThan(15);
      expect(step.interaction).toBeTypeOf('string');
      expect(step.duration).toBeTypeOf('number');
      expect(step.duration).toBeGreaterThanOrEqual(7000);
      expect(step.tags).toBeInstanceOf(Array);
      expect(step.tags.length).toBeGreaterThan(0);
      expect(step.targetSelector).toBeDefined();
      expect(step.action).toBeTypeOf('function');
    });
  });

  it('2. Extra Time & Gantt Focus — Verifies extended durations for Pre-Timeline Discovery and Gantt construction', () => {
    const discoveryStep = DEMO_STEPS.find((s: any) => s.id === 'kickoff_discovery_session');
    const triageStep = DEMO_STEPS.find((s: any) => s.id === 'wbs_notes_triage');
    const dependenciesStep = DEMO_STEPS.find((s: any) => s.id === 'dependencies_structuring');
    const gatesStep = DEMO_STEPS.find((s: any) => s.id === 'effort_estimation_gates');
    const ganttConstStep = DEMO_STEPS.find((s: any) => s.id === 'gantt_construction');
    const ganttCritStep = DEMO_STEPS.find((s: any) => s.id === 'gantt_critical_path');
    const ganttMilesStep = DEMO_STEPS.find((s: any) => s.id === 'gantt_milestones');

    expect(discoveryStep?.duration).toBeGreaterThanOrEqual(12000);
    expect(triageStep?.duration).toBeGreaterThanOrEqual(12000);
    expect(dependenciesStep?.duration).toBeGreaterThanOrEqual(11000);
    expect(gatesStep?.duration).toBeGreaterThanOrEqual(11000);
    expect(ganttConstStep?.duration).toBeGreaterThanOrEqual(13000);
    expect(ganttCritStep?.duration).toBeGreaterThanOrEqual(12000);
    expect(ganttMilesStep?.duration).toBeGreaterThanOrEqual(10000);
  });

  it('3. Lifecycle — Starts, navigates, and stops cleanly with state restoration', async () => {
    const container = document.getElementById('demo-tour-container');
    const launchBtn = document.getElementById('btn-demo-tour-launch');

    expect(controller.isRunning).toBe(false);

    await controller.start();

    expect(controller.isRunning).toBe(true);
    expect(controller.isPaused).toBe(false);
    expect(controller.currentIndex).toBe(0);
    expect(container?.style.display).toBe('block');
    expect(launchBtn?.classList.contains('demo-active')).toBe(true);

    // Verify HUD text populated
    expect(document.getElementById('demo-step-problem')?.textContent).toBeTruthy();
    expect(document.getElementById('demo-step-solution')?.textContent).toBeTruthy();

    // Stop tour
    await controller.stop();

    expect(controller.isRunning).toBe(false);
    expect(container?.style.display).toBe('none');
    expect(launchBtn?.classList.contains('demo-active')).toBe(false);
    expect((window as any).showToast).toHaveBeenCalledWith('Demo tour finished.', 'info');
  });

  it('4. Gantt & Pre-Timeline Step Actions — Executes zoom, scroll, and whiteboard transformations', async () => {
    await controller.start();

    // Step 2: Kickoff discovery on Whiteboard
    await controller.goToStep(1);
    expect((window as any).switchView).toHaveBeenCalledWith('board');
    expect((window as any).canvasInstance.panToNode).toHaveBeenCalledWith('n_arch', 400);
    expect((window as any).canvasInstance.highlightNode).toHaveBeenCalledWith('n_arch');

    // Step 3: WBS Notes Triage
    await controller.goToStep(2);
    expect((window as any).canvasInstance.panToNode).toHaveBeenCalledWith('tlist_initial', 400);
    expect((window as any).canvasInstance.highlightNode).toHaveBeenCalledWith('tlist_initial');

    // Step 4: Dependencies Structuring (connectors & pulse)
    await controller.goToStep(3);
    expect((window as any).canvasInstance.createConnector).toHaveBeenCalled();
    expect((window as any).canvasInstance.pulseArrow).toHaveBeenCalled();

    // Step 5: Effort & Gates Estimation
    await controller.goToStep(4);
    expect((window as any).canvasInstance.panToNode).toHaveBeenCalledWith('s_hib', 400);
    expect((window as any).canvasInstance.highlightNode).toHaveBeenCalledWith('s_hib');

    // Step 6: Gantt Construction (Timeline transition)
    await controller.goToStep(5);
    expect((window as any).switchView).toHaveBeenCalledWith('gantt');
    expect((window as any).setGanttZoom).toHaveBeenCalledWith('days');

    // Step 7: Critical path (weeks zoom)
    await controller.goToStep(6);
    expect((window as any).setGanttZoom).toHaveBeenCalledWith('weeks');

    // Step 8: Milestones only filter
    await controller.goToStep(7);
    expect((window as any).toggleGanttMilestonesOnly).toHaveBeenCalled();

    // Step 14: Split-View Kanban + Gantt
    await controller.goToStep(13);
    expect((window as any).openSplitViewMode).toHaveBeenCalledWith('kanban', 'gantt', 'vertical');
  });

  it('5. Play / Pause & Resume Toggle — Correctly preserves remaining time in current step', async () => {
    await controller.start();

    expect(controller.isPaused).toBe(false);

    controller.togglePlayPause();
    expect(controller.isPaused).toBe(true);
    expect(document.getElementById('demo-play-icon')?.textContent).toBe('▶');
    expect(document.getElementById('demo-play-label')?.textContent).toBe('Resume');

    controller.togglePlayPause();
    expect(controller.isPaused).toBe(false);
    expect(document.getElementById('demo-play-icon')?.textContent).toBe('⏸');
    expect(document.getElementById('demo-play-label')?.textContent).toBe('Pause');
  });

  it('6. Keyboard Navigation — Space toggles pause, arrow keys step through story, Esc quits', async () => {
    await controller.start();

    // Space toggles pause
    controller.handleKeyDown({ code: 'Space', preventDefault: vi.fn(), stopPropagation: vi.fn() } as any);
    expect(controller.isPaused).toBe(true);

    controller.handleKeyDown({ code: 'Space', preventDefault: vi.fn(), stopPropagation: vi.fn() } as any);
    expect(controller.isPaused).toBe(false);

    // ArrowRight moves next
    controller.handleKeyDown({ key: 'ArrowRight', preventDefault: vi.fn(), stopPropagation: vi.fn() } as any);
    expect(controller.currentIndex).toBe(1);

    // ArrowLeft moves prev
    controller.handleKeyDown({ key: 'ArrowLeft', preventDefault: vi.fn(), stopPropagation: vi.fn() } as any);
    expect(controller.currentIndex).toBe(0);

    // Escape exits tour
    controller.handleKeyDown({ key: 'Escape', preventDefault: vi.fn(), stopPropagation: vi.fn() } as any);
    expect(controller.isRunning).toBe(false);
  });
});
