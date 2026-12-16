const { EmbedBuilder } = require("discord.js");

// #85785D == rgb(133, 120, 93). This is the only place the color lives -
// change it here and every embed the bot sends updates.
const COLOR = 0x85785d;

function baseEmbed() {
  return new EmbedBuilder().setColor(COLOR);
}

module.exports = { COLOR, baseEmbed };
