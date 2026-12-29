#!/usr/bin/env node
// Checks each page and dialog independently against the running local app.
// PMTOOL_TEST_SESSION_FILE=/path/to/session.json node scripts/surface-audit.cjs
const puppeteer = require('puppeteer-core');
const fs = require('node:fs');
const path = require('node:path');
const BASE = process.env.BASE_URL || 'http://localhost:8799';
const DIR = process.env.AUDIT_DIR || path.join(__dirname, '../.wrangler/surface-audit');
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const cases = [
  ['task-details','kanban','window.openTaskDrawerById(s.taskId)','#task-drawer-overlay'],
  ['task-with-subtasks','kanban',"(window.openTaskDrawerById(s.taskId),document.getElementById('new-subtask-title').value='Confirm the review',window.addSubtaskFromInput())",'#task-drawer-overlay'],
  ['rock-task-details','rocks','window.openRockInTaskDrawer(s.rockId)','#task-drawer-overlay'],
  ['command-palette','kanban','window.toggleCommandPalette()','#command-palette-overlay'],
  ['shortcuts','kanban','window.toggleShortcutsModal()','#shortcuts-modal-overlay'],
  ['create-task','kanban','window.openCreateTaskModal()','#create-task-modal-overlay'],
  ['import-list','board','window.openImportListModal()','#import-list-modal-overlay'],
  ['create-list','kanban','window.openCreateSwimlaneModal()','#create-swimlane-modal-overlay'],
  ['create-document','docs','window.openCreateDocModal()','#create-doc-modal-overlay'],
  ['text-prompt','kanban',"window.showCustomPrompt({title:'Rename list',desc:'Enter a name for this list.',value:'Audit list',onConfirm:()=>{}})",'#custom-prompt-modal-overlay'],
  ['confirmation','kanban',"window.showCustomConfirm({title:'Delete task?',desc:'This deletes the selected task.',onConfirm:()=>{}})",'#custom-confirm-modal-overlay'],
  ['assign-person','kanban','window.quickReassignTask(s.taskId)','#team-member-picker-modal-overlay'],
  ['video-player','howto','window.openVideoGuidesModal()','#video-guides-modal-overlay'],
  ['sign-in','team',"window.openAuthModal('login')",'#auth-modal-overlay'],
  ['register','team',"window.openAuthModal('register')",'#auth-modal-overlay'],
  ['magic-link','team',"window.openAuthModal('magic')",'#auth-modal-overlay'],
  ['edit-profile','team','window.openProfileEditorModal()','#profile-editor-modal-overlay'],
  ['edit-person','team','window.openEditUserModal(s.userId)','#profile-editor-modal-overlay'],
  ['manage-team','team','window.openTeamManagementModal()','#team-management-modal-overlay'],
  ['invitation-code','team','window.openClaimInviteModal()','#custom-prompt-modal-overlay'],
  ['accept-invitation','team',"window.openClaimInviteModal('surface-audit')",'#claim-invite-modal-overlay'],
  ['assign-tag','kanban','window.quickReallocateTag(s.taskId)','#tag-picker-modal-overlay'],
  ['calendar-day','calendar',"window.openCalendarDayModal('2026-11-16')",'#calendar-day-modal-overlay'],
  ['manage-tags','topology','window.openTagManagerModal()','#tag-manager-modal-overlay'],
  ['create-tag','topology','window.openCreateTagTopologyModal()','#tag-topology-editor-modal'],
  ['edit-tag','topology','window.openEditTagTopologyModal(window.tagDictionary[0].id)','#tag-topology-editor-modal'],
  ['manage-categories','topology','window.openCategoryManagerModal()','#category-manager-modal'],
  ['embed-document','board','window.openDocEmbedModal()','#doc-embed-modal-overlay'],
  ['workspaces','team','window.openWorkspaceManagerModal()','#workspace-manager-modal-overlay'],
  ['workspace-profile','team',"window.openWorkspaceManagerModal('profile')",'#workspace-manager-modal-overlay'],
  ['workspace-ai','team',"window.openWorkspaceManagerModal('ai')",'#workspace-manager-modal-overlay'],
  ['workspace-storage','team',"window.openWorkspaceManagerModal('storage')",'#workspace-manager-modal-overlay'],
  ['workspace-team','team',"window.openWorkspaceManagerModal('team')",'#workspace-manager-modal-overlay'],
  ['workspace-backup','team',"window.openWorkspaceManagerModal('backup')",'#workspace-manager-modal-overlay'],
  ['add-list-column','list','window.openAddTableColumnModal()','#custom-prompt-modal-overlay'],
  ['add-board-column','kanban','window.openAddKanbanColumnModal()','#custom-prompt-modal-overlay'],
  ['calendar-sync','calendar','window.openCalendarSyncModal()','#calendar-sync-modal'],
  ['calendar-availability','calendar','window.openCalendarAvailabilityModal()','#calendar-availability-modal'],
  ['schedule-meeting','meetings','window.openScheduleMeetingModal()','#schedule-meeting-modal'],
  ['meeting-recap','meetings','window.openMeetingRecapModal(s.meetingId)','#meeting-recap-modal'],
  ['meeting-recap-html','meetings',"(async()=>{await window.openMeetingRecapModal(s.meetingId);window.toggleRecapTab('html')})()",'#meeting-recap-modal'],
  ['add-measurable','scorecard','window.openAddMeasurableModal()','#scorecard-modal-backdrop'],
  ['edit-measurable','scorecard',"window.openAddMeasurableModal({id:'audit',title:'Saved measurable',description:'Review delivery quality',type:'percentage',operator:'>=',target:85,cadence:'weekly',team:'Leadership team',owner:{name:'Interface Review'}})",'#scorecard-modal-backdrop'],
  ['import-scorecard','scorecard','window.openImportScorecardModal()','#scorecard-import-modal-backdrop'],
  ['add-rock','rocks','window.openAddRockModal()','#modal-add-rock'],
  ['rock-details','rocks','window.openLegacyRockDetailModal(s.rockId)','#modal-rock-detail'],
  ['rock-with-milestones','rocks',"(window.rocksState.data.rocks.find(r=>r.id===s.rockId).milestones=[{id:'audit-milestone',title:'Confirm the delivery',status:'pending',dueDate:'2026-12-20'}],window.openLegacyRockDetailModal(s.rockId))",'#modal-rock-detail'],
  ['rock-issue','rocks','window.openDropToIssuesModal(s.rockId)','#modal-drop-issues'],
  ['rocks-help','rocks','window.showRocksHelp()','#modal-rocks-help'],
  ['add-seat','org','window.openAddSeatModal()','#org-drawer-overlay'],
  ['edit-seat','org',"document.querySelector('.org-seat-card').click()",'#org-drawer-overlay'],
  ['add-chart','org','window.openAddChartModal()','#org-add-chart-modal'],
  ['bar-standard','feedback','window.openConfigureBarModal()','#fb-bar-modal'],
  ['add-evaluation','feedback','window.openAddMemberModal()','#fb-add-member-modal'],
  ['issue-strike','feedback','window.openIssueStrikeModal()','#fb-issue-strike-modal'],
  ['create-survey','feedback','window.openCreateSurveyModal()','#fb-create-survey-modal'],
  ['answer-survey','feedback','window.openSubmitSurveyModal(s.surveyId)','#survey-submit-modal'],
  ['edit-core-values','vision','(window.openEditCoreValuesModal(),window.addCvModalRow())','#vto-edit-cv-modal'],
  ['edit-vision-section','vision',"window.openQuickEditModal('Core focus','coreFocus.purpose')",'#vto-quick-edit-modal'],
  ['vision-history','vision','window.openVisionHistoryModal()','#vto-history-modal'],
  ['vision-sections','vision','window.openManageSectionsModal()',null,'native'],
  ['vision-help','vision','window.openVisionHelpModal()',null,'native'],
  ['vision-export','vision','window.exportVisionPrompt()',null,'native'],
  ['scorecard-filter','scorecard','window.focusScorecardSearch()',null,'native'],
  ['duplicate-chart','org',"document.getElementById('org-duplicate-btn').click()",'#custom-prompt-modal-overlay'],
  ['access-gate','kanban','window.openLoginView()','#zero-trust-gate-overlay','gate'],
  ['forgot-password','kanban','window.openForgotPasswordView()','#zero-trust-gate-overlay','gate'],
  ['reset-password','kanban',"window.openResetPasswordView('surface-audit')",'#zero-trust-gate-overlay','gate'],
  ['invitation-from-gate','kanban',"window.openClaimInviteModal('surface-audit')",'#claim-invite-modal-overlay','anonymous']
].map(([id,view,open,selector,kind='dialog'])=>({id,view,open,selector,kind}));

async function main() {
  fs.mkdirSync(DIR,{recursive:true});
  const token = process.env.PMTOOL_TEST_TOKEN || JSON.parse(fs.readFileSync(process.env.PMTOOL_TEST_SESSION_FILE)).token;
  const api = async (route,body) => {
    const response = await fetch(BASE+route,{method:body?'POST':'GET',headers:{'content-type':'application/json',authorization:'Bearer '+token},...(body?{body:JSON.stringify(body)}:{})});
    const data=await response.json(); if(!response.ok)throw Error(`${route}: ${response.status} ${JSON.stringify(data)}`);return data;
  };
  let state;
  const statePath=path.join(DIR,'state.json');
  if(fs.existsSync(statePath))state=JSON.parse(fs.readFileSync(statePath));
  else {
    const wsId='ws_surface_audit_'+Date.now();
    await api('/api/workspaces',{id:wsId,name:'UI verification'});
    const task=await api(`/api/workspaces/${wsId}/tasks`,{title:'Review the workspace setup and confirm the delivery plan',status:'todo',priority:'medium',swimlane:'Audit list',start_date:'2026-11-16',due_date:'2026-11-20'});
    const survey=await api('/api/feedback/surveys',{workspaceId:wsId,title:'Workspace review',questions:['Is the current plan clear?'],anonymityThreshold:3});
    const rock=await api(`/api/workspaces/${wsId}/rocks/items`,{teamId:'leadership',title:'Review delivery plan',type:'company',status:'on_track',ownerName:'Interface Review',team:'Leadership team',dueDate:'2026-12-31',quarter:'Q4 2026',milestones:[]});
    const meeting=await api(`/api/workspaces/${wsId}/meetings`,{title:'Workspace review',meetingType:'l10',scheduledAt:'2026-11-17T09:00:00.000Z',teamId:'leadership'});
    const me=await api('/api/auth/me');
    state={wsId,taskId:task.task.id,surveyId:survey.survey?.id||survey.id||survey.data?.id,rockId:rock.rock?.id||rock.item?.id||rock.id||rock.data?.id,meetingId:meeting.meeting?.id||meeting.data?.id||meeting.id,userId:me.user.id};
    fs.writeFileSync(statePath,JSON.stringify(state,null,2));
  }
  const primary=await api(`/api/workspaces/${state.wsId}/org/charts/primary`);
  if(!primary.seats.length)await api(`/api/workspaces/${state.wsId}/org/charts/${primary.chart.id}/seats`,{title:'Delivery review',department:'Leadership',roles:['Confirm the delivery plan'],isVacant:true});
  const browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-sandbox']});
  const report=fs.existsSync(path.join(DIR,'report.json'))?JSON.parse(fs.readFileSync(path.join(DIR,'report.json'))):[];
  const current=[];
  for(let i=report.length-1;i>=0;i--)if(!cases.some(c=>c.id===report[i].id))report.splice(i,1);
  fs.writeFileSync(path.join(DIR,'manifest.json'),JSON.stringify(cases,null,2));
  try {
    const page=await browser.newPage();page.setDefaultTimeout(8000);
    await page.setRequestInterception(true);
    page.on('request', request => {
      if(request.url()===BASE+'/api/auth/invite/surface-audit') request.respond({status:200,contentType:'application/json',body:JSON.stringify({invite:{email:'interface@example.com',role:'member'}})});
      else request.continue();
    });
    let errors=[],nativeDialogs=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>{nativeDialogs.push({type:d.type(),message:d.message()});d.dismiss();});
    await page.evaluateOnNewDocument((token,wsId)=>{if(new URLSearchParams(location.search).has('surface-audit-anonymous')){localStorage.removeItem('pmtool_session');document.cookie='pmtool_session=;path=/;max-age=0';return;}localStorage.setItem('pmtool_session',token);localStorage.setItem('pmtool_active_workspace',wsId);localStorage.setItem('pmtool_onboarding_dismissed_v1','true');document.cookie=`pmtool_session=${token};path=/`;},token,state.wsId);
    const only=process.env.AUDIT_ONLY?.split(',');
    for(const width of (process.env.AUDIT_WIDTHS||'390,820,1440').split(',').map(Number)) {
      await page.setViewport({width,height:width===390?844:900});
      for(const spec of cases.filter(c=>!only||only.includes(c.id))) {
        const result={id:spec.id,width,issues:[]};errors=[];nativeDialogs=[];
        try {
          await page.goto(BASE+(['gate','anonymous'].includes(spec.kind)?'/?surface-audit-anonymous=1':''),{waitUntil:'networkidle2'});
          await page.waitForFunction(()=>typeof window.switchView==='function');
          await page.evaluate(view=>window.switchView(view),spec.view);await pause(300);
          await page.evaluate(async (spec,s)=>{
            if(spec.kind==='gate'){await new Function('s','return '+spec.open)(s);return;}
            if(spec.kind==='anonymous'){
              const opener=document.querySelector('#gate-view-login button[onclick*=openClaimInviteModal]');
              opener.id='surface-audit-trigger';opener.focus();await new Function('s','return '+spec.open)(s);return;
            }
            const trigger=document.createElement('button');trigger.id='surface-audit-trigger';trigger.textContent='Open dialog';trigger.style='position:fixed;top:0;left:0;width:1px;height:1px;opacity:0';
            document.body.append(trigger);trigger.focus();let opened;
            trigger.onclick=()=>{opened=new Function('s','return '+spec.open)(s);};trigger.click();await opened;
          },spec,state);
          await pause(180);
          const audit=spec.kind==='native'?{issues:nativeDialogs.length?[]:['Native dialog did not open'],nativeDialogs}:await page.evaluate(selector=>{
            const dialog=document.querySelector(selector);
            if(!dialog||!dialog.checkVisibility())return {issues:['Dialog did not open']};
            const visible=el=>el.checkVisibility()&&el.getBoundingClientRect().width>0&&el.getBoundingClientRect().height>0;
            const issues=[];
            if(!['dialog','alertdialog'].includes(dialog.getAttribute('role')))issues.push('Missing dialog role');
            if(!dialog.getAttribute('aria-label')&&!dialog.getAttribute('aria-labelledby'))issues.push('Missing dialog name');
            if(!dialog.contains(document.activeElement))issues.push('Initial focus outside dialog');
            const controls=[...dialog.querySelectorAll('input:not([type=hidden]),select,textarea,button')].filter(visible);
            const unnamed=controls.filter(el=>!el.labels?.length&&!el.getAttribute('aria-label')&&!el.getAttribute('aria-labelledby')&&!el.title&&!(el.tagName==='BUTTON'&&el.innerText.trim())).map(el=>el.id||el.className||el.tagName);
            if(unnamed.length)issues.push('Unnamed fields: '+unnamed.join(', '));
            const clipped=controls.filter(el=>{const r=el.getBoundingClientRect();return r.left<0||r.right>innerWidth+1;}).map(el=>el.id||el.className||el.tagName);
            if(clipped.length)issues.push('Horizontal overflow: '+clipped.join(', '));
            const card=dialog.firstElementChild,r=card?.getBoundingClientRect();
            if(r&&(r.top<0||r.bottom>innerHeight+1)&&!['auto','scroll'].includes(getComputedStyle(dialog).overflowY))issues.push('Dialog extends beyond viewport without scrolling');
            const main=dialog.querySelector('.drawer-main-col');
            if(innerWidth<=768&&main&&main.scrollHeight>main.clientHeight+2)issues.push('Stacked task content is compressed');
            return{issues,controls:controls.length,heading:dialog.querySelector('h1,h2,h3,h4')?.textContent.trim()||''};
          },spec.selector);
          Object.assign(result,audit);
          if(spec.kind!=='native'&&!audit.issues.includes('Dialog did not open')) {
            await page.keyboard.press('Tab');
            if(!await page.$eval(spec.selector,el=>el.contains(document.activeElement)))result.issues.push('Tab escapes dialog');
            await page.screenshot({path:path.join(DIR,`${width}-${spec.id}.png`)});
            await page.keyboard.press('Escape');await pause(80);
            if(spec.kind==='gate'){if(!await page.$eval(spec.selector,el=>el.checkVisibility()))result.issues.push('Access gate was dismissed');}
            else if(await page.evaluate(sel=>{const el=document.querySelector(sel);return !!el?.checkVisibility();},spec.selector))result.issues.push('Escape does not close dialog');
            else if(await page.evaluate(()=>document.activeElement.id)!=='surface-audit-trigger')result.issues.push('Focus not restored after closing');
          }
          if(errors.length)result.issues.push('Browser error: '+errors.join(' | '));
        }catch(error){result.issues.push(error.message);}
        const previous=report.findIndex(r=>r.id===result.id&&r.width===result.width);
        if(previous>=0)report[previous]=result;else report.push(result);
        current.push(result);
        fs.writeFileSync(path.join(DIR,'report.json'),JSON.stringify(report,null,2));
        console.log(`${result.issues.length?'FAIL':'PASS'} ${width} ${spec.id}: ${result.issues.join('; ')}`);
      }
    }
  }finally{await browser.close();}
  const failed=current.filter(r=>r.issues.length).length;
  console.log(`${current.length-failed}/${current.length} surfaces passed; ${failed} need review.`);
  if(failed)process.exitCode=1;
}
main().catch(error=>{console.error(error);process.exitCode=1});
