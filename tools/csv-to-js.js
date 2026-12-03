// =========================================
// COSMOS · 문제 CSV → JS 변환 도구
//
// data/ 폴더의 ○○-quiz.csv 파일을 읽어서
// js/data/○○-quiz.js 파일을 새로 만듭니다.
//
// 실행: 과학 폴더의 "문제변환.bat"을 더블클릭
//   (또는 터미널에서 node tools/csv-to-js.js)
//
// CSV 열 순서: 질문, 보기1, 보기2, 보기3, 보기4, 정답(1~4), 해설, 오답풀이(선택)
// 묶음 이름은 파일 이름에서 정합니다. venus-quiz.csv → "venus"
// =========================================

const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const csvDir = path.join(root, "data");
const jsDir = path.join(root, "js", "data");
const HEADER = ["질문", "보기1", "보기2", "보기3", "보기4", "정답", "해설"];
const OPTIONAL = "오답풀이";   // 8번째 열. 없거나 비어 있어도 됩니다.

// 엑셀은 "CSV UTF-8"이 아닌 그냥 "CSV"로 저장하면 한글을 CP949로 저장합니다. 둘 다 읽습니다.
function readText(file) {
  const buf = fs.readFileSync(file);
  if (buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) return buf.slice(3).toString("utf8");
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buf);
  } catch {
    return new TextDecoder("euc-kr").decode(buf);
  }
}

// 따옴표("), 쉼표, 줄바꿈이 들어 있는 칸도 읽는 CSV 해석기
function parseCsv(text) {
  const rows = [];
  let row = [], cell = "", inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') inQuotes = false;
      else cell += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += ch;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

function convert(csvName) {
  const name = csvName.replace(/-quiz\.csv$/i, "");
  const rows = parseCsv(readText(path.join(csvDir, csvName)))
    .map(r => r.map(c => c.trim()))
    .filter(r => r.some(c => c !== ""));           // 빈 줄은 건너뜀

  const head = rows.shift() || [];
  if (HEADER.some((h, i) => head[i] !== h) || (head[7] && head[7] !== OPTIONAL)) {
    throw new Error(`첫 줄(제목 줄)이 다릅니다.\n  필요: ${HEADER.join(",")},${OPTIONAL}\n  지금: ${head.join(",")}`);
  }

  const items = rows.map((r, i) => {
    const line = i + 2;                             // 엑셀에서 보이는 줄 번호
    const [q, o1, o2, o3, o4, ans, explain, wrongNote] = r;
    if (!q) throw new Error(`${line}번째 줄: 질문이 비어 있습니다.`);
    const options = [o1, o2, o3, o4];
    if (options.some(o => !o)) throw new Error(`${line}번째 줄: 보기 4개를 모두 채워 주세요.`);
    const n = Number(ans);
    if (![1, 2, 3, 4].includes(n)) throw new Error(`${line}번째 줄: 정답은 1~4 중 하나여야 합니다. (지금: "${ans || ""}")`);
    if (!explain) throw new Error(`${line}번째 줄: 해설이 비어 있습니다.`);
    const item = { q, options, answer: n - 1, explain };
    if (wrongNote) item.wrongNote = wrongNote;
    return item;
  });

  if (!items.length) throw new Error("문제가 하나도 없습니다.");

  const js =
    `// =========================================\n` +
    `// 자동 생성 파일입니다. 직접 고치지 마세요.\n` +
    `// 원본: data/${csvName} → 고친 뒤 "문제변환.bat"을 실행하세요.\n` +
    `// =========================================\n\n` +
    `addQuiz(${JSON.stringify(name)}, ${JSON.stringify(items, null, 2)});\n`;

  fs.writeFileSync(path.join(jsDir, `${name}-quiz.js`), js, "utf8");
  return items.length;
}

fs.mkdirSync(jsDir, { recursive: true });
const files = fs.readdirSync(csvDir).filter(f => /-quiz\.csv$/i.test(f));
let failed = 0;

console.log("문제 CSV → JS 변환\n");
for (const f of files) {
  try {
    const count = convert(f);
    console.log(`  완료  ${f}  →  js/data/${f.replace(/\.csv$/i, ".js")}  (${count}문제)`);
  } catch (e) {
    failed++;
    console.log(`  실패  ${f}\n        ${e.message.replace(/\n/g, "\n        ")}`);
  }
}
console.log(failed ? `\n${failed}개 파일을 고쳐야 합니다. 실패한 파일의 JS는 바뀌지 않았습니다.` : "\n모두 변환했습니다. 브라우저에서 새로고침(F5)하세요.");
process.exitCode = failed ? 1 : 0;
