const fs = require("fs");
const path = require("path");

const FILE = path.join(__dirname, "..", "data", "afk.json");

function load() {
  try {
    return JSON.parse(fs.readFileSync(FILE, "utf8"));
  } catch {
    return {};
  }
}

function save(data) {
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(data));
}

module.exports = {
  get(userId) {
    return load()[userId] || null;
  },
  set(userId, reason) {
    const data = load();
    data[userId] = { reason, since: Date.now() };
    save(data);
  },
  remove(userId) {
    const data = load();
    delete data[userId];
    save(data);
  },
};
