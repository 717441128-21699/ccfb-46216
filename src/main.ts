import { App } from './ui/App.ts';

const canvas = document.getElementById('stage') as HTMLCanvasElement | null;
if (!canvas) throw new Error('找不到舞台画布 #stage');

App.start(canvas).catch((err) => {
  console.error(err);
  const host = document.getElementById('panel-host');
  if (host) host.innerHTML = '<p class="bad">画面初始化失败,请检查浏览器是否支持 WebGL。</p>';
});
