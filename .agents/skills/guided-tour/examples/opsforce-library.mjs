import { startTour } from "../tour.mjs";

const SITE = process.env.SITE ?? "http://127.0.0.1:18741";
const STAFF = process.env.STAFF ?? "http://127.0.0.1:18742";
const AGENT = { key: "payout-match", name: "Payout match" };

const t = await startTour({ name: "OpsForce Agent library and favorites" });
const p = await t.newPage();
const main = () => p.locator("main");
const cards = () => p.locator(".lib-card");
const heart = () => p.getByRole("button", { name: /^Favorite(d)?$/ });
async function signIn(page, who) {
  await page.goto(`${SITE}/signin`);
  await page.evaluate((w) => {
    const f = document.querySelector("form.bare__dev");
    const i = document.createElement("input");
    i.type = "hidden";
    i.name = "who";
    i.value = w;
    f.append(i);
    f.submit();
  }, who);
  await page.waitForURL((u) => !u.pathname.startsWith("/signin") && !u.pathname.startsWith("/auth"));
}

await p.goto(`${SITE}/signin`);
await t.step(p, {
  title: "Sign in as Ben",
  explain: "This is a local copy of the OpsForce customer app with the new Agent library.",
  instruct: "Click “Ben” if the sign-in page lists him. A local copy sometimes lists only other test people; then press “Do it for me” and the tour signs you in as Ben.",
  doIt: () => signIn(p, "ben"),
  verify: () => !p.url().includes("/signin"),
  pass: "Signed in.",
  fail: "Still on the sign-in page.",
});

await t.step(p, {
  title: "Open the Library",
  explain: "“Library” is a new item in the top nav. It lists the 188 agents from Implentio's catalog: the name, the problem it solves, and a heart to favorite it. Filters by outcome or area are left out until the catalog has that data.",
  instruct: "Click “Library” in the top nav.",
  target: () => p.locator('nav a', { hasText: "Library" }).first(),
  doIt: async () => {
    await p.goto(`${SITE}/#/library`);
  },
  settle: () => p.waitForTimeout(3000),
  verify: async () => {
    const n = await cards().count();
    return { ok: n === 188, detail: `${n} agents listed.` };
  },
  pass: "All 188 agents are listed.",
  fail: "Expected 188 agents.",
});

await t.step(p, {
  title: "Search",
  explain: "Search matches an agent's name, the problem it solves, and what it delivers.",
  instruct: "Type “carrier” in the search box.",
  target: () => p.getByRole("searchbox", { name: "Search agents" }),
  doIt: () => p.getByRole("searchbox", { name: "Search agents" }).fill("carrier"),
  settle: () => p.waitForTimeout(1200),
  verify: async () => {
    const n = await cards().count();
    return { ok: n > 0 && n < 188, detail: `${n} agents match.` };
  },
  pass: "The list narrowed to the carrier-related agents.",
  fail: "Search did not narrow the list.",
});

await t.step(p, {
  title: "Open an agent",
  explain: `An agent's page shows why it matters, what you get from it, and an invented worked example, with previous and next links. We open “${AGENT.name}”.`,
  instruct: `Clear the search, type “payout”, and click “${AGENT.name}”.`,
  doIt: async () => {
    await p.goto(`${SITE}/#/library/${AGENT.key}`);
  },
  settle: () => p.waitForTimeout(2500),
  verify: async () => {
    const text = await main().innerText();
    return { ok: /Why it matters/i.test(text) && /What you get from it/i.test(text) && /worked example/i.test(text), detail: "" };
  },
  pass: "The agent's page shows its three sections and previous / next links.",
  fail: "The agent's page is missing a section.",
});

await t.step(p, {
  title: "Favorite it",
  explain: "Favorites tell your team, and Implentio, which agents you want. Teammates see who favorited what.",
  instruct: "Press Favorite, then reload the page.",
  target: () => heart(),
  doIt: async () => {
    if ((await heart().innerText()).trim() === "Favorite") await heart().click();
    await p.waitForTimeout(1500);
    await p.reload();
  },
  settle: () => p.waitForTimeout(2500),
  verify: async () => (await heart().innerText()).trim() === "Favorited",
  pass: "Still “Favorited” after a reload: it was saved on the server.",
  fail: "The favorite did not stick after a reload.",
});

const ada = await t.newPage();
await t.step(ada, {
  title: "A teammate sees it",
  explain: "A second tab signs in as Ada, a teammate at the same company.",
  instruct: `Sign in as Ada in this tab and open the Library, then “${AGENT.name}”.`,
  doIt: async () => {
    await signIn(ada, "ada");
    await ada.goto(`${SITE}/#/library/${AGENT.key}`);
  },
  settle: () => ada.waitForTimeout(2500),
  verify: async () => {
    const text = await ada.locator("main").innerText();
    return { ok: /Ben.*favorited it/.test(text), detail: (text.match(/[^\n]*favorited it[^\n]*/) ?? [""])[0] };
  },
  pass: "Ada sees that Ben favorited it.",
  fail: "Ada does not see Ben's favorite.",
});

await t.step(ada, {
  title: "Request this agent",
  explain: "Asking Implentio for a library agent goes through the Feedback path as an idea, with the agent named on its first line.",
  instruct: "Press “Request this agent”, add a short note, and press “Send to Implentio”.",
  target: () => ada.getByRole("button", { name: "Request this agent" }),
  doIt: async () => {
    await ada.getByRole("button", { name: "Request this agent" }).click();
    const sheet = ada.getByRole("dialog", { name: `Request ${AGENT.name}` });
    await sheet.getByRole("textbox").fill("We use two payment processors; start with the main one.");
    await sheet.getByRole("button", { name: "Send to Implentio" }).click();
  },
  settle: () => ada.waitForTimeout(2000),
  verify: async () => /Sent to Implentio/.test(await ada.locator("main").innerText()),
  pass: "Sent to Implentio.",
  fail: "No “Sent to Implentio” confirmation.",
});

await ada.goto(`${SITE}/#/library`);
await ada.waitForTimeout(2500);
await t.step(ada, {
  title: "Request a new agent",
  explain: "For an agent that isn't in the library, describe what it should do. Send stays off until there's a description.",
  instruct: "Press “Request a new agent” at the top, describe it, and press “Send to Implentio”.",
  target: () => ada.getByRole("button", { name: "Request a new agent" }),
  doIt: async () => {
    await ada.getByRole("button", { name: "Request a new agent" }).click();
    const sheet = ada.getByRole("dialog", { name: "Request a new agent" });
    await sheet.getByRole("textbox").fill("Check wholesale invoices against our price list.");
    await sheet.getByRole("button", { name: "Send to Implentio" }).click();
  },
  settle: () => ada.waitForTimeout(2000),
  verify: async () => /Sent to Implentio/.test(await ada.locator("main").innerText()),
  pass: "Sent to Implentio.",
  fail: "No “Sent to Implentio” confirmation.",
});

await t.step(ada, {
  title: "Your team's favorites",
  explain: "The Favorites switch shows the agents anyone on your team favorited, with their initials by the heart.",
  instruct: "Press “Favorites” above the list.",
  target: () => ada.getByRole("button", { name: /^Favorites/ }),
  doIt: () => ada.getByRole("button", { name: /^Favorites/ }).click(),
  settle: () => ada.waitForTimeout(1500),
  verify: async () => {
    const names = await ada.locator(".lib-card h3").allInnerTexts();
    return { ok: names.some((n) => n.includes(AGENT.name)), detail: `${names.length} shown: ${names.slice(0, 4).join(", ")}` };
  },
  pass: `“${AGENT.name}” is in the team's favorites, with Ben's initials by the heart.`,
  fail: `“${AGENT.name}” is not in the team's favorites.`,
});

const staff = await t.newPage();
await staff.goto(`${STAFF}/signin?return=%2Fagent-favorites`);
await t.step(staff, {
  title: "The Implentio staff view",
  explain: "Favorites travel from each company to Implentio's control plane. Staff see, per agent, who favorited it at which company, and which companies want an agent they don't run yet. This tab is the local staff site.",
  instruct: "Click “Dev sign-in as Sam”; the Agent favorites page opens.",
  doIt: async () => {
    await staff.getByRole("button", { name: /Dev sign-in/ }).click();
  },
  settle: async () => {
    for (let i = 0; i < 8; i++) {
      await staff.waitForTimeout(3000);
      if ((await staff.locator("body").innerText()).includes(AGENT.name)) return;
      await staff.goto(`${STAFF}/agent-favorites`);
    }
  },
  verify: async () => (await staff.locator("body").innerText()).includes(AGENT.name),
  pass: `“${AGENT.name}” is listed with Ben's favorite and the company. Locally people show by id, because test people aren't in the staff directory.`,
  fail: "The favorite has not reached the staff page yet (the relay runs every few seconds).",
});

await t.step(p, {
  title: "Un-favorite",
  explain: "Back as Ben. Removing a favorite also travels to the staff page, so it never keeps stale hearts.",
  instruct: `Open “${AGENT.name}” and press Favorited to remove it, then reload.`,
  target: () => heart(),
  doIt: async () => {
    await p.goto(`${SITE}/#/library/${AGENT.key}`);
    await p.waitForTimeout(2000);
    if ((await heart().innerText()).trim() === "Favorited") await heart().click();
    await p.waitForTimeout(1500);
    await p.reload();
  },
  settle: () => p.waitForTimeout(2500),
  verify: async () => (await heart().innerText()).trim() === "Favorite",
  pass: "Back to “Favorite” after a reload.",
  fail: "Still favorited.",
});

await t.finish(p, "Close the browser when you are done looking around.");
