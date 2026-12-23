// 把 questions.csv 轉成 questions.js（雙擊開啟的網頁不能讀旁邊的 CSV）
import { readFileSync, writeFileSync } from 'node:fs';
const text = readFileSync(new URL('../questions.csv', import.meta.url), 'utf8').replace(/^\uFEFF/, '');
function parse(t) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"' && t[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(v => v.trim()));
}
const [head, ...rows] = parse(text);
const list = rows.map(r => Object.fromEntries(head.map((h, i) => [h, r[i]])));
const bad = list.filter(x => x.答案 !== '是' && x.答案 !== '否');
if (bad.length) throw new Error('答案只能是「是」或「否」：題號 ' + bad.map(x => x.題號).join(','));
const out = list.map(x => ({ id: +x.題號, topic: x.主題, q: x.題目, a: x.答案, why: x.解析, doc: x.文件, src: x.來源, at: x.位置, url: x.網址 }));
writeFileSync(new URL('../questions.js', import.meta.url), 'window.QUESTIONS = ' + JSON.stringify(out, null, 0).replace(/},{/g, '},\n{') + ';\n');
console.log('已產生 questions.js，共', out.length, '題');
