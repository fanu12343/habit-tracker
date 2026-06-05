// ==========================================================================
// Consistency Forge - Server with Auth + Per-User Data Storage
// ==========================================================================

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'consistency-forge-secret-change-in-production';

// ---------------------------------------------------------------------------
// JSON file storage (zero native dependencies — works on any platform)
// ---------------------------------------------------------------------------
const DB_FILE = path.join(__dirname, 'db.json');

let db;
function initDB() {
    if (!fs.existsSync(DB_FILE)) {
        fs.writeFileSync(DB_FILE, JSON.stringify({ users: [], userData: {} }, null, 2));
    }
    db = { type: 'json', path: DB_FILE };
    console.log('✅ JSON database ready at', DB_FILE);
}

function readStore() {
    try { return JSON.parse(fs.readFileSync(db.path, 'utf8')); }
    catch { return { users: [], userData: {} }; }
}
function writeStore(store) {
    fs.writeFileSync(db.path, JSON.stringify(store, null, 2));
}

// ---------------------------------------------------------------------------
// DB abstraction helpers
// ---------------------------------------------------------------------------
function dbGetUser(email) {
    return readStore().users.find(u => u.email === email) || null;
}
function dbGetUserById(id) {
    return readStore().users.find(u => u.id === id) || null;
}
function dbCreateUser(email, passwordHash) {
    const store = readStore();
    const id = Date.now();
    store.users.push({ id, email, password_hash: passwordHash });
    store.userData[id] = { habits: '[]', logs: '{}' };
    writeStore(store);
    return id;
}
function dbGetUserData(userId) {
    const store = readStore();
    return store.userData[userId] || { habits: '[]', logs: '{}' };
}
function dbSaveUserData(userId, habits, logs) {
    const store = readStore();
    store.userData[userId] = { habits, logs };
    writeStore(store);
}

// ---------------------------------------------------------------------------
// Password hashing (built-in crypto, no bcrypt needed)
// ---------------------------------------------------------------------------
function hashPassword(password) {
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.pbkdf2Sync(password, salt, 100000, 64, 'sha512').toString('hex');
    return `${salt}:${hash}`;
}
function verifyPassword(password, stored) {
    const [salt, hash] = stored.split(':');
    const candidate = crypto.pbkdf2Sync(password, salt, 100000, 64, 'sha512').toString('hex');
    return candidate === hash;
}

// ---------------------------------------------------------------------------
// Minimal JWT (no library needed)
// ---------------------------------------------------------------------------
function b64url(str) {
    return Buffer.from(str).toString('base64').replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');
}
function signToken(payload) {
    const header = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
    const body = b64url(JSON.stringify({ ...payload, iat: Math.floor(Date.now()/1000), exp: Math.floor(Date.now()/1000) + 60*60*24*30 }));
    const sig = crypto.createHmac('sha256', JWT_SECRET).update(`${header}.${body}`).digest('base64').replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');
    return `${header}.${body}.${sig}`;
}
function verifyToken(token) {
    try {
        const [header, body, sig] = token.split('.');
        const expected = crypto.createHmac('sha256', JWT_SECRET).update(`${header}.${body}`).digest('base64').replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');
        if (sig !== expected) return null;
        const payload = JSON.parse(Buffer.from(body, 'base64').toString());
        if (payload.exp < Math.floor(Date.now()/1000)) return null;
        return payload;
    } catch { return null; }
}

// ---------------------------------------------------------------------------
// Request body parser
// ---------------------------------------------------------------------------
function parseBody(req) {
    return new Promise((resolve, reject) => {
        let body = '';
        req.on('data', chunk => body += chunk.toString());
        req.on('end', () => { try { resolve(JSON.parse(body || '{}')); } catch { resolve({}); } });
        req.on('error', reject);
    });
}

// ---------------------------------------------------------------------------
// Auth middleware helper
// ---------------------------------------------------------------------------
function getAuthUser(req) {
    const auth = req.headers['authorization'] || '';
    const token = auth.startsWith('Bearer ') ? auth.slice(7) : null;
    if (!token) return null;
    return verifyToken(token);
}

// ---------------------------------------------------------------------------
// Static file MIME map
// ---------------------------------------------------------------------------
const MIME_TYPES = {
    '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript',
    '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg',
    '.svg': 'image/svg+xml', '.ico': 'image/x-icon'
};

function jsonRes(res, status, data) {
    res.writeHead(status, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
    res.end(JSON.stringify(data));
}

// ---------------------------------------------------------------------------
// HTTP Server
// ---------------------------------------------------------------------------
const server = http.createServer(async (req, res) => {
    const url = req.url.split('?')[0];
    const method = req.method;

    if (method === 'OPTIONS') {
        res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type,Authorization' });
        res.end(); return;
    }

    // POST /api/register
    if (url === '/api/register' && method === 'POST') {
        const { email, password } = await parseBody(req);
        if (!email || !password || password.length < 6)
            return jsonRes(res, 400, { error: 'Email and password (min 6 chars) required.' });
        if (dbGetUser(email.toLowerCase().trim()))
            return jsonRes(res, 409, { error: 'Email already registered.' });
        const userId = dbCreateUser(email.toLowerCase().trim(), hashPassword(password));
        return jsonRes(res, 201, { token: signToken({ userId, email }), email });
    }

    // POST /api/login
    if (url === '/api/login' && method === 'POST') {
        const { email, password } = await parseBody(req);
        const user = dbGetUser(email?.toLowerCase().trim());
        if (!user || !verifyPassword(password, user.password_hash))
            return jsonRes(res, 401, { error: 'Invalid email or password.' });
        return jsonRes(res, 200, { token: signToken({ userId: user.id, email: user.email }), email: user.email });
    }

    // GET /api/data
    if (url === '/api/data' && method === 'GET') {
        const user = getAuthUser(req);
        if (!user) return jsonRes(res, 401, { error: 'Unauthorized.' });
        const data = dbGetUserData(user.userId);
        return jsonRes(res, 200, { habits: JSON.parse(data.habits || '[]'), logs: JSON.parse(data.logs || '{}') });
    }

    // POST /api/data
    if (url === '/api/data' && method === 'POST') {
        const user = getAuthUser(req);
        if (!user) return jsonRes(res, 401, { error: 'Unauthorized.' });
        const { habits, logs } = await parseBody(req);
        dbSaveUserData(user.userId, JSON.stringify(habits || []), JSON.stringify(logs || {}));
        return jsonRes(res, 200, { ok: true });
    }

    // GET /api/me
    if (url === '/api/me' && method === 'GET') {
        const user = getAuthUser(req);
        if (!user) return jsonRes(res, 401, { error: 'Unauthorized.' });
        return jsonRes(res, 200, { email: user.email, userId: user.userId });
    }

    // Static files
    let filePath = path.join(__dirname, url === '/' ? 'index.html' : url);
    if (!filePath.startsWith(__dirname)) { res.writeHead(403); res.end('<h1>403</h1>'); return; }
    const ext = String(path.extname(filePath)).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    fs.readFile(filePath, (error, content) => {
        if (error) { res.writeHead(error.code === 'ENOENT' ? 404 : 500); res.end('<h1>Error</h1>'); }
        else { res.writeHead(200, { 'Content-Type': contentType }); res.end(content, 'utf-8'); }
    });
});

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------
initDB();
server.listen(PORT, () => {
    console.log(`\n🔥 Consistency Forge running at: http://localhost:${PORT}/`);
    console.log(`📋 Auth: POST /api/register  POST /api/login`);
    console.log(`💾 Data: GET /api/data  POST /api/data\n`);
});
