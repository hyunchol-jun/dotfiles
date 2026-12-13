import { chromium } from "playwright-core";

const CHROME = process.env.TOUR_CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

export async function startTour({ name, mode = process.env.TOUR_MODE ?? "auto" } = {}) {
  const browser = await chromium.launch({ executablePath: CHROME, headless: false, args: ["--start-maximized"] });
  const context = await browser.newContext({ viewport: null, bypassCSP: true });
  let n = 0;
  const results = [];
  const log = (s) => console.log(`${new Date().toISOString().slice(11, 19)} ${s}`);
  log(`tour "${name}" in ${mode} mode`);

  async function newPage() {
    const p = await context.newPage();
    p.setDefaultTimeout(30000);
    return p;
  }

  async function render(page, card) {
    await page.evaluate((card) => {
      let host = document.getElementById("guided-tour-host");
      if (!host) {
        host = document.createElement("div");
        host.id = "guided-tour-host";
        host.attachShadow({ mode: "open" });
        document.documentElement.append(host);
      }
      window.__tourChoice = null;
      const corner = window.__tourCorner ?? "right";
      const tone = { info: "#8ab4ff", you: "#c39bff", pass: "#3ddc84", fail: "#ff6b6b", done: "#3ddc84" }[card.tone];
      const esc = (s) => String(s ?? "").replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);
      const para = (s) => esc(s).replace(/\n/g, "<br>");
      host.shadowRoot.innerHTML = `
        <style>
          .box{position:fixed;${corner}:24px;bottom:32px;width:400px;max-height:calc(100vh - 80px);overflow:auto;box-sizing:border-box;z-index:2147483647;background:#14161a;color:#f2f2f2;border-radius:12px;padding:16px 18px 18px;font:14px/1.5 -apple-system,BlinkMacSystemFont,sans-serif;box-shadow:0 12px 36px rgba(0,0,0,.4)}
          .lab{color:${tone};font-weight:700;font-size:11px;letter-spacing:.06em;text-transform:uppercase;display:flex;justify-content:space-between}
          .t{font-weight:600;font-size:16px;margin:4px 0 6px}
          .b{opacity:.92}
          .you{margin-top:10px;padding:8px 10px;border-left:3px solid #c39bff;background:#1f1a2b;border-radius:6px}
          .acts{display:flex;gap:8px;margin-top:12px;flex-wrap:wrap}
          button{font:600 13px -apple-system,sans-serif;border-radius:8px;padding:7px 12px;cursor:pointer;border:1px solid #444;background:#24272d;color:#eee}
          button.main{background:#f2f2f2;color:#111;border-color:#f2f2f2}
          .flip{background:none;border:none;color:#888;padding:0;font-size:11px;cursor:pointer}
        </style>
        <div class="box" role="region" aria-label="Guided tour">
          <div class="lab"><span>${esc(card.label)}</span><button class="flip" data-flip>move ⇆</button></div>
          <div class="t">${esc(card.title)}</div>
          <div class="b">${para(card.body)}</div>
          ${card.you ? `<div class="you"><b>Your turn:</b> ${para(card.you)}</div>` : ""}
          <div class="acts">${card.buttons.map((b, i) => `<button class="${i === 0 ? "main" : ""}" data-choice="${esc(b.id)}">${esc(b.text)}</button>`).join("")}</div>
        </div>`;
      host.shadowRoot.querySelectorAll("[data-choice]").forEach((el) =>
        el.addEventListener("click", () => {
          window.__tourChoice = el.getAttribute("data-choice");
        }),
      );
      host.shadowRoot.querySelector("[data-flip]").addEventListener("click", () => {
        window.__tourCorner = (window.__tourCorner ?? "right") === "right" ? "left" : "right";
        const box = host.shadowRoot.querySelector(".box");
        box.style.right = window.__tourCorner === "right" ? "24px" : "";
        box.style.left = window.__tourCorner === "left" ? "24px" : "";
      });
    }, card);
  }

  async function ask(page, card) {
    await page.bringToFront();
    await render(page, card);
    if (process.env.TOUR_AUTOPRESS === "1") {
      await page.waitForTimeout(400);
      return card.buttons.some((b) => b.id === "skip") ? "skip" : card.buttons[0].id;
    }
    for (;;) {
      if (page.isClosed() || !browser.isConnected()) {
        log("browser closed: tour stopped");
        process.exit(0);
      }
      await page.waitForTimeout(300).catch(() => {});
      const state = await page
        .evaluate(() => ({ choice: window.__tourChoice ?? null, shown: !!document.getElementById("guided-tour-host") }))
        .catch(() => ({ choice: null, shown: false }));
      if (state.choice) return state.choice;
      if (!state.shown) {
        await page.waitForLoadState("domcontentloaded").catch(() => {});
        await render(page, card).catch(() => {});
      }
    }
  }

  async function mark(target) {
    if (!target) return;
    await target.first().scrollIntoViewIfNeeded().catch(() => {});
    await target
      .first()
      .evaluate((e) => {
        e.style.outline = "3px solid #ff9f1c";
        e.style.outlineOffset = "3px";
      })
      .catch(() => {});
  }

  async function unmark(target) {
    if (!target) return;
    await target.first().evaluate((e) => { e.style.outline = ""; e.style.outlineOffset = ""; }).catch(() => {});
  }

  async function judge(page, title, verify, pass, fail) {
    if (!verify) return true;
    let ok = false;
    let detail = "";
    try {
      const r = await verify();
      ok = typeof r === "object" && r !== null ? !!r.ok : !!r;
      detail = typeof r === "object" && r !== null ? (r.detail ?? "") : "";
    } catch (e) {
      detail = String(e?.message ?? e).split("\n")[0];
    }
    results.push({ step: n, title, ok });
    log(`  ${ok ? "PASS" : "FAIL"} ${title}${detail ? ` (${detail})` : ""}`);
    return { ok, text: [ok ? pass : fail, detail].filter(Boolean).join("\n") };
  }

  async function step(page, s) {
    n += 1;
    const target = s.target ? s.target() : null;
    log(`STEP ${n}: ${s.title}`);
    for (;;) {
      await mark(target);
      const manual = mode === "manual" && s.instruct;
      const buttons = !s.doIt
        ? [{ id: "next", text: "Proceed" }]
        : manual
          ? [{ id: "did", text: "I did it" }, { id: "auto", text: "Do it for me" }]
          : [{ id: "auto", text: "Proceed" }, ...(s.instruct ? [{ id: "self", text: "Let me do it" }] : [])];
      let choice = await ask(page, { label: `Step ${n}`, title: s.title, body: s.explain, you: manual ? s.instruct : null, tone: manual ? "you" : "info", buttons });
      if (choice === "self") {
        choice = await ask(page, { label: `Step ${n} · your turn`, title: s.title, body: s.explain, you: s.instruct, tone: "you", buttons: [{ id: "did", text: "I did it" }, { id: "auto", text: "Do it for me" }] });
      }
      await unmark(target);
      let broke = null;
      try {
        if (choice === "auto" && s.doIt) await s.doIt();
        if (s.settle) await s.settle();
        else await page.waitForTimeout(800);
      } catch (e) {
        broke = String(e?.message ?? e).split("\n")[0];
        log(`  ERROR ${s.title}: ${broke}`);
      }
      const verdict = broke
        ? (results.push({ step: n, title: s.title, ok: false }), { ok: false, text: `${s.fail ?? "The step did not finish."}\n${broke}` })
        : await judge(page, s.title, s.verify, s.pass, s.fail);
      if (verdict === true) return true;
      if (verdict.ok) {
        await ask(page, { label: "✓ Looks right", title: s.title, body: verdict.text, tone: "pass", buttons: [{ id: "next", text: "Proceed" }] });
        return true;
      }
      const again = await ask(page, {
        label: "✗ Not as expected",
        title: s.title,
        body: verdict.text,
        tone: "fail",
        buttons: [{ id: "retry", text: "Try again" }, { id: "skip", text: "Skip" }],
      });
      if (again === "skip") return false;
      results.pop();
    }
  }

  async function explain(page, title, body) {
    n += 1;
    log(`STEP ${n}: ${title}`);
    await ask(page, { label: `Step ${n}`, title, body, tone: "info", buttons: [{ id: "next", text: "Proceed" }] });
  }

  async function finish(page, body = "") {
    const passed = results.filter((r) => r.ok).length;
    const failed = results.filter((r) => !r.ok);
    const summary = `${passed} of ${results.length} checks passed.${failed.length ? `\nNot as expected: ${failed.map((f) => `step ${f.step} (${f.title})`).join(", ")}.` : ""}${body ? `\n\n${body}` : ""}`;
    log(`DONE: ${summary.replace(/\n/g, " ")}`);
    await ask(page, { label: "Tour finished", title: name, body: summary, tone: failed.length ? "fail" : "done", buttons: [{ id: "close", text: "Close the browser" }] });
    await browser.close();
    return results;
  }

  return { browser, context, newPage, step, explain, finish, mode };
}
