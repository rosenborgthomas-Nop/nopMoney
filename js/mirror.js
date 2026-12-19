const PREFIX = 'nopmoney_mirror_';
const PENDING_PREFIX = 'nopmoney_pending_';

export function saveMirror(fileId, payload){
  localStorage.setItem(PREFIX + fileId, JSON.stringify(payload));
}

export function readMirror(fileId){
  try{
    const raw = localStorage.getItem(PREFIX + fileId);
    return raw ? JSON.parse(raw) : null;
  } catch(e){
    return null;
  }
}

export function markPending(fileId, payload){
  localStorage.setItem(PENDING_PREFIX + fileId, JSON.stringify(payload));
}

export function readPending(fileId){
  try{
    const raw = localStorage.getItem(PENDING_PREFIX + fileId);
    return raw ? JSON.parse(raw) : null;
  } catch(e){
    return null;
  }
}

export function clearPending(fileId){
  localStorage.removeItem(PENDING_PREFIX + fileId);
}

export function hasPending(fileId){
  return !!localStorage.getItem(PENDING_PREFIX + fileId);
}
