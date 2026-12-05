const { ActionRowBuilder, StringSelectMenuBuilder } = require("discord.js");
const { PREFIX } = require("../utils/config");
const { baseEmbed } = require("../utils/embeds");

function createHelpCommand() {
  return {
    description: "browse every module and command",
    usage: "#help [command]",

    async execute(message, args, client) {
      // #help <command> - detailed info on one command
      if (args[0]) {
        const cmd = client.commands.get(args[0].toLowerCase());
        if (!cmd) {
          return message.reply({
            embeds: [baseEmbed().setDescription(`no command called \`${args[0]}\`.`)],
          });
        }
        const embed = baseEmbed()
          .setTitle(`${PREFIX}${cmd.name}`)
          .setDescription(cmd.description || "no description.")
          .addFields(
            { name: "usage", value: `\`${cmd.usage}\``, inline: true },
            { name: "module", value: cmd.moduleName, inline: true }
          );
        return message.reply({ embeds: [embed] });
      }

      // #help - main browsable menu
      const mainEmbed = baseEmbed()
        .setTitle("fluent help")
        .setDescription("browse modules and commands")
        .addFields(
          { name: "prefix", value: `\`${PREFIX}\``, inline: true },
          { name: "commands", value: `\`${client.commands.size}\``, inline: true },
          { name: "modules", value: "select a module below to see its commands" }
        )
        .setFooter({ text: `use ${PREFIX}help <command> for detailed command info` });

      const row = new ActionRowBuilder().addComponents(
        new StringSelectMenuBuilder()
          .setCustomId("fluent-help-select")
          .setPlaceholder("select a module - page 1/1")
          .addOptions(
            client.cogs.map((cog) => ({
              label: cog.name,
              description: `${Object.keys(cog.commands).length} commands`,
              value: cog.name,
            }))
          )
      );

      const reply = await message.reply({ embeds: [mainEmbed], components: [row] });

      // Only the person who ran #help can use the menu, and it goes
      // inert after 2 minutes so old menus can't be driven forever.
      const collector = reply.createMessageComponentCollector({
        filter: (i) => i.user.id === message.author.id,
        time: 120_000,
      });

      collector.on("collect", async (interaction) => {
        const cog = client.cogs.find((c) => c.name === interaction.values[0]);
        if (!cog) return interaction.deferUpdate();

        const commandList = Object.keys(cog.commands)
          .map((name) => `\`${PREFIX}${name}\``)
          .join(" ");

        const moduleEmbed = baseEmbed()
          .setTitle(cog.name)
          .setDescription(cog.description || "\u200b")
          .addFields({ name: "commands", value: commandList || "no commands yet." })
          .setFooter({ text: `use ${PREFIX}help <command> for detailed command info` });

        await interaction.update({ embeds: [moduleEmbed], components: [row] });
      });

      collector.on("end", () => {
        row.components[0].setDisabled(true);
        reply.edit({ components: [row] }).catch(() => {});
      });
    },
  };
}

module.exports = { createHelpCommand };
