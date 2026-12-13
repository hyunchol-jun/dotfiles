import { fileURLToPath } from "node:url";
import { startTour } from "../tour.mjs";

const SITE = process.env.SITE ?? "http://127.0.0.1:18721";
const PHOTO = fileURLToPath(new URL("./assets/test-photo.png", import.meta.url));
const STAMP = new Date().toISOString().slice(11, 16).replace(":", "");
const NEW_NAME = `Ben Tour ${STAMP}`;
const NEW_EMAIL = `ben.new.${STAMP}@invented.example`;
const INVITEE = `tour.invitee.${STAMP}@invented.example`;

const t = await startTour({ name: "OpsForce Settings" });
const p = await t.newPage();
const account = () => p.getByRole("region", { name: "Your account" });
const company = () => p.getByRole("region", { name: "Company" });
const people = () => p.getByRole("region", { name: "People" });
const accountRow = (label) => account().locator(".st-row", { hasText: label }).first();
async function openSettings() {
  await p.goto(`${SITE}/#/settings`);
  await account().getByText("Email", { exact: true }).waitFor();
  await p.waitForTimeout(800);
}
async function signInAsBen() {
  await p.goto(`${SITE}/signin`);
  await p.evaluate(() => {
    const f = document.querySelector("form.bare__dev");
    const i = document.createElement("input");
    i.type = "hidden";
    i.name = "who";
    i.value = "ben";
    f.append(i);
    f.submit();
  });
  await p.waitForURL((u) => !u.pathname.startsWith("/signin") && !u.pathname.startsWith("/auth"));
}

await p.goto(`${SITE}/signin`);
await t.step(p, {
  title: "Sign in as Ben",
  explain: "This is a local copy of the OpsForce customer app with the new Settings page. Everyone at a customer is an Admin for now.",
  instruct: "Click “Ben” if the sign-in page lists him. A local copy sometimes lists only other test people; then press “Do it for me” and the tour signs you in as Ben.",
  doIt: signInAsBen,
  settle: () => p.waitForTimeout(1500),
  verify: () => !p.url().includes("/signin"),
  pass: "Signed in.",
  fail: "Still on the sign-in page.",
});

await t.step(p, {
  title: "Open Settings",
  explain: "One Settings page with three cards, in this order: Your account, Company, People.",
  instruct: "Click your initial at the top right and choose Settings (or go to #/settings).",
  doIt: openSettings,
  verify: async () => {
    const order = await p.getByRole("region").evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")));
    const want = ["Your account", "Company", "People"];
    const got = order.filter((x) => want.includes(x));
    return { ok: got.join(",") === want.join(","), detail: `Cards: ${got.join(", ")}` };
  },
  pass: "All three cards are there, in order.",
  fail: "The cards are missing or out of order.",
});

await t.step(p, {
  title: "Add a photo",
  explain: "Your team sees your photo next to your name. The browser shrinks it to a small square before upload, and the server accepts only PNG, JPEG or WebP.",
  instruct: "Click Upload next to Photo and choose any small picture, then reload the page.",
  target: () => accountRow("Photo").getByRole("button"),
  doIt: async () => {
    await account().getByLabel("Photo file").setInputFiles(PHOTO);
    await p.waitForTimeout(2500);
    await openSettings();
  },
  verify: async () => (await account().locator("img").count()) >= 1,
  pass: "After a reload your photo shows on the account card (and on your row under People).",
  fail: "No photo after reload.",
});

await t.step(p, {
  title: "Change your name",
  explain: "Before this change, every sign-in copied the name from the sign-in provider over your edit. Now your edit wins.",
  instruct: `Click Change next to Name, type “${NEW_NAME}”, press Save, then reload.`,
  target: () => accountRow("Name").getByRole("button", { name: "Change" }),
  doIt: async () => {
    await accountRow("Name").getByRole("button", { name: "Change" }).click();
    await account().getByRole("textbox", { name: "Name" }).fill(NEW_NAME);
    await account().getByRole("button", { name: "Save" }).click();
    await p.waitForTimeout(2000);
    await openSettings();
  },
  verify: async () => (await account().innerText()).includes(NEW_NAME),
  pass: `The name reads “${NEW_NAME}” after a reload.`,
  fail: "The new name did not stick after a reload.",
});

await t.step(p, {
  title: "Sign out and back in",
  explain: "The real test of the name fix: a fresh sign-in must keep your edited name.",
  instruct: "Click your initial at the top right, choose Sign out, sign in as Ben again, and open Settings.",
  doIt: async () => {
    await p.context().clearCookies();
    await signInAsBen();
    await openSettings();
  },
  verify: async () => (await account().innerText()).includes(NEW_NAME),
  pass: "Still your edited name after signing in again.",
  fail: "Signing in again replaced the name.",
});

await t.step(p, {
  title: "Your role (job title)",
  explain: "Role here is a job title, separate from permissions. Suggestions come from the ops and finance org chart, grouped Finance and Operations; you can also type your own.",
  instruct: "Click Choose (or Change) next to Role, type “plann”, pick “Supply and inventory planner”, then reload.",
  target: () => accountRow("Role").getByRole("button"),
  doIt: async () => {
    await accountRow("Role").getByRole("button", { name: /Choose|Change/ }).click();
    const box = account().getByRole("combobox", { name: "Role" });
    await box.fill("");
    await box.pressSequentially("plann");
    await account().getByRole("option", { name: "Supply and inventory planner" }).click();
    await p.waitForTimeout(2000);
    await openSettings();
  },
  verify: async () => (await accountRow("Role").innerText()).includes("Supply and inventory planner"),
  pass: "The role reads “Supply and inventory planner” after a reload, with no Admin or Member label next to it.",
  fail: "The role did not save.",
});

await t.step(p, {
  title: "Ask Implentio to change your email",
  explain: "Email comes from your sign-in, so customers can't edit it. This sends the request to Implentio through the Feedback path, as an idea.",
  instruct: `Click “Ask Implentio to change it”, type ${NEW_EMAIL} as the new email, and press “Send to Implentio”.`,
  target: () => accountRow("Email").getByRole("button", { name: "Ask Implentio to change it" }),
  doIt: async () => {
    await accountRow("Email").getByRole("button", { name: "Ask Implentio to change it" }).click();
    const d = p.getByRole("dialog", { name: "Change your email" });
    await d.getByLabel("New email").fill(NEW_EMAIL);
    await d.getByRole("button", { name: "Send to Implentio" }).click();
  },
  settle: () => p.waitForTimeout(2000),
  verify: async () => /Sent to Implentio/.test(await accountRow("Email").innerText()),
  pass: "The email row says the request was sent. Your email itself changes only when Implentio makes the change.",
  fail: "No “Sent to Implentio” on the email row.",
});

await t.step(p, {
  title: "Company time zone",
  explain: "Agent schedules and times use the company time zone, and every change is saved as a new version.\n\nA company's first settings are saved by Implentio during setup. Until then the card shows the values with no picker and says Implentio sets them up first. This local copy has none saved, so that's what you should see.",
  instruct: "Look at the Time zone and Model for workflows rows in the Company card.",
  target: () => company().locator(".co-srow", { hasText: "Time zone" }),
  verify: async () => {
    const text = await company().innerText();
    const change = await company().getByRole("button", { name: "Change" }).count();
    if (/Implentio sets up your company settings first/.test(text)) return { ok: change === 0, detail: change === 0 ? "" : "A Change button still shows." };
    return { ok: change > 0, detail: "Settings are saved here: Change opens the picker and saving makes a new version." };
  },
  pass: "No picker offered, and the rows say Implentio sets the settings up first.",
  fail: "The rows offer a picker that can't be saved.",
});

await openSettings();
await t.step(p, {
  title: "People: no role labels",
  explain: "Everyone is an Admin for now, so People shows no Admin or Member labels and no “Make Member”. Each person shows when they were last seen and how many agents run as them.",
  target: () => people(),
  verify: async () => {
    const text = await people().innerText();
    const roleWords = /\bMake (Member|Admin)\b|\bMember\b/.test(text);
    const owns = /Owns 1 agent/.test(text);
    return { ok: !roleWords && owns, detail: roleWords ? "Role words are showing." : owns ? "" : "No “Owns 1 agent” row." };
  },
  pass: "No role labels; Ada shows “Owns 1 agent” (the seeded agent that runs as her).",
  fail: "People does not look as expected.",
});

await t.explain(
  p,
  "Removing someone (not runnable here)",
  "In production, Remove shows on each person who joined through an invite. Removing someone pauses the agents that run as them, and the dialog names those agents first.\n\nThis local copy can't show it: its invited-member list lives in memory and is empty after a restart, and the test people (Ada, Ben, Cleo) come from the sign-in page, not from invites. So no row has Remove here. The dialog's wording is covered by the PR's tests.",
);

await t.step(p, {
  title: "Invite someone",
  explain: "Invites take a name and one email, and join as Admin (everyone is an Admin for now). The local copy sends no real email.",
  instruct: `Click “Invite someone”, enter the name “Tour Invitee” and the email ${INVITEE}, and press “Send invite”.`,
  target: () => people().getByRole("button", { name: "Invite someone" }),
  doIt: async () => {
    await people().getByRole("button", { name: "Invite someone" }).click();
    await people().getByRole("textbox", { name: "Name" }).fill("Tour Invitee");
    await people().getByRole("textbox", { name: "Work email" }).fill(INVITEE);
    await people().getByRole("button", { name: "Send invite" }).click();
  },
  settle: () => p.waitForTimeout(2500),
  verify: async () => (await people().innerText()).includes(INVITEE),
  pass: "The invitee is listed with “Invited”.",
  fail: "The invitee is not listed.",
});

await t.finish(p, "Close the browser when you are done looking around.");
