import assert from "node:assert/strict";
import test from "node:test";
import { loadModule } from "./helpers/loadModule.js";

const moduleUrl = new URL("../src/utils/imageExport.js", import.meta.url);

const createHarness = ({
  userAgent,
  userAgentData = { mobile: false },
  maxTouchPoints = 0,
  share,
  canShare,
}) => {
  const links = [];
  const revoked = [];
  const shared = [];
  const calls = { canShare: 0 };

  const document = {
    createElement(tag) {
      const link = {
        tag,
        style: {},
        clicked: false,
        click() {
          this.clicked = true;
        },
      };
      links.push(link);
      return link;
    },
    body: {
      children: [],
      appendChild(el) {
        this.children.push(el);
        el.connected = true;
      },
      removeChild(el) {
        this.children = this.children.filter((item) => item !== el);
        el.connected = false;
      },
    },
  };

  const navigator = {
    userAgent,
    userAgentData,
    maxTouchPoints,
    canShare(payload) {
      calls.canShare += 1;
      return canShare ? canShare(payload) : false;
    },
  };
  if (share) {
    navigator.share = (payload) => {
      shared.push(payload);
      return share(payload);
    };
  }

  const globals = {
    navigator,
    document,
    File,
    Blob,
    URL: {
      createObjectURL: () => "blob:test",
      revokeObjectURL: (url) => revoked.push(url),
    },
    setTimeout: (fn) => {
      fn();
      return 0;
    },
  };

  return { globals, links, revoked, shared, calls, document };
};

const createCanvas = () => ({
  toBlob(callback, type) {
    callback(new Blob(["img"], { type }));
  },
  toDataURL() {
    return "data:image/png;base64,test";
  },
});

test("desktop Edge downloads the PNG instead of opening the system share dialog", async () => {
  const harness = createHarness({
    userAgent:
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 Edg/120.0.0.0",
    userAgentData: { mobile: false },
    share: () => {
      throw new Error("desktop must not call navigator.share");
    },
    canShare: () => true,
  });
  const { downloadCanvasAsImage } = await loadModule(
    moduleUrl,
    {},
    harness.globals,
  );

  downloadCanvasAsImage(createCanvas(), "蟠桃园敌方信息.png");

  assert.equal(harness.shared.length, 0);
  assert.equal(harness.calls.canShare, 0);
  assert.equal(harness.links.length, 1);
  const link = harness.links[0];
  assert.equal(link.download, "蟠桃园敌方信息.png");
  assert.equal(link.href, "blob:test");
  assert.equal(link.clicked, true);
  assert.equal(link.connected, false);
  assert.deepEqual(harness.revoked, ["blob:test"]);
});

test("mobile browsers still use native file share when available", async () => {
  const harness = createHarness({
    userAgent:
      "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36",
    userAgentData: { mobile: true },
    share: () => Promise.resolve(),
    canShare: () => true,
  });
  const { downloadCanvasAsImage } = await loadModule(
    moduleUrl,
    {},
    harness.globals,
  );

  downloadCanvasAsImage(createCanvas(), "蟠桃园敌方信息.png");

  assert.equal(harness.shared.length, 1);
  assert.equal(harness.shared[0].files[0].name, "蟠桃园敌方信息.png");
  assert.equal(harness.shared[0].files[0].type, "image/png");
  assert.equal(harness.links.length, 0);
});

test("mobile browsers fall back to download when native share is rejected", async () => {
  const harness = createHarness({
    userAgent:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
    userAgentData: undefined,
    maxTouchPoints: 5,
    share: () =>
      Promise.reject(
        Object.assign(new Error("share denied"), { name: "NotAllowedError" }),
      ),
    canShare: () => true,
  });
  const { downloadCanvasAsImage } = await loadModule(
    moduleUrl,
    {},
    harness.globals,
  );

  downloadCanvasAsImage(createCanvas(), "蟠桃园敌方信息.png");
  await new Promise((resolve) => setImmediate(resolve));

  assert.equal(harness.shared.length, 1);
  assert.equal(harness.links.length, 1);
  assert.equal(harness.links[0].clicked, true);
  assert.equal(harness.links[0].download, "蟠桃园敌方信息.png");
});
