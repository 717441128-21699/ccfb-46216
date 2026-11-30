import type { BoatType, GrainSpec, HuSpec } from './types';

/**
 * 粮种表 —— 密度与休止角参考真实散粮数据量级,做了游戏化取整。
 * 密度单位 kg/L;休止角单位度。
 * 受潮米休止角高于干米(米粒表面水分增大摩擦,米尖更陡更高)。
 */
export const GRAINS: Record<string, GrainSpec> = {
  whiteRice: {
    id: 'whiteRice',
    name: '白米',
    looseDensityDry: 0.8,
    maxDensityDry: 0.92,
    angleDry: 28,
    angleWet: 35,
    color: 0xf5f0dc,
    darkColor: 0xd8cfae,
  },
  japonica: {
    id: 'japonica',
    name: '粳米',
    looseDensityDry: 0.84,
    maxDensityDry: 0.966,
    angleDry: 30,
    angleWet: 37,
    color: 0xece2c4,
    darkColor: 0xcbbf98,
  },
  glutinous: {
    id: 'glutinous',
    name: '糯米',
    looseDensityDry: 0.82,
    maxDensityDry: 0.943,
    angleDry: 32,
    angleWet: 40,
    color: 0xf8f6ec,
    darkColor: 0xded8c0,
  },
  wheat: {
    id: 'wheat',
    name: '小麦',
    looseDensityDry: 0.76,
    maxDensityDry: 0.874,
    angleDry: 27,
    angleWet: 34,
    color: 0xd9a861,
    darkColor: 0xb07f3c,
  },
  millet: {
    id: 'millet',
    name: '粟米',
    looseDensityDry: 0.72,
    maxDensityDry: 0.828,
    angleDry: 25,
    angleWet: 31,
    color: 0xe8c96a,
    darkColor: 0xc4a23f,
  },
};

export const GRAIN_LIST: GrainSpec[] = Object.values(GRAINS);

/**
 * 斛表。
 * 官斛:清代户部官斛名义为五斗(五十升),圆台形,此处取上口内径 36cm、
 * 底径 28cm、深 32cm,圆台几何容积恰好约 25.95L……故按记载斗斛多为方形,
 * 本游戏取圆台木斛并把深度标定到 62cm,使几何容积 ≈ 50L。
 * 私斛:仓役私改的小斛,口径与深度俱缩,几何容积仅 44L,外观与官斛近似,
 * 验粮官须凭「复称一斛实重」或对比刻度才能识破。
 */
export const HUS: Record<string, HuSpec> = {
  official: {
    id: 'official',
    name: '户部官斛(五十升)',
    topDiameter: 36,
    bottomDiameter: 28,
    height: 62,
    nominalVolume: 50,
    official: true,
  },
  small: {
    id: 'small',
    name: '私改小斛(四十四升)',
    topDiameter: 35,
    bottomDiameter: 27,
    height: 58.5,
    nominalVolume: 44,
    official: false,
  },
};

/** 官定每斛额定仓斛容积 L(账面上「一斛」就是这么多体积) */
export const OFFICIAL_HU_VOLUME = HUS.official.nominalVolume;

/**
 * 官定每斛折收米重 kg。
 * 漕粮例按干洁好米起运,官定以干米标准松散密度折算:
 * 白米 0.80 kg/L × 50 L = 40 kg/斛(即漕运所谓「斛面」定额)。
 */
export const OFFICIAL_QUOTA_PER_HU = 40;

/**
 * 漕船船型。明代漕船载重约三四百石(1 石 ≈ 70–80kg),
 * 游戏中取整为 12000–28000 kg 三档。
 */
export const BOAT_TYPES: BoatType[] = [
  { id: 'small', name: '浅水浅船', capacityRange: [12000, 16000] },
  { id: 'standard', name: '清江浅船', capacityRange: [17000, 22000] },
  { id: 'large', name: '遮洋大船', capacityRange: [23000, 28000] },
];

/** 踢斛压实模型常数:踢 n 脚的压实贡献为 1 − e^(−n/KICK_TAU) */
export const KICK_TAU = 2;

/** 踢斛压实的理论极限(无穷多脚时)取增密区间的 95%,绝不无限加重 */
export const KICK_MAX_FRACTION = 0.95;

/** 高抬松量:倒米落高对密度的最大削弱,可低至松散密度的 90% */
export const FLUFF_FRACTION = 0.1;

/** 落高参考线:超过此高度后松量削弱不再加深(cm) */
export const DROP_HEIGHT_REF = 90;

/** 高抬手法即使被踢,增密收效也被封死在极限区间的四成半 */
export const HIGH_POUR_KICK_CAP = 0.45;

/** 数字转中文小写(船号、账册用) */
const CN_DIGITS = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];

export function toChineseNumber(n: number): string {
  if (n <= 10) {
    return n === 10 ? '十' : CN_DIGITS[n];
  }
  if (n < 20) {
    return '十' + CN_DIGITS[n % 10];
  }
  if (n < 100) {
    const tens = Math.floor(n / 10);
    const ones = n % 10;
    return CN_DIGITS[tens] + '十' + (ones ? CN_DIGITS[ones] : '');
  }
  return String(n);
}
