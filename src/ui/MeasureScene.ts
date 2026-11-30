/**
 * 量斛验粮页:仓役现场量斛,玩家观察手法并可三项查验取证。
 *  1. 抽一斛复称 —— 杆秤称出本斛实重,对照官定定额
 *  2. 验看斛尺 —— 比对官斛口径深度,识破私改小斛
 *  3. 审视米尖 —— 量米尖锥高,对照休止角常例
 */
import { Graphics, Text } from 'pixi.js';
import { GRAINS, HUS, OFFICIAL_HU_VOLUME } from '../sim/constants.ts';
import { angleOfRepose, coneHeightCm, huBodyVolumeLiters } from '../sim/physics.ts';
import { markEvidence } from '../sim/game.ts';
import type { GameState } from '../sim/game.ts';
import { makeButton, makeRow, Scene } from './Scene.ts';
import { GrainPileView, HuView, ScaleView, ScraperView } from './sprites.ts';

type AnimStage = 'idle' | 'pour' | 'kicks' | 'heap' | 'scrape' | 'done';

export class MeasureScene extends Scene {
  private hu: HuView;
  private scraper: ScraperView;
  private beamScale: ScaleView;
  private pile: GrainPileView;
  private stream: Graphics;
  private bubble: Text;
  private stage: AnimStage = 'idle';
  private stageT = 0;
  private kicksLeft = 0;
  private kicked = 0;
  private onJudge: () => void;
  private onBack: () => void;

  constructor(state: GameState, width: number, height: number, onJudge: () => void, onBack: () => void) {
    super(state, width, height);
    this.onJudge = onJudge;
    this.onBack = onBack;
    this.paintSky(0xf2ece0);

    // 地面
    const floor = new Graphics();
    floor.rect(0, height * 0.8, width, height * 0.2).fill(0xcbb58f);
    this.addChild(floor);

    this.hu = new HuView();
    this.hu.anchorX = width * 0.42;
    this.hu.anchorY = height * 0.55;
    this.hu.position.set(this.hu.anchorX, this.hu.anchorY);
    this.addChild(this.hu);

    this.scraper = new ScraperView();
    this.scraper.position.set(this.hu.x, this.hu.y - 104);
    this.scraper.visible = false;
    this.addChild(this.scraper);

    this.stream = new Graphics();
    this.stream.position.set(this.hu.x, this.hu.y - 158);
    this.addChild(this.stream);

    this.beamScale = new ScaleView();
    this.beamScale.position.set(width * 0.82, height * 0.66);
    this.addChild(this.beamScale);

    this.pile = new GrainPileView();
    this.pile.position.set(width * 0.13, height * 0.8);
    this.addChild(this.pile);

    this.bubble = new Text({
      text: '',
      style: { fill: 0x4a2f16, fontSize: 17, fontFamily: 'serif', wordWrap: true, wordWrapWidth: 460 },
    });
    this.bubble.position.set(28, 78);
    this.addChild(this.bubble);
  }

  protected onEnter(): void {
    const c = this.state.current;
    this.hu.bind(c);
    this.beamScale.hide();
    this.stage = 'pour';
    this.stageT = 0;
    this.kicked = 0;
    this.kicksLeft = c.params.kicks;

    const grain = GRAINS[c.params.grain];
    const angle = angleOfRepose(c.params.grain, c.params.wet);
    this.pile.update(78, angle, grain.color, c.params.wet);
    this.bubble.text = this.describePour();
    this.refreshPanel();
  }

  private describePour(): string {
    const c = this.state.current;
    const lines: string[] = [];
    lines.push(c.params.pour === 'high' ? '仓役高抬斛口,米粒松松落下……' : '仓役提斗倒米,米粒倾入斛中。');
    if (c.params.kicks > 0) lines.push(`倒米之间,仓役暗中抬脚,向斛身踢去(预计 ${c.params.kicks} 次)。`);
    lines.push(c.params.mode === 'flat' ? '量毕将以刮板沿口刮平。' : '并不刮板,听任斛口堆出米尖(尖量)。');
    return lines.join('\n');
  }

  tick(t: number): void {
    this.stageT += t;
    const c = this.state.current;

    switch (this.stage) {
      case 'pour': {
        // 倒米 1.4s 灌满;高抬手法落流更细
        const p = Math.min(1, this.stageT / 1.4);
        this.hu.setFill(p);
        this.drawStream(c.params.pour === 'high' ? 0.55 : 1);
        if (p >= 1) {
          this.stream.clear();
          this.stage = c.params.kicks > 0 ? 'kicks' : c.params.mode === 'heaped' ? 'heap' : 'scrape';
          this.stageT = 0;
        }
        break;
      }
      case 'kicks': {
        if (this.stageT > 0.55 && this.kicksLeft > 0) {
          this.hu.kick();
          this.kicksLeft--;
          this.kicked++;
          this.stageT = 0;
          this.bubble.text = `「咚」——仓役踢斛第 ${this.kicked} 次,米粒震得更实。`;
        }
        if (this.kicksLeft <= 0 && this.stageT > 0.6) {
          this.stage = c.params.mode === 'heaped' ? 'heap' : 'scrape';
          this.stageT = 0;
          this.bubble.text = this.describePour();
        }
        break;
      }
      case 'heap': {
        // 尖量:米尖由 HuView 直接按休止角画出,稍作停留
        if (this.stageT > 0.9) {
          this.stage = 'done';
          this.stageT = 0;
        }
        break;
      }
      case 'scrape': {
        if (!this.scraper.visible && this.stageT > 0.2) {
          this.scraper.visible = true;
          this.scraper.startScrape();
        }
        const rimW = HUS[c.params.huId].topDiameter * 3.2;
        const finished = this.scraper.tick(t, rimW);
        if (finished) {
          // 刮板刮平,斛口以上不留米;米位严格回到斛口
          this.hu.setFill(1);
          this.stage = 'done';
          this.stageT = 0;
          this.bubble.text = '刮板沿斛口刮过,斛面一平如砥,口上不留粒米。';
        }
        break;
      }
      default:
        break;
    }
    this.hu.tick(t);
  }

  /** 倒米落流:高抬时流细且起点高 */
  private drawStream(widthScale: number): void {
    const g = this.stream;
    g.clear();
    const c = this.state.current;
    const color = GRAINS[c.params.grain].color;
    const topY = c.params.pour === 'high' ? 0 : 30;
    const h = 120;
    g.roundRect(-6 * widthScale, topY, 12 * widthScale, h, 4).fill({ color, alpha: 0.85 });
    for (let i = 0; i < 6; i++) {
      g.circle((((i * 13) % 11) - 5) * widthScale, topY + ((i * 29) % h), 1.4).fill(GRAINS[c.params.grain].darkColor);
    }
  }

  // ---------- 三项查验取证 ----------

  private doRecheck(): void {
    markEvidence(this.state, 'recheck');
    const c = this.state.current;
    this.beamScale.show(c.recheckMass, c.quotaPerHu);
    this.refreshPanel();
  }

  private doMeasureHu(): void {
    markEvidence(this.state, 'measureHu');
    this.refreshPanel();
  }

  private doWatchCone(): void {
    markEvidence(this.state, 'watchCone');
    this.refreshPanel();
  }

  refreshPanel(): void {
    const c = this.state.current;
    const grain = GRAINS[c.params.grain];
    const ev = this.state.evidence;
    const hu = HUS[c.params.huId];

    let recheckHtml = '<p class="hint">尚未复称。</p>';
    if (ev.recheck) {
      const diff = c.recheckMass - c.quotaPerHu;
      const cls = Math.abs(diff) < 0.5 ? 'good' : diff > 0 ? 'bad' : 'warn';
      recheckHtml = `
        ${makeRow('本斛实重', `${c.recheckMass.toFixed(2)} 千克`, cls)}
        ${makeRow('官定定额', `${c.quotaPerHu.toFixed(2)} 千克`)}
        ${makeRow('一斛之差', `${diff >= 0 ? '+' : ''}${diff.toFixed(2)} 千克`, cls)}
        <p class="hint">${diff > 0.5 ? '一斛暗多米,账上斛数必少 —— 踢斛、尖量或小斛重手法之象。' : diff < -0.5 ? '一斛不足定额,斛数必然虚浮 —— 松量、小斛之象。' : '此斛重量与定额相合。'}</p>`;
    }

    let measureHtml = '<p class="hint">尚未验看斛尺。</p>';
    if (ev.measureHu) {
      const v = huBodyVolumeLiters(hu);
      const ratio = v / OFFICIAL_HU_VOLUME;
      measureHtml = `
        ${makeRow('用斛', hu.name)}
        ${makeRow('实测容积', `${v.toFixed(2)} 升`)}
        ${makeRow('官斛容积', `${OFFICIAL_HU_VOLUME} 升`)}
        ${makeRow('容积之比', ratio < 0.99 ? `<span class="bad">${(ratio * 100).toFixed(1)}% —— 私改小斛!</span>` : '100% —— 官斛无误', ratio < 0.99 ? 'bad' : 'good')}
        ${makeRow('口径 / 深度', `${hu.topDiameter} × ${hu.bottomDiameter} × ${hu.height} cm`)}`;
    }

    let coneHtml = '<p class="hint">尚未审视米尖。</p>';
    if (ev.watchCone) {
      if (c.params.mode === 'flat') {
        coneHtml = `<p class="hint good">平量之斛,刮板刮过,斛口以上不留粒米,无米尖可论。</p>`;
      } else {
        const angle = angleOfRepose(c.params.grain, c.params.wet);
        const ch = coneHeightCm(hu, angle);
        const dryAngle = grain.angleDry;
        coneHtml = `
          ${makeRow('量法', '<span class="warn">尖量:斛口堆尖,尖米不入定额</span>', 'warn')}
          ${makeRow('实测休止角', `${angle.toFixed(0)}°(${c.params.wet ? '受潮米' : '干米'})`)}
          ${makeRow('干米常例角', `${dryAngle}°`)}
          ${makeRow('米尖锥高', `${ch.toFixed(1)} cm`)}
          ${makeRow('尖上米体积', `${c.perHu.coneVolume.toFixed(2)} 升/斛`, 'warn')}
          <p class="hint">${c.params.wet ? '受潮米休止角更大,米尖比干米更高,尖上侵吞更重。' : '米尖每一斛白收数升,斛数因此虚少。'}</p>`;
      }
    }

    this.panel.innerHTML = `
      <h2>量斛 · 现场验粮</h2>
      <div class="tagrow">
        <span class="tag">${grain.name}</span>
        <span class="tag">${c.params.wet ? '受潮' : '干洁'}</span>
        <span class="tag">${c.params.mode === 'flat' ? '平量' : '尖量'}</span>
        <span class="tag">${c.params.pour === 'high' ? '高抬松量' : '正常倒米'}</span>
        <span class="tag ${c.params.kicks > 0 ? 'tag-bad' : ''}">踢斛 ×${c.params.kicks}</span>
      </div>
      <h3>① 抽一斛复称</h3>${recheckHtml}
      <h3>② 验看斛尺</h3>${measureHtml}
      <h3>③ 审视米尖</h3>${coneHtml}
      <div class="btn-row" id="inspect-btns"></div>
    `;
    const host = this.panel.querySelector('#inspect-btns') as HTMLDivElement;
    if (!ev.recheck) host.appendChild(makeButton('抽一斛复称', () => this.doRecheck()));
    if (!ev.measureHu) host.appendChild(makeButton('验看斛尺', () => this.doMeasureHu()));
    if (!ev.watchCone) host.appendChild(makeButton('审视米尖', () => this.doWatchCone()));
    host.appendChild(makeButton('回码头', this.onBack));
    host.appendChild(makeButton('前往仓廒账册判结', this.onJudge, true));
  }
}
