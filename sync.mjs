export function mountSync({ getWorkspace, replaceWorkspace, hasDraft }) {
  const $ = id => document.getElementById(id);
  const account = $('account-status');
  const status = $('sync-server-status');
  const login = $('worker-login');
  let worker;
  let busy = false;
  const buttons = [login.querySelector('button'), $('worker-logout'), $('sync-upload'), $('sync-download')];
  const endpoint = name => new URL(`./api/${name}`, import.meta.url);
  const revisionKey = () => `asha-saathi-server-revision:${worker}`;

  async function request(method, path, body) {
    const response = await fetch(endpoint(path), {
      method,
      credentials: 'same-origin',
      cache: 'no-store',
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
    status.textContent = worker ? 'सिंक आपके चुने हुए बटन से शुरू होता है।' : 'सिंक के लिए खाता और डेटा पर साइन इन करें।';
  }

  async function run(action, target) {
    if (busy) return;
    busy = true;
    for (const button of buttons) button.disabled = true;
    try {
      await action();
    } catch (error) {
      switch (error.message) {
        case '401':
          updateWorker(null);
          target.textContent = 'साइन इन नहीं हुआ। यूज़रनेम और पासफ़्रेज़ जाँचें या फिर से साइन इन करें।';
          break;
        case '409':
          target.textContent = 'सर्वर की कॉपी बदल चुकी है। इस डिवाइस के रिकॉर्ड और सर्वर की कॉपी सुरक्षित हैं।';
          break;
        default:
          target.textContent = 'बदलाव की पुष्टि नहीं हुई। कनेक्शन और स्टोरेज जाँचें, फिर कोशिश करें।';
      }
    } finally {
      for (const button of buttons) button.disabled = false;
      busy = false;
    }
  }

  function refreshSession() {
    if (busy) return;
    request('GET', 'session').then(result => {
      if (!busy && result.mode === 'local-demo') updateWorker(result.worker);
    }).catch(() => {});
  }
  window.addEventListener('online', refreshSession);
  refreshSession();

  login.addEventListener('submit', event => {
    event.preventDefault();
    const form = new FormData(login);
    const username = form.get('username').trim();
    const password = form.get('password');
    login.querySelector('[name=password]').value = '';
    run(async () => updateWorker((await request('POST', 'session', { username, password })).worker), account);
  });
  $('worker-logout').addEventListener('click', () => run(async () => {
    await request('DELETE', 'session');
    updateWorker(null);
  }, account));
  $('sync-upload').addEventListener('click', () => run(async () => {
    if (hasDraft()) {
      status.textContent = 'पहले खुला भ्रमण सेव करें या रद्द करें।';
      return;
    }
    if (!window.confirm(`${worker} के लोकल डेमो खाते में इस ब्राउज़र के रिकॉर्ड और प्रोफ़ाइल सेव करें?`)) return;
    const revision = Number(localStorage.getItem(revisionKey()) || 0);
    const result = await request('PUT', 'workspace', { revision, workspace: getWorkspace() });
    localStorage.setItem(revisionKey(), result.revision);
    status.textContent = 'सर्वर पर कॉपी सेव हो गई।';
  }, status));
  $('sync-download').addEventListener('click', () => run(async () => {
    if (hasDraft()) {
      status.textContent = 'पहले खुला भ्रमण सेव करें या रद्द करें।';
      return;
    }
    if (!window.confirm('सर्वर की कॉपी लेने पर इस ब्राउज़र के फ़ोन रिकॉर्ड और प्रोफ़ाइल बदल जाएँगे। जारी रखें?')) return;
    const result = await request('GET', 'workspace');
    if (hasDraft()) {
      status.textContent = 'खुला भ्रमण बचाने के लिए सर्वर की कॉपी लागू नहीं की गई।';
      return;
    }
    replaceWorkspace(result.workspace);
    localStorage.setItem(revisionKey(), result.revision);
    status.textContent = 'सर्वर की कॉपी इस ब्राउज़र में खुल गई।';
  }, status));
}
