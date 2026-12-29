// Run surface-audit.cjs first to create the isolated local workspace.
const fs = require('node:fs');
const path = require('node:path');
const pptr = require('puppeteer-core');
const base = process.env.BASE_URL || 'http://localhost:8799';
const dir = process.env.AUDIT_DIR || path.join(__dirname, '../.wrangler/surface-audit');
const state = JSON.parse(fs.readFileSync(dir + '/state.json'));
const token = process.env.PMTOOL_TEST_TOKEN || JSON.parse(fs.readFileSync(process.env.PMTOOL_TEST_SESSION_FILE)).token;
const pause = ms => new Promise(r => setTimeout(r, ms));
const api = async route => {
  const res = await fetch(base + route, {headers: {authorization: 'Bearer ' + token}});
  if (!res.ok) throw Error('HTTP ' + res.status + ': ' + route);
  return res.json();
};
const assert = (value, text) => { if (!value) throw Error(text); };
(async () => {
  const b = await pptr.launch({executablePath:process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-sandbox']});
  const results = [];
  const page = await b.newPage();
  let rejectPath = null, rejectMethod = 'POST', rejected = 0, errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('dialog', d => d.dismiss());
  await page.setRequestInterception(true);
  page.on('request', async request => {
    if (rejectPath && request.method() === rejectMethod && new URL(request.url()).pathname === rejectPath) {
      rejected++;
      await pause(180);
      await request.respond({status:503,contentType:'application/json',body:JSON.stringify({error:'Connection interrupted. Try again.'})});
    } else await request.continue();
  });
  await page.evaluateOnNewDocument((token, ws) => {
    localStorage.setItem('pmtool_session', token);
    localStorage.setItem('pmtool_active_workspace', ws);
    localStorage.setItem('pmtool_onboarding_dismissed_v1', 'true');
    document.cookie = `pmtool_session=${token};path=/`;
  }, token, state.wsId);
  const check = async (name, fn) => {
    if (process.env.ONLY && !name.startsWith(process.env.ONLY)) return;
    try { await fn(); results.push({name,passed:true}); console.log('PASS ' + name); }
    catch (e) { results.push({name,passed:false,error:e.message}); console.log('FAIL ' + name + ': ' + e.message); }
  };
  const open = async view => {
    await page.goto(base, {waitUntil:'networkidle2'});
    await page.evaluate(view => window.switchView(view), view);
    await pause(350);
  };
  try {
    for (const spec of [
      {id:'task',route:'tasks',open:'openCreateTaskModal',submit:'submitCreateTaskModal',input:'new-task-title-input',modal:'create-task-modal-overlay'},
      {id:'document',route:'docs',open:'openCreateDocModal',submit:'submitCreateDocModal',input:'new-doc-title-input',modal:'create-doc-modal-overlay'}
    ]) await check('failure-' + spec.id + ': retains input and prevents duplicate requests', async () => {
      await open('kanban'); rejected = 0; rejectPath = `/api/workspaces/${state.wsId}/${spec.route}`;
      await page.evaluate(async spec => {
        window[spec.open]();
        document.getElementById(spec.input).value = 'Keep this draft';
        await Promise.all([window[spec.submit](),window[spec.submit]()]);
      }, spec);
      const result = await page.evaluate(spec => ({open:document.getElementById(spec.modal).checkVisibility(),value:document.getElementById(spec.input).value,busy:document.querySelector(`#${spec.modal} [aria-busy=true]`) !== null}), spec);
      rejectPath = null;
      assert(result.open && result.value === 'Keep this draft' && !result.busy && rejected === 1, JSON.stringify({...result,requests:rejected}));
    });
    await check('create-and-edit-task: persists title and subtasks', async () => {
      await open('kanban');
      const title = 'Lifecycle task ' + Date.now();
      await page.evaluate(async title => {
        window.openCreateTaskModal();
        document.getElementById('new-task-title-input').value = title;
        await window.submitCreateTaskModal();
      }, title);
      const task = (await api(`/api/workspaces/${state.wsId}/tasks`)).tasks.find(t => t.title === title);
      assert(task, 'Created task missing after reload');
      await pause(300);
      await page.evaluate(async id => {
        window.openTaskDrawerById(id);
        document.getElementById('drawer-task-title').value = 'Edited ' + id;
        document.getElementById('new-subtask-title').value = 'Confirm the delivery';
        window.addSubtaskFromInput();
        await window.saveTaskDrawer();
      }, task.id);
      const saved = (await api(`/api/workspaces/${state.wsId}/tasks`)).tasks.find(t => t.id === task.id);
      assert(saved?.title === 'Edited ' + task.id, 'Edited task was not saved');
      assert(JSON.parse(saved.subtasks).some(s => s.title === 'Confirm the delivery'), 'Subtask was not saved');
    });
    await check('inline-subtask-cancel: Escape keeps the task dialog open', async () => {
      await open('kanban');
      await page.evaluate(id=>{window.openTaskDrawerById(id);document.getElementById('new-subtask-title').value='Cancel this edit';window.addSubtaskFromInput();window.editSubtaskTitleInline(0);},state.taskId);
      await page.$eval('[data-dialog-inline-edit]',e=>{e.value='Discard this edit';});
      await page.keyboard.press('Escape');await pause(120);
      assert(await page.$eval('#task-drawer-overlay',e=>e.checkVisibility()),'Escape closed the task dialog during an inline edit');
      assert(await page.$('#subtask-title-0'),'Subtask editor did not cancel');
      assert(await page.$eval('#subtask-title-0',e=>e.textContent)==='Cancel this edit','Escape applied the cancelled text');
    });
    await check('document-template: persists the selected template', async () => {
      await open('docs');const title='Template verification '+Date.now();
      await page.evaluate(async title=>{window.openCreateDocModal();window.selectDocTemplate('rfc');document.getElementById('new-doc-title-input').value=title;await window.submitCreateDocModal();},title);
      await pause(1700);
      const doc=(await api(`/api/workspaces/${state.wsId}/docs`)).docs.find(d=>d.title===title);
      const saved=await api(`/api/workspaces/${state.wsId}/docs/${doc.id}`);
      assert(saved.doc.content?.startsWith('## 1. Context & Motivation'),'Selected template body did not persist');
    });
    await check('create-and-edit-document: persists body after reload', async () => {
      await open('docs');
      const title = 'Lifecycle document ' + Date.now();
      await page.evaluate(async title => {window.openCreateDocModal();document.getElementById('new-doc-title-input').value=title;await window.submitCreateDocModal();},title);
      const doc = (await api(`/api/workspaces/${state.wsId}/docs`)).docs.find(d => d.title === title);
      assert(doc, 'Created document missing');
      await page.evaluate(() => {const area=document.getElementById('doc-editor-textarea');area.value='Saved from the local interface check.';area.dispatchEvent(new Event('input',{bubbles:true}));area.dispatchEvent(new Event('blur'));});
      await pause(1700);
      const saved = await api(`/api/workspaces/${state.wsId}/docs/${doc.id}`);
      assert(saved.doc.content === 'Saved from the local interface check.', 'Document body did not persist');
      await open('docs');await page.evaluate(id=>window.openDocById(id),doc.id);await pause(500);
      assert(await page.$eval('#doc-editor-textarea',e=>e.value)==='Saved from the local interface check.','Reloaded document body differs');
    });
    await check('document-list-failure: still saves the newly created template', async () => {
      await open('docs');const title='Document list failure '+Date.now();
      rejectPath=`/api/workspaces/${state.wsId}/docs`;rejectMethod='GET';
      try {
        await page.evaluate(async title=>{window.openCreateDocModal();window.selectDocTemplate('rfc');document.getElementById('new-doc-title-input').value=title;await window.submitCreateDocModal();},title);
        await pause(1700);
        const doc=(await api(`/api/workspaces/${state.wsId}/docs`)).docs.find(d=>d.title===title);
        const saved=await api(`/api/workspaces/${state.wsId}/docs/${doc.id}`);
        assert(saved.doc.content?.startsWith('## 1. Context & Motivation'),'A failed list reload blocked the template save');
      } finally {rejectPath=null;rejectMethod='POST';}
    });
    await check('scorecard-measurable: creates and edits saved value', async () => {
      await open('scorecard');
      const title = 'Lifecycle measurable ' + Date.now();
      await page.evaluate(title => {window.openAddMeasurableModal();document.getElementById('modal-ms-title').value=title;window.submitScorecardMeasurable();},title);
      await pause(1600);
      let data = await api(`/api/workspaces/${state.wsId}/scorecards?teamId=leadership`);
      const item = data.data.measurables.find(m=>m.title===title);assert(item,'Measurable missing');
      await page.evaluate(id=>{window.editScorecardMeasurable(id);document.getElementById('modal-ms-target').value='42';window.submitScorecardMeasurable(id);},item.id);
      await pause(1600);data=await api(`/api/workspaces/${state.wsId}/scorecards?teamId=leadership`);
      assert(data.data.measurables.find(m=>m.id===item.id)?.target===42,'Measurable edit missing');
    });
    await check('org-seat: creates and reopens saved seat', async () => {
      await open('org');
      const title = 'Lifecycle seat ' + Date.now();
      await page.evaluate(title=>{window.openAddSeatModal();document.getElementById('seat-title-input').value=title;document.getElementById('org-drawer-save').click();},title);
      await pause(1300);
      const data = await api(`/api/workspaces/${state.wsId}/org/charts/primary`);
      const seat=data.seats.find(s=>s.title===title);assert(seat,'Seat missing');
      await open('org');await page.evaluate(id=>document.querySelector(`.org-seat-card[data-seat-id="${id}"]`).click(),seat.id);await pause(100);
      assert(await page.$eval('#seat-title-input',e=>e.value)===title,'Edit drawer did not load saved seat');
    });
    await check('schedule-meeting: persists selected date and title', async () => {
      await open('meetings');const title='Lifecycle meeting '+Date.now();
      await page.evaluate(async title=>{window.openScheduleMeetingModal('2026-11-19','standup');document.getElementById('sched-title-input').value=title;document.getElementById('sched-datetime-input').value='2026-11-19T10:00';await window.confirmScheduleMeeting();},title);
      const data=await api(`/api/workspaces/${state.wsId}/meetings`);
      assert((data.meetings||data.data||[]).some(m=>m.title===title),'Scheduled meeting missing');
    });
    await check('survey: saves an additional question', async () => {
      await open('feedback');const title='Lifecycle survey '+Date.now();
      await page.evaluate(async title=>{window.openCreateSurveyModal();document.getElementById('survey-title-input').value=title;window.addSurveyQuestionInput();document.querySelector('.survey-q-item:last-child').value='Is the interface clear?';await window.saveNewSurveyUI();},title);
      const data=await api(`/api/feedback/surveys?workspaceId=${state.wsId}`);
      const survey=data.surveys.find(s=>s.title===title);assert(survey,'Survey missing');
      assert((Array.isArray(survey.questions)?survey.questions:JSON.parse(survey.questions)).length===4,'New question missing');
    });
    await check('browser: no uncaught errors', async()=>assert(!errors.length, errors.join(' | ')));
  } finally {await b.close();}
  fs.writeFileSync(dir+'/lifecycle.json',JSON.stringify(results,null,2));
  const failed=results.filter(r=>!r.passed).length;console.log(`${results.length-failed}/${results.length} lifecycle checks passed`);if(failed)process.exitCode=1;
})();
