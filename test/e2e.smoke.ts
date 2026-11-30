/**
 * 浏览器冒烟测试:用系统 Edge(playwright-core,不下载浏览器)
 * 验证三页渲染、控制台无报错、完整一轮判结流程可走通。
 * 运行:先启动 vite dev,再 node --experimental-strip-types test/e2e.smoke.ts
 */
import { chromium } from 'playwright-core';

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const URL = process.env.SMOKE_URL ?? 'http://127.0.0.1:5173/';

const errors: string[] = [];
const browser = await chromium.launch({ executablePath: EDGE, headless: true });
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
page.on('console', (m) => {
  if (m.type() === 'error' && !m.text().includes('favicon')) errors.push(`console.error: ${m.text()}`);
});
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));

await page.goto(URL, { waitUntil: 'networkidle' });
await page.waitForTimeout(1200);

// 码头页
const dockH2 = await page.locator('.scene-panel h2').textContent();
assert(dockH2?.includes('码头'), `码头页标题异常: ${dockH2}`);
await page.screenshot({ path: 'test/shots/01-dock.png' });

// 进量斛页
await page.getByRole('button', { name: '前往量斛验粮' }).click();
await page.waitForTimeout(2600); // 等倒米/踢斛/刮板动画走完
const measureH2 = await page.locator('.scene-panel h2').textContent();
assert(measureH2?.includes('量斛'), `量斛页标题异常: ${measureH2}`);
await page.screenshot({ path: 'test/shots/02-measure.png' });

// 三项查验
await page.getByRole('button', { name: '抽一斛复称' }).click();
await page.getByRole('button', { name: '验看斛尺' }).click();
await page.getByRole('button', { name: '审视米尖' }).click();
await page.waitForTimeout(300);
await page.screenshot({ path: 'test/shots/03-measure-evidence.png' });

// 进账册页
await page.getByRole('button', { name: '前往仓廒账册判结' }).click();
await page.waitForTimeout(400);
const ledgerH2 = await page.locator('.scene-panel h2').first().textContent();
assert(ledgerH2?.includes('账册'), `账册页标题异常: ${ledgerH2}`);
await page.screenshot({ path: 'test/shots/04-ledger.png' });

// 判结:点「账面短少,有弊」
await page.getByRole('button', { name: /账面短少/ }).click();
await page.waitForTimeout(400);
const judged = await page.locator('.scene-panel h3.good, .scene-panel h3.bad').first().textContent();
assert(judged?.includes('判'), `判结结果未出现: ${judged}`);
await page.screenshot({ path: 'test/shots/05-judged.png' });

// 循环处理余下 7 船:判结后翻页到新船码头 → 量斛 → 账册判结
const choices = [/斛数相符/, /账面短少/, /斛数浮多/];
let guard = 0;
while (guard < 10) {
  // 上一船判结后,先翻到下一船的码头页(末船则是终幕)
  if (await page.getByRole('button', { name: '看总考成' }).count()) break;
  await page.getByRole('button', { name: '下一船靠岸' }).click();
  await page.waitForTimeout(300);

  const goMeasure = page.getByRole('button', { name: '前往量斛验粮' });
  if (!(await goMeasure.count())) {
    await page.screenshot({ path: 'test/shots/debug-dock.png', fullPage: true });
    const dump = await page.locator('.scene-panel').innerText().catch(() => '(无面板)');
    throw new Error(`第 ${guard + 2} 船码头页找不到入口按钮,面板:\n${dump}`);
  }
  await goMeasure.click();
  await page.waitForTimeout(2200);
  await page.getByRole('button', { name: '前往仓廒账册判结' }).click();
  await page.waitForTimeout(300);
  const verdictBtn = page.getByRole('button', { name: choices[guard % 3] });
  if (!(await verdictBtn.count())) {
    await page.screenshot({ path: 'test/shots/debug-stuck.png', fullPage: true });
    const dump = await page.locator('.scene-panel').innerText();
    throw new Error(`第 ${guard + 2} 船找不到判结按钮,面板内容:\n${dump}`);
  }
  await verdictBtn.click();
  await page.waitForTimeout(200);
  guard++;
}
const finishBtn = page.getByRole('button', { name: '看总考成' });
if (await finishBtn.count()) {
  await finishBtn.click();
  await page.waitForTimeout(400);
  const finalTitle = await page.locator('.scene-panel h2').textContent();
  assert(finalTitle?.includes('巡验收官'), `终幕异常: ${finalTitle}`);
  await page.screenshot({ path: 'test/shots/06-finish.png' });
} else {
  throw new Error('未出现「看总考成」终幕按钮');
}

assert(errors.length === 0, `浏览器控制台报错:\n${errors.join('\n')}`);
console.log('SMOKE OK —— 三页渲染、八项查验、判结与终幕流程通过,控制台无错误。');
await browser.close();

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) {
    console.error('ASSERT FAIL:', msg);
    process.exit(1);
  }
}
