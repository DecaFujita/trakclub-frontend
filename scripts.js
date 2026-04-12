const API_BASE = 'http://127.0.0.1:5000';

const BRAZIL_UFS = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA',
  'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN',
  'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
];

/** Main cities per UF for the provider form (at most two per state). */
const BR_CITIES = {
  AC: ['Rio Branco', 'Cruzeiro do Sul'],
  AL: ['Maceió', 'Arapiraca'],
  AP: ['Macapá', 'Santana'],
  AM: ['Manaus', 'Parintins'],
  BA: ['Salvador', 'Feira de Santana'],
  CE: ['Fortaleza', 'Juazeiro do Norte'],
  DF: ['Brasília'],
  ES: ['Vitória', 'Vila Velha'],
  GO: ['Goiânia', 'Aparecida de Goiânia'],
  MA: ['São Luís', 'Imperatriz'],
  MT: ['Cuiabá', 'Várzea Grande'],
  MS: ['Campo Grande', 'Dourados'],
  MG: ['Belo Horizonte', 'Uberlândia'],
  PA: ['Belém', 'Ananindeua'],
  PB: ['João Pessoa', 'Campina Grande'],
  PR: ['Curitiba', 'Londrina'],
  PE: ['Recife', 'Olinda'],
  PI: ['Teresina', 'Parnaíba'],
  RJ: ['Rio de Janeiro', 'Niterói'],
  RN: ['Natal', 'Mossoró'],
  RS: ['Porto Alegre', 'Caxias do Sul'],
  RO: ['Porto Velho', 'Ji-Paraná'],
  RR: ['Boa Vista', 'Rorainópolis'],
  SC: ['Florianópolis', 'Joinville'],
  SP: ['São Paulo', 'Campinas'],
  SE: ['Aracaju', 'Nossa Senhora do Socorro'],
  TO: ['Palmas', 'Araguaína'],
};

const PROVIDER_FORM_API_FIELDS = [
  'name',
  'address',
  'city',
  'state',
  'phone',
  'email',
  'instagram',
  'description',
];

/** Populated from `GET /activities` (find view + register sessions). `null` = not loaded yet. */
let providerActivitiesCache = null;

/** Set after a successful club-only POST when entering the sessions step. */
let createdProviderId = null;

let allProviders = [];
let providersLoaded = false;

/** `/providers` may return a raw array or an object wrapping the list. */
function normalizeProvidersPayload(data) {
  if (data == null) return [];
  if (Array.isArray(data)) return data;
  if (typeof data === 'object') {
    if (Array.isArray(data.providers)) return data.providers;
    if (Array.isArray(data.data)) return data.data;
    if (Array.isArray(data.items)) return data.items;
    if (Array.isArray(data.results)) return data.results;
    if (data.name != null || data.id != null) return [data];
  }
  return [];
}

function normalizeActivitiesPayload(data) {
  if (data == null) return [];
  if (Array.isArray(data)) return data;
  if (typeof data === 'object') {
    if (Array.isArray(data.activities)) return data.activities;
    if (Array.isArray(data.data)) return data.data;
    if (Array.isArray(data.items)) return data.items;
    if (Array.isArray(data.results)) return data.results;
  }
  return [];
}

async function parseJsonResponse(res) {
  const text = await res.text();
  if (!text || !text.trim()) return null;
  try {
    return JSON.parse(text);
  } catch {
    throw new Error('Invalid JSON from server');
  }
}

function setFindFeedback(text, variant) {
  const el = document.getElementById('find-feedback');
  if (!el) return;
  el.textContent = text || '';
  el.classList.remove('is-error', 'is-ok');
  if (variant === 'error') el.classList.add('is-error');
  if (variant === 'ok') el.classList.add('is-ok');
}

function showView(name) {
  document.querySelectorAll('.view').forEach((el) => {
    el.hidden = el.id !== `view-${name}`;
  });
  document.querySelectorAll('.nav-item').forEach((btn) => {
    const active = btn.dataset.view === name;
    btn.classList.toggle('nav-item--active', active);
    if (active) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
  });
  if (name === 'find') {
    loadClubData();
  }
  if (name === 'provider') {
    resetProviderWizard();
  }
}

function syncSessionBlockDaysHidden(sessionBlock) {
  const hidden = sessionBlock.querySelector('.session-days-value');
  if (!hidden) return;
  const selected = sessionBlock.querySelector('.session-day[aria-checked="true"]');
  hidden.value = selected?.dataset.day ?? '';
}

function showProviderRegistrationChrome() {
  const succ = document.getElementById('provider-session-success');
  if (succ) succ.hidden = true;
  const wiz = document.getElementById('provider-wizard');
  if (wiz) wiz.hidden = false;
  const heading = document.getElementById('prov-heading');
  if (heading) {
    heading.hidden = false;
    heading.textContent = 'Register your club';
  }
  const fb = document.getElementById('provider-feedback');
  if (fb) {
    fb.hidden = false;
    fb.textContent = '';
    fb.classList.remove('is-error', 'is-ok');
  }
  document.getElementById('provider-content-card')?.classList.remove('content-card--provider-done');
}

/** Clears forms and session rows; does not toggle success vs wizard (use with showProviderRegistrationChrome). */
function resetProviderFormFieldsOnly() {
  createdProviderId = null;
  const providerForm = document.getElementById('form-provider');
  const main = document.getElementById('provider-step-main');
  const sessions = document.getElementById('provider-step-sessions');
  const save = document.getElementById('save-provider-sessions');
  const rows = document.getElementById('session-rows');
  if (!main || !sessions || !save || !rows) return;
  if (providerForm) providerForm.hidden = false;
  main.hidden = false;
  sessions.hidden = true;
  save.disabled = true;
  while (rows.children.length > 1) {
    rows.removeChild(rows.lastElementChild);
  }
  const first = rows.querySelector('.session-block');
  if (first) {
    first.querySelectorAll('.session-day').forEach((btn) => {
      btn.setAttribute('aria-checked', 'false');
    });
    const hid = first.querySelector('.session-days-value');
    if (hid) hid.value = '';
    const timeInput = first.querySelector('.session-time');
    if (timeInput) timeInput.value = '';
    const nameInput = first.querySelector('.session-name');
    if (nameInput) nameInput.value = '';
    const sel = first.querySelector('.prov-session-activity');
    if (sel) {
      sel.value = '';
      fillSelectWithActivities(sel, providerActivitiesCache ?? []);
    }
  }
  document.getElementById('form-provider')?.reset();
  document.getElementById('form-session')?.reset();
  updateProviderSelectStyles();
  clearProviderFieldErrors();
}

function resetProviderWizard() {
  showProviderRegistrationChrome();
  resetProviderFormFieldsOnly();
}

function showProviderSessionSaved(message) {
  const msgEl = document.getElementById('provider-success-message');
  if (msgEl) msgEl.textContent = message;
  const wiz = document.getElementById('provider-wizard');
  if (wiz) wiz.hidden = true;
  const succ = document.getElementById('provider-session-success');
  if (succ) succ.hidden = false;
  const heading = document.getElementById('prov-heading');
  if (heading) heading.hidden = true;
  const fb = document.getElementById('provider-feedback');
  if (fb) {
    fb.hidden = true;
    fb.textContent = '';
    fb.classList.remove('is-error', 'is-ok');
  }
  document.getElementById('provider-content-card')?.classList.add('content-card--provider-done');
}

function clearProviderFieldErrors() {
  ['form-provider', 'form-session'].forEach((id) => {
    const form = document.getElementById(id);
    if (!form) return;
    form.querySelectorAll('.provider-field-control--invalid').forEach((el) => {
      el.classList.remove('provider-field-control--invalid');
    });
    form.querySelectorAll('.session-days--invalid').forEach((el) => {
      el.classList.remove('session-days--invalid');
    });
  });
}

function validateProviderStepMain() {
  clearProviderFieldErrors();
  const main = document.getElementById('provider-step-main');
  if (!main) return false;
  let firstInvalid = null;
  main.querySelectorAll('input, select, textarea').forEach((el) => {
    if (el.type === 'hidden') return;
    if (!el.willValidate) return;
    if (!el.checkValidity()) {
      el.classList.add('provider-field-control--invalid');
      if (!firstInvalid) firstInvalid = el;
    }
  });
  if (firstInvalid) {
    requestAnimationFrame(() => {
      firstInvalid.focus({ preventScroll: false });
      firstInvalid.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });
  }
  return !firstInvalid;
}

function extractCreatedProviderId(data) {
  if (data == null || typeof data !== 'object') return null;
  const id = data.id ?? data.provider_id ?? data.data?.id;
  return id != null && String(id).trim() !== '' ? String(id) : null;
}

function validateProviderSessionsStep() {
  clearProviderFieldErrors();
  const sessionForm = document.getElementById('form-session');
  if (!sessionForm) return false;
  let firstInvalid = null;
  const sessions = document.getElementById('provider-step-sessions');
  if (!sessions) return false;
  sessions.querySelectorAll('input, select, textarea').forEach((el) => {
    if (el.type === 'hidden') return;
    if (!el.willValidate) return;
    if (!el.checkValidity()) {
      el.classList.add('provider-field-control--invalid');
      if (!firstInvalid) firstInvalid = el;
    }
  });

  document.querySelectorAll('#session-rows .session-block').forEach((block) => {
    const days = block.querySelector('.session-days-value')?.value?.trim();
    const daysRow = block.querySelector('.session-days');
    if (!days) {
      if (daysRow) daysRow.classList.add('session-days--invalid');
      if (!firstInvalid) firstInvalid = block.querySelector('.session-day');
    }
  });

  const valid =
    !sessions.querySelector('.provider-field-control--invalid') &&
    !sessionForm.querySelector('.session-days--invalid');

  if (!valid && firstInvalid) {
    requestAnimationFrame(() => {
      if (typeof firstInvalid.focus === 'function') {
        firstInvalid.focus({ preventScroll: false });
      }
      firstInvalid.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
    });
  }

  return valid;
}

function buildProviderClubFormData(form) {
  const fd = new FormData();
  PROVIDER_FORM_API_FIELDS.forEach((name) => {
    const el = form.elements.namedItem(name);
    if (el) fd.append(name, el.value);
  });
  return fd;
}

/** Activity list item → numeric id for `SessionSchema.activity_id` and label for the select. */
function activityIdAndLabel(a) {
  if (typeof a === 'string') return { id: null, label: a };
  if (a == null || typeof a !== 'object') return { id: null, label: '' };
  const id = a.id ?? a.activity_id;
  const label =
    a.name ?? a.activity ?? a.title ?? (id != null ? `#${id}` : '');
  return { id: id != null && String(id).trim() !== '' ? String(id) : null, label };
}

function fillSelectWithActivities(selectEl, activities) {
  const opt0 = document.createElement('option');
  opt0.value = '';
  opt0.textContent = 'Select an activity';
  selectEl.replaceChildren(opt0);
  activities.forEach((a) => {
    const { id, label } = activityIdAndLabel(a);
    if (id == null) return;
    const o = document.createElement('option');
    o.value = id;
    o.textContent = label || `Activity ${id}`;
    selectEl.appendChild(o);
  });
}

function buildSessionFormDataForBlock(providerId, block) {
  const act = block.querySelector('.prov-session-activity');
  const dayEl = block.querySelector('.session-days-value');
  const timeEl = block.querySelector('.session-time');
  const nameInput = block.querySelector('.session-name');
  const fd = new FormData();
  fd.append('provider_id', String(providerId));
  fd.append('activity_id', act?.value ?? '');
  fd.append('weekday', dayEl?.value ?? '');
  fd.append('time', timeEl?.value ?? '');
  const n = nameInput?.value?.trim();
  if (n) fd.append('name', n);
  return fd;
}

async function ensureSessionActivitiesOptions() {
  if (providerActivitiesCache === null) {
    try {
      const res = await fetch(`${API_BASE}/activities`);
      const data = await parseJsonResponse(res);
      providerActivitiesCache = res.ok ? normalizeActivitiesPayload(data) : [];
    } catch {
      providerActivitiesCache = [];
    }
  }
  const list = providerActivitiesCache;
  document.querySelectorAll('.prov-session-activity').forEach((s) => {
    const cur = s.value;
    fillSelectWithActivities(s, list);
    if ([...s.options].some((o) => o.value === cur)) s.value = cur;
  });
  updateProviderSelectStyles();
}

document.querySelectorAll('.nav-item').forEach((btn) => {
  btn.addEventListener('click', () => {
    showView(btn.dataset.view);
    if (history.replaceState) {
      const v = btn.dataset.view;
      const h = v === 'find' ? '' : '#' + v;
      history.replaceState(null, '', window.location.pathname + h);
    }
  });
});

function applyHashToView() {
  const hash = (window.location.hash || '').replace(/^#/, '');
  if (hash === 'provider') showView('provider');
  else showView('find');
}

applyHashToView();
window.addEventListener('hashchange', applyHashToView);

function fillProviderStateSelect() {
  const sel = document.getElementById('prov-state');
  if (!sel) return;
  const opt0 = document.createElement('option');
  opt0.value = '';
  opt0.textContent = 'Choose a state';
  sel.replaceChildren(opt0);
  BRAZIL_UFS.forEach((uf) => {
    const o = document.createElement('option');
    o.value = uf;
    o.textContent = uf;
    sel.appendChild(o);
  });
}

/** City options follow `BR_CITIES` for the selected UF. */
function fillProviderCitySelect(uf, preserveSelection) {
  const citySel = document.getElementById('prov-city');
  if (!citySel) return;
  const previous = preserveSelection ? citySel.value : '';
  const opt0 = document.createElement('option');
  opt0.value = '';
  opt0.textContent = 'Choose a city';
  citySel.replaceChildren(opt0);
  const list = uf && BR_CITIES[uf] ? BR_CITIES[uf] : [];
  list.forEach((cityName) => {
    const o = document.createElement('option');
    o.value = cityName;
    o.textContent = cityName;
    citySel.appendChild(o);
  });
  if (preserveSelection && previous && list.includes(previous)) {
    citySel.value = previous;
  } else {
    citySel.value = '';
  }
  updateProviderSelectStyles();
}

function updateProviderSelectStyles() {
  document
    .querySelectorAll('#form-provider select.provider-select, #form-session select.provider-select')
    .forEach((el) => {
      el.classList.toggle('has-value', Boolean(el.value));
    });
}

function initProviderForm() {
  const form = document.getElementById('form-provider');
  const stateSel = document.getElementById('prov-state');
  if (!form || !stateSel) return;
  fillProviderStateSelect();
  fillProviderCitySelect(stateSel.value, false);
  const onStateChange = () => {
    fillProviderCitySelect(stateSel.value, false);
  };
  stateSel.addEventListener('change', onStateChange);
  stateSel.addEventListener('input', onStateChange);
  form.addEventListener('reset', () => {
    requestAnimationFrame(() => {
      fillProviderCitySelect(stateSel.value, false);
      clearProviderFieldErrors();
      updateProviderSelectStyles();
    });
  });
  const clearInvalidIfOk = (e) => {
    const t = e.target;
    if (!t.matches?.('input, select, textarea')) return;
    if (t.type === 'hidden') return;
    if (t.checkValidity()) t.classList.remove('provider-field-control--invalid');
  };
  form.addEventListener('input', clearInvalidIfOk);
  form.addEventListener('change', clearInvalidIfOk);
  form.addEventListener('change', (e) => {
    if (e.target.matches?.('select.provider-select')) {
      updateProviderSelectStyles();
    }
  });
  updateProviderSelectStyles();
}

function initSessionForm() {
  const form = document.getElementById('form-session');
  if (!form) return;
  const clearInvalidIfOk = (e) => {
    const t = e.target;
    if (!t.matches?.('input, select, textarea')) return;
    if (t.type === 'hidden') return;
    if (t.checkValidity()) t.classList.remove('provider-field-control--invalid');
  };
  form.addEventListener('input', clearInvalidIfOk);
  form.addEventListener('change', clearInvalidIfOk);
  form.addEventListener('change', (e) => {
    if (e.target.matches?.('select.provider-select')) {
      updateProviderSelectStyles();
    }
  });
  form.addEventListener('reset', () => {
    requestAnimationFrame(() => {
      clearProviderFieldErrors();
      updateProviderSelectStyles();
    });
  });
}

initProviderForm();
initSessionForm();

document.getElementById('session-rows')?.addEventListener('click', (e) => {
  const btn = e.target.closest('.session-day');
  if (!btn || !document.getElementById('session-rows')?.contains(btn)) return;
  const block = btn.closest('.session-block');
  if (!block) return;
  const wasChecked = btn.getAttribute('aria-checked') === 'true';
  block.querySelectorAll('.session-day').forEach((b) => {
    b.setAttribute('aria-checked', 'false');
  });
  if (!wasChecked) {
    btn.setAttribute('aria-checked', 'true');
  }
  syncSessionBlockDaysHidden(block);
  const daysRow = block.querySelector('.session-days');
  if (block.querySelector('.session-days-value')?.value?.trim()) {
    daysRow?.classList.remove('session-days--invalid');
  }
});

document.getElementById('save-provider')?.addEventListener('click', async () => {
  if (!validateProviderStepMain()) return;
  const form = document.getElementById('form-provider');
  const feedback = document.getElementById('provider-feedback');
  const goBtn = document.getElementById('save-provider');
  if (!form || !feedback) return;

  feedback.textContent = '';
  feedback.classList.remove('is-error', 'is-ok');
  if (goBtn) goBtn.disabled = true;

  try {
    const fd = buildProviderClubFormData(form);
    const res = await fetch(`${API_BASE}/provider`, {
      method: 'POST',
      body: fd,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      feedback.classList.add('is-error');
      feedback.textContent = data.message || `Error ${res.status}`;
      if (goBtn) goBtn.disabled = false;
      return;
    }

    createdProviderId = extractCreatedProviderId(data);
    providersLoaded = false;

    await ensureSessionActivitiesOptions();
    const main = document.getElementById('provider-step-main');
    if (!main) return;
    if (form) form.hidden = true;
    main.hidden = true;
    const sessions = document.getElementById('provider-step-sessions');
    if (sessions) sessions.hidden = false;
    const heading = document.getElementById('prov-heading');
    if (heading) {
      heading.hidden = false;
      heading.textContent = "Register your club's sessions";
    }
    feedback.hidden = false;
    const save = document.getElementById('save-provider-sessions');
    if (save) save.disabled = false;
  } catch (err) {
    feedback.classList.add('is-error');
    feedback.textContent =
      'Network error. Is the API running at ' + API_BASE + '?';
    console.error(err);
  } finally {
    if (goBtn) goBtn.disabled = false;
  }
});

document.getElementById('provider-add-session')?.addEventListener('click', () => {
  const rows = document.getElementById('session-rows');
  const first = rows?.querySelector('.session-block');
  if (!rows || !first) return;
  const clone = first.cloneNode(true);
  clone.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
  clone.querySelectorAll('[for]').forEach((el) => el.removeAttribute('for'));
  clone.querySelectorAll('.session-day').forEach((btn) => {
    btn.setAttribute('aria-checked', 'false');
  });
  const hid = clone.querySelector('.session-days-value');
  if (hid) hid.value = '';
  const timeInput = clone.querySelector('.session-time');
  if (timeInput) timeInput.value = '';
  const nameInput = clone.querySelector('.session-name');
  if (nameInput) nameInput.value = '';
  const sel = clone.querySelector('.prov-session-activity');
  if (sel) {
    sel.value = '';
    fillSelectWithActivities(sel, providerActivitiesCache ?? []);
  }
  rows.appendChild(clone);
  updateProviderSelectStyles();
});

document.getElementById('form-session')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const feedback = document.getElementById('provider-feedback');
  feedback.textContent = '';
  feedback.classList.remove('is-error', 'is-ok');

  if (createdProviderId == null) {
    feedback.classList.add('is-error');
    feedback.textContent = 'Save your club before adding sessions.';
    return;
  }

  if (!validateProviderSessionsStep()) return;

  const sessionForm = e.target;
  const blocks = [...document.querySelectorAll('#session-rows .session-block')];

  try {
    for (let i = 0; i < blocks.length; i++) {
      const fd = buildSessionFormDataForBlock(createdProviderId, blocks[i]);
      const res = await fetch(`${API_BASE}/session`, {
        method: 'POST',
        body: fd,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        feedback.classList.add('is-error');
        feedback.textContent =
          (data.message || `Error ${res.status}`) +
          (blocks.length > 1 ? ` (session ${i + 1})` : '');
        return;
      }
    }
    const okMsg =
      blocks.length > 1 ? `${blocks.length} sessions saved successfully.` : 'Session saved successfully.';
    showProviderSessionSaved(okMsg);
    resetProviderFormFieldsOnly();
    providersLoaded = false;
    if (!document.getElementById('view-find').hidden) {
      loadClubData();
    }
  } catch (err) {
    feedback.classList.add('is-error');
    feedback.textContent = 'Network error. Is the API running at ' + API_BASE + '?';
    console.error(err);
  }
});

function providerActivityLabel(p) {
  if (p.activity) return p.activity;
  if (p.main_activity) return p.main_activity;
  if (p.session_activity) return p.session_activity;
  if (Array.isArray(p.activities) && p.activities.length) {
    const parts = p.activities
      .map((a) => {
        if (typeof a === 'string') return a.trim();
        const { label } = activityIdAndLabel(a);
        return (label || '').trim();
      })
      .filter(Boolean);
    return parts.join(', ');
  }
  return '';
}

/** Single club from GET JSON (object or wrapped). */
function normalizeSingleProviderPayload(data) {
  if (data == null) return null;
  if (Array.isArray(data)) return data[0] ?? null;
  if (typeof data === 'object') {
    if (Array.isArray(data.providers) && data.providers.length) {
      return data.providers[0];
    }
    if (data.data != null && typeof data.data === 'object' && !Array.isArray(data.data)) {
      return data.data;
    }
    if (data.provider != null && typeof data.provider === 'object') {
      return data.provider;
    }
    if (data.name != null || data.id != null) return data;
  }
  return null;
}

async function getProviderById(id) {
  const paths = [`/providers/${encodeURIComponent(id)}`, `/provider/${encodeURIComponent(id)}`];
  let res;
  try {
    res = await fetch(`${API_BASE}${paths[0]}`);
  } catch {
    throw new Error('Could not load club (network).');
  }
  if ((res.status === 404 || res.status === 405) && paths[1]) {
    try {
      res = await fetch(`${API_BASE}${paths[1]}`);
    } catch {
      throw new Error('Could not load club (network).');
    }
  }
  if (!res.ok) {
    let msg = `Error ${res.status}`;
    try {
      const errBody = await parseJsonResponse(res);
      if (errBody && typeof errBody === 'object' && typeof errBody.message === 'string') {
        msg = errBody.message;
      }
    } catch {
      /* ignore */
    }
    throw new Error(msg);
  }
  const raw = await parseJsonResponse(res);
  return normalizeSingleProviderPayload(raw);
}

function formatInstagramLine(ig) {
  if (ig == null || String(ig).trim() === '') return '';
  const s = String(ig).trim();
  return s.startsWith('@') ? s : `@${s}`;
}

/** Address, email, instagram, phone — only non-empty values (for expanded club row). */
function fillClubRowDetails(container, d) {
  container.replaceChildren();
  container.classList.remove('club-row-details--filled');
  const addLine = (text) => {
    const t = text != null ? String(text).trim() : '';
    if (!t) return;
    const line = document.createElement('p');
    line.className = 'club-row-detail-line';
    line.textContent = t;
    container.appendChild(line);
  };
  addLine(d.address);
  if (d.email != null) addLine(d.email);
  addLine(formatInstagramLine(d.instagram));
  addLine(d.phone);
  if (container.childElementCount > 0) {
    container.classList.add('club-row-details--filled');
  }
}

/** DELETE is cross-origin preflight; API must allow DELETE + OPTIONS for this page’s origin. */
async function deleteProviderById(id) {
  const paths = [`/providers/${encodeURIComponent(id)}`, `/provider/${encodeURIComponent(id)}`];
  const init = { method: 'DELETE' };

  let res;
  try {
    res = await fetch(`${API_BASE}${paths[0]}`, init);
  } catch {
    throw new Error('NETWORK_OR_CORS');
  }
  if ((res.status === 404 || res.status === 405) && paths[1]) {
    try {
      res = await fetch(`${API_BASE}${paths[1]}`, init);
    } catch {
      throw new Error('NETWORK_OR_CORS');
    }
  }
  if (!res.ok) {
    if (res.status === 0) {
      throw new Error('NETWORK_OR_CORS');
    }
    let msg = `Error ${res.status}`;
    try {
      const data = await parseJsonResponse(res);
      if (data && typeof data === 'object' && typeof data.message === 'string') {
        msg = data.message;
      }
    } catch {
      /* ignore */
    }
    throw new Error(msg);
  }
}

function renderClubList() {
  const ul = document.getElementById('club-list');
  if (!ul) return;
  setFindFeedback('', null);
  const list = allProviders;
  ul.replaceChildren();

  if (list.length === 0) {
    const li = document.createElement('li');
    li.className = 'club-row';
    const span = document.createElement('span');
    span.className = 'club-meta';
    span.textContent = 'No clubs to show yet.';
    li.appendChild(span);
    ul.appendChild(li);
    return;
  }

  list.forEach((p) => {
    const li = document.createElement('li');
    li.className = 'club-row';

    const top = document.createElement('div');
    top.className = 'club-row-top';

    const main = document.createElement('div');
    main.className = 'club-row-main';

    const titleRow = document.createElement('div');
    titleRow.className = 'club-row-title';

    const nameSpan = document.createElement('span');
    nameSpan.className = 'club-name';
    nameSpan.textContent = (p.name || '').trim() || '—';
    titleRow.appendChild(nameSpan);

    const city = (p.city || '').trim();
    const state = (p.state || '').trim();
    const place = [city, state].filter(Boolean).join(', ');
    if (place) {
      const placeSpan = document.createElement('span');
      placeSpan.className = 'club-name-place';
      placeSpan.textContent = `, ${place}`;
      titleRow.appendChild(placeSpan);
    }

    main.appendChild(titleRow);

    const activityLabel = providerActivityLabel(p);
    if (activityLabel) {
      const activityEl = document.createElement('div');
      activityEl.className = 'club-row-activity';
      activityEl.textContent = activityLabel;
      main.appendChild(activityEl);
    }

    const actions = document.createElement('div');
    actions.className = 'club-row-actions';

    const details = document.createElement('div');
    details.className = 'club-row-details';
    details.id = p.id != null ? `club-details-${p.id}` : `club-details-noid-${Math.random().toString(36).slice(2, 9)}`;
    details.hidden = true;

    const btnInfo = document.createElement('button');
    btnInfo.type = 'button';
    btnInfo.className = 'btn-pill btn-pill--small btn-pill--primary';
    btnInfo.textContent = '+ info';
    btnInfo.setAttribute('aria-expanded', 'false');
    btnInfo.setAttribute('aria-controls', details.id);
    btnInfo.addEventListener('click', async () => {
      if (!details.hidden) {
        details.hidden = true;
        details.classList.remove('club-row-details--filled');
        details.replaceChildren();
        btnInfo.textContent = '+ info';
        btnInfo.setAttribute('aria-expanded', 'false');
        return;
      }
      btnInfo.disabled = true;
      try {
        setFindFeedback('', null);
        let data = p;
        if (p.id != null) {
          const fresh = await getProviderById(p.id);
          if (fresh) data = fresh;
        }
        fillClubRowDetails(details, data);
        if (details.childElementCount === 0) {
          details.hidden = true;
        } else {
          details.hidden = false;
          btnInfo.textContent = '- info';
          btnInfo.setAttribute('aria-expanded', 'true');
        }
      } catch (err) {
        setFindFeedback(err?.message || 'Could not load club details.', 'error');
      } finally {
        btnInfo.disabled = false;
      }
    });
    actions.appendChild(btnInfo);

    const btnDelete = document.createElement('button');
    btnDelete.type = 'button';
    btnDelete.className = 'btn-pill btn-pill--small btn-pill--primary btn-pill--icon';
    btnDelete.setAttribute('aria-label', `Delete ${p.name || 'club'}`);
    btnDelete.innerHTML =
      '<svg class="btn-pill-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
      '<path d="M3 6h18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' +
      '<path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<path d="M10 11v6M14 11v6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' +
      '</svg>';
    if (p.id == null) {
      btnDelete.disabled = true;
      btnDelete.title = 'Missing club id from server';
    }
    btnDelete.addEventListener('click', async () => {
      if (p.id == null) return;
      if (!window.confirm('Delete this club? This cannot be undone.')) return;
      btnDelete.disabled = true;
      btnInfo.disabled = true;
      try {
        setFindFeedback('', null);
        await deleteProviderById(p.id);
        allProviders = allProviders.filter((x) => String(x.id) !== String(p.id));
        renderClubList();
      } catch (err) {
        const msg =
          err?.message === 'NETWORK_OR_CORS'
            ? 'Could not delete this club.'
            : err?.message || 'Could not delete this club.';
        if (err?.message === 'NETWORK_OR_CORS') {
          console.warn(
            'Delete failed (often CORS): allow HTTP DELETE and OPTIONS on the API for origin',
            window.location.origin
          );
        }
        setFindFeedback(msg, 'error');
        btnDelete.disabled = false;
        btnInfo.disabled = false;
      }
    });
    actions.appendChild(btnDelete);

    top.appendChild(main);
    top.appendChild(actions);
    li.appendChild(top);
    li.appendChild(details);
    ul.appendChild(li);
  });
}

async function loadClubData() {
  const ul = document.getElementById('club-list');
  if (!ul) return;
  if (!providersLoaded) {
    try {
      const [prRes, actRes] = await Promise.all([
        fetch(`${API_BASE}/providers`),
        fetch(`${API_BASE}/activities`),
      ]);
      const pr = await parseJsonResponse(prRes);
      const actRaw = await parseJsonResponse(actRes);
      if (!prRes.ok) {
        throw new Error(`HTTP ${prRes.status}`);
      }
      allProviders = normalizeProvidersPayload(pr);
      providerActivitiesCache = actRes.ok ? normalizeActivitiesPayload(actRaw) : [];
      if (!actRes.ok) {
        console.warn('GET /activities failed:', actRes.status);
      }
      providersLoaded = true;
    } catch (e) {
      console.error(e);
      allProviders = [];
      providerActivitiesCache = null;
      providersLoaded = false;
      ul.replaceChildren();
      const li = document.createElement('li');
      li.className = 'club-row';
      const span = document.createElement('span');
      span.className = 'club-meta';
      span.textContent = "There's no matching clubs.";
      li.appendChild(span);
      ul.appendChild(li);
      return;
    }
  }
  renderClubList();
}
