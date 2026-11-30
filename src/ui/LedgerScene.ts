/**
 * 仓廒账册页:呈现账面三栏(实载/斛数/入账),玩家三选判结并复盘。
 */
import { Graphics, Text } from 'pixi.js';
import { GRAINS, HUS } from '../sim/constants.ts';
import { FRAUD_INFO, nextBoat, submitVerdict, TOTAL_BOATS, VERDICT_LABEL, type BoatJudgement } from '../sim/game.ts';
import { judgeCase } from '../sim/boat.ts';
import type { GameState } from '../sim/game.ts';
import type { Verdict } from '../sim/types.ts';
import { makeRow, Scene } from './Scene.ts';

export class LedgerScene extends Scene {
  private title: Text;
  private shelves: Graphics;
  private lastResult: BoatJudgement | null = null;
  private onBoatAdvanced: () => void;

  constructor(state: GameState, width: number, height: number, onBoatAdvanced: () => void) {
    super(state, width, height);
    this.onBoatAdvanced = onBoatAdvanced;
    this.paintSky(0xefe6d2);
    this.shelves = new Graphics();
    this.addChild(this.shelves);
    this.drawShelves();

    this.title = new Text({
      text: '通州仓 · 仓廒账册',
      style: { fill: 0x3a2a14, fontSize: 26, fontFamily: 'serif', fontWeight: 'bold' },
    });
    this.title.position.set(width * 0.5 - 130, 26);
    this.addChild(this.title);
  }

  private drawShelves(): void {
    const g = this.shelves;
    g.clear();
    const x = 30;
    const y = 90;
    for (let r = 0; r < 4; r++) {
      const yy = y + r * 96;
      g.rect(x, yy + 70, 300, 10).fill(0x6b4423);
      for (let i = 0; i < 6; i++) {
        g.roundRect(x + 10 + i * 48, yy, 38, 70, 3).fill([0xc9a86a, 0xb8935a, 0xd4b87e][i % 3]);
      }
    }
  }

  protected onEnter(): void {
    this.lastResult = null;
    this.refreshPanel();
  }

  private choose(verdict: Verdict): void {
    if (this.state.phase === 'judged') return;
    this.lastResult = submitVerdict(this.state, verdict);
    this.refreshPanel();
  }

  private goNext(): void {
    nextBoat(this.state);
    this.lastResult = null;
    // 一轮结束则留在账册页渲染总考成,否则回码头接下一船
    this.onBoatAdvanced();
  }

  refreshPanel(): void {
    const c = this.state.current;
    const grain = GRAINS[c.params.grain];
    const hu = HUS[c.params.huId];
    const judged = this.state.phase === 'judged';

    const ledger = `
      <h2>仓廒 · 账册核对</h2>
      <div class="ledger">
        ${makeRow('船号 / 船型', `${c.boatNo} · ${c.boatType.name}`)}
        ${makeRow('粮种 / 成色', `${grain.name} · ${c.params.wet ? '受潮' : '干洁'}`)}
        ${makeRow('用斛', `${hu.name}`)}
        ${makeRow('本船实载米重', `${c.actualMass.toFixed(0)} 千克`)}
        ${makeRow('每斛实重(量得)', `${c.perHu.mass.toFixed(2)} 千克`)}
        ${makeRow('量出斛数', `${c.fullHus} 满斛 + 零头 ${c.remainderHus.toFixed(2)} 斛 = <b>${c.countedHus} 斛</b>`)}
        ${makeRow('官定每斛定额', `${c.quotaPerHu.toFixed(2)} 千克`)}
        ${makeRow('账册入账米重', `${c.bookedMass.toFixed(2)} 千克`)}
      </div>
    `;

    let actionHtml = '';
    if (!judged) {
      actionHtml = `
        <h3>验粮官判结</h3>
        <p class="hint">依账实差额与查验所得,判定本船粮如何处置:</p>
        <div class="btn-row">
          <button class="btn" data-v="pass">${VERDICT_LABEL.pass}</button>
          <button class="btn btn-danger" data-v="underweight">${VERDICT_LABEL.underweight}</button>
          <button class="btn btn-warn" data-v="overweight">${VERDICT_LABEL.overweight}</button>
        </div>`;
    } else if (this.lastResult) {
      const r = this.lastResult;
      const actual = judgeCase(c);
      const info = FRAUD_INFO[c.fraud];
      actionHtml = `
        <h3 class="${r.correct ? 'good' : 'bad'}">${r.correct ? '✔ 判得准!' : '✘ 判错了'}</h3>
        ${makeRow('你的判定', VERDICT_LABEL[r.verdict])}
        ${makeRow('实情', VERDICT_LABEL[actual])}
        ${makeRow('账实差额', `${c.discrepancy >= 0 ? '+' : ''}${c.discrepancy.toFixed(1)} 千克(${c.discrepancy < 0 ? '账面短少' : c.discrepancy > 0 ? '账面浮多' : '相符'})`, c.discrepancy < 0 ? 'bad' : c.discrepancy > 0 ? 'warn' : 'good')}
        ${makeRow('弊窦', info.name)}
        <p class="hint">${info.explain}</p>
        <div class="ledger small">
          ${makeRow('当前考成', `${this.state.score} 分 · 第 ${this.state.seq}/${TOTAL_BOATS} 船`)}
          ${makeRow('识破舞弊', `${this.state.fraudCaught} / ${this.state.fraudTotal}`)}
        </div>
        <div class="btn-row">
          ${this.state.seq >= TOTAL_BOATS
            ? '<button class="btn btn-primary" data-next="finish">看总考成</button>'
            : '<button class="btn btn-primary" data-next="1">下一船靠岸</button>'}
        </div>`;
    }

    this.panel.innerHTML = ledger + actionHtml;

    this.panel.querySelectorAll<HTMLButtonElement>('button[data-v]').forEach((b) => {
      b.addEventListener('click', () => this.choose(b.dataset.v as Verdict));
    });
    this.panel.querySelector('button[data-next]')?.addEventListener('click', () => this.goNext());
  }

  /** 游戏结束时由 App 切换终幕;提供重开按钮挂载点 */
  renderFinish(onRestart: () => void): void {
    const correct = this.state.history.filter((h) => h.correct).length;
    this.panel.innerHTML = `
      <h2>一轮巡验收官</h2>
      <div class="ledger">
        ${makeRow('共验漕船', `${TOTAL_BOATS} 艘`)}
        ${makeRow('判结无误', `${correct} 艘`)}
        ${makeRow('总考成', `${this.state.score} 分`)}
        ${makeRow('识破舞弊', `${this.state.fraudCaught} / ${this.state.fraudTotal}`)}
      </div>
      <h3>各船案卷</h3>
      <div class="ledger small">
        ${this.state.history
          .map(
            (h, i) =>
              makeRow(
                `第${i + 1}船 · ${FRAUD_INFO[h.case_.fraud].name}`,
                h.correct ? '<span class="good">判对</span>' : '<span class="bad">判错</span>',
              ),
          )
          .join('')}
      </div>
      <div class="btn-row"><button class="btn btn-primary" id="restart-btn">换一轮新船再验</button></div>
    `;
    this.panel.querySelector('#restart-btn')?.addEventListener('click', onRestart);
  }
}
