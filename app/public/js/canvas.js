/**
 * PMTool — AFFiNE-Grade Edgeless Whiteboard Canvas Engine
 * Infinite 2D Pan/Zoom, Multi-Sheet / Pages Management,
 * Sticky Notes (6 colors), Shapes (Rect, Circle, Diamond, Triangle, Frame),
 * Task List Units (interactive checklists with Workspace Task sync),
 * Image Nodes & Clipboard Image Copy/Paste, Project/Swimlane Allocation,
 * Dynamic Curved Bezier Arrows, Standalone Text Blocks, Task Embeds,
 * Freehand Brush & Highlighter, Eraser, Multi-node Dragging & Resizing,
 * and Real-Time Yjs CRDT Synchronization.
 */

export function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

export class EndlessCanvas {
  constructor(viewportEl, worldEl, svgLayerEl, gridLayerEl) {
    this.viewport = viewportEl;
    this.world = worldEl;
    this.svgLayer = svgLayerEl;
    this.gridLayer = gridLayerEl;

    this.camera = { x: 0, y: 0, zoom: 1 };
    this.activeTool = 'select'; // 'select' | 'hand' | 'text' | 'note' | 'rect' | 'circle' | 'diamond' | 'triangle' | 'frame' | 'tasklist' | 'image' | 'arrow' | 'pen' | 'highlighter' | 'eraser'
    this.selectedElement = null;
    this.selectedElements = new Set();
    this.isMarqueeSelecting = false;
    this.marqueeStartScreen = { x: 0, y: 0 };
    this.marqueeStartWorld = { x: 0, y: 0 };
    this.noteColor = 'yellow';
    this.strokeColor = this.getThemeBrandColor();
    this.strokeWidth = 2.5;
    this.isMultiplayerActive = true;

    if (typeof window !== 'undefined') {
      window.addEventListener('themechange', (e) => this.handleThemeChange(e));
      window.addEventListener('themechanged', (e) => this.handleThemeChange(e));
    }

    // Multi-Sheet Management
    this.sheets = new Map();
    this.activeSheetId = 'sheet_main';
    this.sheets.set('sheet_main', {
      id: 'sheet_main',
      name: 'Main Canvas',
      elements: new Map(),
      strokes: [],
      arrows: [],
      camera: { x: 0, y: 0, zoom: 1 }
    });

    this.elements = this.sheets.get('sheet_main').elements;
    this.strokes = this.sheets.get('sheet_main').strokes;
    this.arrows = this.sheets.get('sheet_main').arrows;

    this.isPanning = false;
    this.panStart = { x: 0, y: 0 };
    this.isDrawing = false;
    this.currentStrokePoints = [];
    this.currentStrokeEl = null;

    this.arrowStartNode = null;
    this.selectedArrowId = null;
    this.isConnecting = false;
    this.connectingFromId = null;
    this.connectingStartSide = null;
    this.mouseWorldPos = { x: 0, y: 0 };

    this.onUpdateHook = null;
    this.onAwarenessHook = null;
    this.onOpenTaskDetail = null;
    this.onSheetsChange = null;
    this.onConvertTaskList = null;

    this._eventListeners = [];
    this._collabInterval = null;

    this.initDefs();
    this.initLassoSelection();
    this.initCollaboratorsPresence();
    this.initEvents();
    this.initTouchGestures();
    this.initPasteHandler();
    this.renderTransform();
  }

  destroy() {
    if (this._collabInterval) {
      clearInterval(this._collabInterval);
      this._collabInterval = null;
    }
    if (this._tweenRaf) {
      cancelAnimationFrame(this._tweenRaf);
      this._tweenRaf = null;
    }
    this._eventListeners.forEach(({ target, type, handler, options }) => {
      try {
        target.removeEventListener(type, handler, options);
      } catch (e) {}
    });
    this._eventListeners = [];
  }

  _addListener(target, type, handler, options) {
    if (!target) return;
    target.addEventListener(type, handler, options);
    this._eventListeners.push({ target, type, handler, options });
  }

  initDefs() {
    if (this.svgLayer && !this.svgLayer.getAttribute('viewBox')) {
      this.svgLayer.setAttribute('viewBox', '-20000 -20000 40000 40000');
    }
    let defs = this.svgLayer.querySelector('defs');
    if (!defs) {
      defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
      defs.innerHTML = `
        <marker id="arrowhead" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto">
          <polygon points="0 1, 8 4, 0 7" fill="${this.strokeColor || '#9ece6a'}" />
        </marker>
        <marker id="arrowhead-start" markerWidth="8" markerHeight="8" refX="2" refY="4" orient="auto-start-reverse">
          <polygon points="0 1, 8 4, 0 7" fill="${this.strokeColor || '#9ece6a'}" />
        </marker>
        <marker id="arrowhead-blue" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto">
          <polygon points="0 1, 8 4, 0 7" fill="#38bdf8" />
        </marker>
        <marker id="arrowhead-start-blue" markerWidth="8" markerHeight="8" refX="2" refY="4" orient="auto-start-reverse">
          <polygon points="0 1, 8 4, 0 7" fill="#38bdf8" />
        </marker>
        <marker id="arrowhead-mint" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto">
          <polygon points="0 1, 8 4, 0 7" fill="#34d399" />
        </marker>
        <marker id="arrowhead-start-mint" markerWidth="8" markerHeight="8" refX="2" refY="4" orient="auto-start-reverse">
          <polygon points="0 1, 8 4, 0 7" fill="#34d399" />
        </marker>
        <marker id="arrowhead-coral" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto">
          <polygon points="0 1, 8 4, 0 7" fill="#f87171" />
        </marker>
        <marker id="arrowhead-start-coral" markerWidth="8" markerHeight="8" refX="2" refY="4" orient="auto-start-reverse">
          <polygon points="0 1, 8 4, 0 7" fill="#f87171" />
        </marker>
        <marker id="arrowhead-purple" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto">
          <polygon points="0 1, 8 4, 0 7" fill="#c084fc" />
        </marker>
        <marker id="arrowhead-start-purple" markerWidth="8" markerHeight="8" refX="2" refY="4" orient="auto-start-reverse">
          <polygon points="0 1, 8 4, 0 7" fill="#c084fc" />
        </marker>
      `;
      this.svgLayer.prepend(defs);
    }
  }

  initLassoSelection() {
    let marquee = this.viewport.querySelector('.canvas-lasso-marquee');
    if (!marquee) {
      marquee = document.createElement('div');
      marquee.className = 'canvas-lasso-marquee';
      marquee.style.position = 'absolute';
      marquee.style.display = 'none';
      marquee.style.border = '1.5px dashed var(--brand-amber)';
      marquee.style.background = 'rgba(245, 158, 11, 0.08)';
      marquee.style.borderRadius = '3px';
      marquee.style.pointerEvents = 'none';
      marquee.style.zIndex = '50';
      this.viewport.appendChild(marquee);
    }
    this.marqueeEl = marquee;
  }

  initCollaboratorsPresence() {
    let layer = this.world.querySelector('.canvas-collaborators-layer');
    if (!layer) {
      layer = document.createElement('div');
      layer.className = 'canvas-collaborators-layer';
      layer.style.position = 'absolute';
      layer.style.inset = '0';
      layer.style.pointerEvents = 'none';
      layer.style.zIndex = '35';
      this.world.appendChild(layer);
    }
    this.collaboratorsLayer = layer;
    if (!this.collaborators) this.collaborators = new Map();
  }

  updatePeerCursor(userId, name, color, x, y) {
    if (!this.collaboratorsLayer || !userId) return;

    if (x === null || y === null) {
      this.removePeerCursor(userId);
      return;
    }

    let el = document.getElementById(`collab_${userId}`);
    if (!el) {
      el = document.createElement('div');
      el.className = 'collab-cursor';
      el.id = `collab_${userId}`;
      el.style.position = 'absolute';
      el.style.pointerEvents = 'none';
      el.style.transition = 'left 0.15s ease-out, top 0.15s ease-out';
      el.innerHTML = `
        <svg width="18" height="18" viewBox="0 0 24 24" fill="${escapeHtml(color || '#f59e0b')}" stroke="#090b0e" stroke-width="1.5" style="filter:drop-shadow(0 2px 4px rgba(0,0,0,0.4));">
          <path d="M3 3l7 18 3-7 7-3L3 3z" />
        </svg>
        <div style="background:${escapeHtml(color || '#f59e0b')}; color:#fff; font-size:10px; font-weight:700; padding:2px 7px; border-radius:4px; margin-left:14px; margin-top:-6px; white-space:nowrap; box-shadow:0 2px 8px rgba(0,0,0,0.3); display:inline-block;">
          ${escapeHtml(name || 'Colleague')}
        </div>
      `;
      this.collaboratorsLayer.appendChild(el);
    }

    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    this.collaborators.set(userId, { name, color, x, y, lastSeen: Date.now() });
  }

  removePeerCursor(userId) {
    const el = document.getElementById(`collab_${userId}`);
    if (el) el.remove();
    this.collaborators?.delete(userId);
  }

  toggleCollaboratorsPresence() {
    if (!this.collaboratorsLayer) {
      this.initCollaboratorsPresence();
    }
    const layer = this.collaboratorsLayer;
    const currentlyVisible = layer.style.display !== 'none';
    const nextActive = !currentlyVisible;
    layer.style.display = nextActive ? '' : 'none';
    return nextActive;
  }

  // Multi-Sheet Canvas Capabilities
  getSheets() {
    return Array.from(this.sheets.values()).map(s => ({ id: s.id, name: s.name, active: s.id === this.activeSheetId }));
  }

  createSheet(name = 'New Canvas Sheet') {
    const sheetId = `sheet_${Math.random().toString(36).substring(2, 9)}`;
    const newSheet = {
      id: sheetId,
      name,
      elements: new Map(),
      strokes: [],
      arrows: [],
      camera: { x: 0, y: 0, zoom: 1 }
    };
    this.sheets.set(sheetId, newSheet);
    this.switchSheet(sheetId);
    if (this.onSheetsChange) this.onSheetsChange(this.getSheets());
    return newSheet;
  }

  // Durable whiteboard state: plain-JSON snapshot of every sheet, so the
  // board survives reload. Restored element objects already have the exact
  // shape the render*Dom painters expect, keyed by stable ids (arrows
  // resolve against them on switchSheet).
  serializeWhiteboard() {
    const sheets = [];
    for (const s of this.sheets.values()) {
      sheets.push({
        id: s.id, name: s.name, camera: { ...(s.camera || { x: 0, y: 0, zoom: 1 }) },
        elements: Array.from((s.elements || new Map()).values()),
        strokes: s.strokes || [], arrows: s.arrows || [],
      });
    }
    return { v: 1, activeSheetId: this.activeSheetId, sheets };
  }

  restoreWhiteboard(state) {
    try {
      if (!state || state.v !== 1 || !Array.isArray(state.sheets) || state.sheets.length === 0) return false;
      this._restoring = true;
      const map = new Map();
      for (const s of state.sheets) {
        if (!s || !s.id) continue;
        map.set(s.id, {
          id: s.id, name: s.name || 'Sheet',
          elements: new Map((s.elements || []).filter(e => e && e.id).map(e => [e.id, e])),
          strokes: Array.isArray(s.strokes) ? s.strokes : [],
          arrows: Array.isArray(s.arrows) ? s.arrows : [],
          camera: s.camera || { x: 0, y: 0, zoom: 1 },
        });
      }
      if (map.size === 0) return false;
      this.sheets = map;
      this.switchSheet(map.has(state.activeSheetId) ? state.activeSheetId : map.keys().next().value);
      return true;
    } catch (e) {
      return false;
    } finally {
      this._restoring = false;
    }
  }

  switchSheet(targetSheetId) {
    if (!this.sheets.has(targetSheetId)) return;

    // 1. Save current active sheet camera & data
    const cur = this.sheets.get(this.activeSheetId);
    if (cur) {
      cur.camera = { ...this.camera };
    }

    // 2. Clear DOM World, foreign-sheet strokes & SVG Arrows.
    // NOTE: the shared #canvas-svg-layer lives INSIDE world (it inherits the
    // pan/zoom transform). Wiping it via innerHTML destroys the layer the
    // painters hold a reference to, silently killing all arrow/stroke
    // rendering for the rest of the session — so preserve it explicitly.
    this.deselect();
    for (const child of Array.from(this.world.children)) {
      if (child.id !== 'canvas-svg-layer') child.remove();
    }
    this.svgLayer = document.getElementById('canvas-svg-layer') || this.svgLayer;
    const arrowsGroup = document.getElementById('svg-arrows-group');
    if (arrowsGroup) arrowsGroup.innerHTML = '';
    // Stroke paths live directly under svgLayer: drop every rendered stroke so
    // the previous sheet's ink never leaks into the new sheet, then re-render
    // this sheet's own strokes below.
    this.svgLayer.querySelectorAll('path.canvas-stroke').forEach(p => p.remove());

    // 3. Switch pointers
    this.activeSheetId = targetSheetId;
    const target = this.sheets.get(targetSheetId);
    this.elements = target.elements;
    this.strokes = target.strokes;
    this.arrows = target.arrows;
    this.camera = { ...target.camera };

    // 4. Re-populate DOM elements for target sheet
    for (const [id, data] of this.elements.entries()) {
      if (data.type === 'note') {
        this.renderNoteDom(data);
      } else if (data.type === 'shape') {
        this.renderShapeDom(data);
      } else if (data.type === 'text') {
        this.renderTextDom(data);
      } else if (data.type === 'task') {
        this.renderTaskNodeDom(data);
      } else if (data.type === 'tasklist') {
        this.renderTaskListDom(data);
      } else if (data.type === 'image') {
        this.renderImageNodeDom(data);
      } else if (data.type === 'doc') {
        this.renderDocCardDom(data);
      }
    }

    // 5. Rebuild the presence layer (world.innerHTML destroyed it) and repaint
    //    this sheet's own strokes + arrows, restoring known peer cursors.
    this.initCollaboratorsPresence();
    if (this.collaborators) {
      for (const [userId, peer] of this.collaborators.entries()) {
        if (peer && peer.x !== null && peer.x !== undefined && peer.y !== null && peer.y !== undefined) {
          this.updatePeerCursor(userId, peer.name, peer.color, peer.x, peer.y);
        }
      }
    }
    this.renderTransform();
    this.renderStrokes();
    this.renderArrows();
    if (this.onSheetsChange) this.onSheetsChange(this.getSheets());
  }

  renderStrokes() {
    if (!this.svgLayer || !document.contains(this.svgLayer)) {
      this.svgLayer = document.getElementById('canvas-svg-layer');
    }
    if (!this.svgLayer) return;
    this.svgLayer.querySelectorAll('path.canvas-stroke').forEach(p => p.remove());
    for (const stroke of (this.strokes || [])) {
      if (!stroke || !Array.isArray(stroke.points) || stroke.points.length < 2) continue;
      const isHigh = stroke.tool === 'highlighter';
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('class', 'canvas-stroke');
      path.dataset.sheetId = this.activeSheetId;
      path.setAttribute('stroke', isHigh ? 'rgba(245, 158, 11, 0.4)' : (stroke.color || '#f59e0b'));
      path.setAttribute('stroke-width', isHigh ? '18' : String(stroke.width || 2.5));
      path.setAttribute('stroke-linecap', 'round');
      path.setAttribute('stroke-linejoin', 'round');
      path.setAttribute('fill', 'none');
      this.updateSvgPath(path, stroke.points);
      this.svgLayer.appendChild(path);
    }
  }

  renameSheet(sheetId, newName) {
    const sheet = this.sheets.get(sheetId);
    if (sheet && newName.trim()) {
      sheet.name = newName.trim();
      if (this.onSheetsChange) this.onSheetsChange(this.getSheets());
    }
  }

  deleteSheet(sheetId) {
    if (this.sheets.size <= 1) return false;
    this.sheets.delete(sheetId);
    if (this.activeSheetId === sheetId) {
      const nextId = this.sheets.keys().next().value;
      this.switchSheet(nextId);
    } else {
      if (this.onSheetsChange) this.onSheetsChange(this.getSheets());
    }
    return true;
  }

  setTool(tool) {
    this.activeTool = tool;
    this.viewport.classList.remove('panning', 'crosshair', 'eraser-mode');
    if (tool === 'hand') this.viewport.classList.add('panning');
    if (tool === 'eraser') this.viewport.classList.add('eraser-mode');
    if (['pen', 'highlighter', 'arrow', 'note', 'text', 'rect', 'circle', 'diamond', 'triangle', 'frame', 'tasklist'].includes(tool)) {
      this.viewport.classList.add('crosshair');
    }
  }

  setNoteColor(color) { this.noteColor = color; }
  setStrokeColor(color) { this.strokeColor = color; }

  getThemeBrandColor() {
    if (typeof window !== 'undefined' && window.getComputedStyle && document.documentElement) {
      const brand = window.getComputedStyle(document.documentElement).getPropertyValue('--brand-amber').trim();
      if (brand) return brand;
    }
    return '#9ece6a';
  }

  getContrastColor(bgColor) {
    if (!bgColor) return 'var(--text-primary)';
    if (bgColor.startsWith('var(')) return 'var(--text-primary)';
    let hex = bgColor.replace('#', '');
    if (hex.length === 3) hex = hex.split('').map(c => c + c).join('');
    if (hex.length === 6) {
      const r = parseInt(hex.substring(0, 2), 16);
      const g = parseInt(hex.substring(2, 4), 16);
      const b = parseInt(hex.substring(4, 6), 16);
      const yiq = (r * 299 + g * 587 + b * 114) / 1000;
      return yiq >= 128 ? '#111827' : '#f8fafc';
    }
    return 'var(--text-primary)';
  }

  handleThemeChange(e) {
    const newBrand = this.getThemeBrandColor();
    const oldBrand = this.strokeColor;
    this.strokeColor = newBrand;

    this.refreshThemeMarkers(newBrand);

    if (this.arrows && this.arrows.length > 0) {
      let updated = false;
      this.arrows.forEach(a => {
        if (!a.color || a.color === oldBrand || a.color === '#f59e0b') {
          a.color = newBrand;
          updated = true;
        }
      });
      if (updated && typeof this.renderArrows === 'function') {
        this.renderArrows();
      }
    }
  }

  refreshThemeMarkers(color) {
    if (!this.svgLayer || !document.contains(this.svgLayer)) {
      this.svgLayer = document.getElementById('canvas-svg-layer');
    }
    if (this.svgLayer) {
      this.getMarkerUrl(color, false);
      this.getMarkerUrl(color, true);
    }
  }

  screenToWorld(screenX, screenY) {
    if (!this.viewport) return { x: screenX, y: screenY };
    const rect = this.viewport.getBoundingClientRect();
    const zoom = Math.max(0.05, this.camera.zoom);
    const x = (screenX - rect.left - this.camera.x) / zoom;
    const y = (screenY - rect.top - this.camera.y) / zoom;
    return { x, y };
  }

  renderTransform() {
    const tx = Math.round(this.camera.x * 100) / 100;
    const ty = Math.round(this.camera.y * 100) / 100;
    const zoom = Math.round(this.camera.zoom * 1000) / 1000;
    this.world.style.transform = `translate(${tx}px, ${ty}px) scale(${zoom})`;
    const dotSize = Math.max(12, Math.round(24 * zoom));
    this.gridLayer.style.backgroundSize = `${dotSize}px ${dotSize}px`;
    this.gridLayer.style.backgroundPosition = `${tx}px ${ty}px`;

    const zoomText = document.getElementById('zoom-level-text');
    if (zoomText) zoomText.innerText = `${Math.round(zoom * 100)}%`;

    this.updateMinimap();
    if (this.selectedElement) {
      this.updateActionToolbarPosition();
    }
    if (this.selectedArrowId) {
      this.updateArrowToolbarPosition();
    }
  }

  updateMinimap() {
    const vpBox = document.getElementById('minimap-viewport');
    const minimap = document.getElementById('canvas-minimap');
    if (!vpBox || !minimap) return;

    const scaleX = 160 / 3200;
    const scaleY = 100 / 2000;

    const vpW = (this.viewport.clientWidth || 800) / this.camera.zoom;
    const vpH = (this.viewport.clientHeight || 600) / this.camera.zoom;
    const vpX = -this.camera.x / this.camera.zoom;
    const vpY = -this.camera.y / this.camera.zoom;

    const boxW = Math.max(12, Math.min(160, vpW * scaleX));
    const boxH = Math.max(8, Math.min(100, vpH * scaleY));
    const boxX = Math.max(0, Math.min(160 - boxW, (vpX + 1000) * scaleX));
    const boxY = Math.max(0, Math.min(100 - boxH, (vpY + 800) * scaleY));

    vpBox.style.width = `${boxW}px`;
    vpBox.style.height = `${boxH}px`;
    vpBox.style.left = `${boxX}px`;
    vpBox.style.top = `${boxY}px`;
    this.renderArrows();
  }

  setZoom(newZoom, anchorX, anchorY) {
    const clamped = Math.max(0.15, Math.min(3.5, newZoom));
    if (anchorX === undefined || anchorY === undefined) {
      const rect = this.viewport.getBoundingClientRect();
      anchorX = rect.width / 2;
      anchorY = rect.height / 2;
    }

    const worldBefore = {
      x: (anchorX - this.camera.x) / this.camera.zoom,
      y: (anchorY - this.camera.y) / this.camera.zoom,
    };

    this.camera.zoom = clamped;
    this.camera.x = anchorX - worldBefore.x * clamped;
    this.camera.y = anchorY - worldBefore.y * clamped;
    this.renderTransform();
  }

  tweenCamera(targetX, targetY, targetZoom, durationMs = 320) {
    if (this._tweenRaf) cancelAnimationFrame(this._tweenRaf);
    const startX = this.camera.x;
    const startY = this.camera.y;
    const startZoom = this.camera.zoom;
    const startTime = performance.now();

    const step = (currentTime) => {
      const elapsed = currentTime - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      const ease = 1 - Math.pow(1 - progress, 3);

      this.camera.x = startX + (targetX - startX) * ease;
      this.camera.y = startY + (targetY - startY) * ease;
      this.camera.zoom = startZoom + (targetZoom - startZoom) * ease;
      this.renderTransform();

      if (progress < 1) {
        this._tweenRaf = requestAnimationFrame(step);
      } else {
        this._tweenRaf = null;
      }
    };

    this._tweenRaf = requestAnimationFrame(step);
  }

  zoomIn() { this.setZoom(this.camera.zoom * 1.2); }
  zoomOut() { this.setZoom(this.camera.zoom / 1.2); }
  zoomReset() { this.tweenCamera(0, 0, 1, 280); }

  panToNode(nodeId, durationMs = 380) {
    const el = document.getElementById(nodeId);
    if (!el) return;
    const data = this.elements.get(nodeId);
    const left = data ? data.x : (parseFloat(el.style.left) || 0);
    const top = data ? data.y : (parseFloat(el.style.top) || 0);
    const width = el.offsetWidth || 250;
    const height = el.offsetHeight || 120;

    const vpRect = this.viewport.getBoundingClientRect();
    const centerX = left + width / 2;
    const centerY = top + height / 2;

    const targetX = (vpRect.width / 2) - centerX * this.camera.zoom;
    const targetY = (vpRect.height / 2) - centerY * this.camera.zoom;
    this.tweenCamera(targetX, targetY, this.camera.zoom, durationMs);
  }

  highlightNode(nodeId) {
    const el = document.getElementById(nodeId);
    if (!el) return;
    el.classList.add('node-lineage-glow');
    setTimeout(() => {
      el.classList.remove('node-lineage-glow');
    }, 1800);
  }

  pulseArrow(arrowId) {
    if (!arrowId) return;
    const group = document.querySelector(`.svg-arrow-group[data-arrow-id="${arrowId}"]`);
    if (!group) return;
    group.classList.add('pulsing');
    setTimeout(() => {
      group.classList.remove('pulsing');
    }, 2400);
  }

  showQuickSpawn(screenX, screenY, fromId) {
    this.closeQuickSpawn();
    const vpRect = this.viewport.getBoundingClientRect();
    const relX = screenX - vpRect.left;
    const relY = screenY - vpRect.top;
    const worldPos = this.screenToWorld(screenX, screenY);

    const fromEl = document.getElementById(fromId);
    let fromTitle = 'Previous Step';
    if (fromEl) {
      const titleEl = fromEl.querySelector('.task-card-title, .canvas-card-title, .shape-text, .sticky-note-text');
      if (titleEl && titleEl.textContent) fromTitle = titleEl.textContent.trim();
    }

    const popover = document.createElement('div');
    popover.className = 'canvas-quick-spawn-popover';
    popover.id = 'canvas-quick-spawn-popover';
    popover.style.left = `${Math.min(vpRect.width - 250, Math.max(10, relX - 110))}px`;
    popover.style.top = `${Math.min(vpRect.height - 120, Math.max(10, relY + 10))}px`;

    popover.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:2px;">
        <span style="font-size:11px; font-weight:700; color:var(--accent-sky, #38bdf8); display:inline-flex; align-items:center; gap:4px;">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="13 17 18 12 13 7"></polyline><polyline points="6 17 11 12 6 7"></polyline></svg>
          Next Step Flow
        </span>
        <button type="button" class="btn-ghost quick-spawn-close-btn" style="padding:0 4px; font-size:12px; color:var(--text-muted); cursor:pointer; background:none; border:none;">✕</button>
      </div>
      <input type="text" class="search-input quick-spawn-input" placeholder="Name next step..." style="height:32px; font-size:12px; padding:0 8px; width:100%;">
      <div style="display:flex; gap:6px; margin-top:2px;">
        <button type="button" class="btn-primary quick-spawn-task-btn" style="flex:1; height:28px; font-size:11.5px; justify-content:center; padding:0 6px;">+ Task</button>
        <button type="button" class="btn-secondary quick-spawn-note-btn" style="height:28px; font-size:11.5px; justify-content:center; padding:0 8px;">+ Note</button>
      </div>
    `;

    this.viewport.appendChild(popover);
    const input = popover.querySelector('.quick-spawn-input');
    input.focus();

    const doCreate = (type = 'task') => {
      const title = input.value.trim() || (type === 'task' ? 'Next Deliverable' : 'Note');
      this.closeQuickSpawn();
      let newNode;
      if (type === 'task') {
        const taskId = `tsk_${Math.random().toString(36).substring(2, 9)}`;
        const cleanFromTitle = fromTitle.length > 30 ? (fromTitle.substring(0, 28) + '...') : fromTitle;
        const taskObj = {
          id: taskId,
          title,
          status: 'todo',
          priority: 'low',
          tags: JSON.stringify(['Whiteboard', `from: ${cleanFromTitle}`])
        };
        newNode = this.createTaskNode(Math.round(worldPos.x - 120), Math.round(worldPos.y - 20), taskObj, `tcard_${taskId}`);
      } else {
        newNode = this.createStickyNote(Math.round(worldPos.x - 100), Math.round(worldPos.y - 20), title, '#fed7aa');
      }

      if (newNode && fromId) {
        newNode.classList.add('just-spawned');
        this.createConnector(fromId, newNode.id, '#38bdf8', 'curve');
        if (window.showToast) window.showToast(`Spawned & linked: "${title}"`, 'success');
      }
    };

    popover.querySelector('.quick-spawn-task-btn').onclick = () => doCreate('task');
    popover.querySelector('.quick-spawn-note-btn').onclick = () => doCreate('note');
    popover.querySelector('.quick-spawn-close-btn').onclick = () => this.closeQuickSpawn();

    input.onkeydown = (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        doCreate('task');
      } else if (e.key === 'Escape') {
        this.closeQuickSpawn();
      }
    };

    const onDocClick = (e) => {
      if (!popover.contains(e.target)) {
        this.closeQuickSpawn();
        document.removeEventListener('pointerdown', onDocClick);
      }
    };
    setTimeout(() => {
      document.addEventListener('pointerdown', onDocClick);
    }, 50);
  }

  closeQuickSpawn() {
    document.getElementById('canvas-quick-spawn-popover')?.remove();
  }

  fitToScreen() {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    this.elements.forEach(el => {
      minX = Math.min(minX, el.x);
      minY = Math.min(minY, el.y);
      maxX = Math.max(maxX, el.x + (el.width || 240));
      maxY = Math.max(maxY, el.y + (el.height || 160));
    });
    // Freehand strokes live outside elements: include every ink point so the
    // viewport really frames the whole sheet.
    (this.strokes || []).forEach(stroke => {
      (stroke.points || []).forEach(p => {
        if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) {
          minX = Math.min(minX, p.x);
          minY = Math.min(minY, p.y);
          maxX = Math.max(maxX, p.x);
          maxY = Math.max(maxY, p.y);
        }
      });
    });
    // Connector curves can overshoot their endpoint nodes: include geometry.
    (this.arrows || []).forEach(arrow => {
      try {
        const from = this.elements.get(arrow.fromId);
        const to = this.elements.get(arrow.toId);
        if (!from || !to) return;
        const geom = this.calculateConnectorGeometry(
          { left: from.x, top: from.y, width: from.width || 180, height: from.height || 90 },
          { left: to.x, top: to.y, width: to.width || 180, height: to.height || 90 },
          arrow.mode || 'curve'
        );
        if (geom) {
          const pts = [
            { x: geom.startX, y: geom.startY },
            { x: geom.endX, y: geom.endY },
            { x: geom.cx1, y: geom.cy1 },
            { x: geom.cx2, y: geom.cy2 },
          ];
          pts.forEach(p => {
            if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) {
              minX = Math.min(minX, p.x);
              minY = Math.min(minY, p.y);
              maxX = Math.max(maxX, p.x);
              maxY = Math.max(maxY, p.y);
            }
          });
        }
      } catch (e) {}
    });
    if (!Number.isFinite(minX)) {
      this.tweenCamera(0, 0, 1, 280);
      return;
    }
    const padding = 80;
    const contentW = Math.max(100, maxX - minX + (padding * 2));
    const contentH = Math.max(100, maxY - minY + (padding * 2));
    const vpW = this.viewport.clientWidth || 800;
    const vpH = this.viewport.clientHeight || 600;
    const zoom = Math.min(1.5, Math.max(0.2, Math.min(vpW / contentW, vpH / contentH)));
    const targetX = (vpW / 2) - ((minX + maxX) / 2) * zoom;
    const targetY = (vpH / 2) - ((minY + maxY) / 2) * zoom;
    this.tweenCamera(targetX, targetY, zoom, 350);
  }

  initEvents() {
    this.isSpacePressed = false;

    this._addListener(window, 'keydown', (e) => {
      const isEditing = e.target.matches('input, textarea, [contenteditable="true"]');
      if (isEditing) return;

      if (e.code === 'Space' && !this.isSpacePressed) {
        this.isSpacePressed = true;
        if (this.viewport && this.activeTool !== 'hand') {
          this.viewport.style.cursor = 'grab';
        }
      }

      const isCanvasVisible = document.getElementById('panel-board')?.classList.contains('active');
      if (!isCanvasVisible) return;

      // Escape: Cancel active arrow connection or deselect
      if (e.code === 'Escape') {
        if (this.arrowStartNode || this.selectedArrowId || this.isConnecting) {
          this.deselect();
          return;
        }
      }

      // Quick Branching: Tab -> Child (Right), Enter -> Sibling (Bottom)
      if (e.key === 'Tab' && this.selectedElement) {
        e.preventDefault();
        this.insertMindmapChild(this.selectedElement.id, 'right');
        return;
      }
      if (e.key === 'Enter' && this.selectedElement) {
        e.preventDefault();
        this.insertMindmapChild(this.selectedElement.id, 'bottom');
        return;
      }

      // Select All: Cmd/Ctrl + A
      if ((e.metaKey || e.ctrlKey) && (e.key === 'a' || e.key === 'A') && this.activeTool !== 'arrow') {
        e.preventDefault();
        const allIds = Array.from(this.elements.keys());
        if (allIds.length > 0) {
          this.selectMultipleElements(allIds);
        }
        return;
      }

      // Copy: Cmd/Ctrl + C
      if ((e.metaKey || e.ctrlKey) && (e.key === 'c' || e.key === 'C')) {
        if (this.selectedElement) {
          const data = this.elements.get(this.selectedElement.id);
          if (data) {
            this._clipboardNode = JSON.parse(JSON.stringify(data));
            if (window.showToast) window.showToast('Copied node to clipboard', 'info');
          }
          return;
        }
      }

      // Paste: Cmd/Ctrl + V
      if ((e.metaKey || e.ctrlKey) && (e.key === 'v' || e.key === 'V')) {
        if (this._clipboardNode) {
          e.preventDefault();
          const d = this._clipboardNode;
          const newX = d.x + 40;
          const newY = d.y + 40;
          let pasted;
          if (d.type === 'note') {
            pasted = this.createNote(newX, newY, d.title, d.body, d.color, null, d.swimlane);
          } else if (d.type === 'shape') {
            pasted = this.createShape(newX, newY, d.shapeType, d.width, d.height, d.label, null, d.swimlane);
          } else if (d.type === 'text') {
            pasted = this.createText(newX, newY, d.text, d.fontSize);
          } else if (d.type === 'tasklist') {
            pasted = this.createTaskList(newX, newY, d.title, d.items, d.swimlane);
          }
          if (pasted) {
            pasted.classList.add('just-spawned');
            this.selectElement(pasted);
            this._clipboardNode.x = newX;
            this._clipboardNode.y = newY;
            if (window.showToast) window.showToast('Pasted node on canvas', 'success');
          }
          return;
        }
      }

      // Duplicate: Cmd/Ctrl + D
      if ((e.metaKey || e.ctrlKey) && (e.key === 'd' || e.key === 'D')) {
        if (this.selectedElement) {
          e.preventDefault();
          this.duplicateSelected();
          return;
        }
      }

      // Delete: Delete or Backspace
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (this.selectedArrowId) {
          e.preventDefault();
          this.removeConnector(this.selectedArrowId);
          return;
        }
        if (this.selectedElement || this.selectedElements.size > 0) {
          e.preventDefault();
          if (this.selectedElements.size > 1) {
            this.selectedElements.forEach(id => this.removeElement(id));
            this.deselect();
          } else if (this.selectedElement) {
            this.removeElement(this.selectedElement.id);
          }
          return;
        }
      }

      // Quick Tool Hotkeys on Whiteboard Canvas
      if (!e.metaKey && !e.ctrlKey && !e.altKey) {
        const k = e.key.toLowerCase();
        if (k === 'v') this.setTool('select');
        else if (k === 'h') this.setTool('hand');
        else if (k === 'n') this.setTool('note');
        else if (k === 't') this.setTool('text');
        else if (k === 'r') this.setTool('rect');
        else if (k === 'o') this.setTool('circle');
        else if (k === 'f') this.setTool('frame');
        else if (k === 'a') this.setTool('arrow');
        else if (k === 'p') this.setTool('pen');
        else if (k === 'e') this.setTool('eraser');
        else if (k === 'l') this.setTool('tasklist');
      }
    });

    this._addListener(window, 'keyup', (e) => {
      if (e.code === 'Space') {
        this.isSpacePressed = false;
        if (this.viewport && !this.isPanning) {
          this.viewport.style.cursor = '';
        }
      }
    });

    this._addListener(this.viewport, 'wheel', (e) => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) {
        const zoomFactor = e.deltaY < 0 ? 1.08 : 0.92;
        const rect = this.viewport.getBoundingClientRect();
        this.setZoom(this.camera.zoom * zoomFactor, e.clientX - rect.left, e.clientY - rect.top);
      } else {
        this.camera.x -= e.deltaX;
        this.camera.y -= e.deltaY;
        this.renderTransform();
      }
    }, { passive: false });

    this._addListener(this.viewport, 'dblclick', (e) => {
      if (e.target.closest('.canvas-card') || e.target.closest('#edgeless-dock') || e.target.closest('#canvas-action-toolbar') || e.target.closest('#arrow-action-toolbar') || e.target.closest('#canvas-sheets-bar')) return;
      const worldPos = this.screenToWorld(e.clientX, e.clientY);
      const note = this.createNote(worldPos.x - 90, worldPos.y - 70, 'Quick Note', 'Type ideas or specifications...', this.noteColor || 'yellow');
      note.classList.add('just-spawned');
      this.selectElement(note);
      const bodyEl = note.querySelector('.sticky-body');
      if (bodyEl) {
        setTimeout(() => {
          bodyEl.focus();
          const range = document.createRange();
          range.selectNodeContents(bodyEl);
          const sel = window.getSelection();
          sel.removeAllRanges();
          sel.addRange(range);
        }, 30);
      }
    });

    this._addListener(this.viewport, 'contextmenu', (e) => {
      e.preventDefault();
      const worldPos = this.screenToWorld(e.clientX, e.clientY);
      window.__ctxMenuPos = { clientX: e.clientX, clientY: e.clientY, worldPos };

      const card = e.target.closest('.canvas-card') || e.target.closest('.canvas-note') || e.target.closest('.canvas-shape') || e.target.closest('.task-card');
      if (card) {
        this.selectElement(card);
        const elData = this.elements.get(card.id);
        const taskId = card.dataset?.taskId || elData?.taskId || (elData?.type === 'task' ? elData.id : null);
        if (taskId && window.openTaskContextMenu) {
          window.openTaskContextMenu(e, taskId);
          return;
        }
      }

      if (window.openWhiteboardContextMenu) {
        window.openWhiteboardContextMenu(e, !!card);
      }
    });

    this._addListener(this.viewport, 'dragover', (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
    });

    this._addListener(this.viewport, 'drop', (e) => {
      e.preventDefault();
      const worldPos = this.screenToWorld(e.clientX, e.clientY);

      // 1. Check for Document Embed drop
      const docId = e.dataTransfer.getData('application/pmtool-doc') || window.__draggedDocId;
      if (docId) {
        const docData = (window.activeLoadedDocs || []).find(d => d.id === docId);
        if (docData) {
          this.createDocCard(Math.round(worldPos.x - 140), Math.round(worldPos.y - 60), docData);
          if (window.showToast) window.showToast(`Embedded "${docData.title}" on canvas`, 'success');
          return;
        }
      }

      // 2. Check for Task Card drop
      const taskId = e.dataTransfer.getData('text/plain') || window.__draggedTaskId || window.__draggedTaskContext?.taskId;
      const rawJson = e.dataTransfer.getData('application/json');
      if (taskId) {
        let taskData = null;
        try {
          if (rawJson) taskData = JSON.parse(rawJson);
        } catch (err) {}
        if (!taskData && window.allLoadedTasks) {
          taskData = window.allLoadedTasks.find(t => t.id === taskId);
        }
        if (!taskData && window.activeTasks) {
          taskData = window.activeTasks.find(t => t.id === taskId);
        }
        if (!taskData) {
          taskData = { id: taskId, title: `Task #${taskId}`, priority: 'low', status: 'todo' };
        }
        this.createTaskNode(Math.round(worldPos.x - 120), Math.round(worldPos.y - 40), taskData);
        if (window.showToast) window.showToast(`Placed "${taskData.title}" onto Whiteboard`, 'success');
      }
    });

    this._addListener(this.viewport, 'pointermove', (e) => {
      this.mouseWorldPos = this.screenToWorld(e.clientX, e.clientY);
      if (this.onAwarenessHook) {
        this.onAwarenessHook(this.mouseWorldPos.x, this.mouseWorldPos.y);
      }

      // Live Arrow Preview when arrowStartNode is active
      if (this.arrowStartNode && !this.isConnecting) {
        const fromEl = document.getElementById(this.arrowStartNode);
        if (fromEl) {
          let previewPath = document.getElementById('active-arrow-preview');
          if (!previewPath) {
            previewPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
            previewPath.id = 'active-arrow-preview';
            previewPath.setAttribute('stroke', this.strokeColor || this.getThemeBrandColor());
            previewPath.setAttribute('stroke-width', '2.5');
            previewPath.setAttribute('stroke-dasharray', '5 4');
            previewPath.setAttribute('stroke-linecap', 'round');
            previewPath.setAttribute('fill', 'none');
            previewPath.style.pointerEvents = 'none';
            previewPath.setAttribute('marker-end', this.getMarkerUrl(this.strokeColor || this.getThemeBrandColor(), false));
            this.svgLayer.appendChild(previewPath);
          }

          const fLeft = parseFloat(fromEl.style.left) || 0;
          const fTop = parseFloat(fromEl.style.top) || 0;
          const fW = fromEl.offsetWidth || 180;
          const fH = fromEl.offsetHeight || 90;

          const elements = document.elementsFromPoint(e.clientX, e.clientY);
          const targetCard = elements.map(el => el.closest('.canvas-card')).find(el => el && el.id !== this.arrowStartNode);

          document.querySelectorAll('.canvas-card.arrow-target-hover').forEach(el => {
            if (el !== targetCard) el.classList.remove('arrow-target-hover');
          });

          let targetPos;
          if (targetCard) {
            targetCard.classList.add('arrow-target-hover');
            targetPos = {
              left: parseFloat(targetCard.style.left) || 0,
              top: parseFloat(targetCard.style.top) || 0,
              width: targetCard.offsetWidth || 180,
              height: targetCard.offsetHeight || 90
            };
          } else {
            targetPos = {
              left: this.mouseWorldPos.x,
              top: this.mouseWorldPos.y,
              width: 0,
              height: 0
            };
          }

          const geom = this.calculateConnectorGeometry(
            { left: fLeft, top: fTop, width: fW, height: fH },
            targetPos,
            'curve'
          );
          previewPath.setAttribute('d', geom.dStr);
        }
      }
    });

    this._addListener(this.viewport, 'pointerdown', (e) => {
      // Don't intercept UI toolbars, dock, sheets tabs, or modal dialogs
      if (e.target.closest('#canvas-action-toolbar') || 
          e.target.closest('#arrow-action-toolbar') || 
          e.target.closest('#edgeless-dock') || 
          e.target.closest('#canvas-sheets-bar') || 
          e.target.closest('#canvas-templates-popover') || 
          e.target.closest('#presentation-slide-bar') ||
          e.target.closest('.modal-overlay') ||
          e.target.closest('.column-options-popover')) {
        return;
      }

      const worldPos = this.screenToWorld(e.clientX, e.clientY);

      // Cancel pending arrow if clicking empty canvas
      if (this.arrowStartNode) {
        document.getElementById(this.arrowStartNode)?.classList.remove('arrow-source-selected');
        this.arrowStartNode = null;
        document.getElementById('active-arrow-preview')?.remove();
        document.querySelectorAll('.canvas-card.arrow-target-hover').forEach(el => el.classList.remove('arrow-target-hover'));
      }

      // Eraser Tool on SVG strokes / connectors
      if (this.activeTool === 'eraser') {
        if (e.target.tagName === 'path' || e.target.tagName === 'circle' || e.target.tagName === 'line') {
          e.stopPropagation();
          const arrowGroup = e.target.closest('.svg-arrow-group');
          if (arrowGroup && arrowGroup.dataset.arrowId) {
            this.removeConnector(arrowGroup.dataset.arrowId);
          } else {
            e.target.remove();
          }
          return;
        }
      }

      if (this.activeTool === 'hand' || e.button === 1 || this.isSpacePressed) {
        this.isPanning = true;
        this.panStart = { x: e.clientX - this.camera.x, y: e.clientY - this.camera.y };
        this.viewport.style.cursor = 'grabbing';
        return;
      }

      if (this.activeTool === 'note') {
        this.createNote(worldPos.x - 90, worldPos.y - 70, 'Quick Note', 'Add details...', this.noteColor);
        this.setTool('select');
        return;
      }

      if (this.activeTool === 'text') {
        this.createTextBlock(worldPos.x, worldPos.y, 'Header or Concept');
        this.setTool('select');
        return;
      }

      if (['rect', 'circle', 'diamond', 'triangle', 'frame'].includes(this.activeTool)) {
        this.createShape(worldPos.x - 90, worldPos.y - 50, `shape-${this.activeTool}`);
        this.setTool('select');
        return;
      }

      if (this.activeTool === 'tasklist') {
        this.createTaskList(worldPos.x - 120, worldPos.y - 80, 'Sprint Action Items', [
          { title: 'Core Worker Engine', done: false },
          { title: 'Edge D1 Schema Migration', done: true },
          { title: 'Gantt Timeline Integration', done: false },
        ]);
        this.setTool('select');
        return;
      }

      if (this.activeTool === 'pen' || this.activeTool === 'highlighter') {
        this.isDrawing = true;
        this.currentStrokePoints = [worldPos];
        const isHigh = this.activeTool === 'highlighter';

        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('class', 'canvas-stroke');
        path.dataset.sheetId = this.activeSheetId;
        path.setAttribute('stroke', isHigh ? 'rgba(245, 158, 11, 0.4)' : this.strokeColor);
        path.setAttribute('stroke-width', isHigh ? '18' : `${this.strokeWidth}`);
        path.setAttribute('stroke-linecap', 'round');
        path.setAttribute('stroke-linejoin', 'round');
        path.setAttribute('fill', 'none');
        this.svgLayer.appendChild(path);
        this.currentStrokeEl = path;
        return;
      }

      // Lasso Marquee Selection on Empty Canvas
      if (this.activeTool === 'select') {
        const isCanvasBg = e.target === this.viewport || e.target === this.gridLayer || e.target === this.svgLayer || e.target === this.world || e.target.id === 'canvas-world' || e.target.id === 'canvas-viewport';
        if (isCanvasBg) {
          if (!e.shiftKey && !e.metaKey && !e.ctrlKey) {
            this.deselect();
          }
          this.isMarqueeSelecting = true;
          this.marqueeStartScreen = { x: e.clientX, y: e.clientY };
          this.marqueeStartWorld = worldPos;
          if (this.marqueeEl) {
            const vpRect = this.viewport.getBoundingClientRect();
            this.marqueeEl.style.display = 'block';
            this.marqueeEl.style.left = `${e.clientX - vpRect.left}px`;
            this.marqueeEl.style.top = `${e.clientY - vpRect.top}px`;
            this.marqueeEl.style.width = '0px';
            this.marqueeEl.style.height = '0px';
          }
        }
      }
    });

    this._addListener(window, 'pointermove', (e) => {
      if (this.isPanning) {
        this.camera.x = e.clientX - this.panStart.x;
        this.camera.y = e.clientY - this.panStart.y;
        this.renderTransform();
      } else if (this.isDrawing && this.currentStrokeEl) {
        const wp = this.screenToWorld(e.clientX, e.clientY);
        this.currentStrokePoints.push(wp);
        this.updateSvgPath(this.currentStrokeEl, this.currentStrokePoints);
      } else if (this.isMarqueeSelecting && this.marqueeEl) {
        const vpRect = this.viewport.getBoundingClientRect();
        const minX = Math.min(e.clientX, this.marqueeStartScreen.x);
        const minY = Math.min(e.clientY, this.marqueeStartScreen.y);
        const w = Math.abs(e.clientX - this.marqueeStartScreen.x);
        const h = Math.abs(e.clientY - this.marqueeStartScreen.y);
        this.marqueeEl.style.left = `${minX - vpRect.left}px`;
        this.marqueeEl.style.top = `${minY - vpRect.top}px`;
        this.marqueeEl.style.width = `${w}px`;
        this.marqueeEl.style.height = `${h}px`;
      }
    });

    this._addListener(window, 'pointerup', (e) => {
      if (this.isPanning) {
        this.isPanning = false;
        if (this.viewport) {
          this.viewport.style.cursor = this.isSpacePressed ? 'grab' : '';
        }
      }
      if (this.isDrawing && this.currentStrokeEl) {
        this.isDrawing = false;
        this.strokes.push({
          tool: this.activeTool,
          points: this.currentStrokePoints,
          color: this.strokeColor,
          width: this.strokeWidth,
        });
        this.notifyUpdate('stroke:add', {
          tool: this.activeTool,
          points: this.currentStrokePoints,
          color: this.strokeColor,
          width: this.strokeWidth,
        });
        this.currentStrokeEl = null;
      }
      if (this.isMarqueeSelecting) {
        this.isMarqueeSelecting = false;
        if (this.marqueeEl) this.marqueeEl.style.display = 'none';
        const curWorld = this.mouseWorldPos;
        const wMinX = Math.min(this.marqueeStartWorld.x, curWorld.x);
        const wMaxX = Math.max(this.marqueeStartWorld.x, curWorld.x);
        const wMinY = Math.min(this.marqueeStartWorld.y, curWorld.y);
        const wMaxY = Math.max(this.marqueeStartWorld.y, curWorld.y);
        if (wMaxX - wMinX > 15 || wMaxY - wMinY > 15) {
          const enclosedIds = [];
          this.elements.forEach((d, dId) => {
            const dw = d.width || 180;
            const dh = d.height || 100;
            if (d.x + dw >= wMinX && d.x <= wMaxX && d.y + dh >= wMinY && d.y <= wMaxY) {
              enclosedIds.push(dId);
            }
          });
          if (enclosedIds.length > 0) {
            if (e && (e.shiftKey || e.metaKey || e.ctrlKey)) {
              const combined = Array.from(new Set([...Array.from(this.selectedElements), ...enclosedIds]));
              this.selectMultipleElements(combined);
            } else {
              this.selectMultipleElements(enclosedIds);
            }
          }
        }
      }
    });

    this._addListener(window, 'resize', () => {
      this.updateActionToolbarPosition();
      this.renderTransform();
    });

    const minimapEl = document.getElementById('canvas-minimap');
    if (minimapEl) {
      this._addListener(minimapEl, 'click', (e) => {
        const rect = minimapEl.getBoundingClientRect();
        const clickX = e.clientX - rect.left;
        const clickY = e.clientY - rect.top;
        const scaleX = 160 / 3200;
        const scaleY = 100 / 2000;
        const worldX = (clickX / scaleX) - 1000;
        const worldY = (clickY / scaleY) - 800;
        const vpW = this.viewport.clientWidth || 800;
        const vpH = this.viewport.clientHeight || 600;
        const targetX = (vpW / 2) - (worldX * this.camera.zoom);
        const targetY = (vpH / 2) - (worldY * this.camera.zoom);
        this.tweenCamera(targetX, targetY, this.camera.zoom, 250);
      });
    }
  }

  initPasteHandler() {
    this._addListener(window, 'paste', (e) => {
      const panelBoard = document.getElementById('panel-board');
      if (!panelBoard || !panelBoard.classList.contains('active')) return;

      const items = e.clipboardData?.items;
      if (!items) return;

      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          e.preventDefault();
          const file = items[i].getAsFile();
          if (!file) continue;

          const reader = new FileReader();
          reader.onload = (event) => {
            const dataUrl = event.target?.result;
            if (dataUrl) {
              const pos = this.mouseWorldPos.x ? this.mouseWorldPos : this.screenToWorld(this.viewport.clientWidth / 2, this.viewport.clientHeight / 2);
              this.createImageNode(pos.x - 140, pos.y - 100, dataUrl);
            }
          };
          reader.readAsDataURL(file);
          break;
        }
      }
    });
  }

  initTouchGestures() {
    let touchState = {
      isPinching: false,
      initialDistance: 0,
      lastDistance: 0,
      initialZoom: 1,
      lastCenter: { x: 0, y: 0 },
      isTouchPanning: false,
      isTouchDrawing: false,
      panStart: { x: 0, y: 0 }
    };

    const getTouchDist = (t1, t2) => Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
    const getTouchCenter = (t1, t2) => ({
      x: (t1.clientX + t2.clientX) / 2,
      y: (t1.clientY + t2.clientY) / 2
    });

    const onTouchStart = (e) => {
      // Don't intercept floating toolbars, dock, sheets tab, or modal dialogs
      if (e.target.closest('#canvas-action-toolbar') ||
          e.target.closest('#edgeless-dock') ||
          e.target.closest('#canvas-sheets-bar') ||
          e.target.closest('#canvas-templates-popover') ||
          e.target.closest('#presentation-slide-bar') ||
          e.target.closest('.modal-overlay') ||
          e.target.closest('.column-options-popover')) {
        return;
      }

      // Multi-Touch Pinch-to-Zoom (2 Fingers)
      if (e.touches.length === 2) {
        e.preventDefault();
        const t1 = e.touches[0];
        const t2 = e.touches[1];
        const dist = getTouchDist(t1, t2);
        const center = getTouchCenter(t1, t2);

        touchState.isPinching = true;
        touchState.initialDistance = dist;
        touchState.lastDistance = dist;
        touchState.initialZoom = this.camera.zoom;
        touchState.lastCenter = center;
        touchState.isTouchPanning = false;
        touchState.isTouchDrawing = false;
        return;
      }

      // 1-Finger Touch Pan / Draw / Erase
      if (e.touches.length === 1) {
        const touch = e.touches[0];
        const worldPos = this.screenToWorld(touch.clientX, touch.clientY);
        this.mouseWorldPos = worldPos;

        // Eraser Tool on Touch
        if (this.activeTool === 'eraser') {
          if (e.target.tagName === 'path' || e.target.tagName === 'circle' || e.target.tagName === 'line') {
            e.preventDefault();
            e.stopPropagation();
            e.target.remove();
            return;
          }
        }

        // Freehand Pen / Highlighter on Touch
        if (this.activeTool === 'pen' || this.activeTool === 'highlighter') {
          e.preventDefault();
          this.isDrawing = true;
          touchState.isTouchDrawing = true;
          this.currentStrokePoints = [worldPos];
          const isHigh = this.activeTool === 'highlighter';

          const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
          path.setAttribute('class', 'canvas-stroke');
          path.dataset.sheetId = this.activeSheetId;
          path.setAttribute('stroke', isHigh ? 'rgba(245, 158, 11, 0.4)' : this.strokeColor);
          path.setAttribute('stroke-width', isHigh ? '18' : `${this.strokeWidth}`);
          path.setAttribute('stroke-linecap', 'round');
          path.setAttribute('stroke-linejoin', 'round');
          path.setAttribute('fill', 'none');
          this.svgLayer.appendChild(path);
          this.currentStrokeEl = path;
          return;
        }

        const isCanvasBg = e.target === this.viewport || e.target === this.gridLayer || e.target === this.svgLayer || e.target === this.world || e.target.id === 'canvas-world' || e.target.id === 'canvas-viewport';

        // 1-Finger Pan on Hand Tool or Canvas Background
        if (this.activeTool === 'hand' || isCanvasBg) {
          e.preventDefault();
          this.isPanning = true;
          touchState.isTouchPanning = true;
          this.panStart = { x: touch.clientX - this.camera.x, y: touch.clientY - this.camera.y };
          if (this.viewport) this.viewport.style.cursor = 'grabbing';
          return;
        }
      }
    };

    const onTouchMove = (e) => {
      // 2-Finger Pinch Zoom and Pan
      if (touchState.isPinching && e.touches.length === 2) {
        e.preventDefault();
        const t1 = e.touches[0];
        const t2 = e.touches[1];
        const dist = getTouchDist(t1, t2);
        const center = getTouchCenter(t1, t2);

        if (touchState.lastDistance > 0) {
          const zoomFactor = dist / touchState.lastDistance;
          const rect = this.viewport.getBoundingClientRect();
          const anchorX = center.x - rect.left;
          const anchorY = center.y - rect.top;

          // Simultaneous 2-Finger Pan Translation
          const dx = center.x - touchState.lastCenter.x;
          const dy = center.y - touchState.lastCenter.y;
          this.camera.x += dx;
          this.camera.y += dy;

          this.setZoom(this.camera.zoom * zoomFactor, anchorX, anchorY);
        }

        touchState.lastDistance = dist;
        touchState.lastCenter = center;
        return;
      }

      // 1-Finger Operations
      if (e.touches.length === 1) {
        const touch = e.touches[0];

        if (this.isPanning || touchState.isTouchPanning) {
          e.preventDefault();
          this.camera.x = touch.clientX - this.panStart.x;
          this.camera.y = touch.clientY - this.panStart.y;
          this.renderTransform();
          return;
        }

        if ((this.isDrawing || touchState.isTouchDrawing) && this.currentStrokeEl) {
          e.preventDefault();
          const wp = this.screenToWorld(touch.clientX, touch.clientY);
          this.currentStrokePoints.push(wp);
          this.updateSvgPath(this.currentStrokeEl, this.currentStrokePoints);
          return;
        }
      }
    };

    const onTouchEnd = (e) => {
      if (touchState.isPinching && e.touches.length < 2) {
        touchState.isPinching = false;
        touchState.lastDistance = 0;
      }

      if (e.touches.length === 0) {
        if (this.isPanning || touchState.isTouchPanning) {
          this.isPanning = false;
          touchState.isTouchPanning = false;
          if (this.viewport) {
            this.viewport.style.cursor = this.isSpacePressed ? 'grab' : '';
          }
        }

        if ((this.isDrawing || touchState.isTouchDrawing) && this.currentStrokeEl) {
          this.isDrawing = false;
          touchState.isTouchDrawing = false;
          this.strokes.push({
            tool: this.activeTool,
            points: this.currentStrokePoints,
            color: this.strokeColor,
            width: this.strokeWidth,
          });
          this.notifyUpdate('stroke:add', {
            tool: this.activeTool,
            points: this.currentStrokePoints,
            color: this.strokeColor,
            width: this.strokeWidth,
          });
          this.currentStrokeEl = null;
        }
      }
    };

    // Passive false flags for preventDefault on touch events
    this._addListener(this.viewport, 'touchstart', onTouchStart, { passive: false });
    this._addListener(window, 'touchmove', onTouchMove, { passive: false });
    this._addListener(window, 'touchend', onTouchEnd, { passive: false });
    this._addListener(window, 'touchcancel', onTouchEnd, { passive: false });
  }

  // 1. Standalone Text Block
  createTextBlock(x, y, text = 'Text Block', id = null, swimlane = '') {
    const textId = id || `node_${Math.random().toString(36).substring(2, 9)}`;
    const data = { id: textId, type: 'text', x, y, text, swimlane };
    this.elements.set(textId, data);
    const el = this.renderTextDom(data);
    this.notifyUpdate('element:create', data);
    return el;
  }

  renderTextDom(data) {
    const el = document.createElement('div');
    el.className = 'canvas-card text-block';
    el.id = data.id;
    el.style.left = `${data.x}px`;
    el.style.top = `${data.y}px`;
    el.style.minWidth = '140px';

    const safeSwimlane = data.swimlane ? `<span class="canvas-swimlane-badge">${escapeHtml(data.swimlane)}</span>` : '';
    el.innerHTML = `
      ${safeSwimlane}
      <div class="text-content" contenteditable="true" spellcheck="false" style="font-size:18px; font-weight:700; color:var(--text-primary); outline:none; line-height:1.4;">${escapeHtml(data.text)}</div>
    `;

    this.attachElementInteraction(el, data.id);
    this.world.appendChild(el);
    return el;
  }

  // 2. Sticky Notes (6 AFFiNE pastel themes: Yellow, Mint, Peach, Sky, Lavender, Dark)
  createNote(x, y, title = 'Project Note', body = 'Description...', color = 'yellow', id = null, swimlane = '') {
    const noteId = id || `node_${Math.random().toString(36).substring(2, 9)}`;
    const data = { id: noteId, type: 'note', x, y, title, body, color, swimlane };
    this.elements.set(noteId, data);
    const el = this.renderNoteDom(data);
    this.notifyUpdate('element:create', data);
    return el;
  }

  renderNoteDom(data) {
    const el = document.createElement('div');
    const colorKey = data.color || 'yellow';
    el.className = `canvas-card note-sticky note-sticky-${escapeHtml(colorKey)}`;
    el.id = data.id;
    el.style.left = `${data.x}px`;
    el.style.top = `${data.y}px`;

    // Dynamic contrast adaptation for custom background colors
    if (colorKey.startsWith('#') || colorKey.startsWith('rgb')) {
      el.style.backgroundColor = colorKey;
      el.style.color = this.getContrastColor(colorKey);
    }

    const safeSwimlane = data.swimlane ? `<span class="canvas-swimlane-badge">${escapeHtml(data.swimlane)}</span>` : '';
    el.innerHTML = `
      ${safeSwimlane}
      <div class="sticky-title" contenteditable="true" spellcheck="false">${escapeHtml(data.title)}</div>
      <div class="sticky-body" contenteditable="true" spellcheck="false">${escapeHtml(data.body)}</div>
    `;

    this.attachElementInteraction(el, data.id);
    this.world.appendChild(el);
    return el;
  }

  // 3. Shape Elements (Rect, Circle, Diamond, Triangle, Frame)
  createShape(x, y, shapeType = 'shape-rect', width = 180, height = 100, label = 'Process Node', id = null, swimlane = '') {
    const shapeId = id || `node_${Math.random().toString(36).substring(2, 9)}`;
    const data = { id: shapeId, type: 'shape', shapeType, x, y, width, height, label, swimlane };
    this.elements.set(shapeId, data);
    const el = this.renderShapeDom(data);
    this.notifyUpdate('element:create', data);
    return el;
  }

  renderShapeDom(data) {
    const el = document.createElement('div');
    el.className = `canvas-card ${escapeHtml(data.shapeType)}`;
    el.id = data.id;
    el.style.left = `${data.x}px`;
    el.style.top = `${data.y}px`;
    el.style.width = `${data.width}px`;
    el.style.height = `${data.height}px`;

    const badge = data.swimlane ? `<span class="canvas-swimlane-badge">${escapeHtml(data.swimlane)}</span>` : '';
    const safeLabel = escapeHtml(data.label || '');

    if (data.shapeType === 'shape-frame') {
      el.style.width = `${Math.max(280, data.width || 380)}px`;
      el.style.height = `${Math.max(180, data.height || 240)}px`;
      el.style.background = 'rgba(255, 255, 255, 0.02)';
      el.style.border = '2px dashed var(--border-emphasis)';
      el.style.borderRadius = 'var(--radius-lg)';
      el.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; padding:8px 12px;">
          <div class="shape-text" style="font-size:11px; font-weight:700; text-transform:uppercase; color:var(--brand-amber); outline:none;" contenteditable="true">${safeLabel || 'Frame: Sprint Architecture'}</div>
          ${badge}
        </div>
      `;
    } else if (data.shapeType === 'shape-diamond') {
      el.style.width = '120px';
      el.style.height = '120px';
      el.style.background = 'var(--bg-surface-elevated)';
      el.style.border = '1.5px solid var(--border-emphasis)';
      el.style.transform = 'rotate(45deg)';
      el.innerHTML = `<div class="shape-text" contenteditable="true" style="transform:rotate(-45deg); font-weight:600; font-size:11.5px; text-align:center; outline:none; color:var(--text-primary); margin-top:28px;">${safeLabel || 'Decision'}</div>`;
    } else if (data.shapeType === 'shape-circle') {
      el.style.width = '130px';
      el.style.height = '130px';
      el.style.borderRadius = '50%';
      el.style.background = 'var(--bg-surface-elevated)';
      el.style.border = '1.5px solid var(--border-emphasis)';
      el.style.display = 'flex';
      el.style.alignItems = 'center';
      el.style.justifyContent = 'center';
      el.style.flexDirection = 'column';
      el.innerHTML = `${badge}<div class="shape-text" contenteditable="true" style="font-weight:600; font-size:12px; text-align:center; outline:none; color:var(--text-primary);">${safeLabel}</div>`;
    } else {
      el.style.background = 'var(--bg-surface-elevated)';
      el.style.border = '1.5px solid var(--border-emphasis)';
      el.style.borderRadius = 'var(--radius-md)';
      el.style.display = 'flex';
      el.style.alignItems = 'center';
      el.style.justifyContent = 'center';
      el.style.flexDirection = 'column';
      el.innerHTML = `${badge}<div class="shape-text" contenteditable="true" style="font-weight:600; font-size:12.5px; text-align:center; outline:none; color:var(--text-primary);">${safeLabel}</div>`;
    }

    this.attachElementInteraction(el, data.id);
    this.world.appendChild(el);
    return el;
  }

  // 4. Task Embed Node (Live 1-to-1 PM card on Whiteboard)
  createTaskNode(x, y, task, id = null, swimlane = '') {
    const nodeId = id || `tcard_${task.id}`;
    const data = { id: nodeId, type: 'task', x, y, task, swimlane: swimlane || task.swimlane || '' };
    this.elements.set(nodeId, data);
    const el = this.renderTaskNodeDom(data);
    this.notifyUpdate('element:create', data);
    return el;
  }

  createTaskCardNode(x, y, task, id = null, swimlane = '') {
    return this.createTaskNode(x, y, task, id, swimlane);
  }

  renderTaskNodeDom(data) {
    const el = document.createElement('div');
    el.className = 'canvas-card task-card';
    el.id = data.id;
    el.style.left = `${data.x}px`;
    el.style.top = `${data.y}px`;
    el.style.width = '250px';

    const task = data.task || { id: data.id, title: 'Task', priority: 'low', status: 'todo' };
    const safePriority = escapeHtml(task.priority || 'low');
    const safeStatus = escapeHtml(task.status || 'todo');
    const safeTitle = escapeHtml(task.title || 'Untitled Task');
    const safeAssignee = escapeHtml(task.assignee_name || 'Assignee');
    const safeId = escapeHtml(task.id || '');
    const safeSwimlane = data.swimlane ? `<span class="canvas-swimlane-badge">${escapeHtml(data.swimlane)}</span>` : '';

    let tags = [];
    try { tags = typeof task.tags === 'string' ? JSON.parse(task.tags) : (task.tags || []); } catch (e) { tags = []; }
    const buildTagBadge = (t, targetId) => {
      const isFrom = typeof t === 'string' && t.toLowerCase().startsWith('from:');
      const isBlocked = typeof t === 'string' && t.toLowerCase().startsWith('blocked-by:');
      const isChild = typeof t === 'string' && t.toLowerCase().startsWith('part-of:');
      const isRef = typeof t === 'string' && t.toLowerCase().startsWith('ref:');

      let style = 'background:rgba(255,255,255,0.06); color:var(--text-secondary, #94a3b8); border:1px solid var(--border-subtle, rgba(255,255,255,0.08));';
      let icon = '';
      let tagClass = 'canvas-task-tag-badge';

      if (isFrom) {
        tagClass += ' is-from-tag';
        icon = '<svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="display:inline-block; vertical-align:middle; margin-right:3px;"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path></svg>';
        style = 'background:rgba(56,189,248,0.18); color:var(--accent-sky, #38bdf8); border:1px solid rgba(56,189,248,0.4); font-weight:600; cursor:pointer;';
      } else if (isBlocked) {
        tagClass += ' is-from-tag';
        icon = '<svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="display:inline-block; vertical-align:middle; margin-right:3px;"><circle cx="12" cy="12" r="10"></circle><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"></line></svg>';
        style = 'background:rgba(244,63,94,0.18); color:var(--accent-clay, #f43f5e); border:1px solid rgba(244,63,94,0.4); font-weight:600; cursor:pointer;';
      } else if (isChild) {
        tagClass += ' is-from-tag';
        icon = '<svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="display:inline-block; vertical-align:middle; margin-right:3px;"><polyline points="9 18 15 12 9 6"></polyline></svg>';
        style = 'background:rgba(16,185,129,0.18); color:var(--accent-green, #10b981); border:1px solid rgba(16,185,129,0.4); font-weight:600; cursor:pointer;';
      } else if (isRef) {
        tagClass += ' is-from-tag';
        icon = '<svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="display:inline-block; vertical-align:middle; margin-right:3px;"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline></svg>';
        style = 'background:rgba(192,132,252,0.18); color:#c084fc; border:1px dashed rgba(192,132,252,0.4); font-weight:600; cursor:pointer;';
      }

      const isLineage = isFrom || isBlocked || isChild || isRef;
      const actionAttrs = isLineage ? `onclick="event.stopPropagation(); window.navigateToLineageSource && window.navigateToLineageSource('${escapeHtml(t)}', '${targetId}')" onmouseenter="window.highlightLineageHover && window.highlightLineageHover('${escapeHtml(t)}', '${targetId}', true)" onmouseleave="window.highlightLineageHover && window.highlightLineageHover('${escapeHtml(t)}', '${targetId}', false)"` : '';
      const titleAttr = isLineage ? `Click to fly camera to source, Hover to highlight lineage: ${escapeHtml(t)}` : escapeHtml(t);

      return `<span class="${tagClass}" style="display:inline-flex; align-items:center; font-size:10px; padding:1px 6px; border-radius:4px; max-width:100%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; ${style}" title="${titleAttr}" ${actionAttrs}>${icon}${escapeHtml(t)}</span>`;
    };

    const tagsHtml = (tags || []).map(t => buildTagBadge(t, safeId)).join('');
    const tagsContainer = tags.length ? `<div class="canvas-task-tags" style="display:flex; flex-wrap:wrap; gap:4px; margin:4px 0 3px;">${tagsHtml}</div>` : '';

    el.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center;">
        <span class="priority-pill priority-${safePriority}">${safePriority}</span>
        <span style="font-size:10px; color:var(--text-muted); text-transform:uppercase;">${safeStatus}</span>
      </div>
      <div class="task-card-title">${safeTitle}</div>
      ${safeSwimlane}
      ${tagsContainer}
      <div class="task-meta-row">
        <span>${safeId}</span>
        <span>${safeAssignee}</span>
      </div>
    `;

    el.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      if (this.onOpenTaskDetail) this.onOpenTaskDetail(task);
    });

    this.attachElementInteraction(el, data.id);
    this.world.appendChild(el);
    return el;
  }

  updateTaskNodeTags(nodeId, tags) {
    const el = document.getElementById(nodeId);
    if (!el) return;
    const taskData = this.elements.get(nodeId);
    if (taskData && taskData.task) {
      taskData.task.tags = typeof tags === 'string' ? tags : JSON.stringify(tags || []);
    }
    const parsedTags = Array.isArray(tags) ? tags : (() => { try { return JSON.parse(tags); } catch(e) { return []; } })();
    const safeId = escapeHtml((taskData?.task?.id || nodeId).replace(/^tcard_/, ''));

    const buildTagBadge = (t, targetId) => {
      const isFrom = typeof t === 'string' && t.toLowerCase().startsWith('from:');
      const isBlocked = typeof t === 'string' && t.toLowerCase().startsWith('blocked-by:');
      const isChild = typeof t === 'string' && t.toLowerCase().startsWith('part-of:');
      const isRef = typeof t === 'string' && t.toLowerCase().startsWith('ref:');

      let style = 'background:rgba(255,255,255,0.06); color:var(--text-secondary, #94a3b8); border:1px solid var(--border-subtle, rgba(255,255,255,0.08));';
      let icon = '';
      let tagClass = 'canvas-task-tag-badge';

      if (isFrom) {
        tagClass += ' is-from-tag';
        icon = '<svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="display:inline-block; vertical-align:middle; margin-right:3px;"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path></svg>';
        style = 'background:rgba(56,189,248,0.18); color:var(--accent-sky, #38bdf8); border:1px solid rgba(56,189,248,0.4); font-weight:600; cursor:pointer;';
      } else if (isBlocked) {
        tagClass += ' is-from-tag';
        icon = '<svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="display:inline-block; vertical-align:middle; margin-right:3px;"><circle cx="12" cy="12" r="10"></circle><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"></line></svg>';
        style = 'background:rgba(244,63,94,0.18); color:var(--accent-clay, #f43f5e); border:1px solid rgba(244,63,94,0.4); font-weight:600; cursor:pointer;';
      } else if (isChild) {
        tagClass += ' is-from-tag';
        icon = '<svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="display:inline-block; vertical-align:middle; margin-right:3px;"><polyline points="9 18 15 12 9 6"></polyline></svg>';
        style = 'background:rgba(16,185,129,0.18); color:var(--accent-green, #10b981); border:1px solid rgba(16,185,129,0.4); font-weight:600; cursor:pointer;';
      } else if (isRef) {
        tagClass += ' is-from-tag';
        icon = '<svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="display:inline-block; vertical-align:middle; margin-right:3px;"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline></svg>';
        style = 'background:rgba(192,132,252,0.18); color:#c084fc; border:1px dashed rgba(192,132,252,0.4); font-weight:600; cursor:pointer;';
      }

      const isLineage = isFrom || isBlocked || isChild || isRef;
      const actionAttrs = isLineage ? `onclick="event.stopPropagation(); window.navigateToLineageSource && window.navigateToLineageSource('${escapeHtml(t)}', '${targetId}')" onmouseenter="window.highlightLineageHover && window.highlightLineageHover('${escapeHtml(t)}', '${targetId}', true)" onmouseleave="window.highlightLineageHover && window.highlightLineageHover('${escapeHtml(t)}', '${targetId}', false)"` : '';
      const titleAttr = isLineage ? `Click to fly camera to source, Hover to highlight lineage: ${escapeHtml(t)}` : escapeHtml(t);

      return `<span class="${tagClass}" style="display:inline-flex; align-items:center; font-size:10px; padding:1px 6px; border-radius:4px; max-width:100%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; ${style}" title="${titleAttr}" ${actionAttrs}>${icon}${escapeHtml(t)}</span>`;
    };

    let tagsContainer = el.querySelector('.canvas-task-tags');
    const tagsHtml = parsedTags.map(t => buildTagBadge(t, safeId)).join('');

    if (tagsContainer) {
      tagsContainer.innerHTML = tagsHtml;
      tagsContainer.style.display = parsedTags.length ? 'flex' : 'none';
    } else if (parsedTags.length) {
      const newContainer = document.createElement('div');
      newContainer.className = 'canvas-task-tags';
      newContainer.style.cssText = 'display:flex; flex-wrap:wrap; gap:4px; margin:4px 0 3px;';
      newContainer.innerHTML = tagsHtml;
      const metaRow = el.querySelector('.task-meta-row');
      if (metaRow) el.insertBefore(newContainer, metaRow);
      else el.appendChild(newContainer);
    }
  }

  // 5. Interactive Task List Unit on Canvas (Checklist Card)
  createTaskList(x, y, title = 'Project Task Checklist', items = [], swimlane = 'Rollout ERP & Digitalizare', id = null) {
    const listId = id || `tlist_${Math.random().toString(36).substring(2, 9)}`;
    const data = { id: listId, type: 'tasklist', x, y, title, items, swimlane };
    this.elements.set(listId, data);
    const el = this.renderTaskListDom(data);
    this.notifyUpdate('element:create', data);
    return el;
  }

  renderTaskListDom(data) {
    const el = document.createElement('div');
    el.className = 'canvas-card canvas-tasklist-card';
    el.id = data.id;
    el.style.left = `${data.x}px`;
    el.style.top = `${data.y}px`;
    el.style.width = '280px';

    const renderItemsHtml = () => {
      return (data.items || []).map((item, idx) => `
        <div class="canvas-tasklist-item ${item.done ? 'done' : ''}" data-idx="${idx}">
          <input type="checkbox" ${item.done ? 'checked' : ''} onchange="window.toggleCanvasTaskListItem('${escapeHtml(data.id)}', ${idx}, this.checked)">
          <span class="canvas-tasklist-text" contenteditable="true" spellcheck="false" onblur="window.editCanvasTaskListItem('${escapeHtml(data.id)}', ${idx}, this.innerText)">${escapeHtml(item.title)}</span>
          <button class="canvas-item-del-btn" onclick="window.deleteCanvasTaskListItem('${escapeHtml(data.id)}', ${idx})">×</button>
        </div>
      `).join('');
    };

    el.innerHTML = `
      <div class="canvas-tasklist-header">
        <span class="canvas-tasklist-title" contenteditable="true" spellcheck="false">${escapeHtml(data.title)}</span>
        <span class="canvas-swimlane-badge">${escapeHtml(data.swimlane || 'Project')}</span>
      </div>
      <div class="canvas-tasklist-body" id="list-body-${escapeHtml(data.id)}">
        ${renderItemsHtml()}
      </div>
      <div class="canvas-tasklist-add-row">
        <input type="text" placeholder="+ Add task to unit..." class="search-input" style="flex:1; padding:3px 6px; font-size:11px;" onkeydown="if(event.key==='Enter'){window.addCanvasTaskListItem('${escapeHtml(data.id)}', this.value); this.value='';}">
      </div>
      <button class="btn-primary canvas-sync-tasks-btn" onclick="window.syncTaskListToWorkspace('${escapeHtml(data.id)}')" style="display:flex; align-items:center; justify-content:center; gap:6px;">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z"></path><path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z"></path></svg>
        <span>Convert All to Workspace Tasks</span>
      </button>
    `;

    this.attachElementInteraction(el, data.id);
    this.world.appendChild(el);
    return el;
  }

  // 6. Image Node on Canvas
  createImageNode(x, y, src, width = 280, height = 'auto', swimlane = '', id = null) {
    const imgId = id || `img_${Math.random().toString(36).substring(2, 9)}`;
    const data = { id: imgId, type: 'image', x, y, src, width, height, swimlane };
    this.elements.set(imgId, data);
    const el = this.renderImageNodeDom(data);
    this.notifyUpdate('element:create', data);
    return el;
  }

  renderImageNodeDom(data) {
    const el = document.createElement('div');
    el.className = 'canvas-card canvas-image-card';
    el.id = data.id;
    el.style.left = `${data.x}px`;
    el.style.top = `${data.y}px`;
    el.style.width = `${data.width}px`;

    const safeSwimlane = data.swimlane ? `<span class="canvas-swimlane-badge" style="position:absolute; top:6px; left:6px; z-index:2;">${escapeHtml(data.swimlane)}</span>` : '';
    // Protect src against javascript: URLs
    const safeSrc = (data.src && (data.src.startsWith('data:image/') || data.src.startsWith('http://') || data.src.startsWith('https://') || data.src.startsWith('/'))) ? data.src : '';

    el.innerHTML = `
      ${safeSwimlane}
      <img src="${safeSrc}" class="canvas-pasted-img" style="width:100%; border-radius:var(--radius-md); display:block;" alt="Canvas Image">
    `;

    this.attachElementInteraction(el, data.id);
    this.world.appendChild(el);
    return el;
  }

  // 7. Document Card Embed Node (AFFiNE Page-in-Canvas standard)
  createDocCard(x, y, doc, id = null, swimlane = '') {
    const docId = id || `dcard_${doc.id || Math.random().toString(36).substring(2, 9)}`;
    const data = { id: docId, type: 'doc', x, y, doc, swimlane: swimlane || doc.project || doc.swimlane || '' };
    this.elements.set(docId, data);
    const el = this.renderDocCardDom(data);
    this.notifyUpdate('element:create', data);
    return el;
  }

  renderDocCardDom(data) {
    const el = document.createElement('div');
    el.className = 'canvas-card canvas-doc-card';
    el.id = data.id;
    el.style.left = `${data.x}px`;
    el.style.top = `${data.y}px`;
    el.style.width = '280px';
    el.style.padding = '12px 14px';
    el.style.background = 'var(--bg-surface-elevated)';
    el.style.border = '1px solid var(--border-default)';
    el.style.borderRadius = 'var(--radius-lg)';
    el.style.boxShadow = 'var(--shadow-md)';

    const doc = data.doc || { id: 'doc', title: 'Document', content: '' };
    const rawPreview = (doc.content || '').replace(/[#*`_\[\]]/g, '').replace(/\n+/g, ' ').trim();
    const preview = rawPreview.substring(0, 95);

    const safeTitle = escapeHtml(doc.title || 'Untitled Document');
    const safeDocId = escapeHtml(doc.id || '');
    const safePreview = escapeHtml(preview || 'No content preview available...');
    const safeSwimlane = data.swimlane ? `<span class="canvas-swimlane-badge" style="font-size:9.5px; padding:1px 6px;">${escapeHtml(data.swimlane)}</span>` : '';

    el.innerHTML = `
      <div class="canvas-doc-card-header" style="display:flex; align-items:center; justify-content:space-between; margin-bottom:8px;">
        <div style="display:flex; align-items:center; gap:6px;">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" style="color:var(--brand-amber);"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line></svg>
          <span style="font-size:10px; font-weight:700; text-transform:uppercase; color:var(--brand-amber); letter-spacing:0.5px;">PAGE DOC</span>
        </div>
        ${safeSwimlane}
      </div>
      <div style="font-weight:700; font-size:13.5px; color:var(--text-primary); margin-bottom:6px; line-height:1.35;">${safeTitle}</div>
      <div style="font-size:11.5px; color:var(--text-secondary); line-height:1.45; margin-bottom:12px; max-height:48px; overflow:hidden;">${safePreview}...</div>
      <div style="display:flex; justify-content:space-between; align-items:center; border-top:1px solid var(--border-subtle); padding-top:8px;">
        <span style="font-size:10.5px; color:var(--text-muted);">${safeDocId}</span>
        <button class="btn-secondary canvas-open-doc-btn" style="padding:2px 8px; font-size:10.5px; display:inline-flex; align-items:center; gap:4px; font-weight:600;">
          <span>Open Doc</span>
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path><polyline points="15 3 21 3 21 9"></polyline><line x1="10" y1="14" x2="21" y2="3"></line></svg>
        </button>
      </div>
    `;

    el.querySelector('.canvas-open-doc-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (window.openDocById) {
        window.openDocById(doc.id);
      } else if (window.openDoc) {
        window.openDoc(doc.id, doc.title, doc.content);
      }
    });

    this.attachElementInteraction(el, data.id);
    this.world.appendChild(el);
    return el;
  }

  // Project / Swimlane Assignment
  assignSelectedSwimlane(swimlaneName) {
    if (!this.selectedElement) return;
    const id = this.selectedElement.id;
    const data = this.elements.get(id);
    if (!data) return;

    data.swimlane = swimlaneName;
    let badge = this.selectedElement.querySelector('.canvas-swimlane-badge');
    if (!badge && swimlaneName) {
      badge = document.createElement('span');
      badge.className = 'canvas-swimlane-badge';
      this.selectedElement.prepend(badge);
    }
    if (badge) {
      badge.innerText = swimlaneName;
      badge.style.display = swimlaneName ? 'inline-flex' : 'none';
    }
    this.notifyUpdate('element:edit', data);
  }

  // Geometry Helper for Arrows, Midpoint Calculation & Live Previews
  calculateConnectorGeometry(fromPos, toPos, mode = 'curve', forcedStartSide = null) {
    const fLeft = fromPos.left !== undefined ? fromPos.left : (fromPos.x || 0);
    const fTop = fromPos.top !== undefined ? fromPos.top : (fromPos.y || 0);
    const fW = fromPos.width || 180;
    const fH = fromPos.height || 90;

    const tLeft = toPos.left !== undefined ? toPos.left : (toPos.x !== undefined ? toPos.x : 0);
    const tTop = toPos.top !== undefined ? toPos.top : (toPos.y !== undefined ? toPos.y : 0);
    const tW = toPos.width !== undefined ? toPos.width : 0;
    const tH = toPos.height !== undefined ? toPos.height : 0;

    const fCenterX = fLeft + fW / 2;
    const fCenterY = fTop + fH / 2;
    const tCenterX = tLeft + tW / 2;
    const tCenterY = tTop + tH / 2;

    const dx = tCenterX - fCenterX;
    const dy = tCenterY - fCenterY;

    let startX, startY, endX, endY, cx1, cy1, cx2, cy2;

    if (forcedStartSide === 'top') {
      startX = fCenterX;
      startY = fTop;
    } else if (forcedStartSide === 'bottom') {
      startX = fCenterX;
      startY = fTop + fH;
    } else if (forcedStartSide === 'left') {
      startX = fLeft;
      startY = fCenterY;
    } else if (forcedStartSide === 'right') {
      startX = fLeft + fW;
      startY = fCenterY;
    }

    if (Math.abs(dx) >= Math.abs(dy)) {
      if (dx >= 0) {
        if (!forcedStartSide) {
          startX = fLeft + fW;
          startY = fCenterY;
        }
        endX = tLeft;
        endY = tCenterY;
        cx1 = startX + Math.max(30, dx * 0.45);
        cy1 = startY;
        cx2 = endX - Math.max(30, dx * 0.45);
        cy2 = endY;
      } else {
        if (!forcedStartSide) {
          startX = fLeft;
          startY = fCenterY;
        }
        endX = tLeft + tW;
        endY = tCenterY;
        cx1 = startX - Math.max(30, Math.abs(dx) * 0.45);
        cy1 = startY;
        cx2 = endX + Math.max(30, Math.abs(dx) * 0.45);
        cy2 = endY;
      }
    } else {
      if (dy >= 0) {
        if (!forcedStartSide) {
          startX = fCenterX;
          startY = fTop + fH;
        }
        endX = tCenterX;
        endY = tTop;
        cx1 = startX;
        cy1 = startY + Math.max(30, dy * 0.45);
        cx2 = endX;
        cy2 = endY - Math.max(30, dy * 0.45);
      } else {
        if (!forcedStartSide) {
          startX = fCenterX;
          startY = fTop;
        }
        endX = tCenterX;
        endY = tTop + tH;
        cx1 = startX;
        cy1 = startY - Math.max(30, Math.abs(dy) * 0.45);
        cx2 = endX;
        cy2 = endY + Math.max(30, Math.abs(dy) * 0.45);
      }
    }

    if (forcedStartSide === 'top') {
      cx1 = startX;
      cy1 = startY - Math.max(30, Math.abs(dy) * 0.45);
    } else if (forcedStartSide === 'bottom') {
      cx1 = startX;
      cy1 = startY + Math.max(30, Math.abs(dy) * 0.45);
    } else if (forcedStartSide === 'left') {
      cx1 = startX - Math.max(30, Math.abs(dx) * 0.45);
      cy1 = startY;
    } else if (forcedStartSide === 'right') {
      cx1 = startX + Math.max(30, Math.abs(dx) * 0.45);
      cy1 = startY;
    }

    let dStr = '';
    let midX = (startX + endX) / 2;
    let midY = (startY + endY) / 2;

    if (mode === 'orthogonal') {
      const isHorizontalStep = forcedStartSide ? (forcedStartSide === 'left' || forcedStartSide === 'right') : (Math.abs(dx) >= Math.abs(dy));
      if (isHorizontalStep) {
        // Horizontal primary routing: step horizontally at midpoint
        const segMidX = (startX + endX) / 2;
        dStr = `M ${startX} ${startY} L ${segMidX} ${startY} L ${segMidX} ${endY} L ${endX} ${endY}`;
        midX = segMidX;
        midY = (startY + endY) / 2;
      } else {
        // Vertical primary routing: step vertically at midpoint
        const segMidY = (startY + endY) / 2;
        dStr = `M ${startX} ${startY} L ${startX} ${segMidY} L ${endX} ${segMidY} L ${endX} ${endY}`;
        midX = (startX + endX) / 2;
        midY = segMidY;
      }
    } else if (mode === 'straight') {
      dStr = `M ${startX} ${startY} L ${endX} ${endY}`;
      midX = (startX + endX) / 2;
      midY = (startY + endY) / 2;
    } else {
      // Smooth Cubic Bezier
      dStr = `M ${startX} ${startY} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${endX} ${endY}`;
      // Midpoint on cubic Bezier at t=0.5
      midX = 0.125 * startX + 0.375 * cx1 + 0.375 * cx2 + 0.125 * endX;
      midY = 0.125 * startY + 0.375 * cy1 + 0.375 * cy2 + 0.125 * endY;
    }

    return { dStr, startX, startY, endX, endY, midX, midY };
  }

  // Helper to get marker ID based on color & direction, dynamically generating matching SVG markers on demand
  getMarkerUrl(color, isStart = false) {
    if (!color) color = this.getThemeBrandColor();
    const safeId = color.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
    const markerId = isStart ? `arrowhead-start-${safeId}` : `arrowhead-${safeId}`;

    if (!this.svgLayer || !document.contains(this.svgLayer)) {
      this.svgLayer = document.getElementById('canvas-svg-layer');
    }
    if (this.svgLayer) {
      let defs = this.svgLayer.querySelector('defs');
      if (!defs) {
        defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
        this.svgLayer.prepend(defs);
      }
      if (!defs.querySelector(`#${markerId}`)) {
        const marker = document.createElementNS('http://www.w3.org/2000/svg', 'marker');
        marker.setAttribute('id', markerId);
        marker.setAttribute('markerWidth', '8');
        marker.setAttribute('markerHeight', '8');
        marker.setAttribute('refX', isStart ? '2' : '6');
        marker.setAttribute('refY', '4');
        marker.setAttribute('orient', isStart ? 'auto-start-reverse' : 'auto');
        marker.innerHTML = `<polygon points="0 1, 8 4, 0 7" fill="${color}" />`;
        defs.appendChild(marker);
      }
    }
    return `url(#${markerId})`;
  }

  // Replace arrow contents without breaking the alias to the active
  // sheet's array (reassigning would orphan arrows on switch/persist).
  replaceArrows(next) {
    this.arrows.length = 0;
    this.arrows.push(...next);
  }

  // Connectors Management (BlockSuite & Draw.io parity)
  createConnector(fromId, toId, color = null, mode = 'curve', style = 'solid', arrowHead = 'end', label = '') {
    if (!fromId || !toId || fromId === toId) return;
    if (!color) color = this.getThemeBrandColor();
    const arrowId = `arr_${fromId}_${toId}`;
    // In-place: this.arrows aliases the active sheet's array; reassigning
    // would detach it and lose arrows on sheet switch / persist.
    this.replaceArrows(this.arrows.filter(a => a.id !== arrowId));
    const arrowObj = { id: arrowId, fromId, toId, color, mode, style, arrowHead, label };
    this.arrows.push(arrowObj);
    this.renderArrows();
    this.notifyUpdate('connector:add', arrowObj);
    return arrowObj;
  }

  removeConnector(arrowId) {
    if (!arrowId) return;
    const arrow = this.arrows.find(a => a.id === arrowId);
    this.replaceArrows(this.arrows.filter(a => a.id !== arrowId));
    if (this.selectedArrowId === arrowId) {
      this.selectedArrowId = null;
      document.getElementById('arrow-action-toolbar')?.classList.remove('active');
      this.removeSelectedArrowControllers();
    }
    this.renderArrows();
    this.notifyUpdate('connector:delete', { id: arrowId, fromId: arrow ? arrow.fromId : null, toId: arrow ? arrow.toId : null });
  }

  selectArrow(arrowId) {
    this.deselect();
    this.selectedArrowId = arrowId;
    const arrow = this.arrows.find(a => a.id === arrowId);
    if (!arrow) return;

    document.querySelectorAll('.svg-arrow-group').forEach(g => {
      if (g.dataset.arrowId === arrowId) g.classList.add('selected');
      else g.classList.remove('selected');
    });

    const fromEl = document.getElementById(arrow.fromId);
    const toEl = document.getElementById(arrow.toId);
    if (fromEl && toEl) {
      const geom = this.calculateConnectorGeometry(
        { left: parseFloat(fromEl.style.left) || 0, top: parseFloat(fromEl.style.top) || 0, width: fromEl.offsetWidth || 180, height: fromEl.offsetHeight || 90 },
        { left: parseFloat(toEl.style.left) || 0, top: parseFloat(toEl.style.top) || 0, width: toEl.offsetWidth || 180, height: toEl.offsetHeight || 90 },
        arrow.mode || 'curve'
      );
      this.renderSelectedArrowControllers(arrow, geom);
      this.updateArrowToolbarPosition(geom);
    }
  }

  renderSelectedArrowControllers(arrow, geom) {
    this.removeSelectedArrowControllers();

    const layer = this.world;
    if (!layer) return;

    // Start handle
    const startHandle = document.createElement('div');
    startHandle.className = 'line-controller line-start';
    startHandle.style.left = `${geom.startX}px`;
    startHandle.style.top = `${geom.startY}px`;
    startHandle.title = 'Drag to reconnect start point';

    startHandle.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      this.startDraggingConnector(arrow.toId, 'auto', e, 'source', arrow);
    });

    // End handle
    const endHandle = document.createElement('div');
    endHandle.className = 'line-controller line-end';
    endHandle.style.left = `${geom.endX}px`;
    endHandle.style.top = `${geom.endY}px`;
    endHandle.title = 'Drag to reconnect end point';

    endHandle.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      this.startDraggingConnector(arrow.fromId, 'auto', e, 'target', arrow);
    });

    layer.appendChild(startHandle);
    layer.appendChild(endHandle);
  }

  removeSelectedArrowControllers() {
    this.world.querySelectorAll('.line-controller').forEach(el => el.remove());
  }

  updateArrowToolbarPosition(geom) {
    const toolbar = document.getElementById('arrow-action-toolbar');
    if (!toolbar) return;

    if (!geom) {
      const arrow = this.arrows.find(a => a.id === this.selectedArrowId);
      if (!arrow) {
        toolbar.classList.remove('active');
        return;
      }
      const fromEl = document.getElementById(arrow.fromId);
      const toEl = document.getElementById(arrow.toId);
      if (!fromEl || !toEl) {
        toolbar.classList.remove('active');
        return;
      }
      geom = this.calculateConnectorGeometry(
        { left: parseFloat(fromEl.style.left) || 0, top: parseFloat(fromEl.style.top) || 0, width: fromEl.offsetWidth || 180, height: fromEl.offsetHeight || 90 },
        { left: parseFloat(toEl.style.left) || 0, top: parseFloat(toEl.style.top) || 0, width: toEl.offsetWidth || 180, height: toEl.offsetHeight || 90 },
        arrow.mode || 'curve'
      );
    }

    const vpRect = this.viewport.getBoundingClientRect();
    const midScreenX = geom.midX * this.camera.zoom + this.camera.x;
    const midScreenY = geom.midY * this.camera.zoom + this.camera.y;

    const clampedX = Math.max(160, Math.min(vpRect.width - 160, midScreenX));
    const clampedY = Math.max(80, Math.min(vpRect.height - 40, midScreenY));

    toolbar.style.left = `${clampedX}px`;
    toolbar.style.top = `${clampedY}px`;
    toolbar.classList.add('active');
  }

  changeSelectedArrowMode(mode) {
    if (!this.selectedArrowId) return;
    const arrow = this.arrows.find(a => a.id === this.selectedArrowId);
    if (arrow) {
      arrow.mode = mode;
      this.renderArrows();
      this.selectArrow(arrow.id);
      this.notifyUpdate('connector:edit', arrow);
    }
  }

  toggleSelectedArrowDashed() {
    if (!this.selectedArrowId) return;
    const arrow = this.arrows.find(a => a.id === this.selectedArrowId);
    if (arrow) {
      arrow.style = arrow.style === 'dashed' ? 'solid' : 'dashed';
      this.renderArrows();
      this.selectArrow(arrow.id);
      this.notifyUpdate('connector:edit', arrow);
    }
  }

  cycleSelectedArrowhead() {
    if (!this.selectedArrowId) return;
    const arrow = this.arrows.find(a => a.id === this.selectedArrowId);
    if (arrow) {
      const order = ['end', 'both', 'none'];
      const nextIdx = (order.indexOf(arrow.arrowHead || 'end') + 1) % order.length;
      arrow.arrowHead = order[nextIdx];
      this.renderArrows();
      this.selectArrow(arrow.id);
      this.notifyUpdate('connector:edit', arrow);
    }
  }

  changeSelectedArrowColor(color) {
    if (!this.selectedArrowId) return;
    const arrow = this.arrows.find(a => a.id === this.selectedArrowId);
    if (arrow) {
      arrow.color = color;
      this.renderArrows();
      this.selectArrow(arrow.id);
      this.notifyUpdate('connector:edit', arrow);
    }
  }

  editSelectedArrowLabel() {
    if (!this.selectedArrowId) return;
    const arrow = this.arrows.find(a => a.id === this.selectedArrowId);
    if (!arrow) return;
    const current = arrow.label || '';
    if (window.showCustomPrompt) {
      window.showCustomPrompt({
        title: 'Arrow Connector Label',
        desc: 'Enter text label for this relationship (leave blank to remove):',
        placeholder: 'e.g. Depends on, Blocks, Part of...',
        value: current,
        confirmText: 'Save Label',
        onConfirm: (val) => {
          arrow.label = (val || '').trim();
          this.renderArrows();
          this.selectArrow(arrow.id);
          this.notifyUpdate('connector:edit', arrow);
        }
      });
    } else {
      const input = prompt('Enter arrow text label (or leave empty to remove):', current);
      if (input !== null) {
        arrow.label = input.trim();
        this.renderArrows();
        this.selectArrow(arrow.id);
        this.notifyUpdate('connector:edit', arrow);
      }
    }
  }

  deselectArrow() {
    if (this.selectedArrowId) {
      this.selectedArrowId = null;
      document.querySelectorAll('.svg-arrow-group.selected').forEach(g => g.classList.remove('selected'));
      this.removeSelectedArrowControllers();
      document.getElementById('arrow-action-toolbar')?.classList.remove('active');
    }
  }

  deleteSelectedArrow() {
    if (this.selectedArrowId) {
      this.removeConnector(this.selectedArrowId);
    }
  }

  renderArrows() {
    if (!this.svgLayer || !document.contains(this.svgLayer)) {
      this.svgLayer = document.getElementById('canvas-svg-layer');
    }
    if (!this.svgLayer) return;
    let container = document.getElementById('svg-arrows-group');
    if (!container) {
      container = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      container.id = 'svg-arrows-group';
      this.svgLayer.appendChild(container);
    }
    container.innerHTML = '';

    // Filter out invalid or self-referential arrows
    this.replaceArrows(this.arrows.filter(a => a && a.fromId && a.toId && a.fromId !== a.toId));

    this.arrows.forEach(a => {
      const fromEl = document.getElementById(a.fromId);
      const toEl = document.getElementById(a.toId);
      if (!fromEl || !toEl) return;

      const fLeft = parseFloat(fromEl.style.left) || 0;
      const fTop = parseFloat(fromEl.style.top) || 0;
      const fW = fromEl.offsetWidth || 180;
      const fH = fromEl.offsetHeight || 90;

      const tLeft = parseFloat(toEl.style.left) || 0;
      const tTop = parseFloat(toEl.style.top) || 0;
      const tW = toEl.offsetWidth || 180;
      const tH = toEl.offsetHeight || 90;

      const geom = this.calculateConnectorGeometry(
        { left: fLeft, top: fTop, width: fW, height: fH },
        { left: tLeft, top: tTop, width: tW, height: tH },
        a.mode || 'curve'
      );

      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      g.setAttribute('class', `svg-arrow-group ${this.selectedArrowId === a.id ? 'selected' : ''}`);
      g.dataset.arrowId = a.id;

      // Invisible wider hitbox for easy click / hover / eraser
      const hitbox = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      hitbox.setAttribute('class', 'svg-arrow-hitbox');
      hitbox.setAttribute('d', geom.dStr);
      g.appendChild(hitbox);

      // Visible styled arrow line
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('class', 'svg-arrow-path');
      path.setAttribute('d', geom.dStr);
      path.setAttribute('stroke', a.color || this.getThemeBrandColor());
      path.setAttribute('stroke-width', '2.5');
      path.setAttribute('stroke-linecap', 'round');
      path.setAttribute('stroke-linejoin', 'round');
      path.setAttribute('fill', 'none');

      if (a.style === 'dashed') {
        path.setAttribute('stroke-dasharray', '6 4');
      }

      const headMode = a.arrowHead || 'end';
      if (headMode === 'end' || headMode === 'both') {
        path.setAttribute('marker-end', this.getMarkerUrl(a.color, false));
      }
      if (headMode === 'both') {
        path.setAttribute('marker-start', this.getMarkerUrl(a.color, true));
      }

      g.appendChild(path);

      // Optional Inline Text Label (Draw.io / AFFiNE style badge)
      if (a.label && a.label.trim()) {
        const labelG = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        labelG.setAttribute('class', 'svg-arrow-label-group');

        const approxW = Math.max(48, a.label.length * 7.5 + 16);
        const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        rect.setAttribute('class', 'svg-arrow-label-rect');
        rect.setAttribute('x', `${geom.midX - approxW / 2}`);
        rect.setAttribute('y', `${geom.midY - 10}`);
        rect.setAttribute('width', `${approxW}`);
        rect.setAttribute('height', '20');
        rect.setAttribute('rx', '4');
        labelG.appendChild(rect);

        const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
        text.setAttribute('class', 'svg-arrow-label-text');
        text.setAttribute('x', `${geom.midX}`);
        text.setAttribute('y', `${geom.midY}`);
        text.textContent = a.label;
        labelG.appendChild(text);

        labelG.addEventListener('dblclick', (e) => {
          e.stopPropagation();
          this.selectedArrowId = a.id;
          this.editSelectedArrowLabel();
        });

        g.appendChild(labelG);
      }

      g.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this.activeTool === 'eraser') {
          this.removeConnector(a.id);
          return;
        }
        this.selectArrow(a.id);
      });

      g.addEventListener('dblclick', (e) => {
        e.stopPropagation();
        this.selectedArrowId = a.id;
        this.editSelectedArrowLabel();
      });

      container.appendChild(g);
    });

    if (this.selectedArrowId) {
      const selArrow = this.arrows.find(a => a.id === this.selectedArrowId);
      if (selArrow) {
        const fromEl = document.getElementById(selArrow.fromId);
        const toEl = document.getElementById(selArrow.toId);
        if (fromEl && toEl) {
          const geom = this.calculateConnectorGeometry(
            { left: parseFloat(fromEl.style.left) || 0, top: parseFloat(fromEl.style.top) || 0, width: fromEl.offsetWidth || 180, height: fromEl.offsetHeight || 90 },
            { left: parseFloat(toEl.style.left) || 0, top: parseFloat(toEl.style.top) || 0, width: toEl.offsetWidth || 180, height: toEl.offsetHeight || 90 },
            selArrow.mode || 'curve'
          );
          this.renderSelectedArrowControllers(selArrow, geom);
          this.updateArrowToolbarPosition(geom);
        }
      }
    }
  }

  // Draw.io & AFFiNE Cardinal Handles + Quick Connect Directional Buttons
  attachConnectorHandles(el, id) {
    if (el.querySelector('.canvas-connector-handles-group')) return;
    const group = document.createElement('div');
    group.className = 'canvas-connector-handles-group';
    group.innerHTML = `
      <!-- 4 Cardinal Drag-to-Connect Handles -->
      <div class="canvas-connector-handle handle-top" data-handle="top" title="Drag to connect arrow">
        <svg width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
      </div>
      <div class="canvas-connector-handle handle-right" data-handle="right" title="Drag to connect arrow">
        <svg width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
      </div>
      <div class="canvas-connector-handle handle-bottom" data-handle="bottom" title="Drag to connect arrow">
        <svg width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
      </div>
      <div class="canvas-connector-handle handle-left" data-handle="left" title="Drag to connect arrow">
        <svg width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
      </div>

      <!-- 4 Draw.io Style Quick-Connect Directional Buttons (Click to spawn connected branch, Drag to connect) -->
      <div class="canvas-quick-connect-btn qc-top" data-direction="top" title="Click to spawn connected node above (or Drag to connect)">
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="18 15 12 9 6 15"></polyline></svg>
      </div>
      <div class="canvas-quick-connect-btn qc-right" data-direction="right" title="Click to spawn connected node to the right (or Drag to connect)">
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="9 18 15 12 9 6"></polyline></svg>
      </div>
      <div class="canvas-quick-connect-btn qc-bottom" data-direction="bottom" title="Click to spawn connected node below (or Drag to connect)">
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="6 9 12 15 18 9"></polyline></svg>
      </div>
      <div class="canvas-quick-connect-btn qc-left" data-direction="left" title="Click to spawn connected node to the left (or Drag to connect)">
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="15 18 9 12 15 6"></polyline></svg>
      </div>
    `;

    group.querySelectorAll('.canvas-connector-handle').forEach(handle => {
      handle.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        e.preventDefault();
        const side = handle.dataset.handle;
        this.startDraggingConnector(id, side, e);
      });
    });

    group.querySelectorAll('.canvas-quick-connect-btn').forEach(btn => {
      btn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        e.preventDefault();
        const dir = btn.dataset.direction;
        const startX = e.clientX;
        const startY = e.clientY;
        let isDrag = false;

        const onMoveCheck = (moveEvt) => {
          if (Math.hypot(moveEvt.clientX - startX, moveEvt.clientY - startY) > 5) {
            isDrag = true;
            window.removeEventListener('pointermove', onMoveCheck);
            this.startDraggingConnector(id, dir, moveEvt);
          }
        };
        const onUpCheck = () => {
          window.removeEventListener('pointermove', onMoveCheck);
          window.removeEventListener('pointerup', onUpCheck);
          if (!isDrag) {
            this.quickConnectSpawn(id, dir);
          }
        };
        window.addEventListener('pointermove', onMoveCheck);
        window.addEventListener('pointerup', onUpCheck, { once: true });
      });
    });

    el.appendChild(group);
  }

  // Draw.io Instant One-Click Branch Spawner
  quickConnectSpawn(sourceId, direction = 'right') {
    const srcData = this.elements.get(sourceId);
    if (!srcData) return;

    const srcDom = document.getElementById(sourceId);
    const sw = srcDom ? srcDom.offsetWidth : (srcData.width || 180);
    const sh = srcDom ? srcDom.offsetHeight : (srcData.height || 90);

    let newX = srcData.x + sw + 70;
    let newY = srcData.y;

    if (direction === 'bottom') {
      newX = srcData.x;
      newY = srcData.y + sh + 50;
    } else if (direction === 'left') {
      newX = srcData.x - sw - 70;
      newY = srcData.y;
    } else if (direction === 'top') {
      newX = srcData.x;
      newY = srcData.y - sh - 50;
    }

    let newNode;
    if (srcData.type === 'shape') {
      newNode = this.createShape(newX, newY, srcData.shapeType || 'shape-rect', srcData.width || 180, srcData.height || 100, 'Connected Process', null, srcData.swimlane);
    } else {
      newNode = this.createNote(newX, newY, 'New Concept', 'Add description or specifications...', srcData.color || 'yellow', null, srcData.swimlane);
    }

    this.createConnector(sourceId, newNode.id);
    newNode.classList.add('just-spawned');
    this.selectElement(newNode);
    if (window.showToast) window.showToast('Created connected element (Draw.io style)', 'success');
    return newNode;
  }

  // 8-Point Bounding Box Resize Handles (Draw.io / AFFiNE standard)
  attachResizeHandles(el, id) {
    if (el.querySelector('.handle-nw')) return;

    const handles = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
    handles.forEach(dir => {
      const h = document.createElement('div');
      h.className = `canvas-resize-handle handle-${dir}`;
      h.dataset.resizeDir = dir;
      h.title = 'Drag to resize element';

      h.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        e.preventDefault();

        const data = this.elements.get(id);
        if (!data) return;

        const startW = el.offsetWidth || data.width || 180;
        const startH = el.offsetHeight || data.height || 90;
        const startLeft = parseFloat(el.style.left) || data.x || 0;
        const startTop = parseFloat(el.style.top) || data.y || 0;
        const startWorld = this.screenToWorld(e.clientX, e.clientY);

        const onResizeMove = (moveEvt) => {
          const curWorld = this.screenToWorld(moveEvt.clientX, moveEvt.clientY);
          const dw = curWorld.x - startWorld.x;
          const dh = curWorld.y - startWorld.y;

          let newW = startW;
          let newH = startH;
          let newLeft = startLeft;
          let newTop = startTop;

          if (dir.includes('e')) newW = Math.max(120, startW + dw);
          if (dir.includes('s')) newH = Math.max(60, startH + dh);
          if (dir.includes('w')) {
            const clampedW = Math.max(120, startW - dw);
            newW = clampedW;
            newLeft = startLeft + (startW - clampedW);
          }
          if (dir.includes('n')) {
            const clampedH = Math.max(60, startH - dh);
            newH = clampedH;
            newTop = startTop + (startH - clampedH);
          }

          el.style.width = `${newW}px`;
          el.style.height = `${newH}px`;
          el.style.left = `${newLeft}px`;
          el.style.top = `${newTop}px`;

          data.width = newW;
          data.height = newH;
          data.x = newLeft;
          data.y = newTop;

          this.renderArrows();
          this.updateActionToolbarPosition();
        };

        const onResizeUp = () => {
          window.removeEventListener('pointermove', onResizeMove);
          window.removeEventListener('pointerup', onResizeUp);
          this.notifyUpdate('element:edit', data);
        };

        window.addEventListener('pointermove', onResizeMove);
        window.addEventListener('pointerup', onResizeUp);
      });

      el.appendChild(h);
    });
  }

  // Interactive Live Connector Drag (New or Re-attach endpoint)
  startDraggingConnector(fromId, startSide, e, connectorSide = 'target', existingArrow = null) {
    if (!fromId) return;
    const fromEl = document.getElementById(fromId);
    if (!fromEl) return;

    const startClientX = e ? e.clientX : 0;
    const startClientY = e ? e.clientY : 0;

    this.isConnecting = true;
    this.connectingFromId = fromId;
    this.connectingStartSide = startSide;

    fromEl.classList.add('arrow-source-selected');

    let previewPath = document.getElementById('active-arrow-preview');
    if (!previewPath) {
      previewPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      previewPath.id = 'active-arrow-preview';
      previewPath.setAttribute('stroke', existingArrow?.color || this.strokeColor || this.getThemeBrandColor());
      previewPath.setAttribute('stroke-width', '2.5');
      previewPath.setAttribute('stroke-dasharray', '5 4');
      previewPath.setAttribute('stroke-linecap', 'round');
      previewPath.setAttribute('fill', 'none');
      previewPath.style.pointerEvents = 'none';
      previewPath.setAttribute('marker-end', this.getMarkerUrl(existingArrow?.color || this.strokeColor || this.getThemeBrandColor(), false));
      this.svgLayer.appendChild(previewPath);
    }

    const onMove = (moveEvt) => {
      const curWorld = this.screenToWorld(moveEvt.clientX, moveEvt.clientY);
      const fLeft = parseFloat(fromEl.style.left) || 0;
      const fTop = parseFloat(fromEl.style.top) || 0;
      const fW = fromEl.offsetWidth || 180;
      const fH = fromEl.offsetHeight || 90;

      const elements = document.elementsFromPoint(moveEvt.clientX, moveEvt.clientY);
      const targetCard = elements.map(el => el.closest('.canvas-card')).find(el => el && el.id !== fromId);

      document.querySelectorAll('.canvas-card.arrow-target-hover').forEach(el => {
        if (el !== targetCard) el.classList.remove('arrow-target-hover');
      });

      let targetPos;
      if (targetCard) {
        targetCard.classList.add('arrow-target-hover');
        targetPos = {
          left: parseFloat(targetCard.style.left) || 0,
          top: parseFloat(targetCard.style.top) || 0,
          width: targetCard.offsetWidth || 180,
          height: targetCard.offsetHeight || 90
        };
      } else {
        targetPos = {
          left: curWorld.x,
          top: curWorld.y,
          width: 0,
          height: 0
        };
      }

      const geom = this.calculateConnectorGeometry(
        { left: fLeft, top: fTop, width: fW, height: fH },
        targetPos,
        existingArrow?.mode || 'curve',
        startSide === 'auto' ? null : startSide
      );
      previewPath.setAttribute('d', geom.dStr);
    };

    const onUp = (upEvt) => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);

      if (previewPath) previewPath.remove();
      fromEl.classList.remove('arrow-source-selected');
      document.querySelectorAll('.canvas-card.arrow-target-hover').forEach(el => el.classList.remove('arrow-target-hover'));

      const elements = document.elementsFromPoint(upEvt.clientX, upEvt.clientY);
      const targetCard = elements.map(el => el.closest('.canvas-card')).find(el => el && el.id !== fromId);

      if (targetCard && targetCard.id) {
        if (existingArrow) {
          if (connectorSide === 'source') {
            existingArrow.fromId = targetCard.id;
          } else {
            existingArrow.toId = targetCard.id;
          }
          this.renderArrows();
          this.selectArrow(existingArrow.id);
          this.notifyUpdate('connector:edit', existingArrow);
          if (window.showToast) window.showToast('Reconnected arrow endpoint!', 'success');
        } else {
          this.createConnector(fromId, targetCard.id, this.strokeColor || this.getThemeBrandColor(), 'curve');
          if (window.showToast) window.showToast('Connected elements with arrow!', 'success');
        }
        this.isConnecting = false;
        this.connectingFromId = null;
        this.connectingStartSide = null;
        if (this.activeTool === 'arrow') {
          this.setTool('select');
          document.querySelectorAll('.dock-tool-btn').forEach(btn => btn.classList.remove('active'));
          document.getElementById('tool-btn-select')?.classList.add('active');
        }
      } else {
        const moveDist = e ? Math.hypot(upEvt.clientX - startClientX, upEvt.clientY - startClientY) : 999;
        this.isConnecting = false;
        this.connectingFromId = null;
        this.connectingStartSide = null;

        if (existingArrow) {
          this.renderArrows();
          this.selectArrow(existingArrow.id);
        } else if (moveDist >= 35 && fromId) {
          this.showQuickSpawn(upEvt.clientX, upEvt.clientY, fromId);
        } else if (moveDist < 6 && this.activeTool === 'arrow') {
          this.arrowStartNode = fromId;
          fromEl.classList.add('arrow-source-selected');
          if (window.showToast) window.showToast('Click another element to connect arrow (or press Esc to cancel)', 'info');
        } else {
          if (this.activeTool === 'arrow') {
            this.setTool('select');
            document.querySelectorAll('.dock-tool-btn').forEach(btn => btn.classList.remove('active'));
            document.getElementById('tool-btn-select')?.classList.add('active');
          }
        }
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  }

  // Trigger Connector from Selected Element via Toolbar or Hotkey
  startConnectorFromSelected() {
    if (!this.selectedElement) return;
    const id = this.selectedElement.id;
    this.arrowStartNode = id;
    this.selectedElement.classList.add('arrow-source-selected');
    this.setTool('arrow');
    document.querySelectorAll('.dock-tool-btn').forEach(btn => btn.classList.remove('active'));
    document.getElementById('tool-btn-arrow')?.classList.add('active');
    if (window.showToast) window.showToast('Click another element to connect arrow (or press Esc to cancel)', 'info');
  }

  // Mindmap 2.0 Quick Branching
  insertMindmapChild(parentId, direction = 'right') {
    const parentData = this.elements.get(parentId);
    if (!parentData) return;

    const parentDom = document.getElementById(parentId);
    const pw = parentDom ? parentDom.offsetWidth : (parentData.width || 180);
    const ph = parentDom ? parentDom.offsetHeight : (parentData.height || 90);

    let newX = parentData.x + pw + 80;
    let newY = parentData.y;

    if (direction === 'bottom') {
      newX = parentData.x;
      newY = parentData.y + ph + 45;
    } else if (direction === 'left') {
      newX = parentData.x - 240;
      newY = parentData.y;
    } else if (direction === 'top') {
      newX = parentData.x;
      newY = parentData.y - ph - 45;
    }

    const childNode = this.createNote(newX, newY, 'New Sub-Topic', 'Expand ideas and action specs...', 'mint', null, parentData.swimlane);
    childNode.classList.add('just-spawned');
    this.createConnector(parentId, childNode.id);
    this.selectElement(childNode);
    if (window.showToast) window.showToast('Added Mindmap child branch', 'success');
    return childNode;
  }

  // Universal Element Interaction: Dragging, Selection, Resizing & Connectors
  attachElementInteraction(el, id) {
    this.attachConnectorHandles(el, id);
    this.attachResizeHandles(el, id);
    el.style.touchAction = 'none';
    let isDragging = false;
    let startWorld = { x: 0, y: 0 };
    let startEl = { x: 0, y: 0 };

    el.addEventListener('pointerdown', (e) => {
      if (this.activeTool === 'arrow') {
        e.stopPropagation();
        if (!this.arrowStartNode) {
          this.startDraggingConnector(id, 'auto', e);
        } else if (this.arrowStartNode !== id) {
          this.createConnector(this.arrowStartNode, id);
          document.getElementById(this.arrowStartNode)?.classList.remove('arrow-source-selected');
          this.arrowStartNode = null;
          document.getElementById('active-arrow-preview')?.remove();
          this.setTool('select');
          document.querySelectorAll('.dock-tool-btn').forEach(btn => btn.classList.remove('active'));
          document.getElementById('tool-btn-select')?.classList.add('active');
          if (window.showToast) window.showToast('Connected elements with arrow!', 'success');
        }
        return;
      }

      if (e.target.closest('.canvas-connector-handle') || e.target.closest('.canvas-quick-connect-btn') || e.target.closest('.canvas-resize-handle')) return;
      if (e.target.isContentEditable && e.detail > 1) return;
      // Touch has no double-click: tapping the text of an already-selected node
      // focuses it for editing instead of starting another drag.
      if (e.target.isContentEditable && e.pointerType !== 'mouse' && this.selectedElements.has(id)) return;
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'BUTTON') return;

      if (this.activeTool === 'eraser') {
        e.stopPropagation();
        this.removeElement(id);
        return;
      }

      if (this.activeTool === 'hand') return;

      e.stopPropagation();
      try { el.setPointerCapture(e.pointerId); } catch (err) {}

      if (!this.selectedElements.has(id)) {
        if (e.shiftKey || e.metaKey || e.ctrlKey) {
          this.selectedElements.add(id);
          el.classList.add('selected');
          this.selectedElement = el;
          const toolbar = document.getElementById('canvas-action-toolbar');
          if (toolbar) {
            toolbar.classList.add('active');
            this.updateActionToolbarPosition();
          }
        } else {
          this.selectElement(el);
        }
      } else {
        this.selectedElement = el;
      }

      isDragging = true;
      startWorld = this.screenToWorld(e.clientX, e.clientY);
      startEl = { x: parseFloat(el.style.left) || 0, y: parseFloat(el.style.top) || 0 };

      // Multi-element / Frame containment drag preparation
      const data = this.elements.get(id);
      const coMovedElements = [];

      if (this.selectedElements.size > 1 && this.selectedElements.has(id)) {
        this.selectedElements.forEach(selId => {
          if (selId !== id) {
            const childData = this.elements.get(selId);
            const dom = document.getElementById(selId);
            if (childData && dom) {
              coMovedElements.push({ id: selId, dom, startX: childData.x, startY: childData.y });
            }
          }
        });
      } else if (data && data.shapeType === 'shape-frame') {
        const fw = data.width || 380;
        const fh = data.height || 240;
        this.elements.forEach((childData, childId) => {
          if (childId !== id &&
              childData.x >= data.x && childData.x < data.x + fw &&
              childData.y >= data.y && childData.y < data.y + fh) {
            const dom = document.getElementById(childId);
            if (dom) {
              coMovedElements.push({ id: childId, dom, startX: childData.x, startY: childData.y });
            }
          }
        });
      }

      const onMove = (moveEvt) => {
        if (!isDragging) return;
        const nowWorld = this.screenToWorld(moveEvt.clientX, moveEvt.clientY);
        const dx = nowWorld.x - startWorld.x;
        const dy = nowWorld.y - startWorld.y;

        const newX = startEl.x + dx;
        const newY = startEl.y + dy;
        el.style.left = `${newX}px`;
        el.style.top = `${newY}px`;

        if (data) {
          data.x = newX;
          data.y = newY;
        }

        coMovedElements.forEach(c => {
          const cNewX = c.startX + dx;
          const cNewY = c.startY + dy;
          c.dom.style.left = `${cNewX}px`;
          c.dom.style.top = `${cNewY}px`;
          const cData = this.elements.get(c.id);
          if (cData) {
            cData.x = cNewX;
            cData.y = cNewY;
          }
        });

        this.renderArrows();
        this.updateActionToolbarPosition();
      };

      const onUp = () => {
        if (isDragging) {
          isDragging = false;
          if (data) {
            this.notifyUpdate('element:move', { id, x: data.x, y: data.y });
          }
          coMovedElements.forEach(c => {
            const cData = this.elements.get(c.id);
            if (cData) {
              this.notifyUpdate('element:move', { id: c.id, x: cData.x, y: cData.y });
            }
          });
        }
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    });

    el.addEventListener('input', () => {
      const data = this.elements.get(id);
      if (data) {
        if (data.type === 'note') {
          data.title = el.querySelector('.sticky-title')?.innerText || '';
          data.body = el.querySelector('.sticky-body')?.innerText || '';
        } else if (data.type === 'shape') {
          data.label = el.querySelector('.shape-text')?.innerText || '';
        } else if (data.type === 'text') {
          data.text = el.querySelector('.text-content')?.innerText || '';
        } else if (data.type === 'tasklist') {
          data.title = el.querySelector('.canvas-tasklist-title')?.innerText || '';
        }
        this.notifyUpdate('element:edit', data);
      }
    });
  }

  updateActionToolbarPosition() {
    if (!this.selectedElement) return;
    const toolbar = document.getElementById('canvas-action-toolbar');
    if (!toolbar || !toolbar.classList.contains('active')) return;

    const elRect = this.selectedElement.getBoundingClientRect();
    const vpRect = this.viewport.getBoundingClientRect();

    // Natural toolbar dimensions
    const tbWidth = toolbar.offsetWidth || 380;
    const tbHeight = toolbar.offsetHeight || 38;
    const halfWidth = tbWidth / 2;

    // Desired horizontal center over the element in viewport coordinates
    const elCenterX = elRect.left - vpRect.left + (elRect.width / 2);

    // Padding bounds from viewport edges (prevents hiding under left sidebar or overflowing right edge)
    const padX = 16;
    const minX = halfWidth + padX;
    const maxX = Math.max(minX, vpRect.width - halfWidth - padX);
    const clampedX = Math.max(minX, Math.min(maxX, elCenterX));

    // Vertical placement: default above (-100%), flip below if too close to top sheets bar
    const topThreshold = 68; // Height of top sheets bar
    const distFromTop = elRect.top - vpRect.top;

    if (distFromTop < topThreshold + tbHeight) {
      // Place below element
      const targetY = Math.min(vpRect.height - 75, elRect.bottom - vpRect.top + 10);
      toolbar.style.left = `${clampedX}px`;
      toolbar.style.top = `${targetY}px`;
      toolbar.style.transform = 'translate(-50%, 0)';
    } else {
      // Place above element
      const targetY = Math.max(topThreshold + tbHeight, elRect.top - vpRect.top - 10);
      toolbar.style.left = `${clampedX}px`;
      toolbar.style.top = `${targetY}px`;
      toolbar.style.transform = 'translate(-50%, -100%)';
    }
  }

  selectElement(el) {
    this.deselect();
    this.selectedElement = el;
    this.selectedElements.add(el.id);
    el.classList.add('selected');

    const toolbar = document.getElementById('canvas-action-toolbar');
    if (toolbar) {
      toolbar.classList.add('active');
      this.updateActionToolbarPosition();

      const data = this.elements.get(el.id);
      const sel = document.getElementById('canvas-swimlane-selector');
      if (sel && data) {
        sel.value = data.swimlane || '';
      }
    }
  }

  selectMultipleElements(ids) {
    this.deselect();
    ids.forEach(id => {
      const el = document.getElementById(id);
      if (el) {
        el.classList.add('selected');
        this.selectedElements.add(id);
      }
    });
    if (ids.length > 0) {
      this.selectedElement = document.getElementById(ids[0]);
      const toolbar = document.getElementById('canvas-action-toolbar');
      if (toolbar) {
        toolbar.classList.add('active');
        this.updateActionToolbarPosition();
      }
      if (ids.length > 1 && window.showToast) {
        window.showToast(`Selected ${ids.length} elements`, 'info');
      }
    }
  }

  deselect() {
    if (this.selectedElement) {
      this.selectedElement.classList.remove('selected');
      this.selectedElement = null;
    }
    this.selectedElements.forEach(id => {
      document.getElementById(id)?.classList.remove('selected');
    });
    this.selectedElements.clear();
    if (this.selectedArrowId) {
      this.selectedArrowId = null;
      document.querySelectorAll('.svg-arrow-group.selected').forEach(g => g.classList.remove('selected'));
      this.removeSelectedArrowControllers();
      document.getElementById('arrow-action-toolbar')?.classList.remove('active');
    }
    if (this.arrowStartNode) {
      document.getElementById(this.arrowStartNode)?.classList.remove('arrow-source-selected');
      this.arrowStartNode = null;
    }
    document.getElementById('active-arrow-preview')?.remove();
    document.querySelectorAll('.canvas-card.arrow-target-hover').forEach(el => el.classList.remove('arrow-target-hover'));
    document.getElementById('canvas-action-toolbar')?.classList.remove('active');
    document.getElementById('canvas-templates-popover')?.classList.remove('active');
  }

  changeSelectedColor(color) {
    if (!this.selectedElement) return;
    const id = this.selectedElement.id;
    const data = this.elements.get(id);
    if (!data) return;

    if (data.type === 'note') {
      this.selectedElement.className = `canvas-card note-sticky note-sticky-${escapeHtml(color)} selected`;
      data.color = color;
      this.notifyUpdate('element:edit', data);
    }
  }

  duplicateSelected() {
    if (!this.selectedElement) return;
    const id = this.selectedElement.id;
    const data = this.elements.get(id);
    if (!data) return;

    const newX = data.x + 30;
    const newY = data.y + 30;

    if (data.type === 'note') {
      const newEl = this.createNote(newX, newY, data.title, data.body, data.color, null, data.swimlane);
      this.selectElement(newEl);
    } else if (data.type === 'shape') {
      const newEl = this.createShape(newX, newY, data.shapeType, data.width, data.height, data.label, null, data.swimlane);
      this.selectElement(newEl);
    } else if (data.type === 'text') {
      const newEl = this.createTextBlock(newX, newY, data.text, null, data.swimlane);
      this.selectElement(newEl);
    } else if (data.type === 'tasklist') {
      const newEl = this.createTaskList(newX, newY, data.title + ' (Copy)', [...(data.items || [])], data.swimlane);
      this.selectElement(newEl);
    } else if (data.type === 'doc') {
      const newEl = this.createDocCard(newX, newY, { ...(data.doc || {}) }, null, data.swimlane);
      this.selectElement(newEl);
    } else if (data.type === 'image') {
      const newEl = this.createImageNode(newX, newY, data.src, data.width, data.height, data.swimlane);
      this.selectElement(newEl);
    } else if (data.type === 'task') {
      const newEl = this.createTaskNode(newX, newY, { ...(data.task || {}) }, null, data.swimlane);
      this.selectElement(newEl);
    }
  }

  deleteSelected() {
    if (!this.selectedElement) return;
    this.removeElement(this.selectedElement.id);
  }

  insertTemplate(type) {
    const centerWorld = this.screenToWorld(this.viewport.clientWidth / 2, this.viewport.clientHeight / 2);
    const cx = centerWorld.x;
    const cy = centerWorld.y;

    if (type === 'planner') {
      // 1. Monthly Weekly Planner
      this.createShape(cx - 480, cy - 280, 'shape-frame', 960, 560, 'Monthly Weekly Planner · 2025 - 12', null, 'Rollout ERP & Digitalizare');
      
      this.createShape(cx - 450, cy - 220, 'shape-rect', 340, 260, '📅 Monthly Calendar Grid\nMon Tue Wed Thu Fri Sat Sun\n[1] [2] [3] [4] [5] [6] [7]\n[8] [9] [10] [11] [12] [13] [14]\n[15] [16] [17] [18] [19] [20] [21]\n[22] [23] [24] [25] [26] [27] [28]\n[29] [30] [31]', null, 'Rollout ERP & Digitalizare');
      
      this.createTaskList(cx - 90, cy - 220, 'Important TODO', [
        { title: 'Finish reading The Lean Product Playbook', done: false },
        { title: 'Exercise 4 times a week', done: false },
        { title: 'Plan Q1 2025 product roadmap', done: true },
      ], 'Rollout ERP & Digitalizare');

      this.createNote(cx - 90, cy - 20, 'Monthly Focus & Notes', 'Streamline cross-functional team workflows and reduce cycle time by 35%.', 'yellow', null, 'Rollout ERP & Digitalizare');

      this.createNote(cx + 170, cy - 220, 'SUN', 'Morning workout\nTeam stand-up\nReview design mockups', 'peach', null, 'Rollout ERP & Digitalizare');
      this.createNote(cx + 170, cy - 90, 'MON', 'Sprint backlog grooming\nArchitecture review', 'yellow', null, 'Rollout ERP & Digitalizare');
      this.createNote(cx + 330, cy - 90, 'TUE', 'Client onboarding sync\nCloudflare D1 benchmarks', 'mint', null, 'Rollout ERP & Digitalizare');
      this.createNote(cx + 170, cy + 40, 'WED', 'Zero-Trust JWT audit\nPR reviews', 'lavender', null, 'Rollout ERP & Digitalizare');
      this.createNote(cx + 330, cy + 40, 'THU', 'Change management workshop\nDocumentation updates', 'sky', null, 'Rollout ERP & Digitalizare');
      this.createNote(cx + 170, cy + 170, 'FRI', 'Sprint retrospective\nProduction rollout deploy', 'sky', null, 'Rollout ERP & Digitalizare');
      this.createNote(cx + 330, cy + 170, 'SAT', 'Weekly retro & personal reflection', 'mint', null, 'Rollout ERP & Digitalizare');

    } else if (type === 'multidoc') {
      // 2. Multi-Doc Spatial Architecture
      const doc1 = this.createNote(cx - 400, cy - 200, 'Local-first History & Foundations', 'Local-first software prioritizes local storage and client-side execution, enabling zero-latency collaboration and complete user ownership.\n\n1. Early Computing Era (1960s-1980s)\n2. Client-Server Architecture (1990s)\n3. Cloud Computing Era (2000s-Present)\n4. Local-First Renaissance: CRDTs & Edge Isolates', 'sky', null, 'Change Management & Training');
      
      const doc2 = this.createNote(cx + 60, cy - 200, 'Local-First Paradigm Shift', 'Benefits of Local-First Architecture:\n• Offline Access: 100% functionality without internet\n• Data Privacy: Data stored locally on device\n• Performance: Zero roundtrip lag\n• Multi-user Sync: Conflict-Free Replicated Data Types', 'lavender', null, 'Change Management & Training');
      
      const doc3 = this.createNote(cx + 60, cy + 80, 'Local-First Ecosystem & Tools', 'Notable Products & Libraries:\n1. AFFiNE / BlockSuite\n2. Obsidian & Logseq\n3. Yjs CRDT & Automerge\n4. Cloudflare Durable Objects + D1 SQLite', 'mint', null, 'Change Management & Training');

      const videoCard = this.createNote(cx - 400, cy + 80, '📺 Video: Streaming a Collaborative System', 'Speaker: Yifeng Wang, AFFiNE Core Architect\nKeynote on building edge CRDT sync at scale with web workers and zero-copy binary protocols.', 'peach', null, 'Change Management & Training');

      const attach1 = this.createShape(cx - 140, cy - 140, 'shape-rect', 160, 60, '📄 PPTX: How Local-First Works (1.2 MB)', null, 'Change Management & Training');
      const attach2 = this.createShape(cx - 140, cy - 50, 'shape-rect', 160, 60, '📄 PPTX: Why Local-First (1.2 MB)', null, 'Change Management & Training');

      this.createConnector(doc1.id, doc2.id);
      this.createConnector(doc2.id, doc3.id);
      this.createConnector(doc1.id, videoCard.id);

    } else if (type === 'habits') {
      // 3. Habit Tracker Matrix
      this.createShape(cx - 360, cy - 220, 'shape-frame', 720, 440, 'Habit Tracker Printable Matrix · Jun 2026', null, 'Rollout ERP & Digitalizare');
      
      this.createTaskList(cx - 320, cy - 160, 'Daily Core Habits', [
        { title: 'Drink water (8 glasses daily)', done: true },
        { title: 'Walk 10,000 steps', done: true },
        { title: '7-8h uninterrupted sleep', done: true },
        { title: 'Morning deep work session (90 min)', done: true },
        { title: 'Post-lunch team check-in', done: false },
        { title: 'Review pull requests & architectural RFCs', done: false },
      ], 'Rollout ERP & Digitalizare');

      this.createNote(cx + 60, cy - 160, 'Weekly Momentum Notes', 'Consistency score: 92%\nKey breakthrough: early morning deep-work blocks eliminated 80% of project blockers.', 'yellow', null, 'Rollout ERP & Digitalizare');

    } else if (type === 'cornell') {
      // 4. Cornell Notes Taking
      this.createShape(cx - 400, cy - 240, 'shape-frame', 800, 480, 'Cornell Notes Taking System', null, 'Change Management & Training');
      
      this.createShape(cx - 360, cy - 180, 'shape-rect', 340, 70, 'Topic: Zero-Trust State Synchronization', null, 'Change Management & Training');
      this.createShape(cx + 20, cy - 180, 'shape-rect', 340, 70, 'Name: Vlad · Date: 2026-08-19', null, 'Change Management & Training');
      
      this.createNote(cx - 360, cy - 90, 'Questions & Cues', '1. How do CRDTs guarantee convergence without a central lock?\n2. What is the memory footprint of Yjs state vectors?\n3. How does Cloudflare D1 handle batch mutations?', 'mint', null, 'Change Management & Training');
      
      this.createNote(cx + 20, cy - 90, 'Notes Taking Column', '1. Record: Write down important points and facts in concise sentences.\n2. Recite: Cover the notes and recite using cues.\n3. Reflect: Think deeply about edge isolate performance.\n4. Review: Weekly audit of state vectors and sync logs.', 'lavender', null, 'Change Management & Training');

      this.createNote(cx - 360, cy + 110, 'Summary', 'Local-first architecture provides instant latency (<1ms) and deterministic state convergence using hybrid CRDT vectors.', 'yellow', null, 'Change Management & Training');

    } else if (type === 'itinerary') {
      // 5. Travel & Rollout Itinerary
      this.createShape(cx - 420, cy - 240, 'shape-frame', 400, 480, 'Page 1: Rollout Itinerary & Flight Specs', null, 'Rollout ERP & Digitalizare');
      this.createShape(cx + 20, cy - 240, 'shape-frame', 400, 480, 'Page 2: Executive Client Agenda & Milestones', null, 'Rollout ERP & Digitalizare');

      this.createNote(cx - 390, cy - 180, 'Flight & Logistics', '• Flight: RO-402 (OTP → LHR → NRT)\n• Hotel: Shinjuku Prince Hotel\n• Security Briefing: Zero-Trust biometric access', 'sky', null, 'Rollout ERP & Digitalizare');
      this.createNote(cx - 390, cy - 20, 'Day 1 & 2: Tokyo On-Site Rollout', '• Morning: Executive briefing with Stakeholders\n• Afternoon: ERP migration batch sync verification\n• Evening: Team dinner & retrospective', 'peach', null, 'Rollout ERP & Digitalizare');

      this.createNote(cx + 50, cy - 180, 'Day 3 & 4: Training & Change Management', '• Hands-on workshop with 120 regional users\n• AI Gateway automation demonstration\n• Live feedback & Q&A session', 'mint', null, 'Rollout ERP & Digitalizare');
      this.createNote(cx + 50, cy - 20, 'Day 5: Executive Sign-off', '• KPI Analytics review with Board\n• Final sign-off and production handover\n• Return flight & post-rollout report', 'lavender', null, 'Rollout ERP & Digitalizare');

    } else if (type === 'brainstorm') {
      const main = this.createShape(cx - 90, cy - 40, 'shape-circle', 180, 80, 'Core Objective', null, 'Core Engine & Isolates');
      const n1 = this.createNote(cx - 320, cy - 140, 'Idea 1: Speed', 'Optimize Isolate cold start to <1ms', 'yellow', null, 'Core Engine & Isolates');
      const n2 = this.createNote(cx + 140, cy - 140, 'Idea 2: UI Delight', 'Fluid bezier arrows & minimap', 'mint', null, 'Frontend & Whiteboard');
      const n3 = this.createNote(cx - 320, cy + 80, 'Idea 3: Zero-Trust', 'JWT authentication verification', 'sky', null, 'Zero-Trust & Security');
      const n4 = this.createNote(cx + 140, cy + 80, 'Idea 4: Multi-Sheet', 'Cross-sheet tabs & image pasting', 'peach', null, 'Frontend & Whiteboard');

      this.createConnector(main.id, n1.id);
      this.createConnector(main.id, n2.id);
      this.createConnector(main.id, n3.id);
      this.createConnector(main.id, n4.id);
    } else if (type === 'kanban') {
      this.createShape(cx - 380, cy - 180, 'shape-frame', 240, 360, 'Backlog', null, 'Core Engine & Isolates');
      this.createShape(cx - 110, cy - 180, 'shape-frame', 240, 360, 'In Progress', null, 'Frontend & Whiteboard');
      this.createShape(cx + 160, cy - 180, 'shape-frame', 240, 360, 'Done', null, 'Roadmap & Milestones');

      this.createNote(cx - 360, cy - 130, 'Design Tokens', 'Inter font & dark palette', 'yellow', null, 'Frontend & Whiteboard');
      this.createNote(cx - 360, cy + 10, 'Gantt Resize', 'Touch action pointer capture', 'sky', null, 'Roadmap & Milestones');
      this.createNote(cx - 90, cy - 130, 'Whiteboard Parity', 'Multi-sheet & image paste', 'mint', null, 'Frontend & Whiteboard');
      this.createNote(cx + 180, cy - 130, 'Health Endpoint', 'Zero-cold-start edge checks', 'peach', null, 'Core Engine & Isolates');
    } else if (type === 'arch') {
      const client = this.createShape(cx - 340, cy - 40, 'shape-rect', 160, 80, 'Browser Client', null, 'Frontend & Whiteboard');
      const worker = this.createShape(cx - 100, cy - 40, 'shape-rect', 180, 80, 'Cloudflare Edge Isolate', null, 'Core Engine & Isolates');
      const doNode = this.createShape(cx + 160, cy - 120, 'shape-rect', 180, 80, 'Durable Object (Yjs)', null, 'Core Engine & Isolates');
      const d1Node = this.createShape(cx + 160, cy + 40, 'shape-rect', 180, 80, 'Cloudflare D1 SQL', null, 'Core Engine & Isolates');

      this.createConnector(client.id, worker.id);
      this.createConnector(worker.id, doNode.id);
      this.createConnector(worker.id, d1Node.id);
    } else if (type === 'swot') {
      this.createShape(cx - 220, cy - 140, 'shape-frame', 210, 180, 'Strengths', null, 'Roadmap & Milestones');
      this.createShape(cx + 10, cy - 140, 'shape-frame', 210, 180, 'Weaknesses', null, 'Roadmap & Milestones');
      this.createShape(cx - 220, cy + 60, 'shape-frame', 210, 180, 'Opportunities', null, 'Roadmap & Milestones');
      this.createShape(cx + 10, cy + 60, 'shape-frame', 210, 180, 'Threats', null, 'Zero-Trust & Security');
    } else if (type === 'sprint_board') {
      this.createTaskList(cx - 280, cy - 120, 'Core Sprint Deliverables', [
        { title: 'D1 SQLite Schema Migration', done: true },
        { title: 'Date Ranges (From/To) on Tasks', done: true },
        { title: 'Subtask Hierarchy on Gantt Timeline', done: false },
      ], 'Core Engine & Isolates');

      this.createTaskList(cx + 30, cy - 120, 'Frontend UX Roadmap', [
        { title: 'Edgeless Multi-Sheet Tabs', done: true },
        { title: 'Clipboard Image Paste', done: true },
        { title: 'Interactive Sprint Roadmap Drag-and-Drop', done: false },
      ], 'Frontend & Whiteboard');
    }
  }

  removeElement(id) {
    const el = document.getElementById(id);
    if (el) el.remove();
    this.elements.delete(id);
    this.replaceArrows(this.arrows.filter(a => a.fromId !== id && a.toId !== id));
    this.selectedElements.delete(id);
    if (this.selectedElement && this.selectedElement.id === id) {
      this.selectedElement = null;
    }
    if (this.selectedElements.size === 0) {
      document.getElementById('canvas-action-toolbar')?.classList.remove('active');
    }
    this.renderArrows();
    this.notifyUpdate('element:delete', { id });
  }

  updateSvgPath(pathEl, points) {
    if (points.length < 2) return;
    let d = `M ${points[0].x} ${points[0].y}`;
    for (let i = 1; i < points.length; i++) {
      d += ` L ${points[i].x} ${points[i].y}`;
    }
    pathEl.setAttribute('d', d);
  }

  notifyUpdate(action, payload) {
    if (this.onUpdateHook) {
      this.onUpdateHook(action, payload);
    }
  }

  applyRemoteUpdate(action, payload) {
    if (!payload) return;
    if (action === 'element:create') {
      if (document.getElementById(payload.id)) return;
      if (payload.type === 'note') {
        this.renderNoteDom(payload);
      } else if (payload.type === 'shape') {
        this.renderShapeDom(payload);
      } else if (payload.type === 'task') {
        this.renderTaskNodeDom(payload);
      } else if (payload.type === 'text') {
        this.renderTextDom(payload);
      } else if (payload.type === 'tasklist') {
        this.renderTaskListDom(payload);
      } else if (payload.type === 'image') {
        this.renderImageNodeDom(payload);
      } else if (payload.type === 'doc') {
        this.renderDocCardDom(payload);
      }
      this.elements.set(payload.id, payload);
    } else if (action === 'element:move') {
      const el = document.getElementById(payload.id);
      if (el) {
        el.style.left = `${payload.x}px`;
        el.style.top = `${payload.y}px`;
        const data = this.elements.get(payload.id);
        if (data) { data.x = payload.x; data.y = payload.y; }
        this.renderArrows();
      }
    } else if (action === 'element:edit') {
      const data = this.elements.get(payload.id);
      if (data) {
        Object.assign(data, payload);
        const el = document.getElementById(payload.id);
        if (el) {
          if (data.type === 'note') {
            const titleEl = el.querySelector('.sticky-title');
            const bodyEl = el.querySelector('.sticky-body');
            if (titleEl && data.title !== undefined) titleEl.innerText = data.title;
            if (bodyEl && data.body !== undefined) bodyEl.innerText = data.body;
            if (data.color) el.className = `canvas-card note-sticky note-sticky-${escapeHtml(data.color)} ${el.classList.contains('selected') ? 'selected' : ''}`;
          } else if (data.type === 'shape') {
            const textEl = el.querySelector('.shape-text');
            if (textEl && data.label !== undefined) textEl.innerText = data.label;
          } else if (data.type === 'text') {
            const textEl = el.querySelector('.text-content');
            if (textEl && data.text !== undefined) textEl.innerText = data.text;
          } else if (data.type === 'tasklist') {
            const titleEl = el.querySelector('.canvas-tasklist-title');
            if (titleEl && data.title !== undefined) titleEl.innerText = data.title;
          }
        }
      }
    } else if (action === 'element:delete') {
      this.removeElement(payload.id);
    } else if (action === 'connector:add') {
      this.createConnector(payload.fromId, payload.toId, payload.color, payload.mode, payload.style, payload.arrowHead, payload.label);
    } else if (action === 'connector:edit') {
      const idx = this.arrows.findIndex(a => a.id === payload.id);
      if (idx !== -1) {
        Object.assign(this.arrows[idx], payload);
        this.renderArrows();
      }
    } else if (action === 'connector:delete') {
      this.replaceArrows(this.arrows.filter(a => a.id !== payload.id));
      this.renderArrows();
    } else if (action === 'stroke:add') {
      if (payload.points && payload.points.length >= 2) {
        const isHigh = payload.tool === 'highlighter';
        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('class', 'canvas-stroke');
        path.dataset.sheetId = this.activeSheetId;
        path.setAttribute('stroke', isHigh ? 'rgba(245, 158, 11, 0.4)' : (payload.color || '#f59e0b'));
        path.setAttribute('stroke-width', isHigh ? '18' : String(payload.width || 2.5));
        path.setAttribute('stroke-linecap', 'round');
        path.setAttribute('stroke-linejoin', 'round');
        path.setAttribute('fill', 'none');
        this.updateSvgPath(path, payload.points);
        this.svgLayer.appendChild(path);
        this.strokes.push(payload);
      }
    }
  }
}
