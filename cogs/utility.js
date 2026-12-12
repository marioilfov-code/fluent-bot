const fs = require("fs");
const path = require("path");
const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  AttachmentBuilder,
} = require("discord.js");
const sharp = require("sharp");
const { Player } = require("discord-player");
const { DefaultExtractors } = require("@discord-player/extractor");
const { baseEmbed } = require("../utils/embeds");
const { resolveUser } = require("../utils/resolveUser");
const { PREFIX } = require("../utils/config");
const { createHelpCommand } = require("../handlers/helpMenu");
const afkStore = require("../utils/afkStore");

// ===================== #music support =====================
// discord-player resolves the Spotify link's metadata, then finds and
// streams matching audio from YouTube - actual Spotify audio can't be
// streamed directly into anything else, Spotify's platform doesn't allow
// that for anyone, so this is the standard, legitimate pattern every
// "Spotify link" Discord music bot actually uses under the hood.
//
// The player instance lives on `client.musicPlayer` rather than a
// module-local variable so it survives `#git push`'s cog hot-reload - an
// in-progress voice connection won't get orphaned by a reload.

function musicNodeOptions(textChannel) {
  return {
    metadata: { textChannel },
    leaveOnEmpty: true,
    leaveOnEmptyCooldown: 15_000,
    leaveOnEnd: false, // our own 50/50 logic below keeps picking the next track
    leaveOnStop: true,
    selfDeaf: false, // don't sit deafened in the voice channel
  };
}

async function startNextInQueue(client, guildId) {
  const sessions = client.musicSessions;
  const session = sessions.get(guildId);
  if (!session || session.pending.length === 0) {
    sessions.delete(guildId);
    return;
  }
  const next = session.pending.shift();
  sessions.set(guildId, {
    requesterId: next.message.author.id,
    channelId: next.voiceChannel.id,
    pending: session.pending,
  });
  try {
    await getPlayer(client).play(next.voiceChannel, next.link, {
      nodeOptions: musicNodeOptions(next.message.channel),
    });
    await next.message
      .reply({ embeds: [baseEmbed().setDescription("it's your turn now - starting your track.")] })
      .catch(() => {});
  } catch (err) {
    await next.message
      .reply({ embeds: [baseEmbed().setDescription(`couldn't play that: \`${err.message}\``)] })
      .catch(() => {});
    startNextInQueue(client, guildId);
  }
}

function registerMusicEvents(player, client) {
  player.events.on("playerStart", (queue, track) => {
    queue.metadata?.textChannel
      ?.send({
        embeds: [baseEmbed().setDescription(`now playing **${track.title}** by **${track.author}**.`)],
      })
      .catch(() => {});
  });

  // A track ended on its own with nothing else queued - flip a coin and
  // either repeat it or play another track by the same artist, forever,
  // until the listener leaves (handled by leaveOnEmpty above).
  player.events.on("playerFinish", async (queue, track) => {
    try {
      if (queue.deleted || queue.tracks.size > 0) return;
      const repeat = Math.random() < 0.5;
      const nextQuery = repeat ? track.url : track.author;
      const channel = queue.channel;
      if (!channel) return;
      await player.play(channel, nextQuery, { nodeOptions: queue.options });
    } catch (err) {
      console.error("music autoplay failed:", err);
    }
  });

  player.events.on("playerError", (queue, error) => {
    console.error("music playback error:", error);
    queue.metadata?.textChannel
      ?.send({
        embeds: [baseEmbed().setDescription(`something went wrong playing that: \`${error?.message ?? error}\``)],
      })
      .catch(() => {});
  });

  // The stream for a track couldn't be loaded (for a Spotify link that usually
  // means nothing could bridge it to real audio). Without this listener the
  // bot just sits in the voice channel in silence.
  player.events.on("playerSkip", (queue, track, reason, description) => {
    console.error("music track skipped:", track?.title, reason, description);
    const why = description ? `: \`${description}\`` : ".";
    queue.metadata?.textChannel
      ?.send({
        embeds: [baseEmbed().setDescription(`couldn't stream **${track?.title ?? "that track"}**${why}`)],
      })
      .catch(() => {});
  });

  // Queue-level errors, e.g. the voice connection never became ready.
  player.events.on("error", (queue, error) => {
    console.error("music queue error:", error);
    queue.metadata?.textChannel
      ?.send({ embeds: [baseEmbed().setDescription(`music error: \`${error?.message ?? error}\``)] })
      .catch(() => {});
  });

  // Fires once the voice channel has no real members left - leaveOnEmpty
  // above already handles the actual disconnect; this just moves on to
  // whoever's next in this guild's queue, if anyone.
  player.events.on("emptyChannel", (queue) => {
    const guildId = queue.guild?.id;
    if (guildId) startNextInQueue(client, guildId).catch(() => {});
  });
}

// discord-player v7 has no built-in YouTube extractor, and a Spotify link only
// gives metadata - the audio has to be bridged through an extractor that can
// actually stream. `npm i discord-player-youtubei` adds one. It's optional: if
// the package is missing this just logs a warning instead of breaking the
// whole utility module.
async function loadMusicExtractors(player) {
  try {
    const { YoutubeiExtractor } = require("discord-player-youtubei");
    await player.extractors.register(YoutubeiExtractor, {});
  } catch (err) {
    console.error("YouTube extractor not loaded (npm i discord-player-youtubei):", err.message);
  }
  await player.extractors.loadMulti(DefaultExtractors);
}

function getPlayer(client) {
  if (!client.musicPlayer) {
    const player = new Player(client);
    // #music awaits this so the first command after a restart doesn't race
    // the extractors that are still loading.
    player.extractorsReady = loadMusicExtractors(player).catch((err) =>
      console.error("failed to load music extractors:", err)
    );
    registerMusicEvents(player, client);
    client.musicPlayer = player;
    client.musicSessions ??= new Map(); // guildId -> { requesterId, channelId, pending: [{ message, link, voiceChannel }] }

    // One-time printout of the voice / encryption / ffmpeg libs that are
    // installed - handy when the bot joins a voice channel but stays silent.
    try {
      console.log(player.scanDeps());
    } catch {
      // scanDeps isn't available in this discord-player version
    }
  }
  return client.musicPlayer;
}

// The voice-state cache can be empty (e.g. the GuildVoiceStates intent
// wasn't applied yet) - in that case ask Discord directly.
async function getVoiceChannel(message) {
  const cached = message.member?.voice?.channel;
  if (cached) return cached;
  try {
    const vs = await message.client.rest.get(
      `/guilds/${message.guild.id}/voice-states/${message.author.id}`
    );
    return message.guild.channels.cache.get(vs.channel_id) ?? null;
  } catch (err) {
    if (err.status !== 404) console.error("voice state fetch failed:", err);
    return null; // 404 = the user really isn't in a voice channel
  }
}
// ============================================================

module.exports = {
  name: "utility",
  description: "general utility commands",
  commands: {
    avatar: {
      description: "shows a user's avatar",
      usage: "#avatar [@user|id]",
      async execute(message, args, client) {
        const user = await resolveUser(message, args, client);
        if (!user) {
          return message.reply({ embeds: [baseEmbed().setDescription("couldn't find that user.")] });
        }
        const embed = baseEmbed()
          .setTitle(`${user.username}'s avatar`)
          .setImage(user.displayAvatarURL({ size: 4096 }));
        await message.reply({ embeds: [embed] });
      },
    },

    banner: {
      description: "shows a user's profile banner",
      usage: "#banner [@user|id]",
      async execute(message, args, client) {
        const target = await resolveUser(message, args, client);
        if (!target) {
          return message.reply({ embeds: [baseEmbed().setDescription("couldn't find that user.")] });
        }
        // Cached user objects don't carry banner data - force a fresh
        // REST fetch to get it.
        const user = await client.users.fetch(target.id, { force: true });
        const banner = user.bannerURL({ size: 4096 });
        if (!banner) {
          return message.reply({
            embeds: [baseEmbed().setDescription(`**${user.username}** doesn't have a banner set.`)],
          });
        }
        const embed = baseEmbed().setTitle(`${user.username}'s banner`).setImage(banner);
        await message.reply({ embeds: [embed] });
      },
    },

    info: {
      description: "shows information about the bot",
      usage: "#info",
      async execute(message) {
        let github = "not set";
        try {
          github = fs.readFileSync(path.join(__dirname, "..", "git_acc.txt"), "utf8").trim() || "not set";
        } catch {
          // git_acc.txt missing - leave as "not set"
        }
        const githubLine =
          github !== "not set"
            ? `[github](${github.startsWith("http") ? github : `https://github.com/${github}`})\n\n`
            : "\n";

        const embed = baseEmbed()
          .setTitle("opium")
          .setDescription(`**Opium, an advanced multipurpose discord experience**
\n${githubLine}-# made by velox`);
        await message.reply({ embeds: [embed] });
      },
    },

    help: createHelpCommand(),

    // Moved here from the old "fun" module, which was folded into utility.
    gif: {
      description: "reply to a message that has an image to turn it into a gif",
      usage: `${PREFIX}gif (used as a reply to an image)`,
      async execute(message) {
        if (!message.reference) {
          return message.reply({
            embeds: [baseEmbed().setDescription(`reply to a message that has an image with \`${PREFIX}gif\`.`)],
          });
        }

        const refMessage = await message.fetchReference().catch(() => null);
        const attachment = refMessage?.attachments.find((a) => (a.contentType || "").startsWith("image/"));
        if (!attachment) {
          return message.reply({
            embeds: [baseEmbed().setDescription("that message doesn't have an image attached.")],
          });
        }

        try {
          const res = await fetch(attachment.url);
          const buffer = Buffer.from(await res.arrayBuffer());
          const gifBuffer = await sharp(buffer, { animated: true }).gif().toBuffer();
          const file = new AttachmentBuilder(gifBuffer, { name: "fluent.gif" });
          await message.reply({ files: [file] });
        } catch (err) {
          await message.reply({
            embeds: [baseEmbed().setDescription(`couldn't convert that image: \`${err.message}\``)],
          });
        }
      },
    },

    music: {
      description: "plays a Spotify or YouTube link's audio in your voice channel",
      usage: "#music <spotify or youtube link>",
      async execute(message, args, client) {
        const voiceChannel = await getVoiceChannel(message);
        if (!voiceChannel) {
          return message.reply({ embeds: [baseEmbed().setDescription("enter vc first.")] });
        }

        const link = args[0];
        if (!link) {
          return message.reply({
            embeds: [baseEmbed().setDescription(`usage: \`${PREFIX}music <spotify or youtube link>\``)],
          });
        }

        if (!client.musicSessions) client.musicSessions = new Map();
        const sessions = client.musicSessions;
        const player = getPlayer(client);
        await player.extractorsReady;

        let existing = sessions.get(message.guild.id);
        if (existing && !player.nodes.get(message.guild.id)) {
          // our bookkeeping thinks a session is active but the real queue
          // is gone (error, manual disconnect, etc.) - treat it as stale
          sessions.delete(message.guild.id);
          existing = null;
        }

        if (existing && existing.channelId !== voiceChannel.id) {
          existing.pending.push({ message, link, voiceChannel });
          return message.reply({ embeds: [baseEmbed().setDescription("you're in queue, wait your turn.")] });
        }

        if (!existing) {
          sessions.set(message.guild.id, {
            requesterId: message.author.id,
            channelId: voiceChannel.id,
            pending: [],
          });
        }

        try {
          await player.play(voiceChannel, link, { nodeOptions: musicNodeOptions(message.channel) });
        } catch (err) {
          if (!existing) sessions.delete(message.guild.id);
          await message.reply({
            embeds: [baseEmbed().setDescription(`couldn't play that link: \`${err.message}\``)],
          });
        }
      },
    },

    afk: {
      description: "sets your status to afk with an optional reason",
      usage: "#afk [reason]",
      async execute(message, args) {
        const reason = args.join(" ") || "afk";
        afkStore.set(message.author.id, reason);
        await message.reply({
          embeds: [
            baseEmbed().setDescription(
              `**${message.author.username}**, you're now afk with reason: **${reason}**`
            ),
          ],
        });
      },
    },

    ping: {
      description: "shows the bot's latency",
      usage: "#ping",
      async execute(message) {
        const sent = await message.reply({
          embeds: [baseEmbed().setDescription("-# **Fluent's** latency\n-# **latency** → `...`")],
        });
        const ms = sent.createdTimestamp - message.createdTimestamp;
        await sent.edit({
          embeds: [baseEmbed().setDescription(`-# **Fluent's** latency\n-# **latency** → \`${ms}ms\``)],
        });
      },
    },

    serverinfo: {
      description: "shows information about the current server",
      usage: "#serverinfo",
      async execute(message) {
        const guild = message.guild;
        if (!guild) {
          return message.reply({ embeds: [baseEmbed().setDescription("this only works in a server.")] });
        }

        await guild.members.fetch().catch(() => {});

        const created = Math.floor(guild.createdTimestamp / 1000);
        const channels = guild.channels.cache;
        const textCount = channels.filter((c) => c.type === ChannelType.GuildText).size;
        const categoryCount = channels.filter((c) => c.type === ChannelType.GuildCategory).size;
        const voiceCount = channels.filter((c) => c.type === ChannelType.GuildVoice).size;

        const members = guild.members.cache;
        const botCount = members.filter((m) => m.user.bot).size;
        const boosterCount = members.filter((m) => m.premiumSince).size;

        const embed = baseEmbed()
          .setTitle(guild.name)
          .setDescription(guild.description || null)
          .addFields(
            { name: "created", value: `<t:${created}:F> (<t:${created}:R>)` },
            {
              name: `channels (${channels.size})`,
              value: `text: \`${textCount}\`\ncategories: \`${categoryCount}\`\nvoice: \`${voiceCount}\``,
              inline: true,
            },
            {
              name: `members (${guild.memberCount})`,
              value: `members: \`${guild.memberCount - botCount}\`\nbots: \`${botCount}\`\nboosters: \`${boosterCount}\``,
              inline: true,
            },
            {
              name: "boosts",
              value: `boosts: \`${guild.premiumSubscriptionCount || 0}\`\nlevel: \`${guild.premiumTier}\`\nvanity: \`${
                guild.vanityURLCode ? `discord.gg/${guild.vanityURLCode}` : "none"
              }\``,
            },
            {
              name: `counts (${guild.stickers.cache.size + guild.emojis.cache.size + guild.roles.cache.size})`,
              value: `stickers: \`${guild.stickers.cache.size}\`\nemojis: \`${guild.emojis.cache.size}\`\nroles: \`${guild.roles.cache.size}\``,
            }
          );
        if (guild.iconURL()) embed.setThumbnail(guild.iconURL({ size: 512 }));

        await message.reply({ embeds: [embed] });
      },
    },

    github: {
      description: "shows a GitHub user's profile",
      usage: "#github user <username>",
      async execute(message, args) {
        const username = (args[0] || "").toLowerCase() === "user" ? args[1] : null;
        if (!username) {
          return message.reply({
            embeds: [baseEmbed().setDescription(`usage: \`${PREFIX}github user <username>\``)],
          });
        }
        try {
          const res = await fetch(`https://api.github.com/users/${encodeURIComponent(username)}`);
          if (res.status === 404) {
            return message.reply({
              embeds: [baseEmbed().setDescription(`no GitHub user found called \`${username}\`.`)],
            });
          }
          if (!res.ok) {
            return message.reply({
              embeds: [baseEmbed().setDescription("GitHub didn't respond properly - try again in a bit.")],
            });
          }
          const user = await res.json();
          const createdUnix = Math.floor(new Date(user.created_at).getTime() / 1000);

          const embed = baseEmbed()
            .setTitle(user.login)
            .setURL(user.html_url)
            .setThumbnail(user.avatar_url)
            .setDescription(
              `followers → \`${user.followers}\` • following → \`${user.following}\`\n` +
                `public repos → \`${user.public_repos}\` • public gists → \`${user.public_gists}\`\n` +
                `created → <t:${createdUnix}:D> (<t:${createdUnix}:R>)`
            );

          const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(user.html_url).setLabel("profile").setEmoji("🔗")
          );

          await message.reply({ embeds: [embed], components: [row] });
        } catch (err) {
          await message.reply({ embeds: [baseEmbed().setDescription(`couldn't reach GitHub: \`${err.message}\``)] });
        }
      },
    },

    authorize: {
      description: "gives you a link to add the bot to your own server",
      usage: "#authorize",
      async execute(message, args, client) {
        const clientId = client.application?.id || client.user.id;
        const inviteUrl = `https://discord.com/oauth2/authorize?client_id=${clientId}&permissions=3271680&scope=bot`;

        const embed = baseEmbed().setDescription(`add **${client.user.username}** to your own server.`);
        const row = new ActionRowBuilder().addComponents(
          new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(inviteUrl).setLabel("authorize").setEmoji("➕")
        );
        await message.reply({ embeds: [embed], components: [row] });
      },
    },
  },
};
