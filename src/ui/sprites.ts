/**
 * PixiJS 矢量部件:官斛、漕船、米堆、刮板、衡器。
 * 全部用 Graphics 手绘,无外部素材。
 */
import { Container, Graphics } from 'pixi.js';
import { GRAINS, HUS } from '../sim/constants.ts';
import { coneHeightCm, huBodyVolumeLiters } from '../sim/physics.ts';
import type { BoatCase } from '../sim/types';

/** 厘米 → 像素统一比例(斛身按比例缩放,米尖锥高与几何同源) */
export const CM_TO_PX = 3.2;

const WOOD = 0x8a5a2b;
const WOOD_DARK = 0x5f3c18;
const WOOD_LIGHT = 0xa9743c;
const IRON = 0x4a4a52;
const WATER = 0x3f6f8f;

export function drawRoundRect(g: Graphics, x: number, y: number, w: number, h: number, r: number, color: number): void {
  g.roundRect(x, y, w, h, r).fill(color);
}

/** 米堆圆锥(地上的散米堆),坡度角由休止角决定 */
export class GrainPileView extends Container {
  private cone: Graphics;

  constructor() {
    super();
    this.cone = new Graphics();
    this.addChild(this.cone);
  }

  /** @param baseDiameterCm 堆底直径 @param angleDeg 休止角 */
  update(baseDiameterCm: number, angleDeg: number, grainColor: number, wet: boolean): void {
    const g = this.cone;
    g.clear();
    const base = baseDiameterCm * CM_TO_PX;
    const h = (baseDiameterCm / 2) * Math.tan((angleDeg * Math.PI) / 180) * CM_TO_PX;
    const cx = 0;
    const baseY = 0;
    // 三角锥剖面 + 椭圆底边,模拟立体圆锥
    g.poly([cx - base / 2, baseY, cx, baseY - h, cx + base / 2, baseY]).fill(grainColor);
    g.ellipse(cx, baseY, base / 2, base * 0.09).fill({ color: grainColor, alpha: 0.85 });
    // 坡面纹理线
    g.moveTo(cx - base / 2, baseY).lineTo(cx, baseY - h).stroke({ width: 1.5, color: 0x000000, alpha: 0.18 });
    g.moveTo(cx + base / 2, baseY).lineTo(cx, baseY - h).stroke({ width: 1.5, color: 0x000000, alpha: 0.18 });
    if (wet) {
      g.ellipse(cx, baseY - h * 0.55, base * 0.16, h * 0.12).fill({ color: 0x5d7d8c, alpha: 0.35 });
    }
  }
}

/**
 * 木斛(圆台)。
 * 支持:平量刮平、尖量米尖(锥高随休止角)、踢斛震动、米位高度、倒米填充。
 */
export class HuView extends Container {
  private body: Graphics;
  private grainLayer: Graphics;
  private rim: Graphics;
  /** 0~1 米装到斛身几成 */
  fill = 0;
  /** 震动相位 */
  private shake = 0;
  /** 震波圈动画 0~1,每次踢斛重置 */
  private ring = 0;
  private caseData: BoatCase | null = null;
  /** 布局锚点(抖动在此之上叠加,绝不覆盖) */
  anchorX = 0;
  anchorY = 0;

  constructor() {
    super();
    this.grainLayer = new Graphics();
    this.body = new Graphics();
    this.rim = new Graphics();
    this.addChild(this.grainLayer, this.body, this.rim);
  }

  bind(c: BoatCase): void {
    this.caseData = c;
    this.fill = 0;
    this.shake = 0;
    this.ring = 0;
    this.x = this.anchorX;
    this.y = this.anchorY;
    this.rotation = 0;
    this.draw();
  }

  /** 触发一次踢斛震动 */
  kick(): void {
    this.shake = 1;
    this.ring = 1;
  }

  /** 每帧推进动画,t 为帧间隔秒 */
  tick(t: number): void {
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - t * 1.5);
      const a = this.shake;
      this.x = this.anchorX + Math.sin(a * 46) * 5 * a;
      this.y = this.anchorY + Math.abs(Math.cos(a * 40)) * 2 * a;
      this.rotation = Math.sin(a * 36) * 0.05 * a;
    } else {
      this.x = this.anchorX;
      this.y = this.anchorY;
      this.rotation = 0;
    }
    if (this.ring > 0) this.ring = Math.max(0, this.ring - t * 1.8);
    if (this.caseData) this.draw();
  }

  /** 米装到指定成数 0~1 */
  setFill(f: number): void {
    this.fill = Math.max(0, Math.min(1, f));
  }

  private draw(): void {
    const c = this.caseData;
    this.body.clear();
    this.rim.clear();
    this.grainLayer.clear();
    if (!c) return;

    const hu = HUS[c.params.huId];
    const topW = hu.topDiameter * CM_TO_PX;
    const botW = hu.bottomDiameter * CM_TO_PX;
    // 高度按真实尺寸 ×0.66 轻微透视压缩;米尖锥高用同一系数,保持与物理公式同源
    const VSCALE = 0.66;
    const h = hu.height * CM_TO_PX * VSCALE;
    const topY = -h / 2;
    const botY = h / 2;
    const cx = 0;

    const grain = GRAINS[c.params.grain];

    // ---- 斛内米(按 fill 裁出梯形米位)----
    if (this.fill > 0) {
      const f = this.fill;
      const fY = botY - (botY - topY) * f;
      const fW = botW + (topW - botW) * f;
      const gg = this.grainLayer;
      gg.poly([cx - fW / 2, fY, cx + fW / 2, fY, cx + botW / 2, botY, cx - botW / 2, botY]).fill(grain.color);
      // 米位椭圆面
      gg.ellipse(cx, fY, fW / 2, fW * 0.1).fill({ color: grain.color, alpha: 0.95 });
      // 米粒点
      for (let i = 0; i < 26; i++) {
        const px = ((i * 37) % 100) / 100 - 0.5;
        const py = ((i * 53) % 100) / 100;
        const yy = fY + (botY - fY) * py;
        const ww = botW + (fW - botW) * py;
        gg.circle(cx + px * ww * 0.9, yy, 1.1).fill({ color: grain.darkColor, alpha: 0.7 });
      }

      // ---- 尖量米尖:圆锥,锥高 = 斛口半径 × tan(休止角),与物理公式同源 ----
      if (c.params.mode === 'heaped' && f >= 0.999) {
        const angle = c.params.wet ? grain.angleWet : grain.angleDry;
        // 锥高物理值 × 透视系数 × 视觉放大(仅画面表现,数值仍取物理真值)
        const coneH = coneHeightCm(hu, angle) * CM_TO_PX * VSCALE * 1.5;
        const apexY = topY - coneH;
        // 锥身三角
        gg.poly([cx - topW / 2, topY, cx, apexY, cx + topW / 2, topY]).fill(grain.color);
        // 锥底椭圆(压在斛口内,体现圆锥体量)
        gg.ellipse(cx, topY, topW / 2, topW * 0.09).fill({ color: grain.color, alpha: 0.92 });
        // 坡面棱线
        gg.moveTo(cx - topW / 2, topY).lineTo(cx, apexY).stroke({ width: 1.4, color: 0x000000, alpha: 0.22 });
        gg.moveTo(cx + topW / 2, topY).lineTo(cx, apexY).stroke({ width: 1.4, color: 0x000000, alpha: 0.22 });
        gg.moveTo(cx - topW * 0.26, topY - coneH * 0.45).lineTo(cx, apexY).stroke({
          width: 1,
          color: grain.darkColor,
          alpha: 0.5,
        });
        if (c.params.wet) {
          // 受潮:锥面水色痕,且锥更高
          gg.ellipse(cx, topY - coneH * 0.5, topW * 0.16, coneH * 0.13).fill({ color: 0x5d7d8c, alpha: 0.45 });
          gg.ellipse(cx, topY - coneH * 0.28, topW * 0.1, coneH * 0.08).fill({ color: 0x5d7d8c, alpha: 0.3 });
        }
      }
    }

    // ---- 木斛壁(梯形 + 透视椭圆口沿)----
    const b = this.body;
    b.poly([cx - topW / 2, topY, cx + topW / 2, topY, cx + botW / 2, botY, cx - botW / 2, botY]).fill({
      color: WOOD,
      alpha: 0.92,
    });
    // 板缝
    for (let i = 1; i < 4; i++) {
      const x = -topW / 2 + (topW * i) / 4;
      const xb = -botW / 2 + (botW * i) / 4;
      b.moveTo(cx + x, topY).lineTo(cx + xb, botY).stroke({ width: 1, color: WOOD_DARK, alpha: 0.55 });
    }
    // 铁箍两道
    const band = (yy: number): void => {
      const ww = botW + (topW - botW) * ((botY - yy) / h);
      b.moveTo(cx - ww / 2, yy).lineTo(cx + ww / 2, yy).stroke({ width: 4, color: IRON, alpha: 0.85 });
    };
    band(topY + h * 0.28);
    band(botY - h * 0.22);

    // 口沿与底沿椭圆
    const r = this.rim;
    r.ellipse(cx, topY, topW / 2, topW * 0.1).stroke({ width: 3, color: WOOD_LIGHT });
    r.ellipse(cx, botY, botW / 2, botW * 0.1).stroke({ width: 2.5, color: WOOD_DARK });
    // 踢斛震波圈:从斛底向外扩散
    if (this.ring > 0) {
      const p = 1 - this.ring;
      const rw = botW * (0.5 + p * 0.9);
      r.ellipse(cx, botY + 4, rw / 2, rw * 0.12).stroke({
        width: 2.5 * this.ring,
        color: 0xb3302a,
        alpha: 0.6 * this.ring,
      });
    }
    // 官斛火印
    if (hu.official) {
      drawRoundRect(r, cx - 9, topY + h * 0.52, 18, 14, 2, 0x7a241c);
      r.rect(cx - 6, topY + h * 0.52 + 3, 12, 8).fill({ color: 0xe8d8a8, alpha: 0.85 });
    }
  }
}

/** 刮板:平量时沿斛口刮过的木尺 */
export class ScraperView extends Container {
  private g: Graphics;
  /** 刮行动画进度 0~1,<0 表示停在架上 */
  progress = -1;

  constructor() {
    super();
    this.g = new Graphics();
    this.addChild(this.g);
    this.drawIdle();
  }

  private drawIdle(): void {
    const g = this.g;
    g.clear();
    drawRoundRect(g, -70, -5, 140, 10, 3, WOOD_LIGHT);
    g.rect(-70, -5, 140, 3).fill({ color: 0xd0a06a, alpha: 0.8 });
  }

  /** 启动一次刮行动画 */
  startScrape(): void {
    this.progress = 0;
  }

  tick(t: number, rimWidth: number): boolean {
    if (this.progress < 0) return false;
    this.progress += t * 1.6;
    const p = Math.min(1, this.progress);
    this.x = -rimWidth * 0.9 + rimWidth * 1.8 * p;
    this.visible = true;
    if (p >= 1) {
      this.progress = -1;
      this.visible = false;
      this.x = 0;
      this.drawIdle();
      return true; // 刮完
    }
    return false;
  }
}

/** 漕船:船身、帆、粮袋、水波。整体尺寸以本地坐标原点(桅杆底、船身中部)为锚 */
export class BoatView extends Container {
  private hull: Graphics;
  private sacks: Container;
  private wavePhase = 0;
  /** 布局锚点(浮动在此之上叠加,绝不覆盖) */
  anchorX = 0;
  anchorY = 0;

  constructor() {
    super();
    this.hull = new Graphics();
    this.sacks = new Container();
    this.addChild(this.hull, this.sacks);
    this.drawHull();
  }

  private drawHull(): void {
    const g = this.hull;
    g.clear();
    // 船身(弧形底),本地 y:0 为船舷
    g.poly([-120, -10, 120, -10, 96, 24, -96, 24]).fill(WOOD_DARK);
    g.poly([-120, -10, 120, -10, 114, -2, -114, -2]).fill(WOOD_LIGHT);
    // 船楼
    drawRoundRect(g, -104, -34, 34, 24, 4, 0x6b4423);
    // 桅杆与帆(最高点 y≈−108,完整落在画布内)
    g.rect(-3, -108, 5, 98).fill(WOOD_DARK);
    g.poly([2, -102, 62, -84, 2, -52]).fill(0xe6ddc4);
    g.poly([2, -46, 48, -32, 2, -12]).fill(0xd8ccaa);
    // 龙首(简化)
    g.poly([120, -10, 136, -16, 130, -2]).fill(WOOD);
  }

  setSackCount(n: number, color: number): void {
    this.sacks.removeChildren();
    const shown = Math.min(n, 10);
    for (let i = 0; i < shown; i++) {
      const s = new Graphics();
      const x = -52 + (i % 5) * 26;
      const y = -28 - Math.floor(i / 5) * 16;
      drawRoundRect(s, x, y, 21, 16, 4, color);
      s.rect(x + 3, y + 3, 15, 3).fill({ color: 0x000000, alpha: 0.15 });
      this.sacks.addChild(s);
    }
  }

  tick(t: number): void {
    this.wavePhase += t;
    this.x = this.anchorX;
    this.y = this.anchorY + Math.sin(this.wavePhase * 1.4) * 3;
    this.rotation = Math.sin(this.wavePhase * 0.9) * 0.012;
  }
}

/** 水面波纹条 */
export class WaterView extends Graphics {
  private phase = 0;

  tick(t: number): void {
    this.phase += t * 1.6;
    this.clear();
    this.rect(-500, 0, 1000, 120).fill({ color: WATER, alpha: 0.5 });
    for (let i = 0; i < 7; i++) {
      const y = 14 + i * 16;
      this.moveTo(-500, y);
      for (let x = -500; x <= 500; x += 24) {
        this.lineTo(x, y + Math.sin(this.phase + x * 0.03 + i) * 3);
      }
    }
    this.stroke({ width: 1.5, color: 0x9cc3d8, alpha: 0.6 });
  }
}

/** 衡器(杆秤):复称动作时出现,显示秤砣与秤杆 */
export class ScaleView extends Container {
  private g: Graphics;
  private shown = false;

  constructor() {
    super();
    this.g = new Graphics();
    this.addChild(this.g);
    this.visible = false;
  }

  show(massKg: number, quotaKg: number): void {
    this.shown = true;
    this.visible = true;
    const g = this.g;
    g.clear();
    // 立柱与横杆
    g.rect(-3, -70, 6, 80).fill(WOOD_DARK);
    g.moveTo(-90, -64).lineTo(90, -64).stroke({ width: 4, color: WOOD_LIGHT });
    // 秤盘
    g.ellipse(-60, -44, 34, 8).stroke({ width: 2, color: IRON });
    g.moveTo(-88, -60).lineTo(-60, -44).lineTo(-32, -60).stroke({ width: 1.5, color: IRON });
    // 秤砣位置:超重则外移
    const ratio = Math.max(0.5, Math.min(1.6, massKg / quotaKg));
    const tx = -10 + ratio * 46;
    g.circle(tx, -58, 8).fill(0x3a3a40);
    g.moveTo(tx, -64).lineTo(tx, -50).stroke({ width: 1, color: IRON });
    // 准星
    g.circle(0, -64, 3).fill(0xb3302a);
  }

  hide(): void {
    this.shown = false;
    this.visible = false;
  }

  get isShown(): boolean {
    return this.shown;
  }
}

/** 供 UI 读取:斛身几何容积 L */
export function bodyVolumeOf(huId: string): number {
  return huBodyVolumeLiters(HUS[huId]);
}
