English | [简体中文](../zh/faq.md)

# FAQ

**What you'll get:** short answers about privacy, backups, uninstalling, and what every error message means.

- [A few words explained](#a-few-words-explained)
- [Where does my data live?](#where-does-my-data-live)
- [Does anything leave my computer?](#does-anything-leave-my-computer)
- [Does it use an AI model or an LLM?](#does-it-use-an-ai-model-or-an-llm)
- [How do I back up or move to a new computer?](#how-do-i-back-up-or-move-to-a-new-computer)
- [How do I uninstall it?](#how-do-i-uninstall-it)
- [Does it work on Windows and Linux?](#does-it-work-on-windows-and-linux)
- [Is the web connection safe?](#is-the-web-connection-safe)
- [Is my data encrypted?](#is-my-data-encrypted)
- [An AI app doesn't seem to know me](#an-ai-app-doesnt-seem-to-know-me)
- [I deleted something by mistake](#i-deleted-something-by-mistake)
- [Error messages](#error-messages)

## A few words explained

- **Node.js**: a free program MindFerry needs to run. Install it once and forget about it.
- **Terminal**: the window where you type commands. On a Mac it's called Terminal; on Windows it's the black window. The one that opens when you double-click the launcher is a terminal: keep it open while you use MindFerry.
- **MCP**: a common way for AI apps to read outside information. Apps on your computer, like Claude Code and Cursor, use it to read your profile from MindFerry.
- **Token** (in an address): a long random string that works like a key. Your MindFerry page and each web connection address contain one. Anyone who has it can read your profile, so keep it like a password. It keeps working until you click **New address** or turn the web connection off.
- **Custom instructions**: a place in the settings of ChatGPT and some other AIs where you write who you are and how you like answers. The AI reads it at the start of every new chat.
- **Tokens** (as a length): how AIs measure text. Roughly one token is three quarters of an English word. This has nothing to do with the token above.

## Where does my data live?

In one folder on your computer:

- Mac and Linux: `~/.mindferry`
- Windows: `%USERPROFILE%\.mindferry` (for example `C:\Users\you\.mindferry`)

Inside: `store.json` (facts, rules, logs), `archive.jsonl` (imported messages, for search), and `app/` only if you connected an AI app after starting with `npx`. The **Settings** page shows the exact path.

## Does anything leave my computer?

Not by itself. MindFerry has no account, no server, no analytics and no update checks. Information leaves only when you paste a profile into an AI, when an AI app you connected reads it, or when you turn on the optional web connection. In each case only what that AI's sharing rule allows is sent, and once an AI has it, that vendor's privacy policy applies.

## Does it use an AI model or an LLM?

Not by default. Facts are picked out with rules, offline, in English and Chinese. It's fast, free and private, but it misses some facts and occasionally keeps an odd one. You can edit, re-categorize, lock (**Never share**) or delete any fact.

For a better tidy-up, **Settings** has two optional extras, both off until you turn them on: **Tidy up with my local model** (you install Ollama or LM Studio; it runs only on your computer), and **Let a connected AI help tidy up** (the AI you pick reads your messages in batches; unless it has **Everything**, sentences about health, money, IDs, other people and contact details are blanked first).

## How do I back up or move to a new computer?

- Easiest: copy the whole data folder (above) to the same place on the new computer.
- Or **Settings** → **Export as JSON** (or **Export as Markdown**) to keep a readable copy. From a terminal: `npx -y github:cmy515006420/mindferry export ~/Desktop/mindferry-backup`.

On the new computer, click **Connect** again for each AI app.

## How do I uninstall it?

1. Export your data first if you want to keep it (see above).
2. Disconnect each AI app: **Connect** → **Disconnect**, or `npx -y github:cmy515006420/mindferry disconnect <ai>`.
3. Delete the data folder (`~/.mindferry` or `%USERPROFILE%\.mindferry`) and the unzipped MindFerry folder, if you downloaded one.

Nothing else is installed. If you pasted a profile into an AI's custom instructions, remove it there.

## Does it work on Windows and Linux?

Yes, it's tested on all three. Windows has a double-click launcher (`start-windows.bat`). Linux has no launcher: run `npx -y github:cmy515006420/mindferry`. One-click connect handles each app's config location on all three, but not every app exists on every system.

## Is the web connection safe?

It's off unless you turn it on, and then:

- each AI gets its own address with a long random token; anyone without it gets nothing;
- it's read-only by default and follows that AI's sharing rule; health and money stay out unless you allowed them, and ID numbers, keys and passwords never go out;
- only the MCP endpoint is exposed, never the management page;
- requests are rate-limited and every read is in the **Access log**;
- it stops when you click **Turn off**, when the time you chose runs out, or when MindFerry closes.

The token is part of the address, so treat the address like a password: don't post it anywhere. If it leaks, click **New address**. The public address comes from a Cloudflare quick tunnel, which means traffic passes through Cloudflare. Details: [threat model](../../en/THREAT_MODEL.md#the-optional-web-connection).

## Is my data encrypted?

It's stored in your user folder with your system's normal protection. Turn on full-disk encryption (FileVault on a Mac, BitLocker on Windows) and a screen lock. Encryption inside MindFerry is planned.

## An AI app doesn't seem to know me

1. Restart the app after clicking **Connect**. It only loads MindFerry when it starts.
2. Ask it: "What do you know about me?"
3. In MindFerry, check that AI's **Access log**. No entry means it never asked: click **Connect** again, and check that `node --version` in a new terminal shows 22 or newer.
4. Check its rule on the **Sharing** tab. **Pause sharing** stops everything for that AI.

## I deleted something by mistake

- One fact: open **Recently deleted** and click **Restore**.
- A whole sync: **Undo this sync** right after it, or `mindferry undo`.
- Everything: after **Delete everything**, use **Bring back the deleted data** in **Settings** within 7 days. **Delete for good** can't be undone.

## Error messages

Every error says what happened and what to do next. All of them:

| You see | Why | What to do |
|---|---|---|
| MindFerry needs Node.js 22 or newer | Node.js is missing or too old | Install the LTS version from [nodejs.org](https://nodejs.org/), then start again. |
| Port 7788 is already in use | MindFerry is already open, or another program uses the port | Open `http://127.0.0.1:7788/`. If that isn't MindFerry, run `npx -y github:cmy515006420/mindferry start --port 7790`. |
| Another MindFerry process is writing data | The window, an AI app and a scheduled sync wrote at the same moment | Wait a few seconds and try again. |
| The data file could not be read | `store.json` was damaged, usually by hand-editing | MindFerry set it aside as a backup and started fresh. Fix the backup in a text editor and put it back if you need it. |
| "…" is not a known AI | A typo in an AI name | Run `mindferry help` to see the names. |
| Couldn't tell which AI this file came from | The file's format isn't one MindFerry knows | Pick the AI on the page, or paste the chat text with **Paste a conversation**. |
| This file is empty | The file has no content | Export again, or paste the chat text. |
| This is an image / a PDF / a document, not a chat | The wrong file was dropped | Drop the official export `.zip`, or paste the chat text. |
| No conversations were found in this file | It's an export, but not the chat part | Drop the export `.zip` itself (or the `conversations.json` / `MyActivity.json` inside). |
| File not found | The path given on the command line is wrong | Check the path, or drag the file into the window. |
| The file is larger than 512 MB | Very large export | Unzip it and drop only `conversations.json`. |
| This archive uses the large ZIP64 format | Very large zip | Unzip it and drop the `conversations.json` inside. |
| The zip file is damaged or incomplete | The download didn't finish | Download the export again. |
| Nothing was pasted | The paste box was empty | Select the chat on the website, copy, then paste. |
| This memory no longer exists | It was just deleted, maybe in another window | Refresh the page. |
| The request was malformed / This page is out of date | MindFerry restarted while the page was open | Refresh the page. |
| The user lets … read the summarized profile only | An AI asked to search past conversations without **Everything** access | Expected. Set that AI to **Everything** on the **Sharing** tab only if you trust it. |
| The user has paused sharing with … | That AI is paused | Click **Resume sharing** when you want. |
| Connecting is off in demo mode | Demo data disappears when it closes | Close the demo, start MindFerry normally, then connect. |
| Sample data is loaded right now | You can't connect AIs to the sample person | Click **Clear samples and start**, or drop in your own chats. |
| There is nothing to undo | No sync (or deleted data) to bring back | Nothing to do. |
| The … command was not found | The app's own command-line tool isn't installed, or your computer can't find it | Copy the snippet from the **Connect** page into the app's settings. |
| Connecting … failed | The app's config couldn't be changed | Copy the snippet from the **Connect** page by hand. |
| Something unexpected went wrong | A bug | Your data is safe. Refresh and retry; if it happens again, open a GitHub issue with the message (never attach real chats). |

Still stuck? [Open an issue](https://github.com/cmy515006420/mindferry/issues). Describe the problem or use the made-up samples in `examples/`.
