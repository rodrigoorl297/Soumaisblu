
/* Horário de Brasília disponível para os módulos de propostas e cadastro. */
(function (root) {
  if (typeof root.nowBrazilSql !== 'function') {
    root.nowBrazilSql = function (date) {
      let source = date === undefined ? new Date() : (date instanceof Date ? date : new Date(date));
      if (Number.isNaN(source.getTime())) source = new Date();
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit',
        hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'
      }).formatToParts(source);
      const part = name => parts.find(p => p.type === name)?.value || '00';
      return part('year')+'-'+part('month')+'-'+part('day')+' '+part('hour')+':'+part('minute')+':'+part('second');
    };
  }
  if (typeof root.todayBrazilYmd !== 'function') root.todayBrazilYmd = function () { return root.nowBrazilSql().slice(0,10); };
})(typeof window !== 'undefined' ? window : globalThis);

/* =============================================
   SOU + BLU – UI Utilities
   ============================================= */

const _TOAST_ICONS = {
  success: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>',
  error: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>',
  danger: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>',
  warning: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
  info: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>',
};

function showToast(msg, type = 'info', dur = 3500) {
  let c = document.getElementById('toastContainer');
  if (!c) {
    c = document.createElement('div');
    c.id = 'toastContainer';
    c.className = 'toast-container';
    c.setAttribute('aria-live', 'polite');
    c.setAttribute('aria-atomic', 'false');
    document.body.appendChild(c);
  }
  while (c.children.length >= 5) {
    c.firstElementChild.remove();
  }
  const safeType = _TOAST_ICONS[type] ? type : 'info';
  const durationMs = Math.max(800, Number(dur) || 3500);
  const t = document.createElement('div');
  t.className = `toast toast-${safeType}`;
  t.setAttribute('role', safeType === 'error' || safeType === 'danger' ? 'alert' : 'status');
  t.innerHTML = `
    <span class="toast__icon" aria-hidden="true">${_TOAST_ICONS[safeType]}</span>
    <div class="toast__body"></div>
    <button type="button" class="toast__close" aria-label="Fechar">×</button>
    <span class="toast__progress" style="animation-duration:${durationMs}ms;"></span>
  `;
  t.querySelector('.toast__body').textContent = String(msg ?? '');
  c.appendChild(t);

  let closed = false;
  let timerId = null;
  let remaining = durationMs;
  let startedAt = Date.now();

  const dismiss = () => {
    if (closed) return;
    closed = true;
    clearTimeout(timerId);
    t.classList.add('is-leaving');
    setTimeout(() => t.remove(), 260);
  };
  const schedule = (ms) => {
    clearTimeout(timerId);
    startedAt = Date.now();
    timerId = setTimeout(dismiss, Math.max(120, ms));
  };
  t.querySelector('.toast__close').addEventListener('click', dismiss);
  t.addEventListener('mouseenter', () => {
    clearTimeout(timerId);
    remaining = Math.max(200, remaining - (Date.now() - startedAt));
  });
  t.addEventListener('mouseleave', () => {
    if (!closed) schedule(remaining);
  });
  schedule(durationMs);
  return t;
}
window.showToast = showToast;

function openModal(id) {
  if (id === 'trainingModal' || id === 'muralModal' || id === 'trainingTakeModal') {
    if (window.Trainings && typeof window.Trainings.ensureModals === 'function') {
      window.Trainings.ensureModals();
    }
  }
  const el = typeof id === 'string' ? document.getElementById(id) : id;
  if (!el) return;
  el.classList.add('open');
  el.style.display = 'flex';
  el.style.opacity = '1';
  el.style.visibility = 'visible';
  el.style.zIndex = el.classList.contains('modal-stack-front') ? '13000' : '10050';
  el.style.pointerEvents = 'auto';

  const innerModal = el.querySelector('.modal');
  if (innerModal) {
    innerModal.style.display = 'block';
    innerModal.style.pointerEvents = 'auto';
    if (!innerModal.getAttribute('role')) innerModal.setAttribute('role', 'dialog');
    innerModal.setAttribute('aria-modal', 'true');
    requestAnimationFrame(() => {
      try {
        const focusEl = innerModal.querySelector('input:not([type="hidden"]):not([disabled]), textarea:not([disabled]), select:not([disabled]), button:not([disabled]), [tabindex]:not([tabindex="-1"])');
        if (focusEl && typeof focusEl.focus === 'function') focusEl.focus({ preventScroll: true });
      } catch (_) { /* noop */ }
    });
  }

  document.documentElement.classList.add('modal-open');
  document.body.classList.add('modal-open');
}
function _resetOverlayInline(el) {
  if (!el || !el.style) return;
  el.style.display = '';
  el.style.opacity = '';
  el.style.visibility = '';
  el.style.pointerEvents = '';
  el.style.zIndex = '';
}
function closeModal(idOrEl) {
  const el = typeof idOrEl === 'string' ? document.getElementById(idOrEl) : idOrEl;
  const resolvedId = el?.id || (typeof idOrEl === 'string' ? idOrEl : '');
  if (el) {
    el.classList.remove('open');
    _resetOverlayInline(el);
    if (typeof el._onClose === 'function') {
      const cb = el._onClose;
      el._onClose = null;
      try { cb(el); } catch (_) { /* noop */ }
    }
  }
  // Fecha proposta: libera trava que impedia abrir outra sem F5
  if (resolvedId === 'manageProposalModal' || resolvedId === 'employeeProposalModal') {
    try {
      if (window.Proposals) {
        window.Proposals._openModalBusy = false;
        window.Proposals._modalLoadToken = (window.Proposals._modalLoadToken || 0) + 1;
      }
    } catch (_) { /* noop */ }
    try { if (typeof hideLoading === 'function') hideLoading(); } catch (_) { /* noop */ }
  }
  if (!document.querySelector('.modal-overlay.open')) {
    document.documentElement.classList.remove('modal-open');
    document.body.classList.remove('modal-open');
  }
}

function showModal(opts = {}) {
  const id = String(opts.id || 'jurisDynamicModal');
  let overlay = document.getElementById(id);
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.id = id;
    overlay.className = 'modal-overlay';
    overlay.innerHTML = `
      <div class="modal">
        <div class="modal-header">
          <h3 class="jr-modal-title"></h3>
          <button type="button" class="modal-close" aria-label="Fechar"></button>
        </div>
        <div class="modal-body"></div>
        <div class="modal-footer"></div>
      </div>
    `;
    document.body.appendChild(overlay);
  }
  overlay.classList.toggle('modal-stack-front', !!opts.stackFront);
  overlay.dataset.closeOnBackdrop = opts.closeOnBackdrop === false ? '0' : '1';
  overlay._onClose = typeof opts.onClose === 'function' ? opts.onClose : null;

  const dialog = overlay.querySelector('.modal');
  if (dialog) {
    dialog.classList.remove('modal--sm', 'modal--lg', 'modal--xl');
    if (opts.size === 'sm' || opts.size === 'lg' || opts.size === 'xl') {
      dialog.classList.add(`modal--${opts.size}`);
    }
    dialog.style.maxWidth = opts.maxWidth ? String(opts.maxWidth) : '';
  }

  const titleEl = overlay.querySelector('.modal-header h3');
  if (titleEl) titleEl.textContent = String(opts.title || '');

  const bodyEl = overlay.querySelector('.modal-body');
  if (bodyEl) {
    bodyEl.innerHTML = '';
    if (opts.body instanceof Node) bodyEl.appendChild(opts.body);
    else if (opts.body != null) bodyEl.innerHTML = String(opts.body);
  }

  const footerEl = overlay.querySelector('.modal-footer');
  if (footerEl) {
    footerEl.innerHTML = '';
    if (opts.footer instanceof Node) {
      footerEl.style.display = '';
      footerEl.appendChild(opts.footer);
    } else if (opts.footer) {
      footerEl.style.display = '';
      footerEl.innerHTML = String(opts.footer);
    } else {
      footerEl.style.display = 'none';
    }
  }

  openModal(id);
  return overlay;
}

function confirmModal(opts = {}) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (val) => {
      if (settled) return;
      settled = true;
      resolve(val);
    };
    const bodyEl = document.createElement('p');
    bodyEl.style.margin = '0';
    bodyEl.style.lineHeight = '1.55';
    bodyEl.textContent = String(opts.message || 'Deseja confirmar esta ação?');

    const footerEl = document.createElement('div');
    footerEl.style.display = 'flex';
    footerEl.style.gap = '10px';

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'btn btn-outline';
    cancelBtn.textContent = String(opts.cancelText || 'Cancelar');

    const okBtn = document.createElement('button');
    okBtn.type = 'button';
    okBtn.className = opts.danger ? 'btn btn-danger' : 'btn btn-primary';
    okBtn.textContent = String(opts.confirmText || 'Confirmar');

    cancelBtn.addEventListener('click', () => {
      finish(false);
      closeModal('jurisConfirmModal');
    });
    okBtn.addEventListener('click', () => {
      finish(true);
      closeModal('jurisConfirmModal');
    });
    footerEl.appendChild(cancelBtn);
    footerEl.appendChild(okBtn);

    showModal({
      id: 'jurisConfirmModal',
      title: String(opts.title || 'Confirmação'),
      body: bodyEl,
      footer: footerEl,
      size: 'sm',
      stackFront: true,
      onClose: () => finish(false),
    });
  });
}

/** Fecha overlays/loaders fantasma que bloqueiam cliques no painel. */
function unlockUiOverlays() {
  try { clearTimeout(window.__soubluLoaderTimer); } catch (_) { /* noop */ }
  document.querySelectorAll('.modal-overlay').forEach((el) => {
    closeModal(el);
  });
  document.documentElement.classList.remove('modal-open');
  document.body.classList.remove('modal-open');
  try { document.body.style.overflow = ''; document.documentElement.style.overflow = ''; } catch (_) { /* noop */ }
  document.querySelectorAll('.modal-backdrop').forEach((el) => el.remove());
  const finDrawer = document.getElementById('finPropDrawerOverlay');
  if (finDrawer) finDrawer.classList.remove('open');
  document.querySelectorAll('.loader-overlay, #globalLoader').forEach((el) => {
    el.classList.add('is-hidden');
    el.style.display = 'none';
    el.style.pointerEvents = 'none';
  });
  document.querySelectorAll('.nav-overlay').forEach((el) => {
    el.setAttribute('aria-hidden', 'true');
  });
  document.body.classList.remove('nav-open');
  document.getElementById('sidebar')?.classList.remove('open');
  // Escape cancela carga de proposta em andamento (evita modal “aparecer depois”)
  try {
    if (window.Proposals) {
      window.Proposals._openModalBusy = false;
      window.Proposals._modalLoadToken = (window.Proposals._modalLoadToken || 0) + 1;
    }
  } catch (_) { /* noop */ }
}
window.openModal = openModal;
window.closeModal = closeModal;
window.showModal = showModal;
window.confirmModal = confirmModal;
window.unlockUiOverlays = unlockUiOverlays;

/** Normaliza texto para busca: minúsculas + sem acento (JOÃO ≡ joao ≡ João). */
function foldSearchText(s) {
  try {
    return String(s || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLocaleLowerCase('pt-BR')
      .replace(/\s+/g, ' ')
      .trim();
  } catch (_) {
    return String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
  }
}

/**
 * Busca flexível: ignora maiúsculas/minúsculas e acentos;
 * frase completa OU todas as palavras (ex.: "silva joao" acha "João da Silva").
 */
function textMatchesSearch(haystack, query) {
  const q = foldSearchText(query);
  if (!q) return true;
  const hay = foldSearchText(haystack);
  if (hay.includes(q)) return true;
  const tokens = q.split(' ').filter((t) => t.length >= 2);
  if (tokens.length >= 2) return tokens.every((t) => hay.includes(t));
  return false;
}
window.foldSearchText = foldSearchText;
window.textMatchesSearch = textMatchesSearch;
document.addEventListener('click', (e) => {
  if (e.target.classList?.contains('modal-overlay') && e.target.dataset.closeOnBackdrop !== '0') {
    closeModal(e.target);
    return;
  }
  const closeBtn = e.target.closest?.('.modal-close');
  if (closeBtn && !closeBtn.getAttribute('onclick')) {
    const ov = closeBtn.closest('.modal-overlay');
    if (ov) closeModal(ov);
  }
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  const openModals = Array.from(document.querySelectorAll('.modal-overlay.open'));
  if (openModals.length) {
    closeModal(openModals[openModals.length - 1]);
  } else {
    unlockUiOverlays();
  }
});
// Garante que a página nunca fica com overlay invisível engolindo cliques
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', unlockUiOverlays, { once: true });
} else {
  unlockUiOverlays();
}
/**
 * Parceiros e equipe (admin_id = parceiro): saldo em R$.
 * Colaboradores SOU+BLU internos: pontos.
 */
window._PARTNER_ROOT_USER_IDS = window._PARTNER_ROOT_USER_IDS || new Set();
window._PARTNER_NETWORK_USER_IDS = window._PARTNER_NETWORK_USER_IDS || new Set();

async function refreshPartnerRootIdsCache() {
  const rootIds = new Set();
  const networkIds = new Set();
  if (typeof DB !== 'undefined') {
    try {
      const partners = await DB.getPartners();
      (partners || []).forEach((p) => {
        if (p.user_id) rootIds.add(String(p.user_id));
      });
    } catch (_) { /* noop */ }
    try {
      const users = await DB.getAllUsers();
      (users || []).forEach((u) => {
        const role = String(u.role || '').toLowerCase();
        if (role === 'parceiro' && u.id) rootIds.add(String(u.id));
      });
      (users || []).forEach((u) => {
        if (!u?.id) return;
        const uid = String(u.id);
        if (rootIds.has(uid)) {
          networkIds.add(uid);
          return;
        }
        const aid = u.admin_id ? String(u.admin_id) : '';
        if (aid && rootIds.has(aid)) networkIds.add(uid);
      });
    } catch (_) { /* noop */ }
  }
  window._PARTNER_ROOT_USER_IDS = rootIds;
  window._PARTNER_NETWORK_USER_IDS = networkIds;
  return rootIds;
}

function isUserInPartnerNetworkSync(u) {
  if (!u) return false;
  if (String(u.role || '').toLowerCase() === 'parceiro') return true;
  /* partner_root_id gravado = carteira R$ mesmo antes do cache de parceiros carregar */
  if (u.partner_root_id) return true;
  const net = window._PARTNER_NETWORK_USER_IDS;
  if (net && net.has(String(u.id))) return true;
  const roots = window._PARTNER_ROOT_USER_IDS;
  if (roots && u.admin_id && roots.has(String(u.admin_id))) return true;
  if (roots && u.partner_root_id && roots.has(String(u.partner_root_id))) return true;
  return false;
}

/** Colaboradores SOU+BLU (sem vínculo com rede parceira). */
function isSouBluInternalUser(u) {
  return !!u && !isUserInPartnerNetworkSync(u);
}

function filterSouBluInternalUsers(list) {
  return (list || []).filter(isSouBluInternalUser);
}

/** Pontos BLU: só equipe interna; parceiro usa R$ na aba Parceiros. */
function canSouBluManagePoints(u) {
  return isSouBluInternalUser(u);
}

function userUsesMoneyWallet(u) {
  /* Conta corrente em R$ (cc_money_active) — saque em reais, fora da regra de faixa/dia 20–30. */
  if (u && typeof DB !== 'undefined' && typeof DB.isCcMoneyActive === 'function' && DB.isCcMoneyActive(u)) {
    return true;
  }
  return isUserInPartnerNetworkSync(u);
}

function formatCurrency(n, user) {
  if (user && typeof user === 'object') {
    return userUsesMoneyWallet(user) ? formatMoney(n) : Number(n || 0).toLocaleString('pt-BR') + ' pts';
  }
  return Number(n || 0).toLocaleString('pt-BR') + ' pts';
}

function formatMoney(n) {
  const v = Number(n || 0);
  return 'R$ ' + v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function parseMoneyAmount(val) {
  const s = String(val ?? '').trim().replace(/\s/g, '');
  if (!s) return 0;
  const normalized = s.includes(',') && !s.includes('.')
    ? s.replace(/\./g, '').replace(',', '.')
    : s.replace(/,(?=\d{1,2}$)/, '.');
  const n = parseFloat(normalized);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.round(n * 100) / 100;
}

/** Valor monetário com sinal (saldo pode ser negativo após estorno/débito). */
function parseSignedAmount(val) {
  const s = String(val ?? '').trim().replace(/\s/g, '');
  if (!s) return NaN;
  const normalized = s.includes(',') && !s.includes('.')
    ? s.replace(/\./g, '').replace(',', '.')
    : s.replace(/,(?=\d{1,2}$)/, '.');
  const n = parseFloat(normalized);
  if (!Number.isFinite(n)) return NaN;
  return Math.round(n * 100) / 100;
}

/** Valor numérico de uma transação (MySQL pode vir string ou campo ausente). */
function txAmount(t) {
  const raw = t?.amount ?? t?.value ?? t?.points ?? 0;
  if (typeof parseMoneyAmount === 'function') {
    const p = parseMoneyAmount(raw);
    if (p > 0 || raw === 0 || raw === '0') return p;
  }
  const n = Number(raw);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
}

function txIsCredit(t) {
  const ty = String(t?.type || '').toLowerCase();
  return ty === 'credit' || ty === 'credito' || ty === 'crédito';
}

function _parseWalletField(raw) {
  if (raw == null || raw === '') return null;
  const n = typeof parseSignedAmount === 'function' ? parseSignedAmount(raw) : Number(raw);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
}

/** Saldo unificado — `points` e/ou `balance` (import MySQL pode preencher só um). */
function userPts(u) {
  if (!u) return 0;
  const pts = _parseWalletField(u.points);
  const bal = _parseWalletField(u.balance);
  let v = 0;
  if (typeof userUsesMoneyWallet === 'function' && userUsesMoneyWallet(u)) {
    if (pts != null && bal != null) v = Math.min(pts, bal);
    else v = pts != null ? pts : (bal != null ? bal : 0);
  } else if (pts != null) {
    v = pts;
  } else if (bal != null) {
    v = bal;
  }
  // Nunca exibir / somar saldo negativo (advertências antigas ou desync).
  return Number.isFinite(v) ? Math.max(0, v) : 0;
}

function _siteBaseUrl() {
  const cfg = window.SOUBLU_CONFIG || {};
  let base = String(cfg.SITE_URL || '').replace(/\/+$/, '');
  if (!base) {
    try {
      const p = String(window.location.pathname || '').replace(/\\/g, '/');
      const root = /\/pages\//i.test(p)
        ? new URL('../', window.location.href).href
        : window.location.href;
      base = new URL('.', root).href.replace(/\/$/, '');
    } catch (_) {
      base = String(window.location.origin || '').replace(/\/+$/, '');
    }
  }
  return base;
}

function _escAttr(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#39;').replace(/</g, '&lt;');
}

/** Normaliza URL de foto/arquivo (Supabase, uploads local, base64). */
function _photoPathFromServeUrl(url) {
  try {
    const u = new URL(String(url || ''), _siteBaseUrl() + '/');
    if (!/\/api\/file\.php$/i.test(u.pathname)) return '';
    return decodeURIComponent(u.searchParams.get('path') || '').replace(/^\/+/, '');
  } catch (_) {
    return '';
  }
}

/** Supabase Storage saiu do ar no cutover Locaweb: sem fallback remoto (fotos ficam em /uploads). */
function _supabasePublicFromPath(path) {
  return '';
}

/** Cache de fotos que já falharam nesta sessão (evita 404 repetido no console). */
function _markBrokenPhoto(url) {
  const u = String(url || '').trim();
  if (!u) return;
  try {
    const key = 'soublu_broken_photos';
    const arr = JSON.parse(sessionStorage.getItem(key) || '[]');
    if (!arr.includes(u)) {
      arr.push(u);
      if (arr.length > 300) arr.splice(0, arr.length - 300);
      sessionStorage.setItem(key, JSON.stringify(arr));
    }
  } catch (_) { /* noop */ }
}

function _isBrokenPhoto(url) {
  const u = String(url || '').trim();
  if (!u) return true;
  try {
    const arr = JSON.parse(sessionStorage.getItem('soublu_broken_photos') || '[]');
    return arr.includes(u);
  } catch (_) {
    return false;
  }
}

/**
 * __soubluAvatarErr — fallback: file.php → Supabase público → iniciais.
 * Evita 404 em loop e mostra avatar com letras quando a foto não existe.
 */
window.__soubluAvatarErr = function soubluAvatarErr(img) {
  if (!img) return;
  const alt = String(img.dataset.altSrc || '').trim();
  if (alt && !img.dataset.altTried) {
    img.dataset.altTried = '1';
    img.src = alt;
    return;
  }
  _markBrokenPhoto(img.src);
  if (alt) _markBrokenPhoto(alt);
  const name = img.dataset.avatarName || '';
  const size = (img.className.match(/\bavatar-\S+/) || [])[0] || '';
  img.outerHTML = `<div class="avatar ${size}" style="background:${avatarColor(name)}">${getInitials(name)}</div>`;
};

function resolvePhotoUrl(photo) {
  const raw = String(photo || '').trim();
  if (!raw) return '';
  if (/^data:/i.test(raw)) return raw;
  const base = _siteBaseUrl();
  const toFilePhp = (path) => {
    const p = String(path || '').trim().replace(/^\/+/, '').replace(/^uploads\//i, '');
    if (!p) return '';
    return `${base}/api/file.php?path=${encodeURIComponent(p)}`;
  };
  if (/^(?:\/)?api\/(?:file|attachment-proxy)\.php/i.test(raw) || /(?:file|attachment-proxy)\.php/i.test(raw)) {
    try {
      const u = new URL(raw, base + '/');
      const p = u.searchParams.get('path');
      if (p) {
        const resolved = toFilePhp(decodeURIComponent(p));
        return _isBrokenPhoto(resolved) ? '' : resolved;
      }
    } catch (_) { /* segue */ }
    const abs = /^https?:\/\//i.test(raw) ? raw : `${base}${raw.startsWith('/') ? raw : '/' + raw}`;
    return _isBrokenPhoto(abs) ? '' : abs;
  }
  if (/^https?:\/\//i.test(raw)) {
    /* Bucket público Supabase: carrega direto no browser (não passa pelo proxy file.php). */
    if (/supabase\.co\/storage\/v1\/object\/public\//i.test(raw)) {
      return _isBrokenPhoto(raw) ? '' : raw;
    }
    if (/supabase\.co\/storage/i.test(raw)) {
      const m = raw.match(/\/storage\/v1\/object\/(?:public|sign|authenticated)\/([^/?#]+)\/([^?#]+)/i);
      if (m) {
        const resolved = toFilePhp(m[1] + '/' + m[2]);
        return _isBrokenPhoto(resolved) ? '' : resolved;
      }
    }
    const up = raw.match(/\/uploads\/([^?#]+)/i);
    if (up) {
      const resolved = toFilePhp(up[1]);
      return _isBrokenPhoto(resolved) ? '' : resolved;
    }
    return _isBrokenPhoto(raw) ? '' : raw;
  }
  const rel = raw.replace(/^\.\//, '').replace(/^\//, '');
  if (/^uploads\//i.test(rel)) {
    const resolved = toFilePhp(rel.replace(/^uploads\//i, ''));
    return _isBrokenPhoto(resolved) ? '' : resolved;
  }
  const storageBuckets = 'profile-photos|product-images|partner-docs|ticket-docs|sonhos|mural|misc|proposal-attachments|finance-docs|tim-docs|contestacao-docs|whatsapp-media';
  if (new RegExp(`^(${storageBuckets})/`, 'i').test(rel)) {
    const resolved = toFilePhp(rel);
    return _isBrokenPhoto(resolved) ? '' : resolved;
  }
  /* Foto de perfil salva só com nome do arquivo / userId/img_… */
  if (/^[a-zA-Z0-9_-]+\/[^/]+\.(jpe?g|png|gif|webp)$/i.test(rel)) {
    const resolved = toFilePhp(`profile-photos/${rel}`);
    return _isBrokenPhoto(resolved) ? '' : resolved;
  }
  if (typeof window.soubluAsset === 'function') return window.soubluAsset(rel);
  return _isBrokenPhoto(raw) ? '' : raw;
}
window.resolvePhotoUrl = resolvePhotoUrl;
window.resolveFileUrl = resolvePhotoUrl;

async function verifyFileServeUrl(serveUrl) {
  const u = String(serveUrl || '').trim();
  if (!u || !/file\.php/i.test(u)) return '';
  try {
    const checkUrl = u + (u.includes('?') ? '&' : '?') + 'check=1';
    const res = await fetch(checkUrl, { cache: 'no-store', credentials: 'same-origin' });
    const j = await res.json().catch(() => ({}));
    if (j && j.ok && j.serve_url) return j.serve_url;
  } catch (_) { /* noop */ }
  return '';
}

/* ── Visualizador de documentos na própria página (sem abrir nova aba) ── */
function _docViewerIsDocUrl(href) {
  const h = String(href || '');
  if (!h || /^(javascript|mailto|tel):/i.test(h)) return false;
  return /\/api\/file\.php|supabase\.co\/storage|\/uploads\/|\.(pdf|png|jpe?g|gif|webp)(?:[?#]|$)|^blob:|^data:(?:application\/pdf|image\/)/i.test(h);
}

function _docViewerIsImage(url, name) {
  const s = String(name || '') + ' ' + String(url || '').split('#')[0];
  return /\.(png|jpe?g|gif|webp|bmp|svg)(?:[?&\s%]|$)/i.test(s) || /^data:image\//i.test(String(url || ''));
}

function closeDocViewer() {
  const ov = document.getElementById('globalDocViewer');
  if (!ov) return;
  ov.style.display = 'none';
  const body = ov.querySelector('[data-docviewer-body]');
  if (body) body.innerHTML = '';
  document.documentElement.style.overflow = ov.dataset.prevOverflow || '';
}

/* www.soumaisblu.com.br x soumaisblu.com.br: o iframe só carrega na MESMA origem (X-Frame-Options SAMEORIGIN). */
function _docViewerSameOrigin(url) {
  try {
    const u = new URL(url, location.href);
    const strip = (h) => h.replace(/^www\./i, '');
    if (u.origin !== location.origin && strip(u.hostname) === strip(location.hostname)) {
      return location.origin + u.pathname + u.search + u.hash;
    }
    return u.href;
  } catch (_) {
    return url;
  }
}

function openDocViewer(url, name) {
  const src = _docViewerSameOrigin(String(url || '').trim());
  if (!src) return;
  let ov = document.getElementById('globalDocViewer');
  if (!ov) {
    ov = document.createElement('div');
    ov.id = 'globalDocViewer';
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    ov.style.cssText = 'position:fixed;inset:0;z-index:2147483000;background:rgba(0,0,0,.72);display:none;align-items:center;justify-content:center;padding:16px;';
    ov.innerHTML =
      '<div style="background:var(--color-surface,#fff);color:var(--color-text,#111);width:min(1100px,100%);height:min(92vh,100%);border-radius:12px;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 20px 60px rgba(0,0,0,.4);">' +
        '<div style="display:flex;align-items:center;gap:8px;padding:10px 14px;border-bottom:1px solid var(--color-border,#ddd);">' +
          '<strong data-docviewer-title style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:15px;">Documento</strong>' +
          '<a data-docviewer-ext href="#" target="_blank" rel="noopener noreferrer" data-no-viewer class="btn btn-outline btn-sm" style="text-decoration:none;width:auto;flex:0 0 auto;margin:0;">Nova aba</a>' +
          '<button type="button" data-docviewer-close class="btn btn-primary btn-sm" style="width:auto;flex:0 0 auto;margin:0;">Fechar ✕</button>' +
        '</div>' +
        '<div data-docviewer-body style="flex:1;min-height:0;background:#525659;display:flex;align-items:center;justify-content:center;overflow:auto;"></div>' +
      '</div>';
    document.body.appendChild(ov);
    ov.addEventListener('click', (ev) => { if (ev.target === ov) closeDocViewer(); });
    ov.querySelector('[data-docviewer-close]').addEventListener('click', closeDocViewer);
    document.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape' && ov.style.display !== 'none') { ev.stopPropagation(); closeDocViewer(); }
    }, true);
  }
  const title = String(name || '').trim() || decodeURIComponent((src.split('?')[0].split('/').pop() || 'Documento'));
  ov.querySelector('[data-docviewer-title]').textContent = title;
  ov.querySelector('[data-docviewer-ext]').href = src;
  const body = ov.querySelector('[data-docviewer-body]');
  body.innerHTML = '';
  if (_docViewerIsImage(src, name)) {
    const img = document.createElement('img');
    img.src = src;
    img.alt = title;
    img.style.cssText = 'max-width:100%;max-height:100%;object-fit:contain;display:block;';
    body.appendChild(img);
  } else {
    const fr = document.createElement('iframe');
    fr.src = src;
    fr.title = title;
    fr.style.cssText = 'width:100%;height:100%;border:0;background:#fff;';
    body.appendChild(fr);
  }
  if (ov.style.display === 'none' || !ov.style.display) ov.dataset.prevOverflow = document.documentElement.style.overflow || '';
  document.documentElement.style.overflow = 'hidden';
  ov.style.display = 'flex';
}
window.openDocViewer = openDocViewer;
window.closeDocViewer = closeDocViewer;

/* Links de anexo com target=_blank (PDF, imagem, file.php, /uploads) abrem no visualizador.
   Ctrl/Shift/clique do meio continuam abrindo nova aba. */
document.addEventListener('click', (ev) => {
  if (ev.defaultPrevented || ev.button !== 0 || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey) return;
  const a = ev.target && ev.target.closest ? ev.target.closest('a[href]') : null;
  if (!a || a.hasAttribute('download') || a.hasAttribute('data-no-viewer')) return;
  if (String(a.getAttribute('target') || '').toLowerCase() !== '_blank') return;
  if (/openAttachmentUrl/.test(a.getAttribute('onclick') || '')) return;
  if (!_docViewerIsDocUrl(a.href)) return;
  ev.preventDefault();
  ev.stopPropagation();
  openDocViewer(a.href, (a.getAttribute('title') || a.textContent || '').trim().replace(/^[^\w\u00C0-\u017F]+/, ''));
}, true);

async function openAttachmentUrl(rawUrl) {
  let url = typeof resolvePhotoUrl === 'function' ? resolvePhotoUrl(rawUrl) : String(rawUrl || '').trim();
  if (!url) {
    showToast('Anexo indisponível.', 'warning');
    return;
  }
  if (/file\.php/i.test(url)) {
    const verified = await verifyFileServeUrl(url);
    if (verified) {
      url = verified;
    } else {
      try {
        const checkUrl = url + (url.includes('?') ? '&' : '?') + 'check=1';
        const res = await fetch(checkUrl, { cache: 'no-store', credentials: 'same-origin' });
        const j = await res.json().catch(() => ({}));
        if (!j || !j.ok) {
          showToast('Arquivo não encontrado no servidor. Envie o documento novamente.', 'warning');
          return;
        }
        if (j.serve_url) url = j.serve_url;
      } catch (_) {
        showToast('Não foi possível abrir o anexo.', 'warning');
        return;
      }
    }
  } else if (/supabase\.co\/storage/i.test(url)) {
    url = `${_siteBaseUrl()}/api/file.php?fetch_url=${encodeURIComponent(url)}`;
  }
  openDocViewer(url);
}
window.openAttachmentUrl = openAttachmentUrl;
window.verifyFileServeUrl = verifyFileServeUrl;

function partnerAttachmentLinkHtml(url, label = 'Ver anexo') {
  const resolved = typeof resolvePhotoUrl === 'function' ? resolvePhotoUrl(url) : String(url || '').trim();
  if (!resolved) return '';
  const safe = _escAttr(resolved);
  return `<a href="${safe}" target="_blank" rel="noopener noreferrer" `
    + `onclick="event.stopPropagation(); openAttachmentUrl(this.getAttribute('href')); return false;">${_escAttr(label)}</a>`;
}
window.partnerAttachmentLinkHtml = partnerAttachmentLinkHtml;

/** Avatar com fallback para iniciais quando a URL da foto falha. */
function profileAvatarHtml(name, photo, extraClass, onClickAttr) {
  const cls = `profile-avatar${extraClass ? ' ' + extraClass : ''}`;
  const click = onClickAttr ? ` onclick="${onClickAttr}"` : '';
  const src = typeof resolvePhotoUrl === 'function' ? resolvePhotoUrl(photo) : String(photo || '').trim();
  if (src) {
    const safe = String(src).replace(/"/g, '&quot;');
    const ini = getInitials(name);
    const bg = avatarColor(name);
    return `<img src="${safe}" class="${cls}" style="object-fit:cover;cursor:pointer;"${click} onerror="this.outerHTML='<div class=\\'${cls}\\' style=\\'background:${bg};cursor:pointer;\\'>${ini}</div>'">`;
  }
  return `<div class="${cls}" style="background:${avatarColor(name)};cursor:pointer;"${click}>${getInitials(name)}</div>`;
}
window.profileAvatarHtml = profileAvatarHtml;

/** Sidebar avatar — resolve URL e volta para iniciais se a imagem não carregar. */
function applySidebarAvatar(el, name, photo) {
  if (!el) return;
  const src = typeof resolvePhotoUrl === 'function' ? resolvePhotoUrl(photo) : String(photo || '').trim();
  el.style.backgroundImage = '';
  el.style.backgroundSize = '';
  el.style.backgroundPosition = '';
  if (!src) {
    el.style.background = avatarColor(name);
    el.textContent = getInitials(name);
    return;
  }
  el.textContent = '';
  const probe = new Image();
  probe.onload = () => {
    el.style.background = 'transparent';
    el.style.backgroundImage = `url(${src})`;
    el.style.backgroundSize = 'cover';
    el.style.backgroundPosition = 'center';
  };
  probe.onerror = () => {
    el.style.backgroundImage = '';
    el.style.background = avatarColor(name);
    el.textContent = getInitials(name);
};
  probe.src = src;
}
window.applySidebarAvatar = applySidebarAvatar;

function userWalletBalance(u) { return userPts(u); }

window.txAmount = txAmount;
window.txIsCredit = txIsCredit;

const PROFILE_SACAR_ROLES = [
  'vendedor', 'employee', 'backoffice', 'supervisor', 'parceiro',
  'desenvolvedor', 'master', 'fundador', 'gerente', 'gerencia', 'admin',
  'financeiro', 'financial', 'rh', 'operacional', 'sup_backoffice',
  'juridico', 'diretoria', 'ouvidoria',
];

/** Na rede parceira, só estes cargos solicitam saque PIX (saldo individual). */
const PARTNER_TEAM_SACAR_ROLES = ['vendedor', 'backoffice', 'operacional', 'sup_backoffice'];

function _parsePartnerJsonField(raw) {
  if (typeof PartnerPerms !== 'undefined' && typeof PartnerPerms._parseJsonField === 'function') {
    return PartnerPerms._parseJsonField(raw);
  }
  if (!raw) return {};
  if (typeof raw === 'object') return raw;
  if (typeof raw === 'string') {
    try { return JSON.parse(raw) || {}; } catch { return {}; }
  }
  return {};
}

/** Saque PIX sem biometria facial (desativado em produção). */
function withdrawalSkipsFacialVerification(user) {
  void user;
  return true;
}

async function userCanSacarPix(user) {
  const u = user || (typeof currentUser !== 'undefined' ? currentUser : null);
  if (!u?.id || u.active === false) return false;
  if (!PROFILE_SACAR_ROLES.includes(u.role)) return false;

  if (typeof PartnerPerms === 'undefined' || typeof DB === 'undefined') return true;

  /** Gestor parceiro (role parceiro): respeita módulo sacar_pix do cadastro. */
  if (u.role === 'parceiro') {
    let perms = typeof window !== 'undefined' ? window._PARTNER_PERMS : null;
    if (!perms) {
      const prt = await DB.getPartnerByUserId(u.id).catch(() => null);
      perms = prt?.permissions;
    }
    return PartnerPerms.can(perms, 'sacar_pix');
  }

  let partnerRootId = null;
  try {
    partnerRootId = await DB.getPartnerRootForUser(u.id);
  } catch (_) { /* noop */ }

  if (partnerRootId) {
    const r = String(u.role || '').toLowerCase();
    if (!PARTNER_TEAM_SACAR_ROLES.includes(r)) return false;
    let prt = await DB.getPartnerByUserId(partnerRootId).catch(() => null);
    if (prt && typeof PartnerPerms.ensureTeamSacarForFundedMember === 'function') {
      prt = await PartnerPerms.ensureTeamSacarForFundedMember(u, prt);
    }
    const meta = _parsePartnerJsonField(prt?.meta);
    let perms = typeof window !== 'undefined' ? window._PARTNER_PERMS : null;
    if (!perms || (window.PARTNER_ROOT_ID && String(window.PARTNER_ROOT_ID) !== String(partnerRootId))) {
      perms = prt?.permissions;
    }
    if (typeof PartnerPerms !== 'undefined') {
      return PartnerPerms.canForStaff(perms, u.role, 'sacar_pix', meta);
    }
    return false;
  }

  return true;
}

async function isUserInPartnerOrg(user) {
  const u = user || (typeof currentUser !== 'undefined' ? currentUser : null);
  if (!u) return false;
  if (u.role === 'parceiro') return true;
  if (!u.admin_id) return false;
  try {
    const sup = await DB.getUser(u.admin_id);
    return sup?.role === 'parceiro';
  } catch (_) {
    return false;
  }
}

/** Ícones SVG padronizados da sidebar (18px, stroke branco via currentColor). */
const _NAV_ICON_PATHS = {
  book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path>',
  bank: '<line x1="3" y1="22" x2="21" y2="22"></line><line x1="6" y1="18" x2="6" y2="11"></line><line x1="10" y1="18" x2="10" y2="11"></line><line x1="14" y1="18" x2="14" y2="11"></line><line x1="18" y1="18" x2="18" y2="11"></line><polygon points="12 2 20 7 4 7"></polygon>',
  wallet: '<rect x="1" y="4" width="22" height="16" rx="2" ry="2"></rect><line x1="1" y1="10" x2="23" y2="10"></line>',
  building: '<rect x="4" y="2" width="16" height="20" rx="2" ry="2"></rect><path d="M9 22v-4h6v4"></path><line x1="8" y1="6" x2="8" y2="6"></line><line x1="12" y1="6" x2="12" y2="6"></line><line x1="16" y1="6" x2="16" y2="6"></line><line x1="8" y1="10" x2="8" y2="10"></line><line x1="12" y1="10" x2="12" y2="10"></line><line x1="16" y1="10" x2="16" y2="10"></line><line x1="8" y1="14" x2="8" y2="14"></line><line x1="12" y1="14" x2="12" y2="14"></line><line x1="16" y1="14" x2="16" y2="14"></line>',
  cart: '<circle cx="9" cy="21" r="1"></circle><circle cx="20" cy="21" r="1"></circle><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path>',
  grid: '<rect x="3" y="3" width="7" height="7"></rect><rect x="14" y="3" width="7" height="7"></rect><rect x="14" y="14" width="7" height="7"></rect><rect x="3" y="14" width="7" height="7"></rect>',
  package: '<line x1="16.5" y1="9.4" x2="7.5" y2="4.21"></line><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path><polyline points="3.27 6.96 12 12.01 20.73 6.96"></polyline><line x1="12" y1="22.08" x2="12" y2="12"></line>',
  receipt: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line>',
  scale: '<path d="M12 3v18"></path><path d="M5 7h14"></path><path d="M5 7l-3 7h6L5 7z"></path><path d="M19 7l-3 7h6l-3-7z"></path>',
  send: '<line x1="22" y1="2" x2="11" y2="13"></line><polygon points="22 2 15 22 11 13 2 9 22 2"></polygon>',
  list: '<line x1="8" y1="6" x2="21" y2="6"></line><line x1="8" y1="12" x2="21" y2="12"></line><line x1="8" y1="18" x2="21" y2="18"></line><line x1="3" y1="6" x2="3.01" y2="6"></line><line x1="3" y1="12" x2="3.01" y2="12"></line><line x1="3" y1="18" x2="3.01" y2="18"></line>',
  chart: '<line x1="18" y1="20" x2="18" y2="10"></line><line x1="12" y1="20" x2="12" y2="4"></line><line x1="6" y1="20" x2="6" y2="14"></line>',
  roulette: '<circle cx="12" cy="12" r="10"></circle><path d="M12 2v4M12 18v4M2 12h4M18 12h4"></path><circle cx="12" cy="12" r="3"></circle>',
  soccer: '<circle cx="12" cy="12" r="10"></circle><path d="M12 5.2l2.4 1.9 1.4 4.1H8.2l1.4-4.1L12 5.2z"></path><line x1="12" y1="5.2" x2="8.4" y2="7.8"></line><line x1="12" y1="5.2" x2="15.6" y2="7.8"></line><line x1="8.2" y1="11.2" x2="5.2" y2="13.8"></line><line x1="15.8" y1="11.2" x2="18.8" y2="13.8"></line><line x1="9.4" y1="11.2" x2="12" y2="17.5"></line><line x1="14.6" y1="11.2" x2="12" y2="17.5"></line>',
  users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path>',
};

function navIconSvg(name) {
  const paths = _NAV_ICON_PATHS[name] || _NAV_ICON_PATHS.chart;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;
}

function navIconHtml(name) {
  return `<span class="nav-icon">${navIconSvg(name)}</span>`;
}

window.navIconSvg = navIconSvg;
window.navIconHtml = navIconHtml;

function formatPoints(n, user) {
  return formatCurrency(n, user);
}
function formatCoins(n) { return formatCurrency(n); }
window.formatMoney = formatMoney;
window.parseMoneyAmount = parseMoneyAmount;
window.parseSignedAmount = parseSignedAmount;
window.userWalletBalance = userWalletBalance;
window.PROFILE_SACAR_ROLES = PROFILE_SACAR_ROLES;
window.userCanSacarPix = userCanSacarPix;
window._parsePartnerJsonField = _parsePartnerJsonField;
window.withdrawalSkipsFacialVerification = withdrawalSkipsFacialVerification;
window.isUserInPartnerOrg = isUserInPartnerOrg;
window.refreshPartnerRootIdsCache = refreshPartnerRootIdsCache;
window.isUserInPartnerNetworkSync = isUserInPartnerNetworkSync;
window.userUsesMoneyWallet = userUsesMoneyWallet;
window.isSouBluInternalUser = isSouBluInternalUser;
window.filterSouBluInternalUsers = filterSouBluInternalUsers;
window.canSouBluManagePoints = canSouBluManagePoints;
const SOUBLU_TZ = 'America/Sao_Paulo';

/**
 * _parseSouBluDate — interpreta datas do sistema sempre em horário de Brasília.
 * Strings sem fuso (MySQL) = parede BRT; com Z/offset = instante convertido na exibição.
 */
function _parseSouBluDate(iso) {
  if (iso == null || iso === '') return null;
  if (iso instanceof Date) return Number.isNaN(iso.getTime()) ? null : iso;
  const s = String(iso).trim();
  if (!s) return null;
  // Já com fuso (Z ou ±hh:mm) — instante absoluto
  if (/Z$/i.test(s) || /[+-]\d{2}:?\d{2}$/.test(s)) {
    const d = new Date(s);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  // Só data (YYYY-MM-DD) — meio-dia BRT evita virar dia anterior
  const dm = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (dm) {
    const d = new Date(`${dm[1]}-${dm[2]}-${dm[3]}T12:00:00-03:00`);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  // MySQL / ISO sem fuso — sempre horário de Brasília (padrão do sistema)
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/);
  if (m) {
    const base = `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6] || '00'}`;
    const d = new Date(`${base}-03:00`);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}

function formatDate(iso) {
  const d = _parseSouBluDate(iso);
  if (!d) return '—';
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: SOUBLU_TZ });
}
function formatDateTime(iso) {
  const d = _parseSouBluDate(iso);
  if (!d) return '—';
  return d.toLocaleString('pt-BR', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
    timeZone: SOUBLU_TZ,
  });
}
function formatTime(iso) {
  const d = _parseSouBluDate(iso);
  if (!d) return '—';
  return d.toLocaleTimeString('pt-BR', {
    hour: '2-digit', minute: '2-digit',
    timeZone: SOUBLU_TZ,
  });
}
/** Ex.: "hoje às 10:22", "ontem às 18:05", "05/08 às 09:30" */
function formatDayTime(iso) {
  const d = _parseSouBluDate(iso);
  if (!d) return '—';
  const time = formatTime(iso);
  const dayKey = (dt) => dt.toLocaleDateString('en-CA', { timeZone: SOUBLU_TZ }); // YYYY-MM-DD
  const today = dayKey(new Date());
  const yest = (() => {
    const x = new Date();
    x.setDate(x.getDate() - 1);
    return dayKey(x);
  })();
  const key = dayKey(d);
  if (key === today) return `hoje às ${time}`;
  if (key === yest) return `ontem às ${time}`;
  return d.toLocaleDateString('pt-BR', {
    day: '2-digit', month: '2-digit', timeZone: SOUBLU_TZ,
  }) + ` às ${time}`;
}
window._parseSouBluDate = _parseSouBluDate;
window.SOUBLU_TZ = SOUBLU_TZ;
window.formatDate = formatDate;
window.formatDateTime = formatDateTime;
window.formatTime = formatTime;
window.formatDayTime = formatDayTime;
function timeAgo(iso) {
  const parsed = _parseSouBluDate(iso);
  if (!parsed) return '—';
  const d = Date.now() - parsed.getTime();
  const m = Math.floor(d / 60000);
  if (m < 1) return 'agora';
  if (m < 60) return `há ${m}min`;
  const h = Math.floor(m / 60);
  if (h < 24) return `há ${h}h`;
  return `há ${Math.floor(h / 24)}d`;
}

function getInitials(name='') { return name.trim().split(' ').filter(Boolean).slice(0,2).map(n=>n[0]).join('').toUpperCase(); }
const AV_COLORS=['#FF6900','#e91e8c','#2563eb','#00b341','#7c3aed','#059669','#dc2626','#d97706'];
function avatarColor(name='') { let h=0; for(const c of name)h=c.charCodeAt(0)+((h<<5)-h); return AV_COLORS[Math.abs(h)%AV_COLORS.length]; }
/** Ícones line (mesmo estilo da sidebar) para cards de estatística. */
const _STAT_SVG = {
  users: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
  balance: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/></svg>',
  products: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>',
  orders: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg>',
  clients: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
  proposals: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>',
  partners: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg>',
  billing: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>',
  chart: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>',
  calendar: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>',
  trophy: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="7"/><polyline points="8.21 13.89 7 23 12 20 17 23 15.79 13.88"/></svg>',
  withdrawals: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="1" y="4" width="22" height="16" rx="2"/><line x1="1" y1="10" x2="23" y2="10"/></svg>',
  trendUp: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/></svg>',
  trendDown: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 18 13.5 8.5 8.5 13.5 1 6"/><polyline points="17 18 23 18 23 12"/></svg>',
  feedback: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
};

function statIconHtml(icon, colorClass = 'blue') {
  const svg = _STAT_SVG[icon] || _STAT_SVG.chart;
  return `<div class="stat-icon ${colorClass}">${svg}</div>`;
}

function statCardHtml({ icon, color = 'blue', label, value, sub = '', valueStyle = '' }) {
  const vs = valueStyle ? ` style="${valueStyle}"` : '';
  const subHtml = sub !== '' && sub != null ? `<div class="stat-sub">${sub}</div>` : '';
  return `<div class="stat-card">${statIconHtml(icon, color)}<div class="stat-info"><div class="stat-label">${label}</div><div class="stat-value"${vs}>${value}</div>${subHtml}</div></div>`;
}

function statKpiHtml({ icon, colorClass, label, value, valueColor, valueStyle }) {
  const vs = valueStyle ? valueStyle : 'font-size:16px;font-weight:800;font-family:var(--font-display);';
  return `<div class="stat-card" style="padding:14px 12px;text-align:center;display:flex;flex-direction:column;align-items:center;gap:4px;">${statIconHtml(icon, colorClass)}<div style="font-size:10px;color:var(--color-text-muted);text-transform:uppercase;letter-spacing:.04em;">${label}</div><div style="${vs}color:${valueColor || 'var(--color-text)'};">${value}</div></div>`;
}

window.statIconHtml = statIconHtml;
window.statCardHtml = statCardHtml;
window.statKpiHtml = statKpiHtml;

function avatarHtml(name,size='',photo='') {
  let src = typeof resolvePhotoUrl === 'function' ? resolvePhotoUrl(photo) : photo;
  let altSrc = '';
  const raw = String(photo || '').trim();
  const profilePath = (() => {
    const fromSrc = _photoPathFromServeUrl(src);
    if (fromSrc && /^profile-photos\//i.test(fromSrc)) return fromSrc;
    if (/^profile-photos\//i.test(raw)) return raw.replace(/^\/+/, '');
    if (/^[a-zA-Z0-9_-]+\/[^/]+\.(jpe?g|png|gif|webp)$/i.test(raw)) return `profile-photos/${raw}`;
    const supaM = raw.match(/\/storage\/v1\/object\/public\/(profile-photos\/[^?#]+)/i);
    if (supaM) return supaM[1];
    return '';
  })();
  if (profilePath) {
    const supa = _supabasePublicFromPath(profilePath);
    const local = `${_siteBaseUrl()}/api/file.php?path=${encodeURIComponent(profilePath)}`;
    if (supa) {
      src = _isBrokenPhoto(supa) ? '' : supa;
      altSrc = _isBrokenPhoto(local) ? '' : local;
    } else {
      /* Disco Locaweb primeiro — URL antiga do Supabase no cadastro não abre mais. */
      src = _isBrokenPhoto(local) ? '' : local;
    }
  } else if (src) {
    const path = _photoPathFromServeUrl(src);
    altSrc = path ? _supabasePublicFromPath(path) : '';
    if (altSrc && _isBrokenPhoto(altSrc)) altSrc = '';
  }
  if (src && !_isBrokenPhoto(src)) {
    const safe = _escAttr(src);
    const altAttr = altSrc && altSrc !== src ? ` data-alt-src="${_escAttr(altSrc)}"` : '';
    return `<img src="${safe}" data-avatar-name="${_escAttr(name)}" class="avatar ${size}" style="object-fit:cover;border-radius:50%;" loading="lazy" decoding="async"${altAttr} onerror="window.__soubluAvatarErr&&window.__soubluAvatarErr(this)">`;
  }
  return `<div class="avatar ${size}" style="background:${avatarColor(name)}">${getInitials(name)}</div>`;
}

function productThumb(p) {
  const src = p.image_url || p.imageBase64 || '';
  if(src) return `<img src="${src}" style="width:100%;height:100%;object-fit:cover;" onerror="this.parentElement.innerHTML='<span style=\\'font-size:52px\\'>${p.emoji||'🎁'}</span>'">`;
  return `<span style="font-size:52px;line-height:1">${p.emoji||'🎁'}</span>`;
}

const ORDER_STATUS={pendente:{label:'Pendente',cls:'badge-warning'},aprovado:{label:'Aprovado',cls:'badge-info'},enviado:{label:'Enviado',cls:'badge-accent'},entregue:{label:'Entregue',cls:'badge-success'},cancelado:{label:'Cancelado',cls:'badge-danger'}};
function orderStatusBadge(s){const st=ORDER_STATUS[s]||{label:s,cls:'badge-muted'};return`<span class="badge ${st.cls}">${st.label}</span>`;}

const WD_STATUS={
  solicitado:{label:'Solicitado',cls:'badge-warning'},
  aprovado_master:{label:'Aguard. Financeiro',cls:'badge-info'},
  aprovado_financeiro:{label:'Aguard. Master',cls:'badge-info'},
  aprovado:{label:'Aprovado',cls:'badge-info'},
  processando:{label:'Processando',cls:'badge-accent'},
  pago:{label:'Pago',cls:'badge-success'},
  rejeitado:{label:'Rejeitado',cls:'badge-danger'},
};
function wdStatusBadge(s){const st=WD_STATUS[s]||{label:s,cls:'badge-muted'};return`<span class="badge ${st.cls}">${st.label}</span>`;}

/** Status do PIX no banco/Efi (coluna ao lado do status interno do saque). */
const PIX_WD_STATUS={
  aguardando:{label:'Aguardando envio',cls:'badge-muted',icon:'⏳'},
  processando:{label:'Processando no banco',cls:'badge-accent',icon:'🔄'},
  pago:{label:'Confirmado pelo banco',cls:'badge-success',icon:'✅'},
  manual:{label:'Pago manualmente',cls:'badge-success',icon:'✓'},
  erro:{label:'Recusado pelo banco',cls:'badge-danger',icon:'❌'},
  estornado:{label:'Estornado / devolvido',cls:'badge-warning',icon:'↩️'},
};
function _resolvePixWdStatus(wd){
  if(!wd)return'aguardando';
  if(wd.status==='rejeitado')return'estornado';
  const ps=String(wd.pix_status||'').toLowerCase();
  if(ps==='manual')return'manual';
  const hasE2e=!!(wd.pix_e2e_id&&String(wd.pix_e2e_id).trim());
  const bankConfirmed=ps==='pago'||ps==='realizado'||ps==='concluido'||ps==='concluído';
  /* Confirmado pelo banco só com retorno Efi (pix_status + E2E), nunca só por aprovação interna. */
  if(bankConfirmed&&hasE2e)return'pago';
  if(bankConfirmed&&!hasE2e)return'processando';
  if(ps==='erro'||ps==='rejeitado'||ps==='nao_realizado'||ps==='cancelado')return'erro';
  if(ps==='estornado'||ps==='devolvido')return'estornado';
  if(ps==='processando'||ps==='em_processamento')return'processando';
  if(wd.status==='erro')return'erro';
  if(String(wd.status||'').toLowerCase()==='pago'&&!hasE2e)return'manual';
  if(wd.approved_by_master&&wd.approved_by_financial)return'processando';
  return'aguardando';
}
function pixWdStatusBadge(wd){
  const key=_resolvePixWdStatus(wd);
  const st=PIX_WD_STATUS[key]||{label:key,cls:'badge-muted',icon:'•'};
  const err=wd?.pix_error?`<div style="font-size:10px;color:var(--color-danger);margin-top:4px;max-width:140px;line-height:1.3;" title="${String(wd.pix_error).replace(/"/g,'&quot;')}">${String(wd.pix_error).slice(0,80)}${String(wd.pix_error).length>80?'…':''}</div>`:'';
  const e2e=wd?.pix_e2e_id?`<div style="font-size:10px;color:var(--color-text-muted);margin-top:2px;" title="End-to-end ID">E2E: …${String(wd.pix_e2e_id).slice(-8)}</div>`:'';
  return`<div style="min-width:120px;"><span class="badge ${st.cls}">${st.icon} ${st.label}</span>${e2e}${err}</div>`;
}
function canDownloadWdReceipt(wd){
  if(!wd)return false;
  if(wd.status==='rejeitado')return false;
  const e2e=String(wd.pix_e2e_id||'').trim();
  if(!e2e||/^mock/i.test(e2e))return false;
  return _resolvePixWdStatus(wd)==='pago';
}
function downloadWithdrawalReceipt(wd,emp){
  if(!wd){showToast('Saque não encontrado.','error');return;}
  const pts=Number(wd.amount||0);
  const moneyWd = typeof userUsesMoneyWallet === 'function' && userUsesMoneyWallet(emp);
  const brl = moneyWd
    ? pts.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2})
    : (pts*(window.POINTS_TO_BRL||1)).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
  const paidAt=wd.pix_paid_at||wd.processed_at||wd.financial_approved_at||wd.master_approved_at||wd.created_at;
  const html=`<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"/><title>Comprovante PIX — ${wd.id}</title>
<style>
  body{font-family:Segoe UI,Arial,sans-serif;max-width:520px;margin:32px auto;padding:24px;color:#111}
  h1{font-size:18px;margin:0 0 4px} .sub{color:#666;font-size:13px;margin-bottom:20px}
  table{width:100%;border-collapse:collapse;font-size:14px} td{padding:8px 0;border-bottom:1px solid #eee;vertical-align:top}
  td:first-child{color:#666;width:42%} .amt{font-size:22px;font-weight:800;color:#00b341}
  .foot{margin-top:24px;font-size:11px;color:#888;line-height:1.5}
  @media print{body{margin:0}}
</style></head><body>
  <h1>SOU + BLU — Comprovante de saque PIX</h1>
  <div class="sub">Referência interna: ${wd.id}</div>
  <table>
    <tr><td>Beneficiário</td><td><strong>${emp?.name||'—'}</strong>${emp?.matricula?`<br><small>Mat. ${emp.matricula}</small>`:''}</td></tr>
    <tr><td>Valor</td><td class="amt">${moneyWd ? `💰 R$ ${brl}` : `🪙 ${pts.toLocaleString('pt-BR')} pts<br><small>≈ R$ ${brl}</small>`}</td></tr>
    <tr><td>Chave PIX</td><td>${(wd.pix_key_type||'').toUpperCase()} — ${wd.pix_key||'—'}<br><small>${wd.holder_name||''}</small></td></tr>
    <tr><td>Status interno</td><td>${WD_STATUS[wd.status]?.label||wd.status||'—'}</td></tr>
    <tr><td>Status banco</td><td>${PIX_WD_STATUS[_resolvePixWdStatus(wd)]?.label||'—'}</td></tr>
    <tr><td>ID envio Efi</td><td>${wd.pix_id_envio||'—'}</td></tr>
    <tr><td>End-to-end (E2E)</td><td style="word-break:break-all">${wd.pix_e2e_id||'—'}</td></tr>
    <tr><td>Solicitado em</td><td>${wd.created_at?formatDateTime(wd.created_at):'—'}</td></tr>
    <tr><td>Pago / processado</td><td>${paidAt?formatDateTime(paidAt):'—'}</td></tr>
    <tr><td>Aprovação Master</td><td>${wd.approved_by_master?'Sim':'Não'}${wd.master_approved_at?` — ${formatDateTime(wd.master_approved_at)}`:''}</td></tr>
    <tr><td>Aprovação Financeiro</td><td>${wd.approved_by_financial?'Sim':'Não'}${wd.financial_approved_at?` — ${formatDateTime(wd.financial_approved_at)}`:''}</td></tr>
  </table>
  <div class="foot">Documento gerado pelo sistema SOU + BLU em ${formatDateTime(new Date())}. 
  Comprovante administrativo — confira também o extrato Efi/bancário oficial quando disponível.</div>
  <script>window.onload=function(){window.print();}<\/script>
</body></html>`;
  const blob=new Blob([html],{type:'text/html;charset=utf-8'});
  const url=URL.createObjectURL(blob);
  const a=document.createElement('a');
  a.href=url;
  a.download=`comprovante-pix-${wd.id}.html`;
  a.target='_blank';
  document.body.appendChild(a);
  a.click();
  setTimeout(()=>{URL.revokeObjectURL(url);a.remove();},500);
}
window.pixWdStatusBadge=pixWdStatusBadge;
window.canDownloadWdReceipt=canDownloadWdReceipt;
window.downloadWithdrawalReceipt=downloadWithdrawalReceipt;

function txTypeIcon(type){return{credit:'📈',debit:'💸',withdrawal:'🏦',purchase:'🛒'}[type]||'';}

/** Valores em R$ no ranking de vendas — master, fundador, gerência, Super Backoffice e flag explícita. */
function canViewRankingSalesValues(user) {
  if (typeof Auth !== 'undefined' && typeof Auth.isMaster === 'function' && Auth.isMaster()) {
    return true;
  }
  const u = user || (typeof Auth !== 'undefined' ? Auth.getSession() : null);
  if (!u) return false;
  const perms = (u.permissions && typeof u.permissions === 'object') ? u.permissions : {};
  if (perms.canViewRankingSalesValues === true) return true;
  // Higor (Super Backoffice) — relatório/valores do ranking
  if (String(u.id || '') === 'ump7c8hn7aowp3') return true;
  const r = String(u.role || '').toLowerCase();
  return ['master', 'fundador', 'gerente', 'gerencia', 'admin', 'rh', 'financeiro', 'financial', 'sup_backoffice'].includes(r);
}
window.canViewRankingSalesValues = canViewRankingSalesValues;

/**
 * isVendorSellerUser — vende como vendedor mesmo com cargo de backoffice/sup.
 * Vale para role vendedor/employee ou permissions.canVender (Fabiana, Beatriz).
 */
function isVendorSellerUser(userOrRole) {
  if (userOrRole && typeof userOrRole === 'object') {
    const r = String(userOrRole.role || '').toLowerCase();
    if (r === 'vendedor' || r === 'employee') return true;
    const p = (userOrRole.permissions && typeof userOrRole.permissions === 'object')
      ? userOrRole.permissions
      : {};
    return p.canVender === true;
  }
  const r = String(userOrRole || '').toLowerCase();
  return r === 'vendedor' || r === 'employee';
}
window.isVendorSellerUser = isVendorSellerUser;

/** Ranking de vendas: vendedor, employee ou backoffice com canVender. */
function participatesInVendorRanking(userOrRole) {
  return isVendorSellerUser(userOrRole);
}

/** Colaboradores que aparecem no ranking (vendedor + employee de campo). Parceiros e rede ficam de fora.
 *  @param {object|string} userOrRole
 *  @param {{ includeInactive?: boolean }} [opts] — includeInactive=true mantém inativos (vendas/fechamento).
 */
function isRankingParticipant(userOrRole, opts) {
  const rankingRole=String(typeof userOrRole==='object' ? userOrRole?.role : userOrRole||'').trim().toLowerCase();
  if (String(userOrRole?.id||'')==='umt7ab7yqx1yf4' || ['desenvolvedor','desenvolvimento','developer','dev','ti'].includes(rankingRole)) return false;

  if (userOrRole && typeof userOrRole === 'object') {
    const includeInactive = !!(opts && opts.includeInactive);
    if (!includeInactive && (userOrRole.active === false || userOrRole.active === 0 || userOrRole.active === '0')) {
      return false;
    }
    if (isUserInPartnerNetworkSync(userOrRole)) return false;
    return isRankingParticipant(userOrRole.role);
  }
  const r = String(userOrRole || '').toLowerCase();
  if (r === 'parceiro') return false;
  return true;
}

/** Supervisor dono da equipe no ranking (próprio id se for supervisor). */
function rankingTeamSupervisorId(user) {
  if (!user) return null;
  const role = String(user.role || '').toLowerCase();
  if (role === 'supervisor' || role === 'sup_backoffice') return user.id;
  return user.admin_id || null;
}

/** Mesma equipe de vendas no ranking (por admin_id = id do supervisor). */
function isSameRankingTeam(viewer, candidate) {
  if (!viewer || !candidate) return false;
  if (!isRankingParticipant(candidate)) return false;
  if (candidate.id === viewer.id) return true;
  const teamSup = rankingTeamSupervisorId(viewer);
  if (!teamSup) return false;
  return candidate.admin_id === teamSup;
}

/**
 * Extrai texto resumido de `transactions.meta` (auditoria de bonificação).
 * Aceita objeto já parseado (Supabase JSON) ou string JSON legacy.
 */
function formatTransactionMetaLine(metaRaw) {
  if (metaRaw == null || metaRaw === '') return '';
  try {
    const m = typeof metaRaw === 'string' ? JSON.parse(metaRaw) : metaRaw;
    if (!m || typeof m !== 'object') return '';
    if (m.kind === 'bonus_vendedor') {
      const parts = [];
      if (m.valor_liquido_reais != null && Number.isFinite(Number(m.valor_liquido_reais))) {
        parts.push(`Líq. R$ ${Number(m.valor_liquido_reais).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
      }
      if (m.faixa_id) {
        parts.push(`${m.faixa_id} → ${Number(m.pontos_tabela || 0).toLocaleString('pt-BR')} pts`);
      }
      const ex = Number(m.pontos_extra || 0);
      if (ex > 0) parts.push(`+ ${ex.toLocaleString('pt-BR')} pts extras`);
      return parts.join(' · ');
    }
    if (m.kind === 'roleta_premiada') {
      const rw = Number(m.reward_points || 0);
      const total = Number(m.possibilities_total || 0);
      const rwTxt = `${rw.toLocaleString('pt-BR')} ${rw === 1 ? 'moeda' : 'moedas'}`;
      if (total > 0) return `🎰 Roleta: ${rwTxt} (${total} possibilidades)`;
      return `🎰 Roleta: ${rwTxt}`;
    }
    if (m.kind === 'roleta_moeda_credit') {
      const coins = Number(m.coins || 0);
      const crit = String(m.criteria_key || '').replace(/_/g, ' ');
      return `🪙 +${coins.toLocaleString('pt-BR')} moedas (${crit || 'critério'})`;
    }
    if (m.kind === 'roleta_giro_custo') {
      const coins = Number(m.coins || 0);
      return `🎰 Giro da roleta (−${coins.toLocaleString('pt-BR')} moeda${coins === 1 ? '' : 's'})`;
    }
    if (m.kind === 'estorno_saque_rejeitado') return '🔄 Estorno de saque devolvido';
    if (m.kind === 'credito_manual' && m.origin === 'painel_rapido') return '⚡ Painel rápido de pontos';
    if (m.open_debit && m.status !== 'settled') {
      const vo = m.voucher_no ? ` ${m.voucher_no}` : '';
      return `Clube de benefícios — em aberto${vo} (desconta no saque)`;
    }
    if (m.kind === 'clube_fatura' || m.kind === 'conta_debito_aberto') {
      return m.status === 'settled' ? 'Clube — quitado no saque' : 'Clube de benefícios';
    }
    return '';
  } catch (e) { return ''; }
}
/** Ações executam direto — sem popup de confirmação */
window.confirm = function() { return true; };
function confirmAction(msg, cb) { cb(); }

function isNarrowLayout() {
  try { return window.matchMedia('(max-width: 900px)').matches; }
  catch (_) { return (window.innerWidth || 0) <= 900; }
}
function isSoubluMobile() {
  try {
    return isNarrowLayout() || window.matchMedia('(pointer: coarse)').matches;
  } catch (_) {
    return isNarrowLayout();
  }
}
function closeMobileNav() {
  document.body.classList.remove('nav-open');
  document.getElementById('sidebar')?.classList.remove('open');
  const ov = document.getElementById('navOverlay');
  if (ov) ov.setAttribute('aria-hidden', 'true');
  const ham = document.getElementById('navHamburger');
  if (ham) ham.setAttribute('aria-expanded', 'false');
}
function openMobileNav() {
  document.body.classList.add('nav-open');
  document.getElementById('sidebar')?.classList.add('open');
  const ov = document.getElementById('navOverlay');
  if (ov) ov.setAttribute('aria-hidden', 'false');
  const ham = document.getElementById('navHamburger');
  if (ham) ham.setAttribute('aria-expanded', 'true');
}
function toggleMobileNav() {
  if (document.body.classList.contains('nav-open')) closeMobileNav();
  else openMobileNav();
}
window.isNarrowLayout = isNarrowLayout;
window.isSoubluMobile = isSoubluMobile;
window.closeMobileNav = closeMobileNav;
window.openMobileNav = openMobileNav;
window.toggleMobileNav = toggleMobileNav;

function initSidebarToggle() {
  const sb = document.getElementById('sidebar');
  if (!sb) return;
  const ma = document.getElementById('mainArea')
    || document.querySelector('.main-area')
    || document.querySelector('.main-content');

  let ov = document.getElementById('navOverlay');
  if (!ov) {
    ov = document.createElement('div');
    ov.id = 'navOverlay';
    ov.className = 'nav-overlay';
    ov.setAttribute('aria-hidden', 'true');
    document.body.appendChild(ov);
  }
  if (!ov.dataset.navWired) {
    ov.dataset.navWired = '1';
    ov.addEventListener('click', () => closeMobileNav());
  }
const topbar = document.querySelector('#mainArea > .topbar, .main-area > .topbar, .main-content > .topbar, .topbar');
  let ham = document.getElementById('navHamburger');
  if (!ham && topbar) {
    ham = document.createElement('button');
    ham.type = 'button';
    ham.id = 'navHamburger';
    ham.className = 'nav-hamburger';
    ham.setAttribute('aria-label', 'Abrir menu');
    ham.setAttribute('aria-expanded', 'false');
    ham.setAttribute('aria-controls', 'sidebar');
    ham.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>';
    topbar.insertBefore(ham, topbar.firstChild);
  }
  if (ham && !ham.dataset.navWired) {
    ham.dataset.navWired = '1';
    ham.addEventListener('click', (e) => {
      e.preventDefault();
      toggleMobileNav();
    });
  }

  const btn = document.getElementById('sidebarToggle');
  if (btn && !btn.dataset.navWired) {
    btn.dataset.navWired = '1';
    btn.addEventListener('click', () => {
      if (isNarrowLayout()) {
        closeMobileNav();
        return;
      }
      sb.classList.toggle('collapsed');
      ma?.classList.toggle('collapsed');
    });
  }

  if (!window.__soubluNavEscWired) {
    window.__soubluNavEscWired = true;
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && document.body.classList.contains('nav-open')) closeMobileNav();
    });
    window.addEventListener('resize', () => {
      if (!isNarrowLayout()) closeMobileNav();
    });
  }

  // Financeiro / leads: fechar gaveta ao escolher item do menu
  if (!sb.dataset.navCloseWired) {
    sb.dataset.navCloseWired = '1';
    sb.addEventListener('click', (e) => {
      const item = e.target.closest('.nav-item, a.nav-item, button.nav-item');
      if (!item || !isNarrowLayout()) return;
      setTimeout(() => closeMobileNav(), 0);
    });
  }
}
function initNav() { document.querySelectorAll('[data-section]').forEach(wireNavButton); }
function wireNavButton(b) {
  if (!b || b.dataset.navWiredUi) return;
  b.dataset.navWiredUi = '1';
  b.addEventListener('click', () => navigateTo(b.dataset.section));
}
window.wireNavButton = wireNavButton;
function navigateTo(id) {
  document.querySelectorAll('.section').forEach(s=>s.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n=>n.classList.remove('active'));
  document.getElementById(id)?.classList.add('active');
  const nav=document.querySelector(`[data-section="${id}"]`); nav?.classList.add('active');
  const title=nav?.querySelector('.nav-label')?.textContent||'';
  const tb=document.getElementById('topbarTitle'); if(tb&&title)tb.textContent=title;
  if (isNarrowLayout()) closeMobileNav();
try {
    if (window.Proposals) {
      if (id === 'secManageProposals') Proposals._ensureProposalManageToolbar?.();
      Proposals._syncProposalToolsPlacement?.();
      Proposals._syncProposalTopbarToolsVisibility?.();
    }
    if (window.Clients) {
      if (id === 'secClients') Clients._ensureClientsTopbarTools?.();
      Clients._syncClientsToolsPlacement?.();
      Clients._syncClientsTopbarToolsVisibility?.();
    }
    if (window.SalesRanking?.syncRankingTopbarVisibility) {
      SalesRanking.syncRankingTopbarVisibility();
    }
  } catch (_) { /* noop */ }
}
function updateCartBadge(n){const b=document.getElementById('cartBadge');if(!b)return;b.textContent=n;b.style.display=n>0?'inline':'none';}
function togglePassword(id,btn){const i=document.getElementById(id);if(!i)return;i.type=i.type==='password'?'text':'password';if(btn)btn.textContent=i.type==='password'?'Mostrar':'Ocultar';}
function fileToBase64(file){return new Promise((res,rej)=>{const r=new FileReader();r.onload=e=>res(e.target.result);r.onerror=()=>rej(new Error('Erro'));r.readAsDataURL(file);});}

const _UPLOAD_DOC_BUCKETS = new Set([
  'partner-docs', 'ticket-docs', 'tim-docs', 'contestacao-docs', 'finance-docs',
  'rh-demissao', 'rh-justificativa', 'rh-docs', 'monitoria-atendimento', 'partner-nf',
  /* mural/sonhos: image_url é VARCHAR curto — não pode cair no fallback base64. */
  'mural', 'sonhos',
]);

function _isInlineAttachmentUrl(url) {
  const s = String(url || '').trim();
  return s.startsWith('data:') || s.startsWith('blob:');
}

/* Upload: Hostinger (api/upload.php), Supabase Storage ou Base64 */
async function uploadImage(file, bucket = 'product-images', subPath = '') {
  if (!file) throw new Error('Arquivo inválido');
  const extRaw = (file.name && file.name.includes('.')) ? file.name.split('.').pop() : 'jpg';
  const ext = String(extRaw).replace(/[^a-zA-Z0-9]/g, '').slice(0, 8) || 'jpg';
  const folder = subPath
    ? String(subPath).replace(/\\/g, '/').replace(/[^a-zA-Z0-9_/-]/g, '_').replace(/\/+/g, '/').replace(/^\/+|\/+$/g, '').slice(0, 120)
    : '';
  /* PHP gera o nome final; path do Hostinger é só subpasta. Supabase precisa do objeto completo. */
  const phpPath = folder;
  const supabasePath = folder
    ? `${folder}/img_${Date.now()}.${ext}`
    : `img_${Date.now()}.${ext}`;

  const _cfg = typeof window !== 'undefined' && window.SOUBLU_CONFIG ? window.SOUBLU_CONFIG : {};
  const hostingerUp = String(_cfg.DB_BACKEND || '').toLowerCase() === 'hostinger' && _cfg.UPLOAD_URL && _cfg.API_KEY;
  if (bucket === 'proposal-attachments') {
    throw new Error('Use DB.uploadProposalFile para anexos de proposta.');
  }
  if (hostingerUp) {
    try {
      const fd = new FormData();
      fd.append('file', file);
      const q = new URLSearchParams({ bucket, path: phpPath });
      const res = await fetch(`${_cfg.UPLOAD_URL}?${q}`, {
        method: 'POST',
        headers: { 'X-API-Key': _cfg.API_KEY },
        body: fd,
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.url) {
        /* Grava caminho relativo (profile-photos/…) — mais estável que URL absoluta file.php. */
        const rel = String(data.caminho || data.path || '').replace(/^\/uploads\//, '').replace(/^\//, '');
        return rel || data.url;
      }
      const errMsg = data.error || `HTTP ${res.status}`;
      console.warn('[uploadImage hostinger]', bucket, errMsg);
      if (_UPLOAD_DOC_BUCKETS.has(bucket)) {
        throw new Error(`Falha ao enviar documento: ${errMsg}`);
      }
    } catch (e) {
      console.warn('[uploadImage hostinger]', e.message || e);
      if (_UPLOAD_DOC_BUCKETS.has(bucket)) {
        throw e instanceof Error ? e : new Error('Falha ao enviar documento ao servidor.');
      }
    }
  }

  if (SUPABASE_CONFIGURED && typeof SUPABASE_URL !== 'undefined') {
    try {
      const res = await fetch(`${SUPABASE_URL}/storage/v1/object/${bucket}/${supabasePath}`, {
        method: 'POST',
        headers: {
          'apikey': SUPABASE_KEY,
          'Authorization': `Bearer ${SUPABASE_KEY}`,
          'Content-Type': file.type || 'image/jpeg',
          'x-upsert': 'true',
        },
        body: file,
      });
      if (res.ok) {
        return `${bucket}/${supabasePath}`;
      }
      console.warn('[uploadImage]', bucket, res.status, await res.text().catch(() => ''));
    } catch (e) {
      console.warn('[uploadImage]', e.message || e);
    }
  }
  if (_UPLOAD_DOC_BUCKETS.has(bucket)) {
    throw new Error('Upload de documento indisponível. Recarregue a página (Ctrl+F5) e tente novamente.');
  }
  return await fileToBase64(file);
}

/** Atualiza avatar e nome na sidebar do painel admin. */
function renderAdminSidebar(user) {
  if (!user) return;
  const nameEl = document.getElementById('adminName');
  const roleEl = document.getElementById('roleLabel');
  const av = document.getElementById('sidebarAvatar');
  const role = String(user.role || '').trim().toLowerCase();
  if (nameEl) nameEl.textContent = user.name || 'Usuário';
  if (roleEl) {
    const labels = {
      fundador: 'Fundador', master: 'Master', desenvolvedor: 'Desenvolvimento',
      gerente: 'Gerente', gerencia: 'Gerência', admin: 'Administrador',
      financeiro: 'Financeiro', financial: 'Financeiro', supervisor: 'Supervisor',
      sup_backoffice: 'Sup. Backoffice', estrategico: 'Estratégico', backoffice: 'Backoffice', rh: 'RH',
      operacional: 'Operacional', juridico: 'Jurídico', diretoria: 'Diretoria',
      ouvidoria: 'Ouvidoria', parceiro: 'Parceiro', vendedor: 'Vendedor', portaria: 'Portaria',
    };
    roleEl.textContent = labels[role] || (role ? role : 'Gestor');
  }
  if (!av) return;
  const photo = typeof resolvePhotoUrl === 'function'
    ? resolvePhotoUrl(user.photo_url || user.photo || '')
    : String(user.photo_url || user.photo || '').trim();
  if (photo && !_isBrokenPhoto(photo)) {
    av.style.background = 'transparent';
    av.textContent = '';
    av.innerHTML = `<img alt="" style="width:100%;height:100%;object-fit:cover;border-radius:50%;display:block;">`;
    const img = av.querySelector('img');
    if (img) {
      const path = _photoPathFromServeUrl(photo);
      const altSrc = path ? _supabasePublicFromPath(path) : '';
      if (altSrc && altSrc !== photo) img.dataset.altSrc = altSrc;
      img.dataset.avatarName = user.name || '';
      img.src = photo;
      img.onerror = () => window.__soubluAvatarErr && window.__soubluAvatarErr(img);
    }
  } else {
    av.innerHTML = '';
    av.style.backgroundImage = '';
    av.style.background = avatarColor(user.name);
    av.textContent = getInitials(user.name);
  }
}
window.renderAdminSidebar = renderAdminSidebar;

/* Loader global */
function showLoading(msg='Carregando...', opts = {}) {
  let el = document.getElementById('globalLoader');
  if (!el) {
    el = document.createElement('div');
    el.id = 'globalLoader';
    el.className = 'loader-overlay';
    el.innerHTML = `<div class="loader-spinner"></div><p class="loader-text"></p>`;
    document.body.appendChild(el);
  }
  el.classList.remove('is-hidden');
  el.style.display = 'flex';
  el.style.pointerEvents = 'all';
  const p = el.querySelector('.loader-text, p');
  if (p && msg) p.textContent = msg;
  try { clearTimeout(window.__soubluLoaderTimer); } catch (_) { /* noop */ }
  /* Save/anexo pode passar de 22s — timeout maior evita “Demorou demais” falso. */
  const maxMs = Math.max(8000, Number(opts.maxMs) || 60000);
  window.__soubluLoaderTimer = setTimeout(() => {
    hideLoading();
    if (typeof showToast === 'function') {
      showToast('Demorou demais para carregar. Tente de novo.', 'warning', 5000);
    }
  }, maxMs);
}
function hideLoading() {
  try { clearTimeout(window.__soubluLoaderTimer); } catch (_) { /* noop */ }
  const el = document.getElementById('globalLoader');
  if (el) {
    el.classList.add('is-hidden');
    el.style.display = 'none';
    el.style.pointerEvents = 'none';
  }
}
window.showLoading = showLoading;
window.hideLoading = hideLoading;

/* PIX key mask */
function formatPixKey(type, value) {
  if(type==='cpf')   return value.replace(/\D/g,'').replace(/(\d{3})(\d{3})(\d{3})(\d{2})/,'$1.$2.$3-$4');
  if(type==='phone') return value.replace(/\D/g,'').replace(/(\d{2})(\d{5})(\d{4})/,'($1) $2-$3');
  return value;
}


/* Rótulos de colunas para leitura das listas como cartões no celular. */
function initMobileTableCards() {
  const roots = document.querySelectorAll('.main-area, .main-content, .dp-overlay');
  let scheduled = false;
  function refresh() {
    scheduled = false;
    document.querySelectorAll('table.data-table, .dp-panel table').forEach(table => {
      const headers = Array.from(table.querySelectorAll('thead tr:first-child th'));
      if (!headers.length || headers.some(cell => cell.colSpan > 1 || cell.rowSpan > 1)) return;
      table.classList.add('mobile-card-table');
      table.querySelectorAll('tbody tr').forEach(row => {
        Array.from(row.cells).forEach((cell, index) => {
          if (cell.colSpan > 1) return;
          const header = headers[index];
          if (!header) return;
          const label = header.querySelector('.dp-sort-button')?.firstElementChild?.textContent
            || header.querySelector('select')?.options[0]?.text
            || header.textContent;
          const text = String(label || '').trim();
          if (cell.getAttribute('data-mobile-label') !== text) cell.setAttribute('data-mobile-label', text);
        });
      });
    });
  }
  const observer = new MutationObserver(() => {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(refresh);
  });
  roots.forEach(root => observer.observe(root, { childList: true, subtree: true }));
  refresh();
}
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initMobileTableCards, { once: true });
} else {
  initMobileTableCards();
}


/* Ocultar somente o menu Clube Benefícios — autorizado por Plínio em 23/11/2026. */
(function () {
  const selector = '#navClubeBeneficios, .benefits-clube-nav, .sidebar [data-section="secClubeBeneficios"], .sidebar a[href*="clube-beneficios"]';
  function start() {
    const style = document.createElement('style');
    style.id = 'soublu-hide-clube-menu';
    style.textContent = selector + '{display:none!important;}';
    if (!document.getElementById(style.id)) document.head.appendChild(style);
    function hide() {
      document.querySelectorAll(selector).forEach(element => element.remove());
      const section = document.getElementById('secClubeBeneficios');
      if (section?.classList.contains('active')) {
        section.classList.remove('active');
        if (typeof navigateTo === 'function') navigateTo(document.getElementById('secDashboard') ? 'secDashboard' : 'secInicio');
      }
    }
    hide();
    new MutationObserver(hide).observe(document.body, {childList:true,subtree:true});
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',start); else start();
})();

/* Módulo de chamados descontinuado: remove apenas as entradas de navegação. */
(function () {
  function hideRetiredTickets() {
    if (document.getElementById('soublu-retired-tickets')) return;
    const style=document.createElement('style');
    style.id='soublu-retired-tickets';
    style.textContent='#navManageTickets,#navTickets,.sidebar [data-section="secManageTickets"],.sidebar [data-section="secTickets"]{display:none!important;}';
    document.head.appendChild(style);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',hideRetiredTickets);else hideRetiredTickets();
})();

/* Presentation shared by proposal and credit management. */
(function () {
  if (document.getElementById('soublu-commercial-alignment')) return;
  const style = document.createElement('style');
  style.id = 'soublu-commercial-alignment';
  style.textContent = `
body #secManageProposals .proposal-page-header{margin:0!important;padding:0!important;border:0!important;}
body #secManageProposals .proposal-page-header .page-header-text{display:none;}
body #secManageProposals .proposal-toolbar,body #cdBoRoot .cd-bo-toolbar{display:flex;align-items:center;justify-content:flex-end!important;flex-wrap:wrap;gap:8px!important;margin:0 0 14px!important;padding:16px!important;min-height:78px;box-sizing:border-box;width:100%;border:1px solid #dce5f1;border-radius:14px;background:#fff;}
body #secManageProposals .proposal-toolbar .search-bar,body #cdBoRoot .cd-bo-toolbar .search-bar{flex:1 1 260px!important;min-width:0!important;max-width:320px!important;width:100%!important;margin:0;}
body #secManageProposals .proposal-toolbar .btn,body #cdBoRoot .cd-bo-toolbar .btn{height:36px;min-height:36px;box-sizing:border-box;border-radius:10px;padding:8px 14px;font-size:12px;white-space:nowrap;}
body :is(#secManageProposals,#cdBoRoot) .proposal-date-filter:not(.proposal-toolbar .proposal-date-filter){margin:0 0 14px!important;padding:16px!important;border:1px solid #dce5f1;border-radius:14px;background:#fff;box-sizing:border-box;}
body :is(#secManageProposals,#cdBoRoot) .prop-date-filter__row{display:flex;align-items:flex-end;flex-wrap:wrap;gap:12px;}
body :is(#secManageProposals,#cdBoRoot) .prop-date-filter__field{flex:0 1 170px;min-width:0;}
body :is(#secManageProposals,#cdBoRoot) .prop-date-filter__field label{display:block;font-size:12px;color:#7b8fa8;margin-bottom:5px;}
body :is(#secManageProposals,#cdBoRoot) .prop-date-filter__field input{width:100%;padding:8px 12px;border:1px solid #dce5f1;border-radius:10px;background:#fff;color:#173858;}
body :is(#secManageProposals,#cdBoRoot) .prop-date-filter__radios{display:flex;flex-wrap:wrap;align-items:center;gap:18px;margin:0 0 12px;font-size:12px;}
body :is(#secManageProposals,#cdBoRoot) .prop-date-filter__radios label{display:inline-flex;align-items:center;gap:5px;}
body :is(#secManageProposals,#cdBoRoot) .prop-date-filter__actions{display:flex;gap:8px;margin-left:auto;}
body :is(#secManageProposals,#cdBoRoot) .prop-date-filter__actions .btn{min-height:38px;border-radius:10px;padding:8px 16px;}
body #secManageProposals .proposal-toolbar .search-bar input,body #cdBoRoot .cd-bo-toolbar .search-bar input{width:100%;height:44px;padding:10px 16px 10px 40px;box-sizing:border-box;border:1px solid #dce5f1;border-radius:24px;background:#fff;font-size:12px;color:#173858;}
body :is(#secManageProposals,#cdBoRoot) .prop-date-filter__title{font-size:12px;font-weight:700;margin-bottom:12px;}
body :is(#secManageProposals,#cdBoRoot) .prop-date-filter__field input{height:38px;min-height:38px;box-sizing:border-box;}
body :is(#secManageProposals,#cdBoRoot) .data-table{width:100%!important;border-collapse:separate;border-spacing:0;}
body :is(#secManageProposals,#cdBoRoot) .data-table th{font-size:10px!important;padding:14px 12px!important;line-height:1.5;font-weight:700;}
body :is(#secManageProposals,#cdBoRoot) .data-table td{font-size:12px!important;padding:18px 12px!important;line-height:1.55!important;vertical-align:middle;}
body :is(#secManageProposals,#cdBoRoot) .data-table td:first-child,body :is(#secManageProposals,#cdBoRoot) .data-table td:first-child strong{font-size:12px!important;font-weight:600;overflow-wrap:anywhere!important;white-space:normal!important;}
body :is(#secManageProposals,#cdBoRoot) .data-table :is(th,td):nth-child(7),body :is(#secManageProposals,#cdBoRoot) .data-table :is(th,td):nth-child(8){white-space:nowrap!important;font-variant-numeric:tabular-nums;}
body :is(#secManageProposals,#cdBoRoot) .credit-status-trigger,body #secManageProposals .data-table td[data-col=status]>.badge{min-width:160px!important;max-width:190px!important;min-height:40px!important;font-size:10px!important;padding:9px 12px!important;}
@media(min-width:1101px){body :is(#secManageProposals,#cdBoRoot) .data-table{table-layout:fixed!important;min-width:1400px!important;}body :is(#secManageProposals,#cdBoRoot) .data-table :is(th,td){width:auto!important;}body :is(#secManageProposals,#cdBoRoot) .data-table :is(th,td):nth-child(3){width:14%!important;}body :is(#secManageProposals,#cdBoRoot) .data-table :is(th,td):nth-child(4){width:12%!important;}body :is(#secManageProposals,#cdBoRoot) .data-table :is(th,td):nth-child(10){width:14%!important;}body :is(#secManageProposals,#cdBoRoot) .data-table :is(th,td):last-child{width:8%!important;}}
@media(max-width:1100px){body #cdBoRoot .data-table{table-layout:fixed!important;min-width:1400px!important;}body #cdBoRoot .data-table :is(th,td):first-child{width:110px!important;}body #cdBoRoot .data-table :is(th,td):nth-child(3){width:180px!important;}body #cdBoRoot .data-table :is(th,td):nth-child(4){width:160px!important;}body #cdBoRoot .data-table :is(th,td):nth-child(10){width:190px!important;}body #cdBoRoot .data-table :is(th,td):last-child{width:120px!important;}}
@media(max-width:767px){body #secManageProposals .proposal-toolbar,body #cdBoRoot .cd-bo-toolbar{justify-content:flex-start!important;padding:12px!important;}body #secManageProposals .proposal-toolbar .search-bar,body #cdBoRoot .cd-bo-toolbar .search-bar{flex-basis:100%!important;max-width:none!important;}body :is(#secManageProposals,#cdBoRoot) .prop-date-filter__row{display:flex;flex-wrap:wrap;gap:12px;}body :is(#secManageProposals,#cdBoRoot) .prop-date-filter__field{flex:1 1 135px;min-width:0;}body :is(#secManageProposals,#cdBoRoot) .prop-date-filter__field input{width:100%;}body :is(#secManageProposals,#cdBoRoot) .prop-date-filter__actions{width:100%;display:flex;justify-content:flex-end;}}
`;
  document.head.appendChild(style);
})();

/* ===== Skeleton Loader Helpers ===== */
function skeletonHtml(preset = 'cards', count = 3) {
  const n = Math.max(1, Math.min(12, Number(count) || 3));
  if (preset === 'bento') {
    return `
      <div class="skeleton-bento" aria-busy="true" aria-label="Carregando conteúdo">
        <div class="skeleton-bento-hero">
          <div class="skeleton skeleton-line skeleton-line--sm skeleton-line--short"></div>
          <div class="skeleton skeleton-title"></div>
          <div class="skeleton skeleton-line skeleton-line--mid"></div>
          <div class="skeleton-kpi-grid" style="margin-top:8px;">
            <div class="skeleton-kpi"><div class="skeleton skeleton-line skeleton-line--lg skeleton-line--short"></div><div class="skeleton skeleton-line skeleton-line--sm skeleton-line--mid"></div></div>
            <div class="skeleton-kpi"><div class="skeleton skeleton-line skeleton-line--lg skeleton-line--short"></div><div class="skeleton skeleton-line skeleton-line--sm skeleton-line--mid"></div></div>
            <div class="skeleton-kpi"><div class="skeleton skeleton-line skeleton-line--lg skeleton-line--short"></div><div class="skeleton skeleton-line skeleton-line--sm skeleton-line--mid"></div></div>
            <div class="skeleton-kpi"><div class="skeleton skeleton-line skeleton-line--lg skeleton-line--short"></div><div class="skeleton skeleton-line skeleton-line--sm skeleton-line--mid"></div></div>
          </div>
        </div>
        <div class="skeleton-bento-grid">
          <div class="skeleton-card">
            <div class="skeleton skeleton-title"></div>
            <div class="skeleton skeleton-line skeleton-line--mid"></div>
            <div class="skeleton skeleton-line skeleton-line--full" style="height:120px;border-radius:16px;"></div>
          </div>
          <div class="skeleton-card">
            <div class="skeleton skeleton-title"></div>
            <div class="skeleton skeleton-note"></div>
          </div>
        </div>
      </div>
    `;
  }
  if (preset === 'kpis') {
    const kn = Math.max(1, Math.min(12, Number(count) || 4));
    return `<div class="skeleton-kpi-grid" aria-busy="true">${Array.from({ length: kn }, () => `
      <div class="skeleton-kpi">
        <div class="skeleton skeleton-avatar skeleton-avatar--sm"></div>
        <div class="skeleton skeleton-line skeleton-line--short"></div>
        <div class="skeleton skeleton-line skeleton-line--lg skeleton-line--mid"></div>
      </div>
    `).join('')}</div>`;
  }
  if (preset === 'table') {
    const tn = Math.max(1, Math.min(12, Number(count) || 5));
    return `<div class="skeleton-table" aria-busy="true">${Array.from({ length: tn }, () => `
      <div class="skeleton-table-row">
        <div class="skeleton skeleton-line skeleton-line--mid"></div>
        <div class="skeleton skeleton-line skeleton-line--full"></div>
        <div class="skeleton skeleton-pill"></div>
        <div class="skeleton skeleton-line skeleton-line--short"></div>
      </div>
    `).join('')}</div>`;
  }
  if (preset === 'list') {
    return `<div style="display:flex;flex-direction:column;gap:10px;" aria-busy="true">${Array.from({ length: n }, () => `
      <div class="skeleton-card" style="flex-direction:row;align-items:center;padding:14px 18px;">
        <div class="skeleton skeleton-avatar"></div>
        <div style="flex:1;display:flex;flex-direction:column;gap:8px;">
          <div class="skeleton skeleton-line skeleton-line--mid"></div>
          <div class="skeleton skeleton-line skeleton-line--sm skeleton-line--short"></div>
        </div>
      </div>
    `).join('')}</div>`;
  }
  if (preset === 'mural') {
    return `<div class="mural-feed__list" aria-busy="true">${Array.from({ length: n }, () => `
      <div class="skeleton-note" style="flex:1 1 240px;min-width:220px;"></div>
    `).join('')}</div>`;
  }
  if (preset === 'profile') {
    return `
      <div class="skeleton-card" aria-busy="true">
        <div style="display:flex;align-items:center;gap:14px;">
          <div class="skeleton skeleton-avatar skeleton-avatar--lg"></div>
          <div style="flex:1;display:flex;flex-direction:column;gap:8px;">
            <div class="skeleton skeleton-title"></div>
            <div class="skeleton skeleton-line skeleton-line--sm skeleton-line--short"></div>
          </div>
        </div>
        <div class="skeleton skeleton-line skeleton-line--full"></div>
        <div class="skeleton skeleton-line skeleton-line--mid"></div>
        <div class="skeleton skeleton-line skeleton-line--full"></div>
        <div class="skeleton skeleton-line skeleton-line--short"></div>
      </div>
    `;
  }
  return `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:14px;" aria-busy="true">${Array.from({ length: n }, () => `
    <div class="skeleton-card">
      <div class="skeleton skeleton-title"></div>
      <div class="skeleton skeleton-line skeleton-line--full"></div>
      <div class="skeleton skeleton-line skeleton-line--mid"></div>
      <div class="skeleton skeleton-btn"></div>
    </div>
  `).join('')}</div>`;
}

function renderSkeleton(target, preset = 'cards', count = 3) {
  const el = typeof target === 'string' ? document.querySelector(target) : target;
  if (!el) return null;
  el.setAttribute('aria-busy', 'true');
  el.innerHTML = skeletonHtml(preset, count);
  return el;
}

function clearSkeleton(target) {
  const el = typeof target === 'string' ? document.querySelector(target) : target;
  if (!el) return;
  el.removeAttribute('aria-busy');
  if (el.querySelector(':scope > .skeleton-bento, :scope > .skeleton-kpi-grid, :scope > .skeleton-table, :scope > .skeleton-card, :scope > .skeleton-note')) {
    el.innerHTML = '';
  }
}

window.skeletonHtml = skeletonHtml;
window.renderSkeleton = renderSkeleton;
window.clearSkeleton = clearSkeleton;

/* ===== Tooltip Manager (Juris) ===== */
(function initJurisTooltip() {
  let tipEl = null;
  let activeTarget = null;

  function ensureTip() {
    if (!tipEl || !document.body.contains(tipEl)) {
      tipEl = document.getElementById('jrTooltip');
      if (!tipEl) {
        tipEl = document.createElement('div');
        tipEl.id = 'jrTooltip';
        tipEl.setAttribute('role', 'tooltip');
        tipEl.setAttribute('aria-hidden', 'true');
        document.body.appendChild(tipEl);
      }
    }
    return tipEl;
  }

  function resolveTarget(node) {
    if (!(node instanceof Element)) return null;
    const direct = node.closest('[data-tooltip], [title]');
    if (direct) return direct;
    const collapsedNav = node.closest('.sidebar.collapsed .nav-item');
    if (collapsedNav) return collapsedNav;
    return null;
  }

  function getTooltipText(el) {
    if (!el) return '';
    const nativeTitle = el.getAttribute('title');
    if (nativeTitle) {
      el.setAttribute('data-tooltip', nativeTitle);
      if (!el.getAttribute('aria-label')) el.setAttribute('aria-label', nativeTitle);
      el.removeAttribute('title');
    }
    const explicit = el.getAttribute('data-tooltip');
    if (explicit) return explicit;
    if (el.matches('.sidebar.collapsed .nav-item')) {
      return el.querySelector('.nav-label')?.textContent?.trim() || '';
    }
    return '';
  }

  function positionTip(target, preferred) {
    const tip = ensureTip();
    const tr = target.getBoundingClientRect();
    const gap = 10;
    const pad = 8;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    tip.style.left = '-9999px';
    tip.style.top = '-9999px';
    const br = tip.getBoundingClientRect();

    let pos = preferred || (target.matches('.sidebar.collapsed .nav-item') ? 'right' : 'top');
    if (pos === 'top' && tr.top - br.height - gap < pad) pos = 'bottom';
    else if (pos === 'bottom' && tr.bottom + br.height + gap > vh - pad) pos = 'top';
    else if (pos === 'left' && tr.left - br.width - gap < pad) pos = 'right';
    else if (pos === 'right' && tr.right + br.width + gap > vw - pad) pos = 'left';

    let top = 0;
    let left = 0;
    if (pos === 'bottom') {
      top = tr.bottom + gap;
      left = tr.left + (tr.width - br.width) / 2;
    } else if (pos === 'left') {
      top = tr.top + (tr.height - br.height) / 2;
      left = tr.left - br.width - gap;
    } else if (pos === 'right') {
      top = tr.top + (tr.height - br.height) / 2;
      left = tr.right + gap;
    } else {
      pos = 'top';
      top = tr.top - br.height - gap;
      left = tr.left + (tr.width - br.width) / 2;
    }

    left = Math.max(pad, Math.min(left, vw - br.width - pad));
    top = Math.max(pad, Math.min(top, vh - br.height - pad));

    tip.dataset.pos = pos;
    tip.style.left = `${Math.round(left)}px`;
    tip.style.top = `${Math.round(top)}px`;
  }

  function show(target, textOverride, preferredPos) {
    if (!target || !document.body) return;
    const txt = textOverride != null ? String(textOverride).trim() : getTooltipText(target);
    if (!txt) {
      hide();
      return;
    }
    const tip = ensureTip();
    activeTarget = target;
    tip.textContent = txt;
    positionTip(target, preferredPos || target.getAttribute('data-tooltip-pos'));
    tip.setAttribute('aria-hidden', 'false');
    tip.classList.add('is-visible');
  }

  function hide() {
    activeTarget = null;
    if (!tipEl) return;
    tipEl.classList.remove('is-visible');
    tipEl.setAttribute('aria-hidden', 'true');
  }

  function bind() {
    document.addEventListener('mouseover', (e) => {
      const target = resolveTarget(e.target);
      if (!target) return;
      if (target === activeTarget) return;
      show(target);
    });
    document.addEventListener('mouseout', (e) => {
      if (!activeTarget) return;
      const related = e.relatedTarget;
      if (related instanceof Node && activeTarget.contains(related)) return;
      hide();
    });
    document.addEventListener('focusin', (e) => {
      const target = resolveTarget(e.target);
      if (target) show(target);
    });
    document.addEventListener('focusout', () => hide());
    document.addEventListener('pointerdown', hide, { passive: true });
    window.addEventListener('scroll', hide, { capture: true, passive: true });
    window.addEventListener('resize', hide, { passive: true });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') hide();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bind, { once: true });
  } else {
    bind();
  }

  window.JurisTooltip = { show, hide };
})();


/* ===== Theme Switcher (Claro / Escuro / Clean) ===== */
(function initJurisTheme() {
  const KEY = 'soublu_ui_theme';
  const VALID = ['light', 'dark', 'clean'];
  const LABELS = {
    light: 'Claro',
    dark: 'Escuro',
    clean: 'Clean',
  };
  const ICONS = {
    light: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><line x1="12" y1="2" x2="12" y2="4"/><line x1="12" y1="20" x2="12" y2="22"/><line x1="4.93" y1="4.93" x2="6.34" y2="6.34"/><line x1="17.66" y1="17.66" x2="19.07" y2="19.07"/><line x1="2" y1="12" x2="4" y2="12"/><line x1="20" y1="12" x2="22" y2="12"/><line x1="6.34" y1="17.66" x2="4.93" y2="19.07"/><line x1="19.07" y1="4.93" x2="17.66" y2="6.34"/></svg>',
    dark: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>',
    clean: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.9 4.7L18.5 9.5l-4.6 1.8L12 16l-1.9-4.7L5.5 9.5l4.6-1.8L12 3z"/><path d="M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15z"/></svg>',
  };

  let _animTimer = null;
  let _transTimer = null;

  function readSaved() {
    try {
      const saved = localStorage.getItem(KEY);
      if (VALID.includes(saved)) return saved;
    } catch (_) { /* noop */ }
    return 'light';
  }

  function nextOf(theme) {
    const idx = VALID.indexOf(theme);
    return VALID[(idx + 1) % VALID.length];
  }

  function updateButton(theme, animate) {
    const btn = document.getElementById('jurisThemeSwitcher');
    if (!btn) return;
    const nextMode = nextOf(theme);
    const tip = `Tema: ${LABELS[theme]} (clique para ${LABELS[nextMode]})`;
    btn.dataset.themeMode = theme;
    btn.setAttribute('aria-label', tip);
    btn.setAttribute('data-tooltip', tip);

    const iconEl = btn.querySelector('.theme-toggle-btn__icon');
    if (iconEl) iconEl.innerHTML = ICONS[theme];

    if (animate) {
      clearTimeout(_animTimer);
      btn.classList.remove('is-animating');
      void btn.offsetWidth;
      btn.classList.add('is-animating');
      _animTimer = setTimeout(() => btn.classList.remove('is-animating'), 440);
    }

    if (btn.matches(':hover') && window.JurisTooltip && typeof window.JurisTooltip.show === 'function') {
      window.JurisTooltip.show(btn, tip);
    }
  }

  function applyTheme(theme, { notify = false, persist = true, animate = false } = {}) {
    const next = VALID.includes(theme) ? theme : 'light';
    if (animate) {
      clearTimeout(_transTimer);
      document.documentElement.classList.add('theme-transitioning');
      _transTimer = setTimeout(() => document.documentElement.classList.remove('theme-transitioning'), 280);
    }
    document.documentElement.setAttribute('data-theme', next);
    if (persist) {
      try { localStorage.setItem(KEY, next); } catch (_) { /* noop */ }
    }
    updateButton(next, animate);
    if (notify && typeof window.showToast === 'function') {
      window.showToast(`Tema ${LABELS[next]} ativado`, 'info', 2000);
    }
    return next;
  }

  // Aplica imediatamente para evitar flash antes do DOMContentLoaded
  applyTheme(readSaved(), { notify: false, persist: false, animate: false });

  function mountSwitcher() {
    if (document.getElementById('jurisThemeSwitcher')) {
      updateButton(readSaved(), false);
      return;
    }
    const topbar = document.querySelector('.topbar');
    if (!topbar) return;
    let host = topbar.querySelector('.topbar-actions, .topbar-right');
    if (!host) {
      host = document.createElement('div');
      host.className = 'topbar-actions';
      topbar.appendChild(host);
    }

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'jurisThemeSwitcher';
    btn.className = 'theme-toggle-btn';
    btn.innerHTML = '<span class="theme-toggle-btn__icon" aria-hidden="true"></span>';
    btn.addEventListener('click', () => {
      const cur = window.JurisTheme.get();
      applyTheme(nextOf(cur), { notify: true, persist: true, animate: true });
    });

    host.insertBefore(btn, host.firstChild);
    updateButton(readSaved(), false);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountSwitcher, { once: true });
  } else {
    mountSwitcher();
  }

  window.addEventListener('storage', (e) => {
    if (e.key === KEY && VALID.includes(e.newValue)) {
      applyTheme(e.newValue, { notify: false, persist: false, animate: true });
    }
  });

  window.JurisTheme = {
    get: () => document.documentElement.getAttribute('data-theme') || readSaved(),
    set: (mode) => applyTheme(mode, { notify: true, persist: true, animate: true }),
    cycle: () => {
      const cur = window.JurisTheme.get();
      return applyTheme(nextOf(cur), { notify: true, persist: true, animate: true });
    },
  };
})();


/* ===== Sidebar Animated Scroll FX (sem scrollbar nativo + inércia fluida) ===== */
(function initSidebarScrollFx() {
  function attach() {
    const sidebar = document.querySelector('.sidebar');
    const nav = sidebar?.querySelector('.sidebar-nav');
    if (!sidebar || !nav || sidebar.dataset.scrollFxBound) return;
    sidebar.dataset.scrollFxBound = '1';

    const rail = document.createElement('div');
    rail.className = 'sidebar-scroll-rail';
    rail.setAttribute('aria-hidden', 'true');
    const thumb = document.createElement('div');
    thumb.className = 'sidebar-scroll-thumb';
    rail.appendChild(thumb);
    sidebar.appendChild(rail);

    const hint = document.createElement('button');
    hint.type = 'button';
    hint.className = 'sidebar-scroll-hint';
    hint.setAttribute('aria-label', 'Rolar menu para baixo');
    hint.setAttribute('data-tooltip', 'Mais itens abaixo');
    hint.setAttribute('data-tooltip-pos', 'right');
    hint.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>';
    sidebar.appendChild(hint);

    let scrollHideTimer = null;
    let targetTop = nav.scrollTop;
    let rafId = null;

    function maxScrollOf() {
      return Math.max(0, nav.scrollHeight - nav.clientHeight);
    }

    function sync(showRail) {
      const sh = nav.scrollHeight;
      const ch = nav.clientHeight;
      const st = nav.scrollTop;
      const maxScroll = Math.max(0, sh - ch);
      const canScroll = maxScroll > 6;

      nav.classList.toggle('has-scroll-top', canScroll && st > 8);
      nav.classList.toggle('has-scroll-bottom', canScroll && st < maxScroll - 8);
      hint.classList.toggle('is-visible', canScroll && st < maxScroll - 14);

      if (canScroll) {
        const railH = rail.clientHeight || Math.max(120, ch - 24);
        const thumbH = Math.max(24, Math.min(42, (ch / sh) * railH * 0.28));
        const ratio = maxScroll > 0 ? st / maxScroll : 0;
        const y = Math.round(ratio * (railH - thumbH));
        thumb.style.height = `${Math.round(thumbH)}px`;
        thumb.style.transform = `translate3d(0, ${y}px, 0)`;
      }

      if (showRail && canScroll) {
        sidebar.classList.add('is-nav-scrolling');
        clearTimeout(scrollHideTimer);
        scrollHideTimer = setTimeout(() => {
          sidebar.classList.remove('is-nav-scrolling');
        }, 700);
      }
    }

    function stepSmoothScroll() {
      const maxScroll = maxScrollOf();
      targetTop = Math.max(0, Math.min(maxScroll, targetTop));
      const diff = targetTop - nav.scrollTop;
      if (Math.abs(diff) < 0.5) {
        nav.scrollTop = targetTop;
        rafId = null;
        sync(true);
        return;
      }
      nav.scrollTop += diff * 0.16;
      sync(true);
      rafId = requestAnimationFrame(stepSmoothScroll);
    }

    function glideBy(delta) {
      if (!rafId) targetTop = nav.scrollTop;
      targetTop = Math.max(0, Math.min(maxScrollOf(), targetTop + delta));
      if (!rafId) rafId = requestAnimationFrame(stepSmoothScroll);
    }

    nav.addEventListener('wheel', (e) => {
      if (maxScrollOf() <= 6) return;
      e.preventDefault();
      const delta = e.deltaMode === 1 ? e.deltaY * 28 : e.deltaY * 0.85;
      glideBy(delta);
    }, { passive: false });

    hint.addEventListener('click', () => glideBy(160));
    nav.addEventListener('scroll', () => {
      if (!rafId) targetTop = nav.scrollTop;
      sync(true);
    }, { passive: true });
    window.addEventListener('resize', () => sync(false), { passive: true });
    const mo = new MutationObserver(() => requestAnimationFrame(() => sync(false)));
    mo.observe(nav, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class'] });
    requestAnimationFrame(() => sync(false));
    setTimeout(() => sync(false), 350);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', attach, { once: true });
  } else {
    attach();
  }
})();

/* Calendario pessoal: link comum a todos os perfis; permissoes validadas pela API. */
(function () {
  function addCalendarLink() {
    const nav = document.querySelector('#sidebar .sidebar-nav, #finSidebarNav, .sidebar-nav');
    if (!nav || document.getElementById('navCalendar')) return;
    const link = document.createElement('a');
    link.id = 'navCalendar';
    link.className = 'nav-item calendar-nav';
    link.href = typeof Auth !== 'undefined' && typeof Auth.pageHref === 'function' ? Auth.pageHref('calendario.html') : (location.pathname.includes('/pages/') ? 'calendario.html' : 'pages/calendario.html');
    const icon = document.createElement('span');
    icon.className = 'nav-icon';
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = '▦';
    const label = document.createElement('span');
    label.textContent = 'Calendário';
    link.append(icon, label);
    nav.append(link);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', addCalendarLink, { once: true });
  else addCalendarLink();
})();
