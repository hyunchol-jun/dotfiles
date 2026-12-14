---
name: narrated-demo
description: Narrated demo video of a locally running web app, recorded by a script with an AI voice (ElevenLabs) and sent to the user's phone. Use when the user wants a demo or review video of a UI change, or wants to review UI work by watching it instead of clicking through it.
---

A **demo** is a script of **scenes** run against a web app that is already running locally. Each scene is one spoken sentence plus the clicks that show it. The engine ([`video.mjs`](video.mjs)) makes the voice, records headless Chrome with a visible cursor, times each scene to its sentence, and renders one MP4. [`examples/opsforce-agents.mjs`](examples/opsforce-agents.mjs) is a complete worked demo of one page; [`examples/opsforce-december.mjs`](examples/opsforce-december.mjs) covers several pages and two sites, with cuts between them and a reset of the starting state.

## 1. Make the app ready

The app runs locally with clean, realistic data: every record on screen is one the viewer should see. Leftovers from earlier takes (test requests, renamed people) get removed or reseeded before recording, because a scroll will show them.

## 2. Write the scenes

Write the demo as a `.mjs` file in the session's scratchpad, importing the engine by absolute path:

```js
import { video } from "/Users/hyuncholjun/.claude/skills/narrated-demo/video.mjs";
const v = video({ name: "short-name" });
v.setup(async (page) => {});        // unrecorded: sign in, open the first page, reset state
v.scene("One sentence.", async (page) => {
  await v.click(locator);            // glide, ring, rest, click, settle
  await v.glideTo(locator);          // point at something
  await v.reveal(locator);           // scroll smoothly until all of it is in the frame
  await v.type(locator, "text");
  await v.scrollBy(900);
  await v.hold(800);
  await v.fastForward(async () => {}); // a wait the viewer skips: a model answering, a job running
  await v.cut(async () => {});         // left out entirely: switching site or person, waiting for a sync
  await v.choose(select, "Option");    // a native dropdown
});
await v.render();
```

The narration is the **headline** of each scene plus one detail the viewer can see:

- **One or two short sentences a scene**, in product words: what the viewer is looking at or what the click does, then one supporting detail that is visible on screen ("It lists every agent a customer's company runs, with its status, its owner, and the systems it connects to."). A bare headline sounds terse; a viewer follows one point at a time.
- **Speak to whoever watches.** Know the audience before writing; ask when the request does not say. For colleagues reviewing the work, the app's users are third parties: "customers can pause an agent", "the customer presses Send", "Implentio staff see it". "You" and "your" belong only in a video made for those users.
- **Main points only.** Leave out how it is built, edge cases, who else can or cannot do it, PR numbers, and proof steps such as reloading to show a change was saved. If the user wants one of these shown, it gets its own scene.
- **Frame the area the scene is about.** Before acting in a panel or card, `await v.reveal(panel)` so the whole of it is in the frame; a control clipped by the bottom edge reads as a cut-off page.
- **One click, one sentence.** When a sentence covers two clicks, split it into two scenes ("An owner can pause it." / "And start it again.") so each half is spoken over its own click.
- **Every click goes through `v.click`**, which is what makes it followable. Pacing numbers live in `PACE` in `video.mjs`; change them there when the user asks for faster or slower, so every later demo inherits it.
- **Every wait over two seconds goes inside `v.fastForward`.**
- `setup` puts the app in the same starting state on every take (an agent that the demo pauses starts switched on).

Show the user the list of sentences before the first render when the demo has more than about eight scenes.

## 3. Render and check

```sh
node /path/to/demo.mjs
```

It prints the MP4 path, the ElevenLabs credits used (clips are cached by text, so re-recording unchanged sentences costs 0), one line per scene, and a `frames.jpg` contact sheet. The demo is ready when:

- no scene line says `DEAD AIR` (the scene ran more than a few seconds past its sentence: move the long action into `fastForward`, shorten it, or split the scene);
- `frames.jpg`, read as an image, shows the intended page in every frame, with no leftover data and no error state.

A failed scene throws with a `failed.png` beside the output. If `node_modules` is missing in this skill's folder, run `npm install` there first. The key is `ELEVENLABS_API_KEY`, from the environment or `~/secrets/.env`. `DEMO_VOICE` overrides the voice id.

## 4. Send it to the phone

```sh
node /Users/hyuncholjun/.claude/skills/narrated-demo/publish.mjs <video.mp4>
```

It copies the MP4 under a random path, serves it over HTTPS inside the tailnet only (`tailscale serve`), and prints `video` and `poster` URLs. Show them with `render_ui` as a `Video` component (`url`, `posterUrl`) in a `Card`, with the same URL as a markdown link below it as the fallback. Say what you checked: frames and scene timing are checked, the sound is not heard.

The link works while this Mac is awake. `publish.mjs --off` stops serving; run it when the user has finished reviewing.

## 5. Add the user's own intro

A **hybrid** demo opens with the user talking and hands over to the recorded scenes. Record the scenes first; when the user sends their clip (any size, `.mov` or `.mp4`), join them and publish the result:

```sh
node /Users/hyuncholjun/.claude/skills/narrated-demo/join.mjs <out.mp4> <intro> <demo.mp4>
```
