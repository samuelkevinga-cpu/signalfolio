// Crawls every tab, drawer and modal of a running server (BASE) in USD and privacy
// mode and writes each rendered English template to strings.json.
// Requires: npm i -D playwright && npx playwright install chromium
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';

const BASE = process.env.BASE || 'http://localhost:3000';
const all = new Set();
const errors = [];

async function runMode(browser, mode) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${mode}: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${mode} console: ${m.text()}`); });
  const email = `extract-${mode}-${Date.now()}@example.com`;
  const r = await page.request.post(`${BASE}/api/signup`, { data: { email, password: 'password123', language: 'en' } });
  if (!r.ok()) throw new Error('signup failed');
  await page.request.post(`${BASE}/api/settings/portfolio`, {
    data: { mode, holdings: [
      { ticker: 'MSFT', name: 'Microsoft Corp.', value: 11821.25, targetPct: 20 },
      { ticker: 'BRK.B', name: 'Berkshire Hathaway', value: 7237.5, targetPct: 18 },
      { ticker: 'GOOGL', name: 'Alphabet Inc.', value: 6755, targetPct: 17 },
      { ticker: 'V', name: 'Visa Inc.', value: 8202.5, targetPct: 17 },
      { ticker: 'COST', name: 'Costco Wholesale', value: 8685, targetPct: 17 },
      { ticker: 'NKE', name: 'Nike, Inc.', value: 5548.75, targetPct: 11 },
    ] },
  });
  await page.goto(`${BASE}/app`);
  await page.waitForSelector('#sf-boot-overlay', { state: 'detached', timeout: 20000 });
  await page.evaluate(async () => { window.SFI18N.collecting = true; await window.SFI18N.init('en', { privacy: window.SF.mode === 'percent' }); });

  const steps = [
    "setConcentrationTab('geo')", "setConcentrationTab('macro')", "setConcentrationTab('sector')",
    "setEarningsCardMode('checks')", "setEarningsCardMode('upcoming')",
    "setNewsFilter('Fundamental Signal')", "setNewsFilter('Drama / Noise')", "setNewsFilter('MSFT')", "setNewsFilter('All')",
    "toggleEditTargets()", "toggleEditTargets()",
    "openDeployCashDrawer()", "setDcaStrategy('proportional')", "setDcaStrategy('buy-zones')", "closeDrawer()",
    "openSoftRebalanceDrawer()", "closeDrawer()",
    ...['MSFT', 'BRK.B', 'GOOGL', 'V', 'COST', 'NKE'].flatMap((t) => [`openHoldingDetailDrawer('${t}')`, 'closeDrawer()', `openPostEarningsDrawer('${t}')`, 'closeDrawer()']),
    "switchTab('performance')",
    ...['1M', '6M', 'YTD', '1Y', 'ALL'].map((tf) => `setPerfTimeframe('${tf}')`),
    "setPerfViewMode('dollar')", "setPerfViewMode('benchmark')", "toggleNewDecisionForm()",
    "switchTab('risk-radar')",
    "document.querySelectorAll('#view-risk-radar button').forEach(b => { if (/filter/i.test(b.getAttribute('onclick')||'')) b.click(); })",
    "startEditThesis('MSFT')", "cancelEditThesis()",
    "switchTab('opportunities')",
    "state.opportunities.forEach(o => { openOpportunityDrawer(o.ticker); closeDrawer(); })",
    "document.querySelectorAll('#view-opportunities button').forEach(b => { if (/setOppFilter/.test(b.getAttribute('onclick')||'')) b.click(); })",
    "setOppFilter('All')",
    "switchTab('alerts')",
    "state.alertRules.forEach(r => toggleAlertRule(r.id))", "state.alertRules.forEach(r => toggleAlertRule(r.id))",
    "typeof sendTestDigestToast === 'function' && sendTestDigestToast()",
    "switchTab('dashboard')",
    "openAddPositionModal()", "document.getElementById('add-modal-backdrop').classList.add('hidden')",
    "updateDcaAmount(1200)", "openDeployCashDrawer()", "executeDcaDeployment()",
    "openSoftRebalanceDrawer()", "activateSoftRebalancePlan('MSFT', 5)",
    "toggleEarningsBell(state.upcomingEarnings[0].id)", "toggleEarningsBell(state.upcomingEarnings[0].id)",
    "openOpportunityDrawer(state.opportunities[0].ticker)", "addOpportunityToPortfolio(state.opportunities[0].ticker)",
    "openHoldingDetailDrawer(state.holdings.at(-1).ticker)", "removeHolding(state.holdings.at(-1).ticker)",
  ];
  for (const step of steps) {
    try {
      await page.evaluate(step);
    } catch (e) {
      errors.push(`${mode} step ${step}: ${e.message.split('\n')[0]}`);
    }
    await page.waitForTimeout(60);
  }
  await page.evaluate("switchTab('performance')");
  const box = await page.locator('#performance-svg').boundingBox();
  if (box) for (let i = 1; i < 10; i++) { await page.mouse.move(box.x + (box.width * i) / 10, box.y + box.height / 2); await page.waitForTimeout(40); }
  await page.waitForTimeout(500);
  const found = await page.evaluate(() => [...window.SFI18N.collected]);
  found.forEach((s) => all.add(s));
  await ctx.close();
}

const browser = await chromium.launch();
await runMode(browser, 'usd');
await runMode(browser, 'percent');
await browser.close();
writeFileSync(process.argv[2] || 'strings.json', JSON.stringify([...all].sort(), null, 1));
console.log('strings', all.size);
console.log('errors', errors.length, errors.slice(0, 20).join('\n'));
