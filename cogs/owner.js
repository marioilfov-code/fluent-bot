
const fs = require("fs");
const { exec } = require("child_process");
const { promisify } = require("util");
const { baseEmbed } = require("../utils/embeds");
const { PREFIX } = require("../utils/config");
const loadCogs = require("../handlers/loadCogs");

const execAsync = promisify(exec);

module.exports = {
  name: "owner",
  description: "bot owner tools",
  commands: {
    // Triggered as "#git push". Despite the name, it runs `git pull` -
    // it's pulling your latest files DOWN from GitHub onto the VPS.
    git: {
      description: "pulls the latest code from your GitHub repo and reloads commands - no restart",
      usage: "#git push",
      ownerOnly: true,
      async execute(message, args, client) {
        if ((args[0] || "").toLowerCase() !== "push") {
          return message.reply({ embeds: [baseEmbed().setDescription(`usage: \`${PREFIX}git push\``)] });
        }

        const sent = await message.reply({
          embeds: [baseEmbed().setDescription("pulling the latest changes...")],
        });

        try {
          const { stdout, stderr } = await execAsync("git pull", {
            cwd: process.cwd(),
            timeout: 30_000,
          });
          const output = (stdout || stderr || "already up to date.").slice(0, 1500);

          // Re-reads cogs/ from disk and rebuilds the command list without
          // killing the process, so the bot never goes offline for a cog
          // change. Changes to utils/, handlers/, base.js or package.json
          // still need `pm2 restart base` by hand.
          const count = loadCogs.reloadCogs(client);

          await sent.edit({
            embeds: [
              baseEmbed()
                .setTitle("updated")
                .setDescription(
                  `\`\`\`\n${output}\n\`\`\`\nreloaded ${count} commands - no restart needed.\n` +
                    `-# if this update touched utils/, handlers/, base.js or package.json, run \`pm2 restart base\` too.`
                ),
            ],
          });
        } catch (err) {
          await sent.edit({
            embeds: [
              baseEmbed()
                .setTitle("update failed")
                .setDescription(`\`\`\`\n${String(err.message).slice(0, 1800)}\n\`\`\``),
            ],
          });
        }
      },
    },

    ls: {
      description: "lists the bot's files and folders",
      usage: "#ls",
      ownerOnly: true,
      async execute(message) {
        const entries =
          fs
            .readdirSync(process.cwd(), { withFileTypes: true })
            .filter((e) => !["node_modules", ".git"].includes(e.name))
            .map((e) => (e.isDirectory() ? `[dir]  ${e.name}/` : `[file] ${e.name}`))
            .sort()
            .join("\n") || "empty.";

        await message.reply({
          embeds: [baseEmbed().setTitle("files").setDescription(`\`\`\`\n${entries}\n\`\`\``)],
        });
      },
    },

    sh: {
      description: "runs a shell command on the VPS, e.g. `#sh uptime`",
      usage: "#sh <command>",
      ownerOnly: true,
      async execute(message, args) {
        const cmd = args.join(" ");
        if (!cmd) {
          return message.reply({
            embeds: [baseEmbed().setDescription(`usage: \`${PREFIX}sh <command>\` - e.g. \`${PREFIX}sh uptime\``)],
          });
        }
        try {
          const { stdout, stderr } = await execAsync(cmd, {
            timeout: 15_000,
            maxBuffer: 1024 * 1024,
          });
          const out = (stdout || stderr || "command ran, no output.").slice(0, 1800);
          await message.reply({
            embeds: [baseEmbed().setTitle(`$ ${cmd}`).setDescription(`\`\`\`\n${out}\n\`\`\``)],
          });
        } catch (err) {
          await message.reply({
            embeds: [
              baseEmbed().setTitle("error").setDescription(`\`\`\`\n${String(err.message).slice(0, 1800)}\n\`\`\``),
            ],
          });
        }
      },
    },
  },
};
