#!/usr/bin/env node
/**
 * Live end-to-end API suite. Runs against a real server (e.g. `wrangler dev`).
 *
 *   BASE_URL=http://localhost:8799 node scripts/live-e2e.mjs
 *
 * Uses the non-production x-user-email dev header for auth. Never run this
 * against production data: it creates and deletes records.
 */
const BASE = process.env.BASE_URL || 'http://localhost:8799';
const EMAIL = process.env.E2E_EMAIL || 'founder@vollko.example';
const WS = process.env.E2E_WS || 'ws_main';

let passed = 0;
let failed = 0;
const failures = [];

async function api(method, path, body, headers = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      'content-type': 'application/json',
      'x-user-email': EMAIL,
      'x-user-name': 'E2E Tester',
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = undefined; }
  return { status: res.status, json, text, headers: res.headers };
}

async function step(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  ✅ ${name}`);
  } catch (e) {
    failed++;
    failures.push(`${name}: ${e.message}`);
    console.log(`  ❌ ${name}\n       ${e.message}`);
  }
}

function ok(cond, msg) { if (!cond) throw new Error(msg); }
function expectStatus(r, ...codes) {
  ok(codes.includes(r.status), `expected ${codes.join('/')} got ${r.status}: ${r.text.slice(0, 300)}`);
}

const W = `/api/workspaces/${WS}`;
const stamp = Date.now().toString(36);

async function main() {
  console.log(`Live E2E against ${BASE} (workspace ${WS})\n`);

  console.log('[Platform]');
  await step('GET /health', async () => {
    const r = await api('GET', '/health');
    expectStatus(r, 200);
    ok(r.json.status === 'healthy', 'not healthy');
  });
  await step('security headers present', async () => {
    const r = await api('GET', '/health');
    ok(r.headers.get('x-content-type-options') === 'nosniff', 'missing nosniff');
    ok(r.headers.get('x-frame-options'), 'missing x-frame-options');
  });
  await step('static index.html served', async () => {
    const res = await fetch(BASE + '/');
    ok(res.status === 200, `status ${res.status}`);
    ok((await res.text()).includes('<html'), 'no html');
  });
  await step('SPA assets all resolve (js/css referenced from index.html)', async () => {
    const html = await (await fetch(BASE + '/')).text();
    const refs = [...html.matchAll(/(?:src|href)="(\/[^"#]+\.(?:js|css|svg|mp4))(?:\?[^"]*)?"/g)].map((m) => m[1]);
    ok(refs.length > 5, `few refs found: ${refs.length}`);
    const bad = [];
    for (const ref of new Set(refs)) {
      const res = await fetch(BASE + ref);
      if (res.status !== 200) bad.push(`${ref}=${res.status}`);
    }
    ok(bad.length === 0, `broken assets: ${bad.join(', ')}`);
  });
  await step('unknown /api route does not crash (no 5xx)', async () => {
    const r = await api('GET', '/api/does-not-exist');
    ok(r.status < 500, `status ${r.status}`);
  });

  console.log('\n[Auth]');
  await step('anonymous /api/auth/me is unauthenticated', async () => {
    const res = await fetch(BASE + '/api/auth/me');
    const j = await res.json();
    ok(j.authenticated === false, 'anonymous should not be authenticated');
  });
  await step('anonymous cannot list workspaces', async () => {
    const res = await fetch(BASE + '/api/workspaces');
    const j = res.status === 200 ? await res.json() : { workspaces: [] };
    ok([200, 401, 403].includes(res.status) && (j.workspaces || []).length === 0, `status ${res.status} leaked ${(j.workspaces || []).length} workspaces`);
  });
  await step('anonymous cannot read team workspace tasks (data exposure check)', async () => {
    const res = await fetch(BASE + `${W}/tasks`);
    ok([401, 403, 404].includes(res.status), `anonymous got HTTP ${res.status} on ${W}/tasks`);
  });
  await step('dev header authenticates as super_admin', async () => {
    const r = await api('GET', '/api/auth/me');
    expectStatus(r, 200);
    ok(r.json.authenticated === true, 'not authenticated');
  });
  const regEmail = `e2e_${stamp}@example.com`;
  let sessionCookie = '';
  await step('register new user', async () => {
    const res = await fetch(BASE + '/api/auth/register', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'E2E User', email: regEmail, password: 'Str0ng!Passw0rd#1' }),
    });
    const t = await res.text();
    ok([200, 201].includes(res.status), `status ${res.status}: ${t.slice(0, 300)}`);
  });
  await step('login with wrong password rejected', async () => {
    const res = await fetch(BASE + '/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: regEmail, password: 'wrong-password' }),
    });
    ok([400, 401, 403].includes(res.status), `status ${res.status}`);
  });
  await step('login with correct password sets session', async () => {
    const res = await fetch(BASE + '/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: regEmail, password: 'Str0ng!Passw0rd#1' }),
    });
    const t = await res.text();
    ok(res.status === 200, `status ${res.status}: ${t.slice(0, 300)}`);
    const sc = res.headers.get('set-cookie') || '';
    sessionCookie = sc.split(';')[0];
    ok(sessionCookie, 'no session cookie set');
  });
  await step('session cookie authenticates /api/auth/me', async () => {
    const res = await fetch(BASE + '/api/auth/me', { headers: { cookie: sessionCookie } });
    const j = await res.json();
    ok(j.authenticated === true && j.user.email === regEmail, `got ${JSON.stringify(j).slice(0, 200)}`);
  });
  await step('logout invalidates session', async () => {
    const res = await fetch(BASE + '/api/auth/logout', { method: 'POST', headers: { cookie: sessionCookie } });
    ok(res.status < 400, `status ${res.status}`);
    const me = await fetch(BASE + '/api/auth/me', { headers: { cookie: sessionCookie } });
    const j = await me.json();
    ok(j.authenticated === false, 'session still valid after logout');
  });

  console.log('\n[Workspaces & Members]');
  let tmpWs;
  await step('create workspace', async () => {
    const r = await api('POST', '/api/workspaces', { name: `E2E ${stamp}` });
    expectStatus(r, 200, 201);
    tmpWs = r.json.id || r.json.workspace?.id;
    ok(tmpWs, 'no id returned');
  });
  await step('list workspaces includes new one', async () => {
    const r = await api('GET', '/api/workspaces');
    expectStatus(r, 200);
    ok(r.json.workspaces.some((w) => w.id === tmpWs), 'not listed');
  });
  await step('list members', async () => {
    const r = await api('GET', `/api/workspaces/${tmpWs}/members`);
    expectStatus(r, 200);
  });
  await step('list users', async () => {
    const r = await api('GET', '/api/users');
    expectStatus(r, 200);
  });

  console.log('\n[Tasks]');
  let taskId;
  await step('create task', async () => {
    const r = await api('POST', `${W}/tasks`, { title: `[E2E] task ${stamp}`, status: 'todo', priority: 'low' });
    expectStatus(r, 200, 201);
    taskId = r.json.id || r.json.task?.id;
    ok(taskId, 'no id');
  });
  await step('default priority is low', async () => {
    const r = await api('POST', `${W}/tasks`, { title: `[E2E] default prio ${stamp}` });
    expectStatus(r, 200, 201);
    const t = r.json.task || r.json;
    ok(t.priority === 'low', `priority=${t.priority}`);
    await api('DELETE', `${W}/tasks/${t.id}`);
  });
  await step('get task', async () => {
    const r = await api('GET', `${W}/tasks/${taskId}`);
    expectStatus(r, 200);
  });
  await step('update task status/priority', async () => {
    const r = await api('PATCH', `${W}/tasks/${taskId}`, { status: 'in_progress', priority: 'high' });
    expectStatus(r, 200);
    const g = await api('GET', `${W}/tasks/${taskId}`);
    const t = g.json.task || g.json;
    ok(t.status === 'in_progress' && t.priority === 'high', `got ${t.status}/${t.priority}`);
  });
  await step('add and list comments', async () => {
    const r = await api('POST', `${W}/tasks/${taskId}/comments`, { text: 'e2e comment', content: 'e2e comment' });
    expectStatus(r, 200, 201);
    const l = await api('GET', `${W}/tasks/${taskId}/comments`);
    expectStatus(l, 200);
    const arr = l.json.comments || l.json;
    ok(Array.isArray(arr) && arr.length >= 1, 'comment missing');
  });
  await step('list tasks contains task', async () => {
    const r = await api('GET', `${W}/tasks`);
    expectStatus(r, 200);
    const arr = r.json.tasks || r.json;
    ok(arr.some((t) => t.id === taskId), 'task not listed');
  });
  await step('batch create tasks', async () => {
    const r = await api('POST', `${W}/tasks/batch`, { tasks: [{ title: `[E2E] b1 ${stamp}` }, { title: `[E2E] b2 ${stamp}` }] });
    expectStatus(r, 200, 201);
  });
  await step('summary + analytics', async () => {
    expectStatus(await api('GET', `${W}/summary`), 200);
    expectStatus(await api('GET', `${W}/analytics`), 200);
  });
  await step('export workspace', async () => {
    expectStatus(await api('GET', `${W}/export`), 200);
  });
  await step('HTML in title round-trips as inert text (output-escaping is verified in live-ui-e2e)', async () => {
    const r = await api('POST', `${W}/tasks`, { title: '<script>alert(1)</script>x' });
    expectStatus(r, 200, 201);
    const t = r.json.task || r.json;
    await api('DELETE', `${W}/tasks/${t.id}`);
    ok(typeof t.title === 'string' && t.title.length > 0, 'title missing');
  });
  await step('invalid JSON body -> 400', async () => {
    const res = await fetch(BASE + `${W}/tasks`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-user-email': EMAIL },
      body: '{bad',
    });
    ok(res.status === 400, `status ${res.status}`);
  });
  await step('cross-workspace task isolation (404)', async () => {
    const r = await api('GET', `/api/workspaces/${tmpWs}/tasks/${taskId}`);
    ok([404].includes(r.status), `status ${r.status}`);
  });
  await step('delete task', async () => {
    expectStatus(await api('DELETE', `${W}/tasks/${taskId}`), 200, 204);
    expectStatus(await api('GET', `${W}/tasks/${taskId}`), 404);
  });

  console.log('\n[Docs]');
  let docId;
  await step('create doc', async () => {
    const r = await api('POST', `${W}/docs`, { title: `E2E doc ${stamp}`, mode: 'page' });
    expectStatus(r, 200, 201);
    docId = r.json.id || r.json.doc?.id;
    ok(docId, 'no id');
  });
  await step('save doc content + read back', async () => {
    const r = await api('PUT', `${W}/docs/${docId}/content`, { content: '# hello e2e', text: '# hello e2e' });
    expectStatus(r, 200, 204);
    const g = await api('GET', `${W}/docs/${docId}`);
    expectStatus(g, 200);
  });
  await step('rename doc', async () => {
    expectStatus(await api('PATCH', `${W}/docs/${docId}`, { title: `E2E doc renamed ${stamp}` }), 200);
  });
  await step('list docs', async () => {
    const r = await api('GET', `${W}/docs`);
    expectStatus(r, 200);
  });
  await step('delete doc', async () => {
    expectStatus(await api('DELETE', `${W}/docs/${docId}`), 200, 204);
  });

  console.log('\n[Blobs / R2]');
  await step('blob put/get/list/delete', async () => {
    const key = `e2e-${stamp}.txt`;
    const put = await fetch(BASE + `${W}/blobs/${key}`, {
      method: 'PUT',
      headers: { 'content-type': 'text/plain', 'x-user-email': EMAIL },
      body: 'hello blob',
    });
    ok(put.status < 300, `put ${put.status}`);
    const get = await fetch(BASE + `${W}/blobs/${key}`, { headers: { 'x-user-email': EMAIL } });
    ok(get.status === 200 && (await get.text()) === 'hello blob', `get ${get.status}`);
    expectStatus(await api('GET', `${W}/blobs`), 200);
    const del = await api('DELETE', `${W}/blobs/${key}`);
    ok(del.status < 300, `del ${del.status}`);
  });

  console.log('\n[Vision / V-TO]');
  await step('get + put vision', async () => {
    const g = await api('GET', `${W}/vision`);
    expectStatus(g, 200);
    const v = g.json.vision || g.json;
    const p = await api('PUT', `${W}/vision`, { ...v, teamId: 'leadership' });
    expectStatus(p, 200);
  });
  await step('vision history', async () => {
    expectStatus(await api('GET', `${W}/vision/history`), 200);
  });

  console.log('\n[Rocks]');
  let rockId;
  await step('create rock', async () => {
    const r = await api('POST', `${W}/rocks/items`, { title: `E2E rock ${stamp}`, teamId: 'leadership', ownerName: 'Vlad' });
    expectStatus(r, 200, 201);
    rockId = r.json.data?.id || r.json.id || r.json.rock?.id;
    ok(rockId, `no id: ${r.text.slice(0, 200)}`);
  });
  await step('milestone + comment + update', async () => {
    expectStatus(await api('POST', `${W}/rocks/items/${rockId}/milestones`, { title: 'm1', teamId: 'leadership' }), 200, 201);
    expectStatus(await api('POST', `${W}/rocks/items/${rockId}/comments`, { text: 'hi', teamId: 'leadership' }), 200, 201);
    expectStatus(await api('PATCH', `${W}/rocks/items/${rockId}`, { status: 'off_track', teamId: 'leadership' }), 200);
  });
  await step('list rocks', async () => {
    const r = await api('GET', `${W}/rocks?teamId=leadership`);
    expectStatus(r, 200);
  });
  await step('rocks export', async () => {
    expectStatus(await api('GET', `${W}/rocks/export?teamId=leadership`), 200);
  });
  await step('rock -> task conversion + drop to issues', async () => {
    expectStatus(await api('POST', `${W}/rocks/items/${rockId}/convert-to-task`, { teamId: 'leadership' }), 200, 201);
    expectStatus(await api('POST', `${W}/rocks/items/${rockId}/drop-to-issues`, { teamId: 'leadership' }), 200, 201);
  });
  await step('delete rock', async () => {
    expectStatus(await api('DELETE', `${W}/rocks/items/${rockId}?teamId=leadership`), 200, 204);
  });

  console.log('\n[Scorecards]');
  let mId;
  await step('create measurable', async () => {
    const r = await api('POST', `${W}/scorecards/measurables`, { title: `E2E KPI ${stamp}`, target: 10, teamId: 'leadership' });
    expectStatus(r, 200, 201);
    mId = r.json.data?.id || r.json.id || r.json.measurable?.id;
    ok(mId, `no id: ${r.text.slice(0, 200)}`);
  });
  await step('log entry + read back', async () => {
    expectStatus(await api('POST', `${W}/scorecards/entries`, { measurableId: mId, dateKey: '2026-10-12', value: 12, teamId: 'leadership' }), 200, 201);
    expectStatus(await api('GET', `${W}/scorecards?teamId=leadership`), 200);
  });
  await step('update + delete measurable', async () => {
    expectStatus(await api('PATCH', `${W}/scorecards/measurables/${mId}`, { target: 20, teamId: 'leadership' }), 200);
    expectStatus(await api('DELETE', `${W}/scorecards/measurables/${mId}?teamId=leadership`), 200, 204);
  });

  console.log('\n[Meetings L10]');
  let meetingId;
  await step('create meeting', async () => {
    const r = await api('POST', `${W}/meetings`, { title: `E2E L10 ${stamp}`, teamId: 'leadership' });
    expectStatus(r, 200, 201);
    meetingId = r.json.data?.id || r.json.id || r.json.meeting?.id;
    ok(meetingId, `no id: ${r.text.slice(0, 200)}`);
  });
  await step('start -> advance -> action item -> ids issues -> rating -> conclude -> recap', async () => {
    expectStatus(await api('POST', `${W}/meetings/${meetingId}/start`, {}), 200);
    expectStatus(await api('POST', `${W}/meetings/${meetingId}/advance-section`, {}), 200);
    expectStatus(await api('POST', `${W}/meetings/${meetingId}/action-items`, { task: 'follow up', assigneeName: 'Vlad' }), 200, 201);
    expectStatus(await api('PUT', `${W}/meetings/${meetingId}/ids-issues`, { idsIssues: [{ text: 'issue 1' }] }), 200);
    expectStatus(await api('POST', `${W}/meetings/${meetingId}/ratings`, { score: 9, attendeeName: 'Vlad' }), 200, 201);
    expectStatus(await api('POST', `${W}/meetings/${meetingId}/conclude`, {}), 200);
    expectStatus(await api('GET', `${W}/meetings/${meetingId}/recap`), 200);
    const ics = await fetch(BASE + `${W}/meetings/${meetingId}/ics`, { headers: { 'x-user-email': EMAIL } });
    ok(ics.status === 200 && (await ics.text()).includes('BEGIN:VCALENDAR'), `ics ${ics.status}`);
  });
  await step('list + delete meeting', async () => {
    expectStatus(await api('GET', `${W}/meetings`), 200);
    expectStatus(await api('DELETE', `${W}/meetings/${meetingId}`), 200, 204);
  });

  console.log('\n[Calendar]');
  let evId;
  let calendarId;
  await step('calendar health + list', async () => {
    expectStatus(await api('GET', '/api/calendar/health'), 200);
    expectStatus(await api('GET', '/api/calendar/calendars'), 200);
    expectStatus(await api('GET', '/api/calendar/connections'), 200);
  });
  await step('create event', async () => {
    const start = new Date(Date.now() + 3600e3).toISOString();
    const end = new Date(Date.now() + 7200e3).toISOString();
    const cals = await api('GET', '/api/calendar/calendars');
    calendarId = cals.json.calendars[0].id;
    const r = await api('POST', '/api/calendar/events', { title: `E2E event ${stamp}`, startTime: start, endTime: end, calendarId });
    expectStatus(r, 200, 201);
    evId = r.json.id || r.json.event?.id;
    ok(evId, `no id: ${r.text.slice(0, 200)}`);
  });
  await step('list/update/export/delete event', async () => {
    expectStatus(await api('GET', `/api/calendar/events?calendarId=${calendarId}`), 200);
    expectStatus(await api('PATCH', `/api/calendar/events/${evId}`, { title: 'renamed' }), 200);
    const ics = await fetch(BASE + `/api/calendar/export/ics?calendarId=${calendarId}`, { headers: { 'x-user-email': EMAIL } });
    ok(ics.status === 200, `ics ${ics.status}`);
    expectStatus(await api('DELETE', `/api/calendar/events/${evId}`), 200, 204);
  });

  console.log('\n[Feedback / People Analyzer]');
  await step('feedback manifest/matrix/bars/strikes/one-on-ones/surveys list', async () => {
    for (const p of ['manifest', 'matrix', 'bars', 'strikes', 'one-on-ones', 'surveys', 'evaluations']) {
      const r = await api('GET', `/api/feedback/${p}`);
      ok(r.status === 200, `${p} -> ${r.status}: ${r.text.slice(0, 150)}`);
    }
  });
  await step('survey create -> respond -> results -> csv', async () => {
    const c = await api('POST', '/api/feedback/surveys', {
      title: `E2E pulse ${stamp}`,
      questions: [{ text: 'How is velocity?', type: 'rating' }],
    });
    expectStatus(c, 200, 201);
    const sid = c.json.id || c.json.survey?.id;
    ok(sid, `no id: ${c.text.slice(0, 200)}`);
    expectStatus(await api('POST', `/api/feedback/surveys/${sid}/responses`, { answers: [5] }), 200, 201);
    expectStatus(await api('GET', `/api/feedback/surveys/${sid}/results`), 200);
    const csv = await fetch(BASE + `/api/feedback/surveys/${sid}/export.csv`, { headers: { 'x-user-email': EMAIL } });
    ok(csv.status === 200, `csv ${csv.status}`);
  });

  console.log('\n[Org chart]');
  let chartId;
  await step('create chart + seat + layout + svg export + delete', async () => {
    const c = await api('POST', `/api/workspaces/${WS}/org/charts`, { name: `E2E chart ${stamp}`, title: `E2E chart ${stamp}` });
    expectStatus(c, 200, 201);
    chartId = c.json.id || c.json.chart?.id;
    ok(chartId, `no id: ${c.text.slice(0, 200)}`);
    const s = await api('POST', `/api/workspaces/${WS}/org/charts/${chartId}/seats`, { title: 'Visionary', name: 'Vlad' });
    expectStatus(s, 200, 201);
    expectStatus(await api('POST', `/api/workspaces/${WS}/org/charts/${chartId}/layout`, {}), 200);
    const svg = await fetch(BASE + `/api/workspaces/${WS}/org/charts/${chartId}/export/svg`, { headers: { 'x-user-email': EMAIL } });
    ok(svg.status === 200 && (await svg.text()).includes('<svg'), `svg ${svg.status}`);
    expectStatus(await api('DELETE', `/api/workspaces/${WS}/org/charts/${chartId}`), 200, 204);
  });

  console.log('\n[MCP]');
  await step('mcp manifest, tools list, resources list', async () => {
    expectStatus(await api('GET', '/mcp/manifest'), 200);
    const t = await api('GET', '/mcp/tools/list');
    expectStatus(t, 200);
    ok(t.json.tools.length === 111, `tools=${t.json.tools.length}`);
    expectStatus(await api('GET', '/mcp/resources/list'), 200);
  });
  await step('mcp tools/call create_task -> delete_task', async () => {
    const c = await api('POST', '/mcp/tools/call', { name: 'create_task', arguments: { title: `[E2E] mcp ${stamp}`, workspaceId: WS } });
    expectStatus(c, 200);
    const text = JSON.stringify(c.json);
    const m = text.match(/tsk_[a-z0-9]+/);
    ok(m, `no task id in ${text.slice(0, 300)}`);
    const d = await api('POST', '/mcp/tools/call', { name: 'delete_task', arguments: { taskId: m[0], workspaceId: WS } });
    expectStatus(d, 200);
  });
  await step('mcp JSON-RPC ping', async () => {
    const r = await api('POST', '/mcp', { jsonrpc: '2.0', id: 1, method: 'ping' });
    expectStatus(r, 200);
  });

  console.log('\n[GraphQL / AI]');
  await step('graphql endpoint responds', async () => {
    const r = await api('POST', '/graphql', { query: '{ __typename }' });
    ok(r.status < 500, `status ${r.status}: ${r.text.slice(0, 200)}`);
  });

  console.log('\n[Cleanup]');
  await step('delete temp workspace', async () => {
    expectStatus(await api('DELETE', `/api/workspaces/${tmpWs}`), 200, 204);
  });

  console.log(`\n==== ${passed} passed, ${failed} failed ====`);
  if (failed) {
    console.log('\nFailures:\n - ' + failures.join('\n - '));
    process.exit(1);
  }
}

main().catch((e) => {
  console.error('FATAL', e);
  process.exit(2);
});
