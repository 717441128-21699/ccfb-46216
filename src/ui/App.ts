/**
 * 应用主控:初始化 PixiJS,路由三个页面,驱动帧循环。
 */
import { Application } from 'pixi.js';
import { createGame, type GameState } from '../sim/game.ts';
import { DockScene } from './DockScene.ts';
import { LedgerScene } from './LedgerScene.ts';
import { MeasureScene } from './MeasureScene.ts';
import type { Scene } from './Scene.ts';

type PageId = 'dock' | 'measure' | 'ledger';

export class App {
  private pixi: Application;
  private state: GameState;
  private scenes: Record<PageId, Scene>;
  private current: PageId = 'dock';
  private width: number;
  private height: number;

  private constructor(pixi: Application, width: number, height: number) {
    this.pixi = pixi;
    this.width = width;
    this.height = height;
    this.state = createGame();
    this.scenes = {
      dock: new DockScene(this.state, width, height, () => this.goto('measure')),
      measure: new MeasureScene(
        this.state,
        width,
        height,
        () => this.goto('ledger'),
        () => this.goto('dock'),
      ),
      ledger: new LedgerScene(this.state, width, height, () => this.advanceFromLedger()),
    };
    for (const s of Object.values(this.scenes)) {
      s.visible = false;
      this.pixi.stage.addChild(s);
    }
    this.goto('dock');
    this.pixi.ticker.add((t) => {
      const seconds = t.deltaMS / 1000;
      this.scenes[this.current].tick(seconds);
    });
  }

  static async start(canvas: HTMLCanvasElement): Promise<App> {
    const width = 960;
    const height = 600;
    const app = new Application();
    await app.init({
      canvas,
      width,
      height,
      antialias: true,
      background: 0xf2ece0,
      resolution: window.devicePixelRatio || 1,
      autoDensity: true,
    });
    return new App(app, width, height);
  }

  private goto(page: PageId): void {
    this.scenes[this.current].exit();
    this.current = page;
    this.scenes[page].enter();
  }

  /** 账册页判结后的分流:一轮收官则出总考成,否则回码头接下一船 */
  private advanceFromLedger(): void {
    if (this.state.phase === 'finished') {
      (this.scenes.ledger as LedgerScene).renderFinish(() => this.restart());
      return;
    }
    this.goto('dock');
  }

  private restart(): void {
    const old = Object.values(this.scenes);
    old.forEach((s) => s.exit());
    this.pixi.stage.removeChildren();
    this.state = createGame();
    this.scenes = {
      dock: new DockScene(this.state, this.width, this.height, () => this.goto('measure')),
      measure: new MeasureScene(
        this.state,
        this.width,
        this.height,
        () => this.goto('ledger'),
        () => this.goto('dock'),
      ),
      ledger: new LedgerScene(this.state, this.width, this.height, () => this.advanceFromLedger()),
    };
    for (const s of Object.values(this.scenes)) {
      s.visible = false;
      this.pixi.stage.addChild(s);
    }
    this.goto('dock');
  }
}
