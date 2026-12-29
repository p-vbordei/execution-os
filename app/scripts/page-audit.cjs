#!/usr/bin/env node
const puppeteer=require('puppeteer-core');
const fs=require('node:fs'),path=require('node:path');
const BASE=process.env.BASE_URL||'http://localhost:8799';
const DIR=path.join(__dirname,'../.wrangler/surface-audit');
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const pages=['kanban','list','gantt','calendar','board','page','topology','docs','vision','scorecard','rocks','meetings','feedback','org','howto','mcp','blobs','team'].map(view=>({id:'page-'+view,view,action:''}));
for(const mode of ['week','day','agenda'])pages.push({id:'calendar-'+mode,view:'calendar',action:`window.setCalendarMode('${mode}')`});
for(const tab of ['strikes','oneonone','surveys'])pages.push({id:'people-'+tab,view:'feedback',action:`window.switchFeedbackSubTab('${tab}')`});
for(const cadence of ['monthly','quarterly','annually'])pages.push({id:'scorecard-'+cadence,view:'scorecard',action:`window.switchScorecardCadence('${cadence}')`});
for(const mode of ['catalog','tree','matrix'])pages.push({id:'tags-'+mode,view:'topology',action:`window.setTopologySubMode('${mode}')`});
pages.push({id:'vision-traction',view:'vision',action:"window.switchVisionTab('traction')"});
pages.push({id:'meeting-runner',view:'meetings',action:'window.launchMeetingRunner(s.meetingId)'});
for(const orientation of ['vertical','horizontal'])pages.push({id:'split-'+orientation,view:'kanban',action:`window.openSplitViewMode('kanban','gantt','${orientation}')`});
(async()=>{
 const token=process.env.PMTOOL_TEST_TOKEN||JSON.parse(fs.readFileSync(process.env.PMTOOL_TEST_SESSION_FILE)).token;
 const state=JSON.parse(fs.readFileSync(path.join(DIR,'state.json')));
 const b=await puppeteer.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--no-sandbox']});
 const results=[];
 const report=fs.existsSync(path.join(DIR,'pages.json'))?JSON.parse(fs.readFileSync(path.join(DIR,'pages.json'))):[];
 try{const page=await b.newPage();let errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.evaluateOnNewDocument((token,ws)=>{localStorage.setItem('pmtool_session',token);localStorage.setItem('pmtool_active_workspace',ws);localStorage.setItem('pmtool_onboarding_dismissed_v1','true');document.cookie=`pmtool_session=${token};path=/`},token,state.wsId);
 const only=process.env.AUDIT_ONLY?.split(',');
 for(const width of (process.env.AUDIT_WIDTHS||'390,820,1440').split(',').map(Number)){
 await page.setViewport({width,height:width===390?844:900});
 for(const spec of pages.filter(p=>!only||only.includes(p.id))){errors=[];const r={id:spec.id,width,issues:[]};
 try{await page.goto(BASE,{waitUntil:'networkidle2'});await page.evaluate(v=>window.switchView(v),spec.view);await pause(250);
 if(spec.action)await page.evaluate(async(spec,s)=>await new Function('s','return '+spec.action)(s),spec,state);
 await pause(250);
 const data=await page.evaluate(spec=>{
 const panel=document.querySelector(spec.id.startsWith('split-')?'#split-viewport-wrapper':'#panel-'+spec.view);if(!panel?.checkVisibility())return{issues:['Page did not open']};
 const issues=[];if(document.documentElement.scrollWidth>innerWidth+1)issues.push('Document overflows horizontally');
 const controls=[...panel.querySelectorAll('button,input:not([type=hidden]),textarea,select')].filter(el=>el.checkVisibility()&&el.getBoundingClientRect().width>0&&el.getBoundingClientRect().height>0);
 const inaccessible=controls.filter(el=>{
 const r=el.getBoundingClientRect();if(r.left>=0&&r.right<=innerWidth)return false;
 for(let p=el.parentElement;p&&p!==panel;p=p.parentElement){const st=getComputedStyle(p);if(/auto|scroll/.test(st.overflowX)&&p.scrollWidth>p.clientWidth+1)return false;if(p.matches('.org-canvas-viewport,.canvas-view-panel,.gantt-timeline-area,.cal-week-grid,.gantt-timeline-body'))return false;}
 return true;}).map(el=>el.id||el.className).slice(0,12);
 if(inaccessible.length)issues.push('Unreachable controls: '+inaccessible.join(', '));
 const unnamed=controls.filter(el=>!el.labels?.length&&!el.getAttribute('aria-label')&&!el.getAttribute('aria-labelledby')&&!el.title&&!(el.tagName==='BUTTON'&&el.innerText.trim())).map(el=>el.id||el.className).slice(0,10);
 if(unnamed.length)issues.push('Unnamed controls: '+unnamed.join(', '));
 const bounds=panel.getBoundingClientRect();if(bounds.width<200||bounds.height<100)issues.push('Page is collapsed');
 return{issues,text:panel.innerText.length};},spec);
 Object.assign(r,data);r.issues.push(...errors.map(e=>'Browser error: '+e));
 await page.screenshot({path:path.join(DIR,`${width}-${spec.id}.png`)});
 }catch(e){r.issues.push(e.message)}
 results.push(r);const previous=report.findIndex(x=>x.id===r.id&&x.width===r.width);if(previous>=0)report[previous]=r;else report.push(r);
 fs.writeFileSync(path.join(DIR,'pages.json'),JSON.stringify(report,null,2));console.log(`${r.issues.length?'FAIL':'PASS'} ${width} ${r.id}: ${r.issues.join('; ')}`);
 }
 }
 }finally{await b.close()}
 const failed=results.filter(r=>r.issues.length).length;console.log(`${results.length-failed}/${results.length} pages passed; ${failed} need review.`);if(failed)process.exitCode=1;
})().catch(e=>{console.error(e);process.exitCode=1});
