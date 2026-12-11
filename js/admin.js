/* =============================================
   SOU + BLU – Admin/Master Dashboard v3
   Master: vê tudo (todos admins, equipes, saques)
   Admin:  vê só sua equipe
   ============================================= */

const _DB_LOAD_ERROR =
  'Scripts da camada de dados não carregaram (ex.: js/db.js). Pressione F12 → Rede e Console: verifique 404 ou erros em js/db.js e js/config.js e atualize com Ctrl+F5. Abrir arquivo direto no disco exige servidor local ou publicação (ex.: soumaisblu.com.br).';

function _peekDB() {
  if (window.DB && typeof window.DB.init === 'function') return window.DB;
  if (typeof DB !== 'undefined' && DB && typeof DB.init === 'function') {
    window.DB = DB;
    return DB;
  }
  return null;
}

async function _requireDB(maxWaitMs = 9000) {
  const deadline = Date.now() + maxWaitMs;
  let db = _peekDB();
  if (db) return db;
  while (Date.now() < deadline) {
    db = _peekDB();
    if (db) return db;
    await new Promise(r => setTimeout(r, 50));
  }
  if (typeof window._SOUBLU_injectDbIfMissing === 'function') {
    try { await window._SOUBLU_injectDbIfMissing(); } catch (e) { /* noop */ }
  }
  const d2 = Date.now() + 6000;
  while (Date.now() < d2) {
    db = _peekDB();
    if (db) return db;
    await new Promise(r => setTimeout(r, 50));
  }
  return null;
}

/** Carrega script sob demanda — evita parse/exec no boot e reduz pressão no DOM principal. */
const _scriptInflight = new Map();
function ensureScript(src) {
  const url = String(src || '');
  if (!url) return Promise.resolve();
  const abs = url.startsWith('http') || url.startsWith('/')
    ? url
    : (url.startsWith('../') ? url : '../' + url.replace(/^\//, ''));
  const existing = document.querySelector(`script[data-ensure-src="${abs}"]`)
    || document.querySelector(`script[src="${abs}"]`)
    || document.querySelector(`script[src*="${url.split('/').pop()}"]`);
  if (existing) {
    if (existing.dataset.loaded === '1' || existing.getAttribute('data-loaded') === '1') return Promise.resolve();
    return new Promise((resolve, reject) => {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Falha ao carregar ' + abs)), { once: true });
    });
  }
  if (_scriptInflight.has(abs)) return _scriptInflight.get(abs);
  const p = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = abs.includes('?') ? abs : abs + '?v=rank-export1';
    s.defer = true;
    s.dataset.ensureSrc = abs;
    s.onload = () => { s.dataset.loaded = '1'; resolve(); };
    s.onerror = () => reject(new Error('Falha ao carregar ' + abs));
    document.head.appendChild(s);
  });
  _scriptInflight.set(abs, p);
  return p.finally(() => { /* keep resolved promise cached via dataset */ });
}
window.ensureScript = ensureScript;

async function ensureXlsx() {
  if (typeof XLSX !== 'undefined') return;
  await ensureScript('https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js');
  if (typeof XLSX === 'undefined') throw new Error('SheetJS não carregou.');
}
window.ensureXlsx = ensureXlsx;

/** Scripts de seção — só entram no DOM/rede quando a nav precisa. */
async function ensureSectionScripts(sec) {
  const map = {
    secPartners: ['../js/partners.js', '../js/fontedata.js'],
    secPartnerOps: ['../js/partners.js', '../js/partner-ops.js', '../js/fontedata.js'],
    secStore: ['../js/store-shop.js'],
    secProducts: ['../js/store-shop.js'],
    secOrders: ['../js/store-shop.js'],
    secSimulacao: ['../js/simulacao.js'],
    secTimIndicacao: ['../js/tim.js'],
    secTimEsteira: ['../js/tim.js'],
    secContestacao: ['../js/contestacao.js'],
    secFiscalParceiro: ['../js/fiscal-parceiro.js'],
    secTrainings: ['../js/trainings.js?v=trn20261211a'],
    secTrainingsManage: ['../js/trainings.js?v=trn20261211a'],
    secTrainingsRh: ['../js/trainings.js?v=trn20261211a'],
    secFornecedorFinanceiro: ['../js/fornecedor-financeiro.js'],
    secContaCorrente: ['../js/conta-corrente.js?v=cc-money1'],
    secContaCorrenteGestao: ['../js/conta-corrente.js?v=cc-money1'],
    secWithdrawals: ['../js/withdrawal-flow.js'],
    secRanking: ['../js/sales-ranking.js?v=rank20261207f', '../js/br-holidays.js?v=rank-export1', '../js/attendance-penalty.js?v=rank-export1', '../js/vendor-tier-points.js?v=rank-export1'],
    secCreateProposal: ['../js/masterProposal.js?v=prop-modal3', '../js/fontedata.js'],
    secPartnersForm: ['../js/fontedata.js'],
  };
  const list = map[sec] || [];
  for (const src of list) {
    await ensureScript(src);
  }
}
window.ensureSectionScripts = ensureSectionScripts;

let ADMIN_ID         = null;
let IS_MASTER        = false;
let IS_GERENTE       = false; // master restrito sem financeiro
let IS_SUPERVISOR    = false;
let IS_SUP_BACKOFFICE= false; // supervisor de backoffice
let IS_FINANCIAL     = false;
let IS_RH            = false;
let IS_BACKOFFICE    = false;
let IS_OPERACIONAL   = false;
let IS_VENDEDOR_ADM  = false; // vendedor que acessa admin por privilégio
let IS_PORTARIA      = false; // recepção / setor administrativo
let IS_DIRETORIA     = false;
let IS_JURIDICO      = false;
let IS_OUVIDORIA     = false;
let IS_FUNDA         = false; // Rodrigo Orlando / fundador
let IS_DESENVOLVEDOR = false; // líder técnico do departamento Desenvolvimento
let IS_PARCEIRO      = false; // parceiro externo — supervisor limitado + equipe própria
let PARTNER_ROOT_ID  = null; // id do usuário parceiro dono da equipe
let IS_PARTNER_STAFF = false; // vendedor/rh/financeiro/operacional sob um parceiro
let CAN_EMPLOYEES_PANEL = false; // master, dev, RH, financeiro (+ sup. backoffice)
/** Master edita equipe de um parceiro específico (cadastro via Parceiros). */
let _empPartnerRootOverride = null;

/** Copia flags do financeiro-boot (window.*) para as variáveis usadas por renderWithdrawalsTable, saldo, etc. */
function syncFinanceiroRoleGlobals() {
  if (!window.SOUBLU_FINANCEIRO_PAGE) return;
  ADMIN_ID = window.ADMIN_ID ?? ADMIN_ID;
  IS_MASTER = !!window.IS_MASTER;
  IS_FUNDA = !!window.IS_FUNDA;
  IS_FINANCIAL = !!window.IS_FINANCIAL;
  IS_RH = !!window.IS_RH;
  IS_GERENTE = !!window.IS_GERENTE;
  IS_SUPERVISOR = !!window.IS_SUPERVISOR;
  IS_SUP_BACKOFFICE = !!window.IS_SUP_BACKOFFICE;
  IS_BACKOFFICE = !!window.IS_BACKOFFICE;
  IS_OPERACIONAL = !!window.IS_OPERACIONAL;
  IS_VENDEDOR_ADM = !!window.IS_VENDEDOR_ADM;
  IS_PORTARIA = !!window.IS_PORTARIA;
  IS_DIRETORIA = !!window.IS_DIRETORIA;
  IS_DESENVOLVEDOR = !!window.IS_DESENVOLVEDOR;
  IS_PARCEIRO = !!window.IS_PARCEIRO;
  PARTNER_ROOT_ID = window.PARTNER_ROOT_ID ?? null;
  IS_PARTNER_STAFF = !!window.IS_PARTNER_STAFF;
  CAN_EMPLOYEES_PANEL = !!window.CAN_EMPLOYEES_PANEL;
}
window.syncFinanceiroRoleGlobals = syncFinanceiroRoleGlobals;

function getEffectivePartnerRootId() {
  return _empPartnerRootOverride || PARTNER_ROOT_ID || null;
}

/** Funcionários SOU+BLU internos: cadastro completo só no módulo RH (não duplicar no master). */
function employeesManagedInRhHub() {
  if (PARTNER_ROOT_ID || getEffectivePartnerRootId()) return false;
  return IS_MASTER || IS_FUNDA || IS_RH || IS_FINANCIAL || IS_GERENTE
    || IS_DESENVOLVEDOR || IS_DIRETORIA || IS_SUP_BACKOFFICE;
}

/** Equipe SOU+BLU (não rede de parceiros). */
function _isCompanyInternalUser() {
  return !PARTNER_ROOT_ID && !IS_PARCEIRO;
}

/** Dashboard / visão global da empresa — todos internos, exceto parceiros e supervisores comerciais. */
function _hasCompanyWideDashboard() {
  if (!_isCompanyInternalUser()) return false;
  return IS_MASTER || IS_FUNDA || IS_GERENTE || IS_FINANCIAL || IS_RH || IS_DIRETORIA
    || IS_DESENVOLVEDOR || IS_SUP_BACKOFFICE || IS_BACKOFFICE
    || IS_OPERACIONAL || IS_VENDEDOR_ADM || IS_OUVIDORIA;
}

/** Supervisor comercial (não backoffice) — escopo da própria equipe. */
function _isCommercialSupervisor() {
  return IS_SUPERVISOR && !IS_SUP_BACKOFFICE && !PARTNER_ROOT_ID;
}

/** Rede parceira (gestor ou equipe) — nunca vê faturamento por equipe. */
function _isPartnerOrgUser() {
  if (IS_PARCEIRO) return true;
  if (PARTNER_ROOT_ID || getEffectivePartnerRootId()) return true;
  const r = String(typeof Auth !== 'undefined' && Auth.getSession ? Auth.getSession()?.role : '').toLowerCase();
  return r === 'parceiro';
}

/** Gráfico de faturamento: supervisores internos e cargos acima — nunca parceiros. */
function _canViewTeamBillingChart() {
  if (_isPartnerOrgUser()) return false;
  return IS_SUPERVISOR
    || IS_MASTER || IS_FUNDA || IS_GERENTE || IS_FINANCIAL || IS_RH
    || IS_DIRETORIA || IS_DESENVOLVEDOR;
}

/** Supervisores que representam a mesma equipe comercial (várias supervisoras, um time). */
const _SUPERVISOR_TEAM_MERGE_GROUPS = [
  {
    label: 'Ana Bela, Anabela & Viviane',
    shortLabel: 'ANA BELA / VIVIANE',
    nameKeys: ['ana bela', 'anabela', 'viviane'],
    standaloneKeys: ['ana'],
  },
];

function _normSupervisorNameKey(name) {
  return String(name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

function _supervisorMergeGroup(supName) {
  const n = _normSupervisorNameKey(supName);
  for (const g of _SUPERVISOR_TEAM_MERGE_GROUPS) {
    if (g.standaloneKeys?.some((k) => n === k)) return g;
    if (g.nameKeys.some((k) => n.includes(k))) return g;
  }
  return null;
}

function _supervisorMergeGroupLabel(supName) {
  return _supervisorMergeGroup(supName)?.label || null;
}

/** IDs das supervisoras que compartilham o mesmo time (inclui a logada). */
async function _resolveMergedSupervisorAdminIds(adminId, userName) {
  const group = _supervisorMergeGroup(userName);
  if (!group) return [adminId].filter(Boolean);
  if (!_allUsersCache?.length) {
    _allUsersCache = await DB.getAllUsers().catch(() => []);
  }
  const ids = new Set([adminId].filter(Boolean));
  (_allUsersCache || []).forEach((u) => {
    if (String(u?.role || '').toLowerCase() !== 'supervisor') return;
    if (_supervisorMergeGroup(u.name) === group) ids.add(u.id);
  });
  return [...ids];
}

/** Vendedores + supervisoras do time unificado (grupo mesclado). */
async function _getMergedTeamScopeIds() {
  const session = typeof Auth !== 'undefined' ? Auth.getSession() : null;
  const adminIds = await _resolveMergedSupervisorAdminIds(ADMIN_ID, session?.name);
  const parts = await Promise.all(adminIds.map((id) => DB.getTeamMemberIds(id).catch(() => [])));
  const ids = new Set([ADMIN_ID, window.USER_ADMIN_ID, ...adminIds].filter(Boolean));
  parts.flat().forEach((id) => ids.add(id));
  return [...ids];
}

async function _getMergedTeamMemberIds() {
  return _getMergedTeamScopeIds();
}

async function _getMergedTeamEmployees() {
  const session = typeof Auth !== 'undefined' ? Auth.getSession() : null;
  const adminIds = await _resolveMergedSupervisorAdminIds(ADMIN_ID, session?.name);
  const parts = await Promise.all(adminIds.map((id) => DB.getEmployeesByAdmin(id).catch(() => [])));
  const seen = new Set();
  const merged = [];
  parts.flat().forEach((e) => {
    if (e?.id && !seen.has(e.id)) {
      seen.add(e.id);
      merged.push(e);
    }
  });
  return merged;
}

window._isCommercialSupervisor = _isCommercialSupervisor;
window._canViewTeamBillingChart = _canViewTeamBillingChart;
window._resolveMergedSupervisorAdminIds = _resolveMergedSupervisorAdminIds;
window._getMergedTeamScopeIds = _getMergedTeamScopeIds;
window._getMergedTeamMemberIds = _getMergedTeamMemberIds;
window._getMergedTeamEmployees = _getMergedTeamEmployees;

/** RH grava objeto com todos false quando nenhuma caixa está marcada — não deve zerar perfil Admin/Master. */
function _effectiveAdminPerms(role, raw) {
  const p = raw && typeof raw === 'object' ? { ...raw } : {};
  const r = String(role || '').toLowerCase();
  const privileged = new Set([
    'master', 'fundador', 'gerente', 'gerencia', 'admin',
    'financeiro', 'financial', 'rh', 'diretoria', 'desenvolvedor',
  ]);
  if (!privileged.has(r)) return p;
  const keys = Object.keys(p);
  if (!keys.length) return {};
  if (keys.every((k) => p[k] === false)) return {};
  return p;
}

function goToRhFuncionarios(editId) {
  let href = typeof Auth !== 'undefined' && Auth.rhManagerPageHrefFresh
    ? Auth.rhManagerPageHrefFresh()
    : (typeof Auth !== 'undefined' && Auth.rhManagerPageHref
      ? Auth.rhManagerPageHref()
      : 'pages/rh-manager.html');
  href += `${href.includes('?') ? '&' : '?'}tab=funcionario`;
  if (editId) href += `&edit=${encodeURIComponent(editId)}`;
  window.location.href = href;
}
window.goToRhFuncionarios = goToRhFuncionarios;

function partnerCan(key) {
  if (!IS_PARCEIRO || typeof PartnerPerms === 'undefined') return false;
  return PartnerPerms.can(window._PARTNER_PERMS, key);
}

/** Papéis da equipe vinculada a um parceiro (não SOU+BLU interno). */
function isPartnerOrgStaffRole(role) {
  const r = String(role || '').toLowerCase();
  return ['vendedor', 'backoffice', 'operacional', 'sup_backoffice', 'rh', 'financeiro', 'financial', 'employee'].includes(r);
}

function partnerOrgCan(key) {
  if (!PARTNER_ROOT_ID) return false;
  if (typeof PartnerPerms === 'undefined') return false;
  const s = Auth.getSession();
  const r = String(s?.role || '').toLowerCase();
  if (IS_PARCEIRO) return PartnerPerms.can(window._PARTNER_PERMS, key);
  if (isPartnerOrgStaffRole(r)) return PartnerPerms.canForStaff(window._PARTNER_PERMS, r, key);
  return PartnerPerms.can(window._PARTNER_PERMS, key);
}
window.partnerOrgCan = partnerOrgCan;

/** Parceiro (gestor) ou equipe autorizada — cadastro de vendedores/backoffice do parceiro. */
function canManagePartnerTeam() {
  if (_empPartnerRootOverride && (IS_MASTER || IS_FUNDA || IS_GERENTE || IS_RH || IS_FINANCIAL)) return true;
  const root = PARTNER_ROOT_ID;
  if (!root) return false;
  if (IS_PARCEIRO) return true;
  const s = Auth.getSession();
  const r = String(s?.role || '').toLowerCase();
  if (r === 'sup_backoffice' && partnerOrgCan('cadastrar_funcionario')) return true;
  if ((r === 'operacional' || r === 'backoffice') && partnerOrgCan('cadastrar_funcionario')) return true;
  return false;
}

function _userBelongsToPartnerRoot(user, partnerRootId) {
  if (!user || !partnerRootId) return false;
  const root = String(partnerRootId);
  if (String(user.id) === root) return true;
  if (String(user.partner_root_id || '') === root) return true;
  if (String(user.admin_id || '') === root) return true;
  return false;
}

async function openPartnerTeamManage(partnerUserId) {
  if (!partnerUserId) return;
  if (!(IS_MASTER || IS_FUNDA || IS_GERENTE || IS_RH || IS_FINANCIAL || IS_PARCEIRO)) {
    showToast('Sem permissão para cadastrar equipe do parceiro.', 'error');
    return;
  }
  try {
    if (typeof ensureScript === 'function') await ensureScript('../js/partners.js');
  } catch (_) { /* PartnerPerms opcional no modal */ }

  _empPartnerRootOverride = String(partnerUserId);
  window._keepPartnerTeamOverride = true;
  const empSub = document.getElementById('empPageSubtitle');
  const prt = await DB.getPartnerByUserId(partnerUserId).catch(() => null);
  const u = await DB.getUser(partnerUserId).catch(() => null);
  if (empSub) {
    const nome = prt?.razao_social || u?.name || 'parceiro';
    empSub.textContent = `Equipe de ${nome} — vendedores, backoffice e operacional`;
  }

  // Garante a seção visível (menu Funcionários fica oculto p/ master/fundador no hub RH).
  document.querySelectorAll('.section').forEach((s) => s.classList.remove('active'));
  document.getElementById('secEmployees')?.classList.add('active');
  const tb = document.getElementById('topbarTitle');
  if (tb) tb.textContent = 'Equipe do parceiro';

  await renderEmployeesTable();
  showToast('Equipe do parceiro carregada. Use Editar na lista ou + Adicionar.', 'info', 4500);
}
window.openPartnerTeamManage = openPartnerTeamManage;
window._userBelongsToPartnerRoot = _userBelongsToPartnerRoot;

function _applyPortariaNavExtras() {
  if (!IS_PORTARIA) return;
  if (window.BolaoCopa && typeof BolaoCopa.ensureDom === 'function') {
    try { BolaoCopa.ensureDom(); } catch (e) { console.warn('[admin] BolaoCopa.ensureDom', e); }
  }
  document.querySelectorAll(
    '.leads-manager-nav, #navMonitoriaAtendimento, [href*="leads-manager"], [href*="leads-employee"]'
  ).forEach((el) => {
    el.style.display = 'none';
  });
  document.querySelectorAll('.bolao-copa-nav, #navBolaoCopa').forEach((el) => {
    el.style.display = '';
  });
  const secBolao = document.getElementById('secBolaoCopa');
  if (secBolao) secBolao.style.display = '';
}

/** Aplica visibilidade do menu lateral (Gestão / Relatórios) conforme permissões calculadas no boot. */
function _wireLeadsManagerNav() {
  const href = typeof Auth !== 'undefined' && Auth.leadsManagerPageHref
    ? Auth.leadsManagerPageHref()
    : 'pages/leads-manager.html';
  document.querySelectorAll('.leads-manager-nav').forEach(el => {
    if (el.tagName === 'A') {
      el.href = href;
      return;
    }
    el.onclick = (e) => {
      e.preventDefault();
      window.location.href = href;
    };
  });
}

/** Rede SAK — única parceira autorizada a ver Clube de Benefícios. */
function _isSakPartnerNetwork() {
  const norm = (v) => String(v || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();
  const razao = norm(window.PARTNER_RAZAO_SOCIAL || '');
  if (razao.includes('SAK') && razao.includes('CADASTRAIS')) return true;
  const s = typeof Auth !== 'undefined' && Auth.getSession ? Auth.getSession() : null;
  const name = norm(s?.name || '');
  if (name.includes('SAK') && name.includes('CADASTRAIS')) return true;
  const email = String(s?.email || '').toLowerCase();
  if (email.includes('@sakpromotora.') || email.includes('@sakservicos.') || email.includes('@sak.')) return true;
  return false;
}
window._isSakPartnerNetwork = _isSakPartnerNetwork;

/** Clube no sidebar: interno SOU+BLU ok; parceiros só SAK. */
function _canShowClubeBeneficiosNav() {
  const s = typeof Auth !== 'undefined' && Auth.getSession ? Auth.getSession() : null;
  const role = String(s?.role || '').toLowerCase();
  if (['master', 'fundador', 'financeiro', 'financial', 'admin', 'portaria', 'rh'].includes(role) && !PARTNER_ROOT_ID) {
    return true;
  }
  if (PARTNER_ROOT_ID || role === 'parceiro') return _isSakPartnerNetwork();
  return true;
}

function _wireBeneficiosNav() {
  const session = typeof Auth !== 'undefined' && Auth.getSession ? Auth.getSession() : null;
  const canAdmin = typeof Auth !== 'undefined' && typeof Auth.canManageBeneficios === 'function'
    ? Auth.canManageBeneficios(session?.role)
    : !!(IS_MASTER || IS_FUNDA || IS_FINANCIAL);
  const canClube = _canShowClubeBeneficiosNav();
  const _absBenefHref = (filename) => {
    try {
      if (typeof Auth !== 'undefined' && Auth.pageHrefFresh) return Auth.pageHrefFresh(filename);
      if (typeof window.soubluPage === 'function') return window.soubluPage(filename);
      const name = String(filename || '').replace(/^pages\//, '');
      const inPages = /(^|\/)pages(\/|$)/i.test(String(window.location.pathname || '').replace(/\\/g, '/'));
      const rel = inPages ? name : `pages/${name}`;
      return new URL(rel, window.location.href).href;
    } catch (_) {
      return `/pages/${String(filename || '').replace(/^pages\//, '')}`;
    }
  };
  const clubeHref = _absBenefHref('clube-beneficios.html?v=' + Date.now());
  const adminHref = _absBenefHref('admin-beneficios.html');

  const wire = (el, href, target) => {
    if (!el || el.dataset.benefNavWired === '1') return;
    el.dataset.benefNavWired = '1';
    el.type = 'button';
    el.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (typeof _navigateToHub === 'function') _navigateToHub(href);
      else window.location.replace(href);
    };
  };

  const clubeBtn = document.getElementById('navClubeBeneficios')
    || document.querySelector('.benefits-clube-nav');
  const adminBtn = document.getElementById('navGestaoBeneficios')
    || document.querySelector('.benefits-admin-nav');

  document.querySelectorAll('.benefits-clube-nav, #navClubeBeneficios').forEach((el) => {
    el.style.display = canClube ? 'flex' : 'none';
    if (!canClube) el.setAttribute('hidden', 'hidden');
    else el.removeAttribute('hidden');
  });
  // Reforço: qualquer link residual do Clube some para parceiro não-SAK
  if (!canClube) {
    document.querySelectorAll('a[href*="clube-beneficios"], button[data-section="secClubeBeneficios"]').forEach((el) => {
      el.style.display = 'none';
      el.setAttribute('hidden', 'hidden');
    });
  }
  if (clubeBtn && canClube && clubeBtn.dataset.benefNavWired !== '1') {
    // Clube abre dentro do painel (iframe) para manter a sidebar e a aba atual.
    clubeBtn.dataset.benefNavWired = '1';
    clubeBtn.type = 'button';
    clubeBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      _openClubeEmbedded(_absBenefHref('clube-beneficios.html?embed=1&v=' + Date.now()));
    }, true);
  }
  if (adminBtn) {
    adminBtn.style.display = canAdmin ? 'flex' : 'none';
    if (canAdmin) wire(adminBtn, adminHref, 'gestao');
  }

}

function _applyAdminNavVisibility(cfg) {
  if (!cfg) return;
  if (window.SOUBLU_FINANCEIRO_PAGE) return;
  document.querySelectorAll('.master-only').forEach(el => {
    if (el.classList.contains('team-billing-dash-nav')) return;
    el.style.display = cfg.canMasterPanel ? '' : 'none';
  });
  const canBeneficiosAdmin = typeof Auth.canManageBeneficios === 'function'
    ? Auth.canManageBeneficios(Auth.getSession()?.role)
    : (IS_MASTER || IS_FUNDA || IS_FINANCIAL);
  document.querySelectorAll('.benefits-admin-nav').forEach(el => {
    el.style.display = canBeneficiosAdmin ? 'flex' : 'none';
  });
  if (typeof _wireBeneficiosNav === 'function') _wireBeneficiosNav();
  document.querySelectorAll('.partner-dash-nav').forEach(el => {
    el.style.display = (cfg.canMasterPanel || cfg.canPartnerDashboard || cfg.canTeamBillingChart) ? '' : 'none';
  });
  document.querySelectorAll('.team-billing-dash-nav').forEach(el => {
    el.style.display = (cfg.canMasterPanel || cfg.canPartnerDashboard || cfg.canTeamBillingChart) ? '' : 'none';
  });
  document.querySelectorAll('.financial-only').forEach(el => {
    el.style.display = cfg.canSaques ? '' : 'none';
  });
  document.querySelectorAll('.not-supervisor').forEach(el => {
    el.style.display = (IS_SUPERVISOR && !PARTNER_ROOT_ID) ? 'none' : '';
  });
  document.querySelectorAll('.partners-master-only').forEach(el => {
    el.style.display = 'none';
  });
  const showAdminEmployees = CAN_EMPLOYEES_PANEL;
  document.querySelectorAll('.employees-panel-only').forEach(el => {
    el.style.display = showAdminEmployees ? '' : 'none';
  });
  document.querySelectorAll('.sidebar-nav [data-section="secEmployees"]').forEach(el => {
    if (employeesManagedInRhHub()) el.style.display = 'none';
  });
  if (employeesManagedInRhHub()) {
    const secEmp = document.getElementById('secEmployees');
    if (secEmp) {
      secEmp.style.display = 'none';
      secEmp.classList.remove('active');
    }
  }
  document.querySelectorAll('.supervisor-panel-only').forEach(el => {
    el.style.display = cfg.canSupervisorPanel ? '' : 'none';
  });
  document.querySelectorAll('.meetings-nav').forEach(el => {
    el.style.display = 'none';
  });
  document.querySelectorAll('.rh-financial-only').forEach(el => {
    el.style.display = (cfg.canCadFunc && !employeesManagedInRhHub()) ? '' : 'none';
  });
  document.querySelectorAll('.ranking-nav').forEach(el => {
    /* Ranking interno SOU+BLU — nunca na rede de parceiros. */
    el.style.display = cfg.canRanking ? '' : 'none';
  });
  const secRank = document.getElementById('secRanking');
  if (secRank) {
    const showRankSec = !!cfg.canRanking;
    secRank.style.display = showRankSec ? '' : 'none';
    if (!showRankSec) secRank.classList.remove('active');
  }
  const navProp = document.getElementById('navManageProposals');
  if (navProp) navProp.style.display = cfg.canProposta ? '' : 'none';
  document.querySelectorAll('.partner-ops-nav').forEach(el => {
    /* Gestão de Parceiros só no hub Financeiro — não no sidebar do Painel Master. */
    el.style.display = (window.SOUBLU_FINANCEIRO_PAGE && cfg.canPartnerOpsHub) ? '' : 'none';
  });
  const navSim = document.getElementById('navSimulacao');
  if (navSim) navSim.style.display = cfg.canSimulacao ? '' : 'none';
  const navCli = document.getElementById('navClients');
  if (navCli) navCli.style.display = cfg.canClientes ? '' : 'none';
  document.querySelectorAll('.store-shop-nav').forEach(el => {
    el.style.display = cfg.canLoja ? '' : 'none';
    if (cfg.canLoja && el.tagName === 'BUTTON') el.type = 'button';
  });
  document.querySelectorAll('.store-nav').forEach(el => {
    el.style.display = cfg.canMasterPanel ? '' : 'none';
  });
  document.querySelectorAll('.minha-conta-topbar').forEach(el => {
    el.style.display = (IS_PARCEIRO || cfg._inPartnerOrg) ? 'none' : '';
  });
  const navTkt = document.getElementById('navManageTickets');
  if (navTkt) navTkt.style.display = cfg.canChamados ? '' : 'none';
  const navWa = document.getElementById('navWhatsApp');
  if (navWa) {
    navWa.style.display = cfg.canWhatsApp ? '' : 'none';
    if (navWa.dataset.waNavWired !== '1') {
      navWa.dataset.waNavWired = '1';
      navWa.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        window.location.href = 'pages/whatsapp.html';
      });
    }
  }
  
  document.querySelectorAll('.leads-manager-nav').forEach(el => {
    el.style.display = (cfg.canLeadsManager && !IS_PORTARIA) ? 'flex' : 'none';
  });
  const showTreinamentos = cfg.canTreinamentos !== false;
  document.querySelectorAll('.trainings-nav, .trainings-manage-nav, .trainings-rh-nav, .trainings-collab-nav').forEach(el => {
    if (!window.SOUBLU_TREINAMENTOS_PAGE && el.closest('.sidebar-nav')) {
      const isHubOnly = el.classList.contains('trainings-manage-nav')
        || el.classList.contains('trainings-rh-nav')
        || el.classList.contains('trainings-collab-nav');
      if (isHubOnly) {
        el.style.display = 'none';
        return;
      }
    }
    el.style.display = showTreinamentos ? '' : 'none';
  });

  /* Itens financeiros (conta corrente, fiscal, fornecedor) só no hub Financeiro — exceto fiscal/comissões para rede parceira. */
  if (!window.SOUBLU_FINANCEIRO_PAGE) {
    const partnerFiscal = cfg._inPartnerOrg && cfg.canFiscalParceiro;
    if (partnerFiscal && window.FiscalParceiro && typeof FiscalParceiro.ensureUi === 'function') {
      try { FiscalParceiro.ensureUi(); } catch (e) { console.warn('[admin] FiscalParceiro.ensureUi', e); }
    } else {
      ['navContaCorrente', 'navContaCorrenteGestao', 'navFiscalParceiro', 'navFornecedorFinanceiro'].forEach((id) => {
        document.getElementById(id)?.remove();
      });
    }
  }

  /* Parceiros (cadastro/gestão): RH + hub Financeiro — não duplicar no Painel Master. */
  if (!window.SOUBLU_FINANCEIRO_PAGE) {
    document.querySelectorAll(
      '.partners-master-only, [data-section="secPartners"], .partner-ops-nav, #navPartnerOps'
    ).forEach((el) => {
      el.remove();
    });
    document.getElementById('secPartners')?.remove();
  }

  /* Feedbacks: só no hub RH — não duplicar no Painel Master. */
  document.querySelectorAll('.sidebar-nav [data-section="secFeedback"]').forEach((el) => {
    el.remove();
  });

  /* Relatório só para supervisor+ — Ranking só equipe interna (não parceiros). */
  document.querySelectorAll('[data-section="secReport"]').forEach((el) => {
    if (!el.closest('#finSidebarNav')) el.remove();
  });
  document.getElementById('secReport')?.remove();

  /* Treinamentos (gestão, notas RH, meus treinamentos) só na página treinamentos.html. */
  if (!window.SOUBLU_TREINAMENTOS_PAGE) {
    ['navTrainingsManage', 'navTrainingsRh', 'navTrainingsCollab'].forEach((id) => {
      document.getElementById(id)?.remove();
    });
    document.querySelectorAll('.trainings-manage-nav, .trainings-rh-nav, .trainings-collab-nav, .trainings-nav').forEach((el) => {
      if (!el.closest('#finSidebarNav') && el.id !== 'navTreinamentosHub') el.remove();
    });
  }

  /* ── FINANCEIRO (hub dedicado — Master + Fundador + Financeiro) ── */
  (function _injectFinanceiroHubNav() {
    const canFin = cfg.canFinanceiroHub;
    let btn = document.getElementById('navFinanceiroHub');
    if (!btn) {
      btn = document.createElement('button');
      btn.id = 'navFinanceiroHub';
      btn.type = 'button';
      btn.className = 'nav-item';
      btn.innerHTML = `<span class="nav-icon"><svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="1" x2="12" y2="23"></line><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"></path></svg></span><span class="nav-label">Financeiro</span>`;
      btn.onclick = () => {
        const href = typeof Auth !== 'undefined' && Auth.financeiroPageHrefFresh
          ? Auth.financeiroPageHrefFresh()
          : (typeof Auth !== 'undefined' && Auth.financeiroPageHref
            ? Auth.financeiroPageHref()
            : 'pages/financeiro.html');
        _navigateToHub(href);
      };
      const sidebarNav = document.querySelector('.sidebar-nav');
      const reportsLabel = Array.from(sidebarNav?.querySelectorAll('.sidebar-section-label') || [])
        .find(el => el.textContent.trim().toUpperCase() === 'RELATÓRIOS');
      if (reportsLabel && sidebarNav) {
        sidebarNav.insertBefore(btn, reportsLabel);
      } else if (sidebarNav) {
        sidebarNav.appendChild(btn);
      }
    }
    btn.style.display = canFin ? '' : 'none';
  })();

  /* Folha de Pagamento: só no hub Financeiro (não duplicar no menu admin). */
  document.getElementById('navFolhaPagamento')?.remove();

  /* ── TREINAMENTOS (hub dedicado) ── */
  (function _injectTreinamentosHubNav() {
    const canTrn = cfg.canTreinamentos !== false;
    let btn = document.getElementById('navTreinamentosHub');
    if (!btn) {
      btn = document.createElement('button');
      btn.id = 'navTreinamentosHub';
      btn.type = 'button';
      btn.className = 'nav-item';
      btn.innerHTML = `<span class="nav-icon"><svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path></svg></span><span class="nav-label">Treinamentos</span><span class="nav-badge trainings-badge" id="trainingsBadge" style="display:none;">0</span>`;
      btn.dataset.section = 'secTreinamentosHub';
      btn.dataset.navWiredUi = '1';
      btn.onclick = () => {
        let href = typeof Auth !== 'undefined' && Auth.treinamentosPageHrefFresh
          ? Auth.treinamentosPageHrefFresh()
          : (typeof Auth !== 'undefined' && Auth.treinamentosPageHref
            ? Auth.treinamentosPageHref()
            : 'pages/treinamentos.html');
        href += (href.includes('?') ? '&' : '?') + 'embed=1&v=trn20261211a';
        _openTreinamentosEmbedded(href);
      };
      const sidebarNav = document.querySelector('.sidebar-nav');
      const refBtn = document.getElementById('navFinanceiroHub');
      if (refBtn && refBtn.nextSibling && sidebarNav) {
        sidebarNav.insertBefore(btn, refBtn.nextSibling);
      } else {
        const reportsLabel = Array.from(sidebarNav?.querySelectorAll('.sidebar-section-label') || [])
          .find(el => el.textContent.trim().toUpperCase() === 'RELATÓRIOS');
        if (reportsLabel && sidebarNav) {
          sidebarNav.insertBefore(btn, reportsLabel);
        } else if (sidebarNav) {
          sidebarNav.appendChild(btn);
        }
      }
    }
    btn.style.display = canTrn ? '' : 'none';
  })();

  /* ── RH MANAGER (RH + Master + Supervisor/Vagas) ── */
  (function _injectRHNav() {
    const roleLower = String(currentUser?.role || '').toLowerCase();
    const isSup = roleLower === 'supervisor' || roleLower === 'sup_backoffice';
    const canRH = (IS_RH && !window.PARTNER_ROOT_ID) || IS_MASTER || IS_FUNDA || isSup || IS_DESENVOLVEDOR;
    let btn = document.getElementById('navRHManager');
    if (!btn) {
      btn = document.createElement('button');
      btn.id = 'navRHManager';
      btn.type = 'button';
      btn.className = 'nav-item';
      btn.innerHTML = `<span class="nav-icon"><svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg></span><span class="nav-label">${isSup ? 'Vagas' : 'RH'}</span>`;
      btn.onclick = () => {
        let href = typeof Auth !== 'undefined' && Auth.rhManagerPageHrefFresh
          ? Auth.rhManagerPageHrefFresh()
          : (typeof Auth !== 'undefined' && Auth.rhManagerPageHref
            ? Auth.rhManagerPageHref()
            : 'pages/rh-manager.html');
        if (isSup) {
          try {
            const u = new URL(href, window.location.href);
            u.searchParams.set('tab', 'vagas');
            href = u.href;
          } catch (_) {
            href += (href.includes('?') ? '&' : '?') + 'tab=vagas';
          }
        }
        _navigateToHub(href);
      };
      const sidebarNav = document.querySelector('.sidebar-nav');
      const refBtn = document.getElementById('navFinanceiroHub');
      if (refBtn && refBtn.nextSibling && sidebarNav) {
        sidebarNav.insertBefore(btn, refBtn.nextSibling);
      } else {
        const reportsLabel = Array.from(sidebarNav?.querySelectorAll('.sidebar-section-label') || [])
          .find(el => el.textContent.trim().toUpperCase() === 'RELATÓRIOS');
        if (reportsLabel && sidebarNav) {
          sidebarNav.insertBefore(btn, reportsLabel);
        } else if (sidebarNav) {
          sidebarNav.appendChild(btn);
        }
      }
    }
    btn.style.display = canRH ? '' : 'none';
  })();

  /* ── MONITORIA DE ATENDIMENTO (Administrativo) ── */
  (function _injectMonitoriaNav() {
    document.getElementById('navMonitoramentoHub')?.remove();
    document.getElementById('navMonitoriaAtendimento')?.remove();
  })();

  /* ── JURÍDICO (removido) ── */
  (function _injectJuridicoHubNav() {
    document.getElementById('navJuridicoHub')?.remove();
  })();

  if (window.Tim && typeof Tim.applyNavVisibility === 'function') Tim.applyNavVisibility(cfg);
  document.querySelectorAll('.tim-indicacao-nav, .tim-esteira-nav, #navTimIndicacao, #navTimEsteira').forEach(el => {
    el.style.display = 'none';
  });
  document.querySelectorAll('#secTimIndicacao, #secTimEsteira').forEach(el => {
    el.style.display = 'none';
  });
  if (window.Contestacao && typeof Contestacao.applyNavVisibility === 'function') Contestacao.applyNavVisibility(cfg);
  if (window.FiscalParceiro && typeof FiscalParceiro.applyNavVisibility === 'function') FiscalParceiro.applyNavVisibility(cfg);
  if (window.BolaoCopa && typeof BolaoCopa.applyNavVisibility === 'function') {
    if (IS_PORTARIA) {
      void BolaoCopa.applyNavVisibility().then(() => _applyPortariaNavExtras());
    } else {
      BolaoCopa.applyNavVisibility();
    }
  }
  if (window.Trainings && typeof Trainings.applyNavVisibility === 'function') Trainings.applyNavVisibility(cfg);
  if (window.MarketplaceBlu && typeof MarketplaceBlu.applyNavVisibility === 'function') MarketplaceBlu.applyNavVisibility(cfg);
  if (window.FornecedorFinanceiro && typeof FornecedorFinanceiro.applyNavVisibility === 'function') FornecedorFinanceiro.applyNavVisibility(cfg);
  if (window.ContaCorrente && typeof ContaCorrente.applyNavVisibility === 'function') ContaCorrente.applyNavVisibility(cfg);
  if (window.EsteiraCredito && typeof EsteiraCredito.applyNavVisibility === 'function') EsteiraCredito.applyNavVisibility(cfg);

  /* Carrega módulos de nav após first paint — só se o perfil precisar. */
  void (async () => {
    try {
      const jobs = [];
      /* Esteira Contestação removida da sidebar por solicitação */
      document.querySelectorAll('#navContestacao, .contestacao-nav, #secContestacao').forEach(el => el.remove());
      if (cfg.canFiscalParceiro && !window.FiscalParceiro) {
        jobs.push(ensureScript('../js/fiscal-parceiro.js').then(() => {
          window.FiscalParceiro?.applyNavVisibility?.(cfg);
          try { window.FiscalParceiro?.ensureUi?.(); } catch (_) { /* noop */ }
        }));
      }
      if (cfg.canFornecedorFinanceiro && !window.FornecedorFinanceiro) {
        jobs.push(ensureScript('../js/fornecedor-financeiro.js').then(() => window.FornecedorFinanceiro?.applyNavVisibility?.(cfg)));
      }
      if (!window.Trainings) {
        jobs.push(ensureScript('../js/trainings.js?v=trn20261211a').then(async () => {
          window.Trainings?.applyNavVisibility?.(cfg);
          window.Trainings?.init?.();
          try { await window.Trainings?.updateBadge?.(); } catch (_) { /* noop */ }
        }));
      }
      if ((cfg.canTimIndicacao || cfg.canTimEsteira) && !window.Tim) {
        jobs.push(ensureScript('../js/tim.js').then(() => window.Tim?.applyNavVisibility?.(cfg)));
      }
      if ((cfg.canPartnerOpsHub || cfg.canMasterPanel) && !window.PartnerOps) {
        jobs.push(ensureScript('../js/partners.js').then(() => ensureScript('../js/partner-ops.js')));
      }
      await Promise.all(jobs);
    } catch (e) {
      console.warn('[admin lazy nav modules]', e);
    }
  })();

  /* Gestão financeira duplicada no hub — ocultar do menu admin para quem tem Financeiro hub. */
  if (!window.SOUBLU_FINANCEIRO_PAGE && cfg.canFinanceiroHub) {
    const _hideFinHubDup = (sel) => {
      document.querySelectorAll(sel).forEach((el) => {
        if (!el.closest('#finSidebarNav')) el.style.display = 'none';
      });
    };
    _hideFinHubDup('.sidebar-nav .nav-item[data-section="secBalance"]');
    _hideFinHubDup('.sidebar-nav .nav-item[data-section="secWithdrawals"]');
    _hideFinHubDup(
      '.sidebar-nav .marketplace-blu-nav, .sidebar-nav .marketplace-manage-nav, .sidebar-nav .marketplace-orders-nav'
    );
    _hideFinHubDup('#navMarketplaceBlu, #navMarketplaceManage, #navMarketplaceOrders');
  }

  const showReportsSection = Array.from(document.querySelectorAll(
    '.sidebar-nav .ranking-nav, .sidebar-nav button[data-section="secReport"]'
  )).some(el => el.style.display !== 'none');
  document.querySelectorAll('.reports-section').forEach(el => {
    el.style.display = showReportsSection ? '' : 'none';
  });
  const administrativoBtns = document.querySelectorAll(
    '.sidebar-nav .administrativo-nav, .sidebar-nav .meetings-nav, .sidebar-nav #navManageTickets'
  );
  const hasAdministrativo = Array.from(administrativoBtns).some(el => el.style.display !== 'none');
  document.querySelectorAll('.sidebar-nav .administrativo-section-label, .sidebar-nav .administrativo-section-divider').forEach(el => {
    el.style.display = hasAdministrativo ? '' : 'none';
  });
  const gestaoBtns = document.querySelectorAll(
    '.sidebar-nav .leads-manager-nav, .sidebar-nav .nav-item[data-section="secEmployees"], .sidebar-nav .nav-item[data-section="secBalance"], .sidebar-nav .nav-item[data-section="secProducts"], .sidebar-nav .nav-item[data-section="secOrders"], .sidebar-nav .store-shop-nav, .sidebar-nav .nav-item[data-section="secWithdrawals"], .sidebar-nav #navClients, .sidebar-nav #navManageProposals, .sidebar-nav #navPartnerOps, .sidebar-nav #navSimulacao, .sidebar-nav #navFinanceiroHub, .sidebar-nav #navMonitoriaAtendimento'
  );
  const hasGestao = Array.from(gestaoBtns).some(el => el.style.display !== 'none');
  document.querySelectorAll('.sidebar-nav .sidebar-section-label').forEach(lbl => {
    const t = lbl.textContent.trim().toUpperCase();
    if (t === 'GESTÃO') {
      lbl.style.display = hasGestao ? '' : 'none';
    }
  });
}

function _syncEmpDeptFromTeamRole() {
  const sel = document.getElementById('empTeamRole');
  const dept = document.getElementById('empDept');
  if (!sel || !dept || typeof PartnerPerms === 'undefined') return;
  dept.value = PartnerPerms.roleDept(sel.value);
}

function _togglePartnerTeamRoleField(show) {
  const g = document.getElementById('empTeamRoleGroup');
  if (g) g.style.display = show ? '' : 'none';
  if (show && typeof PartnerPerms !== 'undefined') {
    PartnerPerms.fillTeamRoleSelect('empTeamRole');
  }
}
let _prodImgUrl      = '';

/** Campo de quantidade conforme operações adicionar / remover / definir */
function syncBalanceAmountByOperation() {
  const opEl = document.getElementById('balanceOperation');
  const amtEl = document.getElementById('balanceAmount');
  if (!opEl || !amtEl) return;
  amtEl.removeAttribute('readonly');
  const op = opEl.value;
  if (op === 'set') {
    amtEl.min = '0';
    amtEl.step = '1';
    amtEl.placeholder = 'Saldo total em pontos';
  } else {
    amtEl.min = '1';
    amtEl.step = '1';
    amtEl.placeholder = 'Ex: 500';
  }
}

function wireBalanceOperationField() {
  const opEl = document.getElementById('balanceOperation');
  if (opEl) opEl.addEventListener('change', syncBalanceAmountByOperation);
  syncBalanceAmountByOperation();
}

/** Pontos (BLU interna) ou R$ (rede parceiro). */
function _parseBalanceFormAmount(op, rawAmt, useMoneyWallet) {
  if (useMoneyWallet) {
    const v = typeof parseMoneyAmount === 'function'
      ? parseMoneyAmount(rawAmt)
      : parseFloat(rawAmt);
    if (op === 'set') {
      const n = Number(v);
      return Number.isFinite(n) ? Math.max(0, Math.round(n * 100) / 100) : NaN;
    }
    return v;
  }
  if (op === 'set') return Math.max(0, Math.floor(Number(rawAmt)));
  return Math.max(0, Math.floor(Number(rawAmt)));
}

function _balanceAmountValidationMessage(op, amt, useMoneyWallet) {
  if (!Number.isFinite(amt)) return 'Informe um valor válido.';
  if (op === 'set' && amt < 0) return 'Saldo definido não pode ser negativo.';
  if (op !== 'set' && amt <= 0) {
    return useMoneyWallet
      ? 'Informe um valor em R$ maior que zero.'
      : 'Informe pontos válidos (≥ 1).';
  }
  return null;
}

async function applyBalanceAdjustment(empId, op, amt, reason, metaExtra) {
  const emp = await DB.getUser(empId);
  if (!emp) throw new Error('Usuário não encontrado.');
  const isPartnerFlow = metaExtra?.screen === 'distribuir_saldo_parceiro' || metaExtra?.partner_root_id;
  if (!isPartnerFlow && typeof canSouBluManagePoints === 'function' && !canSouBluManagePoints(emp)) {
    throw new Error('Rede parceira não usa pontos SOU+BLU. Use RH → Cadastrar Parceiro → Distribuir saldo (R$).');
  }
  const meta = {
    kind: 'credito_manual',
    screen: metaExtra?.screen || 'gerenciar_saldo',
    valor_reais: amt,
    ...(metaExtra || {}),
  };
  if (op === 'add') {
    const nb = await DB.addBalance(empId, amt, reason, ADMIN_ID, meta);
    if (nb == null) throw new Error('Não foi possível creditar o saldo. Confirme que o gestor parceiro está ativo (role parceiro).');
    if (/elogio/i.test(String(reason || '')) && typeof DB.applyRouletteCriteriaReward === 'function') {
      const rw = await DB.applyRouletteCriteriaReward(empId, 'elogio_master', {
        event_id: `elogio_${Date.now()}_${empId}`,
        by_user: ADMIN_ID,
        reason_note: reason,
      }).catch(() => null);
      if (rw?.ok && typeof showToast === 'function') {
        showToast(`+${rw.coins} moeda(s) da roleta (elogio Master).`, 'success', 5000);
      }
    }
    return nb;
  }
  if (op === 'remove') {
    const money = typeof DB._isPartnerWalletUser === 'function' && DB._isPartnerWalletUser(emp);
    if (money && userPts(emp) < amt) throw new Error('Saldo insuficiente.');
    const nb = await DB.deductBalance(empId, amt, reason, ADMIN_ID, meta);
    if (nb == null) throw new Error('Não foi possível debitar o saldo. Verifique permissões.');
    return nb;
  }
  if (op === 'set') {
    const nb = await DB.setBalance(empId, amt, reason, ADMIN_ID, meta);
    if (nb == null) throw new Error('Não foi possível definir o saldo. Verifique permissões.');
    return nb;
  }
  throw new Error('Operação inválida.');
}

/** Rede parceira: saldo em R$ só no gestor (role parceiro), não na equipe. */
async function _partnerBalanceGestorRow(partnerRootId) {
  if (!partnerRootId) return null;
  const root = await DB.getUser(partnerRootId).catch(() => null);
  if (!root) return null;
  if (root.role !== 'parceiro') {
    const prt = await DB.getPartnerByUserId(partnerRootId).catch(() => null);
    if (!prt) return null;
  }
  return { ...root, _roleLabel: 'Parceiro (gestor)' };
}

async function populatePartnerBalanceSelect(partnerRootId) {
  const sel = document.getElementById('partnerBalanceEmployee');
  const gestorBox = document.getElementById('partnerBalanceGestorInfo');
  const destGroup = document.getElementById('partnerBalanceDestGroup');
  const row = await _partnerBalanceGestorRow(partnerRootId);
  if (!sel || !partnerRootId) return;
  if (destGroup) destGroup.style.display = 'none';
  if (!row) {
    sel.innerHTML = '<option value="">Gestor não encontrado</option>';
    if (gestorBox) gestorBox.innerHTML = '<div class="text-muted">Parceiro (gestor) não encontrado.</div>';
    return;
  }
  sel.innerHTML = `<option value="${row.id}" selected>${row.name}</option>`;
  sel.value = row.id;
  if (gestorBox) {
    gestorBox.innerHTML = `<div style="font-weight:700;font-size:14px;">${row.name}</div><div style="font-size:12px;color:var(--color-text-muted);margin-top:4px;">Parceiro (gestor) · saldo atual <strong style="color:var(--color-success);">${formatCurrency(userPts(row), row)}</strong></div>`;
  }
}

async function renderPartnerBalanceTeamList(partnerRootId) {
  const box = document.getElementById('partnerBalanceTeamList');
  if (!box) return;
  const row = await _partnerBalanceGestorRow(partnerRootId);
  if (!row) {
    box.innerHTML = '<div class="text-muted">Gestor parceiro não encontrado.</div>';
    return;
  }
  box.innerHTML = `<div class="card card-padded" style="padding:12px 14px;"><div style="font-weight:700;font-size:13px;">${row.name}</div><div style="font-size:11px;color:var(--color-text-muted);margin-top:4px;">Parceiro (gestor)</div><div style="font-weight:900;font-size:18px;color:var(--color-success);margin-top:8px;">${formatCurrency(userPts(row), row)}</div><p style="font-size:11px;color:var(--color-text-muted);margin:10px 0 0;">A equipe (vendedores e backoffice) não recebe saldo nesta rede — apenas o gestor saca via PIX no Meu Perfil.</p></div>`;
}

async function renderPartnerBalanceHistory(partnerRootId) {
  const box = document.getElementById('partnerBalanceHistory');
  if (!box || !partnerRootId) return;
  const gestor = await _partnerBalanceGestorRow(partnerRootId);
  const ids = new Set(gestor ? [gestor.id] : []);
  let txs = [];
  try {
    txs = await DB.getTransactions();
  } catch (_) { txs = []; }
  txs = (txs || [])
    .filter(t => ids.has(t.employee_id))
    .sort((a, b) => new Date(b.created_at || b.date || 0) - new Date(a.created_at || a.date || 0))
    .slice(0, 15);
  if (!txs.length) {
    box.innerHTML = '<div class="text-muted text-center" style="padding:12px;">Nenhuma movimentação nesta rede.</div>';
    return;
  }
  const byId = gestor ? { [gestor.id]: gestor } : {};
  box.innerHTML = txs.map(t => {
    const emp = byId[t.employee_id];
    const isCr = t.type === 'credit';
    const fmt = formatCurrency(t.amount, emp);
    return `<div class="tx-item" style="padding:8px 0;border-bottom:1px solid var(--color-border);"><div style="font-weight:700;font-size:12px;">${emp?.name || '–'}</div><div style="font-size:11px;color:var(--color-text-muted);">${t.reason || '—'} · ${timeAgo(t.created_at || t.date)}</div><div style="font-weight:800;font-size:12px;color:${isCr ? 'var(--color-success)' : 'var(--color-danger)'};">${isCr ? '+' : '−'}${fmt}</div></div>`;
  }).join('');
}

function prefillPartnerBalanceRecipient(userId) {
  const rootInp = document.getElementById('partnerBalanceRootId');
  const sel = document.getElementById('partnerBalanceEmployee');
  const rootId = rootInp?.value;
  if (sel && rootId && (!userId || userId === rootId)) sel.value = rootId;
}

async function openPartnerBalanceModal(partnerRootId) {
  if (!IS_MASTER && !IS_FUNDA && !IS_FINANCIAL && !IS_RH) {
    showToast('Sem permissão para distribuir saldo.', 'error');
    return;
  }
  if (!partnerRootId) return;
  const p = await DB.getPartnerByUserId(partnerRootId).catch(() => null);
  const u = await DB.getUser(partnerRootId).catch(() => null);
  const title = document.getElementById('partnerBalanceModalTitle');
  const rootInp = document.getElementById('partnerBalanceRootId');
  if (rootInp) rootInp.value = partnerRootId;
  if (title) {
    title.textContent = ` Distribuir saldo — ${p?.razao_social || u?.name || 'Parceiro'}`;
  }
  document.getElementById('partnerBalanceForm')?.reset();
  await Promise.all([
    populatePartnerBalanceSelect(partnerRootId),
    renderPartnerBalanceTeamList(partnerRootId),
    renderPartnerBalanceHistory(partnerRootId),
  ]);
  openModal('partnerBalanceModal');
}
window.openPartnerBalanceModal = openPartnerBalanceModal;
window.prefillPartnerBalanceRecipient = prefillPartnerBalanceRecipient;

let _adminPollTimer = null;
let _adminKeepaliveTimer = null;

function _stopAdminLiveRefresh() {
  if (_adminPollTimer) {
    clearInterval(_adminPollTimer);
    _adminPollTimer = null;
  }
  if (_adminKeepaliveTimer) {
    clearInterval(_adminKeepaliveTimer);
    _adminKeepaliveTimer = null;
  }
  window.__SOUBLU_ADMIN_POLL__ = false;
}

/** Sai do admin para outro módulo sem deixar polling/API travando o servidor PHP. */
/** Mostra o Clube Benefícios embutido na seção secClubeBeneficios (sem sair do painel). */
function _openClubeEmbedded(href) {
  const sec = document.getElementById('secClubeBeneficios');
  if (!sec) { _navigateToHub(href); return; }
  let frame = document.getElementById('clubeBeneficiosFrame');
  if (!frame) {
    sec.innerHTML = '';
    frame = document.createElement('iframe');
    frame.id = 'clubeBeneficiosFrame';
    frame.title = 'Clube Benefícios';
    frame.src = href;
    frame.style.cssText = 'display:block;width:100%;height:calc(100vh - var(--topbar-height) - 48px);min-height:520px;border:0;border-radius:16px;background:var(--color-bg);';
    sec.appendChild(frame);
  }
  if (typeof navigateTo === 'function') navigateTo('secClubeBeneficios');
  else {
    document.querySelectorAll('.section').forEach((s) => s.classList.remove('active'));
    sec.classList.add('active');
  }
}

/** Mostra Treinamentos embutido no painel (iframe), mantendo a sidebar do admin. */
function _openTreinamentosEmbedded(href) {
  let sec = document.getElementById('secTreinamentosHub');
  if (!sec) {
    const main = document.querySelector('.main-area .page-content');
    if (!main) { _navigateToHub(href); return; }
    sec = document.createElement('section');
    sec.className = 'section';
    sec.id = 'secTreinamentosHub';
    main.appendChild(sec);
  }
  let frame = document.getElementById('treinamentosFrame');
  if (!frame) {
    frame = document.createElement('iframe');
    frame.id = 'treinamentosFrame';
    frame.title = 'Treinamentos';
    frame.src = href;
    frame.style.cssText = 'display:block;width:100%;height:calc(100vh - var(--topbar-height) - 48px);min-height:520px;border:0;border-radius:16px;background:var(--color-bg);';
    sec.appendChild(frame);
  }
  if (typeof navigateTo === 'function') navigateTo('secTreinamentosHub');
  else {
    document.querySelectorAll('.section').forEach((s) => s.classList.remove('active'));
    sec.classList.add('active');
  }
}

function _navigateToHub(href) {
  _stopAdminLiveRefresh();
  if (typeof invalidateSouBluCaches === 'function') invalidateSouBluCaches();
  window.location.replace(href);
}

/** Remove ?_r= da URL após voltar do RH/Financeiro (só cosmético). */
function _stripNavCacheBustParam() {
  try {
    const u = new URL(window.location.href);
    if (!u.searchParams.has('_r')) return;
    u.searchParams.delete('_r');
    const qs = u.searchParams.toString();
    history.replaceState(null, '', u.pathname + (qs ? `?${qs}` : '') + u.hash);
  } catch (_) { /* noop */ }
}

/** Recarrega dados ao restaurar o painel do cache do navegador (bfcache). */
async function _refreshAdminAfterBfcache() {
  hideLoading();
  window.__SOUBLU_ADMIN_POLL__ = false;
  try {
    await Auth.syncSessionFromDb();
    if (!Auth.getSession()) {
      window.location.replace(Auth.loginPageHref());
      return;
    }
    _startAdminLiveRefresh();
    const sec = document.querySelector('.section.active')?.id || 'secEmployees';
    if (typeof navigateTo === 'function') navigateTo(sec);
    const jobs = [];
    if (sec === 'secDashboard') jobs.push(renderDashboard());
    if (sec === 'secEmployees' && CAN_EMPLOYEES_PANEL) jobs.push(renderEmployeesTable());
    if (sec === 'secWithdrawals') jobs.push(renderWithdrawalsTable());
    if (sec === 'secManageProposals' && window.Proposals) jobs.push(Proposals.renderAdminList());
    if (sec === 'secBalance') jobs.push(populateBalanceSelect(), renderBalanceHistory());
    await _bootSettle(jobs);
    try { updatePendingBadge(); } catch (_) { /* noop */ }
  } catch (e) {
    console.warn('[admin] bfcache refresh failed, reloading:', e);
    location.reload();
  }
}

window.addEventListener('pageshow', (ev) => {
  if (window.SOUBLU_FINANCEIRO_PAGE || window.SOUBLU_TREINAMENTOS_PAGE) return;
  if (!ev.persisted) return;
  _refreshAdminAfterBfcache();
});

/** Executa promise com timeout — evita painel branco quando API/MySQL trava. */
async function _bootRace(promise, timeoutMs, label) {
  let timer;
  try {
    return await Promise.race([
      Promise.resolve(promise),
      new Promise((_, reject) => {
        timer = setTimeout(
          () => reject(new Error(`${label || 'operação'} demorou demais (${timeoutMs}ms)`)),
          timeoutMs,
        );
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Executa tarefas de boot sem derrubar o painel se uma falhar (ex.: timeout Supabase). */
async function _bootSettle(tasks, timeoutMs = 120000) {
  const list = (Array.isArray(tasks) ? tasks : [tasks]).filter(Boolean);
  const wrapped = list.map((t, i) => Promise.race([
    Promise.resolve(t),
    new Promise((_, reject) => setTimeout(
      () => reject(new Error(`boot task ${i} timeout (${timeoutMs}ms)`)),
      timeoutMs,
    )),
  ]));
  const results = await Promise.allSettled(wrapped);
  results.forEach((r, i) => {
    if (r.status === 'rejected') console.warn('[admin boot task', i, ']', r.reason);
  });
}

/** Mostra seção de destino antes de cargas pesadas (evita tela branca). */
function _bootShowLanding(sectionId) {
  if (!sectionId || typeof navigateTo !== 'function') return;
  navigateTo(sectionId);
  if (sectionId === 'secInicio') {
    const root = document.getElementById('painelSonhosRoot');
    if (root && !root.innerHTML.trim()) {
      root.innerHTML = '<div class="card card-padded text-center text-muted" style="padding:32px;">Carregando painel…</div>';
    }
  }
  if (sectionId === 'secDashboard') {
    const stats = document.getElementById('dashStats');
    if (stats && !stats.innerHTML.trim()) {
      stats.innerHTML = '<div class="text-muted text-center" style="padding:24px;">Carregando dashboard…</div>';
    }
    const dash = document.getElementById('secDashboard');
    if (dash) dash.style.display = '';
  }
  if (typeof hideLoading === 'function') hideLoading();
}

function _dashRetryHtml(msg) {
  const text = msg || 'Não foi possível carregar o resumo agora.';
  return `<div class="card card-padded text-center" style="padding:28px;margin:12px 0;">
    <p class="text-muted" style="margin-bottom:14px;">${text}</p>
    <button type="button" class="btn btn-primary btn-sm" onclick="renderDashboard()">Tentar novamente</button>
  </div>`;
}

function _ensureDashPlaceholder(msg) {
  const stats = document.getElementById('dashStats');
  if (stats && !stats.innerHTML.trim()) {
    stats.innerHTML = `<div class="text-muted text-center" style="padding:24px;">${msg || 'Carregando dashboard…'}</div>`;
  }
}

document.addEventListener('DOMContentLoaded', async () => {
  if (window.SOUBLU_FINANCEIRO_PAGE || window.SOUBLU_TREINAMENTOS_PAGE) return;
  const _adminBootT0 = Date.now();
  _stripNavCacheBustParam();
  if (typeof navigateTo === 'function') _bootShowLanding('secInicio');
  showLoading('Carregando painel...');
  let landingSection = 'secInicio';
  let _explicitLanding = false;
  const _urlOpen = new URLSearchParams(window.location.search).get('open');
  if (_urlOpen === 'loja') { landingSection = 'secStore'; _explicitLanding = true; }
  if (window.location.hash) {
    const h = window.location.hash.replace(/^#/, '');
    if (h) { landingSection = h; _explicitLanding = true; }
  }
  try {
    const db = await _requireDB();
    if (!db) throw new Error(_DB_LOAD_ERROR);
    await _bootRace(db.init(), 25000, 'Inicialização do banco');
    if (typeof refreshPartnerRootIdsCache === 'function') {
      await _bootRace(refreshPartnerRootIdsCache(), 15000, 'Cache de parceiros').catch(() => {});
    }
    await Auth.requireLogin();
    Auth.requireAdmin();
    try { sessionStorage.removeItem('soublu_portaria_loop_guard'); } catch (_) {}
    await _bootRace(Auth.syncSessionFromDb(), 20000, 'Sincronização da sessão');

    const s = Auth.getSession();
    if (s) s.role = String(s.role || '').trim().toLowerCase();
    ADMIN_ID          = s.id;
    const me = await _bootRace(Auth.getCurrentUser(), 20000, 'Carregar usuário');

    IS_PARCEIRO       = (s.role === 'parceiro');
    PARTNER_ROOT_ID = await DB.getPartnerRootForUser(s.id).catch(() => null);
    if (!PARTNER_ROOT_ID && me?.partner_root_id) {
      const hinted = await DB.getUser(me.partner_root_id).catch(() => null);
      if (hinted?.role === 'parceiro') PARTNER_ROOT_ID = String(hinted.id);
    }
    if (!PARTNER_ROOT_ID && window._PARTNER_ROOT_USER_IDS?.size && typeof DB.expandPartnerOrgIds === 'function') {
      const users = await DB.getAllUsers().catch(() => []);
      for (const rid of window._PARTNER_ROOT_USER_IDS) {
        if (DB.expandPartnerOrgIds(rid, users).has(String(s.id))) {
          PARTNER_ROOT_ID = String(rid);
          break;
        }
      }
    }
    if (PARTNER_ROOT_ID) {
      let prt = await DB.getPartnerByUserId(PARTNER_ROOT_ID);
      if (prt) window.PARTNER_RAZAO_SOCIAL = prt.razao_social || prt.razaoSocial || '';
      if (prt && typeof PartnerPerms !== 'undefined' && typeof PartnerPerms.ensureTeamSacarForFundedMember === 'function') {
        const meFull = me || await DB.getUser(s.id).catch(() => null);
        if (meFull) prt = await PartnerPerms.ensureTeamSacarForFundedMember(meFull, prt);
      }
      window._PARTNER_PERMS = typeof PartnerPerms !== 'undefined'
        ? PartnerPerms.merge(prt?.permissions)
        : null;
    } else {
      window._PARTNER_PERMS = null;
    }
    IS_PARTNER_STAFF = !!PARTNER_ROOT_ID && !IS_PARCEIRO;
    window.PARTNER_ROOT_ID = PARTNER_ROOT_ID;
    window.USER_DEPT     = me?.department || '';
    window.USER_ADMIN_ID = PARTNER_ROOT_ID || me?.admin_id || s.id;

    IS_MASTER         = Auth.isMaster();
    IS_GERENTE        = ['gerente', 'gerencia', 'admin'].includes(s.role);
    IS_SUP_BACKOFFICE = (s.role === 'sup_backoffice');
    IS_SUPERVISOR     = (s.role === 'supervisor') || (IS_SUP_BACKOFFICE && !PARTNER_ROOT_ID);
    IS_FINANCIAL      = (s.role === 'financeiro' || s.role === 'financial');
    IS_RH             = (s.role === 'rh');
    IS_BACKOFFICE     = (s.role === 'backoffice');
    IS_OPERACIONAL    = (s.role === 'operacional');
    IS_VENDEDOR_ADM   = (s.role === 'vendedor');
    IS_PORTARIA       = (s.role === 'portaria');
    window.IS_PORTARIA = IS_PORTARIA;
    IS_DIRETORIA      = (s.role === 'diretoria');
    IS_JURIDICO       = (s.role === 'juridico');
    IS_OUVIDORIA      = (s.role === 'ouvidoria');
    IS_FUNDA          = (typeof Auth.isFundador === 'function' ? Auth.isFundador() : s.role === 'fundador');
    IS_DESENVOLVEDOR  = (s.role === 'desenvolvedor');

    try {
      const ptr = sessionStorage.getItem('soublu_partner_team_root');
      if (ptr && (IS_MASTER || IS_FUNDA)) {
        sessionStorage.removeItem('soublu_partner_team_root');
        _empPartnerRootOverride = String(ptr);
        if (landingSection === 'secEmployees') window._keepPartnerTeamOverride = true;
      }
    } catch (_) { /* noop */ }

    if (typeof renderAdminSidebar === 'function') renderAdminSidebar(me);
    const empSub = document.getElementById('empPageSubtitle');
    if (empSub && PARTNER_ROOT_ID) {
      const orgName = window.PARTNER_RAZAO_SOCIAL || me?.name || 'parceiro';
      empSub.textContent = `Equipe ${orgName}: vendedores, backoffice, operacional e supervisor backoffice (somente esta organização)`;
    }

    // ── Permissões por planilha ───────────────────────────────────────
    // GERENTE     = master restrito sem financeiro (não vê Gerenciar Pontos/Financeiro)
    // FINANCEIRO  = master completo
    // RH          = master (feedbacks, funcionários)
    // SUPERVISOR  = propostas, chamados, clientes, ranking, loja (sem lista global de pontos)
    // VENDEDOR    = ranking    // canMasterPanel = perfis com visão global (sem saque para gerente/RH)
    const p = _effectiveAdminPerms(s.role, {
      ...(me?.permissions && typeof me.permissions === 'object' ? me.permissions : {}),
      ...(s.permissions || {}),
    });
    const canMasterPanel = p.canMasterPanel !== undefined ? !!p.canMasterPanel
      : _hasCompanyWideDashboard();
    /** Saques: aprovação só Financeiro + Master SOU+BLU (parceiros não aprovam na rede). */
    const canSaques      = p.canSaques !== undefined ? !!p.canSaques : ((IS_MASTER || IS_FUNDA || IS_FINANCIAL || IS_RH) && !PARTNER_ROOT_ID);
    const canFinanceiro  = canSaques;
    const _globalRhFin = (IS_RH || IS_FINANCIAL) && !PARTNER_ROOT_ID;
    const canCadFunc     = p.canCadFunc !== undefined ? !!p.canCadFunc : (IS_MASTER || _globalRhFin || IS_GERENTE || IS_SUP_BACKOFFICE || IS_DIRETORIA || canManagePartnerTeam());
    const _partnerStaff = PARTNER_ROOT_ID && (IS_PARCEIRO || isPartnerOrgStaffRole(s.role));
    const _partnerProp = _partnerStaff && (
      partnerOrgCan('cadastrar_proposta')
      || partnerOrgCan('visualizar_propostas')
      // Fallback se partners.js falhar: gestor parceiro vê propostas da própria equipe.
      || (IS_PARCEIRO && typeof PartnerPerms === 'undefined')
    );
    const canProposta    = p.canProposta !== undefined ? !!p.canProposta : (
      canMasterPanel || IS_SUPERVISOR || IS_BACKOFFICE || IS_OPERACIONAL || IS_SUP_BACKOFFICE || IS_VENDEDOR_ADM
      || _partnerProp
    );
    const canClientes    = p.canClientes !== undefined ? !!p.canClientes : (canMasterPanel || IS_SUPERVISOR || IS_BACKOFFICE || IS_OPERACIONAL || IS_SUP_BACKOFFICE || IS_VENDEDOR_ADM || (_partnerStaff && (partnerOrgCan('clientes') || partnerOrgCan('cadastrar_cliente') || partnerOrgCan('visualizar_propostas'))));
    const _inPartnerOrg  = !!PARTNER_ROOT_ID;
    const canPartnerOpsHub = p.canPartnerOpsHub !== undefined ? !!p.canPartnerOpsHub : (!_inPartnerOrg && (IS_OPERACIONAL || IS_BACKOFFICE || IS_MASTER || IS_FUNDA || IS_GERENTE || IS_DESENVOLVEDOR || IS_DIRETORIA || IS_FINANCIAL || IS_RH));
    window.CAN_PARTNER_OPS_HUB = canPartnerOpsHub;
    const canRanking     = (!_inPartnerOrg && !IS_PARCEIRO)
      && (p.canRanking !== undefined ? !!p.canRanking : true);
    window.CAN_RANKING = canRanking;
    const canLoja        = p.canLoja !== undefined ? !!p.canLoja : (canProposta || (PARTNER_ROOT_ID && IS_VENDEDOR_ADM));
    const canSimulacao   = p.canSimulacao !== undefined ? !!p.canSimulacao : (canProposta && (!_inPartnerOrg || partnerOrgCan('simulador')));
    const canChamados    = p.canChamados !== undefined ? !!p.canChamados : (_inPartnerOrg ? (IS_PARCEIRO && partnerOrgCan('gestao_chamados')) || (_partnerStaff && !IS_PARCEIRO && partnerOrgCan('gestao_chamados')) : true);
    const canSupervisorPanel = p.canSupervisorPanel !== undefined ? !!p.canSupervisorPanel : (IS_MASTER || IS_FUNDA || IS_GERENTE || IS_FINANCIAL || IS_RH || IS_DESENVOLVEDOR || IS_DIRETORIA);
    CAN_EMPLOYEES_PANEL = canSupervisorPanel || IS_GERENTE || IS_SUP_BACKOFFICE || canManagePartnerTeam() || (PARTNER_ROOT_ID && IS_PARCEIRO) || (PARTNER_ROOT_ID && _partnerStaff && partnerOrgCan('cadastrar_funcionario'));
    const canPartnerDashboard = p.canPartnerDashboard !== undefined ? !!p.canPartnerDashboard : ((IS_PARCEIRO && partnerOrgCan('dashboard')) || (PARTNER_ROOT_ID && _partnerStaff && (partnerOrgCan('dashboard') || partnerOrgCan('visualizar_propostas'))));
    const canTeamBillingChart = p.canTeamBillingChart !== undefined ? !!p.canTeamBillingChart : _canViewTeamBillingChart();
    const _sakPartnerNet = _inPartnerOrg && _isSakPartnerNetwork();
    const canLeadsManager = p.canLeadsManager !== undefined ? !!p.canLeadsManager : (
      (!_inPartnerOrg && (IS_MASTER || IS_FUNDA || IS_SUPERVISOR || IS_GERENTE || IS_DESENVOLVEDOR || IS_FINANCIAL || IS_RH || IS_DIRETORIA || IS_SUP_BACKOFFICE))
      // Leads: só rede SAK entre parceiros
      || (_sakPartnerNet && partnerOrgCan('atendimento_leads'))
    );
    const canTreinamentos = p.canTreinamentos !== undefined ? !!p.canTreinamentos : (
      !_inPartnerOrg || (_sakPartnerNet && partnerOrgCan('treinamentos'))
    );
    const canTimIndicacao = false;
    const canTimEsteira = false;
    const canContestacao = p.canContestacao !== undefined ? !!p.canContestacao : (!_inPartnerOrg || (IS_PARCEIRO && partnerOrgCan('contestacao')) || (_inPartnerOrg && partnerOrgCan('contestacao')));
    const canFiscalParceiro = p.canFiscalParceiro !== undefined ? !!p.canFiscalParceiro : (!_inPartnerOrg ? (IS_MASTER || IS_FUNDA || IS_FINANCIAL || IS_RH || IS_GERENTE) : false);
    const canMarketplaceBlu = p.canMarketplaceBlu !== undefined ? !!p.canMarketplaceBlu : (
      _sakPartnerNet
        ? ((IS_PARCEIRO && partnerOrgCan('marketplace_blu'))
          || (_partnerStaff && s.role !== 'vendedor' && partnerOrgCan('marketplace_blu')))
        : false
    );
    const canFornecedorFinanceiro = p.canFornecedorFinanceiro !== undefined ? !!p.canFornecedorFinanceiro : (!_inPartnerOrg && (IS_MASTER || IS_FUNDA || IS_FINANCIAL || IS_GERENTE));
    const canContaCorrente = p.canContaCorrente !== undefined ? !!p.canContaCorrente : (!_inPartnerOrg
      ? (canProposta || IS_VENDEDOR_ADM || IS_BACKOFFICE || IS_OPERACIONAL || IS_SUPERVISOR || IS_PARCEIRO || IS_FINANCIAL || IS_RH)
      : (partnerOrgCan('conta_credito_proposta') || partnerOrgCan('conta_debito_proposta')
        || partnerOrgCan('conta_adiantamento_motivo') || IS_PARCEIRO
        || ['vendedor', 'backoffice', 'operacional', 'sup_backoffice'].includes(s.role)));
    const canFinanceiroHub = p.canFinanceiroHub !== undefined ? !!p.canFinanceiroHub
      : (!_inPartnerOrg && (IS_MASTER || IS_FUNDA || IS_FINANCIAL || IS_DESENVOLVEDOR));
    const canMonitoriaAtendimento = false;
    const canJuridicoHub = false;
    const canWhatsApp = p.canWhatsApp !== undefined ? !!p.canWhatsApp : (
      _inPartnerOrg ? partnerOrgCan('chat_whatsapp') : true
    );
    const _adminNavCfg = {
      canMasterPanel, canSaques, canCadFunc, canProposta, canClientes, _inPartnerOrg,
      canPartnerOpsHub, canRanking, canLoja, canSimulacao, canChamados, canSupervisorPanel,
      canPartnerDashboard, canTeamBillingChart, canLeadsManager, canTreinamentos, canTimIndicacao, canTimEsteira,
      canContestacao, canFiscalParceiro, canMarketplaceBlu, canFornecedorFinanceiro, canContaCorrente,
      canFinanceiroHub, canMonitoriaAtendimento, canJuridicoHub, canWhatsApp,
      canMeetings: false,
    };
    if (IS_PORTARIA) {
      Object.assign(_adminNavCfg, {
        canMasterPanel: false, canSaques: false, canCadFunc: false, canProposta: false,
        canClientes: false, canPartnerOpsHub: false, canRanking: false, canLoja: true,
        canSimulacao: false, canChamados: true, canSupervisorPanel: false,
        canPartnerDashboard: false, canTeamBillingChart: false, canLeadsManager: false,
        // Portaria: treinamentos só se liberado explicitamente em permissions.canTreinamentos
        canTreinamentos: p.canTreinamentos === true,
        canTimIndicacao: false, canTimEsteira: false, canContestacao: false,
        canFiscalParceiro: false, canMarketplaceBlu: false, canFornecedorFinanceiro: false,
        canContaCorrente: false, canFinanceiroHub: false, canMonitoriaAtendimento: false,
        canJuridicoHub: false, canWhatsApp: false, canMeetings: false, canBolao: true,
      });
    }
    window.__ADMIN_NAV_CFG__ = _adminNavCfg;
    _applyAdminNavVisibility(_adminNavCfg);
    if (typeof unlockUiOverlays === 'function') unlockUiOverlays();
    if (IS_PORTARIA) _applyPortariaNavExtras();
    if (window.PainelSonhos && typeof PainelSonhos.applyAdminNav === 'function') {
      PainelSonhos.applyAdminNav(s.role);
    }
    if (!_explicitLanding) {
      if (window.PainelSonhos && PainelSonhos.shouldLandOnInicio(s.role, {
        partnerOrg: !!PARTNER_ROOT_ID,
        partnerLanding: !!PARTNER_ROOT_ID,
        canMasterPanel,
        canPartnerDashboard,
      })) {
        landingSection = 'secInicio';
      } else {
        landingSection = 'secInicio';
      }
    }
    _bootShowLanding(landingSection);
    if (landingSection === 'secRanking' && !canRanking) {
      landingSection = _inPartnerOrg
        ? (canPartnerDashboard ? 'secDashboard' : (canProposta ? 'secManageProposals' : 'secMyProfile'))
        : 'secInicio';
      _explicitLanding = false;
    }

    if (employeesManagedInRhHub() && landingSection === 'secEmployees') {
      goToRhFuncionarios();
      return;
    }

    /* Financeiro mantém Painel Master no admin (hub Financeiro via nav). Sem redirect forçado. */

    const propSub = document.getElementById('manageProposalsSubtitle');
    if (propSub) {
      propSub.textContent = '';
      propSub.style.display = 'none';
      propSub.setAttribute('hidden', '');
    }

    initSidebarToggle(); initNav();
    _wireLeadsManagerNav();
    _wireBeneficiosNav();
    if (window.RouletteUI) RouletteUI.ensureRouletteDOM();

    if (canMasterPanel) {
      if (!_explicitLanding) landingSection = 'secInicio';
      _bootShowLanding(landingSection);
      const criticalTasks = [
        _bootRace(renderDashboard(), 45000, 'Dashboard'),
        employeesManagedInRhHub() ? Promise.resolve() : _bootRace(renderEmployeesTable(), 45000, 'Funcionários'),
        _bootRace(renderAdminRanking(), 30000, 'Ranking'),
      ];
      const deferredTasks = [
        renderTeamBillingChart(),
        renderMasterPanel(),
        renderBalanceHistory(),
        populateBalanceSelect(),
        renderProductsTable(),
        renderOrdersTable(),
      ];
      if (canSupervisorPanel) deferredTasks.push(renderFeedbackSection());
      if (canSaques) deferredTasks.push(renderWithdrawalsTable());
      await _bootSettle(criticalTasks, 50000);
      void _bootSettle(deferredTasks, 45000);
      try { updatePendingBadge(); } catch (_) { /* noop */ }
      if (canSaques) { try { updateWithdrawalsBadge(); } catch (_) { /* noop */ } }
      _startAdminLiveRefresh();

    } else if (IS_PARCEIRO || IS_PARTNER_STAFF) {
      const _staffRole = s.role;
      const _canPropPartner = partnerOrgCan('visualizar_propostas') || partnerOrgCan('cadastrar_proposta');
      if (!_explicitLanding) landingSection = 'secInicio';
      const bootTasks = [];
      if (CAN_EMPLOYEES_PANEL) bootTasks.push(renderEmployeesTable());
      if (landingSection === 'secDashboard') {
        bootTasks.push(renderDashboard().catch(e => console.warn('[dashboard boot]', e)));
      }
      if ((_canPropPartner || landingSection === 'secManageProposals') && window.Proposals) {
        bootTasks.push(Proposals.renderAdminList().catch(e => console.warn('[proposals boot]', e)));
      }
      if (landingSection === 'secManageTickets' && window.Tickets) {
        bootTasks.push(Promise.resolve().then(() => { try { Tickets.init(); } catch (_) { /* noop */ } }));
      }
      await _bootSettle(bootTasks);

    } else if (IS_SUPERVISOR || IS_OUVIDORIA) {
      if (!_explicitLanding) landingSection = 'secInicio';
      const bootTasks = [];
      if (CAN_EMPLOYEES_PANEL) bootTasks.unshift(renderEmployeesTable());
      if ((canProposta || landingSection === 'secManageProposals') && window.Proposals) {
        bootTasks.push(Proposals.renderAdminList().catch(e => console.warn('[proposals boot]', e)));
      }
      if (canTeamBillingChart) {
        bootTasks.push(renderDashboard().catch(e => console.warn('[dashboard boot]', e)));
        bootTasks.push(renderTeamBillingChart().catch(e => console.warn('[team billing boot]', e)));
      }
      if (canRanking) {
        bootTasks.push(renderAdminRanking().catch(e => console.warn('[ranking boot]', e)));
      }
      await _bootSettle(bootTasks);

    } else if (IS_BACKOFFICE) {
      if (!_explicitLanding) landingSection = 'secInicio';
      if (window.Proposals) await Proposals.renderAdminList().catch(e => console.warn('[proposals boot]', e));

    } else if (IS_OPERACIONAL) {
      if (!_explicitLanding) landingSection = 'secInicio';
      if (window.Proposals) await Proposals.renderAdminList().catch(e => console.warn('[proposals boot]', e));

    } else if (IS_VENDEDOR_ADM) {
      if (!_explicitLanding) landingSection = 'secInicio';
      await _bootSettle([renderEmployeesTable(), window.Proposals ? Proposals.renderAdminList() : Promise.resolve()]);

    } else if (IS_PORTARIA) {
      landingSection = 'secInicio';
      await _bootSettle([
        window.Tickets ? Promise.resolve().then(() => { try { Tickets.init(); } catch (_) { /* noop */ } }) : Promise.resolve(),
      ]);

    } else {
      if (!_explicitLanding) landingSection = 'secInicio';
      _bootShowLanding(landingSection);
      const _tailTasks = [employeesManagedInRhHub() ? Promise.resolve() : renderEmployeesTable()];
      if (landingSection === 'secDashboard') _tailTasks.push(renderDashboard().catch(e => console.warn('[dashboard boot]', e)));
      await _bootSettle(_tailTasks);
    }

    try {
      await ensureScript('../js/roulette-ui.js');
      if (window.RouletteUI?.renderRoulettePage) {
        await RouletteUI.renderRoulettePage().catch(() => {});
      }
    } catch (_) { /* roleta opcional — não bloqueia boot */ }
    if (window.BolaoCopa) {
      try {
        BolaoCopa.ensureDom();
        await BolaoCopa.applyNavVisibility();
        if (IS_PORTARIA) _applyPortariaNavExtras();
      } catch (e) { console.warn('[admin boot] BolaoCopa', e); }
    }

    document.querySelectorAll('[data-section]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const sec = btn.dataset.section;
        try {
          await ensureSectionScripts(sec);
        } catch (e) {
          console.warn('[section lazy]', sec, e);
          if (typeof showToast === 'function') showToast('Não foi possível carregar este módulo.', 'error');
          return;
        }
        if (sec === 'secWhatsApp') {
          try {
            await ensureScript('../js/whatsapp-chat.js');
            if (window.WhatsAppChat?.init) await WhatsAppChat.init();
          } catch (e) {
            console.warn('[wa lazy]', e);
            if (typeof showToast === 'function') showToast('Não foi possível carregar o WhatsApp.', 'error');
          }
        }
        if (sec === 'secMarketplaceBlu' || sec === 'secMarketplaceManage' || sec === 'secMarketplaceOrders') {
          try { await ensureScript('../js/marketplace-blu.js'); } catch (e) { console.warn('[mkt lazy]', e); }
        }
        if (sec==='secInicio' && window.PainelSonhos) await PainelSonhos.render('painelSonhosRoot');
        if (sec==='secBolaoCopa' && window.BolaoCopa) await BolaoCopa.render();
        if (sec==='secEmployees') {
          if (!CAN_EMPLOYEES_PANEL) return;
          if (employeesManagedInRhHub()) {
            goToRhFuncionarios();
            return;
          }
          if ((IS_MASTER || IS_FUNDA) && !window._keepPartnerTeamOverride) {
            _empPartnerRootOverride = null;
            const empSub = document.getElementById('empPageSubtitle');
            if (empSub) empSub.textContent = 'Cadastro e gestão da equipe';
          }
          window._keepPartnerTeamOverride = false;
          await renderEmployeesTable();
        }
        if (sec==='secProducts')    await renderProductsTable();
        if (sec==='secOrders')      await renderOrdersTable();
        if (sec==='secWithdrawals') await renderWithdrawalsTable();
        if (sec==='secDashboard')   {
          await renderDashboard();
          if (_canViewTeamBillingChart()) {
            await renderTeamBillingChart();
          }
        }
        if (sec==='secRanking') {
          if (!window.__ADMIN_NAV_CFG__?.canRanking) return;
          if (typeof SalesRanking !== 'undefined' && SalesRanking.invalidateCache) SalesRanking.invalidateCache();
          await renderAdminRanking();
          return;
        }
        if (sec==='secReport') return;
        if (sec==='secFeedback') { await renderFeedbackSection(); }
        if (sec==='secBalance')     { await populateBalanceSelect(); await renderBalanceHistory(); }
        if (sec==='secMaster')      await renderMasterPanel();
        if (sec==='secPartners') {
          if (window.Partners?.render || window.Partners?.init) {
            try { await (window.Partners.render?.() || window.Partners.init?.()); } catch (_) { /* noop */ }
          }
          return;
        }
        if (sec==='secMyProfile') {
          showLoading('Carregando perfil…');
          try { await renderMyProfile(); } finally { hideLoading(); }
        }
        if (sec==='secClients')     await renderClientsTable();
        if (sec==='secGestaoBeneficios' && window.BeneficiosAdmin?.init) await BeneficiosAdmin.init();
        if (sec==='secClubeBeneficios' && window.BeneficiosClube?.init) await BeneficiosClube.init();
        if (sec==='secCreateProposal') { if(window.masterProposalManager) window.masterProposalManager.init(); }
        if (sec==='secManageProposals') { if(window.Proposals) await Proposals.renderAdminList(); }
        if (sec==='secPartnerOps') { if (window.PartnerOps) await PartnerOps.renderPanel(); }
        if (sec==='secSimulacao') { if (window.SimulacaoTroco) SimulacaoTroco.init(); }
        if (sec==='secManageTickets')   { if(window.Tickets) await Tickets.renderAdminList(); }
        if (sec==='secStore')          { if (typeof renderAdminPrizeStore === 'function') await renderAdminPrizeStore(); }
        if (sec==='secRoleta' && window.RouletteUI) await RouletteUI.renderRoulettePage();
        if (sec==='secTimIndicacao' && window.Tim) await Tim.renderIndicacao();
        if (sec==='secTimEsteira' && window.Tim) await Tim.renderEsteira();
        if (sec==='secContestacao' && window.Contestacao) await Contestacao.render();
        if (sec==='secFiscalParceiro' && window.FiscalParceiro) await FiscalParceiro.render();
        if (sec==='secTrainings' && window.Trainings) await Trainings.renderEmployee();
        if (sec==='secTrainingsManage' && window.Trainings) await Trainings.renderAdminManage();
        if (sec==='secTrainingsRh' && window.Trainings) await Trainings.renderRhReport();
        if (sec==='secMarketplaceBlu' && window.MarketplaceBlu) await MarketplaceBlu.renderShop();
        if (sec==='secMarketplaceManage' && window.MarketplaceBlu) await MarketplaceBlu.renderCatalogAdmin();
        if (sec==='secMarketplaceOrders' && window.MarketplaceBlu) await MarketplaceBlu.renderOrdersAdmin();
        if (sec==='secFornecedorFinanceiro' && window.FornecedorFinanceiro) await FornecedorFinanceiro.render();
        if (sec==='secContaCorrente' && window.ContaCorrente) await ContaCorrente.render();
        if (sec==='secContaCorrenteGestao' && window.ContaCorrente) await ContaCorrente.renderGestao();
      });
    });

    if (window.Tim && typeof Tim.init === 'function') Tim.init();
    if (window.Contestacao && typeof Contestacao.init === 'function') Contestacao.init();
    if (typeof wireNavButton === 'function') {
      document.querySelectorAll('[data-section]:not([data-nav-wired-ui])').forEach(wireNavButton);
    }
    if (window.FiscalParceiro && typeof FiscalParceiro.init === 'function') FiscalParceiro.init();
    if (window.Trainings && typeof Trainings.init === 'function') Trainings.init();
    if (window.MarketplaceBlu && typeof MarketplaceBlu.init === 'function') MarketplaceBlu.init();
    if (window.FornecedorFinanceiro && typeof FornecedorFinanceiro.init === 'function') FornecedorFinanceiro.init();
    if (window.ContaCorrente && typeof ContaCorrente.init === 'function') ContaCorrente.init();
    if (window.WhatsAppChat && typeof WhatsAppChat.applyNavVisibility === 'function') WhatsAppChat.applyNavVisibility();
    if (window.Trainings) {
      try { await Trainings.updateBadge(); } catch (_) { /* noop */ }
      try { await Trainings.checkPendingOnLogin(); } catch (_) { /* noop */ }
    }

    document.getElementById('addBalanceForm')?.addEventListener('submit', async e => {
      e.preventDefault();
      const empId  = document.getElementById('balanceEmployee').value;
      const op     = document.getElementById('balanceOperation').value;
      const rawAmt = document.getElementById('balanceAmount').value;
      const amt = _parseBalanceFormAmount(op, rawAmt, false);
      const reason = document.getElementById('balanceReason').value.trim();
      if (!empId || !reason) { showToast('Preencha todos os campos.', 'warning'); return; }
      const valMsg = _balanceAmountValidationMessage(op, amt, false);
      if (valMsg) { showToast(valMsg, 'warning'); return; }

      const emp = await DB.getUser(empId);
      if (!emp) { showToast('Funcionário não encontrado.', 'error'); return; }
      if (typeof isUserInPartnerNetworkSync === 'function' && isUserInPartnerNetworkSync(emp)) {
        showToast('Rede parceira usa saldo em R$. Use RH → Cadastrar Parceiro → Distribuir saldo.', 'warning');
        return;
      }
      if (IS_SUPERVISOR || PARTNER_ROOT_ID) { showToast('Sem permissão para alterar saldo.', 'error'); return; }
      if (!IS_MASTER && !IS_FINANCIAL && !IS_GERENTE && !IS_RH && emp.admin_id !== ADMIN_ID) {
        showToast('Acesso negado.', 'error');
        return;
      }

      showLoading('Atualizando saldo...');
      try {
        const nb = await applyBalanceAdjustment(empId, op, amt, reason, { screen: 'gerenciar_saldo' });
        invalidateSouBluCaches();
        document.getElementById('addBalanceForm').reset();
        syncBalanceAmountByOperation();
        await Promise.all([
          renderBalanceHistory(),
          renderEmployeesTable(),
          renderDashboard(),
          populateBalanceSelect(),
          renderMasterPanel(),
        ]);
        showToast(`${emp.name}: ${formatCurrency(nb, emp)}`, 'success');
      } catch (err) {
        showToast(err.message || 'Erro ao atualizar saldo.', 'error');
      } finally { hideLoading(); }
    });

    document.getElementById('partnerBalanceForm')?.addEventListener('submit', async e => {
      e.preventDefault();
      if (!IS_MASTER && !IS_FUNDA && !IS_FINANCIAL && !IS_RH) {
        showToast('Sem permissão para distribuir saldo.', 'error');
        return;
      }
      const partnerRootId = document.getElementById('partnerBalanceRootId')?.value;
      const op = document.getElementById('partnerBalanceOperation')?.value;
      const rawAmt = document.getElementById('partnerBalanceAmount')?.value;
      const reason = document.getElementById('partnerBalanceReason')?.value?.trim();
      const amt = _parseBalanceFormAmount(op, rawAmt, true);
      const gestor = partnerRootId ? await _partnerBalanceGestorRow(partnerRootId) : null;
      const empId = gestor?.id;
      if (!partnerRootId || !empId || !reason) {
        showToast('Preencha todos os campos.', 'warning');
        return;
      }
      const valMsg = _balanceAmountValidationMessage(op, amt, true);
      if (valMsg) { showToast(valMsg, 'warning'); return; }

      showLoading('Distribuindo saldo...');
      try {
        const emp = gestor || await DB.getUser(empId);
        const nb = await applyBalanceAdjustment(empId, op, amt, reason, {
          screen: 'distribuir_saldo_parceiro',
          partner_root_id: partnerRootId,
        });
        invalidateSouBluCaches();
        document.getElementById('partnerBalanceReason').value = '';
        document.getElementById('partnerBalanceAmount').value = '';
        await Promise.all([
          populatePartnerBalanceSelect(partnerRootId),
          renderPartnerBalanceTeamList(partnerRootId),
          renderPartnerBalanceHistory(partnerRootId),
          renderPartnersPanel(),
        ]);
        showToast(`Gestor ${emp?.name || 'parceiro'}: ${formatCurrency(nb, emp)}`, 'success');
      } catch (err) {
        console.error('[partnerBalanceForm]', err);
        showToast(err.message || 'Erro ao distribuir saldo.', 'error');
      } finally { hideLoading(); }
    });

    wireBalanceOperationField();
  } catch(e) {
    if (e.message==='AUTH_REDIRECT') return;
    console.error('[SOU+BLU Boot Error]', e);
    const bootMsg = String(e.message || 'falha ao carregar');
    showToast(`Erro: ${bootMsg}`, 'error', 8000);
    if (document.getElementById('secDashboard')?.classList.contains('active')) {
      const stats = document.getElementById('dashStats');
      if (stats) stats.innerHTML = _dashRetryHtml(bootMsg);
    }
  } finally {
    if (window.__ADMIN_NAV_CFG__) {
      _applyAdminNavVisibility(window.__ADMIN_NAV_CFG__);
      if (IS_PORTARIA) _applyPortariaNavExtras();
    }
    if (Auth.getSession() && typeof navigateTo === 'function') {
      const _sess = Auth.getSession();
      if (landingSection === 'secRanking' && !window.__ADMIN_NAV_CFG__?.canRanking) {
        const _cfg = window.__ADMIN_NAV_CFG__ || {};
        landingSection = _cfg._inPartnerOrg
          ? (_cfg.canPartnerDashboard ? 'secDashboard' : (_cfg.canProposta ? 'secManageProposals' : 'secMyProfile'))
          : 'secInicio';
      }
      if (!_explicitLanding) {
        landingSection = 'secInicio';
      }
      if (landingSection === 'secContestacao' && window.Contestacao) {
        try {
          Contestacao.ensureUi();
          await Contestacao.render();
        } catch (e) { console.warn('[contestacao boot]', e); }
      }
      if (!document.querySelector('.section.active')) {
        _bootShowLanding(landingSection || 'secInicio');
      } else {
        _bootShowLanding(landingSection);
      }
      if (landingSection === 'secInicio' && window.PainelSonhos) {
        try {
          const root = document.getElementById('painelSonhosRoot');
          if (root && !root.innerHTML.trim()) {
            root.innerHTML = '<div class="card card-padded text-center text-muted" style="padding:32px;">Carregando painel…</div>';
          }
          await Promise.race([
            PainelSonhos.render('painelSonhosRoot'),
            new Promise((_, reject) => setTimeout(() => reject(new Error('painel timeout')), 15000)),
          ]);
        } catch (e) {
          console.warn('[inicio boot]', e);
          const root = document.getElementById('painelSonhosRoot');
          if (root && !root.querySelector('.painel-sonhos-wrap')) {
            root.innerHTML = '<div class="card card-padded text-center"><p class="text-muted">Não foi possível carregar o painel agora.</p><button type="button" class="btn btn-primary btn-sm" onclick="PainelSonhos && PainelSonhos.render(\'painelSonhosRoot\')">Tentar novamente</button></div>';
          }
        }
      }
      if (landingSection === 'secDashboard') {
        try {
          const dash = document.getElementById('secDashboard');
          const stats = document.getElementById('dashStats');
          if (dash && (!stats || !stats.innerHTML.trim())) {
            await _bootRace(renderDashboard(), 45000, 'Dashboard');
          }
          if (stats && !stats.innerHTML.trim()) {
            stats.innerHTML = _dashRetryHtml('O resumo não carregou. Verifique a conexão com o servidor.');
          }
        } catch (e) {
          console.warn('[dashboard finally]', e);
          const stats = document.getElementById('dashStats');
          if (stats && !stats.innerHTML.trim()) {
            stats.innerHTML = _dashRetryHtml(String(e.message || 'Falha ao carregar dashboard'));
          }
        }
      }
      if (landingSection === 'secManageTickets' && window.Tickets) {
        try { await Tickets.renderAdminList(); } catch (e) { console.warn('[tickets boot]', e); }
      }
    }
    hideLoading();
  }
});

/* ══════════════════════════════════════════════
   DASHBOARD
══════════════════════════════════════════════ */
async function _ordersForRole() {
  if (IS_MASTER || IS_GERENTE || IS_FINANCIAL || IS_RH || IS_DIRETORIA) return DB.getOrders();
  if (IS_DESENVOLVEDOR) {
    return DB.getOrdersByDepartment(ADMIN_ID, window.USER_DEPT || 'Desenvolvimento');
  }
  return DB.getOrdersByAdmin(ADMIN_ID);
}

async function _transactionsForRole() {
  if (IS_MASTER || IS_GERENTE || IS_FINANCIAL || IS_RH || IS_DIRETORIA) return DB.getTransactions();
  if (IS_DESENVOLVEDOR) {
    return DB.getTransactionsByDepartment(ADMIN_ID, window.USER_DEPT || 'Desenvolvimento');
  }
  return DB.getTransactionsByAdmin(ADMIN_ID);
}

/** Mesmo conjunto de IDs em dashboard, pedidos, pontos e perfil (sempre inclui o usuário logado). */
async function _scopedUserIds() {
  if (_hasCompanyWideDashboard() || IS_MASTER || IS_GERENTE || IS_FINANCIAL || IS_RH || IS_DIRETORIA || IS_FUNDA) {
    const all = await DB.getAllUsers().catch(() => []);
    const internal = typeof filterSouBluInternalUsers === 'function'
      ? filterSouBluInternalUsers(all)
      : all;
    return new Set(internal.map(u => u.id));
  }
  if (IS_DESENVOLVEDOR) {
    return await DB.getDepartmentTeamIds(ADMIN_ID, window.USER_DEPT || 'Desenvolvimento');
  }
  if (PARTNER_ROOT_ID) {
    const team = await DB.getPartnerTeam(PARTNER_ROOT_ID).catch(() => []);
    const ids = new Set(team.map(e => e.id));
    ids.add(PARTNER_ROOT_ID);
    return ids;
  }
  if (IS_SUPERVISOR || IS_SUP_BACKOFFICE) {
    if (_isCommercialSupervisor()) {
      const emps = await _getMergedTeamEmployees();
      const ids = new Set(emps.map((e) => e.id));
      const peerIds = await _resolveMergedSupervisorAdminIds(ADMIN_ID, Auth.getSession()?.name);
      peerIds.forEach((id) => ids.add(id));
      if (ADMIN_ID) ids.add(ADMIN_ID);
      return ids;
    }
    const emps = await DB.getEmployeesByAdmin(ADMIN_ID).catch(() => []);
    const ids = new Set(emps.map(e => e.id));
    if (ADMIN_ID) ids.add(ADMIN_ID);
    return ids;
  }
  if (IS_BACKOFFICE || IS_OPERACIONAL || IS_VENDEDOR_ADM) {
    const ids = new Set();
    if (ADMIN_ID) ids.add(ADMIN_ID);
    return ids;
  }
  const emps = await DB.getEmployeesByAdmin(ADMIN_ID).catch(() => []);
  const ids = new Set(emps.map(e => e.id));
  if (ADMIN_ID) ids.add(ADMIN_ID);
  return ids;
}

async function _employeesForRole() {
  if (_hasCompanyWideDashboard() || IS_MASTER || IS_FINANCIAL || IS_RH) return DB.getAllEmployees();
  if (IS_DESENVOLVEDOR) {
    const dept = window.USER_DEPT || 'Desenvolvimento';
    const all = await DB.getAllEmployees();
    return all.filter(e => e.role === 'desenvolvedor' || e.department === dept);
  }
  if (PARTNER_ROOT_ID) return DB.getPartnerTeam(PARTNER_ROOT_ID);
  if (_isCommercialSupervisor()) return _getMergedTeamEmployees();
  if (IS_SUPERVISOR) return DB.getEmployeesByAdmin(ADMIN_ID);
  return DB.getEmployeesByAdmin(ADMIN_ID);
}

let _dashRenderInflight = null;
let _dashRenderQueued = null;

/**
 * Chamada durante uma renderização em andamento não é descartada: agenda
 * mais uma passada ao final, para refletir filtros/dados alterados no meio.
 * @param {{reuseProposals?: boolean}} [opts] reuseProposals: usa o cache de propostas (troca de filtro).
 */
async function renderDashboard(opts = {}) {
  if (_dashRenderInflight) {
    const reuse = !!opts.reuseProposals && (_dashRenderQueued ? _dashRenderQueued.reuseProposals : true);
    _dashRenderQueued = { reuseProposals: reuse };
    return _dashRenderInflight;
  }
  _dashRenderInflight = (async () => {
    let next = opts;
    while (next) {
      _dashRenderQueued = null;
      await _renderDashboardBody(next);
      next = _dashRenderQueued;
    }
  })();
  try {
    return await _dashRenderInflight;
  } finally {
    _dashRenderInflight = null;
  }
}

async function _renderDashboardBody(opts = {}) {
  const _fillDashErr = (msg) => {
    const html = _dashRetryHtml(msg);
    const _ds = document.getElementById('dashStats');
    if (_ds) _ds.innerHTML = html;
    const _dr = document.getElementById('dashRanking');
    const _do = document.getElementById('dashOrders');
    if (_dr) _dr.innerHTML = '<div class="text-muted text-center" style="padding:20px;">Indisponível.</div>';
    if (_do) _do.innerHTML = '<div class="text-muted text-center" style="padding:20px;">Indisponível.</div>';
  };
  _ensureDashPlaceholder('Carregando dashboard…');
  try {
  const _fullOrg = _hasCompanyWideDashboard()
    || (IS_MASTER || IS_GERENTE || IS_FINANCIAL || IS_RH || IS_DIRETORIA || IS_FUNDA);
  const _isMasterLike = _fullOrg || IS_DESENVOLVEDOR;

  const _globalCatalog =
    _isMasterLike ||
    IS_SUPERVISOR || PARTNER_ROOT_ID || IS_BACKOFFICE || IS_OPERACIONAL || IS_SUP_BACKOFFICE || IS_VENDEDOR_ADM;

  let scopedIds;
  let allUsersPts = null;
  if (_fullOrg) {
    if (Array.isArray(_allUsersCache) && _allUsersCache.length) {
      allUsersPts = _allUsersCache;
    } else {
      allUsersPts = await _bootRace(DB.getAllUsers(), 35000, 'Lista de usuários').catch(() => []);
      if (Array.isArray(allUsersPts) && allUsersPts.length) _allUsersCache = allUsersPts;
    }
    const internalUsers = typeof filterSouBluInternalUsers === 'function'
      ? filterSouBluInternalUsers(allUsersPts)
      : (allUsersPts || []);
    scopedIds = new Set(internalUsers.map((u) => u.id));
  } else {
    scopedIds = await _scopedUserIds();
  }

  let emps, orders, txs, prods;
  const prodProm = _globalCatalog ? DB.getCatalogProducts() : DB.getProducts(ADMIN_ID);

  let allProps = [];
  if (_fullOrg) {
    const [rEmps, rOrders, rTxs, rProds, rProps] = await Promise.allSettled([
      DB.getAllEmployees(),
      _ordersForRole(),
      _transactionsForRole(),
      prodProm,
      _loadBillingProposals(!opts.reuseProposals),
    ]);
    emps = rEmps.status === 'fulfilled' ? (rEmps.value || []) : [];
    orders = rOrders.status === 'fulfilled' ? (rOrders.value || []) : [];
    txs = rTxs.status === 'fulfilled' ? (rTxs.value || []) : [];
    prods = rProds.status === 'fulfilled' ? (rProds.value || []) : [];
    allProps = rProps.status === 'fulfilled' ? (rProps.value || []) : [];
    if (rProps.status === 'rejected') console.warn('[dashboard] propostas:', rProps.reason);
    _allProposalsCache = allProps;
    window._dashProposalsCache = allProps;
    window._dashBillingFilter = _teamBillingFilter;
    window._dashBillingStatusFilter = _teamBillingStatusFilter;
  } else if (IS_DESENVOLVEDOR) {
    [emps, orders, txs, prods] = await Promise.all([
      _employeesForRole(),
      _ordersForRole(),
      _transactionsForRole(),
      prodProm,
    ]);
  } else if (IS_SUPERVISOR || PARTNER_ROOT_ID) {
    [emps, orders, txs, prods] = await Promise.all([
      _employeesForRole(),
      _ordersForRole(),
      _transactionsForRole(),
      prodProm,
    ]);
    if (_isCommercialSupervisor()) {
      const teamIds = await _getMergedTeamScopeIds();
      const teamSet = new Set(teamIds.map(String));
      if (!_allUsersCache?.length) _allUsersCache = await DB.getAllUsers().catch(() => []);
      const usersByVendorName = typeof _buildUsersByVendorName === 'function'
        ? _buildUsersByVendorName(_allUsersCache || [])
        : new Map();
      const rawProps = typeof DB._fetchProposalsForVendorIds === 'function'
        ? await DB._fetchProposalsForVendorIds(teamIds).catch(() => [])
        : (typeof DB.listProposalsLite === 'function'
          ? await DB.listProposalsLite({ all: true }).catch(() => [])
          : []);
      allProps = (rawProps || []).filter((p) => {
        const vid = typeof _resolveProposalVendorId === 'function'
          ? _resolveProposalVendorId(p, usersByVendorName)
          : String(p.vendorId || p.vendor_id || p.employee_id || '');
        return vid && teamSet.has(String(vid));
      });
      _allProposalsCache = allProps;
    }
  } else {
    /* Backoffice / operacional / vendedor ADM: cards de propostas e faturamento com as próprias propostas. */
    const ownProps = (IS_BACKOFFICE || IS_OPERACIONAL || IS_VENDEDOR_ADM) && ADMIN_ID
      ? DB.getProposals(ADMIN_ID, { id: ADMIN_ID, name: Auth.getSession()?.name || '' }).catch((e) => {
        console.warn('[dashboard] propostas próprias:', e);
        return [];
      })
      : Promise.resolve([]);
    let rawOwn;
    [emps, orders, txs, prods, rawOwn] = await Promise.all([
      _employeesForRole(),
      _ordersForRole(),
      _transactionsForRole(),
      prodProm,
      ownProps,
    ]);
    allProps = Array.isArray(rawOwn) ? rawOwn : [];
  }

  orders = (orders || []).filter(o => scopedIds.has(o.employee_id));
  txs = (txs || []).filter(t => scopedIds.has(t.employee_id));

  emps = emps || [];
  orders = orders || [];
  txs = txs || [];
  prods = prods || [];

  const totalD = txs.filter(t => t.type === 'credit').reduce((s, t) => s + (parseFloat(t.amount) || 0), 0);
  const ptsPool = (_fullOrg ? (allUsersPts || []) : emps)
    .filter(e => e.active !== false && scopedIds.has(e.id));
  const totalB = ptsPool
    .filter(e => typeof isUserInPartnerNetworkSync !== 'function' || !isUserInPartnerNetworkSync(e))
    .reduce((s, e) => s + userPts(e), 0);
  if (IS_DESENVOLVEDOR && ptsPool.length === 1 && ptsPool[0]?.id === ADMIN_ID) {
    const meFresh = await DB.getUser(ADMIN_ID).catch(() => null);
    if (meFresh) ptsPool[0] = meFresh;
  }
  const empStatLabel =
    _fullOrg ? 'Total Funcionários'
      : PARTNER_ROOT_ID ? 'Equipe do parceiro'
      : IS_DESENVOLVEDOR ? 'Time Desenvolvimento' : 'Minha Equipe';

  if (_isPartnerOrgUser()) {
    const card = document.getElementById('teamBillingCard');
    if (card) card.style.display = 'none';
  }

  const _ds = document.getElementById('dashStats');

  if (PARTNER_ROOT_ID) {
    const [rawProps, rawClients] = await Promise.all([
      DB.getProposals(null, null, { partnerRootId: PARTNER_ROOT_ID }).catch(() => []),
      DB.getClients({ partnerRootId: PARTNER_ROOT_ID, pageSize: 500 }).catch(() => []),
    ]);
    const stats = _partnerOrgStats(
      PARTNER_ROOT_ID,
      emps,
      Array.isArray(rawProps) ? rawProps : [],
      Array.isArray(rawClients) ? rawClients : [],
    );
    const fmtR = v => 'R$ ' + parseFloat(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 });
    if (_ds) {
      _ds.innerHTML = [
        statCardHtml({ icon: 'users', color: 'blue', label: empStatLabel, value: stats.activeTeam.length, sub: `${stats.team.length} cadastrados` }),
        statCardHtml({ icon: 'clients', color: 'green', label: 'Clientes', value: stats.clients.length, sub: 'da sua organização' }),
        statCardHtml({ icon: 'proposals', color: 'orange', label: 'Propostas', value: stats.proposals.length, sub: `${stats.countOpen} em aberto` }),
        statCardHtml({ icon: 'billing', color: 'yellow', label: 'Faturamento (mês)', value: fmtR(stats.monthBilling), sub: `${stats.countPaid} pagas no total`, valueStyle: 'font-size:17px;' }),
      ].join('');
    }

    const _dr = document.getElementById('dashRanking');
    if (_dr) {
      const h3 = _dr.closest('.card')?.querySelector('h3');
      if (h3) h3.textContent = ' Equipe do parceiro';
      const sub = _dr.closest('.card')?.querySelector('p');
      if (sub) sub.textContent = 'Vendedores e backoffice';
      _dr.innerHTML = !stats.activeTeam.length
        ? '<div class="text-muted text-center" style="padding:20px;">Cadastre a equipe em Funcionários.</div>'
        : stats.activeTeam.map(e => `
          <div style="display:flex;align-items:center;gap:12px;padding:10px 0;border-bottom:1px solid var(--color-border);">
            ${avatarHtml(e.name, 'avatar-sm', e.photo_url || '')}
            <div style="flex:1;"><div style="font-weight:700;font-size:13px;">${e.name}</div><div style="font-size:11px;color:var(--color-text-muted);">${_PARTNER_ROLE_LABELS[e.role] || e.role}</div></div></div>`).join('');
    }

    const _do = document.getElementById('dashOrders');
    if (_do) {
      const h3o = _do.closest('.card')?.querySelector('h3');
      if (h3o) h3o.textContent = ' Últimas propostas';
      _do.innerHTML = !stats.recent.length
        ? '<div class="text-muted text-center" style="padding:20px;">Nenhuma proposta.</div>'
        : stats.recent.map(pr => {
          const st = pr.status || '—';
          const badge = st === 'Pago' ? 'badge-success' : st === 'Cancelado' ? 'badge-danger' : 'badge-warning';
          return `<div style="display:flex;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid var(--color-border);"><div style="flex:1;"><div style="font-weight:700;font-size:13px;">${pr.numero || pr.id} · ${pr.clientName || '—'}</div><div style="font-size:11px;color:var(--color-text-muted);">${pr.vendorName || '—'}</div></div><span class="badge ${badge}">${st}</span></div>`;
        }).join('');
    }
    return;
  }

  if (!_ds) {
    _fillDashErr('Resumo indisponível nesta tela.');
    return;
  }

  const fmtR = v => 'R$ ' + parseFloat(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 });
  const dashStatusKey = _teamBillingStatusFilter || 'total';
  const propPaidAmtDash = (p) => (_proposalIsPaid(p)
    ? (typeof DB.proposalAmount === 'function' ? DB.proposalAmount(p) : _teamBillingChartAmt(p, 'pagas'))
    : 0);
  const propBrutoDash = (p) => (typeof DB.proposalGrossAmount === 'function' ? DB.proposalGrossAmount(p) : 0);
  const alignWithBillingChart = _canViewTeamBillingChart();
  const _ownPropsView = !alignWithBillingChart && (IS_BACKOFFICE || IS_OPERACIONAL || IS_VENDEDOR_ADM);
  let dashBillingProps = alignWithBillingChart
    ? _filterPropsForTeamBilling(allProps || [], _teamBillingFilter, _teamBillingStatusFilter)
    : (allProps || []).filter((p) => _proposalIsPaid(p));
  /* Mesmo fallback do gráfico: período vazio (hoje/semana/mês) sem filtro dimensional → todo o histórico. */
  if (alignWithBillingChart && !dashBillingProps.length && (allProps || []).length
    && (_teamBillingFilter === 'month' || _teamBillingFilter === 'week' || _teamBillingFilter === 'day')
    && !_hasActiveDashDimFilters()) {
    dashBillingProps = _filterPropsForTeamBilling(allProps, 'all', _teamBillingStatusFilter);
  }
  const dashPropCount = alignWithBillingChart ? dashBillingProps.length : (allProps || []).length;
  const dashPaidCount = dashBillingProps.filter((p) => _proposalIsPaid(p)).length;
  const dashPaidTotal = dashBillingProps.reduce((s, p) => s + propPaidAmtDash(p), 0);
  const dashBillingTotalBruto = dashBillingProps.reduce((s, p) => s + propBrutoDash(p), 0);
  const dashShownVal = dashStatusKey === 'canceladas' || dashStatusKey === 'digitadas' || dashStatusKey === 'cadastradas'
    ? dashBillingTotalBruto
    : dashPaidTotal;
  window._dashBillingTotal = dashPaidTotal;
  window._dashBillingTotalBruto = dashBillingTotalBruto;
  window._dashPropCount = dashPropCount;
  const dashBillingSub = alignWithBillingChart
    ? `produção: ${fmtR(dashBillingTotalBruto)}`
    : `${dashPaidCount} pagas com valor`;
  const dashBillingLabel = alignWithBillingChart
    ? (dashStatusKey === 'canceladas' ? 'Valor Cancelado'
      : dashStatusKey === 'digitadas' ? 'Volume Digitado'
      : dashStatusKey === 'cadastradas' ? 'Volume Cadastrado'
      : 'Contratos Pagos')
    : (_ownPropsView ? 'Meus Contratos Pagos' : 'Contratos Pagos');

  _ds.innerHTML = [
    statCardHtml({ icon: 'users', color: 'blue', label: empStatLabel, value: emps.filter(e => e.active !== false).length, sub: `${emps.length} cadastrados` }),
    statCardHtml({ icon: 'balance', color: 'teal', label: 'Saldos Ativos', value: formatCurrency(totalB), sub: `${formatCurrency(totalD)} distribuídos`, valueStyle: 'font-size:20px;' }),
    statCardHtml({ icon: 'proposals', color: 'purple', label: _ownPropsView ? 'Minhas Propostas' : 'Propostas', value: dashPropCount, sub: alignWithBillingChart ? `${dashPaidCount} pagas no período` : `${dashPaidCount} pagas` }),
    statCardHtml({ icon: 'billing', color: 'blue', label: dashBillingLabel, value: fmtR(dashShownVal), sub: dashBillingSub, valueStyle: 'font-size:18px;' }),
    statCardHtml({ icon: 'products', color: 'orange', label: 'Produtos', value: prods.filter(p => p.active !== false).length, sub: `${prods.filter(p => p.stock === 0).length} sem estoque` }),
    statCardHtml({ icon: 'orders', color: 'yellow', label: 'Pedidos', value: orders.length, sub: `${orders.filter(o => o.status === 'pendente').length} pendentes` }),
  ].join('');

  const userNameById = new Map();
  [...(allUsersPts || []), ...emps].forEach(u => { if (u?.id) userNameById.set(u.id, u); });

  const topRank = [...ptsPool].filter(isRankingParticipant).sort((a, b) => userPts(b) - userPts(a)).slice(0, 10);
  const _dr=document.getElementById('dashRanking');
  if (_dr) {
    /* Nome próprio (Maria de Jesus) — caixa alta pesa demais no pódio. */
    const nomeProprio = (v) => String(v || '').trim().toLocaleLowerCase('pt-BR')
      .replace(/(^|\s)(\S)/g, (m, sp, c) => sp + c.toLocaleUpperCase('pt-BR'))
      .replace(/\s(D[aeo]s?|E)(?=\s)/g, (m) => m.toLocaleLowerCase('pt-BR'));
    const setor = (e) => String(e.department || '').trim() || 'Sem setor';
    const podium = topRank.slice(0, 3);
    const rest = topRank.slice(3);
    const podiumHtml = [1, 0, 2].filter((i) => podium[i]).map((i) => {
      const e = podium[i];
      return `<div class="rk-podium__item rk-podium__item--${i + 1}">
        <span class="rk-podium__medal">${['🥇', '🥈', '🥉'][i]}</span>
        ${avatarHtml(e.name, 'avatar-lg', e.photo_url || '')}
        <div class="rk-podium__name" title="${nomeProprio(e.name)}">${nomeProprio(e.name)}</div>
        <span class="rk-podium__dept">${setor(e)}</span>
      </div>`;
    }).join('');
    const restHtml = rest.map((e, k) => `<div class="rk-list__row">
        <span class="rk-list__pos">${k + 4}</span>
        ${avatarHtml(e.name, 'avatar-sm', e.photo_url || '')}
        <div class="rk-list__info">
          <div class="rk-list__name" title="${nomeProprio(e.name)}">${nomeProprio(e.name)}</div>
          <div class="rk-list__dept">${setor(e)}</div>
        </div>
      </div>`).join('');
    _dr.innerHTML = !topRank.length
      ? '<div class="text-muted text-center" style="padding:20px;">Nenhum funcionário.</div>'
      : `<div class="rk-podium">${podiumHtml}</div>${rest.length ? `<div class="rk-list">${restHtml}</div>` : ''}`;
  }

  const _do = document.getElementById('dashOrders');
  if (_do) {
    const card = _do.closest('.card');
    const h3o = card?.querySelector('h3');
    if ((_fullOrg || _ownPropsView) && (allProps || []).length) {
      if (h3o) { h3o.textContent = 'Últimas Propostas'; h3o.style.textAlign = 'center'; }
      const recentProps = (allProps || []).slice().sort((a, b) => {
        const da = typeof DB.proposalSortTime === 'function' ? DB.proposalSortTime(a)
          : (typeof DB.proposalDate === 'function' ? DB.proposalDate(a).getTime() : new Date(a.created_at || 0).getTime());
        const db = typeof DB.proposalSortTime === 'function' ? DB.proposalSortTime(b)
          : (typeof DB.proposalDate === 'function' ? DB.proposalDate(b).getTime() : new Date(b.created_at || 0).getTime());
        return db - da;
      }).slice(0, 5);
      _do.innerHTML = !recentProps.length
        ? '<div class="text-muted text-center" style="padding:20px;">Nenhuma proposta.</div>'
        : recentProps.map(p => {
          const st = String(p.statusOp || p.status || '—').trim();
          const stKey = st.toLocaleLowerCase('pt-BR');
          const badge = /^pag/.test(stKey) ? 'badge-success' : /cancel/.test(stKey) ? 'badge-danger' : 'badge-warning';
          const val = propAmtDash(p);
          const bruto = propBrutoDash(p);
          const shown = val > 0 ? val : bruto;
          const valLabel = alignWithBillingChart && dashStatusKey === 'pagas' && bruto > 0 && Math.abs(bruto - val) > 0.01
            ? `${fmtR(val)} <span style="font-size:10px;color:var(--color-text-muted);">(bruto ${fmtR(bruto)})</span>`
            : (shown > 0 ? fmtR(shown) : '—');
          const up = (v) => String(v || '').trim().toLocaleUpperCase('pt-BR') || '—';
          const numero = String(p.numero || p.id || '').trim();
          return `<div style="display:flex;flex-direction:column;align-items:center;gap:4px;padding:12px 0;border-bottom:1px solid var(--color-border);text-align:center;">
            <div style="font-weight:700;font-size:13px;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" title="${up(p.clientName || p.client_name)}">${up(p.clientName || p.client_name)}</div>
            <div style="font-size:11px;color:var(--color-text-muted);max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${numero ? `Nº ${numero} · ` : ''}${up(p.vendorName || p.vendor_name)}</div>
            <div style="display:flex;align-items:center;justify-content:center;gap:10px;margin-top:2px;">
              <span style="font-weight:800;font-size:13px;white-space:nowrap;color:${shown > 0 ? 'var(--color-success)' : 'var(--color-text-muted)'};">${valLabel}</span>
              <span class="badge ${badge}">${up(st)}</span>
            </div>
          </div>`;
        }).join('');
    } else {
      if (h3o) { h3o.textContent = ' Últimos Pedidos'; h3o.style.textAlign = ''; }
      const recent = orders.slice(0, 5);
      _do.innerHTML = !recent.length
        ? '<div class="text-muted text-center" style="padding:20px;">Nenhum pedido.</div>'
        : recent.map(o => {
          const emp = userNameById.get(o.employee_id);
          return `<div style="display:flex;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid var(--color-border);"><div style="flex:1;"><div style="font-weight:700;font-size:13px;">${o.order_code || o.id}</div><div style="font-size:11px;color:var(--color-text-muted);">${emp?.name || '–'} · ${timeAgo(o.created_at)}</div></div><span class="pts-orange" style="font-weight:900;font-size:13px;">${formatCurrency(o.total_points ?? o.total_price ?? 0)}</span>
            ${orderStatusBadge(o.status)}
          </div>`;
        }).join('');
    }
  }
  } catch (err) {
    console.warn('[renderDashboard]', err);
    _fillDashErr('Não foi possível carregar o resumo. Atualize a página (Ctrl+F5) ou tente novamente.');
  }
}
window.renderDashboard = renderDashboard;

/* ══════════════════════════════════════════════
   GRÁFICO DE FATURAMENTO POR EQUIPE (master only)
══════════════════════════════════════════════ */
let _teamBillingFilter = 'month';
let _teamBillingStatusFilter = 'total';
let _allProposalsCache = null;
let _allUsersCache     = null;
let _teamBillingChartInstance = null;

/** Carrega todas as propostas para faturamento/gráfico (sem teto de 800). */
async function _loadBillingProposals(force = false) {
  if (force && typeof DB !== 'undefined' && typeof DB._invalidateProposalsCache === 'function') {
    DB._invalidateProposalsCache();
  }
  // Cache legado (versão antiga limitava a 800) — força recarga completa.
  if (!force && _allProposalsCache?.length === 800) {
    force = true;
    if (typeof DB !== 'undefined' && typeof DB._invalidateProposalsCache === 'function') {
      DB._invalidateProposalsCache();
    }
  }
  if (!force && Array.isArray(_allProposalsCache) && _allProposalsCache.length > 0) {
    return _allProposalsCache;
  }
  let rows = [];
  if (typeof DB.listProposalsLite === 'function') {
    if (_isCommercialSupervisor() && typeof DB._fetchProposalsForVendorIds === 'function') {
      const teamIds = await _getMergedTeamScopeIds();
      rows = await DB._fetchProposalsForVendorIds(teamIds).catch(() => []);
    } else {
      rows = await DB.listProposalsLite({ all: true }).catch(() => []);
    }
  } else if (typeof DB.listProposals === 'function') {
    rows = await DB.listProposals().catch(() => []);
  } else if (typeof DB.list === 'function') {
    rows = await DB.list('proposals').catch(() => []);
  }
  _allProposalsCache = rows || [];
  window._dashProposalsCache = _allProposalsCache;
  return _allProposalsCache;
}

async function _ensureChartJs() {
  if (typeof Chart !== 'undefined') return;
  await ensureScript('https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js');
  if (typeof Chart === 'undefined') throw new Error('Chart.js não carregou.');
}

function _teamBillingChartLabel(name) {
  const n = String(name || '—').trim();
  if (n === 'Parceiros') return 'PARCEIROS';
  const grp = _SUPERVISOR_TEAM_MERGE_GROUPS.find((g) => g.label === n);
  if (grp?.shortLabel) return grp.shortLabel;
  if (n.includes('&')) return n.toUpperCase();
  const short = n.split(' ')[0];
  const out = short.length > 12 ? short.slice(0, 11) + '…' : short;
  return out.toUpperCase();
}

function _teamBillingChartAmt(p, statusKey) {
  if (typeof DB.proposalChartBillingAmount === 'function') {
    return DB.proposalChartBillingAmount(p, statusKey);
  }
  if (String(statusKey || 'total').toLowerCase() === 'pagas' && typeof DB.proposalAmount === 'function') {
    return DB.proposalAmount(p);
  }
  return typeof DB.proposalGrossAmount === 'function' ? DB.proposalGrossAmount(p) : 0;
}

function _teamBillingBrutoAmt(p) {
  return typeof DB.proposalGrossAmount === 'function' ? DB.proposalGrossAmount(p) : 0;
}

function _recalcTeamBillingRowTotals(row, statusKey) {
  const props = row.props || [];
  row.count = props.length;
  row.total = props.reduce((s, p) => s + _teamBillingChartAmt(p, statusKey), 0);
  row.totalBruto = props.reduce((s, p) => s + _teamBillingBrutoAmt(p), 0);
  return row;
}

function _paintTeamBillingChart(teamData, colors, fmtR, statusKey) {
  const chartHost = document.getElementById('teamBillingChart');
  if (!chartHost) return;
  chartHost.className = 'team-billing-chart-host';
  chartHost.removeAttribute('style');
  if (!teamData.length) {
    chartHost.innerHTML = '<div class="team-billing-chart-empty">Nenhuma proposta no período.</div>';
    if (_teamBillingChartInstance) {
      _teamBillingChartInstance.destroy();
      _teamBillingChartInstance = null;
    }
    return;
  }
  chartHost.innerHTML = '<div class="team-billing-chart-wrap"><canvas id="teamBillingCanvas" aria-label="Gráfico de faturamento por equipe"></canvas></div>';
  const canvas = document.getElementById('teamBillingCanvas');
  if (!canvas || typeof Chart === 'undefined') return;
  if (_teamBillingChartInstance) {
    _teamBillingChartInstance.destroy();
    _teamBillingChartInstance = null;
  }
  const labels = teamData.map((d) => _teamBillingChartLabel(d.sup.name));
  const barColors = teamData.map((_, i) => colors[i % colors.length]);
  const maxCount = Math.max(...teamData.map((d) => d.count), 1);
  const isPagas = String(statusKey || 'total').toLowerCase() === 'pagas';
  const barLabel = isPagas ? 'Valor final pago' : 'Valor bruto';
  const fmtShort = (val) => {
    if (!val) return '0';
    if (val >= 1e6) return (val / 1e6).toFixed(1).replace('.', ',') + ' mi';
    if (val >= 1e3) return (val / 1e3).toFixed(0) + ' mil';
    return String(Math.round(val));
  };
  const valueLabelPlugin = {
    id: 'teamBillingValueLabels',
    afterDatasetsDraw(chart) {
      const meta = chart.getDatasetMeta(0);
      if (!meta?.data?.length) return;
      const { ctx } = chart;
      meta.data.forEach((bar, i) => {
        const val = teamData[i]?.total;
        const bruto = teamData[i]?.totalBruto;
        if (!val && !bruto) return;
        ctx.save();
        ctx.fillStyle = '#0f172a';
        ctx.textAlign = 'center';
        if (isPagas && bruto > 0 && Math.abs(bruto - val) > 0.01) {
          ctx.font = 'bold 11px Nunito, system-ui, sans-serif';
          ctx.fillStyle = '#64748b';
          ctx.fillText('bruto R$ ' + fmtShort(bruto), bar.x, Math.max(bar.y - 22, 14));
          ctx.fillStyle = '#0f172a';
          ctx.font = 'bold 12px Nunito, system-ui, sans-serif';
          ctx.fillText('R$ ' + fmtShort(val), bar.x, Math.max(bar.y - 8, 26));
        } else {
          ctx.font = 'bold 12px Nunito, system-ui, sans-serif';
          ctx.fillText('R$ ' + fmtShort(val || bruto), bar.x, Math.max(bar.y - 8, 14));
        }
        ctx.restore();
      });
    },
  };
  _teamBillingChartInstance = new Chart(canvas, {
    type: 'bar',
    data: {
      labels,
      datasets: [
        {
          label: barLabel,
          data: teamData.map((d) => d.total),
          backgroundColor: barColors.map((c) => c + 'E6'),
          borderColor: barColors,
          borderWidth: 2.5,
          borderRadius: 10,
          borderSkipped: false,
          maxBarThickness: 72,
          yAxisID: 'y',
          order: 2,
        },
        {
          type: 'line',
          label: 'Propostas (qtd)',
          data: teamData.map((d) => d.count),
          borderColor: '#1e293b',
          backgroundColor: '#1e293b',
          borderWidth: 3,
          pointRadius: 6,
          pointHoverRadius: 8,
          pointBorderWidth: 2,
          pointBorderColor: '#fff',
          tension: 0.2,
          yAxisID: 'y1',
          order: 1,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      layout: { padding: { top: 32, right: 12, bottom: 4, left: 8 } },
      datasets: {
        bar: { barPercentage: 0.72, categoryPercentage: 0.82 },
      },
      plugins: {
        legend: {
          position: 'top',
          align: 'end',
          labels: {
            boxWidth: 18,
            boxHeight: 12,
            padding: 16,
            font: { size: 14, weight: '700' },
            color: '#0f172a',
          },
        },
        tooltip: {
          titleFont: { size: 14, weight: '700' },
          bodyFont: { size: 13, weight: '600' },
          padding: 12,
          callbacks: {
            title: (items) => {
              const i = items[0]?.dataIndex ?? 0;
              return teamData[i]?.sup?.name || labels[i] || '';
            },
            label: (ctx) => {
              const i = ctx.dataIndex ?? 0;
              const row = teamData[i] || {};
              if (ctx.datasetIndex === 0) {
                const lines = [];
                if (isPagas) lines.push(`Final pago: ${fmtR(ctx.parsed.y)}`);
                else lines.push(`Bruto: ${fmtR(ctx.parsed.y)}`);
                if (row.totalBruto > 0 && (isPagas || Math.abs(row.totalBruto - ctx.parsed.y) > 0.01)) {
                  lines.push(`Bruto: ${fmtR(row.totalBruto)}`);
                }
                return lines;
              }
              return `Propostas: ${ctx.parsed.y}`;
            },
          },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: {
            font: { size: 13, weight: '800' },
            color: '#0f172a',
            maxRotation: 0,
            padding: 8,
          },
        },
        y: {
          position: 'left',
          beginAtZero: true,
          grace: '12%',
          title: {
            display: true,
            text: isPagas ? 'Valor final pago (R$)' : 'Valor bruto (R$)',
            font: { size: 13, weight: '800' },
            color: '#0f172a',
            padding: { bottom: 8 },
          },
          ticks: {
            font: { size: 12, weight: '600' },
            color: '#334155',
            padding: 6,
            callback: (v) => {
              const n = Number(v) || 0;
              if (n >= 1e6) return 'R$ ' + (n / 1e6).toFixed(1).replace('.', ',') + ' mi';
              if (n >= 1e3) return 'R$ ' + (n / 1e3).toFixed(0) + ' mil';
              return 'R$ ' + n;
            },
          },
        },
        y1: {
          position: 'right',
          beginAtZero: true,
          suggestedMax: Math.ceil(maxCount * 1.15),
          grid: { drawOnChartArea: false },
          title: {
            display: true,
            text: 'Propostas',
            font: { size: 13, weight: '800' },
            color: '#0f172a',
            padding: { bottom: 8 },
          },
          ticks: { font: { size: 12, weight: '600' }, color: '#334155', precision: 0, padding: 6 },
        },
      },
      onClick: (_ev, elements) => {
        if (!elements.length) return;
        _toggleTeamDetail('tdetail_' + elements[0].index);
      },
    },
    plugins: [valueLabelPlugin],
  });
}

const _TEAM_BILLING_STATUS_LABELS = {
  total: 'Fatura Total',
  cadastradas: 'Cadastradas',
  digitadas: 'Digitadas',
  pagas: 'Pagas',
  canceladas: 'Canceladas',
};

function _proposalRowKey(p) {
  return String(p?.id || p?.numero || p?.protocolo || '');
}

function escapeHtml(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
window.escapeHtml = window.escapeHtml || escapeHtml;

let _dashDimFilters = {
  convenio: '',
  supervisor: '',
  vendor: '',
  product: '',
};
let _dashChartMode = 'compare';
let _dashChartGranularity = 'month';
let _dashViewMode = 'vendor';
let _dashTableQuery = '';
let _dashGoalsCache = { periodKey: '', companyGoal: null, vendorGoals: {} };
let _dashLeadsCache = null;

function _hasActiveDashDimFilters() {
  return !!(_dashDimFilters.convenio || _dashDimFilters.supervisor || _dashDimFilters.vendor || _dashDimFilters.product);
}

function _proposalConvenioLabel(p) {
  const conv = String(p?.convenio || '').trim().toLocaleUpperCase('pt-BR');
  const ent = String(p?.entidade || '').trim().toLocaleUpperCase('pt-BR');
  if (conv && ent && ent !== conv) return `${conv} · ${ent}`;
  if (conv) return conv;
  if (ent) return ent;
  return 'SEM CONVÊNIO';
}

function _proposalProductLabel(p) {
  const prd = String(p?.product || p?.product_type || '').trim().toLocaleUpperCase('pt-BR');
  return prd || 'OUTROS';
}

function _proposalPaidFinalAmt(p) {
  if (!_proposalIsPaid(p)) return 0;
  if (typeof DB !== 'undefined' && typeof DB.proposalAmount === 'function') {
    const v = Number(DB.proposalAmount(p) || 0);
    if (v > 0) return v;
  }
  return Number(_teamBillingChartAmt(p, 'pagas') || _teamBillingBrutoAmt(p) || 0);
}

function _buildVendorSupervisorMap(users) {
  const byId = new Map((users || []).map((u) => [String(u.id), u]));
  const map = new Map();
  (users || []).forEach((u) => {
    const uid = String(u.id || '');
    if (!uid) return;
    if (_isBillingTeamHead(u)) {
      const grp = _supervisorMergeGroupLabel(u.name);
      map.set(uid, grp || String(u.name || 'Sem equipe'));
      return;
    }
    const sup = byId.get(String(u.admin_id || ''));
    if (sup && _isBillingTeamHead(sup)) {
      const grp = _supervisorMergeGroupLabel(sup.name);
      map.set(uid, grp || String(sup.name || 'Sem equipe'));
    } else {
      map.set(uid, 'Parceiros');
    }
  });
  return map;
}

function _proposalSupervisorLabel(p, usersByVendorName, vendorSupMap) {
  const vid = _resolveProposalVendorId(p, usersByVendorName);
  if (vid && vendorSupMap?.has(String(vid))) {
    return vendorSupMap.get(String(vid));
  }
  return 'Parceiros';
}

function _proposalVendorLabel(p, usersById, usersByVendorName) {
  const vid = _resolveProposalVendorId(p, usersByVendorName);
  if (vid && usersById?.has(String(vid))) {
    const u = usersById.get(String(vid));
    if (u?.name) return String(u.name).trim();
  }
  const raw = String(p?.vendorName || p?.vendor_name || '').trim();
  return raw || 'Sem vendedor';
}

function _teamBillingDateRange(filterKey) {
  const now = new Date();
  const f = filterKey || _teamBillingFilter || 'month';
  if (f === 'day') {
    const dateFrom = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return { dateFrom, dateTo: new Date(dateFrom.getTime() + 86400000) };
  }
  if (f === 'week') {
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const dateFrom = new Date(today.getTime() - 6 * 86400000);
    return { dateFrom, dateTo: new Date(today.getTime() + 86400000) };
  }
  if (f === 'month') {
    return {
      dateFrom: new Date(now.getFullYear(), now.getMonth(), 1),
      dateTo: new Date(now.getFullYear(), now.getMonth() + 1, 1),
    };
  }
  if (f === 'year') {
    return {
      dateFrom: new Date(now.getFullYear(), 0, 1),
      dateTo: new Date(now.getFullYear() + 1, 0, 1),
    };
  }
  if (f === 'custom') {
    const fromVal = document.getElementById('filterDateFrom')?.value;
    const toVal = document.getElementById('filterDateTo')?.value;
    /* "YYYY-MM-DD" via new Date() vira meia-noite UTC (21h do dia anterior no Brasil) — usa horário local. */
    const localDay = (v, addDays = 0) => {
      const [y, m, d] = String(v).split('-').map(Number);
      return new Date(y, (m || 1) - 1, (d || 1) + addDays);
    };
    return {
      dateFrom: fromVal ? localDay(fromVal) : new Date(0),
      dateTo: toVal ? localDay(toVal, 1) : new Date(9999, 0),
    };
  }
  return { dateFrom: new Date(0), dateTo: new Date(9999, 0) };
}

function _proposalMatchesDashDimFilters(p, usersById, usersByVendorName, vendorSupMap) {
  if (_dashDimFilters.convenio && _proposalConvenioLabel(p) !== _dashDimFilters.convenio) return false;
  if (_dashDimFilters.product && _proposalProductLabel(p) !== _dashDimFilters.product) return false;
  if (_dashDimFilters.supervisor) {
    const supLbl = _proposalSupervisorLabel(p, usersByVendorName, vendorSupMap);
    if (supLbl !== _dashDimFilters.supervisor) return false;
  }
  if (_dashDimFilters.vendor) {
    const vName = _proposalVendorLabel(p, usersById, usersByVendorName);
    if (vName !== _dashDimFilters.vendor) return false;
  }
  return true;
}

function _filterPropsForTeamBilling(props, filterKey, statusKey, opts = {}) {
  const sk = statusKey || _teamBillingStatusFilter || 'total';
  const propDate = (p) => (typeof DB.proposalBillingDate === 'function'
    ? DB.proposalBillingDate(p, sk)
    : (typeof DB.proposalCreatedDate === 'function'
      ? DB.proposalCreatedDate(p)
      : new Date(p.createdAt || p.created_at || 0)));
  const { dateFrom, dateTo } = opts.customRange || _teamBillingDateRange(filterKey);
  let rows = (props || []).filter((p) => {
    const d = propDate(p);
    return d >= dateFrom && d < dateTo;
  });
  rows = rows.filter((p) => _proposalMatchesBillingStatus(p, sk));
  if (opts.applyDims !== false && _hasActiveDashDimFilters()) {
    const users = _allUsersCache || [];
    const usersById = new Map(users.map((u) => [String(u.id), u]));
    const usersByVendorName = _buildUsersByVendorName(users);
    const vendorSupMap = _buildVendorSupervisorMap(users);
    rows = rows.filter((p) => _proposalMatchesDashDimFilters(p, usersById, usersByVendorName, vendorSupMap));
  }
  return rows;
}
window._filterPropsForTeamBilling = _filterPropsForTeamBilling;

/** Fora do gráfico/tabela (pedido: sem Higor, Ana Bela, Vinícius). */
function _isBillingTeamHidden(name) {
  const n = _normSupervisorNameKey(name);
  if (!n) return false;
  if (n.includes('higor') || n.includes('vinicius')) return true;
  if (n.includes('ana bela') || n.includes('anabela') || n.includes('viviane')) return true;
  return false;
}

/** Chefe de equipe no faturamento: supervisor comercial OU sup_backoffice (ex.: Beatriz). */
function _isBillingTeamHead(u) {
  const n = _normSupervisorNameKey(u?.name);
  /* Higor/Vinícius: backoffice sem time comercial — nem entram na agregação. */
  if (n.includes('higor') || n.includes('vinicius')) return false;
  const r = String(u?.role || '').toLowerCase();
  return r === 'supervisor' || r === 'sup_backoffice';
}

function _isTeamVendorMember(u, supIds) {
  if (!u || _isBillingTeamHead(u)) return false;
  const r = String(u?.role || '').toLowerCase();
  const teamRoles = ['employee', 'vendedor', 'backoffice', 'operacional'];
  return teamRoles.includes(r) && supIds.has(String(u.admin_id || ''));
}

function _attachUnassignedTeamBillingProps(rows, inRange, statusKey) {
  const assignedProps = new Set();
  (rows || []).forEach((r) => (r.props || []).forEach((p) => {
    assignedProps.add(p);
  }));
  const missing = (inRange || []).filter((p) => !assignedProps.has(p));
  if (!missing.length) return rows;
  
  let parceiros = rows.find((r) => r.sup?.name === 'Parceiros');
  if (parceiros) {
    missing.forEach((p) => parceiros.props.push(p));
    _recalcTeamBillingRowTotals(parceiros, statusKey);
  } else {
    const row = {
      sup: { name: 'Parceiros', id: null },
      team: [],
      props: missing,
      total: 0,
      totalBruto: 0,
      count: missing.length,
    };
    _recalcTeamBillingRowTotals(row, statusKey);
    rows.push(row);
  }
  return rows.sort((a, b) => b.total - a.total);
}

function _buildParceirosTeamFromProps(props, users, usersByVendorName) {
  const byId = new Map((users || []).map((u) => [String(u.id), u]));
  const seen = new Set();
  const team = [];
  (props || []).forEach((p) => {
    const vid = String(_resolveProposalVendorId(p, usersByVendorName) || '').trim();
    if (vid && byId.has(vid) && !seen.has(vid)) {
      seen.add(vid);
      team.push(byId.get(vid));
      return;
    }
    const name = String(p?.vendorName || p?.vendor_name || '').trim();
    if (!name) return;
    const key = 'name:' + name.toLocaleLowerCase('pt-BR');
    if (seen.has(key)) return;
    seen.add(key);
    team.push({ id: vid || null, name, role: 'vendedor', _synthetic: true });
  });
  return team.sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'pt-BR'));
}

function _buildTeamBillingData(supervisors, users, inRange, usersByVendorName, statusKey) {
  const sk = statusKey || _teamBillingStatusFilter || 'total';
  const propAmt = (p) => _teamBillingChartAmt(p, sk);
  const propBruto = (p) => _teamBillingBrutoAmt(p);
  const sumRow = (props) => ({
    total: props.reduce((s, p) => s + propAmt(p), 0),
    totalBruto: props.reduce((s, p) => s + propBruto(p), 0),
  });
  const teamHeads = (supervisors || []).filter(_isBillingTeamHead);
  const processedSupIds = new Set();
  const rows = [];

  for (const g of _SUPERVISOR_TEAM_MERGE_GROUPS) {
    const sups = teamHeads.filter((s) => _supervisorMergeGroup(s.name) === g);
    if (!sups.length) continue;
    sups.forEach((s) => processedSupIds.add(s.id));
    const supIds = new Set(sups.map((s) => String(s.id)));
    const team = users.filter((u) => _isTeamVendorMember(u, supIds));
    const scopeIds = new Set([...supIds, ...team.map((u) => String(u.id))]);
    const props = inRange.filter((p) => {
      const vid = _resolveProposalVendorId(p, usersByVendorName);
      return vid && scopeIds.has(String(vid));
    });
    rows.push({
      sup: {
        name: g.label,
        id: sups[0]?.id || null,
        _mergedFrom: sups.map((s) => s.name).filter(Boolean),
      },
      team,
      props,
      ...sumRow(props),
      count: props.length,
    });
  }

  for (const sup of teamHeads) {
    if (processedSupIds.has(sup.id)) continue;
    const supIds = new Set([String(sup.id)]);
    const team = users.filter((u) => _isTeamVendorMember(u, supIds));
    const scopeIds = new Set([String(sup.id), ...team.map((u) => String(u.id))]);
    const props = inRange.filter((p) => {
      const vid = _resolveProposalVendorId(p, usersByVendorName);
      return vid && scopeIds.has(String(vid));
    });
    /* Esconde chefes sem equipe e sem proposta (ex.: sup_backoffice só operacional). */
    if (!team.length && !props.length) continue;
    rows.push({
      sup,
      team,
      props,
      ...sumRow(props),
      count: props.length,
    });
  }

  const allSupIds = new Set(teamHeads.map((s) => String(s.id)));
  const internalVendorIds = new Set([...allSupIds]);
  users.forEach((u) => {
    if (allSupIds.has(String(u.admin_id || ''))) internalVendorIds.add(String(u.id));
  });
  const orphanProps = inRange.filter((p) => {
    const vid = _resolveProposalVendorId(p, usersByVendorName);
    if (!vid) return true;
    return !internalVendorIds.has(String(vid));
  });
  const orphanSums = sumRow(orphanProps);
  if (orphanSums.total > 0 || orphanProps.length > 0) {
    rows.push({
      sup: { name: 'Parceiros', id: null },
      team: _buildParceirosTeamFromProps(orphanProps, users, usersByVendorName),
      props: orphanProps,
      ...orphanSums,
      count: orphanProps.length,
    });
  }

  const withUnassigned = _attachUnassignedTeamBillingProps(rows, inRange, sk);
  /* Garante time de Parceiros preenchido após anexar órfãs. */
  const parceiros = withUnassigned.find((r) => r.sup?.name === 'Parceiros');
  if (parceiros) {
    parceiros.team = _buildParceirosTeamFromProps(parceiros.props, users, usersByVendorName);
  }
  return withUnassigned;
}

function _mergeTeamBillingRows(rows) {
  const merged = new Map();
  const passthrough = [];
  for (const row of rows || []) {
    const groupLabel = _supervisorMergeGroupLabel(row.sup?.name);
    if (!groupLabel) {
      passthrough.push(row);
      continue;
    }
    let cur = merged.get(groupLabel);
    if (!cur) {
      cur = {
        sup: { name: groupLabel, id: row.sup?.id || null, _mergedFrom: [row.sup?.name].filter(Boolean) },
        team: [...(row.team || [])],
        props: [...(row.props || [])],
        total: row.total || 0,
        count: row.count || 0,
      };
      merged.set(groupLabel, cur);
      continue;
    }
    const teamIds = new Set(cur.team.map((u) => u.id));
    (row.team || []).forEach((u) => {
      if (u?.id && !teamIds.has(u.id)) {
        cur.team.push(u);
        teamIds.add(u.id);
      }
    });
    const propKeys = new Set(cur.props.map(_proposalRowKey).filter(Boolean));
    (row.props || []).forEach((p) => {
      const k = _proposalRowKey(p);
      if (k && propKeys.has(k)) return;
      if (k) propKeys.add(k);
      cur.props.push(p);
    });
    if (row.sup?.name) cur.sup._mergedFrom.push(row.sup.name);
  }
  for (const cur of merged.values()) {
    _recalcTeamBillingRowTotals(cur, _teamBillingStatusFilter || 'total');
    cur.sup._mergedFrom = [...new Set(cur.sup._mergedFrom || [])];
    passthrough.push(cur);
  }
  return passthrough.sort((a, b) => b.total - a.total);
}

function _proposalStatusNorm(p) {
  return String(p?.statusOp || p?.status_op || p?.status || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim();
}

function _proposalIsCancelled(p) {
  if (typeof DB !== 'undefined' && typeof DB.isCancelledProposal === 'function') {
    return DB.isCancelledProposal(p);
  }
  const st = String(p?.status || '').toUpperCase();
  const fase = String(p?.statusOp || p?.status_op || '').toUpperCase();
  return st.includes('CANCEL') || fase.includes('CANCEL');
}

function _proposalIsPaid(p) {
  if (typeof DB !== 'undefined' && typeof DB.isPaidProposal === 'function') {
    return DB.isPaidProposal(p);
  }
  if (_proposalIsCancelled(p)) return false;
  const s = _proposalStatusNorm(p);
  return s === 'PAGO' || s.includes('PAGO');
}

function _normVendorName(n) {
  return String(n || '').trim().toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function _buildUsersByVendorName(users) {
  const map = {};
  (users || []).forEach((u) => {
    const n = _normVendorName(u?.name);
    if (n && u?.id) map[n] = String(u.id);
  });
  return map;
}

function _resolveProposalVendorId(p, usersByName) {
  if (typeof DB !== 'undefined' && typeof DB.resolveProposalVendorId === 'function') {
    return DB.resolveProposalVendorId(p, usersByName);
  }
  const vid = String(p?.vendorId || p?.vendor_id || p?.employee_id || '').trim();
  if (vid) return vid;
  const vn = _normVendorName(p?.vendorName || p?.vendor_name);
  return (vn && usersByName?.[vn]) || '';
}

function _proposalMatchesBillingStatus(p, statusFilter) {
  if (typeof DB !== 'undefined' && typeof DB.proposalMatchesBillingStatus === 'function') {
    return DB.proposalMatchesBillingStatus(p, statusFilter);
  }
  const f = String(statusFilter || 'total').toLowerCase().trim();
  if (f === 'total' || f === 'todas' || f === 'all' || !f) return true;
  if (f === 'cadastradas' || f === 'cadastrada') return true;
  if (f === 'pagas' || f === 'paga' || f === 'pago') return _proposalIsPaid(p);
  if (f === 'canceladas' || f === 'cancelada') return _proposalIsCancelled(p);
  if (f === 'digitadas' || f === 'digitada') {
    if (typeof DB !== 'undefined' && typeof DB.proposalDigitacaoAt === 'function') {
      return !!DB.proposalDigitacaoAt(p);
    }
    return false;
  }
  return true;
}

/** Loja de prêmios no painel admin (implementação em store-shop.js). */
async function renderAdminPrizeStore() {
  if (window.StoreShop) return StoreShop.init();
  if (typeof resolveEmployeeUser === 'function') {
    currentUser = await resolveEmployeeUser();
  } else {
    currentUser = await Auth.getCurrentUser();
  }
  if (!currentUser) return;
  const jobs = [];
  if (typeof renderBalance === 'function') jobs.push(renderBalance());
  if (typeof renderCategories === 'function') jobs.push(renderCategories());
  if (typeof renderProducts === 'function') jobs.push(renderProducts());
  await Promise.all(jobs);
}
window.renderAdminPrizeStore = renderAdminPrizeStore;

function invalidateSouBluCaches() {
  if (typeof _cacheDel === 'function') {
    _cacheDel('users');
    _cacheDel('transactions');
    _cacheDel('withdrawals');
    _cacheDel('orders');
    _cacheDel('meetings');
  }
  _allUsersCache = null;
  if (typeof DB !== 'undefined' && typeof DB.clearAllUsersCache === 'function') {
    DB.clearAllUsersCache();
  }
  if (typeof refreshPartnerRootIdsCache === 'function') {
    refreshPartnerRootIdsCache().catch(() => {});
  }
}

function _startAdminLiveRefresh() {
  _stopAdminLiveRefresh();
  window.__SOUBLU_ADMIN_POLL__ = true;
  let pollBusy = false;
  const tick = async () => {
    if (document.hidden || pollBusy) return;
    pollBusy = true;
    try {
    const jobs = [];
    if (window.Trainings && typeof window.Trainings.updateBadge === 'function') {
      jobs.push(window.Trainings.updateBadge());
    }
    await Promise.all(jobs.map(p => p.catch(() => {})));
    } finally {
      pollBusy = false;
    }
  };
  const keepalive = async () => {
    if (document.hidden) return;
    try {
      const base = typeof API_BASE_URL !== 'undefined' ? API_BASE_URL : '';
      const key = typeof API_KEY !== 'undefined' ? API_KEY : '';
      await fetch(`${base}/api/rest-ping.php`, { headers: { 'X-API-Key': key } });
    } catch (e) {
    }
  };
  _adminPollTimer = setInterval(tick, 120000);
  _adminKeepaliveTimer = setInterval(keepalive, 180000);
  keepalive();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { tick(); keepalive(); } });
}

window.addEventListener('pagehide', () => { _stopAdminLiveRefresh(); });

let _teamBillingRenderGen = 0;
let _lastDashExportSnapshot = null;

function _canEditDashGoals() {
  const r = String(Auth?.getSession?.()?.role || '').toLowerCase().trim();
  return IS_MASTER || IS_FUNDA || IS_DIRETORIA || IS_DESENVOLVEDOR
    || IS_GERENTE || IS_SUPERVISOR || IS_SUP_BACKOFFICE
    || ['master', 'fundador', 'diretoria', 'desenvolvedor', 'gerente', 'gerencia', 'supervisor', 'sup_backoffice', 'lider', 'líder'].includes(r);
}

function _canEditCompanyDashGoal() {
  const r = String(Auth?.getSession?.()?.role || '').toLowerCase().trim();
  return IS_MASTER || IS_FUNDA || IS_DIRETORIA || IS_DESENVOLVEDOR || IS_GERENTE
    || ['master', 'fundador', 'diretoria', 'desenvolvedor', 'gerente', 'gerencia'].includes(r);
}

function _dashGoalsApiUrl(action, periodKey) {
  const cfg = (typeof window !== 'undefined' && window.SOUBLU_CONFIG) ? window.SOUBLU_CONFIG : {};
  const base = String(cfg.API_BASE_URL || cfg.SITE_URL || (typeof API_BASE_URL !== 'undefined' ? API_BASE_URL : '')).replace(/\/+$/, '')
    || (typeof location !== 'undefined' ? location.origin : '');
  const p = periodKey ? `&period=${encodeURIComponent(periodKey)}` : '';
  return `${base}/api/dashboard-goals.php?action=${encodeURIComponent(action || 'get')}${p}`;
}

function _dashCurrentMonthKey() {
  const fromVal = document.getElementById('filterDateFrom')?.value || '';
  if (/^\d{4}-\d{2}/.test(fromVal)) return fromVal.slice(0, 7);
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

async function _loadDashGoals(force = false) {
  const pKey = _dashCurrentMonthKey();
  if (!force && _dashGoalsCache.periodKey === pKey) return _dashGoalsCache;
  const cfg = (typeof window !== 'undefined' && window.SOUBLU_CONFIG) ? window.SOUBLU_CONFIG : {};
  const apiKey = String(cfg.API_KEY || (typeof API_KEY !== 'undefined' ? API_KEY : '')).trim();
  try {
    const res = await fetch(_dashGoalsApiUrl('get', pKey), {
      headers: apiKey ? { 'X-API-Key': apiKey } : {},
    });
    const j = await res.json().catch(() => null);
    if (res.ok && j?.ok && j.goals) {
      _dashGoalsCache = {
        periodKey: pKey,
        companyGoal: j.goals.companyGoal ? Number(j.goals.companyGoal) : null,
        vendorGoals: (j.goals.vendorGoals && typeof j.goals.vendorGoals === 'object') ? j.goals.vendorGoals : {},
      };
      try { localStorage.setItem('soublu_dash_goals_' + pKey, JSON.stringify(_dashGoalsCache)); } catch (_) {}
      return _dashGoalsCache;
    }
  } catch (e) {
    console.warn('[dashGoals]', e);
  }
  try {
    const loc = JSON.parse(localStorage.getItem('soublu_dash_goals_' + pKey) || 'null');
    if (loc && typeof loc === 'object') {
      _dashGoalsCache = {
        periodKey: pKey,
        companyGoal: loc.companyGoal ? Number(loc.companyGoal) : null,
        vendorGoals: loc.vendorGoals || {},
      };
      return _dashGoalsCache;
    }
  } catch (_) {}
  _dashGoalsCache = { periodKey: pKey, companyGoal: null, vendorGoals: {} };
  return _dashGoalsCache;
}

function _vendorGoalValue(vendorId, vendorName) {
  const vg = _dashGoalsCache.vendorGoals || {};
  if (vendorId && vg[String(vendorId)] != null) return Number(vg[String(vendorId)] || 0);
  if (vendorName && vg['name:' + _normVendorName(vendorName)] != null) {
    return Number(vg['name:' + _normVendorName(vendorName)] || 0);
  }
  return 0;
}

function _dashLeadsApiUrl(action) {
  const cfg = (typeof window !== 'undefined' && window.SOUBLU_CONFIG) ? window.SOUBLU_CONFIG : {};
  const base = String(cfg.API_BASE_URL || cfg.SITE_URL || (typeof API_BASE_URL !== 'undefined' ? API_BASE_URL : '')).replace(/\/+$/, '')
    || (typeof location !== 'undefined' ? location.origin : '');
  return `${base}/api/dashboard-leads.php?action=${encodeURIComponent(action || 'list')}`;
}

async function _loadDashLeads(force = false) {
  if (!force && Array.isArray(_dashLeadsCache)) return _dashLeadsCache;
  const cfg = (typeof window !== 'undefined' && window.SOUBLU_CONFIG) ? window.SOUBLU_CONFIG : {};
  const apiKey = String(cfg.API_KEY || (typeof API_KEY !== 'undefined' ? API_KEY : '')).trim();
  try {
    const res = await fetch(_dashLeadsApiUrl('list'), {
      headers: apiKey ? { 'X-API-Key': apiKey } : {},
    });
    const j = await res.json().catch(() => null);
    if (res.ok && j?.ok && Array.isArray(j.rows)) {
      _dashLeadsCache = j.rows;
      return _dashLeadsCache;
    }
  } catch (e) {
    console.warn('[dashLeads]', e);
  }
  _dashLeadsCache = _dashLeadsCache || [];
  return _dashLeadsCache;
}

function _filterDashLeadsRows(filterKey, { usersById, vendorSupMap, allowedVendorIds } = {}) {
  const rows = Array.isArray(_dashLeadsCache) ? _dashLeadsCache : [];
  const { dateFrom, dateTo } = _teamBillingDateRange(filterKey);
  return rows.filter((r) => {
    const vid = String(r.vendorId || '');
    if (allowedVendorIds && !allowedVendorIds.has(vid)) return false;
    const [y, m, d] = String(r.reportDate || '').split('-').map(Number);
    if (!y || !m || !d) return false;
    const dt = new Date(y, m - 1, d);
    if (dt < dateFrom || dt >= dateTo) return false;
    const supName = (vid && vendorSupMap?.get(vid)) || 'Parceiros';
    if (_dashDimFilters.supervisor && supName !== _dashDimFilters.supervisor) return false;
    const u = vid && usersById?.get(vid);
    const vName = String(u?.name || r.vendorName || '').trim();
    if (_dashDimFilters.vendor && vName !== _dashDimFilters.vendor) return false;
    return true;
  });
}

function _computePrevPeriodRange(filterKey) {
  const now = new Date();
  const { dateFrom, dateTo } = _teamBillingDateRange(filterKey);
  if (filterKey === 'all' || filterKey === 'year') return null;
  if (filterKey === 'month') {
    const elapsedDays = Math.max(1, now.getDate());
    const prevMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const prevMonthLastDay = new Date(now.getFullYear(), now.getMonth(), 0).getDate();
    const prevEndDay = Math.min(elapsedDays, prevMonthLastDay);
    return {
      dateFrom: prevMonthStart,
      dateTo: new Date(prevMonthStart.getFullYear(), prevMonthStart.getMonth(), prevEndDay + 1),
    };
  }
  const spanMs = Math.max(86400000, dateTo.getTime() - dateFrom.getTime());
  return {
    dateFrom: new Date(dateFrom.getTime() - spanMs),
    dateTo: dateFrom,
  };
}

function _syncDashDimSelects(allScopedProposals, users, usersById, usersByVendorName, vendorSupMap) {
  const uniqSort = (arr) => [...new Set(arr.filter(Boolean))].sort((a, b) => String(a).localeCompare(String(b), 'pt-BR'));
  const fillSel = (id, allText, items, curVal) => {
    const el = document.getElementById(id);
    if (!el) return;
    const valid = items.includes(curVal) ? curVal : '';
    el.innerHTML = `<option value="">${escapeHtml(allText)}</option>`
      + items.map((x) => `<option value="${escapeHtml(x)}">${escapeHtml(x)}</option>`).join('');
    el.value = valid;
  };

  const convList = uniqSort((allScopedProposals || []).map(_proposalConvenioLabel));
  if (_dashDimFilters.convenio && !convList.includes(_dashDimFilters.convenio)) _dashDimFilters.convenio = '';
  fillSel('dashConvenioFilter', 'Todos os convênios', convList, _dashDimFilters.convenio);

  const prdList = uniqSort((allScopedProposals || []).map(_proposalProductLabel));
  if (_dashDimFilters.product && !prdList.includes(_dashDimFilters.product)) _dashDimFilters.product = '';
  fillSel('dashProductFilter', 'Todos produtos', prdList, _dashDimFilters.product);

  const supWrap = document.getElementById('dashSupFilterWrap');
  if (supWrap) supWrap.style.display = _isCommercialSupervisor() ? 'none' : '';

  const supSet = new Set();
  (users || []).filter(_isBillingTeamHead).forEach((s) => {
    if (_isBillingTeamHidden(s.name)) return;
    supSet.add(_supervisorMergeGroupLabel(s.name) || String(s.name || '').trim());
  });
  (allScopedProposals || []).forEach((p) => {
    const sl = _proposalSupervisorLabel(p, usersByVendorName, vendorSupMap);
    if (sl && !_isBillingTeamHidden(sl)) supSet.add(sl);
  });
  const supList = uniqSort([...supSet]);
  if (_dashDimFilters.supervisor && !supList.includes(_dashDimFilters.supervisor)) _dashDimFilters.supervisor = '';
  fillSel('dashSupervisorFilter', 'Todos supervisores', supList, _dashDimFilters.supervisor);

  const vendorSet = new Set();
  (users || []).forEach((u) => {
    if (_isBillingTeamHead(u)) return;
    const r = String(u.role || '').toLowerCase();
    if (!['employee', 'vendedor', 'backoffice', 'operacional'].includes(r)) return;
    const supName = vendorSupMap.get(String(u.id)) || 'Parceiros';
    if (_isBillingTeamHidden(supName)) return;
    if (_dashDimFilters.supervisor && supName !== _dashDimFilters.supervisor) return;
    if (u.name) vendorSet.add(String(u.name).trim());
  });
  (allScopedProposals || []).forEach((p) => {
    const supName = _proposalSupervisorLabel(p, usersByVendorName, vendorSupMap);
    if (_dashDimFilters.supervisor && supName !== _dashDimFilters.supervisor) return;
    const vn = _proposalVendorLabel(p, usersById, usersByVendorName);
    if (vn) vendorSet.add(vn);
  });
  const vendorList = uniqSort([...vendorSet]);
  if (_dashDimFilters.vendor && !vendorList.includes(_dashDimFilters.vendor)) _dashDimFilters.vendor = '';
  fillSel('dashVendorFilter', 'Todos vendedores', vendorList, _dashDimFilters.vendor);
}

function _dashChartPalette() {
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  return {
    isDark,
    ink: isDark ? '#eef4ff' : '#182940',
    muted: isDark ? '#94a8c7' : '#64748b',
    grid: isDark ? 'rgba(148, 179, 224, 0.12)' : '#e2e8f0',
    blue: isDark ? '#4f8dff' : '#1d56c2',
    blueSoft: isDark ? 'rgba(79, 141, 255, 0.85)' : 'rgba(29, 86, 194, 0.88)',
    prodBar: isDark ? 'rgba(148, 179, 224, 0.28)' : '#cbd8ee',
    prodBorder: isDark ? 'rgba(148, 179, 224, 0.5)' : '#94a3b8',
    sky: isDark ? '#38bdf8' : '#0284c7',
    line: isDark ? '#cbd5e1' : '#1e293b',
    series: isDark
      ? ['#4f8dff', '#38bdf8', '#818cf8', '#f59e0b', '#60a5fa', '#a78bfa', '#fb923c', '#2dd4bf']
      : ['#1d56c2', '#0284c7', '#4f46e5', '#d97706', '#2563eb', '#7c3aed', '#ea580c', '#0d9488'],
  };
}

function _paintUnifiedDashChart({ mode, inRange, allProposals, teamData, leadsByVendor, filterKey, fmtR, statusKey }) {
  const chartHost = document.getElementById('teamBillingChart');
  if (!chartHost) return;
  chartHost.className = 'team-billing-chart-host';
  chartHost.removeAttribute('style');

  const granEl = document.getElementById('dashChartGranularity');
  if (granEl) {
    granEl.style.display = (mode === 'team' || mode === 'convenio' || mode === 'leads') ? 'none' : '';
    granEl.querySelectorAll('[data-chart-gran]').forEach((b) => {
      b.classList.toggle('team-billing-pill--active', b.dataset.chartGran === _dashChartGranularity);
    });
  }

  if (_teamBillingChartInstance) {
    _teamBillingChartInstance.destroy();
    _teamBillingChartInstance = null;
  }

  const pal = _dashChartPalette();
  const fmtShort = (val) => {
    const n = Number(val || 0);
    if (!n) return '0';
    if (n >= 1e6) return (n / 1e6).toFixed(1).replace('.', ',') + ' mi';
    if (n >= 1e3) return Math.round(n / 1e3) + ' mil';
    return String(Math.round(n));
  };

  const makeBarLabelsPlugin = (isCurrency) => ({
    id: 'dashBarTopLabels',
    afterDatasetsDraw(chart) {
      const { ctx } = chart;
      chart.data.datasets.forEach((ds, dsIdx) => {
        if (ds.type === 'line') return;
        const meta = chart.getDatasetMeta(dsIdx);
        if (!meta?.data?.length || meta.hidden) return;
        if (meta.data.length > 14) return;
        meta.data.forEach((bar, i) => {
          const val = Number(ds.data[i] || 0);
          if (!val) return;
          ctx.save();
          ctx.fillStyle = pal.ink;
          ctx.font = 'bold 11px Inter, Nunito, system-ui, sans-serif';
          ctx.textAlign = 'center';
          const txt = isCurrency ? ('R$ ' + fmtShort(val)) : String(Math.round(val));
          ctx.fillText(txt, bar.x, Math.max(bar.y - 6, 12));
          ctx.restore();
        });
      });
    },
  });

  if (!inRange.length && mode !== 'leads' && !(allProposals && allProposals.length && _dashChartGranularity === 'month')) {
    chartHost.innerHTML = '<div class="team-billing-chart-empty">Nenhuma proposta no período selecionado.</div>';
    return;
  }

  chartHost.innerHTML = '<div class="team-billing-chart-wrap"><canvas id="teamBillingCanvas" aria-label="Gráfico comercial e pagamentos"></canvas></div>';
  const canvas = document.getElementById('teamBillingCanvas');
  if (!canvas || typeof Chart === 'undefined') return;

  if (mode === 'leads') {
    const lRows = (leadsByVendor || []).filter((x) => x.totalLeads > 0 || x.qualified > 0 || x.converted > 0 || x.trafficSpend > 0);
    if (!lRows.length) {
      chartHost.innerHTML = '<div class="team-billing-chart-empty">Nenhum lead ou tráfego registrado no período. Clique em "Leads e Tráfego" no topo para lançar.</div>';
      return;
    }
    _teamBillingChartInstance = new Chart(canvas, {
      type: 'bar',
      data: {
        labels: lRows.map((x) => x.name.split(' ')[0].toLocaleUpperCase('pt-BR')),
        datasets: [
          { label: 'Total de Leads', data: lRows.map((x) => x.totalLeads), backgroundColor: pal.prodBar, borderColor: pal.prodBorder, borderWidth: 1, borderRadius: 6, maxBarThickness: 32 },
          { label: 'Qualificados', data: lRows.map((x) => x.qualified), backgroundColor: pal.sky, borderRadius: 6, maxBarThickness: 32 },
          { label: 'Convertidos', data: lRows.map((x) => x.converted), backgroundColor: pal.blue, borderRadius: 6, maxBarThickness: 32 },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        layout: { padding: { top: 20 } },
        plugins: {
          legend: { position: 'top', align: 'end', labels: { color: pal.ink, font: { size: 12, weight: '700' } } },
          tooltip: {
            callbacks: {
              title: (items) => lRows[items[0]?.dataIndex ?? 0]?.name || '',
              label: (ctx) => {
                const item = lRows[ctx.dataIndex] || {};
                const qPct = item.totalLeads > 0 ? ((item.qualified / item.totalLeads) * 100).toFixed(1).replace('.', ',') + '%' : '0%';
                const cPct = item.qualified > 0 ? ((item.converted / item.qualified) * 100).toFixed(1).replace('.', ',') + '%' : '0%';
                if (ctx.datasetIndex === 0) return `Total de Leads: ${ctx.parsed.y}`;
                if (ctx.datasetIndex === 1) return `Qualificados: ${ctx.parsed.y} (${qPct} do total)`;
                return `Convertidos: ${ctx.parsed.y} (${cPct} dos qualif.)`;
              },
              afterBody: (items) => {
                const item = lRows[items[0]?.dataIndex ?? 0] || {};
                if (!item.trafficSpend) return '';
                const cpl = item.qualified > 0 ? fmtR(item.trafficSpend / item.qualified) : '—';
                return `Gasto em Tráfego: ${fmtR(item.trafficSpend)} (CPL Qualif.: ${cpl})`;
              },
            },
          },
        },
        scales: {
          x: { grid: { display: false }, ticks: { color: pal.ink, font: { size: 11.5, weight: '700' } } },
          y: { beginAtZero: true, grace: '16%', grid: { color: pal.grid }, ticks: { color: pal.muted, precision: 0 } },
        },
      },
      plugins: [makeBarLabelsPlugin(false)],
    });
    return;
  }

  if (mode === 'team') {
    if (!teamData.length) {
      chartHost.innerHTML = '<div class="team-billing-chart-empty">Nenhuma equipe com proposta no período.</div>';
      return;
    }
    const labels = teamData.map((d) => _teamBillingChartLabel(d.sup.name));
    const barColors = teamData.map((_, i) => pal.series[i % pal.series.length]);
    const maxCount = Math.max(...teamData.map((d) => d.count), 1);
    _teamBillingChartInstance = new Chart(canvas, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            label: 'Valor Pago (R$)',
            data: teamData.map((d) => d.paidTotal),
            backgroundColor: barColors,
            borderRadius: 8,
            maxBarThickness: 62,
            yAxisID: 'y',
            order: 2,
          },
          {
            type: 'line',
            label: 'Contratos (qtd)',
            data: teamData.map((d) => d.count),
            borderColor: pal.line,
            backgroundColor: pal.line,
            borderWidth: 2.5,
            pointRadius: 5,
            tension: 0.2,
            yAxisID: 'y1',
            order: 1,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        layout: { padding: { top: 20 } },
        plugins: {
          legend: { position: 'top', align: 'end', labels: { color: pal.ink, font: { size: 12, weight: '700' } } },
          tooltip: {
            callbacks: {
              label: (ctx) => ctx.datasetIndex === 0
                ? `Valor Pago: ${fmtR(ctx.parsed.y)} (Bruto: ${fmtR(teamData[ctx.dataIndex]?.totalBruto || 0)})`
                : `Contratos: ${ctx.parsed.y} (${teamData[ctx.dataIndex]?.paidCount || 0} pagos)`,
            },
          },
        },
        scales: {
          x: { grid: { display: false }, ticks: { color: pal.ink, font: { size: 12, weight: '700' } } },
          y: {
            position: 'left',
            beginAtZero: true,
            grace: '16%',
            grid: { color: pal.grid },
            ticks: { color: pal.muted, callback: (v) => 'R$ ' + fmtShort(v) },
          },
          y1: {
            position: 'right',
            beginAtZero: true,
            suggestedMax: Math.ceil(maxCount * 1.25),
            grid: { drawOnChartArea: false },
            ticks: { color: pal.muted, precision: 0 },
          },
        },
      },
      plugins: [makeBarLabelsPlugin(true)],
    });
    return;
  }

  if (mode === 'convenio') {
    const cMap = new Map();
    inRange.forEach((p) => {
      const k = _proposalConvenioLabel(p);
      if (!cMap.has(k)) cMap.set(k, { label: k.length > 22 ? k.slice(0, 21) + '…' : k, full: k, prod: 0, paid: 0, paidQty: 0, count: 0 });
      const cur = cMap.get(k);
      cur.prod += _teamBillingBrutoAmt(p);
      cur.count += 1;
      if (_proposalIsPaid(p)) {
        cur.paid += _proposalPaidFinalAmt(p);
        cur.paidQty += 1;
      }
    });
    const list = [...cMap.values()]
      .map((x) => ({ ...x, convRate: x.count > 0 ? (x.paidQty / x.count) * 100 : 0 }))
      .sort((a, b) => b.convRate - a.convRate || b.paid - a.paid || b.prod - a.prod);
    _teamBillingChartInstance = new Chart(canvas, {
      type: 'bar',
      data: {
        labels: list.map((x) => x.label),
        datasets: [
          { label: 'Contratos Pagos (R$)', data: list.map((x) => x.paid), backgroundColor: pal.blue, borderRadius: 6, maxBarThickness: 44, yAxisID: 'y', order: 2 },
          {
            type: 'line',
            label: 'Conversão (%)',
            data: list.map((x) => Math.round(x.convRate * 10) / 10),
            borderColor: '#f59e0b',
            backgroundColor: '#f59e0b',
            borderWidth: 2.5,
            pointRadius: 5,
            tension: 0.2,
            yAxisID: 'y1',
            order: 1,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        layout: { padding: { top: 20 } },
        plugins: {
          legend: { position: 'top', align: 'end', labels: { color: pal.ink, font: { size: 12, weight: '700' } } },
          tooltip: {
            callbacks: {
              title: (items) => list[items[0]?.dataIndex ?? 0]?.full || '',
              label: (ctx) => {
                const it = list[ctx.dataIndex] || {};
                if (ctx.datasetIndex === 1) return `Conversão: ${Number(ctx.parsed.y || 0).toFixed(1).replace('.', ',')}% (${it.paidQty}/${it.count} pagos)`;
                return `Valor Pago: ${fmtR(ctx.parsed.y)} (Bruto: ${fmtR(it.prod || 0)})`;
              },
            },
          },
        },
        scales: {
          x: { grid: { display: false }, ticks: { color: pal.ink, font: { size: 11, weight: '700' } } },
          y: { position: 'left', beginAtZero: true, grace: '16%', grid: { color: pal.grid }, ticks: { color: pal.muted, callback: (v) => 'R$ ' + fmtShort(v) } },
          y1: { position: 'right', beginAtZero: true, max: 110, grid: { drawOnChartArea: false }, ticks: { color: pal.muted, callback: (v) => v + '%' } },
        },
      },
      plugins: [makeBarLabelsPlugin(true)],
    });
    return;
  }

  // Agrupamento inteligente: Mensal (comparando os meses com dados, sem quebrar dia por dia), Semanal (4 semanas do mês) ou Diário
  const gran = _dashChartGranularity || 'month';
  const monthNames = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
  const sourceRows = (gran === 'month' && (filterKey === 'month' || filterKey === 'week' || filterKey === 'day') && Array.isArray(allProposals) && allProposals.length)
    ? _filterPropsForTeamBilling(allProposals, 'year', statusKey)
    : inRange;

  const bucketMap = new Map();
  sourceRows.forEach((p) => {
    const d = typeof DB.proposalBillingDate === 'function'
      ? DB.proposalBillingDate(p, statusKey)
      : new Date(p.createdAt || p.created_at || 0);
    if (Number.isNaN(d.getTime())) return;
    const y = d.getFullYear();
    const mNum = d.getMonth() + 1;
    const m = String(mNum).padStart(2, '0');
    const dayNum = d.getDate();
    const day = String(dayNum).padStart(2, '0');

    let key, label;
    if (gran === 'month') {
      key = `${y}-${m}`;
      label = `${monthNames[d.getMonth()]}/${String(y).slice(2)}`;
    } else if (gran === 'week') {
      const wk = dayNum <= 7 ? 1 : dayNum <= 14 ? 2 : dayNum <= 21 ? 3 : 4;
      const ranges = { 1: '01–07', 2: '08–14', 3: '15–21', 4: '22–fim' };
      key = `${y}-${m}-S${wk}`;
      label = `Sem ${wk} (${ranges[wk]}/${m})`;
    } else {
      key = `${y}-${m}-${day}`;
      label = `${day}/${m}`;
    }

    if (!bucketMap.has(key)) bucketMap.set(key, { key, label, prod: 0, paid: 0, paidQty: 0, count: 0 });
    const b = bucketMap.get(key);
    b.prod += _teamBillingBrutoAmt(p);
    b.count += 1;
    if (_proposalIsPaid(p)) {
      b.paid += _proposalPaidFinalAmt(p);
      b.paidQty += 1;
    }
  });
  const buckets = [...bucketMap.values()].sort((a, b) => a.key.localeCompare(b.key)).slice(-12);
  const isQty = mode === 'qty';
  const datasets = mode === 'compare'
    ? [
        { label: 'Produção Total (R$)', data: buckets.map((b) => b.prod), backgroundColor: pal.prodBar, borderColor: pal.prodBorder, borderWidth: 1, borderRadius: 7, maxBarThickness: 54 },
        { label: 'Contratos Pagos (R$)', data: buckets.map((b) => b.paid), backgroundColor: pal.blue, borderRadius: 7, maxBarThickness: 54 },
      ]
    : mode === 'paid'
      ? [{ label: 'Contratos Pagos (R$)', data: buckets.map((b) => b.paid), backgroundColor: pal.blue, borderRadius: 8, maxBarThickness: 64 }]
      : [{ label: 'Qtd. Contratos Pagos', data: buckets.map((b) => b.paidQty), backgroundColor: pal.sky, borderRadius: 8, maxBarThickness: 64 }];

  _teamBillingChartInstance = new Chart(canvas, {
    type: 'bar',
    data: { labels: buckets.map((b) => b.label), datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      layout: { padding: { top: 20 } },
      plugins: {
        legend: { position: 'top', align: 'end', labels: { color: pal.ink, font: { size: 12, weight: '700' } } },
        tooltip: {
          callbacks: {
            label: (ctx) => {
              const b = buckets[ctx.dataIndex] || {};
              if (isQty) return `Contratos Pagos: ${ctx.parsed.y} de ${b.count || 0} (${fmtR(b.paid || 0)})`;
              return `${ctx.dataset.label}: ${fmtR(ctx.parsed.y)}`;
            },
          },
        },
      },
      scales: {
        x: { grid: { display: false }, ticks: { color: pal.ink, font: { size: 12, weight: '700' } } },
        y: {
          beginAtZero: true,
          grace: '16%',
          grid: { color: pal.grid },
          ticks: {
            color: pal.muted,
            precision: isQty ? 0 : undefined,
            callback: (v) => isQty ? Math.round(v) : ('R$ ' + fmtShort(v)),
          },
        },
      },
    },
    plugins: [makeBarLabelsPlugin(!isQty)],
  });
}

async function renderTeamBillingChart() {
  const gen = ++_teamBillingRenderGen;
  const card = document.getElementById('teamBillingCard');
  const canBilling = _canViewTeamBillingChart();
  if (!card) return;
  if (!canBilling) { card.style.display = 'none'; return; }
  card.style.display = '';

  const goalsBtn = document.getElementById('btnDashGoals');
  if (goalsBtn) goalsBtn.style.display = _canEditDashGoals() ? '' : 'none';
  const leadsBtn = document.getElementById('btnDashLeads');
  if (leadsBtn) leadsBtn.style.display = _canEditDashGoals() ? '' : 'none';

  await Promise.all([
    !_allProposalsCache?.length ? _loadBillingProposals(true) : _loadBillingProposals(false),
    _loadDashGoals(false),
    _loadDashLeads(false),
  ]);

  let proposals = _allProposalsCache || [];
  if (!_allUsersCache?.length) _allUsersCache = await DB.getAllUsers().catch(() => []);
  const users = _allUsersCache || [];
  const usersById = new Map(users.map((u) => [String(u.id), u]));
  const usersByVendorName = _buildUsersByVendorName(users);
  const vendorSupMap = _buildVendorSupervisorMap(users);

  let supervisorScopeSet = null;
  if (_isCommercialSupervisor()) {
    const teamIds = await _getMergedTeamScopeIds();
    supervisorScopeSet = new Set(teamIds.map(String));
    proposals = proposals.filter((p) => {
      const vid = _resolveProposalVendorId(p, usersByVendorName);
      return vid && supervisorScopeSet.has(String(vid));
    });
  }
  if (gen !== _teamBillingRenderGen) return;

  _syncDashDimSelects(proposals, users, usersById, usersByVendorName, vendorSupMap);

  const supervisors = users.filter(_isBillingTeamHead);
  const periodLabels = {
    day: 'Hoje', week: 'Esta Semana', month: 'Este Mês', year: 'Este Ano', all: 'Todo o período', custom: 'Período customizado',
  };

  const f = _teamBillingFilter;
  const statusKey = _teamBillingStatusFilter || 'total';
  const fmtR = (v) => 'R$ ' + parseFloat(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fmtR0 = (v) => 'R$ ' + Math.round(parseFloat(v || 0)).toLocaleString('pt-BR');
  const fmtPct = (v, d = 1) => Number(v || 0).toFixed(d).replace('.', ',') + '%';
  const fmtShort = (v) => {
    const n = Number(v || 0);
    if (n >= 1e6) return (n / 1e6).toFixed(1).replace('.', ',') + ' mi';
    if (n >= 1e3) return Math.round(n / 1e3) + ' mil';
    return fmtR0(n);
  };

  let inRange = _filterPropsForTeamBilling(proposals, f, statusKey);
  let periodHint = '';
  if (!inRange.length && proposals.length > 0 && (f === 'month' || f === 'week' || f === 'day') && !_hasActiveDashDimFilters()) {
    inRange = _filterPropsForTeamBilling(proposals, 'all', statusKey);
    periodHint = `<div class="alert" style="margin-bottom:8px;font-size:12.5px;padding:9px 14px;border-radius:10px;">
      Nenhuma proposta em «${periodLabels[f] || f}». Exibindo <strong>todo o histórico</strong> (${proposals.length} proposta${proposals.length === 1 ? '' : 's'}).
    </div>`;
  }

  // Comparativo com período anterior equivalente
  let deltaPaidHtml = '';
  if (!periodHint) {
    const prevRange = _computePrevPeriodRange(f);
    if (prevRange) {
      const prevRows = _filterPropsForTeamBilling(proposals, f, statusKey, { customRange: prevRange });
      const prevPaid = prevRows.reduce((s, p) => s + _proposalPaidFinalAmt(p), 0);
      const curPaidTmp = inRange.reduce((s, p) => s + _proposalPaidFinalAmt(p), 0);
      if (prevPaid > 0) {
        const dp = ((curPaidTmp - prevPaid) / prevPaid) * 100;
        deltaPaidHtml = `<span class="dash-delta${dp < 0 ? ' dash-delta--down' : ''}">${dp >= 0 ? '+' : ''}${fmtPct(dp)} vs ant.</span>`;
      }
    }
  }

  // Métricas reais conciliadas da lista filtrada
  const grandCount = inRange.length;
  const paidRows = inRange.filter(_proposalIsPaid);
  const cancRows = inRange.filter(_proposalIsCancelled);
  const pendCount = Math.max(0, grandCount - paidRows.length - cancRows.length);
  const grandPaidCount = paidRows.length;
  const grandPaidTotal = inRange.reduce((s, p) => s + _proposalPaidFinalAmt(p), 0);
  const grandTotalBruto = inRange.reduce((s, p) => s + _teamBillingBrutoAmt(p), 0);
  const convPct = grandTotalBruto > 0 ? (grandPaidTotal / grandTotalBruto) * 100 : 0;

  window._dashBillingFilter = f;
  window._dashBillingStatusFilter = statusKey;
  window._dashBillingTotal = grandPaidTotal;
  window._dashBillingTotalBruto = grandTotalBruto;
  window._dashPropCount = grandCount;

  // Meta ativa para o recorte atual
  const scopedVendorsForGoal = users.filter((u) => {
    if (_isBillingTeamHead(u)) return false;
    const r = String(u.role || '').toLowerCase();
    if (!['employee', 'vendedor', 'backoffice', 'operacional'].includes(r)) return false;
    const supName = vendorSupMap.get(String(u.id)) || 'Parceiros';
    if (_isBillingTeamHidden(supName)) return false;
    if (_dashDimFilters.supervisor && supName !== _dashDimFilters.supervisor) return false;
    if (_dashDimFilters.vendor && String(u.name || '').trim() !== _dashDimFilters.vendor) return false;
    return true;
  });
  const sumVendorGoals = scopedVendorsForGoal.reduce((s, u) => s + _vendorGoalValue(u.id, u.name), 0);
  const activeGoal = (!_isCommercialSupervisor() && !_dashDimFilters.supervisor && !_dashDimFilters.vendor && _dashGoalsCache.companyGoal)
    ? Number(_dashGoalsCache.companyGoal)
    : sumVendorGoals;
  const goalPct = activeGoal > 0 ? (grandPaidTotal / activeGoal) * 100 : 0;
  const canGoals = _canEditDashGoals();

  // Agregação de Leads (Total, Qualificados, Convertidos) e Tráfego no recorte ativo
  const filteredLeadsRows = _filterDashLeadsRows(periodHint ? 'all' : f, {
    usersById,
    vendorSupMap,
    allowedVendorIds: supervisorScopeSet,
  });
  const leadsByVendorMap = new Map();
  filteredLeadsRows.forEach((lr) => {
    const vid = String(lr.vendorId || '');
    const u = vid && usersById.get(vid);
    const vName = String(u?.name || lr.vendorName || 'Sem vendedor').trim();
    const k = vid ? `id:${vid}` : `name:${_normVendorName(vName)}`;
    if (!leadsByVendorMap.has(k)) {
      leadsByVendorMap.set(k, { key: k, vendorId: vid, name: vName, totalLeads: 0, qualified: 0, converted: 0, trafficSpend: 0 });
    }
    const cur = leadsByVendorMap.get(k);
    const q = Number(lr.qualified || 0);
    const t = Math.max(Number(lr.totalLeads || 0), q);
    cur.totalLeads += t;
    cur.qualified += q;
    cur.converted += Number(lr.converted || 0);
    cur.trafficSpend += Number(lr.trafficSpend || 0);
  });
  const leadsByVendorList = [...leadsByVendorMap.values()].sort((a, b) => b.converted - a.converted || b.qualified - a.qualified || b.totalLeads - a.totalLeads);
  const totalLeadsAll = leadsByVendorList.reduce((s, x) => s + x.totalLeads, 0);
  const totalLeadsQual = leadsByVendorList.reduce((s, x) => s + x.qualified, 0);
  const totalLeadsConv = leadsByVendorList.reduce((s, x) => s + x.converted, 0);
  const totalTrafficSpend = leadsByVendorList.reduce((s, x) => s + x.trafficSpend, 0);
  const leadsQualPct = totalLeadsAll > 0 ? (totalLeadsQual / totalLeadsAll) * 100 : 0;
  const leadsConvPct = totalLeadsQual > 0 ? (totalLeadsConv / totalLeadsQual) * 100 : 0;
  const trafficRoas = totalTrafficSpend > 0 ? (grandPaidTotal / totalTrafficSpend) : 0;
  const cplQual = totalLeadsQual > 0 && totalTrafficSpend > 0 ? (totalTrafficSpend / totalLeadsQual) : 0;

  // ── 5 KPIs Centralizados ──────────────────────────────────────────────
  const kpisEl = document.getElementById('teamBillingKpis');
  if (kpisEl) {
    kpisEl.innerHTML = (periodHint || '') + `
      <div class="dash-kpi-card">
        ${statIconHtml('billing', 'blue')}
        <div class="dash-kpi-card__label">Contratos Pagos</div>
        <div class="dash-kpi-card__val" style="color:var(--blue);">${fmtR(grandPaidTotal)}</div>
        <div class="dash-kpi-card__sub"><span>${grandPaidCount} de ${grandCount} pagos</span>${deltaPaidHtml}</div>
      </div>
      <div class="dash-kpi-card">
        ${statIconHtml('chart', 'teal')}
        <div class="dash-kpi-card__label">Produção Total</div>
        <div class="dash-kpi-card__val">${fmtR(grandTotalBruto)}</div>
        <div class="dash-kpi-card__sub"><span>Conversão: ${fmtPct(convPct, 0)} · ${pendCount} and.</span></div>
      </div>
      <div class="dash-kpi-card${canGoals ? ' dash-kpi-card--clickable' : ''}" ${canGoals ? 'onclick="openDashLeadsModal()" title="Clique para lançar leads, qualificados, convertidos e tráfego"' : ''}>
        ${statIconHtml('users', 'blue')}
        <div class="dash-kpi-card__label">Leads e Qualificação</div>
        <div class="dash-kpi-card__val">${totalLeadsQual} <span style="font-size:13px;font-weight:700;color:var(--muted);">/ ${totalLeadsAll}</span></div>
        <div class="dash-kpi-card__sub"><span>${totalLeadsAll > 0 ? `${fmtPct(leadsQualPct, 0)} qualif. · ${totalLeadsConv} conv. (${fmtPct(leadsConvPct, 0)})` : (canGoals ? 'Clique para lançar' : '0 registrados')}</span></div>
      </div>
      <div class="dash-kpi-card${canGoals ? ' dash-kpi-card--clickable' : ''}" ${canGoals ? 'onclick="openDashLeadsModal()" title="Clique para lançar gasto em tráfego"' : ''}>
        ${statIconHtml('proposals', 'purple')}
        <div class="dash-kpi-card__label">Gasto em Tráfego</div>
        <div class="dash-kpi-card__val">${fmtR(totalTrafficSpend)}</div>
        <div class="dash-kpi-card__sub"><span>${totalTrafficSpend > 0 ? `ROAS ${trafficRoas.toFixed(1).replace('.', ',')}x · CPL ${cplQual > 0 ? fmtR(cplQual) : '—'}` : (canGoals ? 'Clique para lançar' : 'Sem gasto no período')}</span></div>
      </div>
      <div class="dash-kpi-card${canGoals ? ' dash-kpi-card--clickable' : ''}" ${canGoals ? 'onclick="openDashGoalsModal()" title="Clique para definir metas"' : ''}>
        ${statIconHtml('calendar', 'yellow')}
        <div class="dash-kpi-card__label">Meta Mensal</div>
        <div class="dash-kpi-card__val" style="font-size:17px;">${activeGoal > 0 ? `${fmtPct(goalPct, 0)} de ${fmtShort(activeGoal)}` : (canGoals ? 'Definir Meta' : 'Sem meta')}</div>
        <div class="dash-kpi-bar"><div style="width:${Math.min(100, goalPct).toFixed(1)}%;"></div></div>
        <div class="dash-kpi-card__sub"><span>${activeGoal > 0 ? (grandPaidTotal >= activeGoal ? 'Meta atingida' : `Falta ${fmtR0(Math.max(0, activeGoal - grandPaidTotal))}`) : (canGoals ? 'Clique para configurar' : periodLabels[periodHint ? 'all' : f] || f)}</span></div>
      </div>
    `;
  }

  // ── Ranking completo de Lugares / Convênios (Mais e Menos Converteram) ─
  const placesMap = new Map();
  inRange.forEach((p) => {
    const k = _proposalConvenioLabel(p);
    if (!placesMap.has(k)) {
      placesMap.set(k, { key: k, title: k, sub: '', goal: 0, paidTotal: 0, brutoTotal: 0, paidCount: 0, count: 0, props: [] });
    }
    const cur = placesMap.get(k);
    cur.count += 1;
    cur.brutoTotal += _teamBillingBrutoAmt(p);
    if (_proposalIsPaid(p)) {
      cur.paidCount += 1;
      cur.paidTotal += _proposalPaidFinalAmt(p);
    }
    cur.props.push(p);
  });
  const placesRanking = [...placesMap.values()]
    .map((x) => ({ ...x, convRate: x.count > 0 ? (x.paidCount / x.count) * 100 : 0 }))
    .sort((a, b) => b.convRate - a.convRate || b.paidTotal - a.paidTotal || b.count - a.count);

  const placeStripEl = document.getElementById('dashPlaceHighlights');
  if (placeStripEl) {
    if (placesRanking.length >= 1) {
      const best = placesRanking[0];
      const worst = placesRanking.length > 1 ? placesRanking[placesRanking.length - 1] : null;
      placeStripEl.style.display = '';
      placeStripEl.innerHTML = `
        <button type="button" class="dash-place-chip dash-place-chip--best" onclick="setDashViewMode('convenio');document.getElementById('teamBillingTable')?.scrollIntoView({behavior:'smooth',block:'nearest'});">
          <div class="dash-place-chip__left">
            <div class="dash-place-chip__kicker">Maior Conversão no Período · ${placesRanking.length} lugar${placesRanking.length === 1 ? '' : 'es'}</div>
            <div class="dash-place-chip__name" title="${escapeHtml(best.title)}">${escapeHtml(best.title)}</div>
          </div>
          <div class="dash-place-chip__right">
            <div class="dash-place-chip__metric">${fmtPct(best.convRate, 0)}</div>
            <div class="dash-place-chip__sub">${best.paidCount}/${best.count} pagos · ${fmtR0(best.paidTotal)}</div>
          </div>
        </button>
        ${worst ? `
        <button type="button" class="dash-place-chip dash-place-chip--low" onclick="setDashViewMode('convenio');document.getElementById('teamBillingTable')?.scrollIntoView({behavior:'smooth',block:'nearest'});">
          <div class="dash-place-chip__left">
            <div class="dash-place-chip__kicker">Menor Conversão no Período · ver todos</div>
            <div class="dash-place-chip__name" title="${escapeHtml(worst.title)}">${escapeHtml(worst.title)}</div>
          </div>
          <div class="dash-place-chip__right">
            <div class="dash-place-chip__metric">${fmtPct(worst.convRate, 0)}</div>
            <div class="dash-place-chip__sub">${worst.paidCount}/${worst.count} pagos · ${fmtR0(worst.paidTotal)}</div>
          </div>
        </button>` : ''}
      `;
    } else {
      placeStripEl.style.display = 'none';
      placeStripEl.innerHTML = '';
    }
  }

  const statusSel = document.getElementById('teamBillingStatusFilter');
  if (statusSel && statusSel.value !== statusKey) statusSel.value = statusKey;

  // ── Dados por Equipe ──────────────────────────────────────────────────
  let teamData = _buildTeamBillingData(supervisors, users, inRange, usersByVendorName, statusKey);
  if (_isCommercialSupervisor()) {
    const myGroup = _supervisorMergeGroup(Auth.getSession()?.name);
    if (myGroup) {
      teamData = teamData.filter((d) => d.sup?.name === myGroup.label || _supervisorMergeGroup(d.sup?.name) === myGroup);
    }
  }
  teamData = teamData.filter((d) => !_isBillingTeamHidden(d.sup?.name));
  teamData.forEach((d) => {
    d.paidTotal = (d.props || []).reduce((s, p) => s + _proposalPaidFinalAmt(p), 0);
    d.paidCount = (d.props || []).filter(_proposalIsPaid).length;
    d.goal = (d.team || []).reduce((s, u) => s + _vendorGoalValue(u.id, u.name), 0);
    d.leadsTotal = (d.team || []).reduce((s, u) => s + (leadsByVendorMap.get(`id:${u.id}`)?.totalLeads || 0), 0);
    d.leadsQual = (d.team || []).reduce((s, u) => s + (leadsByVendorMap.get(`id:${u.id}`)?.qualified || 0), 0);
    d.leadsConv = (d.team || []).reduce((s, u) => s + (leadsByVendorMap.get(`id:${u.id}`)?.converted || 0), 0);
    d.trafficSpend = (d.team || []).reduce((s, u) => s + (leadsByVendorMap.get(`id:${u.id}`)?.trafficSpend || 0), 0);
  });
  teamData = teamData.filter((d) => (d.count || 0) > 0 || d.leadsTotal > 0 || d.leadsQual > 0 || d.trafficSpend > 0 || (d.team || []).length > 0);
  teamData.sort((a, b) => b.paidTotal - a.paidTotal || b.totalBruto - a.totalBruto || b.leadsQual - a.leadsQual);

  // ── Gráfico Chart.js (5 visões, adaptado ao tema Claro/Escuro/Clean) ──
  document.querySelectorAll('#dashChartTabs [data-chart-mode]').forEach((b) => {
    b.classList.toggle('team-billing-pill--active', b.dataset.chartMode === _dashChartMode);
  });
  try {
    await _ensureChartJs();
    if (gen !== _teamBillingRenderGen) return;
    _paintUnifiedDashChart({
      mode: _dashChartMode,
      inRange,
      allProposals: proposals,
      teamData,
      leadsByVendor: leadsByVendorList,
      filterKey: periodHint ? 'all' : f,
      fmtR,
      statusKey,
    });
  } catch (chartErr) {
    console.warn('[teamBillingChart]', chartErr);
    const chartEl = document.getElementById('teamBillingChart');
    if (chartEl) {
      chartEl.innerHTML = '<div class="team-billing-chart-empty">Não foi possível carregar o gráfico.</div>';
    }
  }

  // ── Construção das 4 Visões da Tabela ─────────────────────────────────
  document.querySelectorAll('#dashViewTabs [data-view-mode]').forEach((b) => {
    b.classList.toggle('team-billing-pill--active', b.dataset.viewMode === _dashViewMode);
  });

  const buildPropCardHtml = (p) => {
    const st = p.statusOp || p.status || '—';
    const paidV = _proposalPaidFinalAmt(p);
    const brutoV = _teamBillingBrutoAmt(p);
    const dObj = typeof DB.proposalBillingDate === 'function'
      ? DB.proposalBillingDate(p, statusKey)
      : new Date(p.createdAt || p.created_at || 0);
    const dStr = !Number.isNaN(dObj.getTime()) ? dObj.toLocaleDateString('pt-BR') : '';
    const prd = _proposalProductLabel(p);
    const conv = _proposalConvenioLabel(p);
    const valFooter = paidV > 0
      ? `<div class="tb-card__foot">
           <span class="tb-card__foot-label">Valor pago</span>
           <div class="tb-card__value">${fmtR(paidV)}${brutoV > 0 && Math.abs(brutoV - paidV) > 0.01 ? `<small>Bruto ${fmtR(brutoV)}</small>` : ''}</div>
         </div>`
      : `<div class="tb-card__foot">
           <span class="tb-card__foot-label">Produção bruta</span>
           <div class="tb-card__value${brutoV ? '' : ' tb-card__value--zero'}">${fmtR(brutoV)}</div>
         </div>`;
    return `<div class="tb-card">
      <div class="tb-card__head">
        <div class="tb-card__id-group">
          <span class="tb-card__num">${escapeHtml(String(p.numero || p.protocolo || p.id || ''))}</span>
          ${dStr ? `<span class="tb-card__date">${escapeHtml(dStr)}</span>` : ''}
        </div>
        <span class="tb-status tb-status--${_tbStatusKind(st)}">${escapeHtml(_tbUpper(st))}</span>
      </div>
      <div class="tb-card__client" title="${escapeHtml(_tbUpper(p.clientName || p.client_name || '—'))}">${escapeHtml(_tbUpper(p.clientName || p.client_name || '—'))}</div>
      <div class="tb-card__meta" title="${escapeHtml(conv + ' · ' + prd)}">${escapeHtml(conv)} · <strong>${escapeHtml(prd)}</strong></div>
      ${valFooter}
    </div>`;
  };

  let tableRows = [];
  let colTitle = 'Vendedor';
  let showGoalCol = true;
  let showLeadsCol = (_dashViewMode === 'vendor' || _dashViewMode === 'team');
  let showConvRateCol = (_dashViewMode === 'convenio' || _dashViewMode === 'product');

  if (_dashViewMode === 'vendor') {
    colTitle = 'Vendedor';
    const vMap = new Map();
    inRange.forEach((p) => {
      const vid = _resolveProposalVendorId(p, usersByVendorName);
      const vName = _proposalVendorLabel(p, usersById, usersByVendorName);
      const key = vid ? `id:${vid}` : `name:${_normVendorName(vName)}`;
      if (!vMap.has(key)) {
        const supName = _proposalSupervisorLabel(p, usersByVendorName, vendorSupMap);
        const lObj = leadsByVendorMap.get(key) || { totalLeads: 0, qualified: 0, converted: 0, trafficSpend: 0 };
        vMap.set(key, {
          key,
          title: vName,
          sub: supName,
          goal: _vendorGoalValue(vid, vName),
          leadsTotal: lObj.totalLeads,
          leadsQual: lObj.qualified,
          leadsConv: lObj.converted,
          trafficSpend: lObj.trafficSpend,
          paidTotal: 0,
          brutoTotal: 0,
          paidCount: 0,
          count: 0,
          props: [],
        });
      }
      const cur = vMap.get(key);
      cur.count += 1;
      cur.brutoTotal += _teamBillingBrutoAmt(p);
      if (_proposalIsPaid(p)) {
        cur.paidCount += 1;
        cur.paidTotal += _proposalPaidFinalAmt(p);
      }
      cur.props.push(p);
    });
    // Inclui vendedores com meta, leads ou tráfego registrados mesmo sem proposta no período
    if (statusKey === 'total') {
      scopedVendorsForGoal.forEach((u) => {
        const g = _vendorGoalValue(u.id, u.name);
        const key = `id:${u.id}`;
        const lObj = leadsByVendorMap.get(key) || { totalLeads: 0, qualified: 0, converted: 0, trafficSpend: 0 };
        if ((g > 0 || lObj.totalLeads > 0 || lObj.qualified > 0 || lObj.converted > 0 || lObj.trafficSpend > 0) && !vMap.has(key)) {
          vMap.set(key, {
            key,
            title: String(u.name || '—'),
            sub: vendorSupMap.get(String(u.id)) || 'Sem equipe',
            goal: g,
            leadsTotal: lObj.totalLeads,
            leadsQual: lObj.qualified,
            leadsConv: lObj.converted,
            trafficSpend: lObj.trafficSpend,
            paidTotal: 0,
            brutoTotal: 0,
            paidCount: 0,
            count: 0,
            props: [],
          });
        }
      });
    }
    tableRows = [...vMap.values()].sort((a, b) => b.paidTotal - a.paidTotal || b.paidCount - a.paidCount || b.leadsConv - a.leadsConv || b.brutoTotal - a.brutoTotal);
  } else if (_dashViewMode === 'team') {
    colTitle = 'Supervisor / Equipe';
    tableRows = teamData.map((d) => ({
      key: d.sup.name,
      title: d.sup.name,
      sub: d.sup._mergedFrom?.length
        ? `Supervisores: ${d.sup._mergedFrom.join(' · ')} · ${d.team.length} vendedor(es)`
        : `${d.team.length} vendedor(es)`,
      goal: d.goal || 0,
      leadsTotal: d.leadsTotal || 0,
      leadsQual: d.leadsQual || 0,
      leadsConv: d.leadsConv || 0,
      trafficSpend: d.trafficSpend || 0,
      paidTotal: d.paidTotal || 0,
      brutoTotal: d.totalBruto || 0,
      paidCount: d.paidCount || 0,
      count: d.count || 0,
      props: d.props || [],
    }));
  } else if (_dashViewMode === 'convenio') {
    colTitle = 'Lugar / Convênio';
    showGoalCol = false;
    tableRows = placesRanking.map((r, idx) => ({
      ...r,
      placeBadge: idx === 0
        ? 'Mais converteu'
        : (idx === placesRanking.length - 1 && placesRanking.length > 1 ? 'Menor conversão' : ''),
      placeBadgeLow: idx === placesRanking.length - 1 && placesRanking.length > 1,
    }));
  } else {
    colTitle = 'Produto';
    showGoalCol = false;
    const pMap = new Map();
    inRange.forEach((p) => {
      const k = _proposalProductLabel(p);
      if (!pMap.has(k)) pMap.set(k, { key: k, title: k, sub: '', goal: 0, paidTotal: 0, brutoTotal: 0, paidCount: 0, count: 0, props: [] });
      const cur = pMap.get(k);
      cur.count += 1;
      cur.brutoTotal += _teamBillingBrutoAmt(p);
      if (_proposalIsPaid(p)) { cur.paidCount += 1; cur.paidTotal += _proposalPaidFinalAmt(p); }
      cur.props.push(p);
    });
    tableRows = [...pMap.values()]
      .map((x) => ({ ...x, convRate: x.count > 0 ? (x.paidCount / x.count) * 100 : 0 }))
      .sort((a, b) => b.paidTotal - a.paidTotal || b.brutoTotal - a.brutoTotal);
  }

  if (_dashTableQuery) {
    const q = _dashTableQuery.toLowerCase().trim();
    tableRows = tableRows.filter((r) => (`${r.title} ${r.sub}`).toLowerCase().includes(q));
  }

  _lastDashExportSnapshot = {
    viewMode: _dashViewMode,
    colTitle,
    tableRows,
    inRange,
    grandPaidTotal,
    grandTotalBruto,
    grandPaidCount,
    grandCount,
    totalLeadsAll,
    totalLeadsQual,
    totalLeadsConv,
    totalTrafficSpend,
    activeGoal,
    usersById,
    usersByVendorName,
    vendorSupMap,
  };

  const colSpan = 6 + (showGoalCol ? 1 : 0) + (showLeadsCol ? 2 : 0) + (showConvRateCol ? 1 : 0);
  const tableEl = document.getElementById('teamBillingTable');
  if (tableEl) {
    tableEl.innerHTML = tableRows.length ? `
      <div style="overflow-x:auto;">
        <table class="dash-table">
          <thead>
            <tr>
              <th style="width:48px;">#</th>
              <th>${escapeHtml(colTitle)}</th>
              ${showLeadsCol ? '<th class="num">Leads (Qualif. / Total)</th><th class="num">Tráfego (R$)</th>' : ''}
              <th class="num">Contratos Pagos</th>
              ${showConvRateCol ? '<th>Conversão</th>' : ''}
              <th class="num">Produção Bruta</th>
              <th class="num">Valor Pago</th>
              ${showGoalCol ? '<th>Meta</th>' : ''}
              <th>% do Pago</th>
              <th style="width:86px;"></th>
            </tr>
          </thead>
          <tbody>
            ${tableRows.map((r, i) => {
              const share = grandPaidTotal > 0 ? (r.paidTotal / grandPaidTotal) * 100 : 0;
              const gPct = r.goal > 0 ? (r.paidTotal / r.goal) * 100 : 0;
              const lTot = Number(r.leadsTotal || 0);
              const lQual = Number(r.leadsQual || 0);
              const lConv = Number(r.leadsConv || 0);
              const lQualPct = lTot > 0 ? (lQual / lTot) * 100 : 0;
              const lConvPct = lQual > 0 ? (lConv / lQual) * 100 : 0;
              const tSpend = Number(r.trafficSpend || 0);
              const rRoas = tSpend > 0 ? (r.paidTotal / tSpend) : 0;
              const cRate = r.count > 0 ? (r.paidCount / r.count) * 100 : 0;
              const detailCards = r.props.length
                ? `<div class="tb-detail__grid">${r.props.slice(0, 16).map(buildPropCardHtml).join('')}${r.props.length > 16 ? `<div class="tb-detail__more">+${r.props.length - 16} mais…</div>` : ''}</div>`
                : '<span class="tb-detail__empty">Nenhuma proposta neste período.</span>';
              const placeBadgeHtml = r.placeBadge
                ? `<span class="dash-leads-pill${r.placeBadgeLow ? ' dash-leads-pill--warn' : ''}">${escapeHtml(r.placeBadge)}</span>`
                : '';
              return `
                <tr id="trow_${i}">
                  <td><span style="font-weight:800;color:var(--blue);">#${i + 1}</span></td>
                  <td>
                    <div style="font-weight:700;">${escapeHtml(r.title)}${placeBadgeHtml}</div>
                    ${r.sub ? `<div style="font-size:11px;color:var(--muted);">${escapeHtml(r.sub)}</div>` : ''}
                  </td>
                  ${showLeadsCol ? `
                    <td class="num">
                      ${lTot > 0 || lQual > 0 || lConv > 0
                        ? `<div><strong>${lQual}</strong> <span style="color:var(--muted);">/ ${lTot}</span><span class="dash-leads-pill">${fmtPct(lQualPct, 0)}</span></div>
                           <div style="font-size:11px;color:var(--muted);">${lConv} conv. (${fmtPct(lConvPct, 0)})</div>`
                        : '<span style="color:var(--muted);">—</span>'}
                    </td>
                    <td class="num">
                      ${tSpend > 0
                        ? `<div style="font-weight:700;">${fmtR(tSpend)}</div>
                           <div style="font-size:11px;color:var(--muted);">ROAS ${rRoas.toFixed(1).replace('.', ',')}x</div>`
                        : '<span style="color:var(--muted);">—</span>'}
                    </td>` : ''}
                  <td class="num"><strong>${r.paidCount}</strong> <span style="color:var(--muted);">/ ${r.count}</span></td>
                  ${showConvRateCol ? `<td>
                    <div class="dash-bar-inline">
                      <div class="dash-bar-track"><div class="dash-bar-fill${cRate < 40 ? ' dash-bar-fill--warn' : ''}" style="width:${Math.min(100, cRate).toFixed(1)}%;"></div></div>
                      <span style="font-size:12px;font-weight:700;">${fmtPct(cRate, 0)}</span>
                    </div>
                  </td>` : ''}
                  <td class="num">${fmtR(r.brutoTotal)}</td>
                  <td class="num" style="font-weight:800;color:var(--blue);">${fmtR(r.paidTotal)}</td>
                  ${showGoalCol ? `<td>
                    <div class="dash-bar-inline">
                      <div class="dash-bar-track"><div class="dash-bar-fill${r.goal > 0 && gPct < 30 ? ' dash-bar-fill--warn' : ''}" style="width:${Math.min(100, gPct).toFixed(1)}%;"></div></div>
                      <span style="font-size:12px;font-weight:600;">${r.goal > 0 ? fmtPct(gPct, 0) : '—'}</span>
                    </div>
                  </td>` : ''}
                  <td>
                    <div class="dash-bar-inline">
                      <div class="dash-bar-track"><div class="dash-bar-fill" style="width:${Math.min(100, share).toFixed(1)}%;"></div></div>
                      <span style="font-size:12px;">${fmtPct(share, 0)}</span>
                    </div>
                  </td>
                  <td class="num"><button type="button" class="btn btn-ghost btn-sm" onclick="_toggleTeamDetail('tdetail_${i}')">Ver</button></td>
                </tr>
                <tr id="tdetail_${i}" style="display:none;">
                  <td colspan="${colSpan}" style="padding:14px 18px;background:var(--inset);">${detailCards}</td>
                </tr>
              `;
            }).join('')}
          </tbody>
          <tfoot>
            <tr>
              <td colspan="2">TOTAL GERAL (${tableRows.length})</td>
              ${showLeadsCol ? `<td class="num">${totalLeadsQual} / ${totalLeadsAll} (${fmtPct(leadsQualPct, 0)}) · ${totalLeadsConv} conv.</td><td class="num">${fmtR(totalTrafficSpend)}</td>` : ''}
              <td class="num">${grandPaidCount} / ${grandCount}</td>
              ${showConvRateCol ? `<td>${grandCount > 0 ? fmtPct((grandPaidCount / grandCount) * 100, 0) : '0%'}</td>` : ''}
              <td class="num">${fmtR(grandTotalBruto)}</td>
              <td class="num" style="color:var(--blue);">${fmtR(grandPaidTotal)}</td>
              ${showGoalCol ? `<td>${activeGoal > 0 ? fmtPct(goalPct, 0) + ' da meta' : '—'}</td>` : ''}
              <td colspan="2">${grandPaidTotal > 0 ? '100%' : '0%'}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    ` : '<div class="team-billing-chart-empty" style="min-height:110px;">Nenhum registro encontrado para os filtros selecionados.</div>';
  }

  _syncTeamBillingFilterUI(periodHint ? 'all' : f);
  _wireTeamBillingDatePickers();
  _wireDashThemeObserver();
}

function _wireDashThemeObserver() {
  if (window.__dashThemeObserverWired) return;
  window.__dashThemeObserverWired = true;
  document.addEventListener('click', (ev) => {
    const pop = document.getElementById('dashExportPop');
    const menu = document.getElementById('dashExportMenu');
    if (menu && pop && !pop.contains(ev.target)) {
      menu.classList.remove('open');
    }
  });
  const obs = new MutationObserver(() => {
    const sec = document.getElementById('secDashboard');
    if (sec && sec.classList.contains('active') && _canViewTeamBillingChart()) {
      renderTeamBillingChart().catch(() => {});
    }
  });
  obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
}

/** Detalhe por equipe: texto em caixa alta (padrão da empresa) e cor do status pelo significado. */
function _tbUpper(v) {
  return String(v ?? '').replace(/\s+/g, ' ').trim().toLocaleUpperCase('pt-BR');
}
function _tbStatusKind(status) {
  const s = String(status || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  if (/pago|efetivad|finalizad|concluid/.test(s)) return 'ok';
  if (/cancel|reprov|recusad|negad/.test(s)) return 'bad';
  if (/pend|ag\.|aguard|liberac/.test(s)) return 'warn';
  return 'info';
}

function _syncTeamBillingFilterUI(activeKey) {
  const f = activeKey || _teamBillingFilter || 'month';
  ['day', 'week', 'month', 'year', 'all'].forEach((k) => {
    const btn = document.getElementById('filterBtn' + k.charAt(0).toUpperCase() + k.slice(1));
    if (!btn) return;
    btn.classList.toggle('team-billing-pill--active', f === k);
  });
  if (f !== 'custom') _fillTeamBillingPresetDates(f);
}

function _fillTeamBillingPresetDates(f) {
  const fromEl = document.getElementById('filterDateFrom');
  const toEl = document.getElementById('filterDateTo');
  if (!fromEl || !toEl) return;
  const now = new Date();
  const pad = (d) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };
  if (f === 'day') {
    fromEl.value = pad(now);
    toEl.value = pad(now);
  } else if (f === 'week') {
    fromEl.value = pad(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6));
    toEl.value = pad(now);
  } else if (f === 'month') {
    fromEl.value = pad(new Date(now.getFullYear(), now.getMonth(), 1));
    toEl.value = pad(new Date(now.getFullYear(), now.getMonth() + 1, 0));
  } else if (f === 'year') {
    fromEl.value = pad(new Date(now.getFullYear(), 0, 1));
    toEl.value = pad(new Date(now.getFullYear(), 11, 31));
  } else if (f === 'all') {
    fromEl.value = '';
    toEl.value = '';
  }
}

function _wireTeamBillingDatePickers() {
  const applyCustomRange = () => {
    _teamBillingFilter = 'custom';
    ['day', 'week', 'month', 'year', 'all'].forEach((k) => {
      const btn = document.getElementById('filterBtn' + k.charAt(0).toUpperCase() + k.slice(1));
      if (btn) btn.classList.remove('team-billing-pill--active');
    });
    renderTeamBillingChart();
    if (_hasCompanyWideDashboard() || _isCommercialSupervisor()) {
      renderDashboard({ reuseProposals: true }).catch((e) => console.warn('[dashboard date sync]', e));
    }
  };
  ['filterDateFrom', 'filterDateTo'].forEach((id) => {
    const el = document.getElementById(id);
    if (!el || el.dataset.pickerWired === '1') return;
    el.dataset.pickerWired = '1';
    const openPicker = () => {
      try {
        if (typeof el.showPicker === 'function') {
          el.showPicker();
          return;
        }
      } catch (_) {}
      try { el.focus({ preventScroll: true }); } catch (_) { el.focus(); }
    };
    el.addEventListener('click', openPicker);
    el.addEventListener('focus', openPicker);
    el.addEventListener('change', applyCustomRange);
  });
}

function _toggleTeamDetail(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.style.display = el.style.display === 'none' ? '' : 'none';
  const rowId = id.replace('tdetail_', 'trow_');
  const btn = document.querySelector(`#${rowId} button`);
  if (btn) btn.textContent = el.style.display === 'none' ? 'Ver' : 'Fechar';
}

function setTeamFilter(f) {
  _teamBillingFilter = f;
  if (f !== 'custom') _syncTeamBillingFilterUI(f);
  else {
    ['day', 'week', 'month', 'year', 'all'].forEach((k) => {
      const btn = document.getElementById('filterBtn' + k.charAt(0).toUpperCase() + k.slice(1));
      if (btn) btn.classList.remove('team-billing-pill--active');
    });
  }
  renderTeamBillingChart();
  if (_hasCompanyWideDashboard() || _isCommercialSupervisor()) {
    renderDashboard({ reuseProposals: true }).catch((e) => console.warn('[dashboard filter sync]', e));
  }
}

function setTeamBillingStatus(v) {
  _teamBillingStatusFilter = v || 'total';
  renderTeamBillingChart();
  if (_hasCompanyWideDashboard() || _isCommercialSupervisor()) {
    renderDashboard({ reuseProposals: true }).catch((e) => console.warn('[dashboard status sync]', e));
  }
}
window.setTeamBillingStatus = setTeamBillingStatus;

function setDashDimFilter(dim, val) {
  if (!Object.prototype.hasOwnProperty.call(_dashDimFilters, dim)) return;
  _dashDimFilters[dim] = val || '';
  if (dim === 'supervisor') _dashDimFilters.vendor = '';
  renderTeamBillingChart();
  if (_hasCompanyWideDashboard() || _isCommercialSupervisor()) {
    renderDashboard({ reuseProposals: true }).catch(() => {});
  }
}
window.setDashDimFilter = setDashDimFilter;

function setDashChartMode(mode) {
  _dashChartMode = mode || 'compare';
  renderTeamBillingChart();
}
window.setDashChartMode = setDashChartMode;

function setDashChartGranularity(gran) {
  _dashChartGranularity = gran || 'month';
  renderTeamBillingChart();
}
window.setDashChartGranularity = setDashChartGranularity;

function setDashViewMode(mode) {
  _dashViewMode = mode || 'vendor';
  renderTeamBillingChart();
}
window.setDashViewMode = setDashViewMode;

function setDashTableSearch(q) {
  _dashTableQuery = String(q || '');
  renderTeamBillingChart();
}
window.setDashTableSearch = setDashTableSearch;

function toggleDashExportMenu(ev) {
  if (ev) ev.stopPropagation();
  const m = document.getElementById('dashExportMenu');
  if (m) m.classList.toggle('open');
}
window.toggleDashExportMenu = toggleDashExportMenu;

async function openDashGoalsModal() {
  if (!_canEditDashGoals()) {
    if (typeof showToast === 'function') showToast('Apenas Líder/Supervisor e Gerente/Diretoria podem editar metas.', 'warning');
    return;
  }
  await _loadDashGoals(true);
  if (!_allUsersCache?.length) _allUsersCache = await DB.getAllUsers().catch(() => []);
  const users = _allUsersCache || [];
  const vendorSupMap = _buildVendorSupervisorMap(users);

  let editableVendors = users.filter((u) => {
    if (u.active === false) return false;
    if (_isBillingTeamHead(u)) return false;
    const r = String(u.role || '').toLowerCase();
    return ['employee', 'vendedor', 'backoffice', 'operacional'].includes(r);
  });

  if (_isCommercialSupervisor()) {
    const teamIds = await _getMergedTeamScopeIds();
    const teamSet = new Set(teamIds.map(String));
    editableVendors = editableVendors.filter((u) => teamSet.has(String(u.id)));
  }
  editableVendors.sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'pt-BR'));

  const canCompany = _canEditCompanyDashGoal();
  const pKey = _dashCurrentMonthKey();
  const cgVal = _dashGoalsCache.companyGoal ? Math.round(_dashGoalsCache.companyGoal).toLocaleString('pt-BR') : '';

  const html = `
    <div style="display:flex;flex-direction:column;gap:12px;">
      <div style="font-size:12.5px;color:var(--muted);">Período de referência: <strong>${escapeHtml(pKey)}</strong> (valor em R$ efetivamente pago)</div>
      ${canCompany ? `
        <div class="dash-goals-row" style="background:var(--inset);padding:12px 14px;border-radius:12px;border:1px solid var(--line);">
          <div>
            <div style="font-weight:700;">Meta Geral da Empresa</div>
            <div style="font-size:11.5px;color:var(--muted);">Deixe em branco para somar automaticamente os vendedores</div>
          </div>
          <div class="dash-money-field">
            <span>R$</span>
            <input type="text" id="dashGoalCompanyInput" class="form-control" value="${cgVal}" placeholder="Automática">
          </div>
        </div>
      ` : ''}
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
        <span style="font-size:12px;font-weight:700;color:var(--muted);text-transform:uppercase;">Metas por Vendedor (${editableVendors.length})</span>
        ${editableVendors.length > 1 ? '<button type="button" class="btn btn-ghost btn-sm" onclick="_splitDashGoalsEqual()">Dividir igualmente</button>' : ''}
      </div>
      <div style="max-height:340px;overflow-y:auto;padding-right:4px;" id="dashGoalsVendorList">
        ${editableVendors.length ? editableVendors.map((u) => {
          const cur = _vendorGoalValue(u.id, u.name);
          const supLbl = vendorSupMap.get(String(u.id)) || 'Sem equipe';
          return `
            <div class="dash-goals-row">
              <div>
                <div style="font-weight:700;">${escapeHtml(u.name || u.id)}</div>
                <div style="font-size:11px;color:var(--muted);">${escapeHtml(supLbl)}</div>
              </div>
              <div class="dash-money-field">
                <span>R$</span>
                <input type="text" class="form-control" data-goal-vid="${escapeHtml(String(u.id))}" value="${cur > 0 ? Math.round(cur).toLocaleString('pt-BR') : ''}" placeholder="0">
              </div>
            </div>
          `;
        }).join('') : '<div style="padding:18px;text-align:center;color:var(--muted);">Nenhum vendedor ativo cadastrado na equipe.</div>'}
      </div>
    </div>
  `;
  const footerHtml = `
    <button type="button" class="btn btn-ghost" onclick="closeModal('dashGoalsModal')">Cancelar</button>
    <button type="button" class="btn btn-primary" onclick="saveDashGoalsModal()">Salvar Metas</button>
  `;

  if (typeof showModal === 'function') {
    showModal({
      id: 'dashGoalsModal',
      title: 'Definir Metas Mensais',
      body: html,
      footer: footerHtml,
      maxWidth: '580px',
    });
  }
}
window.openDashGoalsModal = openDashGoalsModal;

window._splitDashGoalsEqual = function() {
  const inputs = [...document.querySelectorAll('#dashGoalsVendorList [data-goal-vid]')];
  if (!inputs.length) return;
  const parseM = (v) => Number(String(v || '').replace(/[^\d]/g, '')) || 0;
  const compEl = document.getElementById('dashGoalCompanyInput');
  const sumCur = inputs.reduce((s, el) => s + parseM(el.value), 0);
  const total = (compEl && parseM(compEl.value) > 0) ? parseM(compEl.value) : sumCur;
  if (total <= 0) {
    if (typeof showToast === 'function') showToast('Informe primeiro a Meta Geral ou valores para dividir.', 'info');
    return;
  }
  const each = Math.round(total / inputs.length / 100) * 100;
  inputs.forEach((el) => { el.value = each.toLocaleString('pt-BR'); });
};

async function saveDashGoalsModal() {
  const parseM = (v) => Number(String(v || '').replace(/[^\d]/g, '')) || 0;
  const vendorGoals = {};
  document.querySelectorAll('#dashGoalsVendorList [data-goal-vid]').forEach((el) => {
    vendorGoals[el.dataset.goalVid] = parseM(el.value);
  });
  const compEl = document.getElementById('dashGoalCompanyInput');
  const pKey = _dashCurrentMonthKey();
  const sess = Auth?.getSession?.() || {};
  const payload = {
    periodKey: pKey,
    role: sess.role || (IS_MASTER ? 'master' : IS_GERENTE ? 'gerente' : IS_SUPERVISOR ? 'supervisor' : ''),
    actorName: sess.name || '',
    vendorGoals,
  };
  if (compEl) {
    const cg = parseM(compEl.value);
    payload.companyGoal = cg > 0 ? cg : null;
  }

  const cfg = (typeof window !== 'undefined' && window.SOUBLU_CONFIG) ? window.SOUBLU_CONFIG : {};
  const apiKey = String(cfg.API_KEY || (typeof API_KEY !== 'undefined' ? API_KEY : '')).trim();
  try {
    const res = await fetch(_dashGoalsApiUrl('save', pKey), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(apiKey ? { 'X-API-Key': apiKey } : {}),
      },
      body: JSON.stringify(payload),
    });
    const j = await res.json().catch(() => null);
    if (!res.ok || !j?.ok) throw new Error(j?.error || `HTTP ${res.status}`);
    _dashGoalsCache = {
      periodKey: pKey,
      companyGoal: j.goals?.companyGoal ? Number(j.goals.companyGoal) : null,
      vendorGoals: j.goals?.vendorGoals || {},
    };
    try { localStorage.setItem('soublu_dash_goals_' + pKey, JSON.stringify(_dashGoalsCache)); } catch (_) {}
    if (typeof closeModal === 'function') closeModal('dashGoalsModal');
    if (typeof showToast === 'function') showToast('Metas salvas com sucesso.', 'success');
    await renderTeamBillingChart();
  } catch (err) {
    if (typeof showToast === 'function') showToast('Erro ao salvar metas: ' + (err.message || err), 'error');
  }
}
window.saveDashGoalsModal = saveDashGoalsModal;

async function openDashLeadsModal(customDate) {
  if (!_canEditDashGoals()) {
    if (typeof showToast === 'function') showToast('Apenas Líder/Supervisor e Gerente/Diretoria podem registrar leads.', 'warning');
    return;
  }
  await _loadDashLeads(true);
  if (!_allUsersCache?.length) _allUsersCache = await DB.getAllUsers().catch(() => []);
  const users = _allUsersCache || [];
  const vendorSupMap = _buildVendorSupervisorMap(users);

  let editableVendors = users.filter((u) => {
    if (u.active === false) return false;
    if (_isBillingTeamHead(u)) return false;
    const r = String(u.role || '').toLowerCase();
    return ['employee', 'vendedor', 'backoffice', 'operacional'].includes(r);
  });

  if (_isCommercialSupervisor()) {
    const teamIds = await _getMergedTeamScopeIds();
    const teamSet = new Set(teamIds.map(String));
    editableVendors = editableVendors.filter((u) => teamSet.has(String(u.id)));
  }
  editableVendors.sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'pt-BR'));

  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const selDate = (typeof customDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(customDate)) ? customDate : todayStr;

  const existingByVid = new Map();
  (_dashLeadsCache || []).forEach((r) => {
    if (r.reportDate === selDate && r.vendorId) {
      existingByVid.set(String(r.vendorId), r);
    }
  });

  const bodyHtml = `
    <div style="display:flex;flex-direction:column;gap:12px;">
      <div style="display:flex;justify-content:space-between;align-items:flex-end;gap:10px;flex-wrap:wrap;background:var(--inset);padding:12px 14px;border-radius:12px;border:1px solid var(--line);">
        <div>
          <label style="display:block;font-size:10.5px;font-weight:800;letter-spacing:0.05em;text-transform:uppercase;color:var(--muted);margin-bottom:4px;">Data de Referência</label>
          <input type="date" id="dashLeadsDateInput" class="form-control" style="max-width:170px;" value="${escapeHtml(selDate)}" onchange="openDashLeadsModal(this.value)">
        </div>
        <button type="button" class="btn btn-ghost btn-sm" onclick="_fillDashLeadsFromDayProposals()">Puxar convertidos das propostas do dia</button>
      </div>
      <div class="dash-leads-head">
        <span>Vendedor(a) / Equipe</span>
        <span style="text-align:center;">Total Leads</span>
        <span style="text-align:center;">Qualificados</span>
        <span style="text-align:center;">Convertidos</span>
        <span style="text-align:right;">Tráfego (R$)</span>
      </div>
      <div style="max-height:340px;overflow-y:auto;padding-right:4px;" id="dashLeadsVendorList">
        ${editableVendors.length ? editableVendors.map((u) => {
          const ex = existingByVid.get(String(u.id));
          const supLbl = vendorSupMap.get(String(u.id)) || 'Sem equipe';
          const spendStr = ex && Number(ex.trafficSpend || 0) > 0
            ? Number(ex.trafficSpend).toFixed(2).replace('.', ',')
            : '';
          return `
            <div class="dash-leads-row" data-lead-vid="${escapeHtml(String(u.id))}" data-lead-vname="${escapeHtml(String(u.name || u.id))}">
              <div>
                <div style="font-weight:700;">${escapeHtml(u.name || u.id)}</div>
                <div style="font-size:11px;color:var(--muted);">${escapeHtml(supLbl)}</div>
              </div>
              <input type="number" min="0" step="1" class="form-control" data-lead-field="total" value="${ex && ex.totalLeads > 0 ? ex.totalLeads : ''}" placeholder="0">
              <input type="number" min="0" step="1" class="form-control" data-lead-field="qual" value="${ex && ex.qualified > 0 ? ex.qualified : ''}" placeholder="0">
              <input type="number" min="0" step="1" class="form-control" data-lead-field="conv" value="${ex && ex.converted > 0 ? ex.converted : ''}" placeholder="0">
              <input type="text" inputmode="decimal" class="form-control" data-lead-field="spend" value="${escapeHtml(spendStr)}" placeholder="0,00">
            </div>
          `;
        }).join('') : '<div style="padding:18px;text-align:center;color:var(--muted);">Nenhum vendedor ativo cadastrado na equipe.</div>'}
      </div>
    </div>
  `;
  const footerHtml = `
    <button type="button" class="btn btn-ghost" onclick="closeModal('dashLeadsModal')">Cancelar</button>
    <button type="button" class="btn btn-primary" onclick="saveDashLeadsModal()">Salvar Leads e Tráfego</button>
  `;

  if (typeof showModal === 'function') {
    showModal({
      id: 'dashLeadsModal',
      title: 'Registrar Leads, Qualificação e Tráfego',
      body: bodyHtml,
      footer: footerHtml,
      maxWidth: '780px',
    });
  }
}
window.openDashLeadsModal = openDashLeadsModal;

window._fillDashLeadsFromDayProposals = function() {
  const dtVal = document.getElementById('dashLeadsDateInput')?.value || '';
  if (!dtVal) return;
  const users = _allUsersCache || [];
  const usersByName = _buildUsersByVendorName(users);
  const countByVid = new Map();
  (_allProposalsCache || []).forEach((p) => {
    if (_proposalIsCancelled(p)) return;
    const raw = String(p.createdAt || p.created_at || '').slice(0, 10);
    if (raw !== dtVal) return;
    const vid = _resolveProposalVendorId(p, usersByName);
    if (!vid) return;
    countByVid.set(String(vid), (countByVid.get(String(vid)) || 0) + 1);
  });
  let filled = 0;
  document.querySelectorAll('#dashLeadsVendorList [data-lead-vid]').forEach((row) => {
    const vid = row.dataset.leadVid;
    const c = countByVid.get(String(vid)) || 0;
    const convIn = row.querySelector('[data-lead-field="conv"]');
    if (convIn && c > 0) {
      convIn.value = String(c);
      filled += 1;
    }
  });
  if (typeof showToast === 'function') {
    showToast(filled > 0 ? `Convertidos preenchidos para ${filled} vendedor(es) a partir das propostas do dia.` : 'Nenhuma proposta cadastrada nesta data.', 'info');
  }
};

async function saveDashLeadsModal() {
  const reportDate = document.getElementById('dashLeadsDateInput')?.value || '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(reportDate)) {
    if (typeof showToast === 'function') showToast('Informe uma data válida.', 'warning');
    return;
  }
  const parseMoneyBr = (v) => {
    const clean = String(v || '').replace(/[^\d,.-]/g, '').replace(/\.(?=\d{3}(?:[,.]|$))/g, '').replace(',', '.');
    const n = parseFloat(clean);
    return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0;
  };
  const entries = [];
  document.querySelectorAll('#dashLeadsVendorList [data-lead-vid]').forEach((row) => {
    const tot = Math.max(0, parseInt(row.querySelector('[data-lead-field="total"]')?.value || '0', 10) || 0);
    const qual = Math.max(0, parseInt(row.querySelector('[data-lead-field="qual"]')?.value || '0', 10) || 0);
    const conv = Math.max(0, parseInt(row.querySelector('[data-lead-field="conv"]')?.value || '0', 10) || 0);
    const spend = parseMoneyBr(row.querySelector('[data-lead-field="spend"]')?.value || '');
    entries.push({
      vendorId: row.dataset.leadVid,
      vendorName: row.dataset.leadVname || '',
      totalLeads: Math.max(tot, qual),
      qualified: qual,
      converted: conv,
      trafficSpend: spend,
    });
  });

  const sess = Auth?.getSession?.() || {};
  const payload = {
    reportDate,
    role: sess.role || (IS_MASTER ? 'master' : IS_GERENTE ? 'gerente' : IS_SUPERVISOR ? 'supervisor' : ''),
    actorName: sess.name || '',
    entries,
  };

  const cfg = (typeof window !== 'undefined' && window.SOUBLU_CONFIG) ? window.SOUBLU_CONFIG : {};
  const apiKey = String(cfg.API_KEY || (typeof API_KEY !== 'undefined' ? API_KEY : '')).trim();
  try {
    const res = await fetch(_dashLeadsApiUrl('save'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(apiKey ? { 'X-API-Key': apiKey } : {}),
      },
      body: JSON.stringify(payload),
    });
    const j = await res.json().catch(() => null);
    if (!res.ok || !j?.ok) throw new Error(j?.error || `HTTP ${res.status}`);
    _dashLeadsCache = Array.isArray(j.rows) ? j.rows : [];
    if (typeof closeModal === 'function') closeModal('dashLeadsModal');
    if (typeof showToast === 'function') showToast('Leads salvos com sucesso.', 'success');
    await renderTeamBillingChart();
  } catch (err) {
    if (typeof showToast === 'function') showToast('Erro ao salvar leads: ' + (err.message || err), 'error');
  }
}
window.saveDashLeadsModal = saveDashLeadsModal;

function _downloadDashFile(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 400);
}

function exportDashboardData(kind) {
  const menu = document.getElementById('dashExportMenu');
  if (menu) menu.classList.remove('open');
  if (kind === 'print') {
    window.print();
    return;
  }
  const snap = _lastDashExportSnapshot;
  if (!snap) {
    if (typeof showToast === 'function') showToast('Aguarde o carregamento do painel para exportar.', 'info');
    return;
  }
  const stamp = new Date().toISOString().slice(0, 10);
  const csvEsc = (v) => {
    const s = String(v ?? '');
    return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const numPt = (v) => Number(v || 0).toFixed(2).replace('.', ',');

  if (kind === 'contracts') {
    const header = ['Protocolo/ID', 'Data', 'Cliente', 'CPF', 'Vendedor', 'Supervisor', 'Convenio/Orgao', 'Produto', 'Status', 'Producao_Bruta', 'Valor_Pago'];
    const lines = [header.join(';')];
    (snap.inRange || []).forEach((p) => {
      const d = typeof DB.proposalBillingDate === 'function' ? DB.proposalBillingDate(p, _teamBillingStatusFilter) : new Date(p.createdAt || p.created_at || 0);
      const dStr = !Number.isNaN(d.getTime()) ? d.toLocaleDateString('pt-BR') : '';
      lines.push([
        csvEsc(p.numero || p.protocolo || p.id),
        csvEsc(dStr),
        csvEsc(p.clientName || p.client_name || ''),
        csvEsc(p.clientCpf || p.client_cpf || ''),
        csvEsc(_proposalVendorLabel(p, snap.usersById, snap.usersByVendorName)),
        csvEsc(_proposalSupervisorLabel(p, snap.usersByVendorName, snap.vendorSupMap)),
        csvEsc(_proposalConvenioLabel(p)),
        csvEsc(_proposalProductLabel(p)),
        csvEsc(p.statusOp || p.status || ''),
        numPt(_teamBillingBrutoAmt(p)),
        numPt(_proposalPaidFinalAmt(p)),
      ].join(';'));
    });
    _downloadDashFile(`contratos_soublu_${stamp}.csv`, '\ufeff' + lines.join('\r\n'), 'text/csv;charset=utf-8');
    if (typeof showToast === 'function') showToast('CSV de contratos exportado.', 'success');
    return;
  }

  if (kind === 'csv') {
    const header = ['Posicao', snap.colTitle, 'Detalhe', 'Total_Leads', 'Leads_Qualificados', 'Leads_Convertidos', 'Gasto_Trafego_RS', 'Contratos_Pagos', 'Total_Contratos', 'Producao_Bruta', 'Valor_Pago', 'Meta'];
    const lines = [header.join(';')];
    (snap.tableRows || []).forEach((r, idx) => {
      lines.push([
        idx + 1,
        csvEsc(r.title),
        csvEsc(r.sub || ''),
        Number(r.leadsTotal || 0),
        Number(r.leadsQual || 0),
        Number(r.leadsConv || 0),
        numPt(r.trafficSpend || 0),
        r.paidCount,
        r.count,
        numPt(r.brutoTotal),
        numPt(r.paidTotal),
        numPt(r.goal || 0),
      ].join(';'));
    });
    _downloadDashFile(`dashboard_${snap.viewMode}_${stamp}.csv`, '\ufeff' + lines.join('\r\n'), 'text/csv;charset=utf-8');
    if (typeof showToast === 'function') showToast('Tabela atual exportada em CSV.', 'success');
    return;
  }

  if (kind === 'xls') {
    const xmlEsc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const rankingRowsXml = (snap.tableRows || []).map((r, idx) => `
      <Row>
        <Cell><Data ss:Type="Number">${idx + 1}</Data></Cell>
        <Cell><Data ss:Type="String">${xmlEsc(r.title)}</Data></Cell>
        <Cell><Data ss:Type="String">${xmlEsc(r.sub || '')}</Data></Cell>
        <Cell><Data ss:Type="Number">${Number(r.leadsTotal || 0)}</Data></Cell>
        <Cell><Data ss:Type="Number">${Number(r.leadsQual || 0)}</Data></Cell>
        <Cell><Data ss:Type="Number">${Number(r.leadsConv || 0)}</Data></Cell>
        <Cell ss:StyleID="brl"><Data ss:Type="Number">${Number(r.trafficSpend || 0).toFixed(2)}</Data></Cell>
        <Cell><Data ss:Type="Number">${r.paidCount}</Data></Cell>
        <Cell><Data ss:Type="Number">${r.count}</Data></Cell>
        <Cell ss:StyleID="brl"><Data ss:Type="Number">${Number(r.brutoTotal || 0).toFixed(2)}</Data></Cell>
        <Cell ss:StyleID="brl"><Data ss:Type="Number">${Number(r.paidTotal || 0).toFixed(2)}</Data></Cell>
        <Cell ss:StyleID="brl"><Data ss:Type="Number">${Number(r.goal || 0).toFixed(2)}</Data></Cell>
      </Row>`).join('');
    const contractRowsXml = (snap.inRange || []).map((p) => {
      const d = typeof DB.proposalBillingDate === 'function' ? DB.proposalBillingDate(p, _teamBillingStatusFilter) : new Date(p.createdAt || p.created_at || 0);
      const dStr = !Number.isNaN(d.getTime()) ? d.toLocaleDateString('pt-BR') : '';
      return `
      <Row>
        <Cell><Data ss:Type="String">${xmlEsc(p.numero || p.protocolo || p.id)}</Data></Cell>
        <Cell><Data ss:Type="String">${xmlEsc(dStr)}</Data></Cell>
        <Cell><Data ss:Type="String">${xmlEsc(p.clientName || p.client_name || '')}</Data></Cell>
        <Cell><Data ss:Type="String">${xmlEsc(_proposalVendorLabel(p, snap.usersById, snap.usersByVendorName))}</Data></Cell>
        <Cell><Data ss:Type="String">${xmlEsc(_proposalSupervisorLabel(p, snap.usersByVendorName, snap.vendorSupMap))}</Data></Cell>
        <Cell><Data ss:Type="String">${xmlEsc(_proposalConvenioLabel(p))}</Data></Cell>
        <Cell><Data ss:Type="String">${xmlEsc(_proposalProductLabel(p))}</Data></Cell>
        <Cell><Data ss:Type="String">${xmlEsc(p.statusOp || p.status || '')}</Data></Cell>
        <Cell ss:StyleID="brl"><Data ss:Type="Number">${Number(_teamBillingBrutoAmt(p) || 0).toFixed(2)}</Data></Cell>
        <Cell ss:StyleID="brl"><Data ss:Type="Number">${Number(_proposalPaidFinalAmt(p) || 0).toFixed(2)}</Data></Cell>
      </Row>`;
    }).join('');

    const xml = `<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?>
      <Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
        <Styles>
          <Style ss:ID="hdr"><Font ss:Bold="1" ss:Color="#FFFFFF"/><Interior ss:Color="#1D56C2" ss:Pattern="Solid"/></Style>
          <Style ss:ID="brl"><NumberFormat ss:Format="&quot;R$&quot; #,##0.00"/></Style>
        </Styles>
        <Worksheet ss:Name="Resumo">
          <Table>
            <Row><Cell ss:StyleID="hdr"><Data ss:Type="String">Indicador</Data></Cell><Cell ss:StyleID="hdr"><Data ss:Type="String">Valor</Data></Cell></Row>
            <Row><Cell><Data ss:Type="String">Contratos Pagos (R$)</Data></Cell><Cell ss:StyleID="brl"><Data ss:Type="Number">${Number(snap.grandPaidTotal || 0).toFixed(2)}</Data></Cell></Row>
            <Row><Cell><Data ss:Type="String">Producao Total (R$)</Data></Cell><Cell ss:StyleID="brl"><Data ss:Type="Number">${Number(snap.grandTotalBruto || 0).toFixed(2)}</Data></Cell></Row>
            <Row><Cell><Data ss:Type="String">Quantidade de Contratos Pagos</Data></Cell><Cell><Data ss:Type="Number">${snap.grandPaidCount}</Data></Cell></Row>
            <Row><Cell><Data ss:Type="String">Quantidade Total de Contratos</Data></Cell><Cell><Data ss:Type="Number">${snap.grandCount}</Data></Cell></Row>
            <Row><Cell><Data ss:Type="String">Total de Leads</Data></Cell><Cell><Data ss:Type="Number">${Number(snap.totalLeadsAll || 0)}</Data></Cell></Row>
            <Row><Cell><Data ss:Type="String">Leads Qualificados (Atendidos)</Data></Cell><Cell><Data ss:Type="Number">${Number(snap.totalLeadsQual || 0)}</Data></Cell></Row>
            <Row><Cell><Data ss:Type="String">Leads Convertidos</Data></Cell><Cell><Data ss:Type="Number">${Number(snap.totalLeadsConv || 0)}</Data></Cell></Row>
            <Row><Cell><Data ss:Type="String">Gasto em Trafego (R$)</Data></Cell><Cell ss:StyleID="brl"><Data ss:Type="Number">${Number(snap.totalTrafficSpend || 0).toFixed(2)}</Data></Cell></Row>
            <Row><Cell><Data ss:Type="String">Meta Ativa (R$)</Data></Cell><Cell ss:StyleID="brl"><Data ss:Type="Number">${Number(snap.activeGoal || 0).toFixed(2)}</Data></Cell></Row>
          </Table>
        </Worksheet>
        <Worksheet ss:Name="Ranking">
          <Table>
            <Row>
              <Cell ss:StyleID="hdr"><Data ss:Type="String">Posicao</Data></Cell>
              <Cell ss:StyleID="hdr"><Data ss:Type="String">${xmlEsc(snap.colTitle)}</Data></Cell>
              <Cell ss:StyleID="hdr"><Data ss:Type="String">Detalhe</Data></Cell>
              <Cell ss:StyleID="hdr"><Data ss:Type="String">Total Leads</Data></Cell>
              <Cell ss:StyleID="hdr"><Data ss:Type="String">Leads Qualificados</Data></Cell>
              <Cell ss:StyleID="hdr"><Data ss:Type="String">Leads Convertidos</Data></Cell>
              <Cell ss:StyleID="hdr"><Data ss:Type="String">Gasto Trafego (R$)</Data></Cell>
              <Cell ss:StyleID="hdr"><Data ss:Type="String">Contratos Pagos</Data></Cell>
              <Cell ss:StyleID="hdr"><Data ss:Type="String">Total Contratos</Data></Cell>
              <Cell ss:StyleID="hdr"><Data ss:Type="String">Producao Bruta</Data></Cell>
              <Cell ss:StyleID="hdr"><Data ss:Type="String">Valor Pago</Data></Cell>
              <Cell ss:StyleID="hdr"><Data ss:Type="String">Meta</Data></Cell>
            </Row>
            ${rankingRowsXml}
          </Table>
        </Worksheet>
        <Worksheet ss:Name="Contratos">
          <Table>
            <Row>
              <Cell ss:StyleID="hdr"><Data ss:Type="String">Protocolo</Data></Cell>
              <Cell ss:StyleID="hdr"><Data ss:Type="String">Data</Data></Cell>
              <Cell ss:StyleID="hdr"><Data ss:Type="String">Cliente</Data></Cell>
              <Cell ss:StyleID="hdr"><Data ss:Type="String">Vendedor</Data></Cell>
              <Cell ss:StyleID="hdr"><Data ss:Type="String">Supervisor</Data></Cell>
              <Cell ss:StyleID="hdr"><Data ss:Type="String">Convenio</Data></Cell>
              <Cell ss:StyleID="hdr"><Data ss:Type="String">Produto</Data></Cell>
              <Cell ss:StyleID="hdr"><Data ss:Type="String">Status</Data></Cell>
              <Cell ss:StyleID="hdr"><Data ss:Type="String">Producao Bruta</Data></Cell>
              <Cell ss:StyleID="hdr"><Data ss:Type="String">Valor Pago</Data></Cell>
            </Row>
            ${contractRowsXml}
          </Table>
        </Worksheet>
      </Workbook>`;
    _downloadDashFile(`relatorio_dashboard_soublu_${stamp}.xls`, xml, 'application/vnd.ms-excel');
    if (typeof showToast === 'function') showToast('Relatório Excel exportado.', 'success');
  }
}
window.exportDashboardData = exportDashboardData;

/* ══════════════════════════════════════════════
   PAINEL MASTER
   Master cria: supervisores, financeiro, funcionários
   Cada supervisor gerencia sua equipe (admin_id)
══════════════════════════════════════════════ */
async function renderMasterPanel() {
  if (!IS_MASTER && !IS_FUNDA && !IS_GERENTE && !IS_FINANCIAL && !IS_RH && !IS_DESENVOLVEDOR && !IS_DIRETORIA) return;
  const [allUsersRaw, allOrders, allWds] = await Promise.all([
    DB.getAllUsers(true).catch(() => []),
    DB.getOrders().catch(() => []),
    DB.getWithdrawals().catch(() => []),
  ]);
  /* Inativos/removidos ficam fora da lista principal (Excluir some da tela). */
  const allUsers = (allUsersRaw || []).filter((u) => _masterUserIsActive(u));

  const supervisors    = allUsers.filter(u => u.role === 'supervisor');
  const desenvolvedores = allUsers.filter(u => u.role === 'desenvolvedor');
  const financeiros    = allUsers.filter(u => ['financial','financeiro'].includes(u.role));
  const gerentes       = allUsers.filter(u => u.role === 'gerente');
  const rhUsers        = allUsers.filter(u => u.role === 'rh');
  const supBackoffices = allUsers.filter(u => u.role === 'sup_backoffice');
  const backoffices    = allUsers.filter(u => u.role === 'backoffice');
  const employees      = allUsers.filter((u) => ['employee', 'vendedor'].includes(u.role)
    && (typeof isSouBluInternalUser !== 'function' || isSouBluInternalUser(u)));
  const box = document.getElementById('masterContent');
  if (!box) return;

  const roleLabels = {
    fundador:       { label:' Fundador',        cls:'badge-accent'   },
    desenvolvedor:  { label:' Dev / TI',        cls:'badge-primary' },
    master:         { label:' Master',          cls:'badge-accent'   },
    supervisor:     { label:' Supervisor',      cls:'badge-info'     },
    financial:      { label:' Financeiro',      cls:'badge-success'  },
    financeiro:     { label:' Financeiro',      cls:'badge-success'  },
    rh:             { label:' RH',              cls:'badge-warning'  },
    gerente:        { label:' Gerente',          cls:'badge-accent'   },
    sup_backoffice: { label:' Sup. Backoffice', cls:'badge-info'     },
    backoffice:     { label:' Backoffice',      cls:'badge-muted'    },
    vendedor:       { label:' Vendedor',        cls:'badge-primary'  },
    employee:       { label:' Funcionário',     cls:'badge-muted'    },
  };

  const allEmpLike = allUsers.filter((u) => ['employee', 'vendedor', 'backoffice', 'sup_backoffice', 'fundador'].includes(u.role)
    && (typeof isSouBluInternalUser !== 'function' || isSouBluInternalUser(u)));
  const totalPts = (typeof filterSouBluInternalUsers === 'function' ? filterSouBluInternalUsers(allUsers) : allUsers)
    .filter((u) => _masterUserIsActive(u))
    .reduce((s, e) => s + userPts(e), 0);
  const wdPendTotal = allWds.filter(w=>['solicitado','aprovado_master','aprovado_financeiro'].includes(w.status)).length;

  let html = '';

  html += `<div class="stat-grid" style="margin-bottom:var(--space-lg);">${[
    statCardHtml({ icon: 'users', color: 'blue', label: 'Supervisores', value: supervisors.length }),
    statCardHtml({ icon: 'balance', color: 'green', label: 'Total Pontos', value: totalPts.toLocaleString('pt-BR'), valueStyle: 'font-size:18px;' }),
    statCardHtml({ icon: 'users', color: 'yellow', label: 'Funcionários', value: allEmpLike.filter((e) => _masterUserIsActive(e)).length }),
    statCardHtml({ icon: 'withdrawals', color: 'orange', label: 'Saques Pend.', value: wdPendTotal }),
  ].join('')}</div>`;

  // ── Gerentes, TI, Financeiro, RH (lista compacta ou card único) ──
  html += _renderMasterUserSection('GERENTES', gerentes, allOrders, allWds, roleLabels);
  html += _renderMasterUserSection('DESENVOLVIMENTO / TI', desenvolvedores, allOrders, allWds, roleLabels);
  html += _renderMasterUserSection('FINANCEIRO', financeiros, allOrders, allWds, roleLabels);
  html += _renderMasterUserSection('RH', rhUsers, allOrders, allWds, roleLabels);

  // ── Sup. Backoffice ──
  if (supBackoffices.length) {
    html += `<h3 style="font-family:var(--font-display);font-weight:800;font-size:15px;margin:20px 0 12px;color:var(--color-text-muted);"> SUP. BACKOFFICE</h3>`;
    html += supBackoffices.map(s => {
      const team = backoffices.filter(b => b.admin_id === s.id);
      return _renderUserCard(s, team, allOrders, allWds, roleLabels);
    }).join('');
  }

  // ── Backoffice sem sup ──
  const backSemSup = backoffices.filter(b => !b.admin_id || !supBackoffices.some(s => s.id === b.admin_id));
  if (backSemSup.length) {
    html += `<h3 style="font-family:var(--font-display);font-weight:800;font-size:15px;margin:20px 0 12px;color:var(--color-text-muted);"> BACKOFFICE (sem sup.)</h3>`;
    html += `<div class="card card-padded" style="margin-bottom:var(--space-lg);"><div style="display:flex;flex-wrap:wrap;gap:8px;">
        ${backSemSup.map(e=>`
          <div style="display:flex;align-items:center;gap:8px;padding:8px 12px;background:var(--color-surface-2);border-radius:var(--radius-md);">
            ${avatarHtml(e.name,'avatar-sm',e.photo_url||'')}
            <div style="flex:1;min-width:0;"><div style="font-weight:700;font-size:13px;">${e.name}</div><div style="font-size:11px;color:var(--color-text-muted);">${e.department} ·  ${(e.points||e.balance||0).toLocaleString('pt-BR')}</div></div><button class="btn btn-primary btn-sm" onclick="quickAddPoints('${e.id}','${e.name.replace(/'/g,"\\'")}')">Pontos</button><button class="btn btn-ghost btn-sm" onclick="masterEditUser('${e.id}')">Editar</button><button class="btn btn-ghost btn-sm" style="color:var(--color-danger);" onclick="masterDeleteUser('${e.id}','${e.name.replace(/'/g,"\\'")}')" title="Excluir">Excluir</button></div>`).join('')}
      </div></div>`;
  }

  // ── Equipes por supervisor ──
  html += `<h3 style="font-family:var(--font-display);font-weight:800;font-size:15px;margin:20px 0 12px;color:var(--color-text-muted);"> EQUIPES POR SUPERVISOR</h3>`;

  if (!supervisors.length) {
    html += `<div class="card card-padded" style="text-align:center;padding:32px;color:var(--color-text-muted);">
      Nenhum supervisor cadastrado ainda.<br><button class="btn btn-primary btn-sm" style="margin-top:12px;" onclick="openCreateUserModal()"> Criar primeiro supervisor</button></div>`;
  } else {
    html += supervisors.map(sup => {
      const team = employees.filter(e => e.admin_id === sup.id);
      return _renderUserCard(sup, team, allOrders, allWds, roleLabels);
    }).join('');
  }

  // ── Funcionários sem supervisor ──
  const semSup = employees.filter(e => !e.admin_id || !supervisors.some(s => s.id === e.admin_id));
  if (semSup.length) {
    html += `<h3 style="font-family:var(--font-display);font-weight:800;font-size:15px;margin:20px 0 12px;color:var(--color-text-muted);"> SEM SUPERVISOR ATRIBUÍDO</h3>`;
    html += `<div class="card card-padded" style="margin-bottom:var(--space-lg);"><div style="display:flex;flex-wrap:wrap;gap:8px;">
        ${semSup.map(e=>`
          <div style="display:flex;align-items:center;gap:8px;padding:8px 12px;background:var(--color-surface-2);border-radius:var(--radius-md);">
            ${avatarHtml(e.name,'avatar-sm',e.photo_url||'')}
            <div style="flex:1;min-width:0;"><div style="font-weight:700;font-size:13px;">${e.name}</div><div style="font-size:11px;color:var(--color-text-muted);">${e.department} ·  ${(e.points||e.balance||0).toLocaleString('pt-BR')}</div></div><button class="btn btn-primary btn-sm" onclick="quickAddPoints('${e.id}','${e.name.replace(/'/g,"\\'")}')">Pontos</button><button class="btn btn-ghost btn-sm" onclick="masterEditUser('${e.id}')">Editar</button><button class="btn btn-ghost btn-sm" style="color:var(--color-danger);" onclick="masterDeleteUser('${e.id}','${e.name.replace(/'/g,"\\'")}')" title="Excluir">Excluir</button></div>`).join('')}
      </div></div>`;
  }

  box.innerHTML = html;
  _bindMasterPanelActions();
}

/* ══════════════════════════════════════════════
   PARCEIROS (Master / Fundador)
══════════════════════════════════════════════ */
function _formatCnpj(v) {
  const d = String(v || '').replace(/\D/g, '').slice(0, 14);
  if (d.length <= 2) return d;
  if (d.length <= 5) return `${d.slice(0, 2)}.${d.slice(2)}`;
  if (d.length <= 8) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5)}`;
  if (d.length <= 12) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8)}`;
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
}

const _PARTNER_DOC_DEFS = [
  { key: 'termo_login', required: false },
  { key: 'contrato_social', required: false },
  { key: 'termo_compliance', required: false },
  { key: 'rg_representante', required: false },
  { key: 'termo_confissao_divida', required: false },
  { key: 'contrato_prestacao_servicos', required: false },
];
const _PARTNER_DOC_KEYS = _PARTNER_DOC_DEFS.map((d) => d.key);
const _PARTNER_DOC_REQUIRED = _PARTNER_DOC_DEFS.filter((d) => d.required).map((d) => d.key);

/** meta.attachments pode vir como [] do PHP (json_decode de {}); normaliza para objeto. */
function _partnerAttachmentsMap(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  return { ...raw };
}

function _partnerDocDefaultLabel(key) {
  const def = _PARTNER_DOC_DEFS.find((d) => d.key === key);
  return def && !def.required
    ? '<span style="color:#999;">Opcional</span>'
    : '<span style="color:#999;">Obrigatório</span>';
}
let _partnerCnpjWired = false;
let _partnerCnpjOnOpen = '';
let _partnerAttachments = {};

function _setPartnerCnpjStatus(msg, tone) {
  const el = document.getElementById('partnerCnpjStatus');
  if (!el) return;
  el.textContent = msg || '';
  el.style.color = tone === 'success' ? 'var(--color-success)'
    : tone === 'warning' ? 'var(--color-warning)' : 'var(--color-text-muted)';
}

function _partnerSetVal(id, val) {
  const el = document.getElementById(id);
  if (!el) return false;
  if ('value' in el) el.value = val;
  else el.textContent = val;
  return true;
}

function _applyFonteDataToPartnerForm(partner, onlyEmpty) {
  if (!partner) return;
  const map = {
    partnerCnpj: partner.cnpj,
    partnerRazao: partner.razao_social,
    partnerRepresentante: partner.representante_legal,
    partnerCpfRepresentante: partner.cpf_representante,
    partnerEndereco: partner.endereco,
    partnerContato: partner.contato,
    partnerEmail: partner.email,
  };
  Object.keys(map).forEach((id) => {
    const fld = document.getElementById(id);
    let val = map[id];
    if (!fld || val == null || String(val).trim() === '') return;
    if (id === 'partnerRepresentante') {
      const cont = document.getElementById('partnerContato')?.value?.trim();
      if (cont && String(val).trim().toLowerCase() === cont.toLowerCase()) return;
    }
    if (onlyEmpty && String(fld.value || '').trim() !== '') return;
    if (id === 'partnerCnpj') fld.value = _formatCnpj(val);
    else if (id === 'partnerCpfRepresentante') fld.value = _formatCpf(String(val).replace(/\D/g, ''));
    else fld.value = val;
  });
}

async function _onPartnerCnpjLookup(opts) {
  const silent = !!(opts && opts.silent);
  const el = document.getElementById('partnerCnpj');
  if (!el) return;
  if (typeof FonteData === 'undefined' && typeof ensureScript === 'function') {
    try { await ensureScript('../js/fontedata.js'); } catch (_) { /* noop */ }
  }
  if (typeof FonteData === 'undefined') return;
  if (typeof FonteData.lookupCnpj !== 'function') {
    _setPartnerCnpjStatus('Consulta CNPJ indisponível — recarregue a página (Ctrl+F5).', 'warning');
    return;
  }
  const cnpj = el.value.replace(/\D/g, '');
  if (cnpj.length !== 14) return;
  const recordId = document.getElementById('partnerRecordId')?.value || '';
  const onlyEmpty = !!recordId;
  const forceOnline = !!(opts && opts.forceOnline);
  const repEmptyNow = !String(document.getElementById('partnerRepresentante')?.value || '').trim();
  const cpfEmptyNow = !String(document.getElementById('partnerCpfRepresentante')?.value || '').replace(/\D/g, '').trim();
  if (onlyEmpty && !forceOnline && cnpj === _partnerCnpjOnOpen && !repEmptyNow && !cpfEmptyNow) {
    _setPartnerCnpjStatus('', '');
    return;
  }
  try {
    const all = await DB.getPartners().catch(() => []);
    const found = (all || []).find(p => String(p.cnpj || '').replace(/\D/g, '') === cnpj);
    if (found && !(recordId && found.id === recordId)) {
      _applyFonteDataToPartnerForm({
        cnpj,
        razao_social: found.razao_social,
        representante_legal: found.meta?.representante_legal,
        cpf_representante: found.meta?.cpf_representante,
        endereco: found.endereco,
        contato: found.contato,
        email: found.email,
      }, onlyEmpty);
      if (found.meta) _fillPartnerMetaForm(found.meta);
      _setPartnerCnpjStatus('CNPJ já cadastrado — dados carregados do sistema.', 'warning');
      return;
    }
    if (found && recordId && found.id === recordId) {
      const hasRep = String(found.meta?.representante_legal || document.getElementById('partnerRepresentante')?.value || '').trim();
      const hasRazao = String(found.razao_social || document.getElementById('partnerRazao')?.value || '').trim();
      if (hasRep && hasRazao) {
        _setPartnerCnpjStatus('', '');
        return;
      }
    }
  } catch (_) { /* segue */ }
  try {
    if (typeof DB.getCnpjFonteCache === 'function') {
      const cached = await DB.getCnpjFonteCache(cnpj);
      if (cached) {
        _applyFonteDataToPartnerForm(cached, onlyEmpty);
        _setPartnerCnpjStatus('Dados do CNPJ carregados do cadastro salvo (sem nova consulta).', 'success');
        return;
      }
    }
  } catch (_) { /* segue FonteData */ }
  const cnpjChanged = cnpj !== _partnerCnpjOnOpen;
  _setPartnerCnpjStatus(cnpjChanged ? 'Consultando CNPJ na FonteData…' : 'Buscando dados do CNPJ…', 'muted');
  const res = typeof FonteData.lookupCnpjPartner === 'function'
    ? await FonteData.lookupCnpjPartner(cnpj, { refresh: cnpjChanged })
    : await FonteData.lookupCnpj(cnpj);
  if (!res.ok) {
    const errMsg = res.error || 'Não foi possível consultar o CNPJ na Receita Federal.';
    const razaoJa = document.getElementById('partnerRazao')?.value?.trim();
    const repEmpty = !String(document.getElementById('partnerRepresentante')?.value || '').trim();
    if (onlyEmpty && razaoJa) {
      if (silent) {
        if (repEmpty) {
          const deployHint = /cpf inválido|trata como cpf|fontedata\.php/i.test(errMsg)
            ? 'Envie api/fontedata.php atualizado ao servidor (FTP) para buscar o sócio online.'
            : `Consulta online indisponível (${errMsg}). Preencha o representante legal manualmente.`;
          _setPartnerCnpjStatus(deployHint, 'muted');
        } else {
          _setPartnerCnpjStatus('', '');
        }
        return;
      }
      if (/não encontrad|not found|404/i.test(errMsg)) {
        _setPartnerCnpjStatus(
          repEmpty
            ? 'Dados do cadastro mantidos. Consulta online não retornou sócio — preencha o representante legal manualmente.'
            : 'Dados do cadastro mantidos.',
          'muted',
        );
        return;
      }
      const repNote = repEmpty
        ? ' Preencha o representante legal (sócio na Receita), não o contato da empresa.'
        : '';
      _setPartnerCnpjStatus(errMsg + repNote, 'warning');
      return;
    }
    _setPartnerCnpjStatus(errMsg, 'warning');
    return;
  }
  _applyFonteDataToPartnerForm(res.partner, onlyEmpty);
  const repOk = String(document.getElementById('partnerRepresentante')?.value || '').trim();
  const cpfOk = String(document.getElementById('partnerCpfRepresentante')?.value || '').replace(/\D/g, '').length === 11;
  if (!repOk) {
    _setPartnerCnpjStatus(
      'CNPJ da empresa confirmado. Representante legal não veio na consulta básica — preencha o sócio/administrador (não use o contato).',
      'success',
    );
  } else if (!cpfOk) {
    _setPartnerCnpjStatus(
      'Representante preenchido. A consulta básica (R$ 0,16) não traz CPF — preencha manualmente ou use «Buscar CPF na Receita» (≈ R$ 4,20).',
      'success',
    );
  } else if (res.cached) {
    _setPartnerCnpjStatus('Dados do CNPJ carregados do cache (sem custo FonteData). Revise antes de salvar.', 'success');
  } else {
    _setPartnerCnpjStatus('Dados do CNPJ e CPF do representante preenchidos (FonteData). Revise antes de salvar.', 'success');
  }
}

async function partnerBuscarCpfSocio() {
  const cnpj = String(document.getElementById('partnerCnpj')?.value || '').replace(/\D/g, '');
  if (cnpj.length !== 14) {
    showToast('Informe um CNPJ válido antes de buscar o CPF.', 'warning');
    return;
  }
  const cpfOk = String(document.getElementById('partnerCpfRepresentante')?.value || '').replace(/\D/g, '').length === 11;
  if (cpfOk) {
    showToast('CPF do representante já está preenchido.', 'info');
    return;
  }
  if (!confirm('Buscar CPF completo do sócio no Quadro Societário da Receita Federal?\n\nCusto estimado na FonteData: ≈ R$ 4,20 (somente esta consulta — não cobra a básica de R$ 0,16).')) return;
  if (typeof FonteData.lookupCnpjPartner !== 'function') {
    showToast('Consulta FonteData indisponível.', 'error');
    return;
  }
  _setPartnerCnpjStatus('Consultando Quadro Societário (CPF completo)…', 'muted');
  const res = await FonteData.lookupCnpjPartner(cnpj, { fullCpf: true });
  if (!res.ok) {
    _setPartnerCnpjStatus(res.error || 'Não foi possível buscar o CPF na Receita.', 'warning');
    return;
  }
  _applyFonteDataToPartnerForm(res.partner, true);
  const cpfAfter = String(document.getElementById('partnerCpfRepresentante')?.value || '').replace(/\D/g, '').length === 11;
  if (cpfAfter) {
    _setPartnerCnpjStatus('CPF do representante preenchido (Quadro Societário). Revise antes de salvar.', 'success');
  } else {
    _setPartnerCnpjStatus('Consulta realizada, mas o CPF não veio na resposta — preencha manualmente.', 'warning');
  }
}
window.partnerBuscarCpfSocio = partnerBuscarCpfSocio;

let _partnerCpfRepWired = false;

function _wirePartnerCpfRepresentante() {
  if (_partnerCpfRepWired) return;
  const el = document.getElementById('partnerCpfRepresentante');
  if (!el) return;
  _partnerCpfRepWired = true;
  el.addEventListener('input', () => {
    const d = el.value.replace(/\D/g, '').slice(0, 11);
    el.value = _formatCpf(d);
  });
}

function _wirePartnerCnpjLookup() {
  if (_partnerCnpjWired) return;
  const el = document.getElementById('partnerCnpj');
  if (!el) return;
  _partnerCnpjWired = true;
  let debounce;
  el.addEventListener('input', () => {
    const d = el.value.replace(/\D/g, '');
    el.value = _formatCnpj(d);
    clearTimeout(debounce);
    const editing = !!document.getElementById('partnerRecordId')?.value;
    if (d.length === 14) {
      const repEmpty = !String(document.getElementById('partnerRepresentante')?.value || '').trim();
      if (editing && d === _partnerCnpjOnOpen && !repEmpty) {
        _setPartnerCnpjStatus('', '');
        return;
      }
      _setPartnerCnpjStatus('CNPJ completo — buscando…', 'muted');
      debounce = setTimeout(() => _onPartnerCnpjLookup(), 450);
    } else if (!d.length) _setPartnerCnpjStatus('', '');
  });
  el.addEventListener('blur', () => {
    const d = el.value.replace(/\D/g, '');
    const editing = !!document.getElementById('partnerRecordId')?.value;
    const repEmpty = !String(document.getElementById('partnerRepresentante')?.value || '').trim();
    if (editing && d === _partnerCnpjOnOpen && !repEmpty) return;
    if (d.length === 14) _onPartnerCnpjLookup();
  });
}

async function _populatePartnerComercialSelect(selectedId) {
  const sel = document.getElementById('partnerComercial');
  if (!sel) return;
  const users = await DB.getAllUsers().catch(() => []);
  const roles = new Set(['gerente', 'gerencia', 'admin', 'supervisor', 'master', 'fundador', 'desenvolvedor']);
  const opts = (users || []).filter(u => u.active !== false && roles.has(String(u.role || '').toLowerCase()));
  sel.innerHTML = '<option value="">— Selecione o comercial —</option>' +
    opts.map(u => `<option value="${u.id}">${u.name} (${u.role})</option>`).join('');
  if (selectedId) sel.value = selectedId;
}

function _partnerMetaFromForm() {
  const attachments = {};
  _PARTNER_DOC_KEYS.forEach((k) => {
    const hid = document.getElementById(`partnerDoc_${k}`);
    if (hid?.value) attachments[k] = hid.value;
    else if (_partnerAttachments[k]) attachments[k] = _partnerAttachments[k];
  });
  const pixType = document.getElementById('partnerPixType')?.value || 'cnpj';
  const pixKey = document.getElementById('partnerPixKey')?.value?.trim() || '';
  const irpjPct = parseFloat(String(document.getElementById('partnerRetencaoIrrf')?.value || '0').replace(',', '.')) || 0;
  return {
    simples_nacional: document.getElementById('partnerSimples')?.value === 'sim',
    comercial_id: document.getElementById('partnerComercial')?.value || '',
    retencao_irpj: irpjPct,
    retencao_irrf: irpjPct,
    taxa_saque: parseFloat(document.getElementById('partnerTaxaSaque')?.value || '10') || 10,
    ...(typeof PartnerPerms !== 'undefined' ? PartnerPerms.readCommissionTierMeta() : {}),
    status: document.getElementById('partnerStatus')?.value || 'analise',
    compliance_aprovado: document.getElementById('partnerCompliance')?.value === 'sim',
    credito_habilitado: !!document.getElementById('partnerCredito')?.checked,
    funcionario_limite: parseInt(document.getElementById('partnerFuncLimite')?.value || '0', 10) || 0,
    representante_legal: document.getElementById('partnerRepresentante')?.value?.trim() || '',
    cpf_representante: String(document.getElementById('partnerCpfRepresentante')?.value || '').replace(/\D/g, ''),
    attachments,
    bank: { pix_type: pixType, pix_key: pixKey },
    consultas: { ...(_partnerAttachments._consultas || {}) },
  };
}

function _fillPartnerMetaForm(meta) {
  if (!meta || typeof meta !== 'object') return;
  const set = (id, val) => { const el = document.getElementById(id); if (el && val != null) el.value = val; };
  set('partnerSimples', meta.simples_nacional ? 'sim' : 'nao');
  set('partnerRetencaoIrrf', meta.retencao_irpj ?? meta.retencao_irrf ?? '');
  set('partnerTaxaSaque', meta.taxa_saque ?? 10);
  if (typeof PartnerPerms !== 'undefined') PartnerPerms.fillCommissionTierForm(meta);
  set('partnerFuncLimite', meta.funcionario_limite ?? '');
  set('partnerRepresentante', meta.representante_legal ?? '');
  const cpfRep = meta.cpf_representante || '';
  set('partnerCpfRepresentante', cpfRep ? _formatCpf(cpfRep) : '');
  set('partnerStatus', meta.status || 'analise');
  set('partnerCompliance', meta.compliance_aprovado ? 'sim' : 'nao');
  const cred = document.getElementById('partnerCredito');
  if (cred) cred.checked = !!meta.credito_habilitado;
  if (meta.comercial_id) { /* preenchido em openPartnerModal */ }
  if (meta.bank) {
    set('partnerPixType', meta.bank.pix_type || 'cnpj');
    set('partnerPixKey', meta.bank.pix_key || '');
  }
  const attMap = _partnerAttachmentsMap(meta.attachments);
  _partnerAttachments = { ...attMap, _consultas: meta.consultas || {} };
  _PARTNER_DOC_KEYS.forEach((k) => {
    const lbl = document.getElementById(`partnerDocLabel_${k}`);
    const hid = document.getElementById(`partnerDoc_${k}`);
    const url = attMap[k];
    if (hid) hid.value = url || '';
    if (lbl) {
      const link = url && typeof partnerAttachmentLinkHtml === 'function'
        ? partnerAttachmentLinkHtml(url)
        : '';
      lbl.innerHTML = link || _partnerDocDefaultLabel(k);
    }
  });
  const scoreEl = document.getElementById('partnerConsultaScoreResult');
  const certEl = document.getElementById('partnerConsultaCertidaoTjResult');
  if (scoreEl && meta.consultas?.score) scoreEl.innerHTML = _partnerConsultaHtml('score', meta.consultas.score);
  const certData = meta.consultas?.certidao_tj || meta.consultas?.pgfn;
  if (certEl && certData) certEl.innerHTML = _partnerConsultaHtml('certidao', certData);
}

function _partnerConsultaEsc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
}

function _partnerConsultaPick(obj, keys) {
  if (!obj || typeof obj !== 'object') return '';
  for (const k of keys) {
    const v = obj[k];
    if (v != null && v !== '' && typeof v !== 'object') return String(v);
  }
  return '';
}

function _partnerConsultaFmtBool(v) {
  if (v === true || String(v).toLowerCase() === 'true') return 'Sim';
  if (v === false || String(v).toLowerCase() === 'false') return 'Não';
  return v == null || v === '' ? '' : String(v);
}

function _partnerConsultaFmtDoc(doc) {
  const d = String(doc || '').replace(/\D/g, '');
  if (d.length === 11) return _formatCpf(d);
  if (d.length === 14) return _formatCnpj(d);
  return String(doc || '').trim();
}

function _partnerConsultaFmtProcessoNum(n) {
  const raw = String(n || '').replace(/\D/g, '');
  if (raw.length === 20) {
    return `${raw.slice(0, 7)}-${raw.slice(7, 9)}.${raw.slice(9, 13)}.${raw.slice(13, 14)}.${raw.slice(14, 16)}.${raw.slice(16, 20)}`;
  }
  return String(n || '').trim();
}

function _partnerConsultaTjFieldLabel(key) {
  const map = {
    numeroProcesso: 'Número do processo',
    numero_processo: 'Número do processo',
    instancia: 'Instância',
    justicaGratuita: 'Justiça gratuita',
    justica_gratuita: 'Justiça gratuita',
    segredoJustica: 'Segredo de justiça',
    segredo_justica: 'Segredo de justiça',
    processoDigital: 'Processo digital',
    processo_digital: 'Processo digital',
    tutelaAntecipada: 'Tutela antecipada',
    tutela_antecipada: 'Tutela antecipada',
    prioritario: 'Prioritário',
    tribunal: 'Tribunal',
    orgaoResponsavel: 'Vara / órgão julgador',
    orgao_responsavel: 'Vara / órgão julgador',
    unidadeOrigem: 'Comarca / cidade',
    unidade_origem: 'Comarca / cidade',
    uf: 'Estado (UF)',
    classe: 'Classe processual',
    assunto: 'Assunto',
    dataDistribuicao: 'Data de distribuição',
    data_distribuicao: 'Data de distribuição',
    dataAutuacao: 'Data de autuação',
    valorCausa: 'Valor da causa',
    situacao: 'Situação',
    status: 'Status',
    grau: 'Grau',
    comarca: 'Comarca',
    sistema: 'Sistema',
  };
  if (map[key]) return map[key];
  return String(key || '')
    .replace(/_/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/\b\w/g, c => c.toUpperCase());
}

function _partnerConsultaTjFmtValue(key, val) {
  if (val == null || val === '') return '';
  if (typeof val === 'boolean') return _partnerConsultaFmtBool(val);
  const lk = String(key || '').toLowerCase();
  if (lk.includes('processo') && lk.includes('numero')) return _partnerConsultaFmtProcessoNum(val);
  if (lk === 'cpf' || lk === 'documentoconsultado' || lk === 'documento_consultado') return _partnerConsultaFmtDoc(val);
  if (/justica|segredo|digital|tutela|priorit/i.test(lk)) return _partnerConsultaFmtBool(val);
  if (typeof val === 'number' && lk === 'instancia') return `${val}ª instância`;
  return String(val).trim();
}

function _partnerConsultaTjProcessoFields(p) {
  if (!p || typeof p !== 'object') return [];
  const oj = p.orgaoJulgador || p.orgao_julgador || {};
  const rows = [
    ['numeroProcesso', p.numeroProcesso || p.numero_processo],
    ['instancia', p.instancia],
    ['tribunal', oj.tribunal],
    ['orgaoResponsavel', oj.orgaoResponsavel || oj.orgao_responsavel],
    ['unidadeOrigem', oj.unidadeOrigem || oj.unidade_origem],
    ['uf', oj.uf],
    ['classe', p.classe || p.classeProcessual || p.classe_processual],
    ['assunto', p.assunto || p.assuntoPrincipal || p.assunto_principal],
    ['dataDistribuicao', p.dataDistribuicao || p.data_distribuicao || p.dataAutuacao],
    ['valorCausa', p.valorCausa || p.valor_causa],
    ['situacao', p.situacao || p.status],
    ['justicaGratuita', p.justicaGratuita ?? p.justica_gratuita],
    ['segredoJustica', p.segredoJustica ?? p.segredo_justica],
    ['processoDigital', p.processoDigital ?? p.processo_digital],
    ['tutelaAntecipada', p.tutelaAntecipada ?? p.tutela_antecipada],
    ['prioritario', p.prioritario],
  ];
  const out = [];
  const seen = new Set();
  rows.forEach(([k, v]) => {
    const val = _partnerConsultaTjFmtValue(k, v);
    if (!val) return;
    const label = _partnerConsultaTjFieldLabel(k);
    if (seen.has(label)) return;
    seen.add(label);
    out.push([label, val]);
  });
  return out;
}

function _partnerConsultaTjHtml(d) {
  const processos = d.processos || d.Processos;
  if (!Array.isArray(processos) || !processos.length) return '';
  const doc = d.documentoConsultado || d.DocumentoConsultado || d.cpf || d.cpfCnpj || d.documento;
  const docFmt = doc ? _partnerConsultaFmtDoc(doc) : '';
  const total = processos.length;
  const cards = processos.map((p, i) => {
    const fields = _partnerConsultaTjProcessoFields(p);
    if (!fields.length) return '';
    const body = fields.map(([l, v]) =>
      `<tr><td style="padding:5px 10px 5px 0;color:var(--color-text-muted);vertical-align:top;">${_partnerConsultaEsc(l)}</td>
       <td style="padding:5px 0;font-weight:600;">${_partnerConsultaEsc(v)}</td></tr>`
    ).join('');
    return `<div style="margin-top:12px;padding:12px;border:1px solid var(--color-border);border-radius:8px;background:#fff;">
      <div style="font-weight:800;font-size:13px;margin-bottom:8px;color:var(--color-primary);">Processo ${i + 1} de ${total}</div>
      <table style="width:100%;font-size:13px;border-collapse:collapse;">${body}</table></div>`;
  }).join('');
  const header = docFmt
    ? `<p style="margin:8px 0 0;font-size:13px;"><span style="color:var(--color-text-muted);">CPF consultado:</span> <strong>${_partnerConsultaEsc(docFmt)}</strong></p>`
    : '';
  const summary = `<p style="margin:6px 0 0;font-size:12px;color:var(--color-text-muted);">${total} processo${total === 1 ? '' : 's'} encontrado${total === 1 ? '' : 's'} nos tribunais.</p>`;
  return `<div class="partner-consulta-card" style="padding:12px;background:var(--color-surface-2);border-radius:8px;">
    <div style="font-weight:800;font-size:14px;">Processos nos tribunais (consulta completa)</div>
    ${header}${summary}${cards}</div>`;
}

function _partnerConsultaFlatten(obj, prefix = '', depth = 0) {
  const rows = [];
  if (depth > 4 || obj == null) return rows;
  if (typeof obj !== 'object') {
    if (obj !== '' && prefix) rows.push([prefix, String(obj)]);
    return rows;
  }
  if (Array.isArray(obj)) {
    obj.forEach((item, i) => {
      if (item != null && typeof item === 'object') {
        rows.push(..._partnerConsultaFlatten(item, prefix, depth + 1));
      } else if (item != null && item !== '') {
        rows.push([prefix || `Item ${i + 1}`, String(item)]);
      }
    });
    return rows;
  }
  for (const [k, v] of Object.entries(obj)) {
    if (k === 'api_raw' || k === 'raw') continue;
    const label = prefix
      ? `${prefix} · ${k.replace(/_/g, ' ')}`
      : k.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
    if (v == null || v === '') continue;
    if (typeof v === 'object') rows.push(..._partnerConsultaFlatten(v, label, depth + 1));
    else rows.push([label, typeof v === 'boolean' ? _partnerConsultaFmtBool(v) : String(v)]);
  }
  return rows;
}

function _partnerConsultaRows(kind, raw) {
  const rows = [];
  const push = (label, val) => {
    if (val == null || val === '') return;
    if (typeof val === 'object') return;
    rows.push([label, String(val)]);
  };
  const d = raw?.data ?? raw?.retorno ?? raw?.resultado ?? raw?.empresa ?? raw;
  if (!d || typeof d !== 'object') return rows;

  if (kind === 'score') {
    push('Pontuação de crédito', _partnerConsultaPick(d, ['score', 'scoreCredito', 'pontuacao', 'nota', 'valorScore', 'score_quod']));
    push('Classificação de risco', _partnerConsultaPick(d, ['rating', 'classificacao', 'faixa', 'risco', 'nivel_risco', 'classificacaoRisco']));
    push('Situação cadastral', _partnerConsultaPick(d, ['situacao', 'status', 'situacao_cadastral', 'situacaoCadastral']));
    push('Razão social', _partnerConsultaPick(d, ['razao_social', 'razaoSocial', 'nomeEmpresarial', 'nome_empresarial']));
    push('CNPJ', _partnerConsultaFmtDoc(_partnerConsultaPick(d, ['cnpj', 'ni', 'numeroInscricao'])));
    push('Observação', _partnerConsultaPick(d, ['mensagem', 'message', 'descricao', 'observacao']));
  } else {
    push('Tipo de certidão', _partnerConsultaPick(d, ['certidao', 'tipo_certidao', 'tipo', 'tipoCertidao']));
    push('Resultado', _partnerConsultaPick(d, ['resultado', 'parecer', 'situacao', 'status', 'conclusao', 'certidao_positiva', 'certidao_negativa']));
    push('Validade', _partnerConsultaPick(d, ['validade', 'data_validade', 'valido_ate', 'dataValidade', 'data_emissao']));
    push('Número / protocolo', _partnerConsultaPick(d, ['numero', 'numero_certidao', 'protocolo', 'codigoControle', 'codigo_autenticidade']));
    push('Tribunal / órgão', _partnerConsultaPick(d, ['orgao', 'tribunal', 'nomeOrgao', 'nome_orgao']));
    push('Documento consultado', _partnerConsultaFmtDoc(_partnerConsultaPick(d, ['cpf_cnpj', 'cpfCnpj', 'documento', 'cnpj', 'cpf', 'documentoConsultado'])));
    push('Observação', _partnerConsultaPick(d, ['mensagem', 'message', 'descricao']));
  }

  if (rows.length < 2) {
    const flat = _partnerConsultaFlatten(d);
    const seen = new Set(rows.map(r => r[0]));
    for (const [l, v] of flat) {
      if (seen.has(l)) continue;
      if (String(v).length > 500) continue;
      rows.push([l, v]);
      if (rows.length >= 12) break;
    }
  }
  return rows;
}

function _partnerConsultaHtml(kind, raw) {
  const d = raw?.data ?? raw?.retorno ?? raw?.resultado ?? raw;
  if (kind !== 'score' && d && typeof d === 'object' && Array.isArray(d.processos || d.Processos) && (d.processos || d.Processos).length) {
    const tjHtml = _partnerConsultaTjHtml(d);
    if (tjHtml) return tjHtml;
  }
  const rows = _partnerConsultaRows(kind, raw);
  const title = kind === 'score' ? 'Score de crédito (Quod)' : 'Certidão / processos';
  if (!rows.length) {
    return `<div class="partner-consulta-card" style="padding:10px;background:var(--color-surface-2);border-radius:8px;font-size:13px;">
      <strong>${_partnerConsultaEsc(title)}</strong><p class="text-muted" style="margin:6px 0 0;">Consulta realizada — dados recebidos sem campos legíveis na resposta.</p></div>`;
  }
  const body = rows.map(([l, v]) =>
    `<tr><td style="padding:5px 10px 5px 0;color:var(--color-text-muted);vertical-align:top;white-space:nowrap;">${_partnerConsultaEsc(l)}</td>
     <td style="padding:5px 0;font-weight:600;">${_partnerConsultaEsc(v)}</td></tr>`
  ).join('');
  return `<div class="partner-consulta-card" style="padding:12px;background:var(--color-surface-2);border-radius:8px;">
    <div style="font-weight:800;font-size:14px;margin-bottom:8px;">${_partnerConsultaEsc(title)}</div>
    <table style="width:100%;font-size:13px;border-collapse:collapse;">${body}</table></div>`;
}

function _resetPartnerAttachments() {
  _partnerAttachments = {};
  _PARTNER_DOC_KEYS.forEach((k) => {
    const inp = document.getElementById(`partnerDocFile_${k}`);
    const hid = document.getElementById(`partnerDoc_${k}`);
    const lbl = document.getElementById(`partnerDocLabel_${k}`);
    if (inp) inp.value = '';
    if (hid) hid.value = '';
    if (lbl) lbl.innerHTML = _partnerDocDefaultLabel(k);
  });
}

async function _partnerPersistAttachment(partnerId, key, url) {
  if (!partnerId || !key || !url) return;
  const p = await DB.getPartner(partnerId).catch(() => null);
  if (!p) return;
  const meta = _parsePartnerJsonField(p.meta, {});
  const att = _partnerAttachmentsMap(meta.attachments);
  att[key] = url;
  await DB.savePartner({ ...p, meta: { ...meta, attachments: att } });
}

async function _partnerUploadDoc(input, key) {
  const file = input?.files?.[0];
  if (!file) return;
  const lbl = document.getElementById(`partnerDocLabel_${key}`);
  if (lbl) lbl.textContent = 'Enviando…';
  try {
    const url = await uploadImage(file, 'partner-docs', `${key}_${Date.now()}`);
    if (!url || (typeof _isInlineAttachmentUrl === 'function' && _isInlineAttachmentUrl(url))) {
      throw new Error('O servidor não aceitou o arquivo. Use PDF/JPG/PNG.');
    }
    _partnerAttachments[key] = url;
    const hid = document.getElementById(`partnerDoc_${key}`);
    if (hid) hid.value = url;
    if (lbl) {
      const link = typeof partnerAttachmentLinkHtml === 'function'
        ? partnerAttachmentLinkHtml(url)
        : `<a href="${url}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation(); openAttachmentUrl(this.href); return false;">Ver anexo</a>`;
      lbl.innerHTML = `${link} <span style="color:var(--color-success);">(${file.name})</span>`;
    }
    const partnerId = document.getElementById('partnerRecordId')?.value || '';
    if (partnerId) {
      await _partnerPersistAttachment(partnerId, key, url);
      showToast('Documento salvo no cadastro do parceiro.', 'success');
    } else {
      showToast('Anexo enviado. Salve o parceiro para concluir.', 'success');
    }
  } catch (e) {
    if (lbl) lbl.innerHTML = '<span style="color:var(--color-danger);">Falha no upload</span>';
    showToast('Erro ao enviar anexo: ' + (e.message || ''), 'error');
  }
}

function _partnerCnpjFromForm() {
  return String(document.getElementById('partnerCnpj')?.value || '').replace(/\D/g, '');
}

function _partnerCpfRepresentanteFromForm() {
  return String(document.getElementById('partnerCpfRepresentante')?.value || '').replace(/\D/g, '');
}

const _PARTNER_FONTE_COST = {
  cnpj: '≈ R$ 0,16',
  cpfSocio: '≈ R$ 4,20',
  score: '≈ R$ 2,97',
  tj: '≈ R$ 4,95',
};

function _partnerConsultaSavedNote(kind) {
  const label = kind === 'score' ? 'score' : 'processos TJ';
  return `<p class="form-hint" style="margin:8px 0 0;">Resultado de ${label} já salvo — reabrir o parceiro não cobra de novo. Use «Atualizar» só se precisar de consulta nova.</p>`;
}

async function _partnerFonteDataConsulta(kind, opts) {
  if (typeof FonteData === 'undefined') {
    showToast('Módulo FonteData não carregado — recarregue a página (Ctrl+F5).', 'warning');
    return null;
  }
  const refresh = !!(opts && opts.refresh);
  if (kind === 'score') {
    const cnpj = _partnerCnpjFromForm();
    if (cnpj.length !== 14) {
      showToast('Informe o CNPJ completo (14 dígitos) no campo CNPJ registro.', 'warning');
      return null;
    }
    if (typeof FonteData.lookupScoreQuod === 'function') return FonteData.lookupScoreQuod(cnpj, { refresh });
    if (typeof FonteData.lookupCnpj === 'function') return FonteData.lookupCnpj(cnpj, 'score-credito-quod', { refresh });
    return { ok: false, error: 'Consulta de score indisponível — atualize js/fontedata.js no servidor.' };
  }
  const cpf = _partnerCpfRepresentanteFromForm();
  if (cpf.length !== 11) {
    showToast('Informe o CPF do representante legal (11 dígitos) para consultar processos TJ.', 'warning');
    return null;
  }
  if (typeof FonteData.lookupTjCertidao === 'function') return FonteData.lookupTjCertidao(cpf, { refresh });
  return { ok: false, error: 'Consulta TJ indisponível — atualize js/fontedata.js e api/fontedata.php no servidor.' };
}

async function partnerConsultaScore(forceRefresh) {
  const el = document.getElementById('partnerConsultaScoreResult');
  const existing = _partnerAttachments._consultas?.score;
  if (existing && !forceRefresh) {
    if (el) el.innerHTML = _partnerConsultaHtml('score', existing) + _partnerConsultaSavedNote('score');
    return;
  }
  const msg = forceRefresh
    ? `Atualizar score de crédito do CNPJ?\n\nNova cobrança FonteData: ${_PARTNER_FONTE_COST.score}`
    : `Consultar score de crédito do CNPJ?\n\nCusto FonteData: ${_PARTNER_FONTE_COST.score}`;
  if (!confirm(msg)) return;
  if (el) el.textContent = 'Consultando score de crédito (CNPJ)…';
  const res = await _partnerFonteDataConsulta('score', { refresh: !!forceRefresh });
  if (!res) { if (el) el.textContent = ''; return; }
  if (!res.ok) {
    if (el) el.textContent = res.error || 'Erro na consulta';
    return;
  }
  _partnerAttachments._consultas = _partnerAttachments._consultas || {};
  _partnerAttachments._consultas.score = res.raw;
  if (el) {
    el.innerHTML = _partnerConsultaHtml('score', res.raw)
      + (res.cached ? '<p class="form-hint" style="margin:8px 0 0;">Carregado do cache do servidor (sem nova cobrança).</p>' : '');
  }
  if (res.cached) showToast('Score carregado do cache (sem cobrança).', 'success');
}

async function partnerConsultaCertidaoTj(forceRefresh) {
  const el = document.getElementById('partnerConsultaCertidaoTjResult');
  const existing = _partnerAttachments._consultas?.certidao_tj;
  if (existing && !forceRefresh) {
    if (el) el.innerHTML = _partnerConsultaHtml('certidao', existing) + _partnerConsultaSavedNote('certidao');
    return;
  }
  const msg = forceRefresh
    ? `Atualizar processos TJ do representante?\n\nNova cobrança FonteData: ${_PARTNER_FONTE_COST.tj}`
    : `Consultar processos judiciais (TJ completo) do CPF do representante?\n\nCusto FonteData: ${_PARTNER_FONTE_COST.tj}`;
  if (!confirm(msg)) return;
  if (el) el.textContent = 'Consultando processos TJ (CPF do representante)…';
  const res = await _partnerFonteDataConsulta('certidao', { refresh: !!forceRefresh });
  if (!res) { if (el) el.textContent = ''; return; }
  if (!res.ok) {
    if (el) el.textContent = res.error || 'Erro na consulta';
    return;
  }
  _partnerAttachments._consultas = _partnerAttachments._consultas || {};
  _partnerAttachments._consultas.certidao_tj = res.raw;
  if (el) {
    el.innerHTML = _partnerConsultaHtml('certidao', res.raw)
      + (res.cached ? '<p class="form-hint" style="margin:8px 0 0;">Carregado do cache do servidor (sem nova cobrança).</p>' : '');
  }
  if (res.cached) showToast('Processos TJ carregados do cache (sem cobrança).', 'success');
}
window.partnerConsultaScore = partnerConsultaScore;
window.partnerConsultaCertidaoTj = partnerConsultaCertidaoTj;

function _formatCpf(v) {
  const d = String(v || '').replace(/\D/g, '').slice(0, 11);
  if (d.length <= 3) return d;
  if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`;
  if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`;
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
}

let _empCpfWired = false;

function _setEmpCpfStatus(msg, tone) {
  const el = document.getElementById('empCpfStatus');
  if (!el) return;
  el.textContent = msg || '';
  el.style.color = tone === 'success'
    ? 'var(--color-success)'
    : tone === 'warning'
      ? 'var(--color-warning)'
      : 'var(--color-text-muted)';
}

function _applyFonteDataToEmployeeForm(client, onlyEmpty) {
  if (!client) return;
  const map = {
    empCpf: client.cpf,
    empName: client.name,
    empContato: client.phone1 || client.phone2,
    empEmail: client.email,
  };
  Object.keys(map).forEach((id) => {
    const fld = document.getElementById(id);
    const val = map[id];
    if (!fld || val == null || String(val).trim() === '') return;
    if (onlyEmpty && String(fld.value || '').trim() !== '') return;
    fld.value = id === 'empCpf' ? _formatCpf(val) : val;
  });
}

async function _onEmpCpfLookup() {
  const el = document.getElementById('empCpf');
  if (!el || typeof FonteData === 'undefined') return;
  const cpf = el.value.replace(/\D/g, '');
  if (cpf.length !== 11) return;

  const empId = document.getElementById('editEmpId')?.value || '';
  const onlyEmpty = !!empId;

  try {
    const local = typeof DB.getUserByCpf === 'function'
      ? await DB.getUserByCpf(cpf).catch(() => null)
      : null;
    if (local?.name) {
      if (empId && local.id === empId) return;
      _applyFonteDataToEmployeeForm({
        cpf,
        name: local.name,
        phone1: local.phone || local.phone1,
        phone2: local.phone2,
        email: local.email,
      }, onlyEmpty);
      _setEmpCpfStatus('CPF já cadastrado para outro funcionário — dados carregados do sistema.', 'warning');
      return;
    }
  } catch (_) { /* segue FonteData */ }

  _setEmpCpfStatus('Consultando FonteData…', 'muted');
  const res = await FonteData.lookupCpf(cpf);
  if (!res.ok) {
    _setEmpCpfStatus(res.error || 'Não foi possível consultar o CPF.', 'warning');
    return;
  }
  _applyFonteDataToEmployeeForm(res.client, onlyEmpty);
  _setEmpCpfStatus('Dados preenchidos automaticamente (FonteData). Revise antes de salvar.', 'success');
  if (typeof showToast === 'function') {
    showToast('Dados do CPF carregados. Confira nome, contato e e-mail.', 'success', 5000);
  }
}

function _wireEmpCpfLookup() {
  if (_empCpfWired) return;
  const el = document.getElementById('empCpf');
  if (!el) return;
  _empCpfWired = true;
  let debounce;
  const run = () => _onEmpCpfLookup();
  el.addEventListener('input', () => {
    const d = el.value.replace(/\D/g, '');
    el.value = _formatCpf(d);
    clearTimeout(debounce);
    if (d.length === 11) {
      _setEmpCpfStatus('CPF completo — buscando dados…', 'muted');
      debounce = setTimeout(run, 450);
    } else if (!d.length) {
      _setEmpCpfStatus('', '');
    } else {
      _setEmpCpfStatus('Digite os 11 dígitos do CPF para buscar os dados.', 'muted');
    }
  });
  el.addEventListener('blur', run);
}

const _PARTNER_ROLE_LABELS = {
  vendedor: ' Vendedor',
  operacional: ' Operacional',
  backoffice: ' Backoffice',
  rh: ' RH',
  financeiro: ' Financeiro',
  financial: ' Financeiro',
  employee: ' Colaborador',
};

function _partnerOrgIds(rootId, team) {
  const ids = new Set([String(rootId)]);
  (team || []).forEach(e => ids.add(String(e.id)));
  return ids;
}

function _proposalInPartnerOrg(p, ids) {
  const primary = typeof DB.proposalVendorId === 'function'
    ? DB.proposalVendorId(p)
    : String(p?.vendorId || p?.vendor_id || p?.employee_id || '').trim();
  if (primary && ids.has(String(primary))) return true;
  if (primary) return false;
  const vidList = typeof DB._proposalVendorIds === 'function'
    ? DB._proposalVendorIds(p)
    : [p.vendorId, p.vendor_id, p.employee_id];
  return vidList.some(id => id && ids.has(String(id)));
}

function _clientInPartnerOrg(c, ids) {
  const sid = c.supervisorId || c.supervisor_id;
  return sid && ids.has(String(sid));
}

function _partnerOrgStats(rootId, team, proposals, clients) {
  const ids = _partnerOrgIds(rootId, team);
  const props = (proposals || []).filter(p => _proposalInPartnerOrg(p, ids));
  const clis = (clients || []).filter(c => _clientInPartnerOrg(c, ids));

  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const inMonth = (p) => (typeof DB.proposalInDateRange === 'function'
    ? DB.proposalInDateRange(p, monthStart, monthEnd)
    : (() => {
      const d = typeof DB.proposalBillingDate === 'function'
        ? DB.proposalBillingDate(p)
        : new Date(p.createdAt || p.created_at || 0);
      return d >= monthStart && d < monthEnd;
    })());
  const propsMonth = props.filter(inMonth);

  const propAmt = (p) => (typeof DB !== 'undefined' && DB.proposalAmount
    ? DB.proposalAmount(p)
    : 0);
  const propVid = (p) => (typeof DB.proposalVendorId === 'function'
    ? DB.proposalVendorId(p)
    : String(p?.vendorId || p?.vendor_id || p?.employee_id || '').trim());
  const fmtSum = arr => arr.reduce((s, p) => s + propAmt(p), 0);
  const byStatus = {};
  props.forEach(p => {
    const st = p.status || '—';
    byStatus[st] = (byStatus[st] || 0) + 1;
  });

  const byVendor = {};
  propsMonth.forEach(p => {
    const vid = propVid(p);
    const key = vid || '__sem_vendedor__';
    if (!byVendor[key]) {
      byVendor[key] = {
        id: key,
        name: vid ? (p.vendorName || p.vendor_name || '—') : 'Sem vendedor',
        count: 0,
        total: 0,
      };
    }
    byVendor[key].count += 1;
    byVendor[key].total += propAmt(p);
  });

  const activeTeam = _sortEmpByName((team || []).filter(e => e.active !== false));
  const rootInTeam = team.find(e => e.id === rootId);

  return {
    ids,
    team: team || [],
    activeTeam,
    rootInTeam,
    clients: clis,
    proposals: props,
    propsMonth,
    totalBilling: fmtSum(props),
    monthBilling: fmtSum(propsMonth),
    countPaid: props.filter(p => (typeof DB !== 'undefined' && typeof DB.isPaidProposal === 'function'
      ? DB.isPaidProposal(p)
      : String(p.status || '').toLowerCase().includes('pago'))).length,
    countOpen: props.filter(p => {
      if (typeof DB !== 'undefined' && typeof DB.isPaidProposal === 'function' && typeof DB.isCancelledProposal === 'function') {
        return !DB.isPaidProposal(p) && !DB.isCancelledProposal(p);
      }
      return !['pago', 'cancelado'].includes(String(p.status || '').toLowerCase());
    }).length,
    byStatus,
    byVendor: Object.values(byVendor).sort((a, b) => b.total - a.total),
    recent: [...props].sort((a, b) => {
      const sortFn = typeof DB !== 'undefined' && DB.proposalSortTime ? (p) => DB.proposalSortTime(p) : (p) => new Date(p.createdAt || p.created_at || 0).getTime();
      return sortFn(b) - sortFn(a);
    }).slice(0, 5),
  };
}

function _renderPartnerDashboardBlock(p, u, stats) {
  const fmtR = v => 'R$ ' + parseFloat(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 });
  const roleRows = ['vendedor', 'backoffice']
    .map(r => {
      const n = stats.team.filter(e => e.role === r).length;
      return n ? `<span class="badge badge-muted" style="font-size:10px;">${_PARTNER_ROLE_LABELS[r] || r}: ${n}</span>` : '';
    }).filter(Boolean).join(' ');

  const teamList = stats.activeTeam.length
    ? stats.activeTeam.map(e => `
        <div style="display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid var(--color-border);">
          ${avatarHtml(e.name, 'avatar-sm', e.photo_url || '')}
          <div style="flex:1;min-width:0;"><div style="font-weight:700;font-size:13px;">${e.name}</div><div style="font-size:11px;color:var(--color-text-muted);">${_PARTNER_ROLE_LABELS[e.role] || e.role} · ${e.department || '—'}</div></div><span class="badge badge-muted" style="font-size:10px;"> ${typeof formatMoney === 'function' ? formatMoney(userPts(e)) : userPts(e).toLocaleString('pt-BR')}</span></div>`).join('')
    : `<div class="text-muted text-center" style="padding:16px;font-size:13px;">Nenhum membro na equipe.${(IS_MASTER || IS_FUNDA) ? ` <button type="button" class="btn btn-primary btn-sm" style="margin-top:8px;" onclick="openPartnerTeamManage('${p.user_id}')">Cadastrar equipe</button>` : ' Cadastre em <strong>Funcionários</strong>.'}</div>`;

  const recentHtml = stats.recent.length
    ? stats.recent.map(pr => {
        const st = pr.status || '—';
        const badge = st === 'Pago' ? 'badge-success' : st === 'Cancelado' ? 'badge-danger' : 'badge-warning';
        return `<div style="display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid var(--color-border);"><div style="flex:1;min-width:0;"><div style="font-weight:700;font-size:13px;">${pr.numero || pr.id} · ${pr.clientName || '—'}</div><div style="font-size:11px;color:var(--color-text-muted);">${pr.vendorName || '—'} · ${(pr.createdAt || pr.created_at || '').slice(0, 10)}</div></div><span class="badge ${badge}" style="font-size:10px;">${st}</span><strong style="font-size:12px;color:var(--color-success);white-space:nowrap;">${fmtR(typeof DB.proposalAmount === 'function' ? DB.proposalAmount(pr) : 0)}</strong></div>`;
      }).join('')
    : '<div class="text-muted text-center" style="padding:16px;font-size:13px;">Nenhuma proposta desta organização.</div>';

  const maxV = Math.max(...stats.byVendor.map(v => v.total), 1);
  const colors = ['#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ef4444'];
  const vendorBars = stats.byVendor.length
    ? stats.byVendor.slice(0, 6).map((v, i) => {
        const pct = Math.round((v.total / maxV) * 100);
        const cor = colors[i % colors.length];
        return `<div style="flex:1;min-width:64px;display:flex;flex-direction:column;align-items:center;gap:4px;"><div style="font-size:10px;font-weight:700;color:${cor};">${fmtR(v.total)}</div><div style="width:100%;height:72px;background:${cor}22;border-radius:6px 6px 0 0;display:flex;align-items:flex-end;"><div style="width:100%;height:${Math.max(pct, 4)}%;background:${cor};border-radius:6px 6px 0 0;"></div></div><div style="font-size:9px;color:var(--color-text-muted);text-align:center;max-width:72px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${v.name}">${v.name.split(' ')[0]}</div><div style="font-size:9px;color:var(--color-text-muted);">${v.count} prop.</div></div>`;
      }).join('')
    : '<div style="color:var(--color-text-muted);font-size:12px;padding:12px;">Sem propostas no mês.</div>';

  const statusTags = Object.entries(stats.byStatus).slice(0, 6)
    .map(([k, n]) => `<span class="badge badge-info" style="font-size:10px;">${k}: ${n}</span>`).join(' ');

  return `
    <div style="margin-top:14px;padding-top:14px;border-top:1px solid var(--color-border);"><div style="font-size:12px;font-weight:700;color:var(--color-text-muted);text-transform:uppercase;letter-spacing:.04em;margin-bottom:10px;">Dashboard da organização</div><div class="stat-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:14px;">${[
      statCardHtml({ icon: 'users', color: 'blue', label: 'Equipe', value: stats.activeTeam.length, sub: `${stats.team.length} cadastrados` }),
      statCardHtml({ icon: 'clients', color: 'green', label: 'Clientes', value: stats.clients.length, sub: 'da rede do parceiro' }),
      statCardHtml({ icon: 'proposals', color: 'orange', label: 'Propostas', value: stats.proposals.length, sub: `${stats.countOpen} em aberto · ${stats.countPaid} pagas` }),
      statCardHtml({ icon: 'billing', color: 'yellow', label: 'Faturamento (mês)', value: fmtR(stats.monthBilling), sub: `total ${fmtR(stats.totalBilling)}`, valueStyle: 'font-size:17px;' }),
    ].join('')}</div>
      ${roleRows ? `<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px;">${roleRows}</div>` : ''}
      ${statusTags ? `<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:14px;">${statusTags}</div>` : ''}
      <div class="card card-padded" style="margin-bottom:12px;background:var(--color-surface-2);"><h4 style="font-size:13px;font-weight:700;margin:0 0 10px;">Faturamento por vendedor — este mês</h4><div style="display:flex;align-items:flex-end;gap:8px;min-height:90px;overflow-x:auto;">${vendorBars}</div></div><div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;"><div class="card card-padded" style="padding:14px;"><h4 style="font-family:var(--font-display);font-weight:800;font-size:14px;margin:0 0 10px;"> Equipe do parceiro</h4>
          ${u && !stats.rootInTeam ? `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 0;border-bottom:1px solid var(--color-border);margin-bottom:8px;"><div><div style="font-weight:700;font-size:13px;">${u.name || p.contato}</div><div style="font-size:11px;color:var(--color-text-muted);">Parceiro (gestor)</div></div><span class="badge badge-muted" style="font-size:10px;"> ${typeof formatMoney === 'function' ? formatMoney(userPts(u)) : userPts(u).toLocaleString('pt-BR')}</span></div>` : ''}
          <div>${teamList}</div></div><div class="card card-padded" style="padding:14px;"><h4 style="font-family:var(--font-display);font-weight:800;font-size:14px;margin:0 0 10px;"> Últimas propostas</h4><div>${recentHtml}</div></div></div></div>`;
}

function _parsePartnerJsonField(val, fallback) {
  if (val == null) return fallback;
  if (typeof val === 'object' && !Array.isArray(val)) return val;
  try {
    const p = JSON.parse(String(val));
    return (p && typeof p === 'object' && !Array.isArray(p)) ? p : fallback;
  } catch (_) {
    return fallback;
  }
}

async function renderPartnersPanel() {
  if (document.getElementById('tab-parceiro') && typeof window.renderRhPartnersPanel === 'function') {
    return window.renderRhPartnersPanel();
  }
  if (!_canManagePartnersHub()) return;
  const box = document.getElementById('partnersContent');
  if (!box) return;

  const permsEl = document.getElementById('partnerPermsCheckboxes');
  if (permsEl && typeof PartnerPerms !== 'undefined' && !permsEl.dataset.filled) {
    permsEl.innerHTML = PartnerPerms.renderCheckboxesHtml('partnerPermsCheckboxes');
    permsEl.dataset.filled = '1';
  }
  if (typeof PartnerPerms !== 'undefined') PartnerPerms.ensureTeamPermsUi('partnerTeamPermsCheckboxes');

  let [partners, users, rawProps, rawClients] = await Promise.all([
    DB.getPartners().catch(() => []),
    DB.getAllUsers().catch(() => []),
    DB.getProposals().catch(() => []),
    DB.getClients({ pageSize: 800 }).catch(() => []),
  ]);

  if (partners.length && typeof DB.syncPartnerWithdrawalDebits === 'function') {
    await Promise.all(
      partners.filter(p => p.user_id).map(p => DB.syncPartnerWithdrawalDebits(p.user_id).catch(() => null))
    );
    if (typeof invalidateSouBluCaches === 'function') invalidateSouBluCaches();
    users = await DB.getAllUsers().catch(() => users);
  }

  const allProposals = Array.isArray(rawProps) ? rawProps : [];
  const allClients = Array.isArray(rawClients) ? rawClients : [];

  if (!partners.length) {
    box.innerHTML = `<div class="card card-padded" style="text-align:center;padding:40px;color:var(--color-text-muted);">
      Nenhum parceiro cadastrado.<br><button class="btn btn-primary btn-sm" style="margin-top:14px;" onclick="openPartnerModal()"> Cadastrar parceiro</button></div>`;
    return;
  }

  let netProps = 0;
  let netClients = 0;
  let netBilling = 0;

  const _partnerStatusOf = (p) => {
    const st = String(p?.meta?.status || '').trim().toLowerCase();
    if (st) return st;
    return p.active !== false ? 'ativo' : 'inativo';
  };
  const _partnerIsLive = (p, u) => {
    const st = _partnerStatusOf(p);
    return st === 'ativo' && p.active !== false && u?.active !== false;
  };

  const cardsHtml = partners.map(p => {
    const u = users.find(x => x.id === p.user_id);
    const team = users.filter(e => DB.PARTNER_TEAM_ROLES.includes(e.role) && e.admin_id === p.user_id);
    const stats = _partnerOrgStats(p.user_id, team, allProposals, allClients);
    netProps += stats.proposals.length;
    netClients += stats.clients.length;
    netBilling += stats.monthBilling;

    const pStatus = _partnerStatusOf(p);
    const statusLabels = { ativo: 'Ativo', analise: 'Em análise', reprovado: 'Reprovado', inativo: 'Inativo' };
    const statusBadge = `<span class="badge ${pStatus === 'ativo' ? 'badge-success' : pStatus === 'analise' ? 'badge-warning' : 'badge-muted'}">${statusLabels[pStatus] || pStatus}</span>`;
    const live = _partnerIsLive(p, u);
    const perms = typeof PartnerPerms !== 'undefined' ? PartnerPerms.merge(p.permissions) : (p.permissions || {});
    const permTags = Object.keys(perms).filter(k => perms[k] && k !== '_meta').slice(0, 6)
      .map(k => `<span class="badge badge-muted" style="font-size:10px;">${(PartnerPerms.LABELS[k] || k).split('—')[0].trim()}</span>`).join(' ');
    const pendingHint = pStatus === 'analise'
      ? '<div style="margin-top:8px;padding:8px 10px;background:#f59e0b18;border-radius:8px;font-size:12px;color:#b45309;">Aguardando ativação — revise documentos, marque Compliance e clique em <strong>Ativar parceiro</strong>.</div>'
      : '';

    const actionBtns = pStatus === 'analise'
      ? `<button class="btn btn-primary btn-sm" onclick="partnerActivate('${p.id}')"> Ativar parceiro</button>`
      : `<button class="btn btn-primary btn-sm" onclick="openPartnerBalanceModal('${p.user_id}')" ${live ? '' : 'disabled title="Ative o parceiro primeiro"'}> Distribuir saldo</button>
         <button class="btn btn-outline btn-sm" onclick="openPartnerTeamManage('${p.user_id}')" ${live ? '' : 'disabled title="Ative o parceiro primeiro"'}> Cadastrar equipe</button>`;
    const toggleBtn = pStatus === 'analise'
      ? ''
      : `<button class="btn btn-ghost btn-sm" onclick="partnerToggleActive('${p.id}')">${live ? ' Desativar' : ' Ativar'}</button>`;

    const tierBadge = typeof PartnerPerms !== 'undefined' ? PartnerPerms.tierBadgeHtml(p) : '';
    return `<div class="card card-padded" style="margin-bottom:var(--space-lg);${pStatus === 'analise' ? 'border-left:4px solid #f59e0b;' : ''}"><div style="display:flex;align-items:flex-start;gap:14px;flex-wrap:wrap;"><div style="flex:1;min-width:220px;"><div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;"><span style="font-family:var(--font-display);font-size:17px;font-weight:800;">${p.razao_social || u?.name || 'Parceiro'}</span><span class="badge badge-info"> Parceiro</span>
            ${statusBadge}
            ${tierBadge}
            ${!live && pStatus !== 'analise' ? '<span class="badge badge-danger">Inativo</span>' : ''}
          </div><div style="font-size:13px;color:var(--color-text-muted);margin-top:6px;line-height:1.5;">
            CNPJ: <strong>${_formatCnpj(p.cnpj) || '—'}</strong><br>
            ${p.endereco || '—'}<br>
            Contato: ${p.contato || '—'} · ${p.email || u?.email || '—'}
          </div>${pendingHint}<div style="margin-top:10px;display:flex;flex-wrap:wrap;gap:6px;">${permTags}</div></div><div style="display:flex;gap:6px;flex-wrap:wrap;align-items:flex-start;">${actionBtns}<button class="btn btn-ghost btn-sm" onclick="openPartnerModal('${p.id}')"> Editar</button>${toggleBtn}</div></div>
      ${pStatus === 'ativo' ? _renderPartnerDashboardBlock(p, u, stats) : '<p style="margin-top:12px;font-size:13px;color:var(--color-text-muted);">Painel operacional liberado após ativação.</p>'}
    </div>`;
  }).join('');

  const fmtR = v => 'R$ ' + parseFloat(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 });
  const summaryHtml = `
    <div class="stat-grid" style="margin-bottom:var(--space-lg);">${[
      statCardHtml({ icon: 'partners', color: 'blue', label: 'Parceiros ativos', value: partners.filter(x => x.active !== false).length, sub: `${partners.length} cadastrados` }),
      statCardHtml({ icon: 'proposals', color: 'orange', label: 'Propostas (rede)', value: netProps, sub: 'todas as organizações' }),
      statCardHtml({ icon: 'clients', color: 'green', label: 'Clientes (rede)', value: netClients, sub: 'vinculados aos parceiros' }),
      statCardHtml({ icon: 'billing', color: 'yellow', label: 'Faturamento rede (mês)', value: fmtR(netBilling), sub: 'soma dos parceiros', valueStyle: 'font-size:17px;' }),
    ].join('')}</div>`;

  box.innerHTML = summaryHtml + cardsHtml;
}

function _canManagePartnersHub() {
  if (window.SOUBLU_FINANCEIRO_PAGE) {
    return typeof canViewFinanceiroPartnerNav === 'function'
      ? canViewFinanceiroPartnerNav()
      : (IS_MASTER || IS_FUNDA || IS_FINANCIAL) && !PARTNER_ROOT_ID && !IS_PARCEIRO;
  }
  if (typeof canManagePartners === 'function') return canManagePartners();
  return (IS_MASTER || IS_FUNDA || IS_FINANCIAL || IS_RH) && !PARTNER_ROOT_ID && !IS_PARCEIRO;
}

async function openPartnerModal(partnerId) {
  if (!_canManagePartnersHub()) {
    showToast('Sem permissão para editar parceiros.', 'warning');
    return;
  }
  try {
    _wirePartnerCnpjLookup();
    const repPh = document.getElementById('partnerRepresentante');
    if (repPh) {
      repPh.placeholder = 'Sócio ou administrador na Receita Federal (não é o contato da empresa)';
    }
    const permsEl = document.getElementById('partnerPermsCheckboxes');
    if (permsEl && typeof PartnerPerms !== 'undefined' && !permsEl.dataset.filled) {
      permsEl.innerHTML = PartnerPerms.renderCheckboxesHtml('partnerPermsCheckboxes');
      permsEl.dataset.filled = '1';
    }
    if (typeof PartnerPerms !== 'undefined') PartnerPerms.ensureTeamPermsUi('partnerTeamPermsCheckboxes');

    _partnerSetVal('partnerRecordId', '');
    _partnerSetVal('partnerUserId', '');
    _partnerSetVal('partnerCnpj', '');
    _partnerCnpjOnOpen = '';
    _setPartnerCnpjStatus('', '');
    _partnerSetVal('partnerRazao', '');
    _partnerSetVal('partnerRepresentante', '');
    _partnerSetVal('partnerCpfRepresentante', '');
    _wirePartnerCpfRepresentante();
    _partnerSetVal('partnerEndereco', '');
    _partnerSetVal('partnerContato', '');
    _partnerSetVal('partnerEmail', '');
    _partnerSetVal('partnerSenha', 'Blu@2025');
    _partnerSetVal('partnerSimples', 'nao');
    _partnerSetVal('partnerRetencaoIrrf', '0');
    _partnerSetVal('partnerTaxaSaque', '10');
    _partnerSetVal('partnerFuncLimite', '');
    _partnerSetVal('partnerStatus', 'analise');
    if (typeof PartnerPerms !== 'undefined') PartnerPerms.fillCommissionTierForm({});
    _partnerSetVal('partnerCompliance', 'nao');
    const credEl = document.getElementById('partnerCredito');
    if (credEl) credEl.checked = false;
    _partnerSetVal('partnerPixType', 'cnpj');
    _partnerSetVal('partnerPixKey', '');
    _partnerSetVal('partnerConsultaScoreResult', '');
    _partnerSetVal('partnerConsultaCertidaoTjResult', '');
    _resetPartnerAttachments();
    await _populatePartnerComercialSelect('');
    _partnerSetVal('partnerModalTitle', ' Cadastrar parceiro');
    let fetchRepOnOpen = false;

    if (partnerId) {
      const p = await DB.getPartner(partnerId);
      if (!p) { showToast('Parceiro não encontrado.', 'error'); return; }
      p.meta = _parsePartnerJsonField(p.meta, {});
      p.permissions = _parsePartnerJsonField(p.permissions, {});
      const u = p.user_id ? await DB.getUser(p.user_id, true) : null;
      _partnerSetVal('partnerRecordId', p.id);
      _partnerSetVal('partnerUserId', p.user_id || '');
      _partnerSetVal('partnerCnpj', _formatCnpj(p.cnpj || ''));
      _partnerSetVal('partnerRazao', p.razao_social || '');
      _partnerSetVal('partnerRepresentante', p.meta?.representante_legal || '');
      _partnerSetVal('partnerEndereco', p.endereco || '');
      _partnerSetVal('partnerContato', p.contato || '');
      _partnerSetVal('partnerEmail', p.email || u?.email || '');
      _partnerSetVal('partnerSenha', u?.password || '');
      _partnerSetVal('partnerModalTitle', ' Editar parceiro');
      if (typeof PartnerPerms !== 'undefined') {
        PartnerPerms.fillForm('partnerPermsCheckboxes', p.permissions);
      }
      _fillPartnerMetaForm(p.meta || {});
      if (p.meta?.comercial_id) await _populatePartnerComercialSelect(p.meta.comercial_id);
      if (!p.meta?.bank?.pix_key && p.cnpj) {
        _partnerSetVal('partnerPixKey', _formatCnpj(p.cnpj));
      }
      _partnerCnpjOnOpen = String(p.cnpj || '').replace(/\D/g, '');
      const repMissing = !String(p.meta?.representante_legal || document.getElementById('partnerRepresentante')?.value || '').trim();
      fetchRepOnOpen = repMissing;
      if (fetchRepOnOpen) {
        _setPartnerCnpjStatus('Buscando sócio na Receita (consulta básica)…', 'muted');
      } else {
        _setPartnerCnpjStatus('', '');
      }
    } else if (typeof PartnerPerms !== 'undefined') {
      PartnerPerms.fillForm('partnerPermsCheckboxes', PartnerPerms.DEFAULT);
    }
    openModal('partnerModal');
    if (fetchRepOnOpen && _partnerCnpjOnOpen) {
      let filledFromCache = false;
      if (typeof DB.getCnpjFonteCache === 'function') {
        try {
          const cached = await DB.getCnpjFonteCache(_partnerCnpjOnOpen);
          if (cached) {
            _applyFonteDataToPartnerForm(cached, true);
            const repOk = String(document.getElementById('partnerRepresentante')?.value || '').trim();
            if (repOk) {
              _setPartnerCnpjStatus('Dados carregados do cadastro salvo (sem nova consulta).', 'success');
              filledFromCache = true;
            }
          }
        } catch (_) { /* segue */ }
      }
      if (!filledFromCache) {
        await _onPartnerCnpjLookup({ forceOnline: true, silent: true });
      }
    }
  } catch (err) {
    console.error('[openPartnerModal]', err);
    showToast('Erro ao abrir parceiro: ' + (err.message || 'tente novamente'), 'error');
  }
}
window.openPartnerModal = openPartnerModal;
window.savePartner = savePartner;
window.partnerToggleActive = partnerToggleActive;
window.partnerActivate = partnerActivate;

async function savePartner() {
  if (!_canManagePartnersHub()) return;
  const recordId = document.getElementById('partnerRecordId').value;
  const userId   = document.getElementById('partnerUserId').value;
  const cnpj     = document.getElementById('partnerCnpj').value.trim();
  const razao    = document.getElementById('partnerRazao').value.trim();
  const endereco = document.getElementById('partnerEndereco').value.trim();
  const contato  = document.getElementById('partnerContato').value.trim();
  const email    = document.getElementById('partnerEmail').value.trim().toLowerCase();
  const senha    = document.getElementById('partnerSenha').value;
  const perms    = PartnerPerms.readForm('partnerPermsCheckboxes');

  if (!razao || !email) { showToast('Razão social e e-mail são obrigatórios.', 'warning'); return; }
  if (!recordId && !senha) { showToast('Defina uma senha inicial.', 'warning'); return; }

  const meta = _partnerMetaFromForm();
  const cnpjDigits = cnpj.replace(/\D/g, '');
  if (cnpjDigits.length === 14) {
    const partners = await DB.getPartners().catch(() => []);
    const dup = (partners || []).find(p =>
      String(p.cnpj || '').replace(/\D/g, '') === cnpjDigits && p.id !== recordId
    );
    if (dup) { showToast('Este CNPJ já está cadastrado para outro parceiro.', 'error'); return; }
  }

  if (!recordId) {
    const missing = _PARTNER_DOC_REQUIRED.filter(k => !meta.attachments?.[k]);
    if (missing.length) {
      showToast('Anexe os documentos obrigatórios: termo login, contrato social, compliance e RG do representante.', 'warning');
      return;
    }
  }

  const isActive = meta.status === 'ativo' && meta.compliance_aprovado;
  const prevPartner = recordId ? await DB.getPartner(recordId).catch(() => null) : null;
  if (prevPartner?.meta) {
    const prevAtt = _partnerAttachmentsMap(
      typeof prevPartner.meta === 'string'
        ? (() => { try { return JSON.parse(prevPartner.meta); } catch (_) { return {}; } })().attachments
        : prevPartner.meta.attachments
    );
    Object.keys(prevAtt).forEach((k) => {
      if (!meta.attachments[k] && prevAtt[k]) meta.attachments[k] = prevAtt[k];
    });
  }
  const wasActive = prevPartner?.meta?.status === 'ativo' && prevPartner?.active !== false;

  showLoading('Salvando parceiro...');
  try {
    let uid = userId;
    const representante = document.getElementById('partnerRepresentante')?.value?.trim() || '';
    const loginName = razao || representante || contato;

    if (uid) {
      const upd = {
        name: loginName,
        email,
        department: 'Parceiro',
        role: 'parceiro',
        active: isActive,
      };
      if (senha) upd.password = senha;
      if (meta.bank?.pix_key && typeof WithdrawalRules !== 'undefined') {
        await WithdrawalRules.savePaymentProfile(uid, {
          method: 'pix',
          pix: { type: meta.bank.pix_type || 'cnpj', key: meta.bank.pix_key },
          bank: {},
        });
      }
      await DB.updateUser(uid, upd);
    } else {
      const dup = await DB.findUserByIdentifier(email);
      if (dup) { showToast('E-mail já cadastrado.', 'error'); return; }
      const nu = await DB.addUser({
        name: loginName,
        email,
        password: senha,
        department: 'Parceiro',
        role: 'parceiro',
        admin_id: null,
        balance: 0,
        points: 0,
        active: isActive,
      });
      uid = nu.id;
      if (meta.bank?.pix_key && typeof WithdrawalRules !== 'undefined') {
        await WithdrawalRules.savePaymentProfile(uid, {
          method: 'pix',
          pix: { type: meta.bank.pix_type || 'cnpj', key: meta.bank.pix_key },
          bank: {},
        });
      }
    }

    await DB.savePartner({
      id: recordId || undefined,
      user_id: uid,
      cnpj,
      razao_social: razao,
      endereco,
      contato,
      email,
      permissions: perms,
      meta,
      active: isActive,
    });

    if (cnpjDigits.length === 14 && representante && typeof DB.saveCnpjFonteCache === 'function') {
      const cpfRep = String(document.getElementById('partnerCpfRepresentante')?.value || '').replace(/\D/g, '');
      if (cpfRep.length === 11) {
        await DB.saveCnpjFonteCache({
          cnpj: cnpjDigits,
          razao_social: razao,
          representante_legal: representante,
          cpf_representante: cpfRep,
          endereco,
          contato,
          email,
        }, 'cadastro_parceiro').catch(() => null);
      }
    }

    closeModal('partnerModal');
    if (isActive) {
      showToast(`Parceiro "${razao}" salvo e ativo!`, 'success');
    } else {
      showToast(`Parceiro "${razao}" salvo em análise. Ative em RH → Cadastrar Parceiro.`, 'success', 7000);
    }
    if (typeof invalidateSouBluCaches === 'function') invalidateSouBluCaches();
    if (typeof refreshPartnerRootIdsCache === 'function') await refreshPartnerRootIdsCache();
    if (window.PartnerOps) PartnerOps.invalidate();
    await Promise.all([renderPartnersPanel(), renderMasterPanel()]);
  } catch (err) {
    console.error('[savePartner]', err);
    showToast('Erro ao salvar: ' + (err.message || 'tente novamente'), 'error');
  } finally { hideLoading(); }
}

async function partnerActivate(partnerId) {
  if (!_canManagePartnersHub()) return;
  const p = await DB.getPartner(partnerId);
  if (!p) { showToast('Parceiro não encontrado.', 'error'); return; }
  if (!confirm(`Ativar o parceiro "${p.razao_social || p.email}"?\n\nO login do gestor será liberado.`)) return;
  showLoading('Ativando parceiro...');
  try {
    const meta = { ...(p.meta || {}), status: 'ativo', compliance_aprovado: true };
    await DB.savePartner({ ...p, active: true, meta });
    if (p.user_id) await DB.updateUser(p.user_id, { active: true });
    showToast('Parceiro ativado! O gestor já pode entrar no sistema.', 'success');
    if (window.PartnerOps) PartnerOps.invalidate();
    if (typeof invalidateSouBluCaches === 'function') invalidateSouBluCaches();
    await renderPartnersPanel();
  } catch (e) {
    console.error('[partnerActivate]', e);
    showToast('Erro ao ativar: ' + (e.message || 'tente novamente'), 'error');
  } finally { hideLoading(); }
}

async function partnerToggleActive(partnerId) {
  const p = await DB.getPartner(partnerId);
  if (!p) return;
  const meta = { ...(p.meta || {}) };
  const live = meta.status === 'ativo' && p.active !== false;
  const next = !live;
  showLoading();
  try {
    const newMeta = {
      ...meta,
      status: next ? 'ativo' : 'inativo',
      compliance_aprovado: next ? true : !!meta.compliance_aprovado,
    };
    await DB.savePartner({ ...p, active: next, meta: newMeta });
    if (p.user_id) await DB.updateUser(p.user_id, { active: next });
    showToast(next ? 'Parceiro ativado.' : 'Parceiro desativado.', 'info');
    if (window.PartnerOps) PartnerOps.invalidate();
    await renderPartnersPanel();
  } catch (e) {
    showToast('Erro: ' + (e.message || ''), 'error');
  } finally { hideLoading(); }
}

function _masterUserOrderWdCounts(userId, allOrders, allWds) {
  const ords = allOrders.filter(o => o.employee_id === userId);
  const wds = allWds.filter(w => w.employee_id === userId);
  const wdPend = wds.filter(w => ['solicitado', 'aprovado_master', 'aprovado_financeiro'].includes(w.status)).length;
  const wdPaid = wds.filter(w => w.status === 'pago').length;
  return { ords: ords.length, wdPend, wdPaid, wds: wds.length };
}

function _masterUserIsActive(user) {
  if (typeof DB !== 'undefined' && typeof DB._isUserActive === 'function') return DB._isUserActive(user);
  if (!user) return false;
  const email = String(user.email || '').toLowerCase();
  if (email.endsWith('@deleted.local') || /^deleted_/.test(email)) return false;
  if (/\(removido\)\s*$/i.test(String(user.name || ''))) return false;
  if (user.deleted_at) return false;
  const a = user.active;
  return !(a === false || a === 0 || a === '0' || a === 'false');
}

function _masterMetricChipsHtml(user, allOrders, allWds) {
  const pts = userPts(user);
  const { ords, wdPend } = _masterUserOrderWdCounts(user.id, allOrders, allWds);
  const active = _masterUserIsActive(user);
  return `<div class="master-metric-chips">
    <span class="master-chip master-chip--pts"><strong>${pts.toLocaleString('pt-BR')}</strong> pts</span>
    <span class="master-chip">${ords} pedido${ords !== 1 ? 's' : ''}</span>
    <span class="master-chip${wdPend ? ' master-chip--warn' : ''}">${wdPend} saque${wdPend !== 1 ? 's' : ''} pend.</span>
    <span class="master-chip">${active ? '● Ativo' : '○ Inativo'}</span>
  </div>`;
}

function _masterRoleHint(role) {
  const hints = {
    financeiro: 'Aprova saques e operações financeiras no painel.',
    financial: 'Aprova saques e operações financeiras no painel.',
    rh: 'Gestão de pessoas, feedbacks e cadastros de RH.',
    desenvolvedor: 'Suporte técnico, integrações e manutenção do sistema.',
    gerente: 'Visão gerencial — equipes, metas e relatórios.',
    master: 'Acesso total ao painel administrativo.',
    fundador: 'Proprietário — acesso completo à plataforma.',
    supervisor: 'Líder de equipe de vendas — gerencia funcionários vinculados.',
    sup_backoffice: 'Coordena equipe de backoffice vinculada.',
    portaria: 'Recepção — painel dos sonhos, bolão, loja e abertura de chamados.',
  };
  return hints[role] || 'Usuário cadastrado no sistema SOU+BLU.';
}

function _renderMasterSoloBody(user, allOrders, allWds) {
  const pts = userPts(user);
  const { ords, wdPend, wdPaid } = _masterUserOrderWdCounts(user.id, allOrders, allWds);
  const canPoints = ['employee', 'vendedor', 'backoffice', 'sup_backoffice', 'desenvolvedor', 'fundador'].includes(user.role);
  return `
    <div class="stat-grid master-user-stats">${[
      statCardHtml({ icon: 'balance', color: 'green', label: canPoints ? 'Saldo / Pontos' : 'Saldo', value: pts.toLocaleString('pt-BR'), valueStyle: 'font-size:18px;' }),
      statCardHtml({ icon: 'orders', color: 'yellow', label: 'Pedidos', value: ords, sub: ords ? 'do usuário' : 'nenhum pedido' }),
      statCardHtml({ icon: 'withdrawals', color: 'orange', label: 'Saques pend.', value: wdPend }),
      statCardHtml({ icon: 'chart', color: 'blue', label: 'Saques pagos', value: wdPaid }),
    ].join('')}</div>
    <div class="master-user-detail">
      <p class="master-user-detail__hint">${_masterRoleHint(user.role)}</p>
      <dl class="master-user-detail__grid">
        <div><dt>Departamento</dt><dd>${user.department || '—'}</dd></div>
        <div><dt>Matrícula</dt><dd>${user.matricula || '—'}</dd></div>
        <div><dt>E-mail</dt><dd class="master-user-detail__email" title="${user.email || ''}">${user.email || '—'}</dd></div>
        <div><dt>Perfil</dt><dd>${user.role || '—'}</dd></div>
      </dl>
    </div>`;
}

/** Master/fundador e desenvolvedor podem trocar a foto de outros membros pelo Painel Master. */
function _canEditMemberPhotosMaster() {
  return IS_MASTER || IS_FUNDA || IS_DESENVOLVEDOR;
}

/** Avatar clicável (Painel Master): mostra um selo de câmera sobre o avatar pra deixar claro que dá pra clicar. */
function _masterAvatarCellHtml(user, size) {
  const canEdit = _canEditMemberPhotosMaster() && !!user?.id;
  if (!canEdit) return avatarHtml(user?.name, size, user?.photo_url || '');
  const targetId = String(user.id).replace(/'/g, '');
  const onClickJs = `_masterTriggerPhotoUpload('${targetId}')`;
  const src = typeof resolvePhotoUrl === 'function' ? resolvePhotoUrl(user?.photo_url) : String(user?.photo_url || '').trim();
  const ini = getInitials(user?.name);
  const bg = avatarColor(user?.name);
  const inner = src
    ? `<img src="${typeof _escAttr === 'function' ? _escAttr(src) : src}" class="avatar ${size}" style="object-fit:cover;border-radius:50%;" onerror="this.outerHTML='<div class=&quot;avatar ${size}&quot; style=&quot;background:${bg}&quot;>${ini}</div>'">`
    : `<div class="avatar ${size}" style="background:${bg};">${ini}</div>`;
  const badge = size === 'avatar-lg' ? 20 : 15;
  const icon = Math.round(badge * 0.6);
  return `<span class="master-avatar-edit" onclick="${onClickJs}" title="Trocar foto" style="position:relative;display:inline-flex;cursor:pointer;flex-shrink:0;">
    ${inner}
    <span style="position:absolute;right:-2px;bottom:-2px;width:${badge}px;height:${badge}px;background:var(--color-primary);border-radius:50%;display:flex;align-items:center;justify-content:center;border:2px solid var(--color-surface);">
      <svg xmlns="http://www.w3.org/2000/svg" width="${icon}" height="${icon}" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>
    </span>
  </span>`;
}

let _masterPhotoUploadTargetId = null;

function _masterTriggerPhotoUpload(userId) {
  if (!userId || !_canEditMemberPhotosMaster()) return;
  _masterPhotoUploadTargetId = userId;
  document.getElementById('masterMemberPhotoInput')?.click();
}

async function _masterUploadMemberPhoto(input) {
  const file = input.files[0];
  const targetId = _masterPhotoUploadTargetId;
  input.value = '';
  if (!file || !targetId || !_canEditMemberPhotosMaster()) return;
  if (file.size > 3 * 1024 * 1024) { showToast('Imagem muito grande. Máx: 3MB.', 'warning'); return; }
  showLoading('Salvando foto...');
  try {
    const url = await uploadImage(file, 'profile-photos', targetId);
    await DB.updateUser(targetId, { photo_url: url });
    _cacheDel?.('users');
    await renderMasterPanel();
    showToast('Foto atualizada.', 'success');
  } catch (e) {
    console.error(e);
    showToast('Erro ao salvar foto.', 'error');
  } finally {
    hideLoading();
    _masterPhotoUploadTargetId = null;
  }
}

function _masterUserActionsHtml(user) {
  const escName = String(user.name || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  const uid = String(user.id || '').replace(/'/g, '');
  const canDelete = IS_FUNDA ? user.role !== 'fundador' : (user.role !== 'master' && user.role !== 'fundador');
  const isActive = _masterUserIsActive(user);
  return `<div class="master-user-card__actions" data-master-actions="${uid}">
    <button type="button" class="btn btn-ghost btn-sm" data-master-act="edit" data-user-id="${uid}">Editar</button>
    <button type="button" class="btn btn-ghost btn-sm" data-master-act="toggle" data-user-id="${uid}">${isActive ? 'Desativar' : 'Ativar'}</button>
    ${canDelete ? `<button type="button" class="btn btn-ghost btn-sm" style="color:var(--color-danger);" data-master-act="delete" data-user-id="${uid}" data-user-name="${escName}" title="Excluir definitivamente">Excluir</button>` : ''}
  </div>`;
}

function _renderUserCard(user, team, allOrders, allWds, roleLabels) {
  const rl = roleLabels[user.role] || { label: user.role, cls: 'badge-muted' };
  const teamOrds = allOrders.filter(o => team.some(e => e.id === o.employee_id));
  const teamWds = allWds.filter(w => team.some(e => e.id === w.employee_id) || w.employee_id === user.id);
  const teamPts = team.reduce((s, e) => s + userPts(e), 0);
  const wdPend = teamWds.filter(w => w.status === 'solicitado').length;

  let body = '';
  if (team.length) {
    body = `
    <div class="stat-grid master-user-stats">${[
      statCardHtml({ icon: 'users', color: 'blue', label: 'Equipe', value: team.length }),
      statCardHtml({ icon: 'balance', color: 'green', label: 'Total Pontos', value: teamPts.toLocaleString('pt-BR'), valueStyle: 'font-size:18px;' }),
      statCardHtml({ icon: 'orders', color: 'yellow', label: 'Pedidos', value: teamOrds.length }),
      statCardHtml({ icon: 'withdrawals', color: 'orange', label: 'Saques', value: wdPend }),
    ].join('')}</div>
    <div class="master-team-grid">
      ${team.map(e => {
        const ptsBtn = (typeof canSouBluManagePoints === 'function' && canSouBluManagePoints(e))
          ? `<button class="btn btn-primary btn-sm" onclick="quickAddPoints('${e.id}','${e.name.replace(/'/g, "\\'")}')">Pontos</button>`
          : '';
        return `
        <div class="master-team-member">
          ${_masterAvatarCellHtml(e, 'avatar-sm')}
          <div class="master-team-member__info">
            <div class="master-team-member__name" title="${String(e.name || '').replace(/"/g, '&quot;')}">${e.name}</div>
            <div class="master-team-member__sub">${e.department || '—'} · ${formatCurrency(userPts(e), e)}</div>
          </div>
          <div class="master-team-member__actions">
            ${ptsBtn}
            <button type="button" class="btn btn-ghost btn-sm" data-master-act="edit" data-user-id="${e.id}">Editar</button>
            <button type="button" class="btn btn-ghost btn-sm master-team-member__del" data-master-act="delete" data-user-id="${e.id}" data-user-name="${e.name.replace(/'/g, "\\'")}" title="Excluir">Excluir</button>
          </div>
        </div>`;
      }).join('')}
    </div>`;
  } else if (user.role === 'supervisor') {
    body = `
    <div class="stat-grid master-user-stats">${[
      statCardHtml({ icon: 'users', color: 'blue', label: 'Equipe', value: 0, sub: 'nenhum vinculado' }),
      statCardHtml({ icon: 'balance', color: 'green', label: 'Pontos equipe', value: '0' }),
      statCardHtml({ icon: 'orders', color: 'yellow', label: 'Pedidos', value: 0 }),
      statCardHtml({ icon: 'withdrawals', color: 'orange', label: 'Saques', value: 0 }),
    ].join('')}</div>
    <p style="font-size:13px;color:var(--color-text-muted);margin:0;padding:10px 14px;background:var(--color-surface-2);border-radius:var(--radius-md);">Nenhum funcionário nesta equipe ainda. Crie funcionários e vincule a este supervisor.</p>`;
  } else {
    body = _renderMasterSoloBody(user, allOrders, allWds);
  }

  return `
  <div class="card card-padded master-user-card">
    <div class="master-user-card__head">
      ${_masterAvatarCellHtml(user, 'avatar-lg')}
      <div class="master-user-card__identity">
        <div class="master-user-card__name">
          <span>${user.name}</span>
          <span class="badge ${rl.cls}">${rl.label}</span>
          ${user.active === false ? '<span class="badge badge-danger">Inativo</span>' : ''}
        </div>
        <div class="master-user-card__sub">${user.email || '—'} · ${user.matricula || '—'} · ${user.department || '—'}</div>
      </div>
      <div class="master-user-card__metrics">${_masterMetricChipsHtml(user, allOrders, allWds)}</div>
      ${_masterUserActionsHtml(user)}
    </div>
    <div class="master-user-card__body">${body}</div>
  </div>`;
}

function _renderMasterUserSection(title, users, allOrders, allWds, roleLabels) {
  if (!users.length) return '';
  const heading = `<h3 style="font-family:var(--font-display);font-weight:800;font-size:15px;margin:20px 0 12px;color:var(--color-text-muted);">${title}</h3>`;
  if (users.length === 1) {
    return heading + _renderUserCard(users[0], [], allOrders, allWds, roleLabels);
  }
  const rows = users.map(u => {
    const rl = roleLabels[u.role] || { label: u.role, cls: 'badge-muted' };
    return `
    <div class="master-user-row">
      ${_masterAvatarCellHtml(u, 'avatar-sm')}
      <div class="master-user-row__main">
        <div class="master-user-row__name">
          <span>${u.name}</span>
          <span class="badge ${rl.cls}">${rl.label}</span>
          ${u.active === false ? '<span class="badge badge-danger">Inativo</span>' : ''}
        </div>
        <div class="master-user-row__sub">${u.email || '—'} · ${u.matricula || '—'} · ${u.department || '—'}</div>
      </div>
      <div class="master-user-row__metrics">${_masterMetricChipsHtml(u, allOrders, allWds)}</div>
      ${_masterUserActionsHtml(u)}
    </div>`;
  }).join('');
  return `${heading}<div class="card master-user-group"><div class="master-user-group__rows">${rows}</div></div>`;
}

/* ── Modal criar / editar usuário ── */
async function openCreateUserModal() {
  document.getElementById('masterUserModalTitle').textContent = ' Criar Usuário';
  document.getElementById('masterUserId').value    = '';
  document.getElementById('masterUserName').value  = '';
  document.getElementById('masterUserEmail').value = '';
  document.getElementById('masterUserMat').value   = '';
  document.getElementById('masterUserPwd').value   = '123456';
  document.getElementById('masterUserRole').value  = 'supervisor';
  document.getElementById('masterUserDept').value  = 'Vendas';
  document.getElementById('masterUserPts').value   = '0';
  onMasterRoleChange('supervisor');
  await _populateMasterTeamSelect('');
  openModal('masterUserModal');
}

async function masterEditUser(id) {
  if (!id) return;
  if (typeof unlockUiOverlays === 'function') unlockUiOverlays();
  const u = await DB.getUser(id, true); if (!u) {
    showToast('Usuário não encontrado.', 'error');
    return;
  }

  // Rede parceira: edita no fluxo de equipe do parceiro (não manda para o RH).
  let partnerRoot = u.partner_root_id || null;
  if (!partnerRoot && u.admin_id) {
    const boss = await DB.getUser(u.admin_id).catch(() => null);
    if (boss?.role === 'parceiro') partnerRoot = boss.id;
  }
  if (!partnerRoot && u.role === 'parceiro') partnerRoot = u.id;
  if (partnerRoot && (IS_MASTER || IS_FUNDA || IS_GERENTE || IS_RH || IS_FINANCIAL)) {
    _empPartnerRootOverride = String(partnerRoot);
    window._keepPartnerTeamOverride = true;
    document.querySelectorAll('.section').forEach((s) => s.classList.remove('active'));
    document.getElementById('secEmployees')?.classList.add('active');
    await renderEmployeesTable();
    await editEmployee(id);
    return;
  }

  // Painel Master: edita sempre no modal local (não redireciona para o RH).
  const modal = document.getElementById('masterUserModal');
  if (!modal) {
    showToast('Modal de edição não encontrado. Recarregue (Ctrl+F5).', 'error');
    return;
  }
  document.getElementById('masterUserModalTitle').textContent = ' Editar Usuário';
  document.getElementById('masterUserId').value    = u.id;
  document.getElementById('masterUserName').value  = u.name;
  document.getElementById('masterUserEmail').value = u.email;
  document.getElementById('masterUserMat').value   = u.matricula || '';
  document.getElementById('masterUserPwd').value   = u.password || '';
  const roleSel = document.getElementById('masterUserRole');
  if (roleSel && u.role && ![...roleSel.options].some((o) => o.value === u.role)) {
    const opt = document.createElement('option');
    opt.value = u.role;
    opt.textContent = u.role;
    roleSel.appendChild(opt);
  }
  document.getElementById('masterUserRole').value  = u.role;
  document.getElementById('masterUserDept').value  = u.department || 'Vendas';
  document.getElementById('masterUserPts').value   = u.points || u.balance || 0;
  onMasterRoleChange(u.role);
  await _populateMasterTeamSelect(u.admin_id || '');
  openModal('masterUserModal');
}

function onMasterRoleChange(role) {
  const isTeamMember = ['employee', 'vendedor', 'backoffice'].includes(role);
  const isTeamLeader = ['supervisor', 'sup_backoffice'].includes(role);
  const canHavePoints = ['employee','vendedor','backoffice','sup_backoffice','desenvolvedor','fundador'].includes(role);
  document.getElementById('masterUserPtsGroup').style.display  = canHavePoints ? '' : 'none';
  const teamGrp = document.getElementById('masterUserTeamGroup');
  if (teamGrp) {
    teamGrp.style.display = isTeamMember ? '' : 'none';
    const lbl = teamGrp.querySelector('label');
    if (lbl) {
      lbl.innerHTML = isTeamLeader
        ? 'Equipe <small style="text-transform:none;font-weight:400;">(líder — vincule membros pelo campo abaixo ao editar vendedores/backoffice)</small>'
        : 'Equipe / Líder responsável <small style="text-transform:none;font-weight:400;">(supervisor ou sup. backoffice)</small>';
    }
  }
  const leaderHint = document.getElementById('masterUserLeaderHint');
  if (leaderHint) leaderHint.style.display = isTeamLeader ? '' : 'none';
  // Departamento sugerido
  const deptSel = document.getElementById('masterUserDept');
  const deptMap = {
    financial:'Financeiro', financeiro:'Financeiro',
    supervisor:'Supervisor', sup_backoffice:'Backoffice',
    backoffice:'Backoffice', rh:'RH', vendedor:'Vendas',
    desenvolvedor:'Desenvolvimento', portaria:'Portaria',
    gerente:'Administração'
  };
  if (deptMap[role]) deptSel.value = deptMap[role];
}

async function _populateMasterTeamSelect(selected) {
  if (typeof DB.clearAllUsersCache === 'function') DB.clearAllUsersCache();
  const leaders = (await DB.getAllUsers(true)).filter(u => {
    const a = u?.active;
    const active = !(a === false || a === 0 || a === '0' || a === 'false');
    return active && ['supervisor', 'parceiro', 'sup_backoffice'].includes(String(u.role || '').toLowerCase());
  });
  const sel = document.getElementById('masterUserTeam');
  const roleTag = (r) => ({
    parceiro: 'Parceiro',
    sup_backoffice: 'Sup. Backoffice',
    supervisor: 'Supervisor',
  }[r] || '');
  sel.innerHTML = `<option value="">— Sem líder de equipe —</option>` +
    leaders.map(s => {
      const tag = roleTag(s.role);
      return `<option value="${s.id}" ${s.id === selected ? 'selected' : ''}>${tag ? tag + ' — ' : ''}${s.name} (${s.department || '—'})</option>`;
    }).join('');
}

async function saveMasterUser() {
  const id   = document.getElementById('masterUserId').value;
  const role = document.getElementById('masterUserRole').value;
  const name = document.getElementById('masterUserName').value.trim();
  const email= document.getElementById('masterUserEmail').value.trim();
  const pwd  = document.getElementById('masterUserPwd').value;
  const mat  = document.getElementById('masterUserMat').value.trim();
  const dept = document.getElementById('masterUserDept').value;
  const pts  = parseInt(document.getElementById('masterUserPts').value) || 0;
  const team = document.getElementById('masterUserTeam')?.value || null;

  if (!name || !email) { showToast('Nome e e-mail obrigatórios.','warning'); return; }
  if (!id && !pwd) { showToast('Senha obrigatória para novo usuário.','warning'); return; }

  const isTeamMember = ['employee', 'vendedor', 'backoffice'].includes(role);
  const isTeamLeader = ['supervisor', 'sup_backoffice'].includes(role);
  const canHavePoints = ['employee','vendedor','backoffice','sup_backoffice','desenvolvedor','fundador'].includes(role);
  try {
    const existing = id ? await DB.getUser(id) : null;
    const ptsGroupVisible = document.getElementById('masterUserPtsGroup')?.style.display !== 'none';

    const data = { name, email, department: dept, role, active: true };
    if (mat) data.matricula = mat;
    if (pwd || !id) data.password = pwd || '123456';

    if (id && existing) {
      if (isTeamMember) data.admin_id = team || null;
      else if (isTeamLeader) data.admin_id = null;
      else data.admin_id = existing.admin_id ?? null;
      if (ptsGroupVisible && canHavePoints) {
        data.balance = pts;
        data.points = pts;
      } else {
        data.balance = Number(existing.balance ?? existing.points ?? 0);
        data.points = Math.round(Number(existing.points ?? existing.balance ?? 0));
      }
    } else {
      data.admin_id = isTeamMember ? (team || null) : null;
      data.balance = canHavePoints && ['employee','vendedor','backoffice','sup_backoffice'].includes(role) ? pts : 0;
      data.points = canHavePoints && ['employee','vendedor','backoffice','sup_backoffice'].includes(role) ? pts : 0;
    }

    data.email = DB.normalizeEmail(email);
    if (await DB.isEmailTaken(data.email, id || null)) {
      const dup = await DB.getUserByEmail(data.email);
      showToast(`Este e-mail já está cadastrado${dup?.name ? ` (${dup.name})` : ''}.`, 'error');
      return;
    }

    if (id) {
      await DB.updateUser(id, data);
      showToast(`${name} atualizado!`, 'success');
    } else {
      await DB.addUser(data);
      const roleNome = {
        supervisor:'Supervisor', financial:'Financeiro', financeiro:'Financeiro',
        rh:'RH', vendedor:'Vendedor', employee:'Funcionário',
        backoffice:'Backoffice', sup_backoffice:'Sup. Backoffice',
        gerente:'Gerente',
        fundador:'Fundador',
        desenvolvedor:'Desenvolvimento / TI', portaria:'Portaria',
      }[role] || role;
      showToast(`${roleNome} "${name}" criado!`, 'success');
    }
    closeModal('masterUserModal');
    invalidateSouBluCaches();
    await Promise.all([renderMasterPanel(), renderEmployeesTable()]);
  } catch(err) {
    console.error('[saveMasterUser]', err);
    showToast(DB.formatUserDbError ? DB.formatUserDbError(err) : (err.message || 'tente novamente'), 'error');
  } finally { hideLoading(); }
}

async function masterToggleUser(id) {
  if (typeof unlockUiOverlays === 'function') unlockUiOverlays();
  const u = await DB.getUser(id, true); if (!u) { showToast('Usuário não encontrado.', 'error'); return; }
  const wasActive = _masterUserIsActive(u);
  showLoading();
  try {
    await DB.updateUser(id, { active: !wasActive });
    if (typeof invalidateSouBluCaches === 'function') invalidateSouBluCaches();
    if (typeof DB.clearAllUsersCache === 'function') DB.clearAllUsersCache();
    await renderMasterPanel();
    showToast(`${u.name} ${wasActive ? 'desativado' : 'ativado'}.`, 'info');
  } catch (err) {
    console.error('[masterToggleUser]', err);
    showToast('Erro ao alterar status: ' + (err.message || 'tente novamente'), 'error');
  } finally { hideLoading(); }
}

async function masterDeleteUser(id, name) {
  if (typeof unlockUiOverlays === 'function') unlockUiOverlays();
  const u = await DB.getUser(id, true).catch(() => null);
  const label = name || u?.name || id;
  const role = String(u?.role || '').toLowerCase();
  if (role === 'fundador' || role === 'master') {
    showToast('Não é permitido excluir master/fundador.', 'error');
    return;
  }
  if (!confirm(`Excluir "${label}"?\n\nO usuário some da lista e não consegue mais entrar.\nAs propostas e o histórico DELE CONTINUAM no sistema.`)) return;
  showLoading('Excluindo...');
  try {
    if (typeof DB.removeUserCompletely === 'function') {
      await DB.removeUserCompletely(id);
    } else {
      if (u && DB._isUserActive(u)) await DB.deleteUser(id);
      await DB.purgeInactiveUser(id);
    }
    if (typeof invalidateSouBluCaches === 'function') invalidateSouBluCaches();
    if (typeof DB.clearAllUsersCache === 'function') DB.clearAllUsersCache();
    await renderMasterPanel();
    if (document.getElementById('employeesTbody')) await renderEmployeesTable();
    showToast(`"${label}" removido. As propostas dele continuam no sistema.`, 'success');
  } catch (err) {
    console.error('[masterDeleteUser]', err);
    if (typeof DB.clearAllUsersCache === 'function') DB.clearAllUsersCache();
    await renderMasterPanel().catch(() => null);
    showToast('Erro ao excluir: ' + (err.message || 'tente novamente'), 'error');
  } finally { hideLoading(); }
}

window.masterEditUser = masterEditUser;
window.masterToggleUser = masterToggleUser;
window.masterDeleteUser = masterDeleteUser;

function _bindMasterPanelActions() {
  const box = document.getElementById('masterContent');
  if (!box || box.dataset.masterActionsBound === '1') return;
  box.dataset.masterActionsBound = '1';
  box.addEventListener('click', (ev) => {
    const btn = ev.target?.closest?.('[data-master-act]');
    if (!btn || !box.contains(btn)) return;
    ev.preventDefault();
    ev.stopPropagation();
    const act = btn.getAttribute('data-master-act');
    const uid = btn.getAttribute('data-user-id');
    const uname = btn.getAttribute('data-user-name') || '';
    if (!uid) return;
    if (act === 'edit') masterEditUser(uid);
    else if (act === 'toggle') masterToggleUser(uid);
    else if (act === 'delete') masterDeleteUser(uid, uname);
  });
}

/* ══════════════════════════════════════════════
   QUICK ADD POINTS — modal rápido de pontos
══════════════════════════════════════════════ */
async function quickAddPoints(empId, empName) {
  const emp = await DB.getUser(empId);
  if (emp && typeof canSouBluManagePoints === 'function' && !canSouBluManagePoints(emp)) {
    showToast('Rede parceira não usa pontos SOU+BLU. Use RH → Cadastrar Parceiro → Distribuir saldo (R$).', 'warning', 7000);
    return;
  }
  const saldoAtual = emp ? (emp.points||emp.balance||0) : 0;

  // Cria modal inline
  const overlay = document.createElement('div');
  overlay.id = 'quickPtsOverlay';
  overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:9999;display:flex;align-items:center;justify-content:center;';
  overlay.innerHTML = `
    <div style="background:var(--color-surface);border-radius:var(--radius-lg);padding:28px;width:380px;max-width:95vw;box-shadow:var(--shadow-xl);"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:20px;"><h3 style="font-family:var(--font-display);font-weight:800;font-size:17px;"> Pontos — ${empName}</h3><button onclick="document.getElementById('quickPtsOverlay').remove()" style="background:none;border:none;font-size:20px;cursor:pointer;color:var(--color-text-muted);"></button></div><div style="background:var(--color-surface-2);border-radius:var(--radius-md);padding:12px 16px;margin-bottom:18px;text-align:center;"><div style="font-size:12px;color:var(--color-text-muted);margin-bottom:2px;">Saldo atual</div><div style="font-size:26px;font-weight:900;font-family:var(--font-display);"> ${saldoAtual.toLocaleString('pt-BR')}</div></div><div class="form-group" style="margin-bottom:12px;"><label>Operação</label><div style="display:flex;gap:8px;"><button id="qpOpAdd" class="btn btn-primary" style="flex:1;" onclick="_qpSetOp('add')">Adicionar</button><button id="qpOpRemove" class="btn btn-outline" style="flex:1;" onclick="_qpSetOp('remove')">Remover</button><button id="qpOpSet" class="btn btn-outline" style="flex:1;" onclick="_qpSetOp('set')">Definir</button></div><input type="hidden" id="qpOperation" value="add"></div><div class="form-group" style="margin-bottom:12px;"><label>Quantidade de pontos</label><input type="number" id="qpAmount" min="1" step="1" placeholder="Ex: 100" style="width:100%;" autofocus/></div><div class="form-group" style="margin-bottom:18px;"><label>Motivo</label><input type="text" id="qpReason" placeholder="Ex: Proposta faturada" style="width:100%;"/></div><div style="display:flex;gap:10px;"><button class="btn btn-outline" style="flex:1;" onclick="document.getElementById('quickPtsOverlay').remove()">Cancelar</button><button class="btn btn-primary" style="flex:1;" onclick="_qpConfirm('${empId}')">Confirmar</button></div></div>`;
  document.body.appendChild(overlay);
  overlay.addEventListener('click', e => { if(e.target===overlay) overlay.remove(); });
}

function _qpSetOp(op) {
  document.getElementById('qpOperation').value = op;
  ['add','remove','set'].forEach(o => {
    const btn = document.getElementById('qpOp'+o.charAt(0).toUpperCase()+o.slice(1));
    if(btn) btn.className = o===op ? 'btn btn-primary' : 'btn btn-outline';
    if(btn) btn.style.flex = '1';
  });
}

async function _qpConfirm(empId) {
  const op     = document.getElementById('qpOperation').value;
  const amt    = parseFloat(document.getElementById('qpAmount').value);
  const reason = document.getElementById('qpReason').value.trim() || 'Ajuste de pontos';
  if (!amt || amt <= 0) { showToast('Informe uma quantidade válida.','warning'); return; }
  showLoading('Salvando pontos...');
  try {
    if (op==='add')         await DB.addBalance(empId, Math.round(Number(amt)), reason, ADMIN_ID, { kind: 'credito_manual', origin: 'painel_rapido', pontos_total: Math.round(Number(amt)) });
    else if (op==='remove') await DB.deductBalance(empId, amt, reason, ADMIN_ID);
    else if (op==='set')    await DB.setBalance(empId, amt, reason, ADMIN_ID);
    invalidateSouBluCaches();
    document.getElementById('quickPtsOverlay')?.remove();
    await Promise.all([
      renderMasterPanel(),
      renderDashboard(),
      populateBalanceSelect(),
      renderBalanceHistory(),
      document.getElementById('employeesTbody') ? renderEmployeesTable() : Promise.resolve(),
      document.getElementById('adminRankingList') ? renderAdminRanking() : Promise.resolve(),
    ]);
    showToast('Pontos atualizados!', 'success');
  } catch(err) {
    console.error('[quickAddPoints]', err);
    showToast('Erro ao salvar pontos: '+(err.message||'tente novamente'), 'error');
  } finally { hideLoading(); }
}

/* ══════════════════════════════════════════════
   MEU PERFIL (admin edita próprio e-mail/senha/foto)
══════════════════════════════════════════════ */
function _roleProfileLabel(role) {
  const map = {
    fundador: 'Fundador', master: 'Master', desenvolvedor: 'Desenvolvimento / TI',
    gerente: 'Gerente', gerencia: 'Gerência', admin: 'Administrador',
    financeiro: 'Financeiro', financial: 'Financeiro', supervisor: 'Supervisor',
    sup_backoffice: 'Sup. Backoffice', backoffice: 'Backoffice', rh: 'RH',
    operacional: 'Operacional', juridico: 'Jurídico', diretoria: 'Diretoria',
    ouvidoria: 'Ouvidoria', parceiro: 'Parceiro', portaria: 'Portaria',
  };
  return map[role] || 'Gestor';
}

async function renderMyProfile() {
  const masterWrap = document.getElementById('myProfileMaster');
  const employeeWrap = document.getElementById('myProfileEmployee');
  const contentEl = document.getElementById('myProfileContent');

  const me = await Auth.getCurrentUser();
  if (!me) {
    if (contentEl) contentEl.innerHTML = '<div class="card card-padded"><p class="text-muted">Sessão inválida. Faça login novamente.</p></div>';
    return;
  }

  let partnerProfileMode = me.role === 'parceiro';
  if (!partnerProfileMode && me.admin_id) {
    try {
      const sup = await DB.getUser(me.admin_id);
      if (sup?.role === 'parceiro') partnerProfileMode = true;
    } catch (_) { /* noop */ }
  }
  if (partnerProfileMode) {
    if (masterWrap) masterWrap.style.display = 'none';
    if (employeeWrap) employeeWrap.style.display = '';
  } else {
    if (masterWrap) masterWrap.style.display = '';
    if (employeeWrap) employeeWrap.style.display = '';
  }

  const toggleEl = document.getElementById('ptsToggleBlock');
  if (toggleEl) {
    toggleEl.innerHTML = '';
    toggleEl.style.display = 'none';
  }

  if (contentEl) contentEl.innerHTML = '';
  if (!partnerProfileMode) {
    const profileSubtitle = document.querySelector('#myProfileMaster .page-header-text p');
    if (profileSubtitle) profileSubtitle.textContent = 'Gerencie saldo, movimentações e dados da sua conta';
  }

  window.currentUser = me;
  currentUser = me;
  const headerEl = document.getElementById('profileHeader');
  if (headerEl) {
    headerEl.innerHTML = '<div class="card card-padded" style="padding:24px;text-align:center;color:var(--color-text-muted);">Carregando…</div>';
  }
  try {
    if (typeof renderProfile === 'function') await renderProfile();
  } catch (err) {
    console.error('[renderMyProfile]', err);
    if (headerEl) headerEl.innerHTML = '';
    showToast('Erro ao carregar Meu Perfil.', 'error');
  }
}

async function uploadAdminPhoto(input) {
  const file=input.files[0]; if(!file)return;
  if(file.size>3*1024*1024){showToast('Máx. 3MB.','warning');return;}
  showLoading('Salvando foto...');
  try {
    const url = await uploadImage(file, 'profile-photos', ADMIN_ID || Auth.getSession()?.id);
    const updated = await DB.updateUser(ADMIN_ID, { photo_url: url });
    _cacheDel?.('users');
    const me = updated || await DB.getUser(ADMIN_ID);
    if (typeof renderAdminSidebar === 'function') renderAdminSidebar(me);
    await renderMyProfile();
    showToast('Foto atualizada.', 'success');
  } catch(e){console.error(e);showToast('Erro ao salvar foto.','error');} finally{hideLoading();}
}

/* ══════════════════════════════════════════════
   FUNCIONÁRIOS
══════════════════════════════════════════════ */
function _fmtPersonName(name) {
  const n = String(name || '');
  return typeof fixMojibake === 'function' ? fixMojibake(n) : n;
}

function _sortEmpByName(rows) {
  return (rows || []).slice().sort((a, b) =>
    _fmtPersonName(a?.name || a?.nome || '').localeCompare(
      _fmtPersonName(b?.name || b?.nome || ''), 'pt-BR', { sensitivity: 'base' }
    )
  );
}

async function renderEmployeesTable() {
  if (!CAN_EMPLOYEES_PANEL || employeesManagedInRhHub()) return;
  const partnerRoot = getEffectivePartnerRootId();
  const q    = (document.getElementById('empSearch')?.value||'').toLowerCase();
  const roleShort = {
    desenvolvedor: 'Dev/TI', supervisor: 'Supervisor', sup_backoffice: 'Sup. Backoffice',
    backoffice: 'Backoffice', gerente: 'Gerente', financeiro: 'Financeiro', financial: 'Financeiro',
    rh: 'RH', operacional: 'Operacional',
    vendedor: 'Vendedor', employee: 'Funcionário', parceiro: 'Parceiro',
  };
  let emps;
  if (partnerRoot) {
    emps = await DB.getPartnerTeam(partnerRoot);
  } else if (IS_MASTER || ((IS_FINANCIAL || IS_RH) && !PARTNER_ROOT_ID)) {
    emps = typeof filterSouBluInternalUsers === 'function'
      ? filterSouBluInternalUsers(await DB.getAllEmployees())
      : await DB.getAllEmployees();
  } else if (IS_DESENVOLVEDOR) {
    const all = await DB.getAllEmployees();
    emps = all.filter(e => e.role === 'desenvolvedor' || e.department === 'Desenvolvimento');
  } else if (_isCommercialSupervisor()) {
    emps = await _getMergedTeamEmployees();
  } else if (IS_SUPERVISOR) {
    emps = await DB.getEmployeesByAdmin(ADMIN_ID);
  } else {
    emps = await DB.getEmployeesByAdmin(ADMIN_ID);
  }
  if (q) {
    emps = emps.filter(e => {
      const nm = _fmtPersonName(e.name).toLowerCase();
      return nm.includes(q) || String(e.email || '').toLowerCase().includes(q) || String(e.matricula || '').toLowerCase().includes(q);
    });
  }
  if (!partnerRoot && typeof filterSouBluInternalUsers === 'function') {
    emps = filterSouBluInternalUsers(emps);
  }
  emps = _sortEmpByName(emps);
  const maxB = Math.max(...emps.map(e => Math.max(0, userPts(e))), 1);
  const tbody = document.getElementById('employeesTbody');
  const canAddTeam = canManagePartnerTeam();
  if (!emps.length) {
    const addBtn = canAddTeam
      ? `<button class="btn btn-primary btn-sm" style="margin-left:12px;" onclick="openAddEmployeeModal()">+ Adicionar</button>`
      : '';
    tbody.innerHTML=`<tr><td colspan="7" style="text-align:center;padding:32px;color:var(--color-text-muted);">Nenhum membro na equipe.${addBtn}</td></tr>`;
    return;
  }
  const empReadOnly = (IS_SUPERVISOR && !partnerRoot) || (partnerRoot && !canAddTeam);
  const hidePartnerDelete = !!partnerRoot;
  tbody.innerHTML = emps.map(e=>{ const dispName = _fmtPersonName(e.name); return `<tr><td><div class="employee-avatar-cell">${avatarHtml(dispName,'avatar-sm',e.photo_url||'')}
      <div><div style="font-weight:700;">${dispName}</div><div style="font-size:12px;color:var(--color-text-muted);">${e.email}</div></div></div></td><td><code style="font-size:12px;background:var(--color-surface-2);padding:2px 6px;border-radius:4px;">${e.matricula}</code></td><td><span class="badge badge-muted">${e.department}${roleShort[e.role] ? ' · ' + roleShort[e.role] : ''}</span></td><td><span class="emp-pts-value" style="font-family:var(--font-display);font-weight:900;${userPts(e)<0?'color:var(--color-danger);':''}">${formatCurrency(userPts(e), e)}</span></td><td><div class="points-bar-wrap emp-pts-progress"><div class="points-bar"><div class="points-bar-fill" style="width:${userPts(e)<0?0:Math.round((userPts(e)/maxB)*100)}%;${userPts(e)<0?'background:var(--color-danger);':''}"></div></div></div></td><td>${e.active?'<span class="badge badge-success">Ativo</span>':'<span class="badge badge-danger">Inativo</span>'}</td><td><div style="display:flex;gap:6px;flex-wrap:wrap;">
      ${empReadOnly ? '<span style="font-size:12px;color:var(--color-text-muted);">Somente leitura</span>' : `
        ${(typeof canSouBluManagePoints === 'function' ? canSouBluManagePoints(e) : true) ? `<button class="btn btn-primary btn-sm" onclick="quickAddPoints('${e.id}','${dispName.replace(/'/g,"\\'")}')">Pontos</button>` : ''}<button class="btn btn-ghost btn-sm" onclick="${(roleShort[e.role] && !partnerRoot) ? `masterEditUser('${e.id}')` : `editEmployee('${e.id}')`}" title="Editar"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: middle;"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg></button><button class="btn btn-ghost btn-sm" onclick="toggleEmployee('${e.id}')">${e.active?'<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="color:var(--color-danger);vertical-align: middle;" title="Desativar"><circle cx="12" cy="12" r="10"></circle><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"></line></svg>':'<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="color:var(--color-success);vertical-align: middle;" title="Ativar"><polyline points="20 6 9 17 4 12"></polyline></svg>'}</button>${hidePartnerDelete ? '' : `<button class="btn btn-ghost btn-sm" style="color:var(--color-danger);" onclick="delEmployee('${e.id}','${dispName.replace(/'/g,"\\'")}')" title="Apagar"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="color:var(--color-danger);vertical-align: middle;"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg></button>`}
      `}
    </div></td></tr>`; }).join('');
}

function openAddEmployeeModal() {
  if (employeesManagedInRhHub()) {
    goToRhFuncionarios();
    return;
  }
  const partnerRoot = getEffectivePartnerRootId();
  if (IS_SUPERVISOR && !partnerRoot) { showToast('Supervisor não pode criar funcionários.','error'); return; }
  if (partnerRoot && !canManagePartnerTeam()) { showToast('Sem permissão para cadastrar equipe.','error'); return; }
  _wireEmpCpfLookup();
  const isPartnerTeam = !!partnerRoot;
  document.getElementById('empModalTitle').textContent = isPartnerTeam ? 'Novo membro da equipe' : 'Novo Funcionário';
  ['editEmpId','empCpf','empName','empContato','empEmail','empMatricula'].forEach(id=>document.getElementById(id).value='');
  _setEmpCpfStatus('', '');
  document.getElementById('empPassword').value='123456';
  document.getElementById('empBalance').value='0';
  _togglePartnerTeamRoleField(isPartnerTeam);
  const teamSel = document.getElementById('empTeamRole');
  if (isPartnerTeam && teamSel && typeof PartnerPerms !== 'undefined') {
    teamSel.value = 'vendedor';
    _syncEmpDeptFromTeamRole();
  } else {
    document.getElementById('empDept').value = IS_DESENVOLVEDOR ? 'Desenvolvimento' : 'Vendas';
  }
  openModal('addEmployeeModal');
}
async function editEmployee(id) {
  const partnerRoot = getEffectivePartnerRootId();
  if (IS_SUPERVISOR && !partnerRoot) { showToast('Supervisor não pode editar funcionários.','error'); return; }
  if (partnerRoot && !canManagePartnerTeam()) { showToast('Sem permissão para editar equipe.','error'); return; }
  _wireEmpCpfLookup();
  const e=await DB.getUser(id, true); if(!e)return;
  const teamRoot = partnerRoot;
  const belongs = teamRoot ? _userBelongsToPartnerRoot(e, teamRoot) : false;
  const canEdit = IS_MASTER || IS_FUNDA || IS_GERENTE
    || (teamRoot && canManagePartnerTeam() && belongs)
    || ((IS_FINANCIAL || IS_RH) && !teamRoot)
    || e.admin_id === ADMIN_ID
    || (teamRoot && e.admin_id === teamRoot);
  if (!canEdit) {
    showToast('Sem permissão para editar este funcionário.', 'warning');
    return;
  }
  document.getElementById('empModalTitle').textContent = teamRoot ? 'Editar membro da equipe' : 'Editar Funcionário';
  document.getElementById('editEmpId').value=e.id;
  document.getElementById('empCpf').value=_formatCpf(e.cpf || '');
  document.getElementById('empName').value=e.name;
  document.getElementById('empContato').value=e.phone || e.phone1 || '';
  document.getElementById('empEmail').value=e.email;
  document.getElementById('empMatricula').value=e.matricula || '';
  _setEmpCpfStatus('', '');
  document.getElementById('empPassword').value=e.password || '';
  _togglePartnerTeamRoleField(!!teamRoot);
  const teamSel = document.getElementById('empTeamRole');
  if (teamRoot && teamSel) {
    const partnerRoles = (typeof PartnerPerms !== 'undefined' && PartnerPerms.TEAM_ROLES)
      ? PartnerPerms.TEAM_ROLES.map(r => r.value)
      : ['vendedor', 'backoffice', 'operacional', 'sup_backoffice', 'rh', 'financeiro'];
    if (e.role && !partnerRoles.includes(e.role) && ![...teamSel.options].some((o) => o.value === e.role)) {
      const opt = document.createElement('option');
      opt.value = e.role;
      opt.textContent = e.role;
      teamSel.appendChild(opt);
    }
    teamSel.value = partnerRoles.includes(e.role) || e.role ? e.role : 'vendedor';
    _syncEmpDeptFromTeamRole();
  } else {
    document.getElementById('empDept').value=e.department || 'Vendas';
  }
  document.getElementById('empBalance').value=Number(e.balance||e.points||0).toFixed(2);
  openModal('addEmployeeModal');
}
async function saveEmployee() {
  const partnerRoot = getEffectivePartnerRootId();
  if (IS_SUPERVISOR && !partnerRoot) { showToast('Supervisor não pode editar funcionários.','error'); return; }
  if (partnerRoot && !canManagePartnerTeam()) { showToast('Sem permissão para salvar equipe.','error'); return; }
  const id=document.getElementById('editEmpId').value;
  const pts = parseInt(document.getElementById('empBalance').value)||0;
  let dept = document.getElementById('empDept').value;
  let role = dept === 'Vendas' ? 'vendedor' : 'employee';
  if (partnerRoot) {
    const teamSel = document.getElementById('empTeamRole');
    role = teamSel?.value || 'vendedor';
    if (role === 'financial') role = 'financeiro';
    dept = typeof PartnerPerms !== 'undefined' ? PartnerPerms.roleDept(role) : dept;
  } else if (id) {
    const existing = await DB.getUser(id, true).catch(() => null);
    if (existing?.role) role = existing.role;
  }
  const teamAdmin = partnerRoot || (((IS_FINANCIAL || IS_RH) && !partnerRoot) ? null : ADMIN_ID);
  const cpfDigits = (document.getElementById('empCpf')?.value || '').replace(/\D/g, '');
  const data={
    name:document.getElementById('empName').value.trim(),
    email:DB.normalizeEmail(document.getElementById('empEmail').value),
    matricula:document.getElementById('empMatricula').value.trim(),
    password:document.getElementById('empPassword').value,
    department:dept,
    balance:pts,
    points:pts,
    role,
    admin_id:teamAdmin,
    cpf: cpfDigits || null,
    phone: (document.getElementById('empContato')?.value || '').trim() || null,
  };
  if (partnerRoot) data.partner_root_id = partnerRoot;
  else if (id) {
    const existing = await DB.getUser(id, true).catch(() => null);
    if (existing?.partner_root_id) data.partner_root_id = existing.partner_root_id;
  }
  if(!data.name||!data.email){showToast('Nome e e-mail obrigatórios.','warning');return;}
  if (cpfDigits.length === 11) {
    const dup = typeof DB.getUserByCpf === 'function'
      ? await DB.getUserByCpf(cpfDigits).catch(() => null)
      : null;
    if (dup && dup.id !== id) {
      showToast('Este CPF já está cadastrado para outro funcionário.', 'error');
      return;
    }
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) {
    showToast('Informe um e-mail válido.', 'warning');
    return;
  }
  const partnerRootForLimit = partnerRoot || (teamAdmin && teamAdmin !== ADMIN_ID ? teamAdmin : null);
  if (!id && partnerRootForLimit) {
    const prt = await DB.getPartnerByUserId(partnerRootForLimit).catch(() => null);
    const lim = parseInt(prt?.meta?.funcionario_limite, 10) || 0;
    if (lim > 0) {
      const team = await DB.getPartnerTeam(partnerRootForLimit).catch(() => []);
      if (team.length >= lim) {
        showToast(`Limite de funcionários atingido (${lim}). Ajuste no cadastro do parceiro.`, 'error');
        return;
      }
    }
  }
  showLoading('Salvando...');
  try {
    if (await DB.isEmailTaken(data.email, id || null)) {
      const dup = await DB.getUserByEmail(data.email);
      const quem = dup?.name ? ` (${dup.name})` : '';
      showToast(`Este e-mail já está cadastrado${quem}. Use outro e-mail.`, 'error');
      return;
    }
    if(id){
      await DB.updateUser(id,data);
      showToast('Funcionário atualizado!','success');
    } else {
      await DB.addUser(data);
      showToast(partnerRoot ? 'Membro da equipe cadastrado!' : 'Funcionário cadastrado!','success');
    }
    closeModal('addEmployeeModal');
    if (typeof invalidateSouBluCaches === 'function') invalidateSouBluCaches();
    if (typeof invalidateClientsListCache === 'function') invalidateClientsListCache();
    if (window.PartnerOps) PartnerOps.invalidate();
    const refreshes = [renderEmployeesTable()];
    if (_empPartnerRootOverride && (IS_MASTER || IS_FUNDA)) refreshes.push(renderPartnersPanel());
    if (IS_MASTER || IS_FINANCIAL || IS_RH || IS_GERENTE || IS_DESENVOLVEDOR) refreshes.push(renderDashboard(), populateBalanceSelect());
    await Promise.all(refreshes);
  } catch(err) {
    console.error('[saveEmployee]', err);
    showToast(DB.formatUserDbError ? DB.formatUserDbError(err) : (err.message || 'tente novamente'), 'error');
  } finally { hideLoading(); }
}
async function toggleEmployee(id){
  if ((IS_SUPERVISOR && !PARTNER_ROOT_ID) || !canManagePartnerTeam()) { showToast('Sem permissão para alterar status.','error'); return; }
  if (IS_RH && !confirm(`Alterar status de ${(await DB.getUser(id))?.name}?`)) return;
  const e=await DB.getUser(id);if(!e)return;await DB.updateUser(id,{active:!e.active});await renderEmployeesTable();showToast(`${e.name} ${!e.active?'ativado':'desativado'}.`,'info');}
async function delEmployee(id,name){
  if (PARTNER_ROOT_ID || IS_PARCEIRO) {
    showToast('Parceiros não podem apagar membros da equipe. Desative o acesso se necessário.','warning');
    return;
  }
  if ((IS_SUPERVISOR && !PARTNER_ROOT_ID) || !canManagePartnerTeam()){showToast('Sem permissão para excluir.','error');return;}
  confirmAction(`Desativar ${name}?\n\nA conta será desativada (não apagada). Propostas permanecem.`,async()=>{
    showLoading('Desativando...');
    try{
      await DB.deleteUser(id);
      if (typeof invalidateSouBluCaches === 'function') invalidateSouBluCaches();
      await renderEmployeesTable();
      await renderDashboard();
      if (IS_MASTER||IS_GERENTE||IS_FINANCIAL||IS_RH||IS_DESENVOLVEDOR) await renderMasterPanel();
      showToast(`${name} desativado.`,'success');
    }catch(err){
      console.error('[delEmployee]',err);
      showToast('Erro ao desativar: '+(err.message||'tente novamente'),'error');
    }finally{hideLoading();}
  });
}

/* ══════════════════════════════════════════════
   SALDO
══════════════════════════════════════════════ */
async function populateBalanceSelect() {
  if (IS_SUPERVISOR) return;
  const el = document.getElementById('balanceEmployee');
  if (!el) return;
  const prevVal = el.value; // Preserve selected option during refresh

  let rows = [];
  if (IS_MASTER || IS_FINANCIAL || IS_GERENTE || IS_DESENVOLVEDOR) {
    rows = await DB.getAllUsers().catch(() => []);
  } else {
    rows = await DB.getEmployeesByAdmin(ADMIN_ID);
  }
  rows = (rows || [])
    .filter(e => e.active !== false)
    .filter(e => typeof isUserInPartnerNetworkSync !== 'function' || !isUserInPartnerNetworkSync(e))
    .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'pt-BR'));
  
  el.innerHTML =
    `<option value="">Selecione...</option>`+
    rows.map(e => {
      const pts = formatCurrency(userPts(e), e);
      const rl = e.role ? String(e.role) : '–';
      const tag = e.matricula ? e.matricula : (e.email ? e.email.split('@')[0] : e.id.slice(-6));
      return `<option value="${e.id}">${e.name} (${tag}) — ${pts} · ${rl}</option>`;
    }).join('');

  if (prevVal) {
    el.value = prevVal; // Restore selection
  }
}
async function renderBalanceHistory() {
  if (window.SOUBLU_FINANCEIRO_PAGE && typeof syncFinanceiroRoleGlobals === 'function') syncFinanceiroRoleGlobals();
  const box = document.getElementById('balanceHistory');
  if (!box) return;

  // Histórico usa a mesma regra de escopo que dashboard/pedidos (_transactionsForRole).
  let txs = [];
  try {
    txs = (IS_MASTER || IS_GERENTE || IS_FINANCIAL || IS_RH || IS_DIRETORIA)
      ? await DB.getTransactions()
      : await _transactionsForRole();
  } catch (e) {
    console.warn('[renderBalanceHistory]', e);
    txs = [];
  }

  txs = (txs || [])
    .slice()
    .sort((a, b) => new Date(b.created_at || b.date || 0) - new Date(a.created_at || a.date || 0))
    .slice(0, 30);

  if (!txs.length) {
    box.innerHTML = '<div class="text-muted text-center" style="padding:20px;">Nenhuma movimentação.</div>';
    return;
  }

  const cache = {};
  box.innerHTML = (await Promise.all(txs.map(async t => {
    if (!cache[t.employee_id]) cache[t.employee_id] = await DB.getUser(t.employee_id);
    const emp = cache[t.employee_id];
    const isCr = t.type === 'credit';
    const metaLine = typeof formatTransactionMetaLine === 'function' ? formatTransactionMetaLine(t.meta) : '';
    const subLinha = `${t.reason || '—'}${metaLine ? ' · ' + metaLine : ''} · ${timeAgo(t.created_at || t.date)}`;
    return `<div class="tx-item"><div class="tx-icon ${isCr ? 'earn' : 'spend'}">${txTypeIcon(t.type)}</div><div class="tx-info"><div class="tx-title">${emp?.name || '–'}</div><div class="tx-date">${subLinha}</div></div><div class="tx-amount ${isCr ? 'earn' : 'spend'}">${isCr ? '+' : '−'}${formatCurrency(t.amount, emp)}</div></div>`;
  }))).join('');
}

/* ══════════════════════════════════════════════
   PRODUTOS
══════════════════════════════════════════════ */
async function renderProductsTable() {
  if (IS_SUPERVISOR || IS_RH) return;
  const prods = await DB.getProducts(IS_MASTER||IS_FINANCIAL ? null : ADMIN_ID);
  const tbody = document.getElementById('productsTbody');
  if(!prods.length){tbody.innerHTML=`<tr><td colspan="7" style="text-align:center;padding:32px;color:var(--color-text-muted);">Nenhum produto. <button class="btn btn-primary btn-sm" style="margin-left:12px;" onclick="openAddProductModal()">+ Adicionar</button></td></tr>`;return;}
  tbody.innerHTML=prods.map(p=>{
    const img=p.image_url?`<img src="${p.image_url}" style="width:44px;height:44px;object-fit:cover;border-radius:8px;">`:`<span style="font-size:26px;">${p.emoji||''}</span>`;
    return`<tr><td><div style="display:flex;align-items:center;gap:10px;">${img}<div><div style="font-weight:700;font-size:14px;">${p.name}</div><div style="font-size:11px;color:var(--color-text-muted);">${(p.description||'').slice(0,40)}${(p.description||'').length>40?'…':''}</div></div></div></td><td><span class="badge badge-muted">${p.category}</span></td><td><span class="pts-orange" style="font-family:var(--font-display);font-weight:900;">${formatCurrency(p.price)}</span></td><td><span class="${p.stock===0?'text-danger':p.stock<5?'text-warning':'text-success'}" style="font-weight:700;">${p.stock} un.</span></td><td>${p.active?'<span class="badge badge-success">Ativo</span>':'<span class="badge badge-muted">Inativo</span>'}</td><td>${p.featured?'':'–'}</td><td><div style="display:flex;gap:6px;"><button class="btn btn-ghost btn-sm" onclick="editProduct('${p.id}')" title="Editar"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: middle;"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg></button><button class="btn btn-ghost btn-sm" onclick="toggleProduct('${p.id}')">${p.active?'<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="color:var(--color-danger);vertical-align: middle;" title="Desativar"><circle cx="12" cy="12" r="10"></circle><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"></line></svg>':'<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="color:var(--color-success);vertical-align: middle;" title="Ativar"><polyline points="20 6 9 17 4 12"></polyline></svg>'}</button><button class="btn btn-ghost btn-sm" style="color:var(--color-danger);" onclick="deleteProduct('${p.id}')" title="Apagar"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="color:var(--color-danger);vertical-align: middle;"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg></button></div></td></tr>`;
  }).join('');
}

function openAddProductModal(){
  _prodImgUrl='';
  document.getElementById('prodModalTitle').textContent='Novo Produto';
  document.getElementById('editProdId').value='';
  ['prodName','prodDesc','prodPrice','prodStock'].forEach(id=>document.getElementById(id).value='');
  document.getElementById('prodEmoji').value='';document.getElementById('prodCategory').value='Tecnologia';document.getElementById('prodFeatured').checked=false;
  document.getElementById('prodImagePreview').style.display='none';document.getElementById('prodImageFile').value='';
  const th=document.getElementById('prodImgThumb');if(th)th.innerHTML='<span style="font-size:32px;"></span>';
  openModal('addProductModal');
}
async function editProduct(id){
  const p=await DB.getProduct(id);if(!p)return;
  _prodImgUrl=p.image_url||'';
  document.getElementById('prodModalTitle').textContent='Editar Produto';
  document.getElementById('editProdId').value=p.id;document.getElementById('prodName').value=p.name;
  document.getElementById('prodDesc').value=p.description;document.getElementById('prodCategory').value=p.category;
  document.getElementById('prodEmoji').value=p.emoji||'';document.getElementById('prodPrice').value=(p.price||0).toFixed(2);
  document.getElementById('prodStock').value=p.stock;document.getElementById('prodFeatured').checked=p.featured;
  document.getElementById('prodImageFile').value='';
  const prev=document.getElementById('prodImagePreview'),th=document.getElementById('prodImgThumb');
  if(_prodImgUrl){prev.src=_prodImgUrl;prev.style.display='block';if(th)th.innerHTML=`<img src="${_prodImgUrl}" style="width:100%;height:100%;object-fit:cover;border-radius:8px;">`;}
  else{prev.style.display='none';if(th)th.innerHTML=`<span style="font-size:32px;">${p.emoji||''}</span>`;}
  openModal('addProductModal');
}
async function handleProductImageUpload(input){
  const file=input.files[0];if(!file)return;
  if(file.size>3*1024*1024){showToast('Máx 3MB.','warning');input.value='';return;}
  showLoading('Enviando imagem...');
  try{
    _prodImgUrl=await uploadImage(file,'product-images');
    const prev=document.getElementById('prodImagePreview'),th=document.getElementById('prodImgThumb');
    prev.src=_prodImgUrl;prev.style.display='block';
    if(th)th.innerHTML=`<img src="${_prodImgUrl}" style="width:100%;height:100%;object-fit:cover;border-radius:8px;">`;
    showToast('Imagem carregada!','success');
  }catch(e){console.error(e);showToast('Erro ao enviar.','error');}finally{hideLoading();}
}
function removeProductImage(){_prodImgUrl='';document.getElementById('prodImageFile').value='';document.getElementById('prodImagePreview').style.display='none';const th=document.getElementById('prodImgThumb');const emoji=document.getElementById('prodEmoji')?.value||'';if(th)th.innerHTML=`<span style="font-size:32px;">${emoji}</span>`;}
async function saveProduct(){
  const id=document.getElementById('editProdId').value;
  const data={name:document.getElementById('prodName').value.trim(),description:document.getElementById('prodDesc').value.trim(),category:document.getElementById('prodCategory').value,emoji:document.getElementById('prodEmoji').value||'',image_url:_prodImgUrl,price:parseFloat(document.getElementById('prodPrice').value),points_price:parseFloat(document.getElementById('prodPrice').value),stock:parseInt(document.getElementById('prodStock').value),featured:document.getElementById('prodFeatured').checked,admin_id:ADMIN_ID};
  if(!data.name||isNaN(data.price)||data.price<0||isNaN(data.stock)){showToast('Preencha os campos.','warning');return;}
  showLoading();
  try{
    if(id){await DB.updateProduct(id,data);showToast('Produto atualizado!','success');}
    else{await DB.addProduct(data);showToast('Produto cadastrado!','success');}
    closeModal('addProductModal');await renderProductsTable();await renderDashboard();
  }finally{hideLoading();}
}
async function toggleProduct(id){const p=await DB.getProduct(id);if(!p)return;await DB.updateProduct(id,{active:!p.active});await renderProductsTable();showToast(`${p.name} ${!p.active?'ativado':'desativado'}.`,'info');}
async function deleteProduct(id){
  const p=await DB.getProduct(id);
  if(!p){showToast('Produto não encontrado.','error');return;}
  confirmAction(`Excluir "${p.name}"?`,async()=>{
    showLoading();
    try{
      await DB.deleteProduct(id);
      await renderProductsTable();
      await renderDashboard();
      showToast('Produto removido.','success');
    }catch(e){
      console.error('deleteProduct',e);
      const msg=(e?.message||'').includes('23503')||/foreign key|violates/i.test(e?.message||'')
        ? 'Não foi possível excluir: existem pedidos vinculados a este produto.'
        : 'Erro ao excluir produto. Tente novamente.';
      showToast(msg,'error');
    }finally{hideLoading();}
  });
}

/* ══════════════════════════════════════════════
   PEDIDOS
══════════════════════════════════════════════ */
const STATUS_OPT=['pendente','aprovado','enviado','entregue','cancelado'];
async function renderOrdersTable(){
  const q=(document.getElementById('orderSearch')?.value||'').toLowerCase();
  let orders = await _ordersForRole();
  orders = (orders || []).slice().sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
  if(q)orders=orders.filter(o=>(o.order_code||'').toLowerCase().includes(q));
  const tbody=document.getElementById('ordersTbody');
  if(!orders.length){tbody.innerHTML=`<tr><td colspan="7" style="text-align:center;padding:24px;color:var(--color-text-muted);">Nenhum pedido.</td></tr>`;return;}
  const cache={};
  tbody.innerHTML=(await Promise.all(orders.map(async o=>{
    if(!cache[o.employee_id])cache[o.employee_id]=await DB.getUser(o.employee_id);
    const emp=cache[o.employee_id];const items=Array.isArray(o.items)?o.items:(typeof o.items==='string'?JSON.parse(o.items||'[]'):[]);
    return`<tr><td><strong>${o.order_code||o.id}</strong></td><td><div class="employee-avatar-cell">${avatarHtml(emp?.name||'–','avatar-sm',emp?.photo_url||'')}
    <div><div style="font-weight:600;font-size:13px;">${emp?.name||'Desconhecido'}</div><div style="font-size:11px;color:var(--color-text-muted);">${emp?.department||''}</div></div></div></td><td>${items.map(i=>`<span style="font-size:11px;background:var(--color-surface-2);padding:2px 7px;border-radius:4px;margin:2px;display:inline-block;">${i.name} x${i.qty}</span>`).join('')}</td><td><span class="pts-orange" style="font-family:var(--font-display);font-weight:900;">${formatCurrency(o.total_points ?? o.total_price ?? 0)}</span></td><td style="font-size:12px;color:var(--color-text-muted);">${formatDate(o.created_at)}</td><td>${orderStatusBadge(o.status)}</td><td><select style="font-size:12px;padding:4px 8px;border-radius:6px;border:1px solid var(--color-border);" onchange="changeOrderStatus('${o.id}',this.value)">${STATUS_OPT.map(s=>`<option value="${s}" ${o.status===s?'selected':''}>${s[0].toUpperCase()+s.slice(1)}</option>`).join('')}</select><button onclick="deleteOrder('${o.id}')" title="Apagar pedido" style="margin-left:6px;background:none;border:1px solid #ff4d4d;color:#ff4d4d;border-radius:6px;padding:3px 8px;cursor:pointer;font-size:12px;line-height:1.4;" onmouseover="this.style.background='#ff4d4d';this.style.color='#fff'" onmouseout="this.style.background='none';this.style.color='#ff4d4d'">Apagar</button></td></tr>`;
  }))).join('');
}
async function changeOrderStatus(id,status){await DB.updateOrderStatus(id,status);await renderOrdersTable();await updatePendingBadge();await renderDashboard();showToast(`Pedido → "${status}"`,'success');}
async function deleteOrder(id){if(!confirm('Apagar este pedido? Essa ação não pode ser desfeita.'))return;await DB.deleteOrder(id);await renderOrdersTable();await updatePendingBadge();await renderDashboard();showToast('Pedido apagado.','success');}
async function updatePendingBadge(){const orders=await _ordersForRole();const n=orders.filter(o=>o.status==='pendente').length;const b=document.getElementById('pendingBadge');if(b){b.textContent=n;b.style.display=n>0?'inline':'none';}}

/* ══════════════════════════════════════════════
   SAQUES — Dupla aprovação: Master + Financeiro
══════════════════════════════════════════════ */
let _withdrawalsPixHealthCache = null;

async function checkWithdrawalsPixHealth(force) {
  const cfg = window.SOUBLU_CONFIG || {};
  const base = String(cfg.PIX_PHP_PAY_URL || '').replace(/\?.*$/, '');
  const token = String(cfg.PIX_INTERNAL_TOKEN || '').trim();
  if (!base || !token) {
    return { ok: false, error: 'PIX_PHP_PAY_URL ou PIX_INTERNAL_TOKEN não configurados no frontend.' };
  }
  if (!force && _withdrawalsPixHealthCache) return _withdrawalsPixHealthCache;
  try {
    const res = await fetch(`${base}?action=health`, {
      method: 'GET',
      headers: { 'X-PIX-Token': token },
    });
    const data = await res.json().catch(() => ({}));
    const dbOk = data.has_database === true || data.has_supabase === true;
    const ok = res.ok && data.ok !== false && dbOk;
    _withdrawalsPixHealthCache = {
      ok,
      data,
      error: data.error || (!res.ok ? `HTTP ${res.status}` : null)
        || (!dbOk ? 'SUPABASE_SERVICE_KEY ausente em config.pix.local.php no servidor.' : null),
    };
  } catch (e) {
    _withdrawalsPixHealthCache = {
      ok: false,
      error: (e && e.message) ? e.message : String(e),
      hint: 'Crie config.pix.local.php na raiz do site (copie do .example) com SUPABASE_SERVICE_KEY e o mesmo PIX_INTERNAL_TOKEN do painel.',
    };
  }
  return _withdrawalsPixHealthCache;
}

function _renderWithdrawalsPixBanner(health) {
  const sec = document.getElementById('secWithdrawals');
  if (!sec) return;
  let el = document.getElementById('withdrawalsPixHealthBanner');
  if (!health || health.ok) {
    if (el) el.remove();
    return;
  }
  const msg = health.error || health.data?.error || 'API PIX indisponível';
  const hint = health.hint || health.data?.hint || '';
  const html = `<div id="withdrawalsPixHealthBanner" class="card card-padded" style="margin-bottom:16px;border-left:4px solid var(--color-danger);background:#fef2f2;">
    <strong style="color:var(--color-danger);">PIX / banco — atenção</strong>
    <p style="margin:8px 0 0;font-size:13px;line-height:1.5;">${msg}</p>
    ${hint ? `<p style="margin:8px 0 0;font-size:12px;color:var(--color-text-muted);">${hint}</p>` : ''}
    <p style="margin:8px 0 0;font-size:12px;">Teste no navegador: <code style="font-size:11px;">${(window.SOUBLU_CONFIG?.PIX_PHP_PAY_URL || '').replace(/\?.*$/, '')}?action=health</code> (com header X-PIX-Token).</p>
  </div>`;
  if (!el) {
    sec.insertAdjacentHTML('afterbegin', html);
  } else {
    el.outerHTML = html;
  }
}

async function renderWithdrawalsTable(){
  if (window.SOUBLU_FINANCEIRO_PAGE && typeof syncFinanceiroRoleGlobals === 'function') syncFinanceiroRoleGlobals();
  const tbody=document.getElementById('withdrawalsTbody');if(!tbody)return;
  checkWithdrawalsPixHealth(false).then(_renderWithdrawalsPixBanner).catch(() => {});
  let wds = [];
  try {
    wds = (IS_MASTER || IS_FUNDA || IS_FINANCIAL || IS_RH)
      ? await DB.getWithdrawals()
      : await DB.getWithdrawalsByAdmin(ADMIN_ID);
  } catch (e) {
    console.error('[renderWithdrawalsTable]', e);
    tbody.innerHTML=`<tr><td colspan="9" style="text-align:center;padding:24px;color:var(--color-danger);">Não foi possível carregar saques. ${e.message||e}</td></tr>`;
    return;
  }
  if(!wds.length){
    tbody.innerHTML=`<tr><td colspan="9" style="text-align:center;padding:24px;color:var(--color-text-muted);">Nenhum saque solicitado.</td></tr>`;
    return;
  }
  if (typeof DB.syncPartnerWithdrawalDebits === 'function') {
    const paidEmpIds = [...new Set(
      wds.filter(w => String(w.status || '').toLowerCase() === 'pago' || String(w.pix_status || '').toLowerCase() === 'pago')
        .map(w => w.employee_id).filter(Boolean)
    )];
    await Promise.all(paidEmpIds.map(id => DB.syncPartnerWithdrawalDebits(id).catch(() => null)));
  }
  const cfgPix = window.SOUBLU_CONFIG || {};
  const gwConfigured = !!(
    (cfgPix.PIX_GATEWAY_URL && cfgPix.PIX_GATEWAY_BEARER) ||
    (cfgPix.PIX_PHP_PAY_URL && cfgPix.PIX_INTERNAL_TOKEN)
  );
  const empCache = {};
  try {
    const allUsers = await DB.getUsers();
    (allUsers || []).forEach(u => { if (u?.id) empCache[u.id] = u; });
    if (typeof DB.getFinanceSuppliers === 'function') {
      const allSup = await DB.getFinanceSuppliers().catch(()=>[]);
      allSup.forEach(s => { if (s?.id) empCache[s.id] = { id: s.id, name: s.name, role: 'fornecedor' }; });
    }
  } catch (e) {
    console.warn('[renderWithdrawalsTable] usuários/fornecedores:', e.message);
  }
  const partnerCache = {};
  let rowsHtml = '';
  for (const w of wds) {
    try {
    let wdMeta = {};
    try { wdMeta = typeof w.notes === 'string' && w.notes.startsWith('{') ? JSON.parse(w.notes) : {}; } catch (_) { wdMeta = {}; }
    const actualEmployeeId = wdMeta.supplier_id || w.employee_id;
    const emp = empCache[actualEmployeeId] || null;
    const mOk = w.approved_by_master;
    const fOk = w.approved_by_financial;

    let empPartner = null;
    const partnerKey = emp?.admin_id || (emp?.role === 'parceiro' ? emp.id : '');
    if (partnerKey) {
      if (!Object.prototype.hasOwnProperty.call(partnerCache, partnerKey)) {
        try {
          partnerCache[partnerKey] = await DB.getPartnerByUserId(partnerKey);
        } catch (_) {
          partnerCache[partnerKey] = null;
        }
      }
      empPartner = partnerCache[partnerKey];
    }
    const orgBadge = empPartner
      ? `<span class="badge badge-info" style="font-size:10px;display:block;margin-top:4px;">Parceiro</span>`
      : '';

    // Botão Master: só aparece para master/fundador e saque não rejeitado/pago
    const btnMaster = ((IS_MASTER || IS_FUNDA) && !mOk && !['pago','rejeitado'].includes(w.status))
      ? `<button class="btn btn-success btn-sm" style="width:100%;margin-top:4px;font-size:11px;"
           onclick="approveWdMaster('${w.id}')">Aprovar</button>`
      : '';

    // Botão Financeiro: só aparece para financeiro e saque não rejeitado/pago
    const btnFin = (IS_FINANCIAL && !fOk && !['pago','rejeitado'].includes(w.status))
      ? `<button class="btn btn-success btn-sm" style="width:100%;margin-top:4px;font-size:11px;background:#2563eb;border-color:#2563eb;"
           onclick="approveWdFin('${w.id}')">Aprovar</button>`
      : '';

    // Botão rejeitar: master ou financeiro
    const btnReject = (((IS_MASTER || IS_FUNDA) || IS_FINANCIAL) && !['pago','rejeitado'].includes(w.status))
      ? `<button class="btn btn-ghost btn-sm" style="width:100%;margin-top:4px;font-size:11px;color:var(--color-danger);"
           onclick="rejectWd('${w.id}')">Rejeitar</button>`
      : '';

    // Card de aprovação — altura igual sempre com min-height fixo
    const cardStyle = (ok, cor) =>
      `border:1.5px solid ${ok?'var(--color-success)':cor||'var(--color-border)'};
       border-radius:var(--radius-md);padding:8px;text-align:center;
       background:${ok?'rgba(0,179,65,.06)':'var(--color-surface-2)'};
       width:100px;min-height:80px;display:flex;flex-direction:column;
       align-items:center;justify-content:center;gap:2px;`;

    const cardMaster = `
      <div style="${cardStyle(mOk)}"><div style="font-size:10px;font-weight:700;color:var(--color-text-muted);text-transform:uppercase;letter-spacing:.05em;">Master</div>
        ${mOk
          ? `<span style="font-size:14px;font-weight:700;color:var(--color-success);">Aprovado</span>`
          : `<span style="font-size:14px;font-weight:700;color:var(--color-text-muted);">Pendente</span>`}
        ${btnMaster}
      </div>`;

    const cardFin = `
      <div style="${cardStyle(fOk,'var(--color-info-light)')}"><div style="font-size:10px;font-weight:700;color:var(--color-text-muted);text-transform:uppercase;letter-spacing:.05em;">Financeiro</div>
        ${fOk
          ? `<span style="font-size:14px;font-weight:700;color:var(--color-success);">Aprovado</span>`
          : `<span style="font-size:14px;font-weight:700;color:var(--color-text-muted);">Pendente</span>`}
        ${btnFin}
      </div>`;

    const receiptBtn = (typeof canDownloadWdReceipt === 'function' && canDownloadWdReceipt(w))
      ? `<button type="button" class="btn btn-outline btn-sm" style="font-size:11px;white-space:nowrap;"
           onclick="downloadWdReceipt('${w.id}')" title="Baixar comprovante">Comprovante</button>`
      : `<span style="font-size:11px;color:var(--color-text-muted);">—</span>`;

    const pixNeedsBank = w.approved_by_master && w.approved_by_financial && w.status !== 'rejeitado';
    const pixConfirmed = !!(w.pix_e2e_id && String(w.pix_e2e_id).trim() && !/^mock/i.test(String(w.pix_e2e_id)));
    const refreshPixBtn = (gwConfigured && (IS_MASTER || IS_FUNDA || IS_FINANCIAL) && pixNeedsBank)
      ? `<button type="button" class="btn btn-ghost btn-sm" style="font-size:10px;margin-top:4px;padding:2px 6px;"
           onclick="refreshWdPixStatus('${w.id}')" title="Consultar status na Efi">↻ Atualizar</button>`
      : '';
    const retryPixBtn = (gwConfigured && (IS_MASTER || IS_FUNDA || IS_FINANCIAL) && pixNeedsBank && !pixConfirmed
      && String(w.pix_status || '').toLowerCase() !== 'manual' && w.status !== 'pago')
      ? `<button type="button" class="btn btn-outline btn-sm" style="font-size:10px;margin-top:4px;padding:2px 6px;"
           onclick="retryWdPixPay('${w.id}')" title="Enviar PIX de novo para o banco">↻ Reenviar PIX</button>`
      : '';

    const btnManualPaid = ((IS_MASTER || IS_FUNDA || IS_FINANCIAL)
        && !['pago', 'rejeitado'].includes(w.status)
        && !pixConfirmed
        && String(w.pix_status || '').toLowerCase() !== 'manual')
      ? `<button type="button" class="btn btn-outline btn-sm" style="width:100%;margin-top:4px;font-size:11px;border-color:#0d9488;color:#0f766e;"
           onclick="markWdManuallyPaid('${w.id}')"
           title="Já pagou fora do sistema? Marca como aprovado/pago sem enviar PIX automático">Pago manual</button>`
      : '';

    const pixBankCell = `${typeof pixWdStatusBadge === 'function' ? pixWdStatusBadge(w) : '—'}${refreshPixBtn}${retryPixBtn}`;

    const irpfTax = Number(wdMeta.irpf_tax || 0);
    const irpjTax = Number(wdMeta.irpj_tax || 0);
    const payType = String(w.method || wdMeta.payment_method || 'pix').toLowerCase();
    const typeLbl = payType.includes('conta') ? 'CONTA CORRENTE' : String(w.pix_key_type || 'pix').toUpperCase();
    const debitoPending = !!wdMeta.account_debito_pending;
    const debitoAmt = Number(wdMeta.account_debito_amount || 0);
    const trStyle = debitoPending
      ? ' style="background:rgba(220,38,38,.12);outline:1px solid rgba(220,38,38,.35);"'
      : '';
    const debitoBadge = debitoPending
      ? `<div style="font-size:10px;font-weight:700;color:#b91c1c;margin-top:4px;" title="Colaborador sacou sem descontar débitos em aberto">⚠ Débito em conta${debitoAmt > 0 ? ' · ' + formatMoney(debitoAmt) : ''}</div>`
      : '';

    rowsHtml += `<tr${trStyle}><td><div class="employee-avatar-cell">
        ${avatarHtml(emp?.name||'–','avatar-sm',emp?.photo_url||'')}
        <div style="font-size:13px;font-weight:600;">${emp?.name||'–'}</div>
        ${orgBadge}${debitoBadge}
      </div></td><td><span class="pts-orange" style="font-family:var(--font-display);font-weight:900;">
        ${formatCurrency(w.amount, emp)}
      </span>${irpjTax > 0 ? `<div style="font-size:10px;color:var(--color-warning);">IRPJ −${formatMoney(irpjTax)}</div>` : ''}${irpfTax > 0 ? `<div style="font-size:10px;color:var(--color-warning);">IRPF −${formatMoney(irpfTax)}</div>` : ''}</td><td><div style="font-size:12px;"><strong>${typeLbl}</strong></div><div style="font-size:12px;color:var(--color-text-muted);">${w.pix_key}</div><div style="font-size:11px;color:var(--color-text-muted);">${w.holder_name}${w.bank_name?' · '+w.bank_name:''}</div></td><td style="font-size:12px;">${formatDate(w.created_at)}</td><td>${wdStatusBadge(w.status)}</td><td>${pixBankCell}</td><td style="text-align:center;">${receiptBtn}</td><td><input type="text" style="font-size:12px;padding:4px 8px;border-radius:6px;border:1px solid var(--color-border);width:110px;"
        placeholder="Observação" id="note_${w.id}" value="${w.admin_note||''}"></td><!-- MASTER + FINANCEIRO lado a lado na mesma célula --><td><div style="display:flex;gap:8px;align-items:flex-start;">
        ${cardMaster}
        ${cardFin}
      </div>
      ${(!['pago','rejeitado'].includes(w.status)&&(IS_MASTER||IS_FUNDA||IS_FINANCIAL))
        ? `<div style="margin-top:6px;">${btnManualPaid}${btnReject}</div>`
        : ''}
    </td></tr>`;
    } catch (rowErr) {
      console.warn('[renderWithdrawalsTable] linha', w.id, rowErr);
      rowsHtml += `<tr><td colspan="9" style="color:var(--color-text-muted);font-size:12px;">Erro ao exibir saque ${w.id}</td></tr>`;
    }
  }
  tbody.innerHTML = rowsHtml;
}

async function _toastPixAfterApproval(wd) {
  const pix = wd?._pixResult;
  if (!pix) return;
  if (pix.skipped) {
    if (pix.reason === 'pix_not_configured' || pix.reason === 'gateway_not_configured') {
      showToast('API PIX não configurada no servidor — o dinheiro NÃO foi enviado ao banco.', 'error', 10000);
    }
    return;
  }
  if (pix.ok && wd?.pix_e2e_id) {
    showToast('PIX confirmado pelo banco (E2E: …' + String(wd.pix_e2e_id).slice(-8) + ').', 'success', 8000);
  } else if (pix.ok) {
    showToast('PIX enviado — aguardando confirmação do banco. Use "Atualizar" na coluna Status Banco.', 'info', 9000);
  } else {
    const detail = pix.error || pix.hint || pix.message || 'motivo não informado pela API';
    showToast('Falha ao enviar PIX: ' + detail + ' — nada foi creditado no banco.', 'error', 12000);
  }
}

async function retryWdPixPay(id) {
  if (!(IS_MASTER || IS_FUNDA || IS_FINANCIAL)) { showToast('Sem permissão.', 'error'); return; }
  if (!confirm('Reenviar este saque via PIX para o banco?')) return;
  showLoading('Enviando PIX...');
  try {
    const r = await DB.retryWithdrawalPix(id);
    await renderWithdrawalsTable();
    await updateWithdrawalsBadge();
    if (r?.ok) {
      const wd = r.withdrawal || await DB.getWithdrawalById(id);
      if (wd?.pix_e2e_id) showToast('PIX enviado e confirmado pelo banco.', 'success');
      else showToast('PIX enviado — aguarde confirmação ou clique em Atualizar.', 'info');
    } else {
      showToast(r?.error || r?.hint || 'Falha ao reenviar PIX.', 'error', 10000);
    }
  } catch (e) {
    showToast((e && e.message) ? e.message : String(e), 'error', 10000);
  } finally { hideLoading(); }
}

/** Marca saque como pago fora do sistema (sem disparar PIX automático). */
async function markWdManuallyPaid(id) {
  if (!(IS_MASTER || IS_FUNDA || IS_FINANCIAL)) { showToast('Sem permissão.', 'error'); return; }
  if (!confirm('Confirmar pagamento MANUAL deste saque?\n\nO sistema NÃO enviará PIX. Use só se o valor já foi pago por fora.')) return;
  const note = document.getElementById('note_' + id)?.value || '';
  showLoading('Marcando como pago manual...');
  try {
    await DB.markWdManualPaid(id, note);
    await renderWithdrawalsTable();
    await updateWithdrawalsBadge();
    showToast('Saque marcado como pago manualmente (sem PIX automático).', 'success');
  } catch (e) {
    showToast('Erro: ' + (e.message || e), 'error');
  } finally { hideLoading(); }
}

async function downloadWdReceipt(id) {
  const wd = await DB.getWithdrawalById(id);
  if (!wd) { showToast('Saque não encontrado.', 'error'); return; }
  const emp = await DB.getUser(wd.employee_id).catch(() => null);
  if (typeof downloadWithdrawalReceipt === 'function') downloadWithdrawalReceipt(wd, emp);
  else showToast('Função de comprovante indisponível.', 'error');
}

async function refreshWdPixStatus(id) {
  if (!(IS_MASTER || IS_FINANCIAL)) { showToast('Sem permissão.', 'error'); return; }
  showLoading('Consultando status no banco...');
  try {
    const r = await DB.refreshWithdrawalPixStatus(id);
    await renderWithdrawalsTable();
    if (r?.ok === false && !r?.skipped) {
      showToast(r.error || r.hint || 'Não foi possível atualizar o status.', 'warning', 10000);
    } else if (r?.skipped) {
      showToast('Gateway PIX não configurado — exibindo último status salvo.', 'info');
    } else {
      showToast('Status bancário atualizado.', 'success');
    }
  } catch (e) {
    showToast('Erro ao consultar status: ' + (e.message || e), 'error');
  } finally { hideLoading(); }
}

async function approveWdMaster(id) {
  const note = document.getElementById('note_'+id)?.value||'';
  showLoading('Aprovando...');
  let wd = null;
  try {
    wd = await DB.approveWdMaster(id, note);
    if (!wd) { showToast('Saque não encontrado ou falha ao aprovar.', 'error'); return; }
  } catch (e) {
    console.error('[approveWdMaster]', e);
    showToast('Erro ao aprovar saque: ' + (e.message || 'tente novamente'), 'error');
    return;
  } finally {
    hideLoading();
  }
  try {
    await renderWithdrawalsTable();
    await updateWithdrawalsBadge();
    let msg = wd?.approved_by_financial
      ? 'Ambas aprovações concluídas.'
      : 'Aprovado pelo Master. Aguardando aprovação do Financeiro.';
    if (wd?.approved_by_financial && typeof PIX_AUTO_ON_APPROVAL !== 'undefined' && PIX_AUTO_ON_APPROVAL) {
      msg += ' Enviando PIX automaticamente…';
    }
    showToast(msg, wd?.approved_by_financial ? 'success' : 'info');
    await _toastPixAfterApproval(wd);
  } catch (e) {
    console.warn('[approveWdMaster] atualizar lista:', e);
    showToast('Aprovação salva. Atualize a página (F5) se a lista não mudou.', 'warning');
  }
}

async function approveWdFin(id) {
  const note = document.getElementById('note_'+id)?.value||'';
  showLoading('Aprovando...');
  let wd = null;
  try {
    wd = await DB.approveWdFinancial(id, note);
    if (!wd) { showToast('Saque não encontrado ou falha ao aprovar.', 'error'); return; }
  } catch (e) {
    console.error('[approveWdFin]', e);
    showToast('Erro ao aprovar saque: ' + (e.message || 'tente novamente'), 'error');
    return;
  } finally {
    hideLoading();
  }
  try {
    await renderWithdrawalsTable();
    await updateWithdrawalsBadge();
    let msg = wd?.approved_by_master
      ? 'Ambas aprovações concluídas.'
      : 'Aprovado pelo Financeiro. Aguardando aprovação do Master.';
    if (wd?.approved_by_master && typeof PIX_AUTO_ON_APPROVAL !== 'undefined' && PIX_AUTO_ON_APPROVAL) {
      msg += ' Enviando PIX automaticamente…';
    }
    showToast(msg, wd?.approved_by_master ? 'success' : 'info');
    await _toastPixAfterApproval(wd);
  } catch (e) {
    console.warn('[approveWdFin] atualizar lista:', e);
    showToast('Aprovação salva. Atualize a página (F5) se a lista não mudou.', 'warning');
  }
}

async function rejectWd(id) {
  const note = document.getElementById('note_'+id)?.value||'';
  if (!confirm('Rejeitar este saque? O valor em dinheiro será devolvido ao saldo do colaborador.')) return;
  showLoading('Rejeitando e devolvendo pontos...');
  try {
    await DB.rejectWd(id, note);
    showToast('Saque rejeitado — saldo devolvido ao funcionário.','info');
    try {
      await renderWithdrawalsTable();
      await updateWithdrawalsBadge();
    } catch (e) {
      console.warn('[rejectWd] atualizar lista:', e);
      showToast('Rejeição salva. Atualize a página (F5) se a lista não mudou.', 'warning');
    }
  } catch (e) {
    showToast('Erro ao rejeitar: ' + (e.message || e), 'error');
  } finally { hideLoading(); }
}

function openPayConfirm(id, note='') {
  const idEl = document.getElementById('payConfirmWdId');
  const noteEl = document.getElementById('payConfirmNote');
  if (idEl) idEl.value = id;
  if (noteEl) noteEl.value = note || document.getElementById('note_' + id)?.value || '';
  openModal('payConfirmOverlay');
}

function cancelPayConfirm() {
  closeModal('payConfirmOverlay');
}

async function confirmPayment() {
  const id = document.getElementById('payConfirmWdId')?.value;
  const note = document.getElementById('payConfirmNote')?.value || '';
  if (!id) { cancelPayConfirm(); return; }
  if (!(IS_MASTER || IS_FINANCIAL)) { showToast('Sem permissão.', 'error'); return; }
  showLoading('Confirmando pagamento...');
  try {
    await DB.markWdPaid(id, note);
    await renderWithdrawalsTable();
    await updateWithdrawalsBadge();
    showToast('Saque marcado como pago!', 'success');
  } catch (e) {
    console.error('[confirmPayment]', e);
    showToast('Erro ao confirmar pagamento.', 'error');
  } finally {
    cancelPayConfirm();
    hideLoading();
  }
}

/* aprovação dupla: ver approveWdMaster / approveWdFin acima */
async function updateWithdrawalsBadge(){const wds=(IS_MASTER||IS_FINANCIAL)?await DB.getWithdrawals():await DB.getWithdrawalsByAdmin(ADMIN_ID);const n=wds.filter(w=>w.status==='solicitado').length;const b=document.getElementById('wdPendingBadge');if(b){b.textContent=n;b.style.display=n>0?'inline':'none';}}

/* ══════════════════════════════════════════════
   RANKING
══════════════════════════════════════════════ */
function _hasGlobalRankingView() {
  return IS_MASTER || IS_FUNDA || IS_GERENTE || IS_FINANCIAL || IS_RH || IS_DESENVOLVEDOR || IS_DIRETORIA;
}

async function _usersForAdminRanking() {
  if (_hasGlobalRankingView()) {
    return (await DB.getAllUsers().catch(() => [])) || [];
  }
  if (_isCommercialSupervisor()) {
    return (await _getMergedTeamEmployees().catch(() => [])) || [];
  }
  return (await DB.getEmployeesByAdmin(ADMIN_ID).catch(() => [])) || [];
}

async function renderAdminRanking() {
  if (_isPartnerOrgUser()) return;
  if (window.__ADMIN_NAV_CFG__ && !window.__ADMIN_NAV_CFG__.canRanking) return;
  if (typeof SalesRanking !== 'undefined' && SalesRanking.renderAdmin) {
    return SalesRanking.renderAdmin();
  }
  const box = document.getElementById('adminRankingList');
  if (box) box.innerHTML = '<div class="text-muted text-center" style="padding:20px;">Ranking indisponível.</div>';
}


/* ══════════════════════════════════════════════
   FEEDBACK / HISTÓRICO DO FUNCIONÁRIO
   Master, RH, Financeiro e Desenvolvimento
══════════════════════════════════════════════ */

let _feedbackEmpId   = null;
let _feedbackEmpName = '';
let _feedbacks       = [];   // cache local de feedbacks (localStorage fallback)

const FB_KEY = 'soublu_feedbacks';

function _fbLoad()       { try { return JSON.parse(localStorage.getItem(FB_KEY)||'[]'); } catch { return []; } }
function _fbSave(list)   { localStorage.setItem(FB_KEY, JSON.stringify(list)); }
function _fbId()         { return 'fb' + Date.now().toString(36) + Math.random().toString(36).slice(2,5); }

async function _employeesForSupervisorPanel() {
  let rows;
  if (IS_MASTER || IS_FINANCIAL || IS_RH) rows = await DB.getAllEmployees();
  else if (IS_DESENVOLVEDOR) {
    const all = await DB.getAllEmployees();
    rows = all.filter(e => e.role === 'desenvolvedor' || e.department === 'Desenvolvimento');
  } else if (_isCommercialSupervisor()) {
    rows = await _getMergedTeamEmployees();
  } else {
    rows = await DB.getEmployeesByAdmin(ADMIN_ID);
  }
  if (!PARTNER_ROOT_ID && typeof filterSouBluInternalUsers === 'function') {
    rows = filterSouBluInternalUsers(rows);
  }
  return _sortEmpByName(rows);
}

async function openFeedbackModal(empId, empName) {
  document.getElementById('fbType').value      = 'elogio';
  document.getElementById('fbTitle').value     = '';
  document.getElementById('fbContent').value   = '';
  document.getElementById('fbPrivate').checked = false;
  onFbTypeChange('elogio');

  if (empId) {
    // Chamado da tabela de funcionários — funcionário já definido
    _feedbackEmpId   = empId;
    _feedbackEmpName = empName;
    document.getElementById('fbEmpName').textContent = empName;
    document.getElementById('fbEmpSelect').style.display = 'none';
  } else {
    // Chamado do botão "Novo" da seção Feedback — mostrar select
    _feedbackEmpId   = null;
    _feedbackEmpName = '';
    document.getElementById('fbEmpName').textContent = '';
    const sel = document.getElementById('fbEmpSelect');
    sel.style.display = '';
    const emps = await _employeesForSupervisorPanel();
    sel.innerHTML = '<option value="">Selecione o funcionário...</option>' +
      emps.filter(e=>e.active).map(e=>`<option value="${e.id}" data-name="${e.name}">${e.name} — ${e.department}</option>`).join('');
    sel.onchange = () => {
      const opt = sel.options[sel.selectedIndex];
      _feedbackEmpId   = sel.value;
      _feedbackEmpName = opt.dataset.name || '';
      document.getElementById('fbEmpName').textContent = _feedbackEmpName;
    };
  }

  openModal('feedbackModal');
}

function onFbTypeChange(val) {
  const warn = document.getElementById('fbAdvert');
  if (warn) warn.style.display = val === 'advertencia' ? '' : 'none';
}

async function saveFeedback() {
  const type    = document.getElementById('fbType').value;
  const title   = document.getElementById('fbTitle').value.trim();
  const content = document.getElementById('fbContent').value.trim();
  const priv    = document.getElementById('fbPrivate').checked;
  if (!_feedbackEmpId) { showToast('Selecione um funcionário.','warning'); return; }
  if (!title || !content) { showToast('Preencha título e descrição.','warning'); return; }

  if (type === 'advertencia') {
    const emp = await DB.getUser(_feedbackEmpId);
    if (emp && typeof canSouBluManagePoints === 'function' && !canSouBluManagePoints(emp)) {
      showToast('Advertência com pontos só para equipe SOU+BLU interna.', 'warning');
      return;
    }
    const pts = typeof userPts === 'function' ? userPts(emp) : Math.max(0, Number(emp?.points ?? emp?.balance ?? 0) || 0);
    const debit = Math.min(100, pts);
    const depois = Math.max(0, pts - debit);
    const msg = `Aplicar advertência a ${_feedbackEmpName}?

Serão descontados ${debit.toLocaleString('pt-BR')} ponto(s) (máx. 100; saldo não fica negativo).
Saldo atual: ${pts.toLocaleString('pt-BR')} pts → ${depois.toLocaleString('pt-BR')} pts`;
    if (!confirm(msg)) return;
  }

  showLoading('Registrando...');
  try {
    const entry = {
      id:          _fbId(),
      employee_id: _feedbackEmpId,
      author_id:   ADMIN_ID,
      type, title, content,
      private:     priv,
      created_at:  new Date().toISOString(),
    };

    // Salvar no Supabase se disponível, senão localStorage
    if (HOSTINGER_CONFIGURED || SUPABASE_CONFIGURED) {
      try { await supaReq('POST','feedbacks', entry); } catch { _saveFbLocal(entry); }
    } else { _saveFbLocal(entry); }

    // Advertência: descontar 100 pontos
    if (type === 'advertencia') {
      const novoSaldo = await DB.deductBalance(_feedbackEmpId, 100, `Advertência: ${title}`, ADMIN_ID);
      const saldoTxt = Number.isFinite(novoSaldo)
        ? ` Saldo atual: ${novoSaldo.toLocaleString('pt-BR')} pts.`
        : '';
      showToast(`Advertência registrada — 100 pts descontados de ${_feedbackEmpName}.${saldoTxt}`, 'warning', 6000);
    } else {
      showToast(`${type.charAt(0).toUpperCase()+type.slice(1)} registrado!`,'success');
    }

    closeModal('feedbackModal');
    await renderFeedbackSection();
    if (type === 'advertencia') await renderEmployeesTable();
  } finally { hideLoading(); }
}

function _saveFbLocal(entry) {
  const list = _fbLoad(); list.unshift(entry); _fbSave(list);
}

async function renderFeedbackSection() {
  const box = document.getElementById('feedbackContent');
  if (!box) return;

  // Carregar todos os feedbacks da equipe
  let feedbacks = [];
  if (HOSTINGER_CONFIGURED || SUPABASE_CONFIGURED) {
    try { feedbacks = await supaReq('GET','feedbacks',null,'?select=*&order=created_at.desc&limit=100'); }
    catch { feedbacks = _fbLoad(); }
  } else { feedbacks = _fbLoad(); }

  // Filtrar pela equipe do supervisor
  const emps = await _employeesForSupervisorPanel();
  const empIds = new Set(emps.map(e=>e.id));
  feedbacks = feedbacks.filter(f => empIds.has(f.employee_id));
  if (typeof AttendancePenalty !== 'undefined' && AttendancePenalty.isAutoAttendanceFeedback) {
    feedbacks = feedbacks.filter((f) => !AttendancePenalty.isAutoAttendanceFeedback(f));
  }

  const empCache = {};
  emps.forEach(e => empCache[e.id] = e);

  if (!feedbacks.length) {
    box.innerHTML = '<div class="text-muted text-center" style="padding:32px;"><div style="font-size:32px;margin-bottom:8px;"><svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="color:var(--color-text-muted);display:inline-block;"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg></div><div>Nenhum registro ainda.</div></div>';
    return;
  }

  const typeConfig = {
    elogio:      { icon:'', label:'Elogio',      color:'var(--color-success)',  bg:'rgba(0,179,65,.07)',  border:'rgba(0,179,65,.25)'  },
    feedback:    { icon:'', label:'Feedback',    color:'#2563eb',               bg:'rgba(37,99,235,.07)', border:'rgba(37,99,235,.25)'  },
    advertencia: { icon:'!', label:'Advertência', color:'var(--color-warning)',   bg:'rgba(245,158,11,.07)',border:'rgba(245,158,11,.3)'  },
    observacao:  { icon:'', label:'Observação',  color:'var(--color-text-muted)',bg:'var(--color-surface-2)',border:'var(--color-border)'},
  };

  box.innerHTML = feedbacks.map(f => {
    const emp = empCache[f.employee_id];
    const tc  = typeConfig[f.type] || typeConfig.observacao;
    return `
    <div style="border-left:4px solid ${tc.border};background:${tc.bg};border-radius:0 var(--radius-lg) var(--radius-lg) 0;padding:14px 18px;margin-bottom:14px;"><div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;"><div style="display:flex;align-items:center;gap:10px;">
          ${avatarHtml(emp?.name||'–','avatar-sm',emp?.photo_url||'')}
          <div><span style="font-weight:700;font-size:14px;">${emp?.name||'–'}</span><span style="font-size:11px;color:var(--color-text-muted);margin-left:6px;">${emp?.department||''}</span></div></div><div style="display:flex;align-items:center;gap:8px;"><span style="display:inline-flex;align-items:center;gap:4px;padding:3px 10px;border-radius:999px;font-size:12px;font-weight:700;background:${tc.bg};color:${tc.color};border:1px solid ${tc.border};">${tc.icon ? tc.icon + ' ' : ''}${tc.label}</span>
          ${f.private ? '<span style="font-size:11px;color:var(--color-text-muted);">Privado</span>' : ''}
          <span style="font-size:11px;color:var(--color-text-muted);">${formatDate(f.created_at)}</span></div></div>      <div style="font-weight:700;font-size:14px;margin-bottom:4px;">${f.title}</div><div style="font-size:13px;color:var(--color-text-secondary);line-height:1.65;">${f.content}</div>
      ${f.type === 'advertencia' ? `<div style="margin-top:8px;font-size:12px;font-weight:700;color:var(--color-warning);">−${Number(f.points_deducted || 100).toLocaleString('pt-BR')} pontos descontados</div>` : ''}
    </div>`;
  }).join('');
}

/* ══════════════════════════════════════════════
   RELATÓRIO DO FUNCIONÁRIO
══════════════════════════════════════════════ */
async function renderReportSection() {
  const box = document.getElementById('reportContent');
  if (!box) return;

  const emps = await _employeesForSupervisorPanel();
  const _rs=document.getElementById('reportEmpSelect'); if(!_rs) return;
  _rs.innerHTML =
    `<option value="">Selecione um funcionário...</option>` +
    emps.filter(e=>e.active).map(e=>`<option value="${e.id}">${e.name} — ${e.department}</option>`).join('');

  box.innerHTML = '<div class="text-muted text-center" style="padding:32px;">Selecione um funcionário acima.</div>';
}

async function generateReport() {
  const empId = document.getElementById('reportEmpSelect')?.value;
  if (!empId) { showToast('Selecione um funcionário.','warning'); return; }
  showLoading('Gerando relatório...');
  try {
    const [emp, txs, orders] = await Promise.all([
      DB.getUser(empId),
      DB.getTransactions(empId),
      DB.getOrdersByEmployee(empId),
    ]);
    if (!emp) { showToast('Funcionário não encontrado.','error'); return; }

    // Feedbacks do funcionário
    let feedbacks = [];
    if (HOSTINGER_CONFIGURED || SUPABASE_CONFIGURED) {
      try { feedbacks = await supaReq('GET','feedbacks',null,`?employee_id=eq.${empId}&select=*&order=created_at.desc`); }
      catch { feedbacks = _fbLoad().filter(f=>f.employee_id===empId); }
    } else { feedbacks = _fbLoad().filter(f=>f.employee_id===empId); }
    if (typeof AttendancePenalty !== 'undefined' && AttendancePenalty.isAutoAttendanceFeedback) {
      feedbacks = feedbacks.filter((f) => !AttendancePenalty.isAutoAttendanceFeedback(f));
    }

    const pts = emp.points || emp.balance || 0;
    const earned = txs.filter(t=>t.type==='credit').reduce((s,t)=>s+t.amount,0);
    const spent  = txs.filter(t=>t.type==='debit').reduce((s,t)=>s+t.amount,0);
    const advertencias = feedbacks.filter(f=>f.type==='advertencia').length;
    const elogios      = feedbacks.filter(f=>f.type==='elogio').length;

    const typeConfig = {
      elogio:'', feedback:'', advertencia:'!', observacao:'',
    };

    const _rc=document.getElementById('reportContent'); if(!_rc) return;
    _rc.innerHTML = `
      <!-- Cabeçalho do funcionário --><div style="display:flex;align-items:center;gap:20px;padding:20px;background:#0b1d3a;border-radius:var(--radius-xl);color:#fff;margin-bottom:20px;">
        ${avatarHtml(emp.name,'avatar-lg',emp.photo_url||'')}
        <div><div style="font-family:var(--font-display);font-size:22px;font-weight:900;">${emp.name}</div><div style="opacity:.85;">${emp.department} · Matrícula: ${emp.matricula}</div><div style="opacity:.85;">${emp.email}</div></div></div><!-- Stats --><div class="stat-grid" style="margin-bottom:20px;">${[
      statCardHtml({ icon: 'orders', color: 'blue', label: 'Pedidos', value: orders.length }),
      statCardHtml({ icon: 'feedback', color: 'blue', label: 'Feedbacks', value: `${feedbacks.length} <small style="font-size:12px;">(${elogios} elogios / ${advertencias} advert.)</small>` }),
    ].join('')}</div><!-- Histórico de feedbacks --><div class="card card-padded" style="margin-bottom:16px;"><h3 style="font-family:var(--font-display);font-weight:800;margin-bottom:16px;">Histórico de Feedbacks</h3>
        ${feedbacks.length ? feedbacks.map(f=>`
          <div style="display:flex;align-items:flex-start;gap:12px;padding:10px 0;border-bottom:1px solid var(--color-border);"><span style="font-size:18px;flex-shrink:0;">${typeConfig[f.type]||''}</span><div style="flex:1;"><div style="font-weight:700;font-size:13px;">${f.title}</div><div style="font-size:12px;color:var(--color-text-muted);">${f.content}</div></div><span style="font-size:11px;color:var(--color-text-muted);white-space:nowrap;">${formatDate(f.created_at)}</span></div>`).join('')
          : '<div class="text-muted text-center" style="padding:12px;">Nenhum feedback registrado.</div>'}
      </div><!-- Últimas transações --><div class="card card-padded"><h3 style="font-family:var(--font-display);font-weight:800;margin-bottom:16px;">Últimas Movimentações</h3>
        ${txs.slice(0,10).map(t=>{
          const isCr = t.type==='credit';
          return `<div style="display:flex;align-items:center;gap:12px;padding:8px 0;border-bottom:1px solid var(--color-border);"><div style="width:32px;height:32px;border-radius:50%;background:${isCr?'rgba(0,179,65,.12)':'rgba(220,38,38,.1)'};display:flex;align-items:center;justify-content:center;font-size:14px;font-weight:700;">${isCr?'↑':'↓'}</div><div style="flex:1;"><div style="font-size:13px;font-weight:600;">${t.reason}</div><div style="font-size:11px;color:var(--color-text-muted);">${formatDate(t.created_at)}</div></div><span style="font-weight:800;color:${isCr?'var(--color-success)':'var(--color-danger)'};">${isCr?'+':'−'}${(t.amount||0).toLocaleString('pt-BR')} pts</span></div>`;
        }).join('') || '<div class="text-muted text-center" style="padding:12px;">Sem movimentações.</div>'}
      </div>`;
  } finally { hideLoading(); }
}

/* Helper: pedidos por funcionário */
if (!DB.getOrdersByEmployee) {
  DB.getOrdersByEmployee = async function(empId) {
    const all = await this.getOrders();
    return all.filter(o=>o.employee_id===empId);
  };
}

async function openMinhaConta() {
  if (typeof navigateTo === 'function') navigateTo('secMyProfile');
  showLoading('Carregando perfil…');
  try { await renderMyProfile(); } finally { hideLoading(); }
}

let _clientsTableInflight = null;
let _clientsListCache = null;
let _clientsListCacheTs = 0;
const _CLIENTS_CACHE_MS = 20000;

async function _supervisorNameMap() {
  let users = Array.isArray(_allUsersCache) && _allUsersCache.length ? _allUsersCache : null;
  if (!users) {
    users = await DB.getAllUsers().catch(() => []);
    if (users.length) _allUsersCache = users;
  }
  const map = new Map();
  (users || []).forEach(u => { if (u?.id) map.set(String(u.id), u.name || '—'); });
  return map;
}

async function _partnerExcludeSupervisorIds() {
  if (!window.PartnerOps?._getIndex) return new Set();
  const index = await PartnerOps._getIndex();
  const set = new Set();
  index.forEach(e => { (e.allIds || []).forEach(id => set.add(String(id))); });
  return set;
}

async function renderClientsTable(force = false) {
  if (_clientsTableInflight) return _clientsTableInflight;
  _clientsTableInflight = _renderClientsTableBody(force);
  try {
    return await _clientsTableInflight;
  } finally {
    _clientsTableInflight = null;
  }
}

async function _renderClientsTableBody(force = false) {
  const tbody = document.getElementById('clientsTbody');
  if (!tbody) return;

  tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;padding:24px;color:var(--color-text-muted);">Carregando clientes…</td></tr>';

  const now = Date.now();
  if (!force && _clientsListCache && (now - _clientsListCacheTs) < _CLIENTS_CACHE_MS) {
    _paintClientsTable(tbody, _clientsListCache.rows, _clientsListCache.nameMap);
    return;
  }

  try {
    let teamIds = null;
    const clientsProm = (async () => {
      if (PARTNER_ROOT_ID) {
        return DB.getClients({ partnerRootId: PARTNER_ROOT_ID, pageSize: 500 }) || [];
      }
      // Supervisor comercial: só a equipe. Sup. Backoffice / operacional vê a base
      // (como master) — senão aparece 1 cliente (só o que tem supervisorId = ele).
      if (IS_SUPERVISOR && !IS_SUP_BACKOFFICE) {
        const supervisorIds = await _resolveMergedSupervisorAdminIds(ADMIN_ID, Auth.getSession()?.name).catch(() => [ADMIN_ID]);
        teamIds = [...new Set(supervisorIds.filter(Boolean))];
        return DB.getClients({ supervisorIds: teamIds, pageSize: 800 }) || [];
      }
      return DB.getClients({ pageSize: 800 }) || [];
    })();

    const excludeProm = PARTNER_ROOT_ID
      ? Promise.resolve(null)
      : ((window.CAN_PARTNER_OPS_HUB && window.PartnerOps)
        ? _partnerExcludeSupervisorIds()
        : Promise.resolve(null));

    const [clientsRaw, nameMap, excludeIds] = await Promise.all([
      clientsProm,
      _supervisorNameMap(),
      excludeProm,
    ]);

    let clients = clientsRaw || [];
    if (excludeIds?.size) {
      clients = clients.filter(c => !excludeIds.has(String(c.supervisorId || c.supervisor_id || '')));
    }

    _clientsListCache = { rows: clients, nameMap };
    _clientsListCacheTs = Date.now();
    _paintClientsTable(tbody, clients, nameMap);
  } catch (err) {
    console.warn('[renderClientsTable]', err);
    tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;padding:20px;color:var(--color-danger);">Erro ao carregar clientes. Tente F5 ou verifique a conexão.</td></tr>';
  }
}

function _repaintClientsTableFromCache() {
  const tbody = document.getElementById('clientsTbody');
  if (!tbody || !_clientsListCache) return;
  _paintClientsTable(tbody, _clientsListCache.rows, _clientsListCache.nameMap);
}
window._repaintClientsTableFromCache = _repaintClientsTableFromCache;

/** Data de cadastro do cliente como 'AAAA-MM-DD' (compara direto com input type=date). */
function _clientCreatedDay(client) {
  const raw = client.created_at || client.createdAt || '';
  const d = raw ? new Date(raw) : null;
  if (!d || isNaN(d)) return '';
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Preenche o select "Cadastrado por" com quem aparece na lista carregada (mantém a escolha). */
function _fillClientRegistrantFilter(clients, nameMap) {
  const sel = document.getElementById('clientFilterRegistrant');
  if (!sel) return;
  const current = sel.value;
  const ids = [...new Set(clients.map(c => String(c.supervisorId || c.supervisor_id || '')))];
  const opts = ids
    .map(id => ({ id, name: id ? (nameMap.get(id) || 'Sem nome') : 'Sem cadastrante' }))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  sel.innerHTML = '<option value="">Cadastrado por: todos</option>'
    + opts.map(o => `<option value="${esc(o.id || '__none__')}">${esc(o.name)}</option>`).join('');
  if ([...sel.options].some(o => o.value === current)) sel.value = current;
}

function _applyClientFilters(clients) {
  const registrant = document.getElementById('clientFilterRegistrant')?.value || '';
  const from = document.getElementById('clientFilterFrom')?.value || '';
  const to = document.getElementById('clientFilterTo')?.value || '';
  const missing = document.getElementById('clientFilterMissing')?.value || '';
  if (!registrant && !from && !to && !missing) return clients;
  const blank = v => !String(v ?? '').replace(/[-\s]/g, '');
  return clients.filter(c => {
    if (registrant) {
      const sid = String(c.supervisorId || c.supervisor_id || '');
      if ((registrant === '__none__' ? '' : registrant) !== sid) return false;
    }
    if (from || to) {
      const day = _clientCreatedDay(c);
      if (!day) return false;
      if (from && day < from) return false;
      if (to && day > to) return false;
    }
    const noPhone = blank(c.phone1) && blank(c.phone2);
    if (missing === 'phone' && !noPhone) return false;
    if (missing === 'email' && !blank(c.email)) return false;
    if (missing === 'rg' && !blank(c.rg)) return false;
    if (missing === 'complete' && (noPhone || blank(c.email) || blank(c.rg))) return false;
    return true;
  });
}

function clearClientFilters() {
  ['clientFilterRegistrant', 'clientFilterFrom', 'clientFilterTo', 'clientFilterMissing', 'clientSearch'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  _repaintClientsTableFromCache();
}
window.clearClientFilters = clearClientFilters;

function _paintClientsTable(tbody, clients, nameMap) {
  _fillClientRegistrantFilter(clients, nameMap);
  const q = (window.Clients && typeof Clients._getSearchQuery === 'function')
    ? Clients._getSearchQuery('clientSearch')
    : (document.getElementById('clientSearch')?.value || '').trim();
  let rows = _applyClientFilters(clients);
  if (q && window.Clients && typeof Clients.matchesClientSearch === 'function') {
    rows = rows.filter(client => {
      const sid = String(client.supervisorId || client.supervisor_id || '');
      const supervisorName = nameMap.get(sid) || '';
      return Clients.matchesClientSearch(client, q, { supervisorName });
    });
  }

  const countEl = document.getElementById('clientFilterCount');
  if (countEl) {
    countEl.textContent = rows.length === clients.length
      ? `${clients.length.toLocaleString('pt-BR')} clientes`
      : `${rows.length.toLocaleString('pt-BR')} de ${clients.length.toLocaleString('pt-BR')} clientes`;
  }

  if (!rows.length) {
    const msg = clients.length
      ? 'Nenhum cliente encontrado para a busca/filtros'
      : 'Nenhum cliente cadastrado';
    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;padding:20px;">${msg}</td></tr>`;
    return;
  }
  const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  tbody.innerHTML = rows.map(client => {
    const sid = String(client.supervisorId || client.supervisor_id || '');
    const supervisorName = nameMap.get(sid) || '—';
    const cpf = esc(client.cpf);
    const cpfKey = String(client.cpf || client.id || '').replace(/\D/g, '');
    const actions = (window.Clients && typeof Clients.actionsRowHtml === 'function')
      ? Clients.actionsRowHtml(cpfKey)
      : '';
    return `<tr><td><strong>${esc(supervisorName)}</strong></td><td>${esc(client.name) || '-'}</td><td>${cpf || '-'}</td><td>${esc(client.phone1) || '-'}</td><td>${esc(client.email) || '-'}</td><td>${esc(client.rg) || '-'}</td><td class="td-client-actions">${actions}</td></tr>`;
  }).join('');
}

function invalidateClientsListCache() {
  _clientsListCache = null;
  _clientsListCacheTs = 0;
}
window.invalidateClientsListCache = invalidateClientsListCache;

async function deleteClientAdmin(cpf) {
  if (window.Clients && typeof Clients.deleteClient === 'function') {
    return Clients.deleteClient(cpf);
  }
  showToast('Módulo de clientes não carregado.', 'error');
}
window.deleteClientAdmin = deleteClientAdmin;

async function editClientAdmin(cpf) {
  const digits = String(cpf || '').replace(/\D/g, '');
  let client = typeof DB.getClientByCpf === 'function' ? await DB.getClientByCpf(digits) : null;
  if (!client) client = await DB.get('clients', digits || cpf);
  if (!client) { showToast('Cliente não encontrado.', 'error'); return; }

  const fields = ['clientCpf','clientName','clientPhone1','clientPhone2','clientRg','clientCivil','clientAddress','clientEmail','clientMother','clientFather'];
  const values = {
    clientCpf: client.cpf, clientName: client.name, clientPhone1: client.phone1||'',
    clientPhone2: client.phone2||'', clientRg: client.rg||'', clientCivil: client.civilState||'',
    clientAddress: client.address||'', clientEmail: client.email||'',
    clientMother: client.motherName||'', clientFather: client.fatherName||''
  };
  fields.forEach(f => { const el = document.getElementById(f); if (el) el.value = values[f] || ''; });

  // Guarda CPF original para update
  const modal = document.getElementById('clientModal');
  if (modal) {
    modal.dataset.editCpf = digits;
    delete modal.dataset.cpfDupBlocked;
    modal.classList.add('open');
  }
  if (window.Clients) {
    if (typeof Clients._bindCpfLookup === 'function') Clients._bindCpfLookup();
    if (typeof Clients._setCpfStatus === 'function') {
      Clients._setCpfStatus('Dados do cliente carregados. Altere o CPF para buscar na FonteData.', 'muted');
    }
  }
}

async function viewClientDetails(cpf) {
  if (window.Clients && typeof Clients.viewDetails === 'function') {
    return Clients.viewDetails(cpf);
  }
  const digits = String(cpf || '').replace(/\D/g, '');
  let client = typeof DB.getClientByCpf === 'function' ? await DB.getClientByCpf(digits) : null;
  if (!client) client = await DB.get('clients', digits || cpf);
  if (!client) { showToast('Cliente não encontrado.','error'); return; }
  showToast('Atualize js/clients.js (modal de detalhes do cliente).', 'warning');
}

function openClientModalAdmin() {
  // Abre o modal de novo cliente (igual ao dos vendedores)
  if (window.Clients && window.Clients.openModal) {
    Clients.openModal();
  } else {
    alert('Erro: Modal de cliente não carregado');
  }
}

function openProposalModalAdmin() {
  // Abre o modal de nova proposta (igual ao dos vendedores)
  if (window.Proposals && window.Proposals.openModal) {
    Proposals.openModal();
  } else {
    alert('Erro: Modal de proposta não carregado');
  }
}

async function masterGrantTestRouletteCoins(amount = 10) {
  if (!IS_MASTER && !IS_FUNDA) {
    showToast('Apenas Master pode creditar moedas em massa.', 'error');
    return;
  }
  if (typeof DB?.grantRouletteCoinsToAll !== 'function') {
    showToast('Atualize js/db.js no servidor (função grantRouletteCoinsToAll).', 'error');
    return;
  }
  const n = Math.max(1, Math.round(Number(amount) || 10));
  const ok = confirm(`Creditar ${n} moedas da roleta para TODOS os usuários ativos?\n\nIsso é para teste. Cada pessoa poderá girar até ${n} vezes (1 moeda por giro).`);
  if (!ok) return;
  showLoading(`Creditando ${n} moedas para todos...`);
  try {
    const session = Auth.getSession();
    const r = await DB.grantRouletteCoinsToAll(n, {
      reason: `Teste Master — ${n} moedas roleta`,
      by_user: session?.email || session?.name || 'master',
      criteria_key: 'teste_massa',
    });
    showToast(`Concluído: ${r.granted} usuários com +${n} moedas${r.failed ? ` (${r.failed} falhas)` : ''}.`, 'success', 6000);
    if (typeof invalidateSouBluCaches === 'function') invalidateSouBluCaches();
    if (window.RouletteUI) await RouletteUI.renderRoulettePage().catch(() => {});
  } catch (e) {
    showToast(e?.message || 'Erro ao creditar moedas.', 'error');
  } finally {
    hideLoading();
  }
}
window.masterGrantTestRouletteCoins = masterGrantTestRouletteCoins;

/* ==========================================================================
   Dropdown Animado Customizado para Filtros de Cabeçalho (VENDEDOR / STATUS)
   Substitui o popup nativo do Windows mantendo o <select> sincronizado.
   ========================================================================== */
(function initProposalHeaderCustomMenus() {
  let activeMenu = null;
  let activeTrigger = null;

  function closeActiveMenu() {
    if (activeMenu) {
      activeMenu.classList.remove('is-open');
      const closing = activeMenu;
      setTimeout(() => { try { closing.remove(); } catch (_) {} }, 180);
      activeMenu = null;
    }
    if (activeTrigger) {
      activeTrigger.classList.remove('is-open');
      activeTrigger.setAttribute('aria-expanded', 'false');
      activeTrigger = null;
    }
  }

  function enhanceSelect(selectId, defaultLabel) {
    const sel = document.getElementById(selectId);
    if (!sel || sel.dataset.customDropdown === '1') return;
    const wrap = sel.closest('.header-filter-wrapper');
    if (!wrap) return;
    sel.dataset.customDropdown = '1';
    sel.classList.add('prop-hf-native');

    const oldChev = wrap.querySelector('.header-filter-chevron');
    if (oldChev) oldChev.style.display = 'none';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'prop-hf-trigger';
    btn.setAttribute('aria-haspopup', 'listbox');
    btn.setAttribute('aria-expanded', 'false');
    btn.innerHTML = `<span class="prop-hf-trigger__label">${escapeHtml(defaultLabel)}</span>`
      + `<span class="prop-hf-trigger__chev" aria-hidden="true"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg></span>`;
    wrap.appendChild(btn);

    const syncLabel = () => {
      const opt = sel.options[sel.selectedIndex];
      const val = String(sel.value || '');
      const rawTxt = String(opt?.textContent || defaultLabel).trim();
      const isFiltered = val !== '' && val.toLowerCase() !== 'todos';
      const lbl = btn.querySelector('.prop-hf-trigger__label');
      if (lbl) lbl.textContent = isFiltered ? rawTxt : defaultLabel;
      btn.classList.toggle('is-filtered', isFiltered);
      btn.title = rawTxt;
    };

    syncLabel();
    sel.addEventListener('change', syncLabel);

    const obs = new MutationObserver(() => syncLabel());
    obs.observe(sel, { childList: true, subtree: true, attributes: true });

    btn.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      if (activeTrigger === btn) {
        closeActiveMenu();
        return;
      }
      closeActiveMenu();

      const opts = Array.from(sel.options).map((o) => ({
        value: o.value,
        label: String(o.textContent || '').trim(),
      }));
      const curVal = sel.value;

      const pop = document.createElement('div');
      pop.className = 'prop-hf-popover';
      pop.setAttribute('role', 'listbox');

      const showSearch = opts.length > 6;
      pop.innerHTML = `
        <div class="prop-hf-popover__head">
          <span>Filtrar por ${escapeHtml(defaultLabel)}</span>
          ${curVal && curVal !== 'todos' ? '<button type="button" class="prop-hf-clear">Limpar</button>' : ''}
        </div>
        ${showSearch ? '<div class="prop-hf-search-wrap"><input type="search" class="prop-hf-search" placeholder="Pesquisar..." autocomplete="off"></div>' : ''}
        <div class="prop-hf-list"></div>
      `;

      const listEl = pop.querySelector('.prop-hf-list');
      const renderItems = (query) => {
        const q = String(query || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
        const filtered = q
          ? opts.filter((o) => o.label.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().includes(q))
          : opts;
        if (!filtered.length) {
          listEl.innerHTML = '<div class="prop-hf-empty">Nenhuma opção encontrada.</div>';
          return;
        }
        listEl.innerHTML = filtered.map((o) => {
          const isSel = o.value === curVal;
          return `<button type="button" class="prop-hf-item${isSel ? ' is-selected' : ''}" role="option" aria-selected="${isSel ? 'true' : 'false'}" data-val="${escapeHtml(o.value)}">
            <span class="prop-hf-item__txt">${escapeHtml(o.label)}</span>
            ${isSel ? '<svg class="prop-hf-item__check" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>' : ''}
          </button>`;
        }).join('');
        listEl.querySelectorAll('.prop-hf-item').forEach((itemBtn) => {
          itemBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            sel.value = itemBtn.dataset.val ?? '';
            syncLabel();
            sel.dispatchEvent(new Event('change', { bubbles: true }));
            closeActiveMenu();
          });
        });
      };

      renderItems('');

      const clearBtn = pop.querySelector('.prop-hf-clear');
      if (clearBtn) {
        clearBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          sel.value = '';
          syncLabel();
          sel.dispatchEvent(new Event('change', { bubbles: true }));
          closeActiveMenu();
        });
      }

      const searchIn = pop.querySelector('.prop-hf-search');
      if (searchIn) {
        searchIn.addEventListener('input', () => renderItems(searchIn.value));
        searchIn.addEventListener('click', (e) => e.stopPropagation());
      }

      document.body.appendChild(pop);
      const rect = btn.getBoundingClientRect();
      const popW = Math.max(220, Math.min(270, rect.width + 80));
      pop.style.width = popW + 'px';
      let left = rect.left;
      if (left + popW > window.innerWidth - 12) left = Math.max(12, window.innerWidth - popW - 12);
      const spaceBelow = window.innerHeight - rect.bottom - 14;
      const popH = Math.min(340, pop.scrollHeight || 300);
      const top = spaceBelow >= 180 || spaceBelow >= rect.top
        ? rect.bottom + 6
        : Math.max(12, rect.top - popH - 6);
      pop.style.left = Math.round(left) + 'px';
      pop.style.top = Math.round(top) + 'px';

      activeMenu = pop;
      activeTrigger = btn;
      btn.classList.add('is-open');
      btn.setAttribute('aria-expanded', 'true');
      requestAnimationFrame(() => {
        pop.classList.add('is-open');
        if (searchIn) { try { searchIn.focus({ preventScroll: true }); } catch (_) {} }
      });
    });
  }

  function boot() {
    enhanceSelect('proposalVendorFilterHeader', 'Vendedor');
    enhanceSelect('proposalStatusFilterHeader', 'Status');
  }

  document.addEventListener('click', (e) => {
    if (activeMenu && !activeMenu.contains(e.target) && activeTrigger && !activeTrigger.contains(e.target)) {
      closeActiveMenu();
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeActiveMenu();
  });
  window.addEventListener('scroll', () => closeActiveMenu(), { passive: true });
  window.addEventListener('resize', () => closeActiveMenu(), { passive: true });

  window.enhanceProposalHeaderSelect = enhanceSelect;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();

/* ==========================================================================
   Toggle animado do Filtro de Período (ícone Filtrar na toolbar de Propostas)
   ========================================================================== */
function _syncProposalPeriodFilterBadge() {
  const fromEl = document.getElementById('proposalDateFrom');
  const toEl = document.getElementById('proposalDateTo');
  const btn = document.getElementById('proposalPeriodFilterToggle');
  const dot = document.getElementById('proposalPeriodFilterDot');
  const hasFilter = !!(String(fromEl?.value || '').trim() || String(toEl?.value || '').trim());
  if (btn) btn.classList.toggle('is-filtered', hasFilter);
  if (dot) dot.style.display = hasFilter ? '' : 'none';
}

function toggleProposalPeriodFilter(ev) {
  if (ev) ev.stopPropagation();
  const panel = document.getElementById('proposalLivecredDateFilter');
  const btn = document.getElementById('proposalPeriodFilterToggle');
  if (!panel) return;
  const willOpen = !panel.classList.contains('is-open');
  panel.classList.toggle('is-open', willOpen);
  if (btn) {
    btn.classList.toggle('is-open', willOpen);
    btn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
  }
  if (willOpen) {
    const applyBtn = document.getElementById('proposalDateApplyBtn');
    const clearBtn = document.getElementById('proposalDateClearBtn');
    if (applyBtn && !applyBtn.dataset.drawerSync) {
      applyBtn.dataset.drawerSync = '1';
      applyBtn.addEventListener('click', () => {
        setTimeout(() => {
          _syncProposalPeriodFilterBadge();
          panel.classList.remove('is-open');
          if (btn) { btn.classList.remove('is-open'); btn.setAttribute('aria-expanded', 'false'); }
        }, 60);
      });
    }
    if (clearBtn && !clearBtn.dataset.drawerSync) {
      clearBtn.dataset.drawerSync = '1';
      clearBtn.addEventListener('click', () => {
        setTimeout(() => {
          _syncProposalPeriodFilterBadge();
          panel.classList.remove('is-open');
          if (btn) { btn.classList.remove('is-open'); btn.setAttribute('aria-expanded', 'false'); }
        }, 60);
      });
    }
  }
}
window.toggleProposalPeriodFilter = toggleProposalPeriodFilter;

function _syncRankingFilterDot() {
  const period = document.getElementById('salesRankPeriodAdmin')?.value || 'month';
  const billing = document.getElementById('salesRankBillingAdmin')?.value || 'total';
  const status = document.getElementById('salesRankStatusAdmin')?.value || '';
  const hasExtra = (period && period !== 'month') || (billing && billing !== 'total') || !!status;
  const btn = document.getElementById('rkFilterToggleBtn');
  const dot = document.getElementById('rkFilterDot');
  if (btn) btn.classList.toggle('is-filtered', hasExtra);
  if (dot) dot.style.display = hasExtra ? '' : 'none';
}

function toggleRankingFilterDrawer(ev) {
  if (ev) ev.stopPropagation();
  const drawer = document.getElementById('rkFilterDrawer');
  const btn = document.getElementById('rkFilterToggleBtn');
  if (!drawer) return;
  const willOpen = !drawer.classList.contains('is-open');
  drawer.classList.toggle('is-open', willOpen);
  if (btn) {
    btn.classList.toggle('is-open', willOpen);
    btn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
  }
  _syncRankingFilterDot();
  if (willOpen && !drawer.dataset.dotWired) {
    drawer.dataset.dotWired = '1';
    drawer.addEventListener('change', _syncRankingFilterDot);
    drawer.addEventListener('click', (e) => {
      if (e.target.closest('.rk-seg__btn')) setTimeout(_syncRankingFilterDot, 30);
    });
  }
}
window.toggleRankingFilterDrawer = toggleRankingFilterDrawer;

document.addEventListener('click', (e) => {
  const rkDrawer = document.getElementById('rkFilterDrawer');
  const rkBtn = document.getElementById('rkFilterToggleBtn');
  if (!rkDrawer || !rkDrawer.classList.contains('is-open')) return;
  if (rkDrawer.contains(e.target) || rkBtn?.contains(e.target)) return;
  rkDrawer.classList.remove('is-open');
  if (rkBtn) { rkBtn.classList.remove('is-open'); rkBtn.setAttribute('aria-expanded', 'false'); }
});

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  const panel = document.getElementById('proposalLivecredDateFilter');
  const btn = document.getElementById('proposalPeriodFilterToggle');
  if (panel && panel.classList.contains('is-open')) {
    panel.classList.remove('is-open');
    if (btn) { btn.classList.remove('is-open'); btn.setAttribute('aria-expanded', 'false'); }
  }
  const rkDrawer = document.getElementById('rkFilterDrawer');
  const rkBtn = document.getElementById('rkFilterToggleBtn');
  if (rkDrawer && rkDrawer.classList.contains('is-open')) {
    rkDrawer.classList.remove('is-open');
    if (rkBtn) { rkBtn.classList.remove('is-open'); rkBtn.setAttribute('aria-expanded', 'false'); }
  }
});

/* ==========================================================================
   Navegação Horizontal Silky-Smooth (Setas Flutuantes Glass + Animação
   Cubic Ease-Out + Arraste com Inércia) na tabela de Propostas
   ========================================================================== */
(function initProposalFluidTopScroll() {
  function wireCard(card) {
    const wrap = card?.querySelector('.table-wrap');
    const table = wrap?.querySelector('table.data-table');
    if (!card || !wrap || !table) return;
    if (wrap.dataset.topScrollWired === '1') return;
    wrap.dataset.topScrollWired = '1';

    let stage = wrap.closest('.prop-table-stage');
    if (!stage) {
      stage = document.createElement('div');
      stage.className = 'prop-table-stage';
      wrap.parentNode.insertBefore(stage, wrap);
      stage.appendChild(wrap);
    }

    stage.querySelectorAll('.prop-edge-fab').forEach(el => el.remove());

    const fabLeft = document.createElement('button');
    fabLeft.type = 'button';
    fabLeft.className = 'prop-edge-fab prop-edge-fab--left';
    fabLeft.setAttribute('aria-label', 'Deslizar para a esquerda');
    fabLeft.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"></polyline></svg>';

    const fabRight = document.createElement('button');
    fabRight.type = 'button';
    fabRight.className = 'prop-edge-fab prop-edge-fab--right';
    fabRight.setAttribute('aria-label', 'Deslizar para a direita');
    fabRight.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg>';

    stage.appendChild(fabLeft);
    stage.appendChild(fabRight);

    let animRaf = 0;
    const cancelAnim = () => {
      if (animRaf) { cancelAnimationFrame(animRaf); animRaf = 0; }
    };

    // Animação customizada cubic-bezier easeOutQuint (super macia e responsiva)
    const smoothScrollTo = (targetLeft, duration = 380) => {
      cancelAnim();
      const startLeft = wrap.scrollLeft;
      const maxScroll = Math.max(0, (table.scrollWidth || wrap.scrollWidth) - wrap.clientWidth);
      const clamped = Math.max(0, Math.min(maxScroll, targetLeft));
      const delta = clamped - startLeft;
      if (Math.abs(delta) < 1) return;
      const t0 = performance.now();
      const tick = (now) => {
        const p = Math.min(1, (now - t0) / duration);
        const eased = 1 - Math.pow(1 - p, 4);
        wrap.scrollLeft = startLeft + delta * eased;
        if (p < 1) {
          animRaf = requestAnimationFrame(tick);
        } else {
          animRaf = 0;
        }
      };
      animRaf = requestAnimationFrame(tick);
    };

    const updateState = () => {
      const sw = table.scrollWidth || wrap.scrollWidth || 0;
      const cw = wrap.clientWidth || 0;
      const maxScroll = Math.max(0, sw - cw);
      const needsScroll = maxScroll > 6;
      stage.classList.toggle('has-left', needsScroll && wrap.scrollLeft > 8);
      stage.classList.toggle('has-right', needsScroll && wrap.scrollLeft < maxScroll - 8);
      fabLeft.classList.toggle('is-visible', needsScroll && wrap.scrollLeft > 8);
      fabRight.classList.toggle('is-visible', needsScroll && wrap.scrollLeft < maxScroll - 8);
    };

    const glideStep = (dir) => {
      const step = Math.max(240, Math.round(wrap.clientWidth * 0.45));
      smoothScrollTo(wrap.scrollLeft + dir * step, 380);
    };
    fabLeft.addEventListener('click', () => glideStep(-1));
    fabRight.addEventListener('click', () => glideStep(1));

    wrap.addEventListener('scroll', updateState, { passive: true });

    // Arrastar com o mouse + inércia suave
    let dragging = false;
    let startX = 0;
    let startLeft = 0;
    let lastX = 0;
    let lastT = 0;
    let velocity = 0;

    wrap.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      if (e.target.closest('button, a, input, select, textarea, label, .prop-hf-trigger')) return;
      cancelAnim();
      dragging = true;
      startX = lastX = e.pageX;
      startLeft = wrap.scrollLeft;
      lastT = performance.now();
      velocity = 0;
      wrap.classList.add('is-dragging');
    });

    window.addEventListener('mousemove', (e) => {
      if (!dragging) return;
      const now = performance.now();
      const dt = Math.max(1, now - lastT);
      velocity = ((e.pageX - lastX) / dt) * 16;
      lastX = e.pageX;
      lastT = now;
      const totalDx = e.pageX - startX;
      if (Math.abs(totalDx) > 3) {
        wrap.scrollLeft = startLeft - totalDx;
      }
    });

    const stopDrag = () => {
      if (!dragging) return;
      dragging = false;
      wrap.classList.remove('is-dragging');
      if (Math.abs(velocity) > 0.6) {
        let v = velocity;
        const step = () => {
          wrap.scrollLeft -= v;
          v *= 0.91;
          if (Math.abs(v) > 0.3) {
            animRaf = requestAnimationFrame(step);
          } else {
            animRaf = 0;
          }
        };
        animRaf = requestAnimationFrame(step);
      }
    };
    window.addEventListener('mouseup', stopDrag);
    window.addEventListener('mouseleave', stopDrag);

    // Shift + roda do mouse desliza com easing suave
    wrap.addEventListener('wheel', (e) => {
      if (e.shiftKey && Math.abs(e.deltaY) > 0) {
        e.preventDefault();
        smoothScrollTo(wrap.scrollLeft + e.deltaY * 1.8, 220);
      }
    }, { passive: false });

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(updateState);
      ro.observe(wrap);
      ro.observe(table);
    }
    const mo = new MutationObserver(updateState);
    mo.observe(table, { childList: true, subtree: true });
    window.addEventListener('resize', updateState, { passive: true });
    setTimeout(updateState, 120);
    setTimeout(updateState, 600);
  }

  window.wireFluidTableScroll = wireCard;

  function boot() {
    const card = document.querySelector('#secManageProposals .proposals-list-card');
    if (card) wireCard(card);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
