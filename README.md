# Narrative Finder

An app for finding meme coin narratives. We are building it step by step.

## Open the app

You need [Node.js](https://nodejs.org) 20.3 or newer. The first time, run this in the terminal:

```bash
npm install
```

Then, every time:

```bash
npm start
```

Then open http://localhost:4000. To stop the app, press `Ctrl + C` in the terminal.

## Where to change things

| I want to change | Open this file |
|---|---|
| Any color | `app/colors.css` |
| The words on the page | `app/home-page.html` |
| The moving liquid background | `app/liquid-background.js` (easy settings at the top) |
| The layout or fonts | `app/home-page-design.css` |
| How the 3D button looks | `app/full-cook-button-design.css` |
| What the button does when pressed | `app/full-cook-button-click.js` |
| The Cooking page: opening, closing, stopping | `app/cooking-page.js` |
| The glowing dots | `app/cooking-page-design.css` |
| The 3D power core | `app/cooking-scene-3d.js` (easy settings at the top) |
| The names and help texts of the formula boxes | `app/formula-boxes.js` |
| How the Formula page looks | `app/formula-page-design.css` |
| Opening and saving on the Formula page | `app/formula-page.js` |
| The questions answered for each narrative | `app/result-questions.js` |
| How the Results page looks | `app/results-page-design.css` |
| What the Results page shows | `app/results-page.js` |
| The top bar and metal plates on both pages | `app/full-page-design.css` |
| How the page listens while cooking | `app/cooking-news.js` |
| What Claude is told, how much it searches, the spending limit | `claude-research.js` (easy settings at the top) |
| The live coin data (PvP and Dead Copies) | `coin-check.js` |
| Running a cook and saving the results | `cook.js` |
| The small metal buttons (Formula, Stop) | `app/metal-button-design.css` |
| Where the formula is saved | `formula-saving.js` |
| How the app starts | `start-app.js` |

Leave the `app/3d-engine-do-not-edit` folder alone. It is [Three.js](https://threejs.org), the free engine that draws the 3D power core.

After a change, save the file and refresh the page. If you changed `app/formula-boxes.js`, `app/result-questions.js`, or a file outside the `app` folder, stop the app and start it again.

## Your Claude key

The research uses the Claude API, which costs money per cook and is separate from a Claude subscription.

1. Go to [platform.claude.com](https://platform.claude.com), add credit under Billing, and create a key under API keys.
2. Paste the key into `data/claude-key.txt` and save.

Never share the key. The `data` folder is private and is not uploaded to GitHub. It is smart to set a monthly spending limit on the same website.

The Results page shows about what each cook cost. `STOP_AT_DOLLARS` in `claude-research.js` stops new rounds of work after that amount, but the round already running can go a bit over it.

## Where it looks

Claude searches the public web and opens pages. Coin data comes from DexScreener. It cannot scroll X, TikTok or Instagram directly, so trends there are found through pages that write about them.

## Your formula

What you write on the Formula page is saved in `data/formula.json` on this computer. It is not uploaded to GitHub, so make your own copy if you want a backup.

## Steps

- [x] Step 1: home page with the 3D "Full Cook Now" button and liquid background
- [x] Step 2: 3D "Cooking" loading page
- [x] Step 3: Formula page with 12 boxes
- [x] Step 4: deep research with Claude, and the Results page
