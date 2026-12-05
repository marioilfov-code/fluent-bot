# Fluent

A prefix-command Discord bot (prefix: `#`), built with [discord.js](https://discord.js.org) v14.
This guide assumes you've never set up a Discord bot before, so it spells out every step.

## 1. What you need

- Node.js **20 LTS or newer** - https://nodejs.org (check with `node -v`)
- A Discord account and a server you can manage
- For VPS hosting: `git`, and ideally `pm2` for auto-restart

## 2. Create the bot on Discord

1. Go to the [Discord Developer Portal](https://discord.com/developers/applications) -> **New Application**. Name it anything for now.
2. Sidebar -> **Bot** -> **Reset Token** -> copy it somewhere safe. You only see it once - if you lose it, just reset it again.
3. Still on the Bot page, turn **ON** "Message Content Intent" under Privileged Gateway Intents. Without this, the bot can see that messages exist but can't read what's in them, so none of your `#commands` will work.
4. On the same page you can rename the bot's **username** to "Fluent" (and set an avatar) if you want.
5. Sidebar -> **OAuth2 -> URL Generator**:
   - **Scopes**: check `bot` only. (Not `applications.commands` - this bot has no slash commands.)
   - **Bot Permissions**: check View Channels, Send Messages, Manage Messages, Embed Links, Attach Files, Read Message History. (Or just paste `125952` into the permissions integer field if the generator offers one.)
   - Copy the URL it builds at the bottom, open it in your browser, pick your server, Authorize.

This invite link is the *only* place an application ID is involved at all - it's baked into that one-time URL by Discord itself. Nothing in the bot's own code or config files ever stores or needs one.

## 3. Install

```bash
npm install
```

This installs `discord.js` and `sharp` (used by `#gif` to produce the gif).

## 4. Fill in your config files

All in the project root, plain text, one piece of info each:

| file | contents |
|---|---|
| `token.txt` | your bot token, nothing else |
| `velox.txt` | your Discord **user ID**, one per line - can use `#git push`, `#ls`, `#sh` |
| `ids.txt` | user IDs allowed to use `#infern` / `#uninfern` (owners in `velox.txt` can always use them too) - can be left empty |
| `git_acc.txt` | your GitHub username, or a full repo URL |

To get your own Discord user ID: Discord Settings -> Advanced -> enable **Developer Mode**, then right-click your name anywhere -> **Copy User ID**.

Lines starting with `#` in `velox.txt`/`ids.txt` are treated as comments and ignored, so the example comment lines already in those files are safe to leave in.

## 5. Run it

```bash
node index.js
```

You should see something like:

```
fluent is online as Fluent#1234
loaded 9 commands across 4 modules
```

## 6. Running it for real (VPS)

```bash
npm install -g pm2
pm2 start index.js --name fluent
pm2 save
pm2 startup      # follow the printed command so it survives a reboot too
```

`#git push` depends on a process manager like pm2: it runs `git pull` and then deliberately exits, so pm2 brings it back up running the new code. If you only run `node index.js` directly in a terminal, the bot will just stop after `#git push` and you'll have to start it again yourself.

For `#git push` to have anything to pull, this folder needs to already be a clone of **your own** GitHub repo (`git clone <your-repo-url> .`), with credentials (SSH key or a token) set up on the VPS so `git pull` doesn't stop and ask for a password.

## Commands

| command | what it does | who can use it |
|---|---|---|
| `#help [command]` | browse modules, or get details on one command | everyone |
| `#avatar [@user\|id]` | shows an avatar (yours if no target given) | everyone |
| `#banner [@user\|id]` | shows a profile banner | everyone |
| `#info` | about the bot | everyone |
| `#infern @user` | auto-deletes that user's messages from now on | `ids.txt` (+ owners) |
| `#uninfern [@user]` | stops it for that user, or clears the whole list with no user given | `ids.txt` (+ owners) |
| `#gif` | reply to a message with an image to convert it into a `.gif` | everyone |
| `#git push` | `git pull`s your repo, then restarts the bot | `velox.txt` only |
| `#ls` | lists the bot's own files and folders | `velox.txt` only |
| `#sh <command>` | runs a shell command on the VPS, e.g. `#sh uptime` | `velox.txt` only |

## Adding your own commands later

Drop a new file into `cogs/`, shaped like the existing ones:

```js
module.exports = {
  name: "mymodule",
  description: "what this module is for",
  commands: {
    mycommand: {
      description: "what it does",
      usage: "#mycommand",
      // ownerOnly: true,       // restrict to velox.txt
      // authorizedOnly: true,  // restrict to ids.txt
      async execute(message, args, client) {
        await message.reply("hi!");
      },
    },
  },
};
```

It's picked up automatically next time the bot starts, and shows up in `#help` with no extra wiring needed.

## Notes on a few judgment calls I made

- **`#git push`** actually runs `git pull` under the hood - from your description, "push" meant pulling your latest files *down* onto the VPS, not pushing commits.
- **`#gif`** has to be used as a *reply* to a message that has an image attached. It's not fully specified what effect you wanted, so I implemented the literal "turn this photo into a gif" - a static image becomes a one-frame gif; an already-animated gif/webp keeps its frames.
- **`#sh`** wasn't explicitly restricted in your message, but it's effectively shell access to your server, so I gated it to `velox.txt` like `#git`/`#ls` rather than leaving it open.
- **`#uninfern`** with no user clears the whole infern list; with a user mentioned, it only un-inferns that one person.
- The embed color is `#85785D` / `rgb(133, 120, 93)` everywhere. The colored strip down the left edge of every embed in your screenshot *is* just Discord's standard rendering of an embed's `color` property - no special styling trick needed beyond setting it.
- Your original link (`apacheli/discord-api-libs`) turned out to be a curated *list* of Discord libraries across every language, not an installable library itself - so I built this on **discord.js**, the most common and best-documented choice for exactly this (prefix commands, embeds, select menus, Node.js hosting).

## Security

`#sh` and `#git push` are powerful - `#sh` is effectively a remote terminal into your server. Only ever put IDs you fully trust in `velox.txt`, and never share `token.txt` or commit it to a public repo (it's already in `.gitignore`).

If `sharp`'s prebuilt gif encoder ever fails to install on your particular VPS (rare, but possible on unusual architectures), let me know and the `#gif` command can be swapped to shell out to `ffmpeg` instead.
