# Opium

A prefix-command Discord bot (prefix: `#`), built with [discord.js](https://discord.js.org) v14.
This guide assumes you've never set up a Discord bot before, so it spells out every step.

## 1. What you need

- Node.js **20 LTS or newer** - https://nodejs.org (check with `node -v`)
- A Discord account and a server you can manage
- For VPS hosting: `git`, and ideally `pm2` to keep it running

## 2. Create the bot on Discord

1. Go to the [Discord Developer Portal](https://discord.com/developers/applications) -> **New Application**. Name it anything for now.
2. Sidebar -> **Bot** -> **Reset Token** -> copy it somewhere safe. You only see it once - if you lose it, just reset it again.
3. Still on the Bot page, turn **ON** both "Message Content Intent" and "Server Members Intent" under Privileged Gateway Intents. Message Content lets the bot read your `#commands` at all; Server Members is needed for `#serverinfo`'s bot/booster counts.
4. On the same page you can rename the bot's **username** (the running bot is currently named "opium") and set an avatar if you want.
5. Sidebar -> **OAuth2 -> URL Generator**:
   - **Scopes**: check `bot` only. (Not `applications.commands` - this bot has no slash commands.)
   - **Bot Permissions**: check View Channels, Send Messages, Manage Messages, Embed Links, Attach Files, Read Message History, Create Expressions. (Or paste `8796093148160` into the permissions integer field if the generator offers one.)
   - Copy the URL it builds at the bottom, open it in your browser, pick your server, Authorize.

This invite link is the *only* place an application ID is involved at all - it's baked into that one-time URL by Discord itself. Nothing in the bot's own code or config files ever stores or needs one. (The in-bot `#authorize` command builds this same kind of link automatically, for anyone who wants to add the bot to their own server later.)

## 3. Install

```bash
npm install
```

This installs `discord.js` and `sharp` (for `#gif`). `#cloudflare tunnel` also needs `cloudflared` on the server (see below).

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

**Never commit `token.txt` to GitHub.** GitHub should only ever hold the code.

## 5. Run it

```bash
node base.js
```

You should see something like:

```
opium is online as opium#1234
loaded 17 commands across 4 modules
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

Owners (`velox.txt`) only.

- `#cloudflare tunnel [port]` opens a Cloudflare quick tunnel to `localhost:<port>` (3000 if you give no port), DMs you the link and says "done" in the channel. The bot itself doesn't serve a website, so something has to be listening on that port or the link shows an error page.
- `#cloudflare stop` closes it. Every new tunnel gets a new random link, and anyone who has the link can open it.
- `#cloudflare check example.com` replies "cloudflare on example.com" or "no cloudflare on example.com".

The tunnel needs `cloudflared` on the server. On a normal x86-64 Debian/Ubuntu VPS:

```bash
curl -L -o cloudflared.deb https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64.deb
sudo dpkg -i cloudflared.deb
```

Without root, download the plain binary into the bot's folder instead:

```bash
curl -L -o cloudflared https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64
chmod +x cloudflared
```

Quick tunnels don't start if there is a `config.yaml` in `~/.cloudflared/`.

## Commands

Commands reply as plain messages in the channel now, not as a reply-to-your-message.

| command | what it does | who can use it |
|---|---|---|
| `#help [command]` | browse modules, or get details on one command | everyone |
| `#avatar [@user\|id]` | shows an avatar (yours if no target given) | everyone |
| `#banner [@user\|id]` | shows a profile banner | everyone |
| `#info` | about the bot | everyone |
| `#infern @user` | auto-deletes that user's messages from now on | `ids.txt` (+ owners) |
| `#uninfern [@user]` | stops it for that user, or clears the whole list with no user given | `ids.txt` (+ owners) |
| `#gif` | reply to a message with an image to convert it into a `.gif` | everyone |
| `#steal [name]` | reply to a message with a custom emoji to add it to the server | Manage Expressions permission (+ owners) |
| `#afk [reason]` | sets you afk; clears automatically when you post again | everyone |
| `#ping` | shows the bot's real round-trip latency | everyone |
| `#serverinfo` | shows stats about the current server | everyone |
| `#github user <username>` | shows a GitHub user's profile | everyone |
| `#authorize` | gives you a link to add the bot to your own server | everyone |
| `#git push` | `git pull`s your repo, then hot-reloads commands (no restart) | `velox.txt` only |
| `#ls` | lists the bot's own files and folders | `velox.txt` only |
| `#sh <command>` | runs a shell command on the VPS, e.g. `#sh uptime` | `velox.txt` only |
| `#cloudflare tunnel [port]` | DMs you a public link to that local port | `velox.txt` only |
| `#cloudflare check <domain>` | says whether a site uses Cloudflare | `velox.txt` only |
| `#cloudflare stop` | closes the tunnel | `velox.txt` only |

`#help`'s module listings show bare command names only (e.g. `` `#git` ``, not `` `#git push` ``) - run `#help <command>` for the full usage of any specific one.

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
        await message.channel.send("hi!");
      },
    },
  },
};
```

It's picked up automatically next time the bot starts (or after `#git push`, which reloads `cogs/` live), and shows up in `#help` with no extra wiring needed.

## Notes on a few judgment calls I made

- The bot is now called **Opium** everywhere in its own output (help title, info command) - renamed from "Fluent" to match what it's actually running as.
- **Every command now sends a plain message instead of a Discord reply** - no more reply-arrow pointing back at your message, and no more automatic ping of whoever ran the command.
- `#help`'s module listings went back to showing bare command names - full usage is one `#help <command>` away, instead of being crammed into the module view.
- **`#git push`** actually runs `git pull` under the hood, and hot-reloads `cogs/` instead of restarting the process (see section 7).
- **`#github`** expects `#github user <username>`, matching how it's actually typed.
- **`#ping`** measures a real round trip, so the number genuinely changes every time.
- **`#afk`**'s welcome-back message mentions you directly. It still only ever sets *your own* status.
- **`#gif`** has to be used as a *reply* to a message that has an image attached.
- **`#sh`** and **`#git push`** are gated to `velox.txt` - `#sh` is effectively shell access to your server.
- **`#uninfern`** with no user clears the whole infern list; with a user mentioned, it only un-inferns that one person.
- The embed color is `#85785D` / `rgb(133, 120, 93)` everywhere.
- **`#authorize`**'s invite link includes Create Expressions for `#steal`, on top of the text permissions.

## Security

`#sh` and `#git push` are powerful - `#sh` is effectively a remote terminal into your server. Only ever put IDs you fully trust in `velox.txt`, and never commit `token.txt` to a public repo.
