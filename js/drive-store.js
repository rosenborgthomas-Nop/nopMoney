import { conflictError, revisionToken, revisionsMatch } from './revision.js';

const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
const GIS_SRC = 'https://accounts.google.com/gsi/client';
const TIMEOUT_MS = 15000;
const TOKEN_KEY_CLIENT = 'nopmoney_google_client_id';
const FILE_FIELDS = 'id,name,mimeType,modifiedTime,md5Checksum,version,headRevisionId,trashed';

let gisLoadPromise = null;
let tokenClient = null;
let accessToken = '';
let tokenExpiresAt = 0;

export function getStoredClientId(){
  try{
    const fromConfig = window.NOPMONEY_CONFIG && window.NOPMONEY_CONFIG.googleClientId;
    if(fromConfig) return String(fromConfig).trim();
  } catch(e){ /* ignore */ }
  try{
    return String(localStorage.getItem(TOKEN_KEY_CLIENT) || '').trim();
  } catch(e){
    return '';
  }
}

export function validateClientId(clientId){
  const value = String(clientId || '').trim();
  if(!value){
    throw new Error('Klistra in appens Client ID från Google Cloud. Det är inte din e-postadress.');
  }
  if(value.includes('@')){
    throw new Error('Det där är en e-postadress. Client ID kommer från Google Cloud och slutar på .apps.googleusercontent.com. E-posten använder du först när Google ber dig logga in.');
  }
  if(!/\.apps\.googleusercontent\.com$/i.test(value)){
    throw new Error('Client ID ska sluta på .apps.googleusercontent.com. Det hämtas i Google Cloud, inte från Gmail.');
  }
  return value;
}

export function storeClientId(clientId){
  const value = validateClientId(clientId);
  localStorage.setItem(TOKEN_KEY_CLIENT, value);
  tokenClient = null;
  return value;
}

export function hasAccessToken(){
  return !!(accessToken && tokenExpiresAt > Date.now() + 15000);
}

export function clearAccessToken(){
  accessToken = '';
  tokenExpiresAt = 0;
}

function loadGis(){
  if(window.google && window.google.accounts && window.google.accounts.oauth2){
    return Promise.resolve();
  }
  if(gisLoadPromise) return gisLoadPromise;
  gisLoadPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = GIS_SRC;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Kunde inte ladda Google-inloggning.'));
    document.head.appendChild(script);
  });
  return gisLoadPromise;
}

export async function requestAccessToken(interactive){
  if(hasAccessToken()) return accessToken;
  const clientId = validateClientId(getStoredClientId());
  if(!interactive) throw new Error('Google-inloggning behövs.');
  await loadGis();
  return new Promise((resolve, reject) => {
    tokenClient = google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: DRIVE_SCOPE,
      callback: (resp) => {
        if(!resp || resp.error || !resp.access_token){
          reject(new Error((resp && resp.error) || 'Google-inloggning avbröts.'));
          return;
        }
        accessToken = resp.access_token;
        const lifetime = Number(resp.expires_in) > 0 ? Number(resp.expires_in) : 3300;
        tokenExpiresAt = Date.now() + lifetime * 1000;
        resolve(accessToken);
      },
      error_callback: (err) => {
        const type = err && err.type;
        if(type === 'popup_failed_to_open'){
          reject(new Error('Webbläsaren blockerade Googles inloggningsfönster. Tillåt popup-fönster för localhost:8765 och försök igen.'));
          return;
        }
        if(type === 'popup_closed'){
          reject(new Error('Inloggningsfönstret stängdes innan Google blev klar.'));
          return;
        }
        reject(new Error((err && (err.message || err.type)) || 'Google-inloggning misslyckades.'));
      }
    });
    tokenClient.requestAccessToken({ prompt: '' });
  });
}

async function driveFetch(url, options){
  const token = await requestAccessToken(false);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try{
    const headers = Object.assign({}, options && options.headers, {
      Authorization: 'Bearer ' + token
    });
    const res = await fetch(url, Object.assign({}, options, { headers: headers, signal: ctrl.signal }));
    if(res.status === 401){
      clearAccessToken();
      throw new Error('Google-inloggningen har gått ut. Logga in igen.');
    }
    return res;
  } catch(e){
    if(e && e.name === 'AbortError'){
      throw new Error('Drive svarade inte i tid.');
    }
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

async function readJsonResponse(res, fallback){
  const text = await res.text();
  if(!res.ok){
    let detail = fallback;
    try{
      const parsed = JSON.parse(text);
      if(parsed && parsed.error && parsed.error.message) detail = parsed.error.message;
    } catch(e){ /* ignore */ }
    throw new Error(detail);
  }
  if(!text) return {};
  try{
    return JSON.parse(text);
  } catch(e){
    throw new Error(fallback);
  }
}

export async function listAppJsonFiles(){
  const q = encodeURIComponent("trashed = false and mimeType = 'application/json'");
  const url = 'https://www.googleapis.com/drive/v3/files?pageSize=100&fields=files(' + FILE_FIELDS + ')&q=' + q;
  const res = await driveFetch(url, { method: 'GET' });
  const data = await readJsonResponse(res, 'Kunde inte lista filer i Drive.');
  return Array.isArray(data.files) ? data.files : [];
}

export async function getFileMeta(fileId){
  const url = 'https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(fileId) + '?fields=' + FILE_FIELDS;
  const res = await driveFetch(url, { method: 'GET' });
  return readJsonResponse(res, 'Kunde inte läsa filens uppgifter i Drive.');
}

export async function downloadFileText(fileId){
  const url = 'https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(fileId) + '?alt=media';
  const res = await driveFetch(url, { method: 'GET' });
  const text = await res.text();
  if(!res.ok) throw new Error('Kunde inte läsa filen i Drive.');
  return text;
}

export async function readDriveFile(fileId){
  const meta = await getFileMeta(fileId);
  if(meta.trashed) throw new Error('Filen ligger i papperskorgen i Drive.');
  const text = await downloadFileText(fileId);
  return { meta: meta, text: text, revision: revisionToken(meta) };
}

async function uploadMedia(fileId, text){
  const url = 'https://www.googleapis.com/upload/drive/v3/files/' + encodeURIComponent(fileId)
    + '?uploadType=media&fields=' + FILE_FIELDS;
  const res = await driveFetch(url, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json; charset=UTF-8' },
    body: text
  });
  return readJsonResponse(res, 'Kunde inte spara filen i Drive.');
}

export async function createDriveJson(name, text){
  const metaRes = await driveFetch('https://www.googleapis.com/drive/v3/files?fields=' + FILE_FIELDS, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=UTF-8' },
    body: JSON.stringify({
      name: name,
      mimeType: 'application/json'
    })
  });
  const created = await readJsonResponse(metaRes, 'Kunde inte skapa filen i Drive.');
  const saved = await uploadMedia(created.id, text);
  return { meta: saved, text: text, revision: revisionToken(saved) };
}

export async function writeDriveFile(fileId, text, expectedMeta){
  const current = await getFileMeta(fileId);
  if(expectedMeta && !revisionsMatch(expectedMeta, current)){
    throw conflictError();
  }
  const saved = await uploadMedia(fileId, text);
  return { meta: saved, text: text, revision: revisionToken(saved) };
}

export async function findFileByName(name){
  const files = await listAppJsonFiles();
  return files.find(f => f.name === name) || null;
}

export async function renameDriveFile(fileId, name){
  const url = 'https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(fileId) + '?fields=' + FILE_FIELDS;
  const res = await driveFetch(url, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json; charset=UTF-8' },
    body: JSON.stringify({ name: name })
  });
  return readJsonResponse(res, 'Kunde inte byta namn på filen i Drive.');
}

export async function trashDriveFile(fileId){
  const url = 'https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(fileId) + '?fields=' + FILE_FIELDS;
  const res = await driveFetch(url, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json; charset=UTF-8' },
    body: JSON.stringify({ trashed: true })
  });
  return readJsonResponse(res, 'Kunde inte ta bort filen i Drive.');
}
