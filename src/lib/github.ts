import { fetchWithTimeout, GITHUB_TIMEOUT_MS } from "./fetch-timeout.ts";

const GITHUB_API = "https://api.github.com";

// 直連 GitHub API 補 30 秒逾時＋中文逾時/離線訊息（與 lib/api.ts 一致）；
// HTTP 狀態錯誤仍由各函式照原本文案拋出。
const GITHUB_MESSAGES = {
  timeout: "連線 GitHub 逾時，請檢查網路後再試一次。",
  offline: "無法連線到 GitHub，請檢查網路後再試一次。",
};

function githubFetch(url: string, init: RequestInit = {}): Promise<Response> {
  return fetchWithTimeout(url, init, GITHUB_TIMEOUT_MS, GITHUB_MESSAGES);
}

export interface RepoFile {
  path: string;
  type: "blob" | "tree";
  size?: number;
}

export interface RepoInfo {
  owner: string;
  repo: string;
}

const IMAGE_EXT = new Set(["png", "jpg", "jpeg", "gif", "svg", "webp", "bmp", "ico"]);
const TEXT_EXT = new Set([
  "md",
  "txt",
  "js",
  "jsx",
  "ts",
  "tsx",
  "css",
  "scss",
  "html",
  "json",
  "yaml",
  "yml",
  "xml",
  "csv",
  "py",
  "c",
  "cpp",
  "h",
  "hpp",
  "java",
  "go",
  "rs",
  "rb",
  "php",
  "sh",
  "sql",
  "toml",
  "ini",
  "env",
  "gitignore",
]);

export function parseRepo(repo: string): RepoInfo | null {
  const trimmed = repo
    .trim()
    .replace(/^https?:\/\/github\.com\//i, "")
    .replace(/\.git$/i, "")
    .replace(/\/+$/, "");
  const parts = trimmed.split("/");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  return { owner: parts[0], repo: parts[1] };
}

export function isImageFile(path: string): boolean {
  const ext = path.split(".").pop()?.toLowerCase() ?? "";
  return IMAGE_EXT.has(ext);
}

export function isTextFile(path: string): boolean {
  const ext = path.split(".").pop()?.toLowerCase() ?? "";
  return TEXT_EXT.has(ext);
}

export function githubFileUrl(repo: string, branch: string, path: string): string | null {
  const parsed = parseRepo(repo);
  if (!parsed) return null;
  return `https://github.com/${parsed.owner}/${parsed.repo}/blob/${branch}/${path}`;
}

export async function listBranches(repo: string): Promise<string[]> {
  const parsed = parseRepo(repo);
  if (!parsed) throw new Error("儲存庫格式錯誤，請使用「擁有者/儲存庫」格式");
  const res = await githubFetch(
    `${GITHUB_API}/repos/${parsed.owner}/${parsed.repo}/branches?per_page=100`,
  );
  if (!res.ok) throw new Error(`取得分支失敗（HTTP ${res.status}），請確認儲存庫存在且為公開，或稍後再試。`);
  const data = (await res.json()) as { name: string }[];
  return data.map((b) => b.name);
}

export async function listRepoFiles(repo: string, branch: string): Promise<RepoFile[]> {
  const parsed = parseRepo(repo);
  if (!parsed) throw new Error("儲存庫格式錯誤，請使用「擁有者/儲存庫」格式");
  const res = await githubFetch(
    `${GITHUB_API}/repos/${parsed.owner}/${parsed.repo}/git/trees/${encodeURIComponent(
      branch,
    )}?recursive=1`,
  );
  if (!res.ok) throw new Error(`取得檔案列表失敗（HTTP ${res.status}），請確認儲存庫與分支正確，或稍後再試。`);
  const data = (await res.json()) as {
    truncated?: boolean;
    tree?: { path: string; type: string; size?: number }[];
  };
  return (data.tree ?? [])
    .filter((node) => node.type === "blob")
    .map((node) => ({ path: node.path, type: "blob" as const, size: node.size }));
}

function encodedPath(path: string): string {
  return path.split("/").map(encodeURIComponent).join("/");
}

export async function fetchFileText(repo: string, branch: string, path: string): Promise<string> {
  const parsed = parseRepo(repo);
  if (!parsed) throw new Error("儲存庫格式錯誤，請使用「擁有者/儲存庫」格式");
  const res = await githubFetch(
    `${GITHUB_API}/repos/${parsed.owner}/${parsed.repo}/contents/${encodedPath(
      path,
    )}?ref=${encodeURIComponent(branch)}`,
  );
  if (!res.ok) throw new Error(`讀取檔案失敗（HTTP ${res.status}），請確認檔案路徑正確，或稍後再試。`);
  const data = (await res.json()) as { encoding?: string; content?: string };
  if (data.encoding !== "base64" || !data.content) throw new Error("無法解析此檔案的內容，請確認檔案不是空的，或改在 GitHub 上開啟查看。");
  const bytes = Uint8Array.from(atob(data.content.replace(/\n/g, "")), (c) => c.charCodeAt(0));
  return new TextDecoder("utf-8").decode(bytes);
}

export async function fetchFileBlobUrl(
  repo: string,
  branch: string,
  path: string,
): Promise<string> {
  const parsed = parseRepo(repo);
  if (!parsed) throw new Error("儲存庫格式錯誤，請使用「擁有者/儲存庫」格式");
  const res = await githubFetch(
    `${GITHUB_API}/repos/${parsed.owner}/${parsed.repo}/contents/${encodedPath(
      path,
    )}?ref=${encodeURIComponent(branch)}`,
    { headers: { Accept: "application/vnd.github.raw" } },
  );
  if (!res.ok) throw new Error(`讀取檔案失敗（HTTP ${res.status}），請確認檔案路徑正確，或稍後再試。`);
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}
