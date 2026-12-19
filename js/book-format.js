const FORMAT = 'hemekonomi-book';
const FORMAT_VERSION = 1;

export function emptyBook(){
  return {
    order: [],
    accounts: {},
    payeeList: [],
    categoryList: [],
    subCategoryList: [],
    trendInclude: {},
    budgetInclude: {},
    budgetMonth: {},
    startInclude: {}
  };
}

export function isPlainObject(value){
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function asStringList(value){
  if(!Array.isArray(value)) return [];
  return value.map(s => String(s || '').trim()).filter(Boolean);
}

function sanitizeRow(row){
  if(!isPlainObject(row)) return null;
  const clean = Object.assign({}, row);
  delete clean.balance;
  if(!Array.isArray(clean.splits)) clean.splits = [];
  return clean;
}

function sanitizeAccount(acc){
  if(!isPlainObject(acc)) return { filename: '', rows: [], badDateCount: 0, mismatchCount: 0 };
  const rows = Array.isArray(acc.rows) ? acc.rows.map(sanitizeRow).filter(Boolean) : [];
  return {
    filename: acc.filename ? String(acc.filename) : '',
    rows: rows,
    badDateCount: rows.filter(r => !r.dateOk).length,
    mismatchCount: rows.filter(r => r.mismatch).length
  };
}

export function sanitizeBook(book){
  if(!isPlainObject(book) || !Array.isArray(book.order) || !isPlainObject(book.accounts)){
    throw new Error('Bokfilen innehåller inte någon bokföring.');
  }
  const accounts = {};
  for(const name of Object.keys(book.accounts)){
    accounts[name] = sanitizeAccount(book.accounts[name]);
  }
  const order = book.order.map(n => String(n || '')).filter(n => n && accounts[n]);
  for(const name of Object.keys(accounts)){
    if(!order.includes(name)) order.push(name);
  }
  return {
    order: order,
    accounts: accounts,
    payeeList: asStringList(book.payeeList),
    categoryList: asStringList(book.categoryList),
    subCategoryList: asStringList(book.subCategoryList),
    trendInclude: isPlainObject(book.trendInclude) ? Object.assign({}, book.trendInclude) : {},
    budgetInclude: isPlainObject(book.budgetInclude) ? Object.assign({}, book.budgetInclude) : {},
    budgetMonth: isPlainObject(book.budgetMonth) ? Object.assign({}, book.budgetMonth) : {},
    startInclude: isPlainObject(book.startInclude) ? Object.assign({}, book.startInclude) : {}
  };
}

export function parseBookText(text){
  let raw;
  try{
    raw = JSON.parse(text);
  } catch(e){
    throw new Error('Bokfilen går inte att läsa — innehållet är skadat.');
  }
  return parseBookRaw(raw);
}

export function parseBookRaw(raw){
  if(!isPlainObject(raw)){
    throw new Error('Bokfilen innehåller inte någon bokföring.');
  }
  if(raw.book){
    return {
      format: raw.format || FORMAT,
      version: raw.version || FORMAT_VERSION,
      name: raw.name ? String(raw.name) : '',
      savedAt: typeof raw.savedAt === 'number' ? raw.savedAt : 0,
      book: sanitizeBook(raw.book)
    };
  }
  if(Array.isArray(raw.order) && isPlainObject(raw.accounts)){
    return {
      format: FORMAT,
      version: FORMAT_VERSION,
      name: '',
      savedAt: 0,
      book: sanitizeBook(raw)
    };
  }
  throw new Error('Bokfilen innehåller inte någon bokföring.');
}

export function bookFilePayload(book, name, extra){
  const payload = {
    format: FORMAT,
    version: FORMAT_VERSION,
    name: name,
    savedAt: Date.now(),
    book: sanitizeBook(book)
  };
  if(extra && typeof extra === 'object'){
    for(const key of Object.keys(extra)) payload[key] = extra[key];
  }
  return payload;
}

export function bookFileName(name){
  return String(name || '').trim() + '.json';
}

export function isSafeBookName(name){
  const n = String(name || '').trim();
  if(!n) return false;
  if(/[\\/:*?"<>|]/.test(n)) return false;
  if(/[ .]$/.test(n)) return false;
  return true;
}

export function accountBalance(account){
  const rows = account && Array.isArray(account.rows) ? account.rows : [];
  return rows.reduce((sum, row) => sum + (typeof row.total === 'number' ? row.total : 0), 0);
}

export function isOpeningBalance(row){
  const payee = String(row && row.payee || '').trim().toLowerCase();
  return payee === 'öppningsbalans' || payee === 'opening balance' || payee === 'startbalans';
}

export function todayIso(){
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return d.getFullYear() + '-' + m + '-' + day;
}

export function openingBalanceDate(book){
  let earliest = '';
  for(const name of book.order){
    const rows = (book.accounts[name] && book.accounts[name].rows) || [];
    for(const row of rows){
      if(isOpeningBalance(row) || !row.date) continue;
      if(!earliest || row.date < earliest) earliest = row.date;
    }
  }
  if(!earliest){
    const d = new Date();
    d.setDate(0);
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + m + '-' + day;
  }
  const parts = earliest.split('-').map(Number);
  const d = new Date(parts[0], parts[1] - 1, 0);
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return d.getFullYear() + '-' + m + '-' + day;
}
