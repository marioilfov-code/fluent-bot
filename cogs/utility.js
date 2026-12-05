const fs = require("fs");
const path = require("path");
const { baseEmbed } = require("../utils/embeds");
const { resolveUser } = require("../utils/resolveUser");
const { createHelpCommand } = require("../handlers/helpMenu");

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
  },
};
