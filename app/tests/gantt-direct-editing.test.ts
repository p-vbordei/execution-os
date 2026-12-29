// @ts-nocheck
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

describe('Crearea și editarea directă în Gantt', () => {
  let server, browser, page, origin;
  let tasks, writes, failNextWrite;
  const members = [{ id: 'usr_ana', name: 'Ana', email: 'ana@example.test', role: 'member' }];
  const fixture = [
    { id: 'task_a', title: 'Analiză', swimlane: 'Proiect A', assignee_id: null, assignee_name: null },
    { id: 'task_b', title: 'Implementare', swimlane: 'Proiect A', assignee_id: 'usr_ana', assignee_name: 'Ana' },
    { id: 'task_c', title: 'Documentație', swimlane: 'Proiect B', assignee_id: 'usr_ana', assignee_name: 'Ana' },
  ].map((task, position) => ({ ...task, workspace_id: 'ws_main', status: 'todo', priority: 'medium', start_date: '2026-11-16', due_date: '2026-11-18', depends_on: '[]', subtasks: '[]', tags: '[]', show_on_gantt: 1, position }));

  beforeAll(async () => {
    const publicDir = path.resolve(__dirname, '../public');
    server = http.createServer(async (req, res) => {
      const pathname = new URL(req.url, 'http://localhost').pathname;
      const send = (status, body) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };
      if (pathname.startsWith('/api/')) {
        if (/\/tasks(?:\/[^/]+)?$/.test(pathname)) {
          if (req.method === 'GET') return send(200, { tasks });
          let raw = ''; for await (const part of req) raw += part;
          const fields = JSON.parse(raw || '{}');
          if (failNextWrite) { failNextWrite = false; return send(503, { error: 'Salvarea nu este disponibilă.' }); }
          if (fields.title === 'Analiză salvată lent') await new Promise(resolve => setTimeout(resolve, 1300));
          let task;
          if (req.method === 'POST') { task = { ...fields, id: fields.id || `created_${tasks.length}`, workspace_id: 'ws_main' }; tasks.push(task); }
          else { task = tasks.find(t => t.id === pathname.split('/').pop()); Object.assign(task, fields); }
          if ('assignee_id' in fields) task.assignee_name = members.find(m => m.id === fields.assignee_id)?.name || null;
          writes.push({ method: req.method, fields });
          return send(200, { success: true, task });
        }
        if (pathname === '/api/auth/me') return send(200, { authenticated: true, user: members[0] });
        if (pathname === '/api/users') return send(200, { users: members });
        if (pathname === '/api/workspaces') return send(200, { workspaces: [{ id: 'ws_main', name: 'Test' }] });
        return send(200, { success: true, users: members, docs: [], comments: [] });
      }
      const file = path.join(publicDir, pathname === '/' ? 'index.html' : pathname);
      if (!file.startsWith(publicDir + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
      const mime = { '.js': 'application/javascript', '.css': 'text/css', '.html': 'text/html', '.svg': 'image/svg+xml' }[path.extname(file)] || 'application/octet-stream';
      res.writeHead(200, { 'Content-Type': mime }); fs.createReadStream(file).pipe(res);
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    origin = `http://127.0.0.1:${server.address().port}`;
    browser = await puppeteer.launch({ executablePath: (process.env.CHROME_PATH || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find((p) => fs.existsSync(p))!), args: ['--no-sandbox', '--headless=new'], defaultViewport: { width: 1440, height: 900 } });
    page = await browser.newPage();
  });
  afterAll(async () => { await browser?.close(); await new Promise(resolve => server.close(resolve)); });
  beforeEach(async () => {
    tasks = structuredClone(fixture); writes = []; failNextWrite = false;
    await page.goto(origin, { waitUntil: 'networkidle0' });
    await page.evaluate(() => { localStorage.clear(); });
    await page.reload({ waitUntil: 'networkidle0' });
    await page.click('#nav-gantt');
  });

  const requireEditor = async () => expect(await page.$('#gantt-project-select'), 'Selectorul de proiect trebuie să existe în Gantt.').not.toBeNull();
  const fillRow = async (selector, fields) => page.$eval(selector, (row, values) => {
    for (const [name, value] of Object.entries(values)) {
      const input = row.querySelector(`[data-field="${name}"]`); input.value = value; input.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }, fields);

  it('deschide Gantt din meniu și selectează doar activitățile proiectului ales', async () => {
    expect(await page.$eval('#nav-gantt', e => e.textContent.trim())).toBe('Gantt');
    await requireEditor(); await page.select('#gantt-project-select', 'Proiect A');
    expect(await page.$$eval('#gantt-sidebar-body .gantt-sidebar-row:not(.subtask-sidebar-row)', rows => rows.map(r => r.dataset.taskId))).toEqual(['task_a', 'task_b']);
    expect(await page.$('#gantt-bar-task_c')).toBeNull();
  });

  it('creează un plan gol și prima activitate cu datele introduse, apoi afișează bara', async () => {
    await requireEditor(); await page.click('#gantt-new-plan-btn'); await page.type('#gantt-new-plan-name', '2027 Plan'); await page.click('#gantt-new-plan-form button[type="submit"]');
    await fillRow('#gantt-new-task-row', { title: 'Prima activitate', start_date: '2026-12-01', due_date: '2026-12-04', assignee_id: 'usr_ana' });
    await page.click('#gantt-new-task-row button[type="submit"]');
    await page.waitForSelector('#gantt-bar-created_3');
    expect(tasks.find(t => t.id === 'created_3')).toMatchObject({ title: 'Prima activitate', swimlane: '2027 Plan', start_date: '2026-12-01', due_date: '2026-12-04', assignee_id: 'usr_ana' });
    expect(await page.$eval('#gantt-bar-created_3', e => e.title)).toContain('2026-12-01 → 2026-12-04');
    const barIsVisible = await page.evaluate(async () => {
      await new Promise(resolve => requestAnimationFrame(resolve));
      const bar = document.getElementById('gantt-bar-created_3').getBoundingClientRect();
      const area = document.getElementById('gantt-timeline-area').getBoundingClientRect();
      return bar.left >= area.left && bar.left < area.right;
    });
    expect(barIsVisible, 'Prima bară trebuie să apară în partea vizibilă a cronologiei.').toBe(true);
    await page.reload({ waitUntil: 'networkidle0' }); await page.click('#nav-gantt');
    expect(await page.$eval('#gantt-project-select', e => e.value)).toBe('2027 Plan');
    expect(await page.$('#gantt-bar-created_3')).not.toBeNull();
  });

  it('schimbă titlul și termenele în tabel fără a modifica responsabilul sau proiectul', async () => {
    await requireEditor(); await page.select('#gantt-project-select', 'Proiect A');
    await fillRow('#gantt-side-task_b', { title: 'Implementare nouă', start_date: '2026-11-20', due_date: '2026-11-26' });
    await page.click('#gantt-side-task_b button[type="submit"]');
    await page.waitForFunction(() => document.getElementById('gantt-bar-task_b')?.title.includes('2026-11-20 → 2026-11-26'));
    expect(tasks.find(t => t.id === 'task_b')).toMatchObject({ title: 'Implementare nouă', start_date: '2026-11-20', due_date: '2026-11-26', assignee_id: 'usr_ana', swimlane: 'Proiect A' });
    expect(writes.at(-1).fields).not.toHaveProperty('swimlane');
    expect(writes.at(-1).fields).not.toHaveProperty('assignee_id');
  });

  it('păstrează lipsa responsabilului când se schimbă numai titlul', async () => {
    await requireEditor(); await page.select('#gantt-project-select', 'Proiect A');
    await fillRow('#gantt-side-task_a', { title: 'Analiză actualizată' }); await page.click('#gantt-side-task_a button[type="submit"]');
    await page.waitForFunction(() => document.getElementById('gantt-bar-task_a')?.title.startsWith('Analiză actualizată'));
    expect(tasks.find(t => t.id === 'task_a').assignee_id).toBeNull();
    expect(writes.at(-1).fields).toEqual({ title: 'Analiză actualizată' });
  });

  it('respinge un termen anterior începutului fără a trimite modificarea', async () => {
    await requireEditor(); await page.select('#gantt-project-select', 'Proiect A');
    await fillRow('#gantt-new-task-row', { title: 'Date inversate', start_date: '2026-12-10', due_date: '2026-12-01' });
    await page.click('#gantt-new-task-row button[type="submit"]');
    expect(writes).toHaveLength(0);
    expect(await page.$eval('#gantt-message', e => e.textContent)).toContain('sfârșit');
    expect(await page.$eval('#gantt-new-task-row [data-field="title"]', e => e.value)).toBe('Date inversate');
  });

  it('păstrează datele după un eșec și permite reîncercarea fără dublare', async () => {
    await requireEditor(); await page.select('#gantt-project-select', 'Proiect A'); failNextWrite = true;
    await fillRow('#gantt-new-task-row', { title: 'Activitate de păstrat', start_date: '2026-12-03', due_date: '2026-12-06' });
    await page.click('#gantt-new-task-row button[type="submit"]');
    await page.waitForFunction(() => document.getElementById('gantt-message')?.textContent.includes('Salvarea'));
    expect(await page.$eval('#gantt-new-task-row [data-field="title"]', e => e.value)).toBe('Activitate de păstrat');
    expect(tasks).toHaveLength(3);
    await page.click('#gantt-new-task-row button[type="submit"]'); await page.waitForSelector('#gantt-bar-created_3');
    expect(tasks.filter(t => t.title === 'Activitate de păstrat')).toHaveLength(1);
  });

  it('alege alt proiect în Gantt fără să modifice filtrul proiectului din listă', async () => {
    await requireEditor();
    await page.$$eval('#sidebar-dynamic-boards-list button', buttons => buttons.find(button => button.textContent.includes('Proiect A')).click());
    await page.select('#gantt-project-select', 'Proiect B');
    expect(await page.$('#gantt-bar-task_c')).not.toBeNull();
    expect(await page.$('#gantt-bar-task_a')).toBeNull();
    await page.click('#nav-list');
    const text = await page.$eval('#list-grouped-container', element => element.textContent);
    expect(text).toContain('Analiză');
    expect(text).not.toContain('Documentație');
  });

  it('păstrează editarea unui rând după o salvare eșuată și schimbarea scării', async () => {
    await requireEditor(); await page.select('#gantt-project-select', 'Proiect A'); failNextWrite = true;
    await fillRow('#gantt-side-task_a', { title: 'Titlu de păstrat' }); await page.click('#gantt-side-task_a button[type="submit"]');
    await page.waitForFunction(() => document.getElementById('gantt-message')?.textContent.includes('Salvarea'));
    await page.click('#gantt-zoom-weeks');
    expect(await page.$eval('#gantt-side-task_a [data-field="title"]', e => e.value)).toBe('Titlu de păstrat');
    expect(tasks.find(t => t.id === 'task_a').title).toBe('Analiză');
    await page.click('#gantt-side-task_a button[type="submit"]');
    await page.waitForFunction(() => document.getElementById('gantt-bar-task_a')?.title.startsWith('Titlu de păstrat'));
  });

  it('nu pierde editarea sau focalizarea din B când se termină salvarea lui A', async () => {
    await requireEditor(); await page.select('#gantt-project-select', 'Proiect A');
    await page.focus('#gantt-side-task_a [data-field="title"]');
    await fillRow('#gantt-side-task_a', { title: 'Analiză salvată lent' });
    await page.focus('#gantt-side-task_b [data-field="title"]');
    await fillRow('#gantt-side-task_b', { title: 'Implementare nesalvată' });
    await page.waitForFunction(() => document.getElementById('gantt-bar-task_a')?.title.startsWith('Analiză salvată lent'));
    expect(await page.$eval('#gantt-side-task_b [data-field="title"]', e => e.value)).toBe('Implementare nesalvată');
    expect(await page.evaluate(() => document.activeElement.closest('[data-task-id]')?.dataset.taskId)).toBe('task_b');
    expect(tasks.find(t => t.id === 'task_b').title).toBe('Implementare');
  });

  it('păstrează rândul blocat la schimbarea scării cât timp se salvează', async () => {
    await requireEditor(); await page.select('#gantt-project-select', 'Proiect A');
    await fillRow('#gantt-side-task_a', { title: 'Analiză salvată lent' });
    await page.click('#gantt-side-task_a button[type="submit"]');
    await page.click('#gantt-zoom-weeks');
    expect(await page.$eval('#gantt-side-task_a [data-field="title"]', input => input.disabled)).toBe(true);
    await page.waitForFunction(() => document.getElementById('gantt-bar-task_a')?.title.startsWith('Analiză salvată lent'));
    expect(await page.$eval('#gantt-side-task_a [data-field="title"]', input => input.disabled)).toBe(false);
    expect(writes).toHaveLength(1);
  });
});
