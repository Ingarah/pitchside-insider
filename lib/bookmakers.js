// Loads bookmakers from data/bookmakers.json (re-read when the file changes, so edits need no restart).
const fs = require('fs');
const path = require('path');

const FILE = path.join(__dirname, '..', 'data', 'bookmakers.json');
let cached = { mtime: 0, list: [] };

function all() {
  try {
    const mtime = fs.statSync(FILE).mtimeMs;
    if (mtime !== cached.mtime) {
      const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));
      cached = { mtime, list: (data.bookmakers || []).filter(b => b.id && b.name) };
    }
  } catch (err) {
    console.warn('[bookmakers] could not read data/bookmakers.json:', err.message);
  }
  return cached.list;
}

const find = id => all().find(b => b.id === id) || null;

module.exports = { all, find };
