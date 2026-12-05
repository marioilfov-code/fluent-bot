const { AttachmentBuilder } = require("discord.js");
const sharp = require("sharp");
const { baseEmbed } = require("../utils/embeds");
const { PREFIX } = require("../utils/config");

module.exports = {
  name: "fun",
  description: "fun commands",
  commands: {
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
          // animated: true preserves frames if the source is already an
          // animated gif/webp; a static image just becomes a 1-frame gif.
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
  },
};
