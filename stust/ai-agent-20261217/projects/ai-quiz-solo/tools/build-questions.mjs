// 把 data/questions.csv 轉成 questions.js，讓 index.html 直接雙擊開啟也能讀到題庫。
// 用法：在 ai-quiz-solo 資料夾執行  node tools/build-questions.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

// 支援雙引號欄位與欄位內逗號、換行的 CSV 解析
export function parseCSV(text) {
  text = text.replace(/^\uFEFF/, '');
  const rows = [];
  let row = [], field = '', inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') inQuotes = false;
      else field += c;
    } else if (c === '"') inQuotes = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some(v => v !== '')) rows.push(row);
      row = [];
    } else field += c;
  }
  row.push(field);
  if (row.some(v => v !== '')) rows.push(row);
  return rows;
}

export function toQuestions(text) {
  const [header, ...rows] = parseCSV(text);
  const col = name => {
    const i = header.indexOf(name);
    if (i < 0) throw new Error(`CSV 缺少欄位：${name}`);
    return i;
  };
  const c = {
    id: col('題號'), topic: col('主題'), text: col('題目'), answer: col('答案'),
    explanation: col('解析'), doc: col('文件'), source: col('來源'),
    location: col('位置'), url: col('網址'),
  };
  return rows.map((r, n) => {
    const q = Object.fromEntries(Object.entries(c).map(([k, i]) => [k, (r[i] ?? '').trim()]));
    if (q.answer !== '是' && q.answer !== '否') throw new Error(`第 ${n + 2} 列答案不是「是」或「否」：${q.answer}`);
    q.id = Number(q.id) || n + 1;
    return q;
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const questions = toQuestions(readFileSync(join(root, 'data/questions.csv'), 'utf8'));
  const js = '// 由 tools/build-questions.mjs 從 data/questions.csv 產生，請改 CSV 後重新產生，不要直接修改。\n'
    + 'window.QUESTIONS = ' + JSON.stringify(questions, null, 1) + ';\n';
  writeFileSync(join(root, 'questions.js'), js);
  console.log(`已產生 questions.js，共 ${questions.length} 題。`);
}
