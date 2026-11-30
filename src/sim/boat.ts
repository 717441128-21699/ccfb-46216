/**
 * 漕船船案生成与账册核算。
 *
 * 核算链条(以真实米重反推斛数,再按官定定额入账):
 *   本船实重 actualMass ÷ 每斛实重 perHu.mass = 量出的斛数
 *   账面米重 bookedMass = 斛数 × 该粮种官定每斛定额
 *   账实差额 discrepancy = 账面 − 实际
 *     负:账面短少(踢斛、尖量、小斛配合重手法等,仓役侵吞)
 *     正:账面浮多(松量、小斛轻量等,斛斛不足而虚增斛数)
 */
import {
  BOAT_TYPES,
  GRAIN_LIST,
  HUS,
  OFFICIAL_HU_VOLUME,
  toChineseNumber,
} from './constants.ts';
import { measureOneHu, officialRecheckMass } from './physics.ts';
import type { BoatCase, BoatParams, BoatType, FraudKind, GrainId, Verdict } from './types.ts';

/** 判定阈值:账实差占实重 1% 以内视为相符 */
const VERDICT_EPSILON = 0.01;

/** 可复现的轻量随机数生成器(mulberry32),便于测试与复盘 */
export class Rng {
  private state: number;

  constructor(seed: number) {
    this.state = seed >>> 0;
  }

  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  int(lo: number, hi: number): number {
    return lo + Math.floor(this.next() * (hi - lo + 1));
  }

  pick<T>(arr: readonly T[]): T {
    return arr[Math.floor(this.next() * arr.length)];
  }
}

interface ScenarioTemplate {
  fraud: FraudKind;
  build: (rng: Rng) => Omit<BoatParams, 'grain' | 'wet'>;
}

/**
 * 舞弊情景模板。参数范围刻意固定,保证每种手法的账实差都足够明显、
 * 且物理规律单调可验(测试用例另在 test/ 中锁定)。
 */
const SCENARIOS: ScenarioTemplate[] = [
  {
    // 合规:官斛、平量、不踢、正常倒米
    fraud: 'none',
    build: () => ({ huId: 'official', mode: 'flat', pour: 'normal', kicks: 0, dropHeight: 30 }),
  },
  {
    // 踢斛:震实增密,斛斛超重而斛数虚少
    fraud: 'kicks',
    build: (rng) => ({
      huId: 'official',
      mode: 'flat',
      pour: 'normal',
      kicks: rng.int(2, 6),
      dropHeight: 30,
    }),
  },
  {
    // 高抬松量:米松斛轻,斛数虚多
    fraud: 'highPour',
    build: (rng) => ({
      huId: 'official',
      mode: 'flat',
      pour: 'high',
      kicks: 0,
      dropHeight: rng.int(70, 110),
    }),
  },
  {
    // 尖量:斛口堆尖,尖上之米不入定额
    fraud: 'heaped',
    build: () => ({ huId: 'official', mode: 'heaped', pour: 'normal', kicks: 0, dropHeight: 30 }),
  },
  {
    // 私改小斛:容积仅四十四升,斛斛欠量
    fraud: 'smallHu',
    build: () => ({ huId: 'small', mode: 'flat', pour: 'normal', kicks: 0, dropHeight: 30 }),
  },
  {
    // 踢斛 + 尖量:密度与米尖两头占,侵吞最甚
    fraud: 'kicksHeaped',
    build: (rng) => ({
      huId: 'official',
      mode: 'heaped',
      pour: 'normal',
      kicks: rng.int(2, 5),
      dropHeight: 30,
    }),
  },
  {
    // 小斛 + 踢斛:小斛本欠量,踢实后可能反趋近定额,隐蔽性最强
    fraud: 'smallHuKicks',
    build: (rng) => ({
      huId: 'small',
      mode: 'flat',
      pour: 'normal',
      kicks: rng.int(3, 6),
      dropHeight: 30,
    }),
  },
];

/** 生成一船案卷;override 仅用于测试/演示,可强制指定作业参数与舞弊名目 */
export function generateBoatCase(
  seq: number,
  rng: Rng,
  override?: { params?: Partial<BoatParams>; fraud?: FraudKind },
): BoatCase {
  const boatType: BoatType = rng.pick(BOAT_TYPES);
  const grain = rng.pick(GRAIN_LIST).id as GrainId;
  const wet = rng.next() < 0.35;
  const scenario = rng.pick(SCENARIOS);
  const partial = scenario.build(rng);

  const params: BoatParams = { grain, wet, ...partial, ...override?.params };
  const fraud = override?.fraud ?? scenario.fraud;
  // 本船实际米重:船型区间内随机,取整到五十斤(25kg)一档
  const [lo, hi] = boatType.capacityRange;
  const actualMass = Math.round((lo + rng.next() * (hi - lo)) / 25) * 25;

  const perHu = measureOneHu(params);
  const quotaPerHu = officialRecheckMass(grain);

  // 按量斛实况反推账册斛数(满斛 + 零头)
  const fullHus = Math.floor(actualMass / perHu.mass);
  const remainderMass = actualMass - fullHus * perHu.mass;
  const remainderVolume = remainderMass / perHu.density;
  const remainderHus = remainderVolume / perHu.totalVolume;
  // 账册斛数显示保留两位;入账按未截断的精确斛数计算,避免大斛数下舍入放大
  const exactHus = fullHus + remainderHus;
  const countedHus = round2(exactHus);

  const bookedMass = round2(exactHus * quotaPerHu);
  const discrepancy = round2(bookedMass - actualMass);
  const discrepancyRatio = discrepancy / actualMass;

  return {
    boatNo: `通字第${toChineseNumber(seq)}号`,
    boatType,
    actualMass,
    params,
    fraud,
    perHu,
    fullHus,
    remainderVolume: round2(remainderVolume),
    remainderHus: round2(remainderHus),
    countedHus,
    quotaPerHu: round2(quotaPerHu),
    bookedMass,
    discrepancy,
    discrepancyRatio,
    recheckMass: round2(perHu.mass),
    perHuShortfall: round2(perHu.mass - quotaPerHu),
  };
}

/** 验粮结论:账面与实际是否相符,短少还是浮多 */
export function judgeCase(c: BoatCase): Verdict {
  if (Math.abs(c.discrepancyRatio) < VERDICT_EPSILON) return 'pass';
  return c.discrepancy < 0 ? 'underweight' : 'overweight';
}

/** 官斛与船上用斛的口径对比(验斛动作的依据) */
export function huDimensionEvidence(c: BoatCase): {
  usedVolume: number;
  officialVolume: number;
  volumeRatio: number;
  isSmall: boolean;
} {
  const used = HUS[c.params.huId];
  const usedVolume = used.nominalVolume;
  return {
    usedVolume,
    officialVolume: OFFICIAL_HU_VOLUME,
    volumeRatio: usedVolume / OFFICIAL_HU_VOLUME,
    isSmall: !used.official,
  };
}

function round2(x: number): number {
  return Math.round(x * 100) / 100;
}
