# Opium

A prefix-command Discord bot (prefix: `#`), built with [discord.js](https://discord.js.org) v14.
This guide assumes you've never set up a Discord bot before, so it spells out every step.

## 1. What you need

- Node.js **20 LTS or newer** - https://nodejs.org (check with `node -v`)
- A Discord account and a server you can manage
- For VPS hosting: `git`, and ideally `pm2` to keep it running
- For `#cloudflare tunnel`: the [`cloudflared`](https://github.com/cloudflare/cloudflared) binary installed on the server (`cloudflared --version` to check)

## 2. Create the bot on Discord

1. Go to the [Discord Developer Portal](https://discord.com/developers/applications) -> **New Application**. Name it anything for now.
2. Sidebar -> **Bot** -> **Reset Token** -> copy it somewhere safe. You only see it once - if you lose it, just reset it again.
3. Still on the Bot page, turn **ON** both "Message Content Intent" and "Server Members Intent" under Privileged Gateway Intents. Message Content lets the bot read your `#commands` at all; Server Members is needed for `#serverinfo`'s bot/booster counts.
4. On the same page you can rename the bot's **username** (the running bot is currently named "opium") and set an avatar if you want.
5. Sidebar -> **OAuth2 -> URL Generator**:
   - **Scopes**: check `bot` only. (Not `applications.commands` - this bot has no slash commands.)
   - **Bot Permissions**: check View Channels, Send Messages, Manage Messages, Embed Links, Attach Files, Read Message History. (Or paste `125952` into the permissions integer field if the generator offers one.)
   - Copy the URL it builds at the bottom, open it in your browser, pick your server, Authorize.

This invite link is the *only* place an application ID is involved at all - it's baked into that one-time URL by Discord itself. Nothing in the bot's own code or config files ever stores or needs one. (The in-bot `#authorize` command builds this same kind of link automatically, for anyone who wants to add the bot to their own server later.)

## 3. Install

```bash
npm install
```

This installs `discord.js` and `sharp` (for `#gif`).

## 4. Fill in your config files

All in the project root, plain text, one piece of info each:

| file | contents |
|---|---|
| `token.txt` | your bot token, nothing else |
| `velox.txt` | your Discord **user ID**, one per line - can use `#git push`, `#ls`, `#sh`, `#cloudflare` |
| `ids.txt` | user IDs allowed to use `#infern` / `#uninfern` (owners in `velox.txt` can always use them too) - can be left empty |
| `git_acc.txt` | your GitHub username, or a full repo URL |

To get your own Discord user ID: Discord Settings -> Advanced -> enable **Developer Mode**, then right-click your name anywhere -> **Copy User ID**.

Lines starting with `#` in `velox.txt`/`ids.txt` are treated as comments and ignored, so the example comment lines already in those files are safe to leave in.

**These four files should never be committed to GitHub** - they're already listed in `.gitignore`. GitHub should only ever hold the code.

## 5. Run it

```bash
node base.js
```

You should see something like:

```
opium is online as opium#1234
loaded 16 commands across 4 modules
```

## 6. Setting this up as a real git repo (for `#git push`)

`#git push` only works if this folder is an actual `git clone` of your GitHub repo - not a folder you uploaded files into by hand. One-time setup:

```bash
pm2 stop base          # if it's already running
cd ~
mv fluent-bot fluent-bot-old    # keep your existing config files safe
git clone https://github.com/<you>/<your-repo>.git fluent-bot
cd fluent-bot

# bring your real config back - these are gitignored, so clone didn't get them
cp ../fluent-bot-old/token.txt .
cp ../fluent-bot-old/velox.txt .
cp ../fluent-bot-old/ids.txt .
cp ../fluent-bot-old/git_acc.txt .

npm install
pm2 delete base
pm2 start base.js --name base
pm2 save
```

If your repo is **private**, `git clone`/`git pull` will ask for a username and password - GitHub no longer accepts your account password there, so you'd use a [Personal Access Token](https://github.com/settings/tokens) in its place. If the repo is **public**, no credentials are needed at all.

## 7. How `#git push` behaves

Unlike a full restart, `#git push` now:
1. Runs `git pull`
2. Re-reads everything in `cogs/` fresh and rebuilds the command list
3. Reports the new command count - **the bot never goes offline for this**

This covers changes to anything in `cogs/`. If an update also touches `utils/`, `handlers/`, `base.js`, or `package.json` (new dependency, changed shared helper, etc.), run `pm2 restart base` by hand afterward - the command will remind you to when relevant.

## How `#cloudflare` works

Owner-only (`velox.txt`), three ways to use it:

- **`#cloudflare tunnel [port]`** - starts a [Cloudflare Quick Tunnel](https://github.com/cloudflare/cloudflared) pointing at `http://localhost:<port>` (default `3000`), and once it's actually connected, **DMs you the public link** (never posted in the channel) and says "done" where you ran the command. Running it again while one's already up just gives you the same tunnel unless you ask for a different port, in which case the old one is closed first.
- **`#cloudflare check <domain>`** - checks whether a domain is proxied through Cloudflare (both by probing for Cloudflare's response headers and by checking if its nameservers are Cloudflare's), and replies with something like `cloudflare on example.com` or `no cloudflare on example.com`.
- **`#cloudflare stop`** (or `#cloudflare tunnel stop`) - closes the running tunnel.

The tunnel process is tied to the bot process - it's killed automatically if the bot exits, so it never lingers as an orphaned process. It also survives `#git push`'s cog reload without losing track of the running tunnel, the same way the state for other long-lived things in this bot does.

## Commands

Commands reply as plain messages in the channel, not as a reply-to-your-message.

| command | what it does | who can use it |
|---|---|---|
| `#help [command]` | browse modules, or get details on one command | everyone |
| `#avatar [@user\|id]` | shows an avatar (yours if no target given) | everyone |
| `#banner [@user\|id]` | shows a profile banner | everyone |
| `#info` | about the bot | everyone |
| `#infern @user` | auto-deletes that user's messages from now on | `ids.txt` (+ owners) |
| `#uninfern [@user]` | stops it for that user, or clears the whole list with no user given | `ids.txt` (+ owners) |
| `#gif` | reply to a message with an image to convert it into a `.gif` | everyone |
| `#afk [reason]` | sets you afk; clears automatically when you post again | everyone |
| `#ping` | shows the bot's real round-trip latency | everyone |
| `#serverinfo` | shows stats about the current server | everyone |
| `#github user <username>` | shows a GitHub user's profile | everyone |
| `#authorize` | gives you a link to add the bot to your own server | everyone |
| `#cloudflare tunnel [port] \| check <domain> \| stop` | see "How `#cloudflare` works" above | `velox.txt` only |
| `#git push` | `git pull`s your repo, then hot-reloads commands (no restart) | `velox.txt` only |
| `#ls` | lists the bot's own files and folders | `velox.txt` only |
| `#sh <command>` | runs a shell command on the VPS, e.g. `#sh uptime` | `velox.txt` only |

`#help`'s module listings show bare command names by default (e.g. `` `#git` ``, not `` `#git push` ``) - run `#help <command>` for the full usage of any specific one. A command that has real subcommands worth seeing up front (like `#cloudflare`) can list them explicitly instead - see "Adding your own commands later".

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
      // subcommands: ["sub1", "sub2"],  // shows "#mycommand sub1" / "#mycommand sub2" in #help instead of one bare name
      // ownerOnly: true,                // restrict to velox.txt
      // authorizedOnly: true,           // restrict to ids.txt
      async execute(message, args, client) {
        await message.channel.send("hi!");
      },
    },
  },
};
```

It's picked up automatically next time the bot starts (or after `#git push`, which reloads `cogs/` live), and shows up in `#help` with no extra wiring needed.

## Notes on a few judgment calls I made

- The bot is called **Opium** everywhere in its own output (help title, info command).
- **Every command sends a plain message instead of a Discord reply** - no reply-arrow, no automatic ping of whoever ran the command.
- **The music feature (`#play`) has been removed entirely.** Voice/UDP connectivity never worked reliably on the hosting it was tested on (confirmed as a networking-layer problem, not a code one), so it's gone rather than left in a broken state. The voice-states intent and the now-unused music dependencies were removed too.
- **`#cloudflare`** is new - tunnel, check, and stop, all gated to `velox.txt`. Needs the `cloudflared` binary installed on the server; the command tells you plainly if it's missing rather than failing silently.
- `#help`'s module listings show bare command names - full usage is one `#help <command>` away. A command can opt into listing its subcommands explicitly (see above) when hiding them would make the module view confusing, which is how `#cloudflare` shows `tunnel`/`check`/`stop` instead of one opaque `#cloudflare`.
- **`#git push`** actually runs `git pull` under the hood, and hot-reloads `cogs/` instead of restarting the process (see section 7).
- **`#github`** expects `#github user <username>`, matching how it's actually typed.
- **`#ping`** measures a real round trip, so the number genuinely changes every time.
- **`#afk`**'s welcome-back message mentions you directly. It still only ever sets *your own* status.
- **`#gif`** has to be used as a *reply* to a message that has an image attached.
- **`#sh`**, **`#git push`**, and **`#cloudflare`** are all gated to `velox.txt` - each is effectively privileged access to your server (a shell, a code update, or a public tunnel into it).
- **`#uninfern`** with no user clears the whole infern list; with a user mentioned, it only un-inferns that one person.
- The embed color is `#85785D` / `rgb(133, 120, 93)` everywhere.

## Security

`#sh`, `#git push`, and `#cloudflare tunnel` are powerful - `#sh` is effectively a remote terminal into your server, and `#cloudflare tunnel` can expose a local port to the public internet. Only ever put IDs you fully trust in `velox.txt`, and never commit `token.txt` to a public repo (it's already in `.gitignore`).
