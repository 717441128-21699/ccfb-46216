/**
 * 码头卸粮页:漕船靠岸,粮袋卸入码头仓场。
 * 玩家可观察:船号、船型、粮种、受潮成色、申报斛数(账面)。
 */
import { Container, Graphics, Text } from 'pixi.js';
import { GRAINS } from '../sim/constants.ts';
import type { GameState } from '../sim/game.ts';
import { makeButton, makeRow, Scene } from './Scene.ts';
import { BoatView, WaterView } from './sprites.ts';

export class DockScene extends Scene {
  private boat: BoatView;
  private water: WaterView;
  private dock: Graphics;
  private sacksLayer: Container;
  private titleText: Text;
  private elapsed = 0;
  private unloaded = 0;
  private unloading = true;
  private onNext: () => void;

  constructor(state: GameState, width: number, height: number, onNext: () => void) {
    super(state, width, height);
    this.onNext = onNext;

    this.paintSky(0xdfe9ee);
    this.water = new WaterView();
    this.water.position.set(width / 2, height * 0.7);
    this.addChild(this.water);

    this.boat = new BoatView();
    this.boat.anchorX = width * 0.26;
    this.boat.anchorY = height * 0.62;
    this.boat.position.set(this.boat.anchorX, this.boat.anchorY);
    this.addChild(this.boat);

    this.dock = new Graphics();
    this.drawDock();
    this.addChild(this.dock);

    this.sacksLayer = new Container();
    this.sacksLayer.position.set(width * 0.6, height * 0.66);
    this.addChild(this.sacksLayer);

    this.titleText = new Text({ text: '', style: { fill: 0x2b2b2b, fontSize: 18, fontFamily: 'serif' } });
    this.titleText.position.set(28, 24);
    this.addChild(this.titleText);
  }

  private drawDock(): void {
    const g = this.dock;
    g.clear();
    const x = this.stageWidth * 0.52;
    const y = this.stageHeight * 0.6;
    g.rect(x, y, this.stageWidth * 0.44, 22).fill(0x7a5230);
    for (let i = 0; i < 6; i++) {
      g.rect(x + 16 + i * 56, y + 22, 7, 52).fill(0x5f3c18);
    }
    // 码头仓棚(整体落在画布内)
    const shedW = 158;
    g.poly([x + 48, y - 74, x + 48 + shedW, y - 74, x + 48 + shedW + 16, y - 50, x + 32, y - 50]).fill(0x8a5a2b);
    g.rect(x + 44, y - 50, shedW + 8, 50).fill(0x9c6b38);
  }

  protected onEnter(): void {
    const c = this.state.current;
    const grain = GRAINS[c.params.grain];
    this.boat.setSackCount(14, grain.darkColor);
    this.titleText.text = `${c.boatNo} · ${c.boatType.name}`;
    this.unloaded = 0;
    this.unloading = true;
    this.elapsed = 0;
    this.buildSacks();
  }

  private buildSacks(): void {
    this.sacksLayer.removeChildren();
    const c = this.state.current;
    const color = GRAINS[c.params.grain].color;
    // 静态堆场画十二只袋位,逐袋显现表示卸粮
    for (let i = 0; i < 12; i++) {
      const s = new Graphics();
      const col = i % 4;
      const row = Math.floor(i / 4);
      s.roundRect(col * 42, -row * 22, 34, 20, 5).fill({ color, alpha: 0 });
      this.sacksLayer.addChild(s);
    }
  }

  tick(t: number): void {
    this.boat.tick(t);
    this.water.tick(t);
    if (!this.unloading) return;
    this.elapsed += t;
    const target = Math.min(12, Math.floor(this.elapsed / 0.45));
    if (target > this.unloaded) {
      for (let i = this.unloaded; i < target; i++) {
        const s = this.sacksLayer.children[i] as Graphics;
        const c = this.state.current;
        s.clear();
        s.roundRect((i % 4) * 42, -Math.floor(i / 4) * 22, 34, 20, 5).fill(GRAINS[c.params.grain].darkColor);
      }
      this.unloaded = target;
    }
    if (this.unloaded >= 12) this.unloading = false;
  }

  refreshPanel(): void {
    const c = this.state.current;
    const grain = GRAINS[c.params.grain];
    const wetText = c.params.wet
      ? '<span class="bad">米身潮润,成色受潮</span>'
      : '<span class="good">米质干洁</span>';
    this.panel.innerHTML = `
      <h2>码头 · 漕船靠岸</h2>
      ${makeRow('船号', c.boatNo)}
      ${makeRow('船型', c.boatType.name)}
      ${makeRow('粮种', grain.name)}
      ${makeRow('成色', wetText)}
      ${makeRow('船上申报', `${c.countedHus} 斛 · 账面 ${c.bookedMass.toFixed(0)} 千克`)}
      ${makeRow('量法(仓役自称)', c.params.mode === 'flat' ? '平量(刮板刮平)' : '尖量(斛口堆尖)')}
      <p class="hint">耳闻目见:卸粮时留意仓役倒米的手法、斛口是否刮板、有没有人抬脚踢斛。</p>
    `;
    this.panel.appendChild(makeButton('前往量斛验粮', this.onNext, true));
  }
}
