/**
 * 量米物理模型 —— 全部为确定性公式,不含随机黑箱。
 *
 * 模型链条:
 *   倒米手法 + 踢斛次数 + 落高
 *     → 压实分数 compaction(0~1,单调有界)
 *     → 实际堆积密度 density(夹在松散密度与紧实极限之间)
 *   斛几何(圆台) + 量法(平/尖) + 休止角
 *     → 斛身体积 + 米尖圆锥体积
 *   体积 × 密度 → 每斛实重
 */
import {
  DROP_HEIGHT_REF,
  FLUFF_FRACTION,
  GRAINS,
  HIGH_POUR_KICK_CAP,
  HUS,
  KICK_MAX_FRACTION,
  KICK_TAU,
} from './constants.ts';
import type { BoatParams, HuResult, HuSpec, MeasureMode, PourStyle } from './types.ts';

const CM3_PER_LITER = 1000;

/** 圆台(截圆锥)体积,单位 cm³:V = πh(R² + Rr + r²)/3 */
export function frustumVolumeCm3(topDiameter: number, bottomDiameter: number, height: number): number {
  const R = topDiameter / 2;
  const r = bottomDiameter / 2;
  return (Math.PI * height * (R * R + R * r + r * r)) / 3;
}

/** 圆锥体积,单位 cm³ */
export function coneVolumeCm3(baseDiameter: number, coneHeight: number): number {
  const R = baseDiameter / 2;
  return (Math.PI * coneHeight * R * R) / 3;
}

/** 斛身几何容积 L(圆台) */
export function huBodyVolumeLiters(hu: HuSpec): number {
  return frustumVolumeCm3(hu.topDiameter, hu.bottomDiameter, hu.height) / CM3_PER_LITER;
}

/**
 * 尖量米尖锥高 cm。
 * 米在斛口堆成圆锥,锥坡角等于该米当前的休止角:
 *   tan(θ) = 锥高 / 斛口半径  ⇒  h = R · tan θ
 * 休止角越大(受潮米)锥越高,米尖体积随休止角单调增大。
 */
export function coneHeightCm(hu: HuSpec, angleDeg: number): number {
  return (hu.topDiameter / 2) * Math.tan((angleDeg * Math.PI) / 180);
}

/**
 * 压实分数 c:−FLUFF/… ~ +KICK_MAX…
 *
 * 正常倒米:踢 n 脚的增密贡献 1 − e^(−n/τ),乘上限系数,
 *   脚数越多越实,但以松散密度的 +15%×95% 为渐近线,绝不无限加重。
 * 高抬松量:落高越高米粒铺得越松,密度可低于松散基准(最多 −10%);
 *   且踢斛收效被封顶(HIGH_POUR_KICK_CAP),松量的斛再踢也难实。
 */
export function compactionFraction(pour: PourStyle, kicks: number, dropHeight: number): number {
  const kickGain = KICK_MAX_FRACTION * (1 - Math.exp(-kicks / KICK_TAU));

  if (pour === 'normal') {
    return clamp(kickGain, -1, 1);
  }

  const fluff = FLUFF_FRACTION * Math.min(1, dropHeight / DROP_HEIGHT_REF);
  const cappedKick = Math.min(kickGain, HIGH_POUR_KICK_CAP);
  // 松量负值与踢斛正值线性叠加,蓬松占主导
  return clamp(cappedKick - fluff, -1, 1);
}

/**
 * 实际堆积密度 kg/L。
 * 以松散密度为基准:踢斛按紧实区间(max − loose)增密,
 * 松量按松散密度本身的比例下浮,故密度可低于松散基准。
 */
export function settledDensity(
  grainId: string,
  pour: PourStyle,
  kicks: number,
  dropHeight: number,
): { density: number; compaction: number } {
  const grain = GRAINS[grainId];
  const c = compactionFraction(pour, kicks, dropHeight);
  let density: number;
  if (c >= 0) {
    density = grain.looseDensityDry + (grain.maxDensityDry - grain.looseDensityDry) * c;
  } else {
    density = grain.looseDensityDry * (1 + c);
  }
  return { density, compaction: c };
}

/** 当前粮情下的休止角(度),受潮米休止角更大 */
export function angleOfRepose(grainId: string, wet: boolean): number {
  const grain = GRAINS[grainId];
  return wet ? grain.angleWet : grain.angleDry;
}

/**
 * 计算一斛米的完整结果。
 * 受潮与否取 params.wet;量法可临时覆盖(用于平/尖量对比测算)。
 */
export function measureOneHu(params: BoatParams, mode: MeasureMode = params.mode): HuResult {
  const hu = HUS[params.huId];
  const bodyVolume = huBodyVolumeLiters(hu);

  const { density, compaction } = settledDensity(
    params.grain,
    params.pour,
    params.kicks,
    params.dropHeight,
  );

  let coneVolume = 0;
  let coneHeight = 0;
  if (mode === 'heaped') {
    const angle = angleOfRepose(params.grain, params.wet);
    coneHeight = coneHeightCm(hu, angle);
    coneVolume = coneVolumeCm3(hu.topDiameter, coneHeight) / CM3_PER_LITER;
  }
  // 平量:刮板沿斛口刮平,斛口以上不留一粒米,coneVolume 恒为 0

  const totalVolume = bodyVolume + coneVolume;
  const mass = totalVolume * density;

  return {
    bodyVolume,
    coneVolume,
    totalVolume,
    mass,
    density,
    compaction,
    coneHeight,
  };
}

/** 用官斛、平量、干米标准松散密度复称一斛的「定额基准实重」kg */
export function officialRecheckMass(grainId: string): number {
  const hu = HUS.official;
  const bodyVolume = huBodyVolumeLiters(hu);
  const { density } = settledDensity(grainId, 'normal', 0, 0);
  return bodyVolume * density;
}

export function clamp(x: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, x));
}
