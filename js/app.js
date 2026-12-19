import {
  accountBalance,
  bookFileName,
  bookFilePayload,
  emptyBook,
  isOpeningBalance,
  isSafeBookName,
  openingBalanceDate,
  parseBookText,
  todayIso
} from './book-format.js';
import {
  createDriveJson,
  getStoredClientId,
  listAppJsonFiles,
  readDriveFile,
  requestAccessToken,
  storeClientId,
  validateClientId,
  writeDriveFile
} from './drive-store.js';
import { clearPending, hasPending, readMirror, readPending, saveMirror, markPending } from './mirror.js';

const APP_VERSION = '261219 v04';
const LAST_FILE_KEY = 'nopmoney_last_file';

const state = {
  view: 'login',
  files: [],
  fileId: '',
  fileName: '',
  meta: null,
  revision: '',
  name: '',
  book: emptyBook(),
  account: '',
  editIndex: -1,
  dirty: false,
  contact: 'none',
  message: '',
  messageKind: 'notice'
};

const root = document.getElementById('app');

function setMessage(kind, text){
  state.messageKind = kind;
  state.message = text || '';
}

function statusInfo(){
  if(state.contact === 'conflict') return { kind: 'warn', text: 'Krock' };
  if(state.dirty || (state.fileId && hasPending(state.fileId))) return { kind: 'warn', text: 'Osparat' };
  if(state.contact === 'drive') return { kind: 'ok', text: 'Kontakt med Drive' };
  if(state.contact === 'mirror') return { kind: 'warn', text: 'Lokal kopia' };
  return { kind: 'bad', text: 'Ingen kontakt' };
}

function money(n){
  return (typeof n === 'number' ? n : 0).toLocaleString('sv-SE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

function escapeHtml(value){
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function currentAccount(){
  return state.book.accounts[state.account] || { rows: [] };
}

async function refreshFileList(){
  const files = await listAppJsonFiles();
  state.files = files.filter(f => /\.json$/i.test(f.name) && f.name !== 'nopMoney-prov.json');
}

async function openDriveBook(fileId){
  const read = await readDriveFile(fileId);
  const parsed = parseBookText(read.text);
  state.fileId = fileId;
  state.fileName = read.meta.name;
  state.meta = read.meta;
  state.revision = read.revision;
  state.name = parsed.name || read.meta.name.replace(/\.json$/i, '');
  state.book = parsed.book;
  state.account = state.book.order[0] || '';
  state.dirty = false;
  state.contact = 'drive';
  saveMirror(fileId, {
    meta: read.meta,
    text: read.text,
    name: state.name
  });
  clearPending(fileId);
  localStorage.setItem(LAST_FILE_KEY, fileId);
}

function openMirrorBook(fileId){
  const mirror = readMirror(fileId);
  if(!mirror || !mirror.text) throw new Error('Ingen lokal kopia finns.');
  const parsed = parseBookText(mirror.text);
  state.fileId = fileId;
  state.fileName = (mirror.meta && mirror.meta.name) || parsed.name + '.json';
  state.meta = mirror.meta || null;
  state.revision = '';
  state.name = parsed.name || state.fileName.replace(/\.json$/i, '');
  state.book = parsed.book;
  state.account = state.book.order[0] || '';
  state.dirty = hasPending(fileId);
  state.contact = 'mirror';
}

async function saveBook(){
  const payload = bookFilePayload(state.book, state.name);
  const text = JSON.stringify(payload, null, 2);
  if(state.contact !== 'drive' || !state.meta){
    markPending(state.fileId, { text: text, savedAt: payload.savedAt });
    saveMirror(state.fileId, { meta: state.meta, text: text, name: state.name });
    state.dirty = true;
    throw new Error('Ingen kontakt med Drive. Ändringen ligger osparad i den lokala kön.');
  }
  try{
    const saved = await writeDriveFile(state.fileId, text, state.meta);
    state.meta = saved.meta;
    state.revision = saved.revision;
    state.dirty = false;
    state.contact = 'drive';
    saveMirror(state.fileId, { meta: saved.meta, text: text, name: state.name });
    clearPending(state.fileId);
  } catch(e){
    if(e && e.name === 'ConflictError'){
      state.contact = 'conflict';
      markPending(state.fileId, { text: text, savedAt: payload.savedAt });
    } else {
      markPending(state.fileId, { text: text, savedAt: payload.savedAt });
      saveMirror(state.fileId, { meta: state.meta, text: text, name: state.name });
      state.dirty = true;
      state.contact = 'mirror';
    }
    throw e;
  }
}

function renderLogin(){
  const clientId = getStoredClientId();
  const options = state.files.map(f =>
    '<option value="' + escapeHtml(f.id) + '">' + escapeHtml(f.name) + '</option>'
  ).join('');
  root.innerHTML = `
    <div class="top">
      <div>
        <h1>nopMoney</h1>
        <p class="muted">Öppna en bok i Google Drive. Samma fil från dator och telefon.</p>
      </div>
      <div class="status ${statusInfo().kind}">${statusInfo().text}</div>
    </div>
    <div class="card stack">
      <h2>Google</h2>
      <p class="muted">Här ska appens Client ID stå, inte din e-post. Det hämtas i Google Cloud och slutar på .apps.googleusercontent.com. E-posten använder du först när Google ber dig logga in.</p>
      <label>Appens Client ID
        <input id="clientId" value="${escapeHtml(clientId)}" autocomplete="off" spellcheck="false" placeholder="xxxxx.apps.googleusercontent.com">
      </label>
      <div class="row">
        <button id="saveClient" type="button">Spara Client ID</button>
        <button id="login" type="button">Logga in och lista böcker</button>
      </div>
    </div>
    <div class="card stack">
      <h2>Bok</h2>
      <label>Välj bok
        <select id="fileSelect">${options || '<option value="">Inga böcker ännu</option>'}</select>
      </label>
      <div class="row">
        <button id="openBook" type="button">Öppna</button>
        <button id="openMirror" class="secondary" type="button">Öppna lokal kopia</button>
      </div>
      <label>Ny bok
        <input id="newName" maxlength="40" placeholder="Till exempel Vår ekonomi">
      </label>
      <button id="createBook" type="button">Skapa bok i Drive</button>
      <p class="muted">Första provet med riktig bok: välj en kopia, eller originalet bara för läsning. Appen skapar en ny fil i Drive och rör inte originalet.</p>
      <button id="importCopy" class="secondary" type="button">Läs in bokfil och skapa kopia i Drive</button>
    </div>
    ${state.message ? '<div class="' + state.messageKind + '">' + escapeHtml(state.message) + '</div>' : ''}
    <p class="footer">version ${APP_VERSION} · <a href="./spike.html">Drive-prov</a></p>
  `;
}

function renderStart(){
  const rows = state.book.order.map(name => {
    const saldo = accountBalance(state.book.accounts[name]);
    return '<button class="account" data-account="' + escapeHtml(name) + '"><span>'
      + escapeHtml(name) + '</span><strong>' + money(saldo) + '</strong></button>';
  }).join('');
  root.innerHTML = `
    <div class="top">
      <div>
        <h1>${escapeHtml(state.name)}</h1>
        <p class="muted">${escapeHtml(state.fileName)}</p>
      </div>
      <div class="status ${statusInfo().kind}">${statusInfo().text}</div>
    </div>
    <div class="row" style="margin-bottom:12px">
      <button id="backLogin" class="secondary" type="button">Byt bok</button>
      <button id="saveNow" type="button">Spara till Drive</button>
      <button id="reloadBook" class="secondary" type="button">Läs om från Drive</button>
      <button id="newTx" type="button">Ny transaktion</button>
    </div>
    ${state.message ? '<div class="' + state.messageKind + '" style="margin-bottom:12px">' + escapeHtml(state.message) + '</div>' : ''}
    <div class="card stack">
      <h2>Konton</h2>
      ${rows || '<p class="muted">Inga konton ännu.</p>'}
    </div>
    <div class="card stack">
      <h2>Nytt konto</h2>
      <label>Namn <input id="accountName" maxlength="40"></label>
      <label>Öppningsbalans <input id="accountOpen" inputmode="decimal" value="0"></label>
      <button id="createAccount" type="button">Skapa konto</button>
    </div>
    <p class="footer">version ${APP_VERSION}</p>
  `;
}

function renderLedger(){
  const acc = currentAccount();
  let running = 0;
  const rows = (acc.rows || []).map((row, idx) => {
    running += typeof row.total === 'number' ? row.total : 0;
    if(isOpeningBalance(row)) return '';
    const amount = typeof row.total === 'number' ? row.total : 0;
    return '<tr data-idx="' + idx + '"><td>' + escapeHtml(row.date || '') + '</td><td>'
      + escapeHtml(row.payee || '') + '</td><td>' + escapeHtml(row.category || '')
      + '</td><td>' + escapeHtml(row.memo || '') + '</td><td class="num">' + money(amount)
      + '</td><td class="num">' + money(running) + '</td></tr>';
  }).join('');
  root.innerHTML = `
    <div class="top">
      <div>
        <h1>${escapeHtml(state.account)}</h1>
        <p class="muted">Saldo ${money(accountBalance(acc))}</p>
      </div>
      <div class="status ${statusInfo().kind}">${statusInfo().text}</div>
    </div>
    <div class="row" style="margin-bottom:12px">
      <button id="backStart" class="secondary" type="button">Start</button>
      <button id="newTx" type="button">Ny transaktion</button>
      <button id="saveNow" type="button">Spara till Drive</button>
    </div>
    ${state.message ? '<div class="' + state.messageKind + '" style="margin-bottom:12px">' + escapeHtml(state.message) + '</div>' : ''}
    <div class="card">
      <table>
        <thead><tr><th>Datum</th><th>Payee</th><th>Kategori</th><th>Memo</th><th class="num">Belopp</th><th class="num">Saldo</th></tr></thead>
        <tbody>${rows || '<tr><td colspan="6" class="muted">Inga transaktioner.</td></tr>'}</tbody>
      </table>
    </div>
    <p class="footer">Klicka på en rad för att redigera. version ${APP_VERSION}</p>
  `;
}

function renderTx(){
  const acc = currentAccount();
  const row = state.editIndex >= 0 ? acc.rows[state.editIndex] : null;
  const amount = row ? Math.abs(row.total || 0) : '';
  const dir = row && row.total > 0 ? 'in' : 'out';
  root.innerHTML = `
    <div class="top">
      <div>
        <h1>${row ? 'Redigera transaktion' : 'Ny transaktion'}</h1>
        <p class="muted">${escapeHtml(state.account)}</p>
      </div>
      <div class="status ${statusInfo().kind}">${statusInfo().text}</div>
    </div>
    <div class="card stack">
      <label>Konto
        <select id="txAccount">${state.book.order.map(n =>
          '<option' + (n === state.account ? ' selected' : '') + '>' + escapeHtml(n) + '</option>'
        ).join('')}</select>
      </label>
      <label>Datum <input id="txDate" type="date" value="${escapeHtml(row ? row.date : todayIso())}"></label>
      <label>Payee <input id="txPayee" value="${escapeHtml(row ? row.payee : '')}"></label>
      <label>Riktning
        <select id="txDir">
          <option value="out"${dir === 'out' ? ' selected' : ''}>Ut</option>
          <option value="in"${dir === 'in' ? ' selected' : ''}>In</option>
        </select>
      </label>
      <label>Belopp <input id="txAmount" inputmode="decimal" value="${escapeHtml(amount)}"></label>
      <label>Kategori <input id="txCategory" value="${escapeHtml(row ? row.category : '')}"></label>
      <label>Underkategori <input id="txSub" value="${escapeHtml(row ? row.subCategory : '')}"></label>
      <label>Memo <input id="txMemo" value="${escapeHtml(row ? row.memo : '')}"></label>
      <div class="row">
        <button id="saveTx" type="button">Spara</button>
        <button id="cancelTx" class="secondary" type="button">Avbryt</button>
        ${row ? '<button id="deleteTx" class="danger" type="button">Ta bort</button>' : ''}
      </div>
    </div>
    ${state.message ? '<div class="' + state.messageKind + '">' + escapeHtml(state.message) + '</div>' : ''}
  `;
}

function render(){
  if(state.view === 'login') renderLogin();
  else if(state.view === 'start') renderStart();
  else if(state.view === 'ledger') renderLedger();
  else renderTx();
}

function parseAmount(text){
  const n = Number(String(text || '').replace(',', '.').replace(/\s/g, ''));
  if(!Number.isFinite(n) || n < 0) throw new Error('Beloppet måste vara ett tal.');
  return n;
}

function pickLocalBookFile(){
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.style.position = 'fixed';
    input.style.left = '0';
    input.style.top = '0';
    input.style.opacity = '0';
    document.body.appendChild(input);
    const finish = (err, file) => {
      try{ input.remove(); } catch(e){ /* ignore */ }
      if(err) reject(err);
      else resolve(file);
    };
    input.addEventListener('change', () => {
      const file = input.files && input.files[0];
      if(!file) finish(Object.assign(new Error('Ingen fil valdes.'), { name: 'AbortError' }));
      else finish(null, file);
    });
    input.click();
  });
}

async function onClick(ev){
  const btn = ev.target.closest('button');
  const row = ev.target.closest('tr[data-idx]');
  try{
    if(row && state.view === 'ledger'){
      const idx = Number(row.dataset.idx);
      if(isOpeningBalance(currentAccount().rows[idx])) return;
      state.editIndex = idx;
      state.view = 'tx';
      setMessage('', '');
      render();
      return;
    }
    if(!btn) return;
    if(btn.id === 'saveClient'){
      storeClientId(document.getElementById('clientId').value);
      setMessage('okbox', 'Client ID sparat i den här webbläsaren.');
      render();
      return;
    }
    if(btn.id === 'login'){
      const typedId = document.getElementById('clientId').value;
      validateClientId(typedId);
      storeClientId(typedId);
      await requestAccessToken(true);
      await refreshFileList();
      state.contact = 'drive';
      setMessage('okbox', 'Böckerna i Drive är listade.');
      render();
      return;
    }
    if(btn.id === 'openBook'){
      const id = document.getElementById('fileSelect').value;
      if(!id) throw new Error('Välj en bok först.');
      await requestAccessToken(true);
      await openDriveBook(id);
      state.view = 'start';
      setMessage('okbox', 'Boken lästes från Drive.');
      render();
      return;
    }
    if(btn.id === 'openMirror'){
      const id = document.getElementById('fileSelect').value || localStorage.getItem(LAST_FILE_KEY);
      if(!id) throw new Error('Ingen bok vald.');
      openMirrorBook(id);
      state.view = 'start';
      setMessage('notice', 'Boken öppnades från lokal kopia. Spara kräver Drive-kontakt.');
      render();
      return;
    }
    if(btn.id === 'createBook'){
      const name = document.getElementById('newName').value.trim();
      if(!isSafeBookName(name)) throw new Error('Boknamnet måste vara ifyllt och Windows-säkert.');
      await requestAccessToken(true);
      const payload = bookFilePayload(emptyBook(), name);
      const created = await createDriveJson(bookFileName(name), JSON.stringify(payload, null, 2));
      await openDriveBook(created.meta.id);
      state.view = 'start';
      setMessage('okbox', 'Boken skapades i Drive.');
      render();
      return;
    }
    if(btn.id === 'importCopy'){
      const file = await pickLocalBookFile();
      await requestAccessToken(true);
      const text = await file.text();
      const parsed = parseBookText(text);
      const copyName = 'nopMoney-kopia';
      const payload = bookFilePayload(parsed.book, copyName);
      const created = await createDriveJson(bookFileName(copyName), JSON.stringify(payload, null, 2));
      await refreshFileList();
      await openDriveBook(created.meta.id);
      state.view = 'start';
      setMessage('okbox', 'En kopia skapades i Drive. Originalfilen ändrades inte.');
      render();
      return;
    }
    if(btn.id === 'backLogin'){
      state.view = 'login';
      setMessage('', '');
      render();
      return;
    }
    if(btn.id === 'backStart' || btn.id === 'cancelTx'){
      state.view = btn.id === 'cancelTx' ? 'ledger' : 'start';
      state.editIndex = -1;
      setMessage('', '');
      render();
      return;
    }
    if(btn.dataset.account){
      state.account = btn.dataset.account;
      state.view = 'ledger';
      setMessage('', '');
      render();
      return;
    }
    if(btn.id === 'newTx'){
      if(!state.account) throw new Error('Skapa ett konto först.');
      state.editIndex = -1;
      state.view = 'tx';
      setMessage('', '');
      render();
      return;
    }
    if(btn.id === 'createAccount'){
      const name = document.getElementById('accountName').value.trim();
      if(!name) throw new Error('Kontot behöver ett namn.');
      if(state.book.accounts[name]) throw new Error('Kontot finns redan.');
      const opening = parseAmount(document.getElementById('accountOpen').value || '0');
      state.book.accounts[name] = {
        filename: '',
        rows: [{
          date: openingBalanceDate(state.book),
          dateOk: true,
          payee: 'Öppningsbalans',
          total: opening,
          category: '[' + name + ']',
          subCategory: '',
          memo: '',
          hasSplits: false,
          splitCount: 0,
          mismatch: false,
          splits: []
        }],
        badDateCount: 0,
        mismatchCount: 0
      };
      state.book.order.push(name);
      state.account = name;
      await saveBook();
      setMessage('okbox', 'Kontot sparades till Drive.');
      render();
      return;
    }
    if(btn.id === 'saveNow'){
      await saveBook();
      setMessage('okbox', 'Boken sparades till Drive.');
      render();
      return;
    }
    if(btn.id === 'reloadBook'){
      await requestAccessToken(true);
      await openDriveBook(state.fileId);
      setMessage('okbox', 'Boken lästes om från Drive.');
      render();
      return;
    }
    if(btn.id === 'saveTx'){
      const accountName = document.getElementById('txAccount').value;
      const payee = document.getElementById('txPayee').value.trim();
      const date = document.getElementById('txDate').value;
      if(!payee) throw new Error('Payee saknas.');
      if(!date) throw new Error('Datum saknas.');
      const amount = parseAmount(document.getElementById('txAmount').value);
      const signed = document.getElementById('txDir').value === 'in' ? amount : -amount;
      const next = {
        date: date,
        dateOk: true,
        payee: payee,
        total: signed,
        category: document.getElementById('txCategory').value.trim(),
        subCategory: document.getElementById('txSub').value.trim(),
        memo: document.getElementById('txMemo').value.trim(),
        hasSplits: false,
        splitCount: 0,
        mismatch: false,
        splits: []
      };
      if(state.account !== accountName && state.editIndex >= 0){
        state.book.accounts[state.account].rows.splice(state.editIndex, 1);
        state.book.accounts[accountName].rows.push(next);
      } else if(state.editIndex >= 0){
        state.book.accounts[accountName].rows[state.editIndex] = next;
      } else {
        state.book.accounts[accountName].rows.push(next);
      }
      state.account = accountName;
      state.editIndex = -1;
      await saveBook();
      state.view = 'ledger';
      setMessage('okbox', 'Transaktionen sparades till Drive.');
      render();
      return;
    }
    if(btn.id === 'deleteTx'){
      if(!confirm('Ta bort transaktionen?')) return;
      state.book.accounts[state.account].rows.splice(state.editIndex, 1);
      state.editIndex = -1;
      await saveBook();
      state.view = 'ledger';
      setMessage('okbox', 'Transaktionen togs bort och sparades till Drive.');
      render();
    }
  } catch(e){
    const conflict = e && e.name === 'ConflictError';
    if(conflict) state.contact = 'conflict';
    setMessage(conflict ? 'notice' : 'error', e && e.message ? e.message : String(e));
    render();
  }
}

root.addEventListener('click', onClick);
render();
