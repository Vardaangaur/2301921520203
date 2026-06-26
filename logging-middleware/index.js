let cachedToken = null;
let tokenExpiresAt = 0;

async function getAccessToken() {
  const now = Date.now();
  if (cachedToken && now < tokenExpiresAt - 60000) {
    return cachedToken;
  }
  
  try {
    const payload = {
      clientID: 'f25e279a-7e20-484e-8192-1454a27718df',
      clientSecret: 'hdDXYXvFtAanyXXX',
      rollNo: '2301921520203',
      accessCode: 'xxkJnk',
      email: 'csai23182@glbitm.ac.in',
      name: 'vardaan gaur'
    };
    const response = await fetch('http://4.224.186.213/evaluation-service/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (!response.ok) {
      throw new Error(`Auth failed with status ${response.status}`);
    }
    const data = await response.json();
    cachedToken = data.access_token;
    tokenExpiresAt = (data.expires_in * 1000) || (now + 900000); 
    return cachedToken;
  } catch (error) {
    console.error('Logger auth error:', error.message);
    return null;
  }
}

async function Log(stack, level, pkg, message) {
  const s = String(stack).toLowerCase();
  const l = String(level).toLowerCase();
  const p = String(pkg).toLowerCase();
  const m = String(message);

  const allowedStacks = ['backend', 'frontend'];
  if (!allowedStacks.includes(s)) {
    console.error(`Invalid log stack: ${s}`);
    return;
  }

  const allowedLevels = ['debug', 'info', 'warn', 'error', 'fatal'];
  if (!allowedLevels.includes(l)) {
    console.error(`Invalid log level: ${l}`);
    return;
  }

  const allowedPackages = [
    'cache', 'controller', 'cron_job', 'db', 'domain', 'handler', 'repository', 'route', 'service',
    'api', 'component', 'hook', 'page', 'state', 'style',
    'auth', 'config', 'middleware', 'utils'
  ];
  if (!allowedPackages.includes(p)) {
    console.error(`Invalid log package: ${p}`);
    return;
  }

  const token = await getAccessToken();
  if (!token) {
    console.log(`[LOCAL ONLY] [${l.toUpperCase()}] [${p}] ${m}`);
    return;
  }

  const payload = {
    stack: s,
    level: l,
    package: p,
    message: m,
    metadata: {
      email: "csai23182@glbitm.ac.in",
      name: "vardaan gaur",
      rollNo: "2301921520203",
      accessCode: "xxkJnk",
      clientID: "f25e279a-7e20-484e-8192-1454a27718df"
    }
  };

  try {
    const res = await fetch('http://4.224.186.213/evaluation-service/logs', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });
    console.log(`[LOG CLIENT] [${l.toUpperCase()}] [${p}] ${m} (Remote Status: ${res.status})`);
  } catch (error) {
    console.error(`Failed to send remote log: ${error.message}`);
    console.log(`[FALLBACK] [${l.toUpperCase()}] [${p}] ${m}`);
  }
}

// Export for both ES Module and CommonJS
if (typeof exports !== 'undefined') {
  exports.Log = Log;
  exports.getAccessToken = getAccessToken;
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { Log, getAccessToken };
}