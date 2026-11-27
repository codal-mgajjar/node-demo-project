// Old-style CommonJS helper. Left as .cjs on purpose so I can see how
// ESM files import it (module.exports shows up as the default export).

function pad(str, len) {
  str = String(str);
  return str.length >= len ? str.slice(0, len - 1) + '…' : str + ' '.repeat(len - str.length);
}

function timeAgo(iso, now = Date.now()) {
  const secs = Math.floor((now - new Date(iso).getTime()) / 1000);
  if (secs < 60) return 'just now';
  if (secs < 3600) return Math.floor(secs / 60) + 'm ago';
  if (secs < 86400) return Math.floor(secs / 3600) + 'h ago';
  return Math.floor(secs / 86400) + 'd ago';
}

function noteRow(note) {
  const box = note.done ? '[x]' : '[ ]';
  const tags = note.tags.length ? ' #' + note.tags.join(' #') : '';
  return `${note.id.slice(0, 8)}  ${box}  ${pad(note.text + tags, 50)}  ${timeAgo(note.createdAt)}`;
}

module.exports = { pad, timeAgo, noteRow };
