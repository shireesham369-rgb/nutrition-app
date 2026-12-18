# V1 project setup guide

> Markdown copy of the approved source: https://claude.ai/artifact/C2ujB7G4GrP5ioQamdACcr (copied 18 Dec 2026). If this copy and the source differ, the source wins. This guide was written for a local setup. Development now runs in Claude Code on the web; see `CLAUDE.md` for the cloud environment.

## Overview

Setup takes about an hour and leaves you with five things: the tools installed, a project folder on your computer, a GitHub repository linked to it, Claude Code signed in, and a project rules file that Claude Code reads every session. No app code is written until you confirm the checklist at the end.

This guide follows the approved [V1 technical plan](https://claude.ai/artifact/3rq5Z7pSzXwNWJoXUFkQ3L) and the [V1 implementation specification](https://claude.ai/artifact/FZTJGnregxsQTcSyzSRe7y).

## Tools to install

All of these are free, except Claude Code, which needs a paid Claude plan (Pro or higher). Versions were checked on 18 Dec 2026.

| Tool | What it is, in plain words | Why we need it |
|---|---|---|
| [Node.js 26 LTS](https://nodejs.org/en/download) | The engine that runs JavaScript on your computer, outside a browser. LTS means the long-term supported version. | Vite, the tests and the food data script all run on it. It also installs **npm**, which downloads code libraries such as React. |
| [Git](https://git-scm.com/downloads) | A save history for the project. Every saved change (a *commit*) can be compared or undone. | Lets us try things safely and go back. Claude Code uses it to show you exactly what changed. |
| [GitHub account](https://github.com/signup) | A website that stores a copy of the Git history online. | Backup, code review in pull requests, and free hosting with GitHub Pages. |
| [Visual Studio Code](https://code.visualstudio.com/) | A free code editor, like a design tool for text files. | You can read the code, see changes highlighted, and run a terminal inside it. |
| [Claude Code](https://code.claude.com/docs/en/setup) | Claude working directly in your project folder. It reads files, runs commands and makes changes, asking permission first. | It builds each milestone with you. There is also a [desktop app](https://code.claude.com/docs/en/desktop-quickstart) if you prefer not to use the terminal. |
| Google Chrome and your own phone | A browser with good developer tools, and a real device. | Checking screens against Figma, testing offline mode and installing the app to a home screen. |

Python is not needed. The food data script will be written in TypeScript, so the whole project uses one language.

## Step-by-step setup

The *terminal* is a window where you type commands instead of clicking. On a Mac it is the Terminal app. On Windows use PowerShell. Paste each command, press Enter, and wait for it to finish.

### Step 1. Install Node.js

Download the **LTS** installer from [nodejs.org](https://nodejs.org/en/download) and run it with the default options. Then open a new terminal and check:

```bash
node --version
npm --version
```

The first line should start with `v26`. Any number on the second line means npm is installed.

### Step 2. Install Git and introduce yourself to it

- **Mac:** run `git --version`. If Git is missing, the Mac offers to install its developer tools. Accept.
- **Windows:** install [Git for Windows](https://git-scm.com/downloads/win) with the default options. It also lets Claude Code use the Bash shell.

Then tell Git the name and email to put on your saves. Use the email of your GitHub account:

```bash
git config --global user.name "Your Name"
git config --global user.email "you@example.com"
git config --global init.defaultBranch main
```

### Step 3. Create the GitHub repository

A *repository* is the project’s folder plus its full save history.

1. Sign in to GitHub and choose **New repository**.
2. Name it `nutrition-app`.
3. Choose **Public**. Free GitHub accounts can only host Pages sites from public repositories, and a public repository also lets portfolio reviewers read the code. All bundled food data is public domain.
4. Tick **Add a README**. Leave the other options empty, because the project files will add them.
5. Choose **Create repository**.

### Step 4. Make the project folder

The folder lives on your computer and stays linked to GitHub. *Cloning* means downloading the repository so the two stay connected.

**Mac:**

```bash
mkdir -p ~/Projects
cd ~/Projects
git clone https://github.com/YOUR-USERNAME/nutrition-app.git
cd nutrition-app
```

**Windows (PowerShell):**

```powershell
mkdir $HOME\Projects -Force
cd $HOME\Projects
git clone https://github.com/YOUR-USERNAME/nutrition-app.git
cd nutrition-app
```

The first time, Git asks you to sign in to GitHub in the browser. That links your computer to your account.

### Step 5. Install VS Code and open the folder

Install [VS Code](https://code.visualstudio.com/), then choose **File → Open Folder** and pick `nutrition-app`. Open its built-in terminal with **View → Terminal**. From now on you can run every command there.

### Step 6. Install and sign in to Claude Code

**Mac:**

```bash
curl -fsSL https://claude.ai/install.sh | bash
```

**Windows (PowerShell):**

```powershell
irm https://claude.ai/install.ps1 | iex
```

Open a new terminal, go to the project folder and start it:

```bash
claude --version
claude
```

The first run opens the browser to sign in with your Claude account. Commands come from the [official setup page](https://code.claude.com/docs/en/setup).

### Step 7. Add the project rules file

Claude Code reads a file called `CLAUDE.md` at the start of every session. It works like a project brief, so you don’t have to repeat the rules. In milestone 0, Claude Code will create it from the approved documents, and you review it before anything else is built. It will contain:

- The product and data rules: Figma frozen and read-only, no backend, paid APIs or AI, unknown values never shown as zero.
- The approved stack and the Brand → Alias → Mapped token rule, with components using only Mapped tokens.
- The approved safeguards from 18 Dec.
- How we work: one milestone at a time, on a branch, ending with your review.

## Project folder structure

The folder is organised so that each part of the [architecture](https://claude.ai/artifact/3rq5Z7pSzXwNWJoXUFkQ3L) has one home. Folders appear as their milestone arrives.

```text
nutrition-app/
  CLAUDE.md            Project rules Claude Code reads every session
  README.md            What the app is and how to run it
  package.json         The list of libraries and commands (npm run dev, npm test)
  data/
    raw/               USDA downloads (not saved to GitHub: large, and re-downloadable)
    curated/           Hand-edited files you can change: aliases.csv, recipes.json
    scripts/           The build script that turns raw data into the app's food file
  public/
    data/foods.json    The processed food file the app ships with
    fonts/             Newsreader and Figtree, bundled for offline use
  src/
    tokens/            Brand, Alias and Mapped tokens as CSS variables
    components/        Button, FoodRow, Tab bar and the rest, named as in Figma
    screens/           Home, Log, Food search, Food details, My Menu, Create meal,
                       Nutrition Details, Progress
    nutrition/         The calculation module and its tests
    storage/           IndexedDB tables, snapshots, export and restore
    search/            Search index and ranking
  tests/e2e/           Robot-browser tests of whole journeys, including offline
  .github/workflows/   Automatic test, build and publish to GitHub Pages
```

Three conventions keep it understandable:

- **Names follow Figma.** A component called *Food row* in Figma is `FoodRow` in code, with the same variants.
- **Each test sits beside what it tests.** `portion.ts` and `portion.test.ts` live in the same folder.
- **Small, labelled saves.** Every commit says what changed in plain words, for example “Add grams-per-unit calculation”.

## How we work together in milestones

Each milestone follows the same loop, and nothing reaches the main version of the app without your approval.

1. **Plan.** Claude Code proposes what the milestone will build and how you will check it. You approve or adjust.
2. **Branch.** The work happens on a *branch*: a separate copy of the project, so the main version stays safe.
3. **Build in small steps.** Claude Code asks before running commands or changing files. You can stop it or ask why at any point.
4. **Test.** Automated tests run, and you look at the result in the browser with `npm run dev`.
5. **Pull request.** Claude Code opens a *pull request* on GitHub: a page that shows every changed line, ready for review.
6. **Review and merge.** You comment, ask for changes, or approve. Merging adds the work to the main version.

| Milestone | What gets built | What you check |
|---|---|---|
| 0. Project skeleton | Empty React app, CLAUDE.md, folder structure, test tools, GitHub Pages publishing | The blank app opens locally and at its public address |
| 1. Food data | Build script, curation rules, aliases, reference recipes | Search results for familiar foods; the measured file size |
| 2. Nutrition engine | Calculation module with worked-example tests | Test results match the spec’s examples |
| 3. Storage | IndexedDB tables, snapshots, export and restore | A backup restores cleanly; a broken file is rejected with nothing changed |
| 4. Design system | Tokens and base components from Figma | Components side by side with Figma |
| 5. Screens | The nine screens in Figma order | Each screen side by side with its Figma frame |
| 6. Flows | Quick add, sessions, Repeat meal, Undo, duplicates | Walking through the spec’s flows A to M |
| 7. Offline and release | Offline caching, install, final deployment | Works in airplane mode on your phone |

Useful commands you will see often:

- `npm run dev` starts the app on your computer at a local address.
- `npm test` runs the automated tests.
- `git status` shows what has changed since the last save.

## Setup checklist

Tick each item as you go. When all are done, tell me, and milestone 0 can start.

- [ ] `node --version` shows v26
- [ ] `git --version` shows a version, and your name and email are set
- [ ] The public `nutrition-app` repository exists on GitHub
- [ ] The folder is cloned to your computer and open in VS Code
- [ ] `claude --version` shows a version, and you are signed in
- [ ] Running `claude` inside the project folder starts a session

If a step fails, paste the error message here and I’ll walk you through it.
