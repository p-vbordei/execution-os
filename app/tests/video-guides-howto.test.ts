// @ts-nocheck
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { VIDEO_GUIDES_DATA } from '../public/js/video-guides.js';

describe('PMTool In-App Video Guides & How-To Academy Suite', () => {
  it('1. Data Schema — Validates all 8 dedicated view guides exist with complete metadata', () => {
    expect(VIDEO_GUIDES_DATA).toHaveLength(8);

    const expectedIds = ['kanban', 'whiteboard', 'gantt', 'splitview', 'list_calendar', 'docs', 'topology', 'mcp_ai'];
    const actualIds = VIDEO_GUIDES_DATA.map(g => g.id);
    expect(actualIds).toEqual(expectedIds);

    VIDEO_GUIDES_DATA.forEach(guide => {
      expect(guide.title).toBeTruthy();
      expect(guide.fullTitle).toBeTruthy();
      expect(guide.subtitle).toBeTruthy();
      expect(guide.badge).toBeTruthy();
      expect(guide.description).toBeTruthy();
      expect(guide.videoUrl).toMatch(/^\/videos\/pmtool_\w+\.mp4$/);
      expect(guide.thumbnailUrl).toMatch(/^\/videos\/thumbnails\/pmtool_\w+\.jpg$/);
      expect(guide.duration_s).toBeGreaterThan(15);
      expect(guide.duration_s).toBeLessThan(60);
      expect(['agile', 'spatial', 'governance', 'ai']).toContain(guide.category);
    });
  });

  it('2. Scene Timing & Chapters — Validates zero-drift scene chapters sequence and timestamps', () => {
    VIDEO_GUIDES_DATA.forEach(guide => {
      expect(guide.scenes.length).toBeGreaterThanOrEqual(3);
      let prevEnd = 0;
      guide.scenes.forEach((scene, idx) => {
        expect(scene.title).toBeTruthy();
        expect(scene.narration).toBeTruthy();
        expect(scene.duration_s).toBeGreaterThan(0);
        if (idx === 0) {
          expect(scene.start_s).toBe(0);
        } else {
          expect(scene.start_s).toBeGreaterThanOrEqual(prevEnd - 0.05);
        }
        prevEnd = scene.start_s + scene.duration_s;
      });
      // The total scenes duration must closely match total duration_s
      expect(Math.abs(prevEnd - guide.duration_s)).toBeLessThan(1.0);
    });
  });

  it('3. Practical How-To Action Recipes — Validates actionable operational steps and shortcuts', () => {
    VIDEO_GUIDES_DATA.forEach(guide => {
      expect(guide.howTo).toBeDefined();
      expect(guide.howTo.title).toBeTruthy();
      expect(guide.howTo.objective).toBeTruthy();
      expect(guide.howTo.steps).toHaveLength(4);
      expect(guide.howTo.proTip).toBeTruthy();
      expect(guide.howTo.shortcuts.length).toBeGreaterThan(0);

      guide.howTo.steps.forEach((step, idx) => {
        expect(step.num).toBe(idx + 1);
        expect(step.title).toBeTruthy();
        expect(step.text).toBeTruthy();
      });
    });
  });

  it('4. Asset URL Schema — Confirms all 8 guides reference valid /videos/ paths', () => {
    VIDEO_GUIDES_DATA.forEach(guide => {
      expect(guide.videoUrl).toMatch(/^\/videos\/[a-z0-9_]+\.mp4$/);
      expect(guide.thumbnailUrl).toMatch(/^\/videos\/thumbnails\/[a-z0-9_]+\.jpg$/);
    });
  });
});
