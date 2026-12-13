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
   - **Bot Permissions**: check View Channels, Send Messages, Manage Messages, Embed Links, Attach Files, Read Message History, Connect, Speak. (Or paste `3271680` into the permissions integer field if the generator offers one.)
   - Copy the URL it builds at the bottom, open it in your browser, pick your server, Authorize.

This invite link is the *only* place an application ID is involved at all - it's baked into that one-time URL by Discord itself. Nothing in the bot's own code or config files ever stores or needs one. (The in-bot `#authorize` command builds this same kind of link automatically, for anyone who wants to add the bot to their own server later.)

## 3. Install

```bash
npm install
```

This installs `discord.js`, `sharp` (for `#gif`), and `discord-player` + `discord-player-youtubei` + `ffmpeg-static` (for `#play`).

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

**These four files should never be committed to GitHub** - they're already listed in `.gitignore`. GitHub should only ever hold the code.

## 5. Run it

```bash
node base.js
```

You should see something like:

```
opium is online as opium#1234
loaded 16 commands across 3 modules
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

## How `#play` works

- You must be in a voice channel; otherwise it replies "enter vc first."
- Accepts either a Spotify link or a YouTube link. Spotify doesn't let anyone stream its actual audio into a different app - that's a platform restriction - so for a Spotify link, `#play` reads the track and artist name and finds/streams the matching audio from YouTube via `discord-player-youtubei`.
- When a track ends with nothing queued next, it's a coin flip: 50% it repeats the same track, 50% it plays another track by the same artist - indefinitely.
- When you leave the voice channel, the bot leaves automatically.
- If someone else runs `#play` while you're already using it in a **different** voice channel, they're queued and told to wait their turn; once you leave, the bot moves on to them automatically. Someone in the **same** channel as you can run `#play` too - their track just joins the queue normally.
- `selfDeaf` is set to `false` and doesn't affect whether audio plays either way - it only controls whether the bot can *hear* others.

### Known issue being actively tracked: no audio / stuck "deafened" look

As of this write-up, audio still isn't confirmed playing even after: adding `discord-player-youtubei`, confirming `selfDeaf` placement against discord-player's own v7 reference and several real public bots' source code (all match what's in this repo), and enabling Outbound IPv6 in Railway's networking settings. The next concrete step is reading `pm2 logs base` immediately after running `#play` and matching the exact log lines (`now playing...`, `couldn't stream...`, `music error: ...`, or a raw stack trace) against what's actually happening - that output hasn't been shared yet, and guessing further without it isn't productive. If you're reading this because you picked this project up later: that's the next thing to check.

Two extra things this needs beyond what you already have:
- **FFmpeg** - `npm install` pulls in `ffmpeg-static` so nothing extra should be needed; if it ever fails to install on your VPS's architecture, `apt install ffmpeg -y` is the fallback.
- The **Voice States** intent is already added in `base.js` for you - it's not privileged, so there's no extra portal toggle needed for this one (unlike Message Content / Server Members).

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
| `#play <spotify or youtube link>` | plays the track's audio in your voice channel; keeps autoplaying after | everyone (must be in a VC) |
| `#afk [reason]` | sets you afk; clears automatically when you post again | everyone |
| `#ping` | shows the bot's real round-trip latency | everyone |
| `#serverinfo` | shows stats about the current server | everyone |
| `#github user <username>` | shows a GitHub user's profile | everyone |
| `#authorize` | gives you a link to add the bot to your own server | everyone |
| `#git push` | `git pull`s your repo, then hot-reloads commands (no restart) | `velox.txt` only |
| `#ls` | lists the bot's own files and folders | `velox.txt` only |
| `#sh <command>` | runs a shell command on the VPS, e.g. `#sh uptime` | `velox.txt` only |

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
- **`#music` was renamed to `#play`** and now accepts YouTube links directly, in addition to Spotify links.
- **`#git push`** actually runs `git pull` under the hood, and hot-reloads `cogs/` instead of restarting the process (see section 7).
- **`#github`** expects `#github user <username>`, matching how it's actually typed.
- **`#ping`** measures a real round trip, so the number genuinely changes every time.
- **`#afk`**'s welcome-back message mentions you directly. It still only ever sets *your own* status.
- **`#gif`** has to be used as a *reply* to a message that has an image attached.
- **`#sh`** and **`#git push`** are gated to `velox.txt` - `#sh` is effectively shell access to your server.
- **`#uninfern`** with no user clears the whole infern list; with a user mentioned, it only un-inferns that one person.
- The embed color is `#85785D` / `rgb(133, 120, 93)` everywhere.
- **`#authorize`**'s invite link includes Connect and Speak permissions for voice, on top of the original text permissions.

## Security

`#sh` and `#git push` are powerful - `#sh` is effectively a remote terminal into your server. Only ever put IDs you fully trust in `velox.txt`, and never commit `token.txt` to a public repo (it's already in `.gitignore`).
