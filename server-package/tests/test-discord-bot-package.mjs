// Discord bot 打包進安裝包的靜態 + 單元檢查（無 Windows 真機，以靜態斷言為主）
import { readFileSync, existsSync, mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { botStatus } from '../app/server.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const repo = join(root, '..');
let passed = 0, failed = 0;
const check = (name, cond) => { if (cond) { passed++; console.log(`PASS ${name}`); } else { failed++; console.log(`FAIL ${name}`); } };
const read = (p) => readFileSync(p, 'utf8');

const helper = read(join(root, 'scripts/discord-bot.ps1'));
const runner = read(join(root, 'scripts/run-discord-bot.ps1'));
const install = read(join(root, 'scripts/install.ps1'));
const update = read(join(root, 'scripts/update.ps1'));
const watchdog = read(join(root, 'scripts/watchdog.ps1'));
const stop = read(join(root, 'scripts/stop.ps1'));
const uninstall = read(join(root, 'scripts/uninstall.ps1'));
const buildSh = read(join(root, 'build-package.sh'));
const buildPs1 = read(join(root, 'build-package.ps1'));
const botIndex = read(join(repo, 'discord-bot/index.js'));
const botPkg = JSON.parse(read(join(repo, 'discord-bot/package.json')));

check('helper 有 Setup/Register/Start/Stop/Status', ['Setup', 'Register', 'Start', 'Stop', 'Status'].every((a) => helper.includes(`'${a}'`)));
check('排程名稱 FRC7526DiscordBot', helper.includes("FRC7526DiscordBot"));
check('排程掛掉重啟 999 次', helper.includes('-RestartCount 999'));
check('與主程式同一啟動身分', helper.includes("Get-ScheduledTask -TaskName 'FRC7526Server'"));
check('.env ACL 收緊', helper.includes('Protect-EnvAcl') && helper.includes('/inheritance:r'));
check('token 用 SecureString 輸入', helper.includes('-AsSecureString'));
check('runner 用內建 node/ffmpeg', runner.includes('runtime\\node\\node.exe') && runner.includes('FFMPEG_PATH'));
check('runner 未設定安靜結束', runner.includes('尚未設定'));
check('install 複製 discord-bot 並引導設定', install.includes("'discord-bot'") && install.includes('discord-bot.ps1'));
check('update 保留 .env/pending-meetings', update.includes("'.env', 'pending-meetings', 'bot-status.json'"));
check('update 停 bot 再覆蓋', update.includes("Stop-ScheduledTask -TaskName 'FRC7526DiscordBot'"));
check('watchdog 檢查 bot 狀態', watchdog.includes('Test-BotAndRestart'));
check('stop 一併停 bot', stop.includes('FRC7526DiscordBot'));
check('uninstall 移除 bot 排程', uninstall.includes("'FRC7526DiscordBot'"));
check('build.sh 打包 win node_modules + opus', buildSh.includes('--os=win32') && buildSh.includes('opus-v${OPUS_VERSION}-node-v127'));
check('build.ps1 打包 win node_modules + opus', buildPs1.includes('--os=win32') && buildPs1.includes('node-v127-napi-v3-win32-x64'));
check('bot 寫狀態檔', botIndex.includes('bot-status.json') && botIndex.includes('writeBotStatus'));
check('bot 不再依賴 ffmpeg-static', !botIndex.includes('ffmpeg-static') && !('ffmpeg-static' in botPkg.dependencies));
check('opus 支援 Node22 預編譯', botPkg.dependencies['@discordjs/opus'].includes('0.11'));
check('含語音加密 libsodium', 'libsodium-wrappers' in botPkg.dependencies);
for (const f of ['scripts/discord-bot.ps1', 'scripts/run-discord-bot.ps1']) {
  check(`${f} 有 UTF-8 BOM`, readFileSync(join(root, f))[0] === 0xEF);
  const s = read(join(root, f));
  check(`${f} 括號平衡`, ['{}', '()', '[]'].every(([a, b]) =>
    [...s].filter((c) => c === a).length === [...s].filter((c) => c === b).length));
}

// botStatus 單元：未安裝 / 未設定 / 在線 / 過期
const tmp = mkdtempSync(join(tmpdir(), 'frc-bot-'));
check('botStatus 未安裝', botStatus(tmp).installed === false);
mkdirSync(join(tmp, 'discord-bot'));
writeFileSync(join(tmp, 'discord-bot/index.js'), '');
check('botStatus 已安裝未設定', botStatus(tmp).installed && !botStatus(tmp).configured && !botStatus(tmp).online);
writeFileSync(join(tmp, 'discord-bot/.env'), 'DISCORD_TOKEN=x\n');
writeFileSync(join(tmp, 'discord-bot/bot-status.json'),
  JSON.stringify({ online: true, userTag: 'bot#1', recording: true, updatedAt: new Date().toISOString() }));
const on = botStatus(tmp);
check('botStatus 在線+錄音中', on.configured && on.online && on.recording && on.userTag === 'bot#1');
writeFileSync(join(tmp, 'discord-bot/bot-status.json'),
  JSON.stringify({ online: true, updatedAt: new Date(Date.now() - 10 * 60 * 1000).toISOString() }));
check('botStatus 過期視為離線', botStatus(tmp).online === false);

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
