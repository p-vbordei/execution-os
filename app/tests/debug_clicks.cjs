const puppeteer = require('puppeteer-core');
(async () => {
  const browser = await puppeteer.launch({
    executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });
  const page = await browser.newPage();
  page.on('console', msg => console.log('LOG:', msg.text()));
  page.on('pageerror', err => console.error('PAGE_ERR:', err));
  await page.goto('http://localhost:8787/', { waitUntil: 'networkidle0' });

  console.log('Testing filter pills click...');
  const pills = await page.$$('#panel-kanban .filter-pill-btn');
  console.log('Found filter pills:', pills.length);
  for (let i = 0; i < pills.length; i++) {
    const text = await page.evaluate(el => el.innerText, pills[i]);
    console.log('Clicking pill', i, text);
    await pills[i].click();
  }

  console.log('Testing create task modal...');
  await page.click('#panel-kanban .view-sub-header .btn-primary');
  await page.type('#new-task-title-input', 'Test 123');
  await page.click('#create-task-modal-overlay .btn-primary');
  await new Promise(r => setTimeout(r, 500));

  const modalActive = await page.evaluate(() => document.getElementById('create-task-modal-overlay')?.classList.contains('active'));
  console.log('Modal active after submit?', modalActive);

  console.log('Testing task drawer...');
  const taskCard = await page.$('.task-card, .list-task-row');
  console.log('Found task card?', !!taskCard);
  if (taskCard) {
    await taskCard.click();
    await new Promise(r => setTimeout(r, 300));
    const drawerActive = await page.evaluate(() => document.getElementById('task-drawer-overlay')?.classList.contains('active'));
    console.log('Drawer active after click?', drawerActive);
    
    // Save drawer
    await page.click('#task-drawer-overlay .btn-primary');
    await new Promise(r => setTimeout(r, 500));
    const drawerActiveAfterSave = await page.evaluate(() => document.getElementById('task-drawer-overlay')?.classList.contains('active'));
    console.log('Drawer active after save?', drawerActiveAfterSave);
  }

  await browser.close();
})();
