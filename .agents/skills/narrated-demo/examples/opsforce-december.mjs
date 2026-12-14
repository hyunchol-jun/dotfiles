import { video } from "../video.mjs";

const SITE = "http://127.0.0.1:18901";
const STAFF = "http://127.0.0.1:18902";
const MINE = "Daily inventory check";
const AGENT = "daily-inventory-reconciliation";
const WANTED = { key: "production-run-tracker", name: "Production run tracker" };
const NAME = "Ada Lovelace";
const STAMP = new Date().toISOString().slice(11, 16).replace(":", "");
const REPLY = `We'll hand it to Ben this week (ref ${STAMP}).`;

const v = video({ name: "opsforce-december" });
let p;
const row = (name) => p.locator("main article").filter({ has: p.getByRole("heading", { name, exact: false }) }).first();
const answers = () => p.locator("details summary", { hasText: "What I read" }).count();
const answered = (before) => v.fastForward(async () => {
  for (let i = 0; i < 360 && (await answers()) <= before; i++) await p.waitForTimeout(250);
});
const account = () => p.getByRole("region", { name: "Your account" });
const people = () => p.getByRole("region", { name: "People" });
const nameRow = () => account().locator(".st-row", { hasText: "Name" }).first();
const heart = () => p.getByRole("button", { name: /^Favorite(d)?$/ });
const sendCard = () => p.getByRole("button", { name: "Send to Implentio" });
async function confirm(name, shown = true) {
  await p.waitForTimeout(300);
  const dialog = p.getByRole("dialog");
  if (!(await dialog.count())) return;
  const button = dialog.getByRole("button", { name }).last();
  if (shown) await v.click(button);
  else await button.click();
}
async function settings() {
  await p.goto(`${SITE}/#/settings`);
  await account().getByText("Email", { exact: true }).waitFor();
  await p.waitForTimeout(800);
}

v.setup(async (page) => {
  p = page;
  await p.goto(`${STAFF}/signin?return=%2Fcustomer-requests`);
  await p.getByRole("button", { name: /Dev sign-in/ }).click();
  await p.waitForTimeout(2000);
  await p.goto(`${SITE}/signin`);
  await p.evaluate(() => {
    const form = document.querySelector("form.bare__dev");
    form.append(Object.assign(document.createElement("input"), { type: "hidden", name: "who", value: "ada" }));
    form.submit();
  });
  await p.waitForURL((u) => !u.pathname.startsWith("/signin") && !u.pathname.startsWith("/auth"));
  // Same starting state every take: name not yet changed, agent not yet favorited, agent on.
  await settings();
  if ((await account().innerText()).includes(NAME)) {
    await nameRow().getByRole("button", { name: "Change" }).click();
    await account().getByRole("textbox", { name: "Name" }).fill("Ada Demo");
    await account().getByRole("button", { name: "Save" }).click();
    await p.waitForTimeout(1500);
  }
  await p.goto(`${SITE}/#/library/${WANTED.key}`);
  await heart().waitFor();
  if ((await heart().innerText()).trim() === "Favorited") {
    await heart().click();
    await p.waitForTimeout(1500);
  }
  await p.goto(`${SITE}/#/agents`);
  await row(MINE).waitFor();
  await p.waitForTimeout(1500);
  if (await row(MINE).getByRole("button", { name: /^Start/ }).count()) {
    await row(MINE).getByRole("button", { name: /^Start/ }).click();
    await confirm(/Start/, false);
    await p.waitForTimeout(1500);
    await p.reload();
    await row(MINE).getByRole("button", { name: /^Pause$/ }).waitFor();
  }
  await p.evaluate(() => scrollTo(0, 0));
});

// Agents
v.scene("This is the new Agents page. It lists every agent a customer's company runs, with its status, its owner, and the systems it connects to.", async () => {
  await v.hold(700);
  await v.glideTo(p.locator("nav a", { hasText: "Agents" }).first());
  await v.hold(900);
  await v.glideTo(row(MINE).getByRole("heading").first());
});
v.scene("An agent's owner can pause it. Nothing runs until someone starts it again.", async () => {
  await v.click(row(MINE).getByRole("button", { name: /^Pause$/ }));
  await confirm(/Pause/);
  await row(MINE).getByRole("button", { name: /^Start/ }).waitFor();
  await v.hold(500);
});
v.scene("Starting it again takes one click.", async () => {
  await v.click(row(MINE).getByRole("button", { name: /^Start/ }));
  await confirm(/Start/);
  await row(MINE).getByRole("button", { name: /^Pause$/ }).waitFor();
  await v.hold(400);
});
v.scene("Each agent has its own page, with its schedule, its owner, and the same controls.", async () => {
  await v.click(row(MINE).getByRole("link", { name: /Open agent/ }));
  await p.getByRole("button", { name: /How is .* doing/ }).first().waitFor();
  await v.hold(600);
});
v.scene("The Assistant is built into the page. A customer asks a question, and it answers about this agent from its own records.", async () => {
  await v.reveal(p.locator("section.ag-chat"));
  const before = await answers();
  await v.click(p.getByRole("button", { name: /How is .* doing/ }).first());
  await answered(before);
  await v.hold(1800);
});

// Requests to Implentio
v.scene("To change an agent's setup, such as its owner, customers ask Implentio from the same page.", async () => {
  const before = await answers();
  await v.click(p.getByRole("button", { name: /Change owner/ }).first());
  await answered(before);
  await v.hold(1200);
});
let asked = 0;
v.scene("The Assistant asks for the details it needs. Here, who the new owner should be.", async () => {
  if (await sendCard().count()) return;
  asked = await answers();
  await v.type(p.getByPlaceholder(/Ask about/), "Ben");
  await v.click(p.getByRole("button", { name: "Send", exact: true }));
});
v.scene("Then it drafts the request, and nothing is sent until the customer approves it.", async () => {
  if (!(await sendCard().count())) await answered(asked);
  await sendCard().last().waitFor();
  await v.reveal(sendCard().last());
  await v.hold(1200);
});
v.scene("The customer presses Send, and the request goes to Implentio.", async () => {
  await v.click(sendCard().last());
  await v.hold(1500);
});
v.scene("Implentio staff see it on the new Customer requests page, with the company and the agent it's about.", async () => {
  await v.cut(async () => {
    await p.goto(`${STAFF}/customer-requests`);
    for (let i = 0; i < 10 && !(await p.locator("tr[data-request]").first().innerText().catch(() => "")).includes("New"); i++) {
      await p.waitForTimeout(3000);
      await p.reload();
    }
    await p.mouse.move(700, 200);
  });
  await v.hold(1200);
  await v.glideTo(p.locator("tr[data-request]").first().locator("td").first());
});
v.scene("The From column shows an ID only because this is a local copy. In production, it shows the person's name.", async () => {
  await v.glideTo(p.locator("tr[data-request]").first().locator("td").nth(1));
});
v.scene("Staff open the request and set a status, such as Being worked on.", async () => {
  await v.click(p.locator("tr[data-request]").first().getByRole("link").first());
  await p.locator("select[name=status]").waitFor();
  await v.choose(p.locator("select[name=status]"), "Being worked on");
});
v.scene("And write a reply for the customer.", async () => {
  await v.type(p.locator("textarea[name=reply]"), REPLY);
  await v.click(p.getByRole("button", { name: "Set status" }));
  await v.hold(1200);
});
v.scene("Back on the agent's page, the customer sees the status and the reply, under Requests to Implentio.", async () => {
  await v.cut(async () => {
    await p.goto(`${SITE}/#/agents/${AGENT}`);
    for (let i = 0; i < 12; i++) {
      await p.waitForTimeout(4000);
      if ((await p.locator("main").innerText()).includes(REPLY)) break;
      await p.reload();
    }
    await p.mouse.move(700, 300);
  });
  await v.glideTo(p.getByText(REPLY).first());
  await v.hold(1500);
});

// Settings
v.scene("Customers open Settings from the account menu. It is now a single page, starting with the person's own account.", async () => {
  await v.click(p.locator("header button", { hasText: "Admin" }).last());
  await v.click(p.getByRole("link", { name: "Settings", exact: true }).last());
  await account().getByText("Email", { exact: true }).waitFor();
  await v.hold(600);
  await v.glideTo(account().getByRole("heading").first());
  await v.hold(600);
});
v.scene("Customers can change their name, their photo, and their role here.", async () => {
  await v.click(nameRow().getByRole("button", { name: "Change" }));
  await v.type(account().getByRole("textbox", { name: "Name" }), NAME);
  await v.click(account().getByRole("button", { name: "Save" }));
  await v.hold(500);
});
v.scene("Below are the company's settings, and the People list, which shows how many agents each person owns.", async () => {
  await v.glideTo(p.getByRole("region", { name: "Company" }).getByRole("heading").first());
  await v.hold(700);
  await v.glideTo(people().getByText(/Owns \d+ agents?/).first());
  await v.hold(1200);
});

// Library
v.scene("The Library is a catalog of agents a customer could add. There are 188 so far.", async () => {
  await v.scrollBy(-2000, 140, 16);
  await v.click(p.locator("nav a", { hasText: "Library" }).first());
  await p.getByLabel("Search agents").waitFor();
  await v.hold(1200);
});
v.scene("Customers search for what they need, and open an agent to see why it matters and what they'd get from it.", async () => {
  await v.type(p.getByLabel("Search agents"), "production run");
  await v.click(p.locator("main").getByText(WANTED.name, { exact: true }).first());
  await heart().waitFor();
  await v.hold(1000);
});
v.scene("A favorite tells Implentio that the customer's team wants that agent.", async () => {
  await v.click(heart());
  await v.hold(1200);
});
v.scene("On the staff side, Agent favorites shows who wanted each agent, and which companies already run it.", async () => {
  await v.cut(async () => {
    await p.goto(`${STAFF}/agent-favorites`);
    const who = () => p.locator("tr", { hasText: WANTED.name }).first().locator("td").nth(1).innerText().catch(() => "No one yet");
    for (let i = 0; i < 15 && /No one yet/.test(await who()); i++) {
      await p.waitForTimeout(3000);
      await p.reload();
    }
    await p.mouse.move(700, 200);
  });
  await v.glideTo(p.locator("tr", { hasText: WANTED.name }).first().locator("td").nth(2));
  await v.hold(1200);
});
v.scene("Here too, the person appears as an ID only on this local copy. Production shows the name.", async () => {
  await v.glideTo(p.locator("tr", { hasText: WANTED.name }).first().locator("td").nth(1));
  await v.hold(1500);
});

await v.render();
