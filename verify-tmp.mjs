/**
 * Walks the paid path in a real browser: taster → free first challenge →
 * paywall refusal → subscribe → paid unlock → deliver → balance unchanged.
 */
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const BASE = 'http://localhost:3000';
const SHOTS = '/var/tmp/shots';
mkdirSync(SHOTS, { recursive: true });

const errors = [];
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });

page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));

const shot = async (name) => {
  await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
  console.log(`  · shot ${name}`);
};

const balance = async () => {
  const t = await page.locator('a[href="/wallet"]').first().innerText().catch(() => '');
  return t.replace(/\D+/g, '');
};

/* ------------------------------------------------------------------ landing */
console.log('\n1. landing');
await page.goto(BASE, { waitUntil: 'networkidle' });
console.log('   h1:', (await page.locator('h1').first().innerText()).replace(/\n/g, ' / '));
console.log('   price shown:', await page.locator('text=/١٩٩|199/').first().isVisible());
await shot('01-landing');

/* ------------------------------------------------------------------ pricing */
console.log('\n2. pricing');
await page.goto(`${BASE}/pricing`, { waitUntil: 'networkidle' });
const planTitles = await page.locator('main .title').allInnerTexts();
console.log('   plans:', planTitles.slice(0, 6).join(' | '));
await shot('02-pricing');

/* --------------------------------------------------------------- onboarding */
console.log('\n3. onboarding + taster');
await page.goto(`${BASE}/onboarding`, { waitUntil: 'networkidle' });
await page.waitForTimeout(900);

// Step 1: identity
await page.locator('input').first().fill('ماجد المتدرب');
await page.getByRole('button', { name: 'متابعة', exact: true }).click();
await page.waitForTimeout(700);

// Step 2: track
await page.locator('button').filter({ hasText: 'أسس التصميم' }).first().click();
await page.waitForTimeout(400);
await page.getByRole('button', { name: /^اخترتُ/ }).click();
await page.waitForTimeout(700);

// Step 3: account
await page.locator('input[type="email"]').first().fill('learner@test.sa');
await page.locator('input[type="password"]').first().fill('Testing12345!');
await page.getByRole('button', { name: 'إنشاء الحساب والبدء' }).click();
await page.waitForTimeout(2000);
await shot('03-shock');

// Answer the 60-second task.
const choice = page.locator('button').filter({ hasText: /زر|نداء|CTA|الزر/ }).first();
if (await choice.isVisible().catch(() => false)) {
  await choice.click();
} else {
  await page.keyboard.press('1');
}
await page.waitForTimeout(1600);
await shot('04-shock-result');
const pct = await page.locator('text=/%/').first().innerText().catch(() => 'n/a');
console.log('   percentile shown:', pct);
console.log('   no credit payout:', !(await page.locator('text=/أضيف إلى رصيدك/').isVisible().catch(() => false)));

/* ---------------------------------------------------------------- dashboard */
console.log('\n4. dashboard');
const done = page.getByRole('button', { name: /ابدأ المسار/ }).first();
if (await done.isVisible().catch(() => false)) await done.click();
await page.waitForTimeout(1500);
if (!page.url().includes('dashboard')) await page.goto(`${BASE}/dashboard`, { waitUntil: 'networkidle' });
await page.waitForTimeout(1200);
console.log('   balance at start:', await balance());
console.log('   track switcher:', await page.locator('text=المسارات').first().isVisible());
await shot('05-dashboard');

/* ------------------------------------------------------------ free unlock */
console.log('\n5. free first challenge');
const freeBtn = page.getByRole('button', { name: /افتحه مجانًا/ }).first();
console.log('   free CTA visible:', await freeBtn.isVisible().catch(() => false));
if (await freeBtn.isVisible().catch(() => false)) {
  await freeBtn.click();
  await page.waitForTimeout(700);
  await shot('06-unlock-modal-free');
  await page.getByRole('button', { name: /ابدأ الآن/ }).first().click();
  await page.waitForTimeout(1400);
}
console.log('   balance after free unlock:', await balance());
await shot('07-after-free');

/* --------------------------------------------------------------- paywall */
console.log('\n6. paywall on the next one');
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(1200);
const payBtn = page.getByRole('button', { name: /افتح التحدي/ }).first();
const hasPaywall = await payBtn.isVisible().catch(() => false);
console.log('   paid CTA visible:', hasPaywall);
if (hasPaywall) {
  console.log('   label:', await payBtn.innerText());
  await payBtn.click();
  await page.waitForTimeout(700);
  await shot('08-paywall');
  const buy = page.getByRole('button', { name: /اشترِ كريدت/ }).first();
  console.log('   routed to purchase:', await buy.isVisible().catch(() => false));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
}

/* ------------------------------------------------------------- subscribe */
console.log('\n7. subscribe (demo gateway)');
await page.goto(`${BASE}/pricing`, { waitUntil: 'networkidle' });
await page.waitForTimeout(900);
await page.getByRole('button', { name: /اشترك الآن/ }).first().click();
await page.waitForTimeout(2600);
console.log('   url after subscribe:', page.url().replace(BASE, ''));
await shot('09-wallet-after-subscribe');
const walletBalance = await page.locator('.num').first().innerText().catch(() => '?');
console.log('   wallet balance:', walletBalance);

/* ----------------------------------------------------------- paid unlock */
console.log('\n8. paid unlock');
await page.goto(`${BASE}/dashboard`, { waitUntil: 'networkidle' });
await page.waitForTimeout(1300);
const before = await balance();
const pay2 = page.getByRole('button', { name: /افتح التحدي/ }).first();
if (await pay2.isVisible().catch(() => false)) {
  await pay2.click();
  await page.waitForTimeout(700);
  const confirm = page.getByRole('button', { name: /اخصم/ }).first();
  if (await confirm.isVisible().catch(() => false)) await confirm.click();
  await page.waitForTimeout(1600);
}
const after = await balance();
console.log(`   balance ${before} -> ${after}`);
await shot('10-after-paid-unlock');

/* ------------------------------------------------------------- workspace */
console.log('\n9. workspace + tutorial gate');
const openBrief = page.getByRole('link', { name: /افتح البريف/ }).first();
if (await openBrief.isVisible().catch(() => false)) {
  await openBrief.click();
  await page.waitForTimeout(1800);
  console.log('   on task page:', page.url().includes('/task/'));
  console.log('   hint locked until attempt:', await page.locator('text=/جرّب أولًا/').isVisible().catch(() => false));
  await shot('11-workspace');
}

/* ---------------------------------------------------------------- profile */
console.log('\n10. profile via the avatar');
await page.goto(`${BASE}/dashboard`, { waitUntil: 'networkidle' });
await page.waitForTimeout(1000);
await page.locator('a[href="/profile"]').first().click();
await page.waitForTimeout(1500);
console.log('   url:', page.url().replace(BASE, ''));
console.log('   name field:', await page.locator('input').first().inputValue().catch(() => '?'));
await shot('12-profile');

/* ----------------------------------------------------------------- wallet */
console.log('\n11. wallet ledger');
await page.goto(`${BASE}/wallet`, { waitUntil: 'networkidle' });
await page.waitForTimeout(1200);
const rows = await page.locator('li').filter({ hasText: /كريدت|اشتراك|فتح/ }).allInnerTexts();
console.log('   ledger rows:', rows.length);
await shot('13-wallet');

/* ------------------------------------------------------------------ admin */
console.log('\n12. admin dashboard');
await page.goto(`${BASE}/admin`, { waitUntil: 'networkidle' });
await page.waitForTimeout(1500);
console.log('   heading:', await page.locator('h1').first().innerText().catch(() => '?'));
await shot('14-admin');
await page.goto(`${BASE}/admin/curriculum`, { waitUntil: 'networkidle' });
await page.waitForTimeout(1500);
await shot('15-admin-curriculum');

/* ------------------------------------------------------------------ light */
console.log('\n13. light theme + mobile');
await page.goto(`${BASE}/pricing`, { waitUntil: 'networkidle' });
await page.waitForTimeout(800);
await page.locator('button[aria-label*="المظهر"], button[aria-label*="الوضع"]').first().click().catch(() => {});
await page.waitForTimeout(700);
await shot('16-pricing-light');

await page.setViewportSize({ width: 390, height: 844 });
await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
await page.waitForTimeout(800);
await shot('17-landing-mobile');

/* ----------------------------------------------------------------- report */
console.log('\n--- console errors ---');
const real = errors.filter((e) => !/favicon|manifest|sw\.js|Download the React/i.test(e));
console.log(real.length === 0 ? 'none' : real.slice(0, 8).join('\n'));

await browser.close();
