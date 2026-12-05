const { Events } = require("discord.js");
const { PREFIX } = require("../utils/config");
const { isOwner, isAuthorized } = require("../utils/permissions");
const infernStore = require("../utils/infernStore");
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
