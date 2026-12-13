import { startTour } from "../tour.mjs";

const SITE = process.env.SITE ?? "http://127.0.0.1:18781";
const DESK = process.env.DESK ?? "http://127.0.0.1:18782";
const REPLY = `Scheduled for Monday (tour ${new Date().toISOString().slice(11, 16)}).`;

const t = await startTour({ name: "OpsForce Agents and change requests" });
const p = await t.newPage();
const main = () => p.locator("main");
const row = (name) => p.locator("main article").filter({ has: p.getByRole("heading", { name, exact: false }) }).first();
const answers = () => p.locator("details summary", { hasText: "What I read" }).count();
async function waitAnswer(before, ms = 90000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if ((await answers()) > before) return true;
    await p.waitForTimeout(1500);
  }
  return false;
}

await p.goto(`${SITE}/signin`);
await t.step(p, {
  title: "Sign in as Ben",
  explain:
    "This is a local copy of the OpsForce customer app with the Agents pages and change requests. Everyone at a customer is an Admin for now. Ben is a test person who owns some agents and not others.",
  instruct: "Click “Ben” if the sign-in page lists him. A local copy sometimes lists only other test people; then press “Do it for me” and the tour signs you in as Ben.",
  doIt: () =>
    p.evaluate(() => {
      const f = document.querySelector("form.bare__dev");
      const i = document.createElement("input");
      i.type = "hidden";
      i.name = "who";
      i.value = "ben";
      f.append(i);
      f.submit();
    }),
  settle: () => p.waitForURL((u) => !u.pathname.startsWith("/signin") && !u.pathname.startsWith("/auth")),
  verify: () => !p.url().includes("/signin"),
  pass: "Signed in.",
  fail: "Still on the sign-in page.",
});

await p.goto(`${SITE}/#/agents`);
await p.waitForTimeout(3000);
await t.explain(
  p,
  "The Agents list",
  "Customers get “Agents” in the top nav. Each row: health, what it does, its state, its owner, the systems it reads.\n\nOwner buttons (Pause or Start, Check now, Schedule, Change owner) show only on agents you own. On other agents you see “Only <owner> can change it”.",
);

await t.step(p, {
  title: "Search",
  explain: "Search matches an agent's name, owner or connected system.",
  instruct: "Type “stock” in the search box.",
  target: () => p.getByRole("searchbox"),
  doIt: () => p.getByRole("searchbox").first().fill("stock"),
  verify: async () => {
    const n = await main().locator("article").count();
    return { ok: n === 2, detail: `${n} agents shown.` };
  },
  pass: "Only Ben's and Ada's stock answers are left.",
  fail: "Expected exactly 2 agents.",
});
await p.getByRole("searchbox").first().fill("");

await t.step(p, {
  title: "Pause an agent you own",
  explain: "“Ben's stock answers” belongs to Ben, so it has Pause. Pausing stops it at once and is recorded in its activity.",
  instruct: "Press Pause on “Ben's stock answers” (confirm if asked), then reload the page.",
  target: () => row("Ben's stock answers").getByRole("button", { name: /^Pause$/ }),
  doIt: async () => {
    await row("Ben's stock answers").getByRole("button", { name: /^Pause$/ }).click();
    await p.waitForTimeout(1000);
    const d = p.getByRole("dialog");
    if (await d.count()) await d.getByRole("button", { name: /Pause/ }).click();
    await p.waitForTimeout(1500);
    await p.reload();
  },
  settle: () => p.waitForTimeout(4000),
  verify: async () => (await row("Ben's stock answers").getByRole("button", { name: /^Start/ }).count()) === 1,
  pass: "After a reload the row shows Start: the pause was saved on the server.",
  fail: "No Start button on the row.",
});

await t.step(p, {
  title: "Start it again",
  explain: "A customer can start an agent that someone paused (approved 12-13). Agents Implentio staff turned off stay staff-only.",
  instruct: "Press Start on “Ben's stock answers” (confirm if asked), then reload.",
  target: () => row("Ben's stock answers").getByRole("button", { name: /^Start/ }),
  doIt: async () => {
    await row("Ben's stock answers").getByRole("button", { name: /^Start/ }).click();
    await p.waitForTimeout(1000);
    const d = p.getByRole("dialog");
    if (await d.count()) await d.getByRole("button", { name: /Start/ }).click();
    await p.waitForTimeout(1500);
    await p.reload();
  },
  settle: () => p.waitForTimeout(4000),
  verify: async () => (await row("Ben's stock answers").getByRole("button", { name: /^Pause$/ }).count()) === 1,
  pass: "Pause is back: the agent is on again.",
  fail: "Pause did not come back.",
});

await t.step(p, {
  title: "An agent staff turned off",
  explain: "“Old inventory check” was turned off by Implentio staff. Customers can't turn it on; the row says staff do it.",
  target: () => row("Old inventory check"),
  verify: async () => {
    const text = await row("Old inventory check").innerText();
    const off = /\bOff\b/.test(text);
    const start = await row("Old inventory check").getByRole("button", { name: /^Start/ }).count();
    return { ok: off && start === 0, detail: off ? "" : "This copy shows the agent as not turned off by staff, so the tour data is wrong, not the app." };
  },
  pass: "It shows Off, with no Start button: only staff can turn it on.",
  fail: "Expected Off with no Start button.",
});

await t.step(p, {
  title: "Open the agent page",
  explain: "Every agent has a full page: the header with the owner's buttons, the Assistant built in and scoped to this agent, then last run, recipe, activity and versions.",
  instruct: "Click “Open agent” on “Ben's stock answers”.",
  target: () => row("Ben's stock answers").getByRole("link", { name: /Open agent/ }),
  doIt: () => row("Ben's stock answers").getByRole("link", { name: /Open agent/ }).click(),
  settle: () => p.waitForTimeout(4000),
  verify: () => /#\/agents\/ben-stock-answers/.test(p.url()),
  pass: "On the agent page.",
  fail: "Not on Ben's agent page.",
});

let before = await answers();
await t.step(p, {
  title: "Ask a starter question",
  explain: "Starter questions show while the chat is empty. The real model writes the answer from this agent's facts; it takes 10 to 30 seconds.",
  instruct: "Click “How is Ben's stock answers doing?” and wait for the answer.",
  target: () => p.getByRole("button", { name: /How is Ben's stock answers doing/ }),
  doIt: () => p.getByRole("button", { name: /How is Ben's stock answers doing/ }).click(),
  settle: () => waitAnswer(before),
  verify: async () => (await answers()) > before,
  pass: "A real answer about this agent appeared.",
  fail: "No answer yet.",
});

await t.step(p, {
  title: "What I read, and no Pin",
  explain: "Under each answer, “What I read” lists what the Assistant looked at (this agent's facts, and any tool it used), so you can see what the answer is based on. There is no “Pin this answer” here: customers have no page that lists pins.",
  target: () => p.getByText(/What I read/).last(),
  verify: async () => (await p.getByRole("button", { name: /Pin this answer/ }).count()) === 0,
  pass: "No Pin button in the agent chat.",
  fail: "A Pin this answer button is showing.",
});

before = await answers();
await t.step(p, {
  title: "Ask Implentio for a change",
  explain: "Customers can't edit agents themselves. Schedule and Change owner start a chat message; the Assistant asks what you want, then drafts a request card. Nothing is sent until you press Send.",
  instruct: "Press the “Schedule: …” button in the header, then answer the Assistant with “Every weekday at 8am”.",
  target: () => p.getByRole("button", { name: /^Schedule/ }),
  doIt: async () => {
    await p.getByRole("button", { name: /^Schedule/ }).first().click();
    await waitAnswer(before);
    const mid = await answers();
    await p.getByPlaceholder(/Ask about/).fill("Every weekday at 8am");
    await p.getByRole("button", { name: "Send", exact: true }).click();
    await waitAnswer(mid);
  },
  settle: () => p.waitForTimeout(2000),
  verify: async () => {
    const card = (await p.getByRole("button", { name: "Send to Implentio" }).count()) >= 1;
    const label = /Drafting a request to Implentio/.test((await main().textContent()) ?? "");
    return { ok: card && label, detail: card && !label ? "The card is there, but the step label is not “Drafting a request to Implentio”." : "" };
  },
  pass: "A request card is drafted. It shows exactly what goes to Implentio; only the owner gets Send. Its “What I read” line says “Drafting a request to Implentio”, not that a change was made.",
  fail: "No request card yet. If the Assistant asked something else, answer it and try again.",
});

await t.step(p, {
  title: "Send the request",
  explain: "Send files it through the existing Feedback path as an “idea” whose first line names the agent.",
  instruct: "Press “Send to Implentio” on the card, then reload the page.",
  target: () => p.getByRole("button", { name: "Send to Implentio" }).last(),
  doIt: async () => {
    await p.getByRole("button", { name: "Send to Implentio" }).last().click();
    await p.waitForTimeout(3000);
    await p.reload();
  },
  settle: () => p.waitForTimeout(5000),
  verify: async () => /Requests to Implentio[\s\S]*(weekday|8:00|8 ?am)[\s\S]*?Sent/i.test(await main().innerText()),
  pass: "Listed under “Requests to Implentio” as Sent.",
  fail: "The request is not listed as Sent.",
});

const desk = await t.newPage();
await desk.goto(`${DESK}/signin?return=%2Ffeedback`);
await t.step(desk, {
  title: "The staff side",
  explain: "This tab is the staff site's Feedback desk (local only). In production these become work-board cards once imos-cp-feedback is deployed.",
  instruct: "Click “Dev sign-in as Sam”, then open the newest “Change request for agent …” item.",
  doIt: async () => {
    await desk.getByRole("button", { name: /Dev sign-in/ }).click();
    await desk.waitForTimeout(2000);
    await desk.getByRole("link", { name: /Change request/ }).first().click();
  },
  settle: () => desk.waitForTimeout(2000),
  verify: async () => (await desk.locator("select[name=status]").count()) === 1,
  pass: "The request is open on the desk, with the agent's page attached.",
  fail: "Not on a feedback item.",
});

await t.step(desk, {
  title: "Staff reply",
  explain: "Staff set a status and write a reply. Both sync back to the customer's site.",
  instruct: "Set Status to “Working on it”, write a reply, and press “Set status”.",
  target: () => desk.locator("select[name=status]"),
  doIt: async () => {
    await desk.locator("select[name=status]").selectOption({ label: "Working on it" });
    await desk.locator("textarea[name=reply]").fill(REPLY);
    await desk.getByRole("button", { name: "Set status" }).click();
  },
  settle: () => desk.waitForTimeout(2500),
  verify: async () => /Working on it/i.test(await desk.locator("body").innerText()),
  pass: "Status set.",
  fail: "The status did not change.",
});

await t.step(p, {
  title: "Back as the customer",
  explain: "The customer sees the status in plain words and Implentio's reply. Syncing takes a few seconds.",
  instruct: "Reload Ben's agent page (repeat after a few seconds if needed).",
  doIt: () => p.reload(),
  settle: async () => {
    for (let i = 0; i < 10; i++) {
      await p.waitForTimeout(5000);
      if ((await main().innerText()).includes(REPLY)) return;
      await p.reload();
    }
  },
  verify: async () => {
    const text = await main().innerText();
    return text.includes(REPLY) && /Being worked on/.test(text);
  },
  pass: "This request now reads “Being worked on”, with this run's reply underneath.",
  fail: "The status has not synced yet.",
});

const fresh = await t.newPage();
await fresh.goto(`${SITE}/#/agents/ben-stock-answers`);
await fresh.waitForTimeout(5000);
const freshAnswers = () => fresh.locator("details summary", { hasText: "What I read" }).count();
await t.step(fresh, {
  title: "Is anything waiting on Implentio?",
  explain: "A new tab opens the agent with an empty chat, so the starter questions show again. The fifth one reads this agent's requests to Implentio and their status. The request card for this tab is fresh too: chats are per browser tab.",
  instruct: "Click “Is anything waiting on Implentio?” and wait for the answer.",
  target: () => fresh.getByRole("button", { name: /Is anything waiting on Implentio/ }),
  doIt: async () => {
    const before = await freshAnswers();
    await fresh.getByRole("button", { name: /Is anything waiting on Implentio/ }).click();
    const t0 = Date.now();
    while (Date.now() - t0 < 90000 && (await freshAnswers()) <= before) await fresh.waitForTimeout(1500);
  },
  settle: () => fresh.waitForTimeout(1500),
  verify: async () => {
    const text = await fresh.getByRole("region", { name: /Ask about Ben's stock answers/ }).innerText();
    return { ok: /being worked on|working on/i.test(text) && /(weekday|8:00|8 ?am|schedule)/i.test(text), detail: "" };
  },
  pass: "The answer names the schedule request and says Implentio is working on it.",
  fail: "The answer did not name the open schedule request and its status.",
});

await p.goto(`${SITE}/#/agents/ada-stock-answers`);
await p.waitForTimeout(4000);
await t.step(p, {
  title: "An agent Ben doesn't own",
  explain: "“Ada's stock answers” belongs to Ada. Ben can see everything and ask about it, but owner actions are hidden (a page rule for now).",
  verify: async () => {
    const owner = (await p.getByRole("button", { name: /^Pause$|^Schedule|Change owner/ }).count()) === 0;
    const chat = await p.getByRole("region", { name: /Ask about Ada's stock answers/ }).innerText();
    const ownChat = !/Ben's stock answers/.test(chat);
    return { ok: owner && ownChat, detail: ownChat ? "" : "The chat still shows Ben's conversation under Ada's agent." };
  },
  pass: "No Pause, Schedule or Change owner, and the chat is Ada's agent's own, not Ben's conversation.",
  fail: "Owner buttons are showing, or the chat belongs to another agent.",
});

await t.finish(p, "Close the browser when you are done looking around.");
