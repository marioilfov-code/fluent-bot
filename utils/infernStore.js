const fs = require("fs");
const path = require("path");

const FILE = path.join(__dirname, "..", "data", "infern.json");

function load() {
  try {
    return new Set(JSON.parse(fs.readFileSync(FILE, "utf8")));
  } catch {
    return new Set();
  }
}

function save(set) {
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify([...set]));
}

module.exports = {
  isInferned: (id) => load().has(id),
  add(id) {
    const set = load();
    set.add(id);
    save(set);
  },
  remove(id) {
    const set = load();
    set.delete(id);
    save(set);
  },
  clear() {
    save(new Set());
  },
  list: () => [...load()],
};
