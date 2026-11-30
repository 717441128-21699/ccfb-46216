/**
 * 全局类型定义 —— 通州仓验粮官
 *
 * 单位约定:
 *   长度:厘米(cm)
 *   体积:升(L),1 L = 1000 cm³
 *   重量:千克(kg)
 *   密度:kg/L
 */

/** 量米方式:平量(刮板刮平)/ 尖量(斛口堆尖) */
export type MeasureMode = 'flat' | 'heaped';

/** 仓役的倒米手法:正常倒 / 高抬斛口松量 */
export type PourStyle = 'normal' | 'high';

/** 粮食品种标识 */
export type GrainId = 'whiteRice' | 'japonica' | 'glutinous' | 'wheat' | 'millet';

/** 粮种的物理参数 */
export interface GrainSpec {
  id: GrainId;
  /** 显示名 */
  name: string;
  /** 干米松散(未受震)堆积密度 kg/L */
  looseDensityDry: number;
  /** 干米受震压实的极限密度 kg/L —— 踢斛再多也超不过这条线 */
  maxDensityDry: number;
  /** 干米休止角(度):尖量圆锥侧壁与水平面的夹角 */
  angleDry: number;
  /** 受潮米休止角(度),受潮后米粒摩擦增大,休止角更大、米尖更高 */
  angleWet: number;
  /** 米粒主色(渲染用) */
  color: number;
  /** 米粒暗色(渲染用) */
  darkColor: number;
}

/** 斛(木斗)的几何参数 —— 圆台形,上宽下窄 */
export interface HuSpec {
  id: string;
  name: string;
  /** 上口内径 cm */
  topDiameter: number;
  /** 底内径 cm */
  bottomDiameter: number;
  /** 内部深度(斛口到斛底)cm */
  height: number;
  /** 标称容积 L,官斛标定为 50 升,私斛几何尺寸偏小 */
  nominalVolume: number;
  /** 是否官定标准斛 */
  official: boolean;
}

/** 一船粮的作业手法参数(对验粮官部分可见,需自行观察推断) */
export interface BoatParams {
  /** 粮种 */
  grain: GrainId;
  /** 是否受潮 */
  wet: boolean;
  /** 用斛 */
  huId: string;
  /** 平量 / 尖量 */
  mode: MeasureMode;
  /** 倒米手法 */
  pour: PourStyle;
  /** 每斛踢斛次数 */
  kicks: number;
  /** 倒米落高 cm(视觉与压实参考) */
  dropHeight: number;
}

/** 一斛米的完整计算结果 */
export interface HuResult {
  /** 斛身(斛口平面以下)体积 L */
  bodyVolume: number;
  /** 尖量米尖圆锥体积 L;平量恒为 0,刮板刮过后斛口以上不留米 */
  coneVolume: number;
  /** 本斛总体积 L */
  totalVolume: number;
  /** 本斛实际米重 kg */
  mass: number;
  /** 本次量米的实际堆积密度 kg/L */
  density: number;
  /** 压实分数 0~1:当前密度在松散密度与极限密度之间走到了几成 */
  compaction: number;
  /** 米尖锥高 cm(平量为 0) */
  coneHeight: number;
}

/** 漕船船型 */
export interface BoatType {
  id: string;
  name: string;
  /** 载重范围 kg [下限, 上限] */
  capacityRange: [number, number];
}

/** 舞弊手法枚举 */
export type FraudKind =
  | 'none'
  | 'kicks'
  | 'highPour'
  | 'heaped'
  | 'smallHu'
  | 'kicksHeaped'
  | 'smallHuKicks';

/** 验粮结论 */
export type Verdict = 'pass' | 'underweight' | 'overweight';

/** 一船粮的完整案卷 */
export interface BoatCase {
  /** 船号,如 通字第柒号 */
  boatNo: string;
  /** 船型 */
  boatType: BoatType;
  /** 本船实际装载的米重 kg(上帝视角真值) */
  actualMass: number;
  /** 作业参数 */
  params: BoatParams;
  /** 舞弊类型 */
  fraud: FraudKind;
  /** 每斛计算明细 */
  perHu: HuResult;
  /** 量出的满斛数 */
  fullHus: number;
  /** 末斛零头体积 L */
  remainderVolume: number;
  /** 零头折成的斛数(小数) */
  remainderHus: number;
  /** 账册斛数(含零头) */
  countedHus: number;
  /** 官定每斛定额米重 kg(账面上一斛该多重) */
  quotaPerHu: number;
  /** 账面总重 kg = 斛数 × 定额 */
  bookedMass: number;
  /** 账实差额 kg = 账面 − 实际(负数即短少) */
  discrepancy: number;
  /** 差额占实际米重的比例 */
  discrepancyRatio: number;
  /** 复称一官斛所得实重 kg(抽一斛复称的真值) */
  recheckMass: number;
  /** 本船定额每斛实重与官定定额的差 kg */
  perHuShortfall: number;
}
