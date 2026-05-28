import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const transcriptPath =
  process.argv[2] ||
  'C:/Users/Key-33/.cursor/projects/c-Users-Key-33-Music-COVER/agent-transcripts/c3340633-26b4-4242-928d-44c40edcda86/c3340633-26b4-4242-928d-44c40edcda86.jsonl';
const outPath = path.join(__dirname, '../data/catalog.html');

const raw = fs.readFileSync(transcriptPath, 'utf8');
let best = '';

function textFromLine(line) {
  try {
    const evt = JSON.parse(line);
    const parts = evt.message?.content;
    if (Array.isArray(parts)) {
      return parts.filter((p) => p.type === 'text').map((p) => p.text).join('\n');
    }
    if (typeof parts === 'string') return parts;
  } catch {
    /* fall through */
  }
  return line;
}

for (const line of raw.split('\n')) {
  if (!line.includes('accordion-item')) continue;
  const content = textFromLine(line);
  const start = content.indexOf('<div class="accordion">');
  if (start === -1) continue;
  const endMarker = '\n</div>\n\n</div>';
  let end = content.lastIndexOf(endMarker);
  if (end === -1) end = content.lastIndexOf('</div>');
  const html = content.slice(start, end === -1 ? undefined : end + (content.includes(endMarker) ? endMarker.length : 6));
  if (html.length > best.length) best = html;
}

if (!best || !best.includes('accordion-item')) {
  console.error('No accordion HTML found in transcript');
  process.exit(1);
}

if (!best.trim().endsWith('</div>')) {
  best += '\n</div>\n';
}

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, best, 'utf8');
console.log(`Wrote ${outPath} (${best.length} bytes)`);
