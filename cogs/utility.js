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
const { baseEmbed } = require("../utils/embeds");
const { resolveUser } = require("../utils/resolveUser");
const { PREFIX } = require("../utils/config");
const { createHelpCommand } = require("../handlers/helpMenu");
const afkStore = require("../utils/afkStore");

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
          .setTitle("fluent")
          .setDescription(`a custom discord bot.\n${githubLine}-# made by velox`);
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
        // Sent first with a placeholder, then edited once we know how long
        // that round trip actually took - this is a real, live number that
        // changes every time, not a fixed value.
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

        // Make sure the member cache is complete before counting bots/boosters.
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
        // The invite link needs the application's client id - discord.js
        // fetches this automatically on login, so nothing to configure.
        const clientId = client.application?.id || client.user.id;
        const inviteUrl = `https://discord.com/oauth2/authorize?client_id=${clientId}&permissions=125952&scope=bot`;

        const embed = baseEmbed().setDescription(`add **${client.user.username}** to your own server.`);
        const row = new ActionRowBuilder().addComponents(
          new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(inviteUrl).setLabel("authorize").setEmoji("➕")
        );
        await message.reply({ embeds: [embed], components: [row] });
      },
    },
  },
};
