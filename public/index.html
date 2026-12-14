<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
  <title>World Strategy</title>
  <style>
    * {
      box-sizing: border-box;
      user-select: none;
      -webkit-user-select: none;
      -webkit-tap-highlight-color: transparent;
    }

    html, body {
      margin: 0;
      padding: 0;
      width: 100%;
      height: 100dvh;
      background: #0f172a;
      color: #f8fafc;
      font-family: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", Roboto, sans-serif;
      overflow: hidden;
      display: flex;
      flex-direction: column;
    }

    .top-bar {
      position: relative;
      z-index: 20;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 4px;
      padding: 5px 7px;
      background: rgba(15, 23, 42, 0.92);
      border-bottom: 1px solid rgba(255, 255, 255, 0.12);
      flex-shrink: 0;
      font-size: 10.5px;
      font-weight: 700;
    }

    .stat-group {
      display: flex;
      align-items: center;
      gap: 4px;
      flex-wrap: wrap;
    }

    .stat-pill {
      display: inline-flex;
      align-items: center;
      gap: 3px;
      padding: 2px 6px;
      border-radius: 999px;
      background: rgba(30, 41, 59, 0.94);
      border: 1px solid rgba(148, 163, 184, 0.25);
      color: #f1f5f9;
    }

    .stage-wrap {
      position: relative;
      flex: 1;
      width: 100%;
      min-height: 0;
      overflow: hidden;
      touch-action: none;
      background: #c8e3f5;
    }

    #mapCanvas {
      display: block;
      width: 100%;
      height: 100%;
    }

    .hud-banner {
      position: fixed;
      top: 44px;
      left: 8px;
      right: 50px;
      z-index: 25;
      padding: 7px 10px;
      border-radius: 10px;
      background: rgba(15, 23, 42, 0.88);
      backdrop-filter: blur(8px);
      border: 1px solid rgba(255, 255, 255, 0.15);
      pointer-events: none;
    }

    .hud-banner-title {
      font-size: 9.5px;
      font-weight: 800;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: #f59e0b;
      margin-bottom: 1px;
    }

    .hud-banner-text {
      font-size: 11px;
      font-weight: 600;
      color: #f8fafc;
      line-height: 1.25;
    }

    .hud-banner-sub {
      margin-top: 2px;
      font-size: 9.5px;
      color: #cbd5e1;
      display: flex;
      justify-content: space-between;
      gap: 6px;
    }

    .circle-controls {
      position: fixed;
      right: 8px;
      top: 44px;
      z-index: 26;
      display: flex;
      flex-direction: column;
      gap: 5px;
    }

    .circle-btn {
      width: 30px;
      height: 30px;
      border-radius: 50%;
      background: rgba(15, 23, 42, 0.9);
      border: 1px solid rgba(255, 255, 255, 0.2);
      color: #f8fafc;
      font-size: 12px;
      font-weight: 800;
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
    }

    #toast {
      position: fixed;
      top: 108px;
      left: 50%;
      transform: translateX(-50%);
      z-index: 40;
      display: none;
      padding: 5px 11px;
      border-radius: 999px;
      background: rgba(185, 28, 28, 0.95);
      border: 1px solid rgba(254, 202, 202, 0.4);
      color: #ffffff;
      font-size: 11px;
      font-weight: 700;
      max-width: 90vw;
      text-align: center;
    }

    .bottom-dock {
      position: relative;
      z-index: 20;
      background: rgba(15, 23, 42, 0.94);
      border-top: 1px solid rgba(255, 255, 255, 0.12);
      padding: 5px 7px calc(5px + env(safe-area-inset-bottom));
      flex-shrink: 0;
    }

    .tool-strip {
      display: grid;
      grid-template-columns: repeat(7, 1fr);
      gap: 3px;
      margin-bottom: 5px;
    }

    .action-strip {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 4px;
    }

    button, select, input {
      background: rgba(30, 41, 59, 0.95);
      color: #f8fafc;
      border: 1px solid rgba(148, 163, 184, 0.32);
      border-radius: 8px;
      padding: 5px 3px;
      font-size: 10.5px;
      font-weight: 700;
      font-family: inherit;
    }

    button {
      cursor: pointer;
    }

    button.active {
      background: #10b981;
      color: #06281e;
      border-color: #6ee7b7;
    }

    .drawer {
      display: none;
      margin-top: 5px;
      max-height: 22dvh;
      overflow-y: auto;
      background: rgba(30, 41, 59, 0.96);
      border: 1px solid rgba(148, 163, 184, 0.35);
      border-radius: 10px;
      padding: 7px 8px;
      font-size: 11px;
    }

    .drawer.open {
      display: block;
    }

    .drawer-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      padding: 4px 0;
      border-bottom: 1px solid rgba(148, 163, 184, 0.18);
    }

    .status-line {
      margin-top: 4px;
      font-size: 10px;
      color: #cbd5e1;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
  </style>
</head>
<body>
  <header class="top-bar">
    <div class="stat-group">
      <span class="stat-pill">Резерв: <b id="troops">1 000</b></span>
      <span class="stat-pill">В атаке: <b id="attackingTroops">0</b></span>
      <span class="stat-pill">$<b id="money">950</b></span>
      <span class="stat-pill">Тв: <b id="goods">25</b></span>
    </div>
    <div class="stat-group">
      <span class="stat-pill">Ур.<b id="weapon">1</b></span>
      <span class="stat-pill" id="portBadge">Порт: Нет</span>
    </div>
  </header>

  <div class="hud-banner">
    <div class="hud-banner-title">WORLD COMMAND</div>
    <div class="hud-banner-text" id="bannerText">Нажмите на сушу на карте, чтобы разместить стартовый район.</div>
    <div class="hud-banner-sub">
      <span id="bannerMode">Режим: Наступление</span>
      <span id="bannerZoom">Масштаб: 100%</span>
    </div>
  </div>

  <div class="circle-controls">
    <button class="circle-btn" id="zoomResetBtn" title="Сброс масштаба">1x</button>
    <button class="circle-btn" id="panQuickBtn" title="Перемещение карты">⌖</button>
  </div>

  <div id="toast"></div>

  <main class="stage-wrap">
    <canvas id="mapCanvas"></canvas>
  </main>

  <footer class="bottom-dock">
    <div class="tool-strip">
      <button data-tool="pan">Карта</button>
      <button data-tool="attack" class="active">Атака</button>
      <button data-tool="spawn">Спавн</button>
      <button data-tool="city">Город</button>
      <button data-tool="factory">Завод</button>
      <button data-tool="port">Порт</button>
      <button data-tool="infra">Связь</button>
    </div>

    <div class="action-strip">
      <span style="font-size:10.5px;font-weight:700;color:#e2e8f0;">Сила: <b id="ratioValue">45%</b></span>
      <input id="ratioSlider" type="range" min="15" max="85" step="5" value="45" style="width:78px;">
      <button id="upgradeWeaponBtn">Оружие</button>
      <button id="tradeDrawerBtn">Торг</button>
      <button id="allyDrawerBtn">Союз</button>
    </div>

    <div class="drawer" id="drawer"></div>
    <div class="status-line" id="logLine">Ожидание действий на карте...</div>
  </footer>

  <script src="/socket.io/socket.io.js"></script>
  <script src="/client.js"></script>
</body>
</html>
