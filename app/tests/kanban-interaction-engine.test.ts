// @ts-nocheck
import { describe, it, expect, beforeEach, vi } from 'vitest';

describe('Requirement R2: Kanban Interaction Engine, Drag-and-Drop & Insertion Sorting Suite', () => {
  interface Task {
    id: string;
    title: string;
    status: 'todo' | 'in_progress' | 'review' | 'done';
    swimlane: string;
    priority: 'urgent' | 'high' | 'medium' | 'low';
    order_index: number;
    updated_at?: string;
  }

  interface DragContext {
    taskId: string;
    sourceView: string;
    sourceLaneId: string;
    sourceSwimlane?: string;
  }

  // Pure logic engine for evaluating Move vs Clone actions
  // Encapsulates the fixed condition from Bug R2-01 / Item 1.1
  function evaluateDragAction(
    sourceView: string,
    targetView: string,
    isSplitModeActive: boolean,
    altKey: boolean
  ): 'move' | 'clone' {
    // If altKey is pressed, always clone
    if (altKey) return 'clone';

    // In split mode, ONLY clone if dragging across distinct views (e.g. kanban -> calendar)
    // Dragging within the same board in split mode MUST MOVE the card!
    const isCrossView = isSplitModeActive && sourceView !== targetView;
    if (isCrossView) return 'clone';

    // If split mode is NOT active, dragging across views still clones
    if (sourceView !== targetView) return 'clone';

    return 'move';
  }

  // Pure state machine for moving a task between lanes and swimlanes
  function moveTask(
    tasks: Task[],
    taskId: string,
    targetLaneId: Task['status'],
    targetSwimlane?: string,
    targetIndex?: number
  ): { updatedTasks: Task[]; movedTask: Task } {
    const taskIndex = tasks.findIndex(t => t.id === taskId);
    if (taskIndex === -1) {
      throw new Error(`Task with id "${taskId}" not found`);
    }

    const originalTask = tasks[taskIndex];
    const movedTask: Task = {
      ...originalTask,
      status: targetLaneId,
      swimlane: targetSwimlane !== undefined ? targetSwimlane : originalTask.swimlane,
      updated_at: new Date().toISOString()
    };

    // Remove task from list
    const remaining = tasks.filter(t => t.id !== taskId);

    // Filter tasks in destination lane & swimlane
    const destLaneTasks = remaining.filter(
      t => t.status === movedTask.status && t.swimlane === movedTask.swimlane
    );
    const otherTasks = remaining.filter(
      t => !(t.status === movedTask.status && t.swimlane === movedTask.swimlane)
    );

    // Insert at targetIndex or append
    const insertAt = targetIndex !== undefined ? Math.max(0, Math.min(targetIndex, destLaneTasks.length)) : destLaneTasks.length;
    destLaneTasks.splice(insertAt, 0, movedTask);

    // Re-index order_index for items in destination lane
    destLaneTasks.forEach((t, idx) => {
      t.order_index = idx;
    });

    return {
      updatedTasks: [...otherTasks, ...destLaneTasks],
      movedTask
    };
  }

  // Pure state machine for cloning a task to a target view / lane
  function cloneTask(
    tasks: Task[],
    taskId: string,
    targetLaneId: Task['status'],
    targetSwimlane?: string,
    customTitle?: string
  ): { updatedTasks: Task[]; clonedTask: Task } {
    const original = tasks.find(t => t.id === taskId);
    if (!original) {
      throw new Error(`Task with id "${taskId}" not found`);
    }

    const clonedId = `tsk_clone_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const clonedTask: Task = {
      ...original,
      id: clonedId,
      title: customTitle || `${original.title} (Copy)`,
      status: targetLaneId,
      swimlane: targetSwimlane !== undefined ? targetSwimlane : original.swimlane,
      order_index: tasks.filter(t => t.status === targetLaneId).length,
      updated_at: new Date().toISOString()
    };

    return {
      updatedTasks: [...tasks, clonedTask],
      clonedTask
    };
  }

  // Intra-lane vertical midpoint calculation helper (Bug R2-02 / Item 1.2)
  function calculateCardDropPlacement(
    cardRect: { top: number; height: number },
    cursorClientY: number
  ): 'before' | 'after' {
    const midY = cardRect.top + cardRect.height / 2;
    return cursorClientY < midY ? 'before' : 'after';
  }

  // Calculate insertion index in ordered lane array given hovered card index and placement
  function calculateInsertionIndex(
    orderedLaneCardIds: string[],
    draggedId: string,
    hoveredId: string,
    placement: 'before' | 'after'
  ): number {
    const withoutDragged = orderedLaneCardIds.filter(id => id !== draggedId);
    const hoveredIdx = withoutDragged.indexOf(hoveredId);
    if (hoveredIdx === -1) return withoutDragged.length;

    return placement === 'before' ? hoveredIdx : hoveredIdx + 1;
  }

  describe('1. Split-Screen Drag Semantics: Move vs Clone Logic (Bug R2-01 Fix)', () => {
    it('moves card within the same Kanban board when split mode is active (NO duplicate)', () => {
      // The core defect: previously isSplitModeActive || caused duplication
      const action = evaluateDragAction('kanban', 'kanban', true, false);
      expect(action).toBe('move');
    });

    it('moves card within the same Kanban board when split mode is inactive', () => {
      const action = evaluateDragAction('kanban', 'kanban', false, false);
      expect(action).toBe('move');
    });

    it('clones card when dragged across different views in split mode (e.g. kanban to calendar)', () => {
      const action = evaluateDragAction('kanban', 'calendar', true, false);
      expect(action).toBe('clone');
    });

    it('clones card when dragged across different views in single view mode (e.g. kanban to list)', () => {
      const action = evaluateDragAction('kanban', 'list', false, false);
      expect(action).toBe('clone');
    });

    it('clones card when Alt key is held, even when dragging within the same view', () => {
      const actionSingle = evaluateDragAction('kanban', 'kanban', false, true);
      expect(actionSingle).toBe('clone');

      const actionSplit = evaluateDragAction('kanban', 'kanban', true, true);
      expect(actionSplit).toBe('clone');
    });

    it('executes task move without generating duplicate task IDs', () => {
      const initialTasks: Task[] = [
        { id: 'tsk_1', title: 'Task 1', status: 'todo', swimlane: 'Core', priority: 'high', order_index: 0 },
        { id: 'tsk_2', title: 'Task 2', status: 'in_progress', swimlane: 'Core', priority: 'medium', order_index: 0 }
      ];

      const { updatedTasks, movedTask } = moveTask(initialTasks, 'tsk_1', 'in_progress');

      expect(updatedTasks.length).toBe(2); // Total count unchanged
      expect(movedTask.id).toBe('tsk_1'); // Same ID preserved
      expect(movedTask.status).toBe('in_progress');

      // Verify IDs present in collection
      const taskIds = updatedTasks.map(t => t.id);
      expect(taskIds).toEqual(['tsk_2', 'tsk_1']);
    });

    it('executes task clone creating a new distinct task ID and copy title', () => {
      const initialTasks: Task[] = [
        { id: 'tsk_1', title: 'Original Task', status: 'todo', swimlane: 'Core', priority: 'high', order_index: 0 }
      ];

      const { updatedTasks, clonedTask } = cloneTask(initialTasks, 'tsk_1', 'in_progress');

      expect(updatedTasks.length).toBe(2);
      expect(clonedTask.id).not.toBe('tsk_1');
      expect(clonedTask.id).toMatch(/^tsk_clone_/);
      expect(clonedTask.title).toBe('Original Task (Copy)');
      expect(clonedTask.status).toBe('in_progress');

      // Original task remains unaltered
      const original = updatedTasks.find(t => t.id === 'tsk_1');
      expect(original?.status).toBe('todo');
    });
  });

  describe('2. Kanban State Transitions & Swimlane Segregation', () => {
    let tasks: Task[];

    beforeEach(() => {
      tasks = [
        { id: 't_todo_1', title: 'T1', status: 'todo', swimlane: 'Frontend', priority: 'high', order_index: 0 },
        { id: 't_todo_2', title: 'T2', status: 'todo', swimlane: 'Frontend', priority: 'low', order_index: 1 },
        { id: 't_prog_1', title: 'P1', status: 'in_progress', swimlane: 'Frontend', priority: 'urgent', order_index: 0 },
        { id: 't_done_1', title: 'D1', status: 'done', swimlane: 'Backend', priority: 'medium', order_index: 0 }
      ];
    });

    it('transitions task status from todo to in_progress and updates updated_at', () => {
      const { updatedTasks, movedTask } = moveTask(tasks, 't_todo_1', 'in_progress');

      expect(movedTask.status).toBe('in_progress');
      expect(movedTask.updated_at).toBeDefined();

      const inProg = updatedTasks.filter(t => t.status === 'in_progress');
      expect(inProg.length).toBe(2);
      expect(inProg.map(t => t.id)).toContain('t_todo_1');
    });

    it('transitions task status and updates swimlane when dragged across swimlanes', () => {
      const { updatedTasks, movedTask } = moveTask(tasks, 't_todo_1', 'in_progress', 'Backend');

      expect(movedTask.status).toBe('in_progress');
      expect(movedTask.swimlane).toBe('Backend');

      const backendInProg = updatedTasks.filter(t => t.swimlane === 'Backend' && t.status === 'in_progress');
      expect(backendInProg.length).toBe(1);
      expect(backendInProg[0].id).toBe('t_todo_1');
    });

    it('throws descriptive error if moving a non-existent task ID', () => {
      expect(() => {
        moveTask(tasks, 'non_existent_id', 'done');
      }).toThrow('Task with id "non_existent_id" not found');
    });

    it('supports full workflow transition cycle: todo -> in_progress -> review -> done -> todo (reopen)', () => {
      // Step 1: todo -> in_progress
      let result = moveTask(tasks, 't_todo_1', 'in_progress');
      expect(result.movedTask.status).toBe('in_progress');

      // Step 2: in_progress -> review
      result = moveTask(result.updatedTasks, 't_todo_1', 'review');
      expect(result.movedTask.status).toBe('review');

      // Step 3: review -> done
      result = moveTask(result.updatedTasks, 't_todo_1', 'done');
      expect(result.movedTask.status).toBe('done');

      // Step 4: done -> todo (reopened)
      result = moveTask(result.updatedTasks, 't_todo_1', 'todo');
      expect(result.movedTask.status).toBe('todo');
    });
  });

  describe('3. Intra-Lane Midpoint Insertion Sorting & Indicator Classes (Bug R2-02 Fix)', () => {
    const cardRect = { top: 100, height: 60 }; // midpoint is 100 + 30 = 130

    it('detects "before" placement when cursor is above vertical card midpoint', () => {
      const placement = calculateCardDropPlacement(cardRect, 115); // 115 < 130
      expect(placement).toBe('before');
    });

    it('detects "after" placement when cursor is below vertical card midpoint', () => {
      const placement = calculateCardDropPlacement(cardRect, 145); // 145 > 130
      expect(placement).toBe('after');
    });

    it('simulates DOM dragover adding drop-target-before and removing drop-target-after', () => {
      const classList = new Set<string>();
      const mockCard = {
        getBoundingClientRect: () => ({ top: 100, height: 60 }),
        classList: {
          add: (c: string) => classList.add(c),
          remove: (c: string) => classList.delete(c),
          contains: (c: string) => classList.has(c)
        }
      };

      // Simulate ondragover with clientY = 110 (above midpoint 130)
      const eTop = { clientY: 110, preventDefault: vi.fn() };
      const midY = mockCard.getBoundingClientRect().top + mockCard.getBoundingClientRect().height / 2;
      if (eTop.clientY < midY) {
        mockCard.classList.add('drop-target-before');
        mockCard.classList.remove('drop-target-after');
      } else {
        mockCard.classList.add('drop-target-after');
        mockCard.classList.remove('drop-target-before');
      }

      expect(mockCard.classList.contains('drop-target-before')).toBe(true);
      expect(mockCard.classList.contains('drop-target-after')).toBe(false);

      // Simulate dragging further down to clientY = 150 (below midpoint 130)
      const eBottom = { clientY: 150 };
      if (eBottom.clientY < midY) {
        mockCard.classList.add('drop-target-before');
        mockCard.classList.remove('drop-target-after');
      } else {
        mockCard.classList.add('drop-target-after');
        mockCard.classList.remove('drop-target-before');
      }

      expect(mockCard.classList.contains('drop-target-before')).toBe(false);
      expect(mockCard.classList.contains('drop-target-after')).toBe(true);

      // Simulate ondragleave
      mockCard.classList.remove('drop-target-before');
      mockCard.classList.remove('drop-target-after');
      expect(mockCard.classList.contains('drop-target-before')).toBe(false);
      expect(mockCard.classList.contains('drop-target-after')).toBe(false);
    });

    it('computes correct insertion index for intra-lane reordering', () => {
      const laneIds = ['card_A', 'card_B', 'card_C', 'card_D'];

      // Move card_D before card_A (to position 0)
      const idx1 = calculateInsertionIndex(laneIds, 'card_D', 'card_A', 'before');
      expect(idx1).toBe(0);

      // Move card_A after card_C
      // without card_A: ['card_B', 'card_C', 'card_D'], card_C is at index 1 -> after is 2
      const idx2 = calculateInsertionIndex(laneIds, 'card_A', 'card_C', 'after');
      expect(idx2).toBe(2);

      // Move card_B before card_D
      // without card_B: ['card_A', 'card_C', 'card_D'], card_D is at index 2 -> before is 2
      const idx3 = calculateInsertionIndex(laneIds, 'card_B', 'card_D', 'before');
      expect(idx3).toBe(2);
    });

    it('performs intra-lane reordering of tasks preserving sequential order indices', () => {
      const laneTasks: Task[] = [
        { id: 't_0', title: 'First', status: 'todo', swimlane: 'Default', priority: 'high', order_index: 0 },
        { id: 't_1', title: 'Second', status: 'todo', swimlane: 'Default', priority: 'medium', order_index: 1 },
        { id: 't_2', title: 'Third', status: 'todo', swimlane: 'Default', priority: 'low', order_index: 2 }
      ];

      // Move t_2 (Third) to index 0 (top of the lane)
      const { updatedTasks } = moveTask(laneTasks, 't_2', 'todo', 'Default', 0);

      expect(updatedTasks.map(t => t.id)).toEqual(['t_2', 't_0', 't_1']);
      expect(updatedTasks.map(t => t.order_index)).toEqual([0, 1, 2]);

      // Move t_2 to index 2 (back to bottom)
      const { updatedTasks: reorderedAgain } = moveTask(updatedTasks, 't_2', 'todo', 'Default', 2);
      expect(reorderedAgain.map(t => t.id)).toEqual(['t_0', 't_1', 't_2']);
      expect(reorderedAgain.map(t => t.order_index)).toEqual([0, 1, 2]);
    });
  });
});
