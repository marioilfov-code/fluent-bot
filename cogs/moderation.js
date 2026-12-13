const { baseEmbed } = require("../utils/embeds");
const { resolveUser } = require("../utils/resolveUser");
const infernStore = require("../utils/infernStore");

module.exports = {
  name: "moderation",
  description: "moderation utilities",
  commands: {
    infern: {
      description: "auto-deletes every future message from a user",
      usage: "#infern @user",
      authorizedOnly: true,
      async execute(message, args, client) {
        if (!args[0]) {
          return message.channel.send({ embeds: [baseEmbed().setDescription("mention a user or give their id.")] });
        }
        const user = await resolveUser(message, args, client);
        if (!user) {
          return message.channel.send({ embeds: [baseEmbed().setDescription("couldn't find that user.")] });
        }
        infernStore.add(user.id);
        await message.channel.send({
          embeds: [baseEmbed().setDescription(`now auto-deleting messages from **${user.tag}**.`)],
        });
      },
    },

    uninfern: {
      description: "stops auto-deleting a user's messages (or clears the whole list if no user is given)",
      usage: "#uninfern [@user]",
      authorizedOnly: true,
      async execute(message, args, client) {
        if (!args[0]) {
          infernStore.clear();
          return message.channel.send({ embeds: [baseEmbed().setDescription("cleared the entire infern list.")] });
        }
        const user = await resolveUser(message, args, client);
        if (!user) {
          return message.channel.send({ embeds: [baseEmbed().setDescription("mention a user or give their id.")] });
        }
        infernStore.remove(user.id);
        await message.channel.send({
          embeds: [baseEmbed().setDescription(`stopped auto-deleting messages from **${user.tag}**.`)],
        });
      },
    },
  },
};
