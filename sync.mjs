const ownerKey = 'asha-saathi-auto-sync-owner';
const delay = 500;

async function signature(data) {
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
}

export function mountSync({ getWorkspace, replaceWorkspace, hasDraft }) {
  const $ = id => document.getElementById(id);
  const account = $('account-status');
  const status = $('sync-server-status');
  const login = $('worker-login');
  const automatic = $('sync-automatic');
  let worker;
  let busy = false;
  let timer;
  let resetVersion = 0;
  const buttons = [login.querySelector('button'), $('worker-logout'), $('sync-upload'), $('sync-download'), automatic];
  const endpoint = name => new URL(`./api/${name}`, import.meta.url);
  const stateKey = name => `asha-saathi-outbox-v1:${name}`;
  const owner = () => localStorage.getItem(ownerKey);
  const enabled = () => Boolean(worker && owner() === worker);
  function state(name) {
    try {
      const saved = JSON.parse(localStorage.getItem(stateKey(name)) || 'null');
      if (saved && Number.isInteger(saved.revision) && saved.revision >= 0) return saved;
    } catch {
      // A broken local sync marker falls back to revision checks on the server.
    }
    return { revision: Number(localStorage.getItem(`asha-saathi-server-revision:${name}`)) || 0 };
  }
  const saveState = (name, value) => localStorage.setItem(stateKey(name), JSON.stringify(value));

  async function request(method, path, body) {
    const response = await fetch(endpoint(path), {
      method,
      credentials: 'same-origin',
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
      ...(body && { headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body) }),
    });
    if (!response.ok) throw new Error(String(response.status));
    return response.json();
  }

  function updateWorker(username) {
    worker = username;
    account.textContent = worker ? `${worker} · लोकल डेमो खाता। केवल काल्पनिक जानकारी इस्तेमाल करें।` : 'लोकल डेमो सर्वर चालू है। बैकअप के लिए कार्यकर्ता खाते से साइन इन करें।';
    login.hidden = Boolean(worker);
    $('worker-logout').hidden = !worker;
    $('sync-actions').hidden = !worker;
    automatic.checked = enabled();
    status.textContent = worker ? (enabled() ? 'अपने आप सिंक चालू है।' : 'सिंक आपके चुने हुए बटन से शुरू होता है।') : 'सिंक के लिए खाता और डेटा पर साइन इन करें।';
  }

  async function run(action, target, queued = false) {
    if (busy) return;
    busy = true;
    for (const button of buttons) button.disabled = true;
    try {
      await action();
    } catch (error) {
      if (error.message === '401') {
        updateWorker(null);
        target.textContent = 'साइन इन करें। इस डिवाइस के रिकॉर्ड सुरक्षित हैं।';
      } else if (error.message === '409') {
        target.textContent = 'सिंक रुका है। सर्वर की कॉपी बदल चुकी है। दोनों कॉपी सुरक्षित हैं।';
      } else {
        target.textContent = queued ? 'इस डिवाइस पर सेव है। कनेक्शन वापस आने पर फिर कोशिश होगी।' : 'बदलाव की पुष्टि नहीं हुई। कनेक्शन और स्टोरेज जाँचें।';
      }
    } finally {
      for (const button of buttons) button.disabled = false;
      busy = false;
    }
  }

  async function upload() {
    const name = worker;
    const version = resetVersion;
    let saved = state(name);
    if (saved.conflict) throw new Error('409');
    if (!saved.pending) {
      const snapshot = getWorkspace();
      const hash = await signature(snapshot);
      if (saved.acknowledged === hash) {
        status.textContent = 'सभी बदलाव सर्वर पर सेव हैं।';
        return;
      }
      saved = { ...saved, pending: { workspace: snapshot, hash } };
      saveState(name, saved);
    }
    status.textContent = 'सिंक हो रहा है…';
    try {
      const result = await request('PUT', 'workspace', { revision: saved.revision, workspace: saved.pending.workspace });
      if (version !== resetVersion) return;
      saveState(name, { revision: result.revision, acknowledged: saved.pending.hash });
    } catch (error) {
      if (error.message === '409' && version === resetVersion) saveState(name, { ...saved, conflict: true });
      throw error;
    }
    const caughtUp = await signature(getWorkspace()) === saved.pending.hash;
    status.textContent = caughtUp ? 'सभी बदलाव सर्वर पर सेव हैं।' : 'नए बदलाव इस डिवाइस पर हैं। सिंक बाकी है।';
    if (!caughtUp) schedule();
  }

  function schedule() {
    clearTimeout(timer);
    if (!enabled()) {
      if (!navigator.onLine && owner()) status.textContent = 'ऑफ़लाइन। रिकॉर्ड इस डिवाइस पर हैं। कनेक्शन लौटने पर सिंक की जाँच होगी।';
      return;
    }
    if (state(worker).conflict) {
      status.textContent = 'सिंक रुका है। सर्वर की कॉपी बदल चुकी है। दोनों कॉपी सुरक्षित हैं।';
      return;
    }
    if (!navigator.onLine) {
      status.textContent = 'ऑफ़लाइन। इस डिवाइस पर सेव है। कनेक्शन लौटने पर सिंक होगा।';
      return;
    }
    timer = setTimeout(() => run(upload, status, true), delay);
  }

  function refreshSession() {
    if (busy) return;
    request('GET', 'session').then(result => {
      if (busy || result.mode !== 'local-demo') return;
      updateWorker(result.worker);
      schedule();
    }).catch(() => {});
  }
  window.addEventListener('online', () => worker ? schedule() : refreshSession());
  window.addEventListener('offline', schedule);
  window.addEventListener('storage', event => {
    if (event.key === ownerKey) automatic.checked = enabled();
  });
  setInterval(() => { if (!busy && enabled() && navigator.onLine) schedule(); }, 15000);
  if (!navigator.onLine) schedule();
  refreshSession();

  login.addEventListener('submit', event => {
    event.preventDefault();
    const form = new FormData(login);
    const username = form.get('username').trim();
    const password = form.get('password');
    login.querySelector('[name=password]').value = '';
    run(async () => {
      updateWorker((await request('POST', 'session', { username, password })).worker);
      schedule();
    }, account);
  });
  $('worker-logout').addEventListener('click', () => run(async () => {
    await request('DELETE', 'session');
    updateWorker(null);
    clearTimeout(timer);
  }, account));
  automatic.addEventListener('change', () => {
    if (automatic.checked && owner() && owner() !== worker) {
      automatic.checked = false;
      status.textContent = 'इस ब्राउज़र का सिंक दूसरे खाते से जुड़ा है।';
    } else if (automatic.checked) {
      if (!window.confirm(`${worker} के लोकल डेमो खाते पर काल्पनिक रिकॉर्ड अपने आप सिंक हों?`)) {
        automatic.checked = false;
        return;
      }
      localStorage.setItem(ownerKey, worker);
      schedule();
    } else if (enabled()) {
      localStorage.removeItem(ownerKey);
      clearTimeout(timer);
      status.textContent = 'अपने आप सिंक बंद है।';
    }
  });
  $('sync-upload').addEventListener('click', () => run(async () => {
    if (!window.confirm(`${worker} के लोकल डेमो खाते में इस ब्राउज़र के रिकॉर्ड, प्रोफ़ाइल और काम सेव करें?`)) return;
    await upload();
  }, status));
  $('sync-download').addEventListener('click', () => run(async () => {
    if (hasDraft()) {
      status.textContent = 'पहले खुला भ्रमण सेव करें या रद्द करें।';
      return;
    }
    if (!window.confirm('सर्वर की कॉपी लेने पर इस ब्राउज़र के रिकॉर्ड, प्रोफ़ाइल और काम बदल जाएँगे। जारी रखें?')) return;
    const before = await signature(getWorkspace());
    const result = await request('GET', 'workspace');
    if (hasDraft() || before !== await signature(getWorkspace())) {
      status.textContent = 'इस डिवाइस पर बदलाव हुए हैं। सर्वर की कॉपी लागू नहीं की गई।';
      return;
    }
    const replacement = { ...result.workspace, tasks: result.workspace.tasks ?? [] };
    const acknowledged = await signature(replacement);
    replaceWorkspace(replacement);
    saveState(worker, { revision: result.revision, acknowledged });
    status.textContent = 'सर्वर की कॉपी इस ब्राउज़र में खुल गई।';
  }, status));

  return {
    changed: schedule,
    pauseForDeviceClear() {
      resetVersion += 1;
      clearTimeout(timer);
      for (const name of new Set([owner(), worker].filter(Boolean))) {
        localStorage.removeItem(stateKey(name));
        localStorage.removeItem(`asha-saathi-server-revision:${name}`);
      }
      localStorage.removeItem(ownerKey);
      automatic.checked = false;
      if (worker) status.textContent = 'इस डिवाइस पर अपने आप सिंक बंद है। सर्वर की कॉपी बनी रहेगी।';
    },
  };
}
