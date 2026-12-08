const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const Module = require("node:module");

let tick;
const originalInterval = global.setInterval;
const originalClear = global.clearInterval;
const originalNow = Date.now;
let time = 10000;
global.setInterval = callback => { tick = callback; return 1; };
global.clearInterval = () => {};
Date.now = () => time;

const ipcMain = new EventEmitter();
let nextId = 0;
class FakeWindow extends EventEmitter {
  constructor(options) {
    super();
    this.bounds = { x: options.x, y: options.y, width: options.width, height: options.height };
    this.visible = false;
    this.destroyed = false;
    this.webContents = new EventEmitter();
    this.webContents.id = ++nextId;
    this.webContents.mainFrame = {};
    this.webContents.send = (_channel, payload) => { this.lastRender = payload; };
    this.webContents.setWindowOpenHandler = () => {};
    FakeWindow.last = this;
  }
  setMenuBarVisibility() {}
  loadURL() { return Promise.resolve(); }
  showInactive() { this.visible = true; }
  hide() { this.visible = false; }
  isVisible() { return this.visible; }
  isDestroyed() { return this.destroyed; }
  getBounds() { return { ...this.bounds }; }
  setPosition(x, y) { this.bounds.x = x; this.bounds.y = y; }
  setBounds(bounds) { this.bounds = { ...bounds }; }
  close() { this.destroyed = true; this.emit("closed"); }
  destroy() { this.close(); }
}
const area = { x: 0, y: 0, width: 800, height: 600 };
const electron = { BrowserWindow: FakeWindow, ipcMain, Menu: { buildFromTemplate: () => ({ popup() {} }) }, screen: { getPrimaryDisplay: () => ({ workArea: area }), getDisplayMatching: () => ({ workArea: area }), getDisplayNearestPoint: () => ({ workArea: area }), getCursorScreenPoint: () => ({ x: 50, y: 300 }) } };
const oldLoad = Module._load;
Module._load = function (request, ...args) { return request === "electron" ? electron : oldLoad.call(this, request, ...args); };

try {
  const engine = require("../electron-dist/pet-window.js");
  assert.equal(engine.showPet("robot").visible, true);
  const robot = FakeWindow.last;
  const before = robot.bounds.x;
  time += 1000;
  tick();
  assert.ok(robot.bounds.x < before, "robot moves left across the desktop");
  assert.equal(robot.lastRender.state, "walk");
  robot.bounds.x = 0;
  time += 40;
  tick();
  assert.equal(robot.lastRender.facing, 1, "robot turns at the screen edge");
  engine.toggleSleepAll();
  const sleepingX = robot.bounds.x;
  time += 40;
  tick();
  assert.equal(robot.bounds.x, sleepingX, "sleeping robot stops moving");
  assert.equal(robot.lastRender.state, "sleep");
  engine.toggleSleepAll();
  engine.setChaseMouse(true);
  robot.bounds.x = 400;
  time += 40;
  tick();
  assert.ok(robot.bounds.x < 400, "chase moves toward the mouse");
  engine.setChaseMouse(false);
  const event = { sender: robot.webContents, senderFrame: robot.webContents.mainFrame };
  ipcMain.emit("pet:overlay-click", event);
  assert.equal(robot.lastRender.state, "happy", "click triggers a reaction");
  ipcMain.emit("pet:overlay-drag-start", event, { offsetX: 20, offsetY: 20 });
  ipcMain.emit("pet:overlay-drag-move", event, { screenX: 400, screenY: 200 });
  assert.equal(robot.bounds.x, 380, "drag follows the pointer");
  ipcMain.emit("pet:overlay-drag-end", event);
  assert.equal(robot.lastRender.state, "fall");
  assert.equal(engine.addPet("dog").count, 2, "multiple characters can run");
  assert.equal(engine.hidePet().visible, false);
  engine.closePet();
  assert.equal(engine.petState().count, 0);
  console.log("Desktop movement, turning, chase, sleep, reaction, drag, multiple pets and hide: OK");
} finally {
  Module._load = oldLoad;
  global.setInterval = originalInterval;
  global.clearInterval = originalClear;
  Date.now = originalNow;
}
