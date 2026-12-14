import { video } from "../video.mjs";

const SITE = process.env.SITE ?? "http://127.0.0.1:18901";
const MINE = "Daily inventory check";
const v = video({ name: "opsforce-agents" });
let p;
const row = (name) => p.locator("main article").filter({ has: p.getByRole("heading", { name, exact: false }) }).first();
const answers = () => p.locator("details summary", { hasText: "What I read" }).count();
async function confirm(name) {
  await p.waitForTimeout(300);
  const dialog = p.getByRole("dialog");
  if (await dialog.count()) await v.click(dialog.getByRole("button", { name }).last());
}

v.setup(async (page) => {
  p = page;
  await p.goto(`${SITE}/signin`);
  await p.evaluate(() => {
    const form = document.querySelector("form.bare__dev");
    const who = Object.assign(document.createElement("input"), { type: "hidden", name: "who", value: "ada" });
    form.append(who);
    form.submit();
  });
  await p.waitForURL((u) => !u.pathname.startsWith("/signin") && !u.pathname.startsWith("/auth"));
  await p.goto(`${SITE}/#/agents`);
  await row(MINE).waitFor();
  await p.waitForTimeout(1500);
  // Start from the same state every take: the agent on.
  if (await row(MINE).getByRole("button", { name: /^Start/ }).count()) {
    await row(MINE).getByRole("button", { name: /^Start/ }).click();
    await p.waitForTimeout(300);
    const dialog = p.getByRole("dialog");
    if (await dialog.count()) await dialog.getByRole("button", { name: /Start/ }).last().click();
    await p.waitForTimeout(1500);
    await p.reload();
    await row(MINE).getByRole("button", { name: /^Pause$/ }).waitFor();
  }
  await p.evaluate(() => scrollTo(0, 0));
});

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
  await v.fastForward(async () => {
    for (let i = 0; i < 360 && (await answers()) <= before; i++) await p.waitForTimeout(250);
  });
  await v.hold(1800);
});

v.scene("Below the Assistant are the agent's runs, its recipe, and its activity log.", async () => {
  await v.scrollBy(2100);
  await v.hold(1500);
});

await v.render();
