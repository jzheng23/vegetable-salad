/**
 * Tiny Chrome DevTools Protocol helper used only by the local visual browser
 * checks. Run Node with --experimental-websocket (Node 20).
 */
import fs from "node:fs/promises";
import path from "node:path";

export class BrowserSession {
  static async open(port, url = "about:blank") {
    const endpoint = `http://127.0.0.1:${port}/json/new?${encodeURIComponent(url)}`;
    const response = await fetch(endpoint, { method: "PUT" });
    if (!response.ok) throw new Error(`Could not create a browser target (${response.status}).`);
    const target = await response.json();
    const session = new BrowserSession(port, target);
    await session._connect();
    return session;
  }

  constructor(port, target) {
    this.port = port;
    this.target = target;
    this.ws = null;
    this.nextId = 1;
    this.pending = new Map();
    this.handlers = new Map();
    this.console = [];
    this.exceptions = [];
    this.responses = [];
  }

  async _connect() {
    this.ws = new WebSocket(this.target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("Timed out opening the browser WebSocket.")), 8000);
      this.ws.addEventListener("open", () => {
        clearTimeout(timer);
        resolve();
      });
      this.ws.addEventListener("error", () => {
        clearTimeout(timer);
        reject(new Error("The browser WebSocket failed to open."));
      });
    });
    this.ws.addEventListener("message", (event) => this._onMessage(event.data));
    this.ws.addEventListener("close", () => {
      for (const { reject } of this.pending.values()) reject(new Error("Browser connection closed."));
      this.pending.clear();
    });
    await this.send("Page.enable");
    await this.send("Runtime.enable");
    await this.send("Log.enable");
    await this.send("Network.enable");
    this.on("Runtime.consoleAPICalled", (params) => {
      if (params.type === "error" || params.type === "warning") {
        this.console.push({ type: params.type, text: params.args.map((arg) => arg.value ?? arg.description ?? "").join(" ") });
      }
    });
    this.on("Runtime.exceptionThrown", (params) => {
      this.exceptions.push(params.exceptionDetails?.exception?.description ?? params.exceptionDetails?.text ?? "Unknown exception");
    });
    this.on("Network.responseReceived", (params) => {
      this.responses.push({ url: params.response.url, status: params.response.status, mime: params.response.mimeType });
    });
  }

  _onMessage(raw) {
    let message;
    try {
      message = JSON.parse(typeof raw === "string" ? raw : raw.toString());
    } catch {
      return;
    }
    if (message.id) {
      const pending = this.pending.get(message.id);
      if (!pending) return;
      this.pending.delete(message.id);
      if (message.error) pending.reject(new Error(`${pending.method}: ${message.error.message}`));
      else pending.resolve(message.result);
      return;
    }
    if (message.method) {
      for (const handler of this.handlers.get(message.method) ?? []) handler(message.params);
    }
  }

  on(method, handler) {
    if (!this.handlers.has(method)) this.handlers.set(method, []);
    this.handlers.get(method).push(handler);
  }

  send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = this.nextId++;
      this.pending.set(id, { resolve, reject, method });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async evaluate(expression) {
    const response = await this.send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
      userGesture: true,
    });
    if (response.exceptionDetails) {
      throw new Error(response.exceptionDetails.exception?.description ?? response.exceptionDetails.text ?? "Browser evaluation failed.");
    }
    return response.result.value;
  }

  sleep(milliseconds) {
    return new Promise((resolve) => setTimeout(resolve, milliseconds));
  }

  async viewport(width, height, { mobile = false, deviceScaleFactor = mobile ? 2 : 1, touch = false } = {}) {
    await this.send("Emulation.setDeviceMetricsOverride", {
      width,
      height,
      deviceScaleFactor,
      mobile,
      screenWidth: width,
      screenHeight: height,
    });
    await this.send("Emulation.setTouchEmulationEnabled", { enabled: touch, maxTouchPoints: touch ? 2 : 1 });
    await this.send("Emulation.setEmitTouchEventsForMouse", { enabled: false });
  }

  async navigate(url) {
    await this.send("Page.navigate", { url });
    await this.sleep(120);
    await this.waitFor(`location.href === ${JSON.stringify(url)} && document.readyState === 'complete'`, 10000);
    await this.sleep(500);
  }

  async setMotionPreference(value = "no-preference") {
    await this.send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-motion", value }],
    });
  }

  async reload() {
    await this.send("Page.reload", { ignoreCache: true });
    await this.sleep(120);
    await this.waitFor("document.readyState === 'complete'", 10000);
    await this.sleep(500);
  }

  async waitFor(expression, timeout = 10000, interval = 80) {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      try {
        if (await this.evaluate(expression)) return true;
      } catch {
        // The execution context can briefly disappear during a navigation.
      }
      await this.sleep(interval);
    }
    throw new Error(`Timed out waiting for: ${expression}`);
  }

  async screenshot(filePath, { fullPage = false } = {}) {
    let params = { format: "png", fromSurface: true, captureBeyondViewport: fullPage };
    if (fullPage) {
      const metrics = await this.send("Page.getLayoutMetrics");
      const size = metrics.cssContentSize;
      params.clip = { x: 0, y: 0, width: size.width, height: size.height, scale: 1 };
    }
    const result = await this.send("Page.captureScreenshot", params);
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, Buffer.from(result.data, "base64"));
  }

  async mouseClick(x, y) {
    await this.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
    await this.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", buttons: 1, clickCount: 1 });
    await this.send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", buttons: 0, clickCount: 1 });
  }

  async mouseDrag(x1, y1, x2, y2, steps = 6) {
    await this.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: x1, y: y1 });
    await this.send("Input.dispatchMouseEvent", { type: "mousePressed", x: x1, y: y1, button: "left", buttons: 1, clickCount: 1 });
    for (let index = 1; index <= steps; index += 1) {
      const ratio = index / steps;
      await this.send("Input.dispatchMouseEvent", {
        type: "mouseMoved",
        x: x1 + (x2 - x1) * ratio,
        y: y1 + (y2 - y1) * ratio,
        button: "left",
        buttons: 1,
      });
      await this.sleep(15);
    }
    await this.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: x2, y: y2, button: "left", buttons: 0, clickCount: 1 });
  }

  async touchTap(x, y) {
    await this.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y, id: 1 }] });
    await this.sleep(35);
    await this.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  }

  async touchSwipe(x1, y1, x2, y2) {
    await this.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: x1, y: y1, id: 1 }] });
    for (let index = 1; index <= 6; index += 1) {
      const ratio = index / 6;
      await this.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x: x1 + (x2 - x1) * ratio, y: y1 + (y2 - y1) * ratio, id: 1 }],
      });
      await this.sleep(14);
    }
    await this.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  }

  async key(key, code = key) {
    await this.send("Input.dispatchKeyEvent", { type: "rawKeyDown", key, code });
    await this.send("Input.dispatchKeyEvent", { type: "keyUp", key, code });
  }

  async close() {
    try {
      await fetch(`http://127.0.0.1:${this.port}/json/close/${this.target.id}`);
    } catch {
      // The browser may already be gone.
    }
    this.ws?.close();
  }
}
