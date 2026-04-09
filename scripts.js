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
  'website',
  'email',
  'instagram',
  'description',
];

let allProviders = [];
let providersLoaded = false;
let filterListenersAttached = false;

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
  opt0.textContent = 'Chose a state';
  sel.replaceChildren(opt0);
  BRAZIL_UFS.forEach((uf) => {
    const o = document.createElement('option');
    o.value = uf;
    o.textContent = uf;
    sel.appendChild(o);
  });
}

function updateProviderSelectStyles() {
  document.querySelectorAll('#form-provider select.provider-select').forEach((el) => {
    el.classList.toggle('has-value', Boolean(el.value));
  });
}

function initProviderForm() {
  const form = document.getElementById('form-provider');
  const stateSel = document.getElementById('prov-state');
  if (!form || !stateSel) return;
  fillProviderStateSelect();
  const sync = () => updateProviderSelectStyles();
  stateSel.addEventListener('change', sync);
  stateSel.addEventListener('input', sync);
  form.addEventListener('reset', () => {
    requestAnimationFrame(updateProviderSelectStyles);
  });
  updateProviderSelectStyles();
}

initProviderForm();

document.getElementById('form-provider').addEventListener('submit', async (e) => {
  e.preventDefault();
  const feedback = document.getElementById('provider-feedback');
  feedback.textContent = '';
  feedback.classList.remove('is-error', 'is-ok');

  const form = e.target;
  const fd = new FormData();
  PROVIDER_FORM_API_FIELDS.forEach((name) => {
    const el = form.elements.namedItem(name);
    if (el) fd.append(name, el.value);
  });
  try {
    const res = await fetch(`${API_BASE}/provider`, {
      method: 'POST',
      body: fd,
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      feedback.classList.add('is-ok');
      feedback.textContent = 'Club registered successfully.';
      form.reset();
      updateProviderSelectStyles();
      providersLoaded = false;
      if (!document.getElementById('view-find').hidden) {
        loadClubData();
      }
    } else {
      feedback.classList.add('is-error');
      feedback.textContent = data.message || `Error ${res.status}`;
    }
  } catch (err) {
    feedback.classList.add('is-error');
    feedback.textContent = 'Network error. Is the API running at ' + API_BASE + '?';
    console.error(err);
  }
});

function formatProviderDetails(p) {
  const lines = [
    p.name,
    p.address,
    [p.city, p.state].filter(Boolean).join(', '),
    p.phone,
    p.website,
    p.instagram,
    p.description,
  ].filter(Boolean);
  return lines.length ? lines.join('\n') : 'No extra details.';
}

function getFilteredProviders() {
  const nameQ = (document.getElementById('filter-name').value || '')
    .toLowerCase()
    .trim();
  const cityQ = document.getElementById('filter-city').value;
  return allProviders.filter((p) => {
    if (nameQ && !(p.name || '').toLowerCase().includes(nameQ)) return false;
    if (cityQ && (p.city || '') !== cityQ) return false;
    return true;
  });
}

function updateSelectPlaceholderStyles() {
  document.querySelectorAll('.find-select').forEach((sel) => {
    sel.classList.toggle('has-value', Boolean(sel.value));
  });
}

function attachFilterListeners() {
  if (filterListenersAttached) return;
  filterListenersAttached = true;
  document.getElementById('filter-name').addEventListener('input', renderClubList);
  ['filter-city', 'filter-activity'].forEach((id) => {
    const el = document.getElementById(id);
    const run = () => {
      updateSelectPlaceholderStyles();
      renderClubList();
    };
    el.addEventListener('change', run);
    el.addEventListener('input', run);
  });
}

function renderClubList() {
  const ul = document.getElementById('club-list');
  const list = getFilteredProviders();
  ul.replaceChildren();

  if (list.length === 0) {
    const li = document.createElement('li');
    li.className = 'club-row';
    const span = document.createElement('span');
    span.className = 'club-meta';
    span.textContent = 'No clubs match your filters.';
    li.appendChild(span);
    ul.appendChild(li);
    return;
  }

  list.forEach((p) => {
    const li = document.createElement('li');
    li.className = 'club-row';

    const main = document.createElement('div');
    main.className = 'club-row-main';

    const nameEl = document.createElement('div');
    nameEl.className = 'club-name';
    nameEl.textContent = p.name || '—';
    main.appendChild(nameEl);

    const loc = [p.city, p.state].filter(Boolean).join(', ');
    if (loc) {
      const meta = document.createElement('div');
      meta.className = 'club-meta';
      meta.textContent = loc;
      main.appendChild(meta);
    }

    const actions = document.createElement('div');
    actions.className = 'club-row-actions';
    const lab = document.createElement('span');
    lab.className = 'club-meta';
    lab.textContent = 'Activities';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn-pill btn-pill--small btn-pill--primary';
    btn.textContent = 'more info';
    btn.addEventListener('click', () => {
      alert(formatProviderDetails(p));
    });
    actions.appendChild(lab);
    actions.appendChild(btn);

    li.appendChild(main);
    li.appendChild(actions);
    ul.appendChild(li);
  });
}

function fillCitySelect() {
  const sel = document.getElementById('filter-city');
  const current = sel.value;
  const cities = [
    ...new Set(allProviders.map((p) => (p.city || '').trim()).filter(Boolean)),
  ].sort();
  sel.replaceChildren();
  const opt0 = document.createElement('option');
  opt0.value = '';
  opt0.textContent = 'All cities';
  sel.appendChild(opt0);
  cities.forEach((c) => {
    const o = document.createElement('option');
    o.value = c;
    o.textContent = c;
    sel.appendChild(o);
  });
  if (cities.includes(current)) sel.value = current;
  updateSelectPlaceholderStyles();
}

function fillActivitySelect(activities) {
  const sel = document.getElementById('filter-activity');
  const current = sel.value;
  sel.replaceChildren();
  const opt0 = document.createElement('option');
  opt0.value = '';
  opt0.textContent = 'All activities';
  sel.appendChild(opt0);
  activities.forEach((a) => {
    const o = document.createElement('option');
    o.value = a.name;
    o.textContent = a.name;
    sel.appendChild(o);
  });
  if ([...sel.options].some((o) => o.value === current)) sel.value = current;
  updateSelectPlaceholderStyles();
}

async function loadClubData() {
  const ul = document.getElementById('club-list');
  if (!providersLoaded) {
    try {
      const [prRes, actRes] = await Promise.all([
        fetch(`${API_BASE}/providers`),
        fetch(`${API_BASE}/activities`),
      ]);
      const pr = await prRes.json();
      const act = await actRes.json();
      allProviders = Array.isArray(pr) ? pr : [];
      const activities = Array.isArray(act) ? act : [];
      fillCitySelect();
      fillActivitySelect(activities);
      providersLoaded = true;
    } catch (e) {
      console.error(e);
      ul.replaceChildren();
      const li = document.createElement('li');
      li.className = 'club-row';
      const span = document.createElement('span');
      span.className = 'club-meta';
      span.textContent = 'Could not load clubs. Is the API running?';
      li.appendChild(span);
      ul.appendChild(li);
      return;
    }
  }
  attachFilterListeners();
  renderClubList();
}
