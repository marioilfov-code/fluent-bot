const { Events } = require("discord.js");
const { PREFIX } = require("../utils/config");
const { isOwner, isAuthorized } = require("../utils/permissions");
const infernStore = require("../utils/infernStore");
const afkStore = require("../utils/afkStore");
const { baseEmbed } = require("../utils/embeds");

module.exports = function registerMessageHandler(client) {
  client.on(Events.MessageCreate, async (message) => {
    if (message.author.bot) return;

    // Auto-delete for anyone on the infern list. This runs before command
    // parsing and returns early, so it catches every message from them,
    // not just ones that happen to start with the prefix.
    if (message.guild && infernStore.isInferned(message.author.id)) {
      message.delete().catch(() => {});
      return;
    }

    // AFK: clear the author's own status when they post again, unless
    // they're just re-running #afk to update their reason.
    const isAfkCommand = message.content.toLowerCase().startsWith(`${PREFIX}afk`);
    if (afkStore.get(message.author.id) && !isAfkCommand) {
      afkStore.remove(message.author.id);
      message
        .reply({ embeds: [baseEmbed().setDescription("welcome back, I removed your afk status.")] })
        .catch(() => {});
    }

    // AFK: let someone know if they just pinged a user who's afk.
    for (const [, user] of message.mentions.users) {
      if (user.id === message.author.id) continue;
      const afk = afkStore.get(user.id);
      if (!afk) continue;
      const since = Math.floor(afk.since / 1000);
      message
        .reply({
          embeds: [
            baseEmbed().setDescription(`**${user.username}** is afk: **${afk.reason}** (<t:${since}:R>)`),
          ],
        })
        .catch(() => {});
    }

    if (!message.content.startsWith(PREFIX)) return;

    const args = message.content.slice(PREFIX.length).trim().split(/\s+/);
    const commandName = args.shift().toLowerCase();
    const command = client.commands.get(commandName);
    if (!command) return;

    if (command.ownerOnly && !isOwner(message.author.id)) {
      return message.reply({
        embeds: [baseEmbed().setDescription("you can't use this command.")],
      });
    }
    if (
      command.authorizedOnly &&
      !isAuthorized(message.author.id) &&
      !isOwner(message.author.id)
    ) {
      return message.reply({
        embeds: [baseEmbed().setDescription("you can't use this command.")],
      });
    }

    try {
      await command.execute(message, args, client);
    } catch (err) {
      console.error(`error in command "${commandName}":`, err);
      message
        .reply({
          embeds: [baseEmbed().setDescription("something went wrong running that command.")],
        })
        .catch(() => {});
    }
  });
};
