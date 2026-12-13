const { Events } = require("discord.js");
const { PREFIX } = require("../utils/config");
const { isOwner, isAuthorized } = require("../utils/permissions");
const infernStore = require("../utils/infernStore");
const afkStore = require("../utils/afkStore");
const { baseEmbed } = require("../utils/embeds");

module.exports = function registerMessageHandler(client) {
  client.on(Events.MessageCreate, async (message) => {
    if (message.author.bot) return;

    if (message.guild && infernStore.isInferned(message.author.id)) {
      message.delete().catch(() => {});
      return;
    }

    const isAfkCommand = message.content.toLowerCase().startsWith(`${PREFIX}afk`);
    if (afkStore.get(message.author.id) && !isAfkCommand) {
      afkStore.remove(message.author.id);
      message.channel
        .send({ embeds: [baseEmbed().setDescription(`welcome back, ${message.author}.`)] })
        .catch(() => {});
    }

    for (const [, user] of message.mentions.users) {
      if (user.id === message.author.id) continue;
      const afk = afkStore.get(user.id);
      if (!afk) continue;
      const since = Math.floor(afk.since / 1000);
      message.channel
        .send({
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
      return message.channel.send({
        embeds: [baseEmbed().setDescription("you can't use this command.")],
      });
    }
    if (
      command.authorizedOnly &&
      !isAuthorized(message.author.id) &&
      !isOwner(message.author.id)
    ) {
      return message.channel.send({
        embeds: [baseEmbed().setDescription("you can't use this command.")],
      });
    }

    try {
      await command.execute(message, args, client);
    } catch (err) {
      console.error(`error in command "${commandName}":`, err);
      message.channel
        .send({
          embeds: [baseEmbed().setDescription("something went wrong running that command.")],
        })
        .catch(() => {});
    }
  });
};
