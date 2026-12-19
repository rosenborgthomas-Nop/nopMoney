import {
  createDriveJson,
  findFileByName,
  getStoredClientId,
  readDriveFile,
  requestAccessToken,
  storeClientId,
  validateClientId,
  writeDriveFile
} from './drive-store.js';
import { revisionToken } from './revision.js';

const FILE_NAME = 'nopMoney-prov.json';
const CHECK_KEY = 'nopmoney_spike_checks';
const LAST_FILE_KEY = 'nopmoney_spike_file';

const els = {
  clientId: document.getElementById('clientId'),
  saveClient: document.getElementById('saveClient'),
  login: document.getElementById('login'),
  create: document.getElementById('create'),
  open: document.getElementById('open'),
  openId: document.getElementById('openId'),
  fileId: document.getElementById('fileId'),
  reload: document.getElementById('reload'),
  bump: document.getElementById('bump'),
  stale: document.getElementById('stale'),
  status: document.getElementById('status'),
  messages: document.getElementById('messages'),
  fileMeta: document.getElementById('fileMeta'),
  payload: document.getElementById('payload'),
  checks: document.getElementById('checks')
};

let current = null;
let staleMeta = null;

function deviceLabel(){
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ? 'telefon' : 'dator';
}

function setStatus(kind, text){
  els.status.className = 'status ' + kind;
  els.status.textContent = text;
}

function showMessage(kind, text){
  els.messages.innerHTML = '';
  if(!text) return;
  const box = document.createElement('div');
  box.className = kind;
  box.textContent = text;
  els.messages.appendChild(box);
}

function spikePayload(counter, writer){
  return {
    format: 'nopmoney-spike',
    version: 1,
    counter: counter,
    lastWriter: writer,
    savedAt: Date.now(),
    note: 'Ofarligt testfält. Inte en bokföringsfil.'
  };
}

function parseSpike(text){
  let raw;
  try{
    raw = JSON.parse(text);
  } catch(e){
    throw new Error('Testfilen går inte att läsa — innehållet är skadat.');
  }
  if(!raw || raw.format !== 'nopmoney-spike'){
    throw new Error('Testfilen innehåller inte Drive-provet.');
  }
  return raw;
}

function renderFile(){
  if(!current){
    els.fileMeta.textContent = 'Ingen testfil öppen.';
    els.payload.textContent = '';
    return;
  }
  els.fileMeta.textContent = current.meta.name + ' · id ' + current.meta.id
    + ' · revision ' + current.revision
    + ' · räknare ' + current.data.counter
    + ' · senast ' + current.data.lastWriter;
  els.payload.textContent = JSON.stringify(current.data, null, 2);
}

function loadChecks(){
  try{
    return JSON.parse(localStorage.getItem(CHECK_KEY) || '{}');
  } catch(e){
    return {};
  }
}

function saveChecks(checks){
  localStorage.setItem(CHECK_KEY, JSON.stringify(checks));
}

function renderChecks(){
  const checks = loadChecks();
  for(const box of els.checks.querySelectorAll('input[type=checkbox]')){
    box.checked = !!checks[box.dataset.key];
  }
}

async function withBusy(fn){
  const buttons = document.querySelectorAll('button');
  buttons.forEach(b => { b.disabled = true; });
  try{
    await fn();
  } catch(e){
    const conflict = e && e.name === 'ConflictError';
    setStatus(conflict ? 'warn' : 'bad', conflict ? 'Krock' : 'Ingen kontakt');
    showMessage(conflict ? 'notice' : 'error', e && e.message ? e.message : String(e));
  } finally {
    buttons.forEach(b => { b.disabled = false; });
  }
}

async function openById(fileId){
  const read = await readDriveFile(fileId);
  const data = parseSpike(read.text);
  current = { meta: read.meta, data: data, revision: read.revision };
  staleMeta = Object.assign({}, read.meta);
  localStorage.setItem(LAST_FILE_KEY, fileId);
  if(els.fileId) els.fileId.value = fileId;
  setStatus('ok', 'Kontakt med Drive');
  showMessage('okbox', 'Testfilen lästes från Drive.');
  renderFile();
}

async function openNamedFile(){
  const found = await findFileByName(FILE_NAME);
  if(!found) throw new Error('Hittade ingen ' + FILE_NAME + ' som appen får se. Skapa den först på datorn.');
  await openById(found.id);
}

els.saveClient.addEventListener('click', () => {
  try{
    storeClientId(els.clientId.value);
    showMessage('okbox', 'Client ID sparat i den här webbläsaren.');
  } catch(e){
    showMessage('error', e && e.message ? e.message : String(e));
  }
});

els.login.addEventListener('click', () => withBusy(async () => {
  validateClientId(els.clientId.value || '');
  storeClientId(els.clientId.value);
  await requestAccessToken(true);
  setStatus('ok', 'Kontakt med Drive');
  showMessage('okbox', 'Inloggad. Enheten är ' + deviceLabel() + '.');
}));

els.create.addEventListener('click', () => withBusy(async () => {
  await requestAccessToken(true);
  const existing = await findFileByName(FILE_NAME);
  if(existing){
    await openNamedFile();
    showMessage('notice', 'Testfilen fanns redan. Den öppnades i stället för att skapa en till.');
    return;
  }
  const created = await createDriveJson(FILE_NAME, JSON.stringify(spikePayload(0, deviceLabel()), null, 2));
  current = { meta: created.meta, data: parseSpike(created.text), revision: created.revision };
  staleMeta = Object.assign({}, created.meta);
  localStorage.setItem(LAST_FILE_KEY, created.meta.id);
  setStatus('ok', 'Kontakt med Drive');
  showMessage('okbox', 'Testfilen skapades i Drive.');
  renderFile();
}));

els.open.addEventListener('click', () => withBusy(async () => {
  await requestAccessToken(true);
  await openNamedFile();
}));

els.openId.addEventListener('click', () => withBusy(async () => {
  const fileId = (els.fileId.value || '').trim();
  if(!fileId) throw new Error('Klistra in fil-id först.');
  await requestAccessToken(true);
  await openById(fileId);
}));

els.reload.addEventListener('click', () => withBusy(async () => {
  if(!current) throw new Error('Öppna testfilen först.');
  const read = await readDriveFile(current.meta.id);
  current = { meta: read.meta, data: parseSpike(read.text), revision: read.revision };
  staleMeta = Object.assign({}, read.meta);
  setStatus('ok', 'Kontakt med Drive');
  showMessage('okbox', 'Senaste upplagan lästes från Drive.');
  renderFile();
}));

els.bump.addEventListener('click', () => withBusy(async () => {
  if(!current) throw new Error('Öppna testfilen först.');
  const next = spikePayload((current.data.counter || 0) + 1, deviceLabel());
  const saved = await writeDriveFile(current.meta.id, JSON.stringify(next, null, 2), current.meta);
  current = { meta: saved.meta, data: next, revision: saved.revision };
  setStatus('ok', 'Kontakt med Drive');
  showMessage('okbox', 'Testräknaren sparades till Drive.');
  renderFile();
}));

els.stale.addEventListener('click', () => withBusy(async () => {
  if(!current || !staleMeta) throw new Error('Öppna testfilen först.');
  if(revisionToken(staleMeta) && revisionToken(staleMeta) === revisionToken(current.meta)){
    throw new Error('Höj räknaren först, eller låt den andra enheten spara. Då blir den ihågkomna revisionen gammal.');
  }
  const next = spikePayload((current.data.counter || 0) + 1, deviceLabel() + '-gammal');
  try{
    await writeDriveFile(current.meta.id, JSON.stringify(next, null, 2), staleMeta);
    const read = await readDriveFile(current.meta.id);
    current = { meta: read.meta, data: parseSpike(read.text), revision: read.revision };
    renderFile();
    throw new Error('Skrivningen stoppades inte. Krockskyddet behöver ses över.');
  } catch(e){
    if(e && e.name === 'ConflictError'){
      setStatus('warn', 'Krock');
      showMessage('notice', 'Skrivningen stoppades eftersom revisionen var gammal. Filen lämnades orörd.');
      return;
    }
    throw e;
  }
}));

els.checks.addEventListener('change', (ev) => {
  const box = ev.target;
  if(!box || box.type !== 'checkbox') return;
  const checks = loadChecks();
  checks[box.dataset.key] = box.checked;
  saveChecks(checks);
});

els.clientId.value = getStoredClientId();
setStatus('warn', 'Ingen kontakt');
renderFile();
renderChecks();
