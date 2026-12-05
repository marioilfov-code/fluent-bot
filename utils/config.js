const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const PREFIX = "#";

// Reads token.txt once at startup. Throws a clear error if it's missing
// or still holds the placeholder text, instead of discord.js failing
// later with a confusing "invalid token" error.
function readToken() {
  const file = path.join(ROOT, "token.txt");
  if (!fs.existsSync(file)) {
    throw new Error(
      "token.txt is missing. Create it in the project root and paste your bot token inside."
    );
  }
  const token = fs.readFileSync(file, "utf8").trim();
  if (!token || token.includes("PASTE_YOUR")) {
    throw new Error("token.txt is empty - paste your bot token inside it.");
  }
  return token;
}

// Reads a plain-text whitelist file (velox.txt, ids.txt) fresh every time
// it's called, so editing the file takes effect without a restart.
// Blank lines and lines starting with "#" (comments) are ignored.
function readLines(filename) {
  const file = path.join(ROOT, filename);
  try {
    return fs
      .readFileSync(file, "utf8")
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith("#"));
  } catch {
    return [];
  }
}

module.exports = { ROOT, PREFIX, readToken, readLines };
