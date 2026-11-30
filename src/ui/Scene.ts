/**
 * 场景基类:每个页面一只 PIXI 容器 + 一块 HTML 信息面板。
 */
import { Container, Graphics } from 'pixi.js';
import type { GameState } from '../sim/game.ts';

export abstract class Scene extends Container {
  protected panel: HTMLDivElement;
  protected bg: Graphics;
  protected state: GameState;
  protected stageWidth: number;
  protected stageHeight: number;

  constructor(state: GameState, width: number, height: number) {
    super();
    this.state = state;
    this.stageWidth = width;
    this.stageHeight = height;
    this.bg = new Graphics();
    this.addChild(this.bg);
    this.panel = document.createElement('div');
    this.panel.className = 'scene-panel';
  }

  /** 进入场景:挂 HTML 面板、首次绘制 */
  enter(): void {
    const host = document.getElementById('panel-host');
    if (host) host.innerHTML = '';
    host?.appendChild(this.panel);
    this.visible = true;
    this.onEnter();
    this.refreshPanel();
  }

  /** 离开场景:移除 HTML 面板 */
  exit(): void {
    this.panel.remove();
    this.visible = false;
    this.onExit();
  }

  protected onEnter(): void {}
  protected onExit(): void {}
  abstract refreshPanel(): void;

  /** 帧回调,t 为秒 */
  tick(_t: number): void {}

  protected paintSky(color: number): void {
    this.bg.clear();
    this.bg.rect(0, 0, this.stageWidth, this.stageHeight).fill(color);
  }
}

/** 简易按钮工厂(HTML 按钮挂在面板内) */
export function makeButton(label: string, onClick: () => void, primary = false): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.className = primary ? 'btn btn-primary' : 'btn';
  btn.textContent = label;
  btn.addEventListener('click', onClick);
  return btn;
}

export function makeRow(label: string, value: string, accent = ''): string {
  return `<div class="row"><span class="k">${label}</span><span class="v ${accent}">${value}</span></div>`;
}
