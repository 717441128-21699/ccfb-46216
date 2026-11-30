/**
 * 游戏状态机:一轮共巡验若干船,每船可观察、查验、判结。
 */
import { generateBoatCase, judgeCase, Rng } from './boat.ts';
import type { BoatCase, BoatParams, FraudKind, Verdict } from './types';

export const TOTAL_BOATS = 8;

/** 查验动作记录(验粮官手上的证据) */
export interface InspectionRecord {
  recheck: boolean;
  measureHu: boolean;
  watchCone: boolean;
}

/** 单船结算 */
export interface BoatJudgement {
  case_: BoatCase;
  verdict: Verdict;
  correct: boolean;
  evidence: InspectionRecord;
  actualVerdict: Verdict;
}

export interface GameState {
  seq: number;
  rng: Rng;
  current: BoatCase;
  history: BoatJudgement[];
  evidence: InspectionRecord;
  phase: 'inspect' | 'judged' | 'finished';
  score: number;
  /** 已正确识破的舞弊船 / 舞弊船总数 */
  fraudCaught: number;
  fraudTotal: number;
}

/**
 * 测试/演示钩子:URL 带 ?scenario= 时,全轮强制指定情景,便于复现特定舞弊画面。
 * 无参数时完全随机,正式玩法不受影响。
 */
function debugOverride(): { params?: Partial<BoatParams>; fraud?: FraudKind } | undefined {
  if (typeof window === 'undefined') return undefined;
  const key = new URLSearchParams(window.location.search).get('scenario');
  if (!key) return undefined;
  switch (key) {
    case 'heaped-dry':
      return { fraud: 'heaped', params: { mode: 'heaped', wet: false, kicks: 0, pour: 'normal' } };
    case 'heaped-wet':
      return { fraud: 'heaped', params: { mode: 'heaped', wet: true, kicks: 0, pour: 'normal' } };
    case 'kicks':
      return { fraud: 'kicks', params: { kicks: 5, mode: 'flat', wet: false, pour: 'normal' } };
    case 'small':
      return { fraud: 'smallHu', params: { huId: 'small', mode: 'flat', wet: false, kicks: 0, pour: 'normal' } };
    case 'high':
      return {
        fraud: 'highPour',
        params: { pour: 'high', dropHeight: 100, mode: 'flat', kicks: 0, wet: false },
      };
    default:
      return undefined;
  }
}

export function createGame(seed = Date.now() % 1_000_000): GameState {
  const rng = new Rng(seed);
  const override = debugOverride();
  const first = generateBoatCase(1, rng, override);
  return {
    seq: 1,
    rng,
    current: first,
    history: [],
    evidence: emptyEvidence(),
    phase: 'inspect',
    score: 0,
    fraudCaught: 0,
    fraudTotal: countFraudSeeds(seed, override),
  };
}

function emptyEvidence(): InspectionRecord {
  return { recheck: false, measureHu: false, watchCone: false };
}

/** 预览整轮船案中舞弊船数量(与正式生成同一随机序列) */
function countFraudSeeds(
  seed: number,
  override?: { params?: Partial<BoatParams>; fraud?: FraudKind },
): number {
  const rng = new Rng(seed);
  let n = 0;
  for (let i = 1; i <= TOTAL_BOATS; i++) {
    const c = generateBoatCase(i, rng, override);
    if (c.fraud !== 'none') n++;
  }
  return n;
}

export function markEvidence(state: GameState, key: keyof InspectionRecord): void {
  state.evidence[key] = true;
}

/** 提交判定,结算本船;返回是否判对 */
export function submitVerdict(state: GameState, verdict: Verdict): BoatJudgement {
  const actualVerdict = judgeCase(state.current);
  const correct = verdict === actualVerdict;
  const record: BoatJudgement = {
    case_: state.current,
    verdict,
    correct,
    evidence: { ...state.evidence },
    actualVerdict,
  };
  state.history.push(record);
  if (correct) state.score += 10;
  if (state.current.fraud !== 'none' && correct) state.fraudCaught++;
  state.phase = 'judged';
  return record;
}

export function nextBoat(state: GameState): void {
  if (state.seq >= TOTAL_BOATS) {
    state.phase = 'finished';
    return;
  }
  state.seq += 1;
  state.current = generateBoatCase(state.seq, state.rng, debugOverride());
  state.evidence = emptyEvidence();
  state.phase = 'inspect';
}

/** 舞弊手法的文言名目与解说(判结复盘用) */
export const FRAUD_INFO: Record<FraudKind, { name: string; explain: string }> = {
  none: { name: '并无弊端', explain: '官斛平量,米色干洁,斛斛与定额相符。' },
  kicks: {
    name: '踢斛震实',
    explain: '倒米时以足踢斛,米粒挤紧、密度升高,一斛暗多米而斛数反少,余米被侵吞。',
  },
  highPour: {
    name: '高抬松量',
    explain: '高抬斛口令米松散落下,斛面易满而实米不足,斛数虚浮,仓中多出无着之米。',
  },
  heaped: {
    name: '尖量堆尖',
    explain: '不用刮板,斛口堆出米尖,尖上之米不收定额,米尖越高侵吞越多;受潮米休止角更大,尖更高。',
  },
  smallHu: { name: '私改小斛', explain: '斛身几何容积仅四十四升,斛斛短少六升,须验尺比对口径方能识破。' },
  kicksHeaped: {
    name: '踢斛兼尖量',
    explain: '既踢实增密又堆尖漏计,密度与米尖两头侵占,为弊最甚。',
  },
  smallHuKicks: {
    name: '小斛兼踢斛',
    explain: '小斛本已短量,踢实后一斛重量反近定额,最具迷惑,唯验尺可辨。'
  },
};

export const VERDICT_LABEL: Record<Verdict, string> = {
  pass: '斛数相符,准其入仓',
  underweight: '账面短少,有弊',
  overweight: '斛数浮多,有弊',
};
