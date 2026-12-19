export function revisionToken(meta){
  if(!meta) return '';
  if(meta.md5Checksum) return 'md5:' + meta.md5Checksum;
  if(meta.headRevisionId) return 'rev:' + meta.headRevisionId;
  if(meta.version) return 'ver:' + meta.version;
  if(meta.modifiedTime) return 'mod:' + meta.modifiedTime;
  return '';
}

export function revisionsMatch(expected, actual){
  const a = revisionToken(expected);
  const b = revisionToken(actual);
  if(!a || !b) return false;
  return a === b;
}

export function conflictError(message){
  const err = new Error(message || 'Filen i Drive har ändrats. Läs om innan du sparar.');
  err.name = 'ConflictError';
  return err;
}
