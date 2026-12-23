// 把 pt/private/ 的原檔（空白薪資單、時刻表、總金額後面的小字和網址）加密成公開的 pt/vault.json。改了原檔就跑一次，密碼不變。
//   node pt/scripts/lock.mjs
// private/key.json 是金鑰，跟資料庫 app_config 的 salary_key 同一把。private/ 不進 git。
// 換密碼：改資料庫 app_config 的 salary_password（雜湊）；要讓記住的裝置也重新輸入，就連 salary_key 一起換，再跑一次這個檔案。
import { readFileSync, writeFileSync, existsSync } from 'node:fs'; import { createRequire } from 'node:module'; import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const L = createRequire(import.meta.url)('../lock.js'), dir = new URL('../', import.meta.url), at = (f) => new URL(f, dir), FILES = ['form.xlsx', 'positions.json', 'extra.json'];
const quit = (text) => { console.error(text); process.exit(1); }, git = (...a) => spawnSync('git', ['-C', fileURLToPath(dir), ...a], { encoding: 'utf8' });
if (git('rev-parse').status === 0 && (git('check-ignore', '-q', 'private/form.xlsx').status !== 0 || git('ls-files', 'private').stdout.trim())) quit('停下來：pt/private/ 沒有被 .gitignore 擋住，原檔會被公開。');
for (const f of [...FILES, 'key.json']) if (!existsSync(at('private/' + f))) quit('找不到 pt/private/' + f);
const k = JSON.parse(readFileSync(at('private/key.json'), 'utf8')), files = Object.fromEntries(FILES.map((f) => [f, new Uint8Array(readFileSync(at('private/' + f)))])); for (const f of FILES.slice(1)) JSON.parse(new TextDecoder().decode(files[f]));
if (!k.id || L.un64(k.key).length !== 32) quit('private/key.json 的金鑰不對。');
const vault = await L.seal(files, k.id, k.key), back = await L.open(vault, k.key);
for (const f of FILES) if (Buffer.compare(Buffer.from(files[f]), Buffer.from(back[f]))) quit('加密後解不回原本的 ' + f + '，沒有寫檔。');
// 首頁「時刻表」下面的版本跟著換。先確認找得到，才寫檔
const month = JSON.parse(new TextDecoder().decode(files['positions.json'])).month, home = readFileSync(at('home.html'), 'utf8'), VER = /(<small id="ver">)[^<]*(<\/small>)/;
if (!month || !VER.test(home)) quit('時刻表沒有寫月份，或首頁找不到放版本的地方，沒有寫檔。');
const ver = month.replace(/\s/g, '') + '版'; writeFileSync(at('vault.json'), JSON.stringify(vault) + '\n'); writeFileSync(at('home.html'), home.replace(VER, '$1' + ver + '$2')); console.log('好了，pt/vault.json 已更新（時刻表 ' + ver + '），密碼不變。');
