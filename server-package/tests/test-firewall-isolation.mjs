// firewall-isolation.ps1 靜態檢查（本機無 Windows/PowerShell，無法真機驗證）：
// 1) 腳本含必要護欄（管理員檢查、WhatIf、Remove、FRC7526 前綴、閘道/DNS 例外、RDP 警告）
// 2) 以 JS 鏡像重算區段切割/連接埠封鎖邏輯，驗證演算法正確（與 ps1 同邏輯）
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const ps1 = readFileSync(join(root, 'scripts/firewall-isolation.ps1'), 'utf8');
const readme = readFileSync(join(root, 'README-安裝說明.md'), 'utf8');
let passed = 0, failed = 0;
const check = (name, cond) => { if (cond) { passed++; console.log(`PASS ${name}`); } else { failed++; console.log(`FAIL ${name}`); } };

for (const [name, needle] of [
  ['管理員檢查', 'Test-IsAdmin'],
  ['WhatIf 模式', '[switch]$WhatIf'],
  ['Remove 還原模式', '[switch]$Remove'],
  ['規則前綴 FRC7526-', "$RulePrefix = 'FRC7526-'"],
  ['閘道自動偵測', 'Get-NetRoute'],
  ['DNS 自動偵測', 'Get-DnsClientServerAddress'],
  ['587 開關', 'AllowMail587'],
  ['Discord 語音 UDP 放行', '50000-65535'],
  ['NoDiscordVoice 開關', 'NoDiscordVoice'],
  ['cloudflared 7844', '7844'],
  ['私有網段 10/8', "'10.0.0.0'"],
  ['私有網段 172.16/12', "'172.16.0.0'"],
  ['私有網段 192.168/16', "'192.168.0.0'"],
  ['IPv6 ULA', 'fc00::/7'],
  ['RDP 不弄斷警告', '遠端桌面（RDP）'],
  ['套用前確認', '確認套用以上規則'],
  ['只綁伺服器程序', 'runtime\\node\\node.exe'],
  ['不改系統預設說明', '不改 Windows 防火牆的系統預設'],
]) check(`腳本含 ${name}`, ps1.includes(needle));
check('README 有防火牆隔離章節', readme.includes('主機防火牆隔離腳本'));
check('腳本有 UTF-8 BOM（PS 5.1 中文）', readFileSync(join(root, 'scripts/firewall-isolation.ps1'))[0] === 0xEF);
// 括號平衡（粗略語法檢查）
for (const [open, close] of [['{', '}'], ['(', ')'], ['[', ']']]) {
  const a = [...ps1].filter((c) => c === open).length;
  const b = [...ps1].filter((c) => c === close).length;
  check(`括號平衡 ${open}${close}`, a === b);
}

// JS 鏡像：Get-RangesExcluding
const ip2n = (ip) => ip.split('.').reduce((a, o) => a * 256 + Number(o), 0);
const n2ip = (n) => [24, 16, 8, 0].map((s) => Math.floor(n / 2 ** s) % 256).join('.');
function rangesExcluding(start, end, exclude) {
  const points = [...new Set(exclude.filter((x) => x >= start && x <= end))].sort((a, b) => a - b);
  const out = []; let cursor = start;
  for (const p of points) { if (p > cursor) out.push([cursor, p - 1]); cursor = p + 1; }
  if (cursor <= end) out.push([cursor, end]);
  return out.map(([a, b]) => (a === b ? n2ip(a) : `${n2ip(a)}-${n2ip(b)}`));
}
const gw = ip2n('192.168.1.1'), dns = ip2n('192.168.1.53');
const blocked = rangesExcluding(ip2n('192.168.0.0'), ip2n('192.168.255.255'), [gw, dns]);
check('區段切割排除閘道/DNS', blocked.length === 3
  && blocked[0] === '192.168.0.0-192.168.1.0'
  && blocked[1] === '192.168.1.2-192.168.1.52'
  && blocked[2] === '192.168.1.54-192.168.255.255');
check('例外在區段外不影響', rangesExcluding(ip2n('10.0.0.0'), ip2n('10.255.255.255'), [gw]).join() === '10.0.0.0-10.255.255.255');
check('例外在區段起點', rangesExcluding(ip2n('10.0.0.0'), ip2n('10.0.0.2'), [ip2n('10.0.0.0')]).join() === '10.0.0.1-10.0.0.2');

// JS 鏡像：Get-BlockedPortRanges
function blockedPorts(allowed) {
  const intervals = allowed.map((x) => {
    const m = String(x).match(/^(\d+)-(\d+)$/);
    return m ? [Number(m[1]), Number(m[2])] : [Number(x), Number(x)];
  }).sort((a, b) => a[0] - b[0]);
  const out = []; let cursor = 1;
  for (const [lo, hi] of intervals) {
    if (lo > cursor) out.push(lo - 1 === cursor ? `${cursor}` : `${cursor}-${lo - 1}`);
    cursor = Math.max(cursor, hi + 1);
  }
  if (cursor <= 65535) out.push(`${cursor}-65535`);
  return out;
}
check('連接埠只允許 53/443', blockedPorts([53, 443]).join() === '1-52,54-442,444-65535');
check('連接埠允許 53/443/587', blockedPorts([53, 443, 587]).join() === '1-52,54-442,444-586,588-65535');
check('UDP 只允許 53', blockedPorts([53]).join() === '1-52,54-65535');
check('UDP 允許 53+Discord語音', blockedPorts([53, '50000-65535']).join() === '1-52,54-49999');

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
