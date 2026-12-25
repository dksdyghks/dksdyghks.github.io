// 책장 (app.js's part): 메모's 백업 and 가져오기, as sheets
import { $, NO } from './app.js';
import { act, backupParts, openBackup, sealedBackup } from './app-memo-store.js';
import { saveFile } from './app-share.js';
import { confirmBox, sheet, closeSheet, size, toast } from './app-ui.js';
import { localDay } from './store.js';

const named = (end) => `메모-${NO}-${localDay()}${end}`;
const give = (blob, end) => { if (saveFile(blob, named(end))) toast('내려받았습니다'); };
const plain = (parts, i) => give(parts[i], (parts.length > 1 ? `-${i + 1}of${parts.length}` : '') + '.json');
// 백업: one file, or several where there is much; with a password written in, one encrypted file
async function backupSheet() {
  let parts;
  try { parts = await backupParts(); } catch (e) { return toast('백업 파일을 만들지 못했습니다. 다시 해 주세요.', 5500); }
  if (!parts.length) return toast('백업할 메모가 없습니다');
  const box = sheet(`<h2>메모 백업</h2><form class="mm-form"><label class="field"><span>암호 (비워 두면 암호 없이 받습니다)</span><input type="password" name="secret" autocomplete="new-password" maxlength="200"></label>
    <label class="field"><span>암호 확인</span><input type="password" name="again" autocomplete="new-password" maxlength="200"></label><p class="sheet-p">암호를 잊으면 열 수 없습니다.</p>
    <div class="row-btns">${parts.length > 1 ? parts.map((p, i) => `<button type="button" class="btn ghost" data-part="${i}">${i + 1} / ${parts.length} · ${size(p.size)}</button>`).join('') : ''}<button type="submit" class="btn primary">내려받기</button></div></form>`);
  const form = $('form', box), { secret, again } = form.elements, main = $('[type=submit]', form);
  const ways = () => { main.disabled = !secret.value && parts.length > 1; };   // (without a password each part has its own button)
  form.oninput = ways; ways();
  form.onclick = (e) => { const b = e.target.closest('[data-part]'); if (b) plain(parts, Number(b.dataset.part)); };
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (!secret.value) { plain(parts, 0); return closeSheet(); }
    if (secret.value.trim().length < 8) return toast('암호를 8자 이상으로 정해 주세요');
    if (secret.value !== again.value) return toast('두 암호가 서로 다릅니다');
    main.disabled = true;
    try { give(new Blob([await sealedBackup(secret.value)], { type: 'application/octet-stream' }), '.evault'); closeSheet(); } catch (err) { toast(err.message, 5500); }
    main.disabled = false;
  };
}
const askSecret = () => new Promise((resolve, reject) => {
  const box = sheet('<h2>메모 가져오기</h2><form class="mm-form"><label class="field"><span>백업할 때 정한 암호</span><input type="password" name="secret" required autocomplete="off" maxlength="200"></label><div class="row-btns"><button type="submit" class="btn primary">열기</button></div></form>');
  const form = $('form', box);
  form.onsubmit = (e) => { e.preventDefault(); resolve(form.elements.secret.value); closeSheet(); };
  box.closest('.sheet-wrap')._closed = () => reject(new Error(''));
  form.elements.secret.focus();
});
async function importFile(file, again) {
  try {
    const { changes, other } = await openBackup(file, askSecret), n = changes.length;
    if (!n) return toast('모두 이미 있는 메모입니다');
    if (await confirmBox('메모 가져오기', `${other ? '다른 연구실에서 만든 백업입니다. ' : ''}메모 ${n}개를 더합니다. 지금 있는 메모는 그대로 둡니다.`, '가져오기')) act(() => changes, `메모 ${n}개를 가져왔습니다`, again);
  } catch (e) { if (e.message) toast(/[가-힣]/.test(e.message) ? e.message : '메모 백업 파일이 아닙니다', 5500); }
}
export { backupSheet, importFile };
