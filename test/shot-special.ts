/**
 * 定点截图:经 ?scenario= 钩子强制情景,验证尖量米尖(干/潮锥高)与踢斛画面。
 */
import { chromium } from 'playwright-core';

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const BASE = process.env.SMOKE_URL ?? 'http://127.0.0.1:5176/';
const browser = await chromium.launch({ executablePath: EDGE, headless: true });
const errors: string[] = [];

async function shoot(scenario: string, file: string, waitMs = 3000): Promise<void> {
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  page.on('pageerror', (e) => errors.push(`${scenario}: ${e.message}`));
  await page.goto(`${BASE}?scenario=${scenario}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(600);
  await page.getByRole('button', { name: '前往量斛验粮' }).click();
  await page.waitForTimeout(waitMs);
  await page.screenshot({ path: file });
  await page.close();
}

// 踢斛景在震动进行中(约 1.5s)抓取,保留震波
await shoot('heaped-dry', 'test/shots/10-heaped-dry.png');
await shoot('heaped-wet', 'test/shots/11-heaped-wet.png');
await shoot('kicks', 'test/shots/12-kicks.png', 3100);
await shoot('small', 'test/shots/13-small-hu.png');

if (errors.length) {
  console.error('页面错误:\n' + errors.join('\n'));
  process.exit(1);
}
console.log('SHOTS OK —— 尖量(干/潮)、踢斛、小斛四景已截取。');
await browser.close();
