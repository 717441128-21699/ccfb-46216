/**
 * 量米物理与验粮规则测试。
 * 运行:npm test( Node 内置 test runner + 类型擦除,无需编译)
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  GRAINS,
  HUS,
  OFFICIAL_HU_VOLUME,
} from '../src/sim/constants.ts';
import { generateBoatCase, huDimensionEvidence, judgeCase, Rng } from '../src/sim/boat.ts';
import {
  compactionFraction,
  coneHeightCm,
  huBodyVolumeLiters,
  measureOneHu,
  officialRecheckMass,
  settledDensity,
} from '../src/sim/physics.ts';
import type { BoatParams } from '../src/sim/types.ts';

const baseParams = (over: Partial<BoatParams> = {}): BoatParams => ({
  grain: 'whiteRice',
  wet: false,
  huId: 'official',
  mode: 'flat',
  pour: 'normal',
  kicks: 0,
  dropHeight: 30,
  ...over,
});

describe('斛几何', () => {
  it('官斛圆台几何容积贴近标称五十升', () => {
    const v = huBodyVolumeLiters(HUS.official);
    assert.ok(Math.abs(v - OFFICIAL_HU_VOLUME) < 0.5, `官斛容积 ${v.toFixed(2)}L 偏离 50L 过大`);
  });

  it('私斛容积约四十四升且明显小于官斛', () => {
    const v = huBodyVolumeLiters(HUS.small);
    assert.ok(Math.abs(v - 44) < 0.5, `私斛容积 ${v.toFixed(2)}L`);
    assert.ok(v < huBodyVolumeLiters(HUS.official));
  });
});

describe('休止角与米尖', () => {
  it('尖量米尖锥高随休止角增大而增大', () => {
    const dry = coneHeightCm(HUS.official, GRAINS.whiteRice.angleDry);
    const wet = coneHeightCm(HUS.official, GRAINS.whiteRice.angleWet);
    assert.ok(wet > dry, `受潮锥高 ${wet} 应大于干米锥高 ${dry}`);
  });

  it('受潮米的米尖体积大于干米(同斛同粮种)', () => {
    const dry = measureOneHu(baseParams({ mode: 'heaped', wet: false }));
    const wet = measureOneHu(baseParams({ mode: 'heaped', wet: true }));
    assert.ok(wet.coneVolume > dry.coneVolume);
    assert.ok(wet.totalVolume > dry.totalVolume);
  });

  it('五种粮的受潮休止角都大于干休止角', () => {
    for (const g of Object.values(GRAINS)) {
      assert.ok(g.angleWet > g.angleDry, `${g.name} 受潮休止角应更大`);
    }
  });

  it('平量时刮板刮过,斛口以上不留米(圆锥体积恒为零)', () => {
    const r = measureOneHu(baseParams({ mode: 'flat', wet: true, kicks: 5 }));
    assert.equal(r.coneVolume, 0);
    assert.equal(r.coneHeight, 0);
  });
});

describe('踢斛压实', () => {
  it('踢过的斛比没踢的重,且脚数越多越重', () => {
    const zero = measureOneHu(baseParams({ kicks: 0 })).mass;
    const three = measureOneHu(baseParams({ kicks: 3 })).mass;
    const six = measureOneHu(baseParams({ kicks: 6 })).mass;
    assert.ok(three > zero);
    assert.ok(six > three);
  });

  it('踢斛增重有渐近线,不会无限加重', () => {
    const m6 = measureOneHu(baseParams({ kicks: 6 })).mass;
    const m20 = measureOneHu(baseParams({ kicks: 20 })).mass;
    const m100 = measureOneHu(baseParams({ kicks: 100 })).mass;
    assert.ok(m20 > m6);
    // 20 脚到 100 脚的增重不足 6 脚到 20 脚增重的一半
    const earlyGain = m20 - m6;
    const lateGain = m100 - m20;
    assert.ok(lateGain < earlyGain * 0.5);
    // 密度永远不超过紧实极限
    const { density } = settledDensity('whiteRice', 'normal', 999, 30);
    assert.ok(density <= GRAINS.whiteRice.maxDensityDry + 1e-9);
  });

  it('高抬松量密度低于松散基准,斛更轻;且踢斛收效被封死', () => {
    const loose = settledDensity('whiteRice', 'normal', 0, 30).density;
    const high = settledDensity('whiteRice', 'high', 0, 100).density;
    assert.ok(high < loose, '松量密度应低于松散基准');
    const highKicked = settledDensity('whiteRice', 'high', 6, 100).density;
    const normalKicked = settledDensity('whiteRice', 'normal', 6, 30).density;
    assert.ok(highKicked < normalKicked, '松量斛再踢也比正常踢斛轻');
  });

  it('压实分数有界', () => {
    for (let n = 0; n <= 50; n++) {
      const c = compactionFraction('normal', n, 30);
      assert.ok(c >= 0 && c <= 1);
    }
  });
});

describe('平量与尖量的斛数', () => {
  it('同一船粮尖量斛数更少', () => {
    const rng = new Rng(20260101);
    for (let i = 0; i < 20; i++) {
      const c = generateBoatCase(i + 1, rng);
      const flat = measureOneHu({ ...c.params, mode: 'flat' });
      const heaped = measureOneHu({ ...c.params, mode: 'heaped' });
      const flatHus = c.actualMass / flat.mass;
      const heapedHus = c.actualMass / heaped.mass;
      assert.ok(heapedHus < flatHus, `第${i + 1}船尖量斛数应更少`);
      assert.ok(heaped.mass > flat.mass);
    }
  });
});

describe('舞弊账实差与复称', () => {
  it('合规船账实相符(差额 1% 以内)', () => {
    const rng = new Rng(42);
    let checked = 0;
    for (let i = 0; i < 200 && checked < 10; i++) {
      const c = generateBoatCase(i + 1, rng);
      if (c.fraud !== 'none') continue;
      assert.equal(judgeCase(c), 'pass', `${c.boatNo} 合规船不应有差额: ${c.discrepancy}`);
      assert.ok(Math.abs(c.perHuShortfall) < 0.01, '合规一斛实重应等于官定定额');
      checked++;
    }
    assert.ok(checked >= 5, '随机种子下应至少生成 5 条合规船');
  });

  it('踢斛船账面短少,抽一斛复称即见超重差额', () => {
    const rng = new Rng(7);
    let checked = 0;
    for (let i = 0; i < 300 && checked < 10; i++) {
      const c = generateBoatCase(i + 1, rng);
      if (c.fraud !== 'kicks') continue;
      assert.equal(judgeCase(c), 'underweight');
      assert.ok(c.discrepancy < 0, '踢斛账面应短少');
      assert.ok(c.recheckMass > c.quotaPerHu, '复称一斛应超重');
      assert.ok(c.perHuShortfall > 0);
      checked++;
    }
    assert.ok(checked >= 5);
  });

  it('尖量船(含受潮)账面短少,米尖体积越大短少越多', () => {
    const rng = new Rng(99);
    let checked = 0;
    for (let i = 0; i < 300 && checked < 10; i++) {
      const c = generateBoatCase(i + 1, rng);
      if (c.fraud !== 'heaped') continue;
      assert.equal(judgeCase(c), 'underweight');
      assert.ok(c.perHu.coneVolume > 0);
      checked++;
    }
    assert.ok(checked >= 5);

    // 同船受潮比干米短少更重
    const dry = measureOneHu(baseParams({ mode: 'heaped', wet: false }));
    const wet = measureOneHu(baseParams({ mode: 'heaped', wet: true }));
    assert.ok(wet.mass > dry.mass);
  });

  it('高抬松量船账面浮多,复称一斛偏轻', () => {
    const rng = new Rng(13);
    let checked = 0;
    for (let i = 0; i < 300 && checked < 10; i++) {
      const c = generateBoatCase(i + 1, rng);
      if (c.fraud !== 'highPour') continue;
      assert.equal(judgeCase(c), 'overweight');
      assert.ok(c.discrepancy > 0);
      assert.ok(c.recheckMass < c.quotaPerHu);
      checked++;
    }
    assert.ok(checked >= 5);
  });

  it('私斛可由验尺比对识破,容积约为官斛八成八', () => {
    const rng = new Rng(21);
    let checked = 0;
    for (let i = 0; i < 400 && checked < 5; i++) {
      const c = generateBoatCase(i + 1, rng);
      if (!c.params.huId.includes('small')) continue;
      const ev = huDimensionEvidence(c);
      assert.ok(ev.isSmall);
      assert.ok(Math.abs(ev.volumeRatio - 0.88) < 0.01);
      checked++;
    }
    assert.ok(checked >= 5);
  });

  it('全情景批量回归:每船账面恒等式成立且差额可由复称/验尺解释', () => {
    const rng = new Rng(112358);
    const seen = new Set<string>();
    for (let i = 0; i < 500; i++) {
      const c = generateBoatCase(i + 1, rng);
      seen.add(c.fraud);
      // 账面 = 精确斛数 × 定额;显示斛数仅保留两位,误差不超过半斛定额
      assert.ok(Math.abs(c.bookedMass - c.countedHus * c.quotaPerHu) < c.quotaPerHu * 0.5);
      // 实际米重 = 满斛重 + 零头重
      const rebuilt = c.fullHus * c.perHu.mass + c.remainderVolume * c.perHu.density;
      assert.ok(Math.abs(rebuilt - c.actualMass) < 1, `质量守恒失败: ${rebuilt} vs ${c.actualMass}`);
      assert.ok(c.countedHus > 0 && c.bookedMass > 0);
    }
    assert.deepEqual([...seen].sort(), [
      'heaped',
      'highPour',
      'kicks',
      'kicksHeaped',
      'none',
      'smallHu',
      'smallHuKicks',
    ].sort());
  });

  it('官定复称基准:零踢平量官斛一斛恰为该粮定额', () => {
    for (const g of Object.values(GRAINS)) {
      const m = officialRecheckMass(g.id);
      const expect = huBodyVolumeLiters(HUS.official) * g.looseDensityDry;
      assert.ok(Math.abs(m - expect) < 1e-9);
      assert.ok(m > 0);
    }
  });
});
