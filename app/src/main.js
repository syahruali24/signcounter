// SignCounter — ASL service counter using the Sign-Speak IRIS 5 API.
// Live path (v1, per Sign-Speak support 17 Dec 2026):
//   POST https://api.sign-speak.com/v1/sign/translations
//   headers: X-API-Key: <publishable key>, Content-Type: application/json
//   body: { model: "iris.5.glance", input: { data: <base64>, mime_type },
//           hint } -> 202 queued; poll GET .../v1/sign/translations/{id}
// Or POST the same body to a proxy URL that injects the key server-side
// (proxy must also forward GET polling for the job id).
// No key/proxy -> clearly-labelled demo mode with a simulated transcript.

const $ = (id) => document.getElementById(id);
const els = {
  badge: $('modeBadge'), cam: $('cam'), placeholder: $('camPlaceholder'),
  camBtn: $('camBtn'), recBtn: $('recBtn'), file: $('fileInput'),
  recStatus: $('recStatus'), preview: $('clipPreview'),
  translate: $('translateBtn'), model: $('modelSel'),
  transcript: $('transcript'), regions: $('regions'),
  speak: $('speakBtn'), copy: $('copyBtn'),
  phrases: $('phrases'), replyInput: $('replyInput'),
  showReply: $('showReplyBtn'), bigReply: $('bigReply'),
  history: $('historyList'),
  dlg: $('settingsDlg'), keyInput: $('apiKeyInput'), proxyInput: $('proxyInput'),
};

let stream = null, recorder = null, chunks = [], clipBlob = null, lastText = '';
const turns = [];

const settings = {
  get key() { return localStorage.getItem('signcounter.key') || ''; },
  get proxy() { return localStorage.getItem('signcounter.proxy') || ''; },
};

function refreshMode() {
  const live = Boolean(settings.key || settings.proxy);
  els.badge.textContent = live
    ? 'LIVE — Sign-Speak IRIS 5 API'
    : 'DEMO MODE — simulated transcript (add API key in settings)';
  els.badge.className = 'badge ' + (live ? 'live' : 'demo');
}
refreshMode();

// ---- settings dialog ----
$('settingsBtn').onclick = () => {
  els.keyInput.value = settings.key;
  els.proxyInput.value = settings.proxy;
  els.dlg.showModal();
};
$('closeSettings').onclick = () => els.dlg.close();
$('saveSettings').onclick = () => {
  localStorage.setItem('signcounter.key', els.keyInput.value.trim());
  localStorage.setItem('signcounter.proxy', els.proxyInput.value.trim());
  refreshMode(); els.dlg.close();
};
$('clearSettings').onclick = () => {
  localStorage.removeItem('signcounter.key');
  localStorage.removeItem('signcounter.proxy');
  els.keyInput.value = ''; els.proxyInput.value = '';
  refreshMode();
};

// ---- camera + recording ----
els.camBtn.onclick = async () => {
  if (stream) {
    stream.getTracks().forEach((t) => t.stop());
    stream = null; els.cam.hidden = true; els.placeholder.hidden = false;
    els.camBtn.textContent = 'Start camera'; els.recBtn.disabled = true;
    return;
  }
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
      audio: false,
    });
    els.cam.srcObject = stream; els.cam.hidden = false; els.placeholder.hidden = true;
    els.camBtn.textContent = 'Stop camera'; els.recBtn.disabled = false;
    els.recStatus.textContent = 'Frame yourself landscape, upper body visible. Sign at natural speed.';
  } catch (e) {
    els.recStatus.textContent = 'Camera unavailable (' + e.name + '). You can upload an ASL clip instead.';
  }
};

els.recBtn.onclick = () => {
  if (recorder && recorder.state === 'recording') { recorder.stop(); return; }
  chunks = [];
  const mime = ['video/webm;codecs=vp9', 'video/webm', 'video/mp4']
    .find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m));
  recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
  recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  recorder.onstop = () => {
    setClip(new Blob(chunks, { type: recorder.mimeType || 'video/webm' }));
    els.recBtn.textContent = '● Record signing';
    els.recBtn.classList.remove('recording');
  };
  recorder.start();
  els.recBtn.textContent = '■ Stop recording';
  els.recBtn.classList.add('recording');
  els.recStatus.textContent = 'Recording… sign one or two sentences, then stop.';
};

els.file.onchange = () => {
  const f = els.file.files[0];
  if (f) setClip(f);
};

function setClip(blob) {
  clipBlob = blob;
  els.preview.src = URL.createObjectURL(blob);
  els.preview.hidden = false;
  els.translate.disabled = false;
  els.recStatus.textContent = 'Clip ready (' + Math.round(blob.size / 1024) + ' KB). Translate when ready.';
}

// ---- translation ----
function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1]);
    r.onerror = reject;
    r.readAsDataURL(blob);
  });
}

function extractRegions(data) {
  // v1 shape: { text, confidence (0-1), segments: [{start,end,text}] }
  if (Array.isArray(data?.segments) && data.segments.length) {
    return data.segments.map((seg) => ({
      text: seg.text, start: seg.start, end: seg.end,
      confidence: typeof data.confidence === 'number' ? data.confidence : null,
    }));
  }
  if (typeof data?.text === 'string' && data.text.trim()) {
    return [{ text: data.text.trim(), start: null, end: null,
      confidence: typeof data.confidence === 'number' ? data.confidence : null }];
  }
  return [];
}

const DEMO_LINES = [
  'Hello, I would like to order a coffee, please.',
  'Can you help me? I am looking for the pharmacy.',
  'Thank you very much. How much does this cost?',
];
let demoIdx = 0;

async function translate() {
  if (!clipBlob) return;
  els.translate.disabled = true;
  els.transcript.textContent = 'Translating with IRIS 5…';
  els.regions.innerHTML = '';
  try {
    let regions;
    if (settings.key || settings.proxy) {
      const data = await blobToBase64(clipBlob);
      const base = settings.proxy || 'https://api.sign-speak.com/v1/sign/translations';
      const headers = { 'Content-Type': 'application/json' };
      if (!settings.proxy) headers['X-API-Key'] = settings.key;
      const mime = (clipBlob.type || 'video/mp4').split(';')[0];
      const res = await fetch(base, {
        method: 'POST', headers,
        body: JSON.stringify({
          model: els.model.value,
          input: { data, mime_type: mime },
          hint: 'Service counter conversation. The customer is signing a short request.',
        }),
      });
      if (!res.ok) throw new Error('Sign-Speak API HTTP ' + res.status + ': ' + (await res.text()).slice(0, 200));
      let job = await res.json();
      // v1 is async: 202 queued -> poll until terminal status.
      for (let i = 0; job.status !== 'completed' && i < 60; i++) {
        if (job.status === 'failed' || job.status === 'canceled') {
          throw new Error('Sign-Speak job ' + job.status + (job.error?.message ? ': ' + job.error.message : ''));
        }
        els.transcript.textContent = 'Translating with IRIS 5… (' + (job.status || 'queued') + ')';
        await new Promise((r) => setTimeout(r, 2000));
        const poll = await fetch(base.replace(/\/$/, '') + '/' + encodeURIComponent(job.id), { headers });
        if (!poll.ok) throw new Error('Sign-Speak poll HTTP ' + poll.status + ': ' + (await poll.text()).slice(0, 200));
        job = await poll.json();
      }
      if (job.status !== 'completed') throw new Error('Sign-Speak job timed out while ' + (job.status || 'queued') + '. Try again.');
      regions = extractRegions(job);
      if (!regions.length) throw new Error('API returned no prediction. Try a clearer, landscape clip at natural signing speed.');
    } else {
      await new Promise((r) => setTimeout(r, 900));
      regions = [{ text: DEMO_LINES[demoIdx++ % DEMO_LINES.length], start: 0, end: 3, confidence: null, demo: true }];
    }
    showResult(regions);
  } catch (e) {
    els.transcript.textContent = '⚠ ' + e.message;
  } finally {
    els.translate.disabled = false;
  }
}
els.translate.onclick = translate;

function showResult(regions) {
  lastText = regions.map((r) => r.text).join(' ');
  els.transcript.textContent = lastText;
  els.regions.innerHTML = regions.map((r) => {
    const t = (r.start != null) ? ` <span>[${Number(r.start).toFixed(1)}s–${Number(r.end ?? r.start).toFixed(1)}s]</span>` : '';
    const c = (r.confidence != null) ? ` · confidence ${Math.round(r.confidence * 100)}%` : '';
    const d = r.demo ? ' · <strong>simulated demo</strong>' : '';
    return `<div>“${r.text}”${t}${c}${d}</div>`;
  }).join('');
  els.speak.disabled = false; els.copy.disabled = false;
  addTurn('Customer (ASL → English)', lastText);
}

els.speak.onclick = () => {
  if (!lastText) return;
  const u = new SpeechSynthesisUtterance(lastText);
  u.lang = 'en-US';
  speechSynthesis.cancel(); speechSynthesis.speak(u);
};
els.copy.onclick = () => navigator.clipboard?.writeText(lastText);

// ---- staff replies ----
const PHRASES = ['Hello! How can I help you?', 'One moment, please.', 'Your total is on the screen.',
  'Please show me your ID.', 'It will be ready in 10 minutes.', 'Thank you, have a great day!'];
for (const p of PHRASES) {
  const b = document.createElement('button');
  b.textContent = p;
  b.onclick = () => showBig(p);
  els.phrases.appendChild(b);
}
function showBig(text) {
  els.bigReply.textContent = text;
  els.bigReply.hidden = false;
  addTurn('Staff (shown big)', text);
}
els.showReply.onclick = () => {
  const v = els.replyInput.value.trim();
  if (v) { showBig(v); els.replyInput.value = ''; }
};
els.replyInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') els.showReply.click(); });

function addTurn(who, text) {
  turns.push({ who, text });
  els.history.innerHTML = turns.map((t) => `<li><strong>${t.who}:</strong> ${t.text}</li>`).join('');
}
