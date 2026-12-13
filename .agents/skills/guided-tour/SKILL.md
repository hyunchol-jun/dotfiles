---
name: guided-tour
description: Guided tour of a locally running web app in a visible Chrome window, with a caption card per step and a Proceed button, in automatic or run-myself mode. Use when the user wants to be walked through a feature, to watch an end-to-end check, or to click through it themselves with instructions.
---

A **tour** is a script of steps run against a web app that is already running locally. Each step shows a caption card on the page (what this step is, why it matters, what to expect), outlines the element it is about, and waits for the user's button press. Nothing advances until the user presses a button, so the user reads at their own pace.

## Modes

- **auto** (default): the card offers **Proceed** (the tour does the action) and **Let me do it**.
- **manual**: the card adds a **Your turn** instruction and offers **I did it** and **Do it for me**.

After an action, the tour runs the step's check and shows **✓ Looks right** or **✗ Not as expected** with **Try again** / **Skip**. The last card sums up passed and failed checks. Ask the user which mode they want when they have not said.

## 1. Make the app ready

The app must already be running with the data the tour needs (seeded records, the test people it signs in as). Start it in the background and confirm each URL answers before writing the tour.

## 2. Write the tour

Write it as a `.mjs` file in the session's scratchpad (tours are throwaway and project-specific; never commit one to the app's repository). Import the engine by absolute path and build it from these calls; [`examples/opsforce-agents.mjs`](examples/opsforce-agents.mjs) is a complete worked tour.

```js
import { startTour } from "/Users/hyuncholjun/.claude/skills/guided-tour/tour.mjs";
const t = await startTour({ name: "What this tour covers" });
const p = await t.newPage();
await t.explain(p, "Title", "Context-only card: no action, just Proceed.");
await t.step(p, {
  title, explain,          // the card: what this is and what to look for
  instruct,                // manual-mode instruction: exact control names, in the order to press them
  target: () => locator,   // outlined on the page
  doIt: async () => {},    // what auto mode does
  settle: async () => {},  // wait for the result (default 800 ms)
  verify: async () => true | { ok, detail },
  pass, fail,              // result text
});
await t.finish(p, "closing note");
```

A step is **complete** when it has `explain`, and, if it acts, `doIt` plus an `instruct` a person can follow without the explanation, and a `verify` that reads real state: reload the page or read the server's record, so a pass means the change was saved, not just drawn. Explanations speak to the user in product words: what the screen is, why the step matters, what a pass looks like. Cover every behaviour the user asked to see, including the negative cases (another person's view, a forbidden action).

## 3. Run it

```sh
TOUR_MODE=auto node /path/to/tour.mjs      # or TOUR_MODE=manual
```

First dry-run it with `TOUR_AUTOPRESS=1` (the engine presses each card's first button itself) and fix every failed check that is a broken tour, not a broken app. Then run it in the background for the user; the user drives it from the browser window. The console log has one line per step and a PASS/FAIL line per check; read it when the run ends and report the results, naming every failed or skipped step. If `node_modules` is missing in this skill's folder, run `npm install` there first. The engine uses the installed Google Chrome (`TOUR_CHROME` overrides the path).
