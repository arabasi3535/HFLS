/* 빌드 정보 생성 — npm run build / start / test 직전에 자동 실행
 * src/buildInfo.json 에 버전(package.json), 빌드 시각(KST), 커밋 해시를 기록합니다.
 * 커밋 해시: Vercel(VERCEL_GIT_COMMIT_SHA) → GitHub Actions(GITHUB_SHA) → 로컬 git → "local"
 * (v2.38.22) 로컬에서는 package.json 버전이 바뀌었을 때만 다시 씀(아래)
 */
const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");

const root = path.join(__dirname, "..");
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));

function commit() {
  const env = process.env.VERCEL_GIT_COMMIT_SHA || process.env.GITHUB_SHA;
  if (env) return env.slice(0, 7);
  try {
    return execSync("git rev-parse --short HEAD", { cwd: root, stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
  } catch (e) {
    return "local";
  }
}

function kstNow() {
  const d = new Date(Date.now() + 9 * 3600 * 1000);
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}

const where = process.env.VERCEL ? "vercel" : process.env.GITHUB_ACTIONS ? "github" : "local";
const file = path.join(root, "src", "buildInfo.json");
let prev = null;
try {
  prev = JSON.parse(fs.readFileSync(file, "utf8"));
} catch (e) {
  prev = null;
}
// (v2.38.22) 내 컴퓨터(local)에서 시험·빌드할 때는 버전이 같으면 파일을 그대로 둠 — 시험만 돌려도 저장소 파일이 바뀌던 문제
//  · 배포(Vercel)·GitHub에서는 언제나 새로 기록(화면 「버전 정보」의 빌드 시각·커밋)
//  · 버전을 올린 뒤 처음 실행할 때는 새로 기록(새 버전 번호를 담아야 하므로)
if (where === "local" && prev && prev.version === pkg.version) {
  console.log(`[build-info] v${prev.version} · 기록 그대로(로컬, 버전 같음)`);
} else {
  const info = { version: pkg.version, builtAt: kstNow(), commit: commit(), env: where };
  fs.writeFileSync(file, JSON.stringify(info, null, 2) + "\n");
  console.log(`[build-info] v${info.version} · ${info.builtAt} KST · ${info.commit} (${where})`);
}

// 사용 안내 › 버전 정보 — README.md 변경사항을 src/changelog.json으로 정리
require("./changelog").writeChangelog(root);
