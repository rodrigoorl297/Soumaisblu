/* =============================================
   SOU + BLU – Gerenciador de RH
   pages/rh-manager.html
   ============================================= */

'use strict';

/* ══ ESTADO GLOBAL ══ */
var currentUser = null;
let _allCompanies = [];
let _allResumes = [];
let _allJobs = [];
window._allEmployees = window._allEmployees || [];

function _rhEmpSortKey(row) {
  return String(row?.nome || row?.name || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLocaleLowerCase('pt-BR');
}

function _sortRhEmpByName(rows) {
  return (rows || []).slice().sort((a, b) =>
    _rhEmpSortKey(a).localeCompare(_rhEmpSortKey(b), 'pt-BR', { sensitivity: 'base' })
  );
}

function _normRhDept(v) {
  return String(v || '').trim().toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/** Colaboradores SOU+BLU (cadastro RH interno) — exclui parceiros e equipe parceira. */
function _isRhCompanyEmployee(emp) {
  if (!emp) return false;
  const role = String(emp.system_role || emp.role || '').trim().toLowerCase();
  if (role === 'parceiro') return false;
  const dept = _normRhDept(emp.departamento);
  if (dept === 'parceiro') return false;
  const uid = emp.user_id ? String(emp.user_id) : '';
  if (uid && window._PARTNER_NETWORK_USER_IDS?.has(uid)) return false;
  if (uid && typeof isUserInPartnerNetworkSync === 'function') {
    const u = (window._allSystemUsersCache || []).find((x) => String(x.id) === uid);
    if (u && isUserInPartnerNetworkSync(u)) return false;
  }
  return true;
}

function _rhCompanyEmployees(rows) {
  return (rows || []).filter(_isRhCompanyEmployee);
}

window._isRhCompanyEmployee = _isRhCompanyEmployee;
window._rhCompanyEmployees = _rhCompanyEmployees;

let _editingCvId = null;
let _editingJobId = null;

const _RH_DOC_BUCKET = 'rh-docs';

const _RH_CV_FILE_FIELDS = [
  ['cv_anexo_parecer', 'parecer'],
  ['cv_anexo_certidao_civil', 'certidao_civil'],
  ['cv_anexo_certidao_negativa', 'certidao_negativa'],
];

const _RH_EMP_FILE_FIELDS = [
  ['emp_anexo_entrevista_rh', 'entrevista_rh'],
  ['emp_anexo_ficha_rh', 'ficha_rh'],
  ['emp_anexo_rg', 'rg'],
  ['emp_anexo_exame_admissional', 'exame_admissional'],
  ['emp_anexo_contrato', 'contrato'],
  ['emp_anexo_aditivo_1', 'aditivo_1'],
  ['emp_anexo_aditivo_2', 'aditivo_2'],
  ['emp_anexo_aditivo_3', 'aditivo_3'],
  ['emp_anexo_aditivo_4', 'aditivo_4'],
];

function _parseRhAttachments(raw) {
  if (!raw) return {};
  if (typeof raw === 'string') {
    try { return JSON.parse(raw) || {}; } catch { return {}; }
  }
  return raw && typeof raw === 'object' && !Array.isArray(raw) ? { ...raw } : {};
}

function _rhAttachmentOpenUrl(meta) {
  if (!meta) return '';
  const raw = String(meta.url || meta.caminho || '').trim();
  if (!raw) return '';
  if (/^(data:|blob:|https?:\/\/)/i.test(raw)) return raw.replace(/ /g, '%20');
  if (raw.startsWith('/api/file.php')) {
    const base = String((window.SOUBLU_CONFIG && window.SOUBLU_CONFIG.SITE_URL) || window.location.origin || '').replace(/\/+$/, '');
    return base + raw;
  }
  if (raw.startsWith('/uploads/')) {
    const base = String((window.SOUBLU_CONFIG && window.SOUBLU_CONFIG.SITE_URL) || window.location.origin || '').replace(/\/+$/, '');
    return base + raw;
  }
  const base = String((window.SOUBLU_CONFIG && window.SOUBLU_CONFIG.SITE_URL) || window.location.origin || '').replace(/\/+$/, '');
  return `${base}/api/file.php?path=${encodeURIComponent(raw.replace(/^\/+/, ''))}`;
}

async function _uploadRhDoc(file, subPath) {
  if (!file || !file.size) return null;
  const folder = String(subPath || 'geral').replace(/[^a-zA-Z0-9_/-]/g, '_').replace(/^\/+|\/+$/g, '');
  if (typeof uploadImage !== 'function') {
    if (typeof fileToBase64 === 'function') {
      return { url: await fileToBase64(file), nome: file.name || 'documento', caminho: '', uploaded_at: new Date().toISOString() };
    }
    return null;
  }
  const url = await uploadImage(file, _RH_DOC_BUCKET, folder);
  let caminho = '';
  const s = String(url || '');
  const m1 = s.match(/[?&]path=([^&]+)/i);
  if (m1) caminho = decodeURIComponent(m1[1]);
  else {
    const m2 = s.match(/\/uploads\/([^?#]+)/i);
    if (m2) caminho = decodeURIComponent(m2[1]);
    else if (!/^data:/i.test(s) && !/^https?:\/\//i.test(s) && s) caminho = s.replace(/^\/+/, '');
  }
  return {
    url: s,
    caminho,
    nome: file.name || 'documento',
    uploaded_at: new Date().toISOString(),
  };
}

function _renderRhFileSavedHint(inputId, meta, label) {
  const input = document.getElementById(inputId);
  if (!input) return;
  const hostId = `${inputId}_saved_hint`;
  let host = document.getElementById(hostId);
  if (!host) {
    host = document.createElement('div');
    host.id = hostId;
    host.style.cssText = 'margin-top:8px;font-size:12px;line-height:1.5;';
    input.insertAdjacentElement('afterend', host);
  }
  if (!meta || !(meta.url || meta.caminho)) {
    host.innerHTML = '<span class="text-muted">Nenhum arquivo salvo.</span>';
    return;
  }
  const openUrl = _rhAttachmentOpenUrl(meta);
  const nome = _esc(meta.nome || label || 'Documento');
  host.innerHTML = `<span style="color:var(--color-success);font-weight:600;">✓ ${nome}</span> <a href="${_esc(openUrl)}" target="_blank" rel="noopener noreferrer" style="margin-left:8px;">Abrir documento</a>`;
}

function _clearRhFileSavedHints(ids) {
  (ids || []).forEach((inputId) => _renderRhFileSavedHint(inputId, null));
}

async function _collectRhFileField(inputId, existingMeta, subPath) {
  const input = document.getElementById(inputId);
  const file = input?.files?.[0];
  if (!file || !file.size) return existingMeta || null;
  return await _uploadRhDoc(file, subPath);
}

async function _collectRhAttachments(fields, existingAtt, subPath) {
  const out = { ..._parseRhAttachments(existingAtt) };
  for (const [inputId, key] of fields) {
    const up = await _collectRhFileField(inputId, out[key] || null, `${subPath}/${key}`);
    if (up) out[key] = up;
  }
  return out;
}

function _showRhAttachmentHints(fields, attachments) {
  const att = _parseRhAttachments(attachments);
  fields.forEach(([inputId, key]) => _renderRhFileSavedHint(inputId, att[key], key));
}

const _RH_ALLOWED_ROLES = [
  'master', 'fundador', 'desenvolvedor', 'rh', 'gerente',
  'juridico', 'gerencia', 'financeiro', 'diretoria',
];

const _RH_TAB_TITLES = {
  inicio: 'Visão Geral · RH',
  sonhos: 'Painel dos Sonhos',
  conta: 'Minha Conta',
  kanban: 'Esteira Seletiva',
  vagas: 'Vagas',
  empresa: 'Empresas Parceiras',
  curriculo: 'Currículos / Candidatos',
  cargo: 'Cargos',
  funcionario: 'Funcionários',
  feedback: 'Feedbacks',
  justificativa: 'Justificativa de Falta',
  punicao: 'Registro Punição',
  demissao: 'Demissão',
  treinamentos: 'Treinamentos',
  folha: 'Folha de Pagamento',
  relatorios: 'Relatórios',
  ranking: 'Ranking Vendas',
  parceiro: 'Cadastrar Parceiros',
};

const _RH_ROLE_LABELS = {
  master: 'Master',
  fundador: 'Fundador',
  desenvolvedor: 'Desenvolvimento / TI',
  rh: 'RH',
  gerente: 'Gerente',
  gerencia: 'Gerência',
  financeiro: 'Financeiro',
  financial: 'Financeiro',
  juridico: 'Jurídico',
  diretoria: 'Diretoria',
  vendedor: 'Vendedor',
  backoffice: 'Backoffice',
  supervisor: 'Supervisor',
  portaria: 'Portaria',
};

const _PERM_CHECKBOX_IDS = [
  'canMasterPanel', 'canSaques', 'canCadFunc', 'canProposta', 'canClientes',
  'canPartnerOpsHub', 'canRanking', 'canLoja', 'canSimulacao', 'canChamados',
  'canSupervisorPanel', 'canPartnerDashboard', 'canLeadsManager', 'canTreinamentos',
  'canTimIndicacao', 'canTimEsteira', 'canContestacao', 'canFiscalParceiro',
  'canMarketplaceBlu', 'canFornecedorFinanceiro', 'canContaCorrente',
];

/* ══ HELPERS ══ */
function _esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function _digits(v) {
  return String(v ?? '').replace(/\D/g, '');
}

function _fmtCnpj(v) {
  const d = _digits(v);
  if (d.length !== 14) return v || '';
  return d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
}

function _fmtCpf(v) {
  const d = _digits(v);
  if (d.length !== 11) return v || '';
  return d.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4');
}

const _lastRhFonteBundle = { cv: null, emp: null };

function _fonteDateToInput(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  return '';
}

function _fmtPis(digits) {
  const d = _digits(digits);
  if (d.length !== 11) return digits || '';
  return d.replace(/^(\d{3})(\d{5})(\d{2})$/, '$1.$2.$3-$4');
}

function _rhMetaFromRow(row) {
  let meta = row?.fontedata_meta;
  if (typeof meta === 'string') {
    try { meta = JSON.parse(meta); } catch { meta = null; }
  }
  return meta && typeof meta === 'object' ? meta : null;
}

function _renderRhFonteInfo(prefix, bundle) {
  const el = document.getElementById(`${prefix}_fontedata_info`);
  if (!el) return;
  const html = (typeof FonteData !== 'undefined' && FonteData.formatRhConsultaSummary)
    ? FonteData.formatRhConsultaSummary(bundle)
    : '';
  if (!html) {
    el.style.display = 'none';
    el.innerHTML = '';
    return;
  }
  el.style.display = '';
  el.innerHTML = html;
}

function _applyRhFonteBundle(prefix, bundle) {
  _lastRhFonteBundle[prefix] = bundle;
  const nomeId = prefix === 'emp' ? 'emp_nome' : 'cv_nome';

  if (bundle?.basico?.ok && bundle.basico.client) {
    const c = bundle.basico.client;
    if (c.name) _set(nomeId, c.name);
    if (prefix === 'cv') {
      if (c.phone1) _set('cv_contato', c.phone1);
      if (c.email) _set('cv_email', c.email);
    } else {
      if (c.phone1) _set('emp_contato', c.phone1);
      if (c.email) _set('emp_email_pessoal', c.email);
    }
    const bd = _fonteDateToInput(c.birthDate);
    if (bd && !_val(`${prefix}_data_nascimento`)) _set(`${prefix}_data_nascimento`, bd);
  }

  if (bundle?.receita?.ok && bundle.receita.receita) {
    const r = bundle.receita.receita;
    if (r.nome) _set(nomeId, r.nome);
    const dn = _fonteDateToInput(r.data_nascimento);
    if (dn) _set(`${prefix}_data_nascimento`, dn);
    _set(`${prefix}_situacao_rf`, r.situacao_cadastral || '');
  }

  if (bundle?.pis?.ok && bundle.pis.pis) {
    const p = bundle.pis.pis;
    if (p.pis) _set(`${prefix}_pis`, _fmtPis(p.pis));
  }

  _renderRhFonteInfo(prefix, bundle);
}

function _fonteMetaForSave(prefix) {
  const bundle = _lastRhFonteBundle[prefix];
  if (!bundle) return null;
  return {
    consultado_em: new Date().toISOString(),
    receita: bundle.receita?.ok ? bundle.receita.receita : (bundle.receita?.error || null),
    pis: bundle.pis?.ok ? bundle.pis.pis : (bundle.pis?.error || null),
    basico: bundle.basico?.ok ? bundle.basico.client : (bundle.basico?.error || null),
  };
}

async function _consultarFonteDataRh(prefix) {
  const cpfId = prefix === 'emp' ? 'emp_cpf' : 'cv_cpf';
  const cpf = _digits(_val(cpfId));
  if (cpf.length !== 11) {
    showToast('Informe um CPF válido (11 dígitos).', 'warning');
    return null;
  }
  if (typeof FonteData === 'undefined' || typeof FonteData.lookupRhPerson !== 'function') {
    showToast('API FonteData não disponível. Recarregue a página.', 'error');
    return null;
  }

  const dataNasc = _val(`${prefix}_data_nascimento`);
  showLoading('Consultando Receita Federal, PIS e cadastro...');
  try {
    const bundle = await FonteData.lookupRhPerson(cpf, dataNasc);
    if (!bundle.ok) {
      _renderRhFonteInfo(prefix, bundle);
      showToast(bundle.error || 'Nenhuma consulta retornou dados.', 'warning');
      return bundle;
    }
    _applyRhFonteBundle(prefix, bundle);
    const parts = [];
    if (bundle.receita?.ok) parts.push('Receita Federal');
    if (bundle.pis?.ok) parts.push('PIS');
    if (bundle.basico?.ok) parts.push('cadastro');
    showToast(`Consultas concluídas: ${parts.join(', ') || 'dados carregados'}.`, 'success');
    return bundle;
  } catch (e) {
    console.error('[RH] _consultarFonteDataRh:', e);
    showToast('Falha nas consultas FonteData.', 'error');
    return null;
  } finally {
    hideLoading();
  }
}

function _loadRhFonteFieldsFromRow(prefix, row) {
  if (!row) {
    _set(`${prefix}_data_nascimento`, '');
    _set(`${prefix}_pis`, '');
    _set(`${prefix}_situacao_rf`, '');
    _renderRhFonteInfo(prefix, null);
    _lastRhFonteBundle[prefix] = null;
    return;
  }
  const meta = _rhMetaFromRow(row);
  const dn = _fonteDateToInput(row.data_nascimento || meta?.receita?.data_nascimento || meta?.pis?.data_nascimento);
  if (dn) _set(`${prefix}_data_nascimento`, dn);
  const pis = row.pis || meta?.pis?.pis || meta?.pis?.pis_formatado;
  if (pis) _set(`${prefix}_pis`, _fmtPis(pis));
  const sit = row.situacao_cadastral || meta?.receita?.situacao_cadastral;
  if (sit) _set(`${prefix}_situacao_rf`, sit);
  if (meta) {
    _renderRhFonteInfo(prefix, {
      ok: true,
      receita: meta.receita && typeof meta.receita === 'object' && !meta.receita.error
        ? { ok: true, receita: meta.receita } : { ok: false, error: meta.receita },
      pis: meta.pis && typeof meta.pis === 'object' && !meta.pis.error
        ? { ok: true, pis: meta.pis } : { ok: false, error: meta.pis },
      basico: meta.basico && typeof meta.basico === 'object' && !meta.basico.error
        ? { ok: true, client: meta.basico } : { ok: false, error: meta.basico },
    });
  } else {
    _renderRhFonteInfo(prefix, null);
  }
  _lastRhFonteBundle[prefix] = null;
}

function _fmtDate(iso) {
  if (!iso) return '—';
  try {
    return new Date(`${String(iso).slice(0, 10)}T12:00:00`).toLocaleDateString('pt-BR');
  } catch {
    return '—';
  }
}

function _val(id) {
  return document.getElementById(id)?.value ?? '';
}

function _set(id, v) {
  const el = document.getElementById(id);
  if (el) el.value = v ?? '';
}

/** Prefixo fixo — não usar _gerarProtocoloRh de rh-ops.js (carregado depois e exige prefix). */
function _gerarProtocoloRhManager(prefix = 'RH') {
  const d = new Date();
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  const seq = String(Math.floor(1000 + Math.random() * 9000));
  return `${prefix}-${ymd}-${seq}`;
}

function gerarProtocoloCurriculo() {
  const p = _gerarProtocoloRhManager('RH');
  _set('cv_protocolo', p);
  return p;
}

function gerarProtocoloCargo() {
  const p = _gerarProtocoloRhManager('RH');
  _set('jg_protocolo', p);
  return p;
}

async function _ensureRhDatabaseReady() {
  const banner = document.getElementById('rhDbStatusBanner');
  try {
    const core = await DB.ensureRhTablesOnline();
    const c = window.SOUBLU_CONFIG || {};
    const key = c.API_KEY;
    const base = String(c.API_BASE_URL || c.SITE_URL || location.origin).replace(/\/+$/, '');
    let cbo = { ok: true, skipped: true };

    if (key && c.DB_BACKEND === 'hostinger') {
      const flag = sessionStorage.getItem('soublu_rh_cbo_migrated');
      if (flag !== '1') {
        const ctrl = new AbortController();
        const tid = setTimeout(() => ctrl.abort(), 8000);
        let res;
        try {
          res = await fetch(`${base}/api/migrate-rh-cbo.php`, {
            headers: { apikey: key, 'X-API-Key': key },
            signal: ctrl.signal,
          });
        } finally {
          clearTimeout(tid);
        }
        cbo = await res.json().catch(() => ({}));
        if (res.ok && cbo.ok) sessionStorage.setItem('soublu_rh_cbo_migrated', '1');
      }
    }

    if (banner) {
      if (core?.ok === false || cbo?.ok === false) {
        banner.style.display = '';
        banner.innerHTML = `<div class="alert alert-warning" style="margin:0;">Aviso: migração RH online incompleta. Alguns dados podem não sincronizar.</div>`;
      } else {
        banner.style.display = 'none';
      }
    }
    return { ok: true, core, cbo };
  } catch (e) {
    console.warn('[RH] _ensureRhDatabaseReady:', e);
    if (banner) {
      banner.style.display = '';
      banner.innerHTML = `<div class="alert alert-warning" style="margin:0;">Não foi possível validar tabelas RH: ${_esc(e.message || e)}</div>`;
    }
    return { ok: false, error: e.message };
  }
}

function _rhDefaultTab() {
  return 'inicio';
}

function renderRhDashboard() {
  const body = document.getElementById('rhDashBody');
  const greet = document.getElementById('rhDashGreeting');
  if (greet && currentUser) {
    const first = String(currentUser.name || '').trim().split(/\s+/)[0] || 'RH';
    greet.textContent = `${_rhGreeting()}, ${first}!`;
  }
  if (!body) return;

  const allEmps = _rhCompanyEmployees(window._allEmployees || []);
  const activeEmps = allEmps.filter((e) => !e.demitido && String(e.status || 'ativo').toLowerCase() !== 'inativo' && String(e.status || '').toLowerCase() !== 'demitido');
  const dismissedEmps = allEmps.filter((e) => e.demitido || String(e.status || '').toLowerCase() === 'demitido');
  const resumes = _allResumes || [];
  const jobs = _allJobs || [];

  const now = new Date();
  const curMonth = now.getMonth() + 1;
  const curDay = now.getDate();

  const bdays = activeEmps.map((e) => {
    const raw = String(e.data_nascimento || '').slice(0, 10);
    const m = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return null;
    const mo = parseInt(m[2], 10);
    const dy = parseInt(m[3], 10);
    if (mo !== curMonth) return null;
    return { emp: e, day: dy, isToday: dy === curDay };
  }).filter(Boolean).sort((a, b) => a.day - b.day);

  const probEmps = activeEmps.map((e) => {
    const raw = String(e.data_admissao || '').slice(0, 10);
    const m = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return null;
    const adm = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    const days = Math.floor((now - adm) / 86400000);
    if (days < 0 || days > 90) return null;
    return { emp: e, days, left: Math.max(0, 90 - days) };
  }).filter(Boolean).sort((a, b) => a.left - b.left);

  const stCount = { triagem: 0, entrevista: 0, contratado: 0, recusado: 0 };
  resumes.forEach((r) => {
    const s = String(r.status || 'triagem').toLowerCase();
    if (stCount[s] !== undefined) stCount[s] += 1;
    else stCount.triagem += 1;
  });
  const pipelineOpen = stCount.triagem + stCount.entrevista;

  const deptMap = {};
  activeEmps.forEach((e) => {
    const d = String(e.departamento || 'Sem departamento').trim() || 'Sem departamento';
    deptMap[d] = (deptMap[d] || 0) + 1;
  });
  const deptRows = Object.entries(deptMap).sort((a, b) => b[1] - a[1]);
  const maxDept = deptRows.length ? deptRows[0][1] : 1;

  const warnCount = activeEmps.filter((e) => (Number(e.advertencias) || 0) > 0 || (Number(e.suspensoes) || 0) > 0).length;
  const initials = (str) => String(str || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0] || '').join('').toUpperCase() || '?';

  const bdaysHtml = bdays.length
    ? bdays.map(({ emp, day, isToday }) => `
        <div class="rh-dash-person${isToday ? ' is-today' : ''}">
          <span class="rh-dash-person__av">${_esc(initials(emp.nome || emp.name))}</span>
          <div class="rh-dash-person__body">
            <div class="rh-dash-person__name">${_esc(emp.nome || emp.name || '—')}</div>
            <div class="rh-dash-person__sub">${_esc(emp.departamento || 'Equipe SOU+BLU')}</div>
          </div>
          <span class="rh-dash-person__pill${isToday ? ' is-today' : ''}">${isToday ? 'Hoje' : `Dia ${String(day).padStart(2, '0')}`}</span>
        </div>`).join('')
    : '<div class="rh-dash-empty">Nenhum aniversariante cadastrado neste mês.</div>';

  const probHtml = probEmps.length
    ? probEmps.slice(0, 8).map(({ emp, days, left }) => `
        <div class="rh-dash-person">
          <span class="rh-dash-person__av">${_esc(initials(emp.nome || emp.name))}</span>
          <div class="rh-dash-person__body">
            <div class="rh-dash-person__name">${_esc(emp.nome || emp.name || '—')}</div>
            <div class="rh-dash-person__sub">${_esc(emp.departamento || '—')} · ${days}d de casa</div>
          </div>
          <span class="rh-dash-person__pill">${left === 0 ? 'Vence hoje' : `Faltam ${left}d`}</span>
        </div>`).join('')
    : '<div class="rh-dash-empty">Nenhum colaborador em período de experiência (≤ 90 dias).</div>';

  const deptHtml = deptRows.length
    ? deptRows.map(([dept, count]) => {
        const pct = Math.max(8, Math.round((count / maxDept) * 100));
        return `<div class="rh-dash-bar-row">
          <div class="rh-dash-bar-row__top">
            <span class="rh-dash-bar-row__name">${_esc(dept)}</span>
            <span class="rh-dash-bar-row__val">${count}</span>
          </div>
          <div class="rh-dash-bar-track"><div class="rh-dash-bar-fill" style="width:${pct}%"></div></div>
        </div>`;
      }).join('')
    : '<div class="rh-dash-empty">Nenhum colaborador ativo encontrado.</div>';

  const activeSubTab = window._rhDashPeopleTab === 'exp' ? 'exp' : 'bday';

  body.innerHTML = `
    <div class="rh-dash-kpis">
      <button type="button" class="rh-dash-kpi rh-dash-kpi--primary" onclick="switchTab('funcionario')">
        <span class="rh-dash-kpi__label">Colaboradores ativos</span>
        <span class="rh-dash-kpi__val">${activeEmps.length}</span>
        <span class="rh-dash-kpi__sub">${jobs.length} cargo(s) · ${probEmps.length} em experiência</span>
      </button>
      <button type="button" class="rh-dash-kpi" onclick="switchTab('kanban')">
        <span class="rh-dash-kpi__label">Candidatos na esteira</span>
        <span class="rh-dash-kpi__val">${pipelineOpen}</span>
        <span class="rh-dash-kpi__sub">${stCount.triagem} triagem · ${stCount.entrevista} entrevista</span>
      </button>
      <button type="button" class="rh-dash-kpi" onclick="switchRhDashPeopleTab('bday')">
        <span class="rh-dash-kpi__label">Aniversariantes do mês</span>
        <span class="rh-dash-kpi__val">${bdays.length}</span>
        <span class="rh-dash-kpi__sub">${bdays.filter((x) => x.isToday).length ? 'Há aniversariante hoje' : 'Mês atual'}</span>
      </button>
      <button type="button" class="rh-dash-kpi" onclick="switchTab('punicao')">
        <span class="rh-dash-kpi__label">Atenção / Desligados</span>
        <span class="rh-dash-kpi__val">${warnCount} / ${dismissedEmps.length}</span>
        <span class="rh-dash-kpi__sub">Com ocorrência · Desligados</span>
      </button>
    </div>

    <div class="rh-dash-grid">
      <div class="rh-dash-card">
        <div class="rh-dash-card__head">
          <div>
            <h3 class="rh-dash-card__title">Agenda de Pessoas</h3>
            <p class="rh-dash-card__sub">Aniversariantes do mês e colaboradores em experiência</p>
          </div>
          <div class="rh-dash-mini-tabs">
            <button type="button" class="rh-dash-mini-tab${activeSubTab === 'bday' ? ' is-active' : ''}" onclick="switchRhDashPeopleTab('bday')">Aniversários (${bdays.length})</button>
            <button type="button" class="rh-dash-mini-tab${activeSubTab === 'exp' ? ' is-active' : ''}" onclick="switchRhDashPeopleTab('exp')">Experiência (${probEmps.length})</button>
          </div>
        </div>
        <div class="rh-dash-list" id="rhDashBdayList" style="${activeSubTab === 'bday' ? '' : 'display:none;'}">${bdaysHtml}</div>
        <div class="rh-dash-list" id="rhDashExpList" style="${activeSubTab === 'exp' ? '' : 'display:none;'}">${probHtml}</div>
      </div>

      <div class="rh-dash-col-stack">
        <div class="rh-dash-card">
          <div class="rh-dash-card__head">
            <div>
              <h3 class="rh-dash-card__title">Equipe por departamento</h3>
              <p class="rh-dash-card__sub">${activeEmps.length} colaboradores ativos distribuídos</p>
            </div>
            <button type="button" class="btn btn-outline btn-sm" onclick="switchTab('funcionario')">Ver equipe</button>
          </div>
          <div class="rh-dash-bars">${deptHtml}</div>
        </div>

        <div class="rh-dash-card">
          <div class="rh-dash-card__head">
            <div>
              <h3 class="rh-dash-card__title">Funil de Recrutamento</h3>
              <p class="rh-dash-card__sub">${resumes.length} currículo(s) registrado(s)</p>
            </div>
            <button type="button" class="btn btn-outline btn-sm" onclick="switchTab('kanban')">Abrir esteira</button>
          </div>
          <div class="rh-dash-funnel">
            <div class="rh-dash-funnel__item" onclick="switchTab('kanban')"><strong>${stCount.triagem}</strong><span>Triagem</span></div>
            <div class="rh-dash-funnel__item" onclick="switchTab('kanban')"><strong>${stCount.entrevista}</strong><span>Entrevista</span></div>
            <div class="rh-dash-funnel__item is-blue" onclick="switchTab('kanban')"><strong>${stCount.contratado}</strong><span>Contratado</span></div>
            <div class="rh-dash-funnel__item" onclick="switchTab('curriculo')"><strong>${stCount.recusado}</strong><span>Recusado</span></div>
          </div>
        </div>
      </div>
    </div>`;
}

window.switchRhDashPeopleTab = function (tab) {
  window._rhDashPeopleTab = tab === 'exp' ? 'exp' : 'bday';
  const bList = document.getElementById('rhDashBdayList');
  const eList = document.getElementById('rhDashExpList');
  if (bList) bList.style.display = window._rhDashPeopleTab === 'bday' ? '' : 'none';
  if (eList) eList.style.display = window._rhDashPeopleTab === 'exp' ? '' : 'none';
  document.querySelectorAll('.rh-dash-mini-tab').forEach((btn, idx) => {
    btn.classList.toggle('is-active', (idx === 0 && window._rhDashPeopleTab === 'bday') || (idx === 1 && window._rhDashPeopleTab === 'exp'));
  });
};
window.renderRhDashboard = renderRhDashboard;

function _rhGreeting() {
  const hour = Number(new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    hour: 'numeric',
    hour12: false,
  }).format(new Date()));
  if (hour < 12) return 'Bom dia';
  if (hour < 18) return 'Boa tarde';
  return 'Boa noite';
}

function _updateRhFuncionarioGreeting() {
  const el = document.getElementById('rhFuncionarioGreeting');
  if (!el || !currentUser) return;
  const name = String(currentUser.name || '').trim().split(/\s+/)[0] || 'gestor';
  el.textContent = `${_rhGreeting()}, ${name}! Cadastre e atualize colaboradores com o formulário completo de RH.`;
}

function _applyRhChrome(role) {
  const r = String(role || '').toLowerCase();
  const isJuridico = r === 'juridico';
  const showSonhos = typeof PainelSonhos !== 'undefined' && PainelSonhos.eligible(r);

  document.querySelectorAll('.juridico-section-label, .juridico-nav').forEach((el) => {
    el.style.display = isJuridico ? '' : 'none';
  });
  document.querySelectorAll('.rh-mgmt-label, .rh-mgmt-only').forEach((el) => {
    el.style.display = isJuridico ? 'none' : '';
  });
  document.querySelectorAll('.juridico-only').forEach((el) => {
    el.style.display = isJuridico ? '' : 'none';
  });

  document.querySelectorAll('.nav-item[data-tab="sonhos"]').forEach((el) => {
    el.style.display = showSonhos ? '' : 'none';
  });

  document.querySelectorAll('.sidebar-nav .nav-section-label').forEach((lbl) => {
    if (lbl.textContent.trim().toLowerCase() === 'início') {
      lbl.style.display = (showSonhos || isJuridico) ? '' : 'none';
    }
  });

  const tabSonhos = document.getElementById('tab-sonhos');
  if (tabSonhos) tabSonhos.style.display = showSonhos ? '' : 'none';
}

function _renderRhSidebarUser(user) {
  const name = user?.name || 'Usuário';
  const role = _RH_ROLE_LABELS[user?.role] || user?.role || '—';
  const initials = (name.trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('') || '?').toUpperCase();
  const photo = typeof resolvePhotoUrl === 'function' ? resolvePhotoUrl(user?.photo_url) : (user?.photo_url || '');

  const nameEl = document.getElementById('userName');
  const roleEl = document.getElementById('userRole');
  const avatarEl = document.getElementById('userAvatar');
  const topName = document.getElementById('topbarUserName');
  const topAvatar = document.getElementById('topbarAvatar');

  if (nameEl) nameEl.textContent = name;
  if (roleEl) roleEl.textContent = role;
  if (topName) {
    topName.textContent = name;
    topName.style.display = '';
  }

  const avatarHtml = photo
    ? `<img src="${_esc(photo)}" alt=""/>`
    : initials;

  if (avatarEl) avatarEl.innerHTML = avatarHtml;
  if (topAvatar) {
    topAvatar.innerHTML = avatarHtml;
    topAvatar.style.display = '';
  }
}

function _collectPermissoesFromForm() {
  const permissions = {};
  _PERM_CHECKBOX_IDS.forEach((key) => {
    const el = document.getElementById(`perm_${key}`);
    if (el) permissions[key] = !!el.checked;
  });
  return permissions;
}

function _fillPermissoesForm(perms) {
  const p = perms || {};
  _PERM_CHECKBOX_IDS.forEach((key) => {
    const el = document.getElementById(`perm_${key}`);
    if (el) el.checked = !!p[key];
  });
}

async function _syncRhUserFromEmployee(emp, password) {
  const email = DB.normalizeEmail(emp.email || emp.email_pessoal || '');
  if (!email) return null;

  const users = await DB.getAllUsers().catch(() => []);
  const cpf = _digits(emp.cpf);
  let u = users.find((x) =>
    (cpf && x.cpf && _digits(x.cpf) === cpf)
    || (email && x.email && String(x.email).toLowerCase() === email)
  );

  const userData = {
    name: emp.nome || emp.name || '',
    email,
    cpf: cpf || null,
    phone: emp.contato || emp.phone || null,
    matricula: emp.matricula || undefined,
    department: emp.departamento || 'Geral',
    role: emp.role || emp.system_role || 'vendedor',
    permissions: emp.permissions || _collectPermissoesFromForm(),
  };
  if (emp.supervisor_id) {
    userData.admin_id = emp.supervisor_id;
  } else if (typeof ADMIN_ID !== 'undefined') {
    userData.admin_id = ADMIN_ID;
  }

  if (password) userData.password = password;

  if (u?.id) {
    await DB.updateUser(u.id, userData);
    return u.id;
  }

  if (!password) return null;
  const created = await DB.addUser({
    ...userData,
    password,
    balance: 0,
    points: 0,
  });
  return created?.id || null;
}

/* ══ MODAIS ══ */
function openModalRH(id) {
  if (typeof openModal === 'function') openModal(id);
  else document.getElementById(id)?.classList.add('open');
}

function closeModalRH(id) {
  if (typeof closeModal === 'function') closeModal(id);
  const el = typeof id === 'string' ? document.getElementById(id) : id;
  if (el) {
    el.classList.remove('open', 'active');
    el.style.display = '';
    el.style.opacity = '';
    el.style.visibility = '';
    el.style.pointerEvents = '';
  }
}

/* ══ NAVEGAÇÃO ══ */
function switchTab(tabId) {
  document.querySelectorAll('.tab-content').forEach((t) => {
    t.classList.remove('active');
    t.style.display = 'none';
  });
  document.querySelectorAll('.nav-item[data-tab]').forEach((n) => n.classList.remove('active'));

  const tab = document.getElementById(`tab-${tabId}`);
  const isRecrut = ['kanban', 'curriculo', 'vagas'].includes(tabId);
  const nav = document.querySelector(`.nav-item[data-tab="${isRecrut ? 'recrutamento' : tabId}"]`);
  if (tab) {
    tab.classList.add('active');
    tab.style.display = '';
  }
  if (nav) nav.classList.add('active');

  const titleEl = document.getElementById('pageTitle');
  if (titleEl) titleEl.textContent = _RH_TAB_TITLES[tabId] || tabId;

  if (tabId === 'inicio') renderRhDashboard();
  if (tabId === 'curriculo') renderResumeList();
  if (tabId === 'cargo') renderJobList();
  if (tabId === 'funcionario') {
    _updateRhFuncionarioGreeting();
    renderEmployeeList();
    renderRhDashboard();
  }
  if (tabId === 'justificativa' && typeof renderJustificativaList === 'function') {
    renderJustificativaList();
  }
  if (tabId === 'punicao' && typeof renderPunicaoList === 'function') {
    renderPunicaoList();
  }
  if (tabId === 'demissao' && typeof renderDemissaoList === 'function') {
    renderDemissaoList();
  }
  if (tabId === 'sonhos' && typeof PainelSonhos !== 'undefined') {
    PainelSonhos.render('painelSonhosRoot');
  }
  if (tabId === 'conta' && typeof renderProfile === 'function') {
    renderProfile();
    document.getElementById('tab-conta')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  if (tabId === 'kanban' && typeof renderKanban === 'function') {
    renderKanban();
  }
  if (tabId === 'feedback' && typeof renderRhFeedbackList === 'function') {
    renderRhFeedbackList();
  }
  if (tabId === 'vagas' && window.RhVagas && typeof window.RhVagas.render === 'function') {
    window.RhVagas.render();
  }
  if (tabId === 'fotos_equipe' && typeof renderRhPhotosSection === 'function') {
    renderRhPhotosSection();
  }
  if (tabId === 'folha') {
    initRhFolhaTab();
  }
  if (tabId === 'treinamentos') {
    initRhTreinamentosTab();
  }
  if (tabId === 'relatorios') {
    if (typeof initRhRelatoriosHub === 'function') initRhRelatoriosHub();
    if (typeof renderRhRelatoriosHub === 'function') renderRhRelatoriosHub();
  }
  if (tabId === 'parceiro' && typeof renderRhPartnersPanel === 'function') {
    renderRhPartnersPanel();
  }
}

function openRhRankingTab() {
  switchTab('relatorios');
  if (typeof switchRhRelatorio === 'function') switchRhRelatorio('ranking');
  const titleEl = document.getElementById('pageTitle');
  if (titleEl) titleEl.textContent = _RH_TAB_TITLES.ranking || 'Ranking Vendas';
}

function openRhFolhaTab() {
  switchTab('folha');
}

function initRhTreinamentosTab() {
  const frame = document.getElementById('rhTreinamentosFrame');
  if (!frame || frame.dataset.loaded === '1') return;
  const inPagesDir = /\/pages\//i.test(window.location.pathname || '');
  let href = (typeof Auth !== 'undefined' && typeof Auth.treinamentosPageHrefFresh === 'function')
    ? Auth.treinamentosPageHrefFresh()
    : (inPagesDir ? 'treinamentos.html' : 'pages/treinamentos.html');
  href += (href.includes('?') ? '&' : '?') + 'embed=1&tab=tab-notas&v=trn20261211a';
  frame.src = href;
  frame.dataset.loaded = '1';
}

/* ══ FOLHA DE PAGAMENTO INTEGRADA NO PAINEL RH ══ */
let _rhFolhaPartners = [];
let _rhFolhaRows = [];
let _rhFolhaProto = '';

function _rhFolhaFmtMoney(v) {
  const n = parseFloat(v) || 0;
  return 'R$ ' + n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function _rhFolhaGenProto() {
  const d = new Date();
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  const r = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `FLH-${ymd}-${r}`;
}

async function initRhFolhaTab() {
  const mesEl = document.getElementById('rhFolhaMes');
  if (mesEl && !mesEl.value) {
    const d = new Date();
    mesEl.value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }
  if (!_rhFolhaProto) _rhFolhaProto = _rhFolhaGenProto();
  const protoEl = document.getElementById('rhFolhaProto');
  if (protoEl) protoEl.textContent = _rhFolhaProto;

  const orgSel = document.getElementById('rhFolhaOrg');
  if (orgSel && !orgSel.dataset.loaded) {
    orgSel.dataset.loaded = '1';
    try {
      _rhFolhaPartners = typeof DB.getPartners === 'function' ? await DB.getPartners().catch(() => []) : [];
    } catch (_) { _rhFolhaPartners = []; }
    const activeP = (_rhFolhaPartners || []).filter((p) => p.active !== false)
      .sort((a, b) => String(a.razao_social || '').localeCompare(String(b.razao_social || ''), 'pt-BR'));
    orgSel.innerHTML = '<option value="__interna__">Equipe Interna · SOU+BLU</option>' +
      activeP.map((p) => `<option value="${_esc(p.id)}">${_esc(p.razao_social || 'Parceiro')}${p.cnpj ? ` — ${_esc(_fmtCnpj(p.cnpj))}` : ''}</option>`).join('');
  }
  await renderRhFolhaTable();
}

async function renderRhFolhaTable() {
  const tbody = document.getElementById('rhFolhaBody');
  if (!tbody) return;
  const orgId = document.getElementById('rhFolhaOrg')?.value || '__interna__';
  const mes = document.getElementById('rhFolhaMes')?.value || '';
  const draftKey = `soublu_rh_folha_${orgId}_${mes}`;
  let draftMap = {};
  try {
    const raw = JSON.parse(localStorage.getItem(draftKey) || 'null');
    if (raw && Array.isArray(raw.rows)) {
      raw.rows.forEach((r) => { draftMap[String(r.id)] = r; });
    }
  } catch (_) {}

  let rows = [];
  if (orgId === '__interna__') {
    const emps = _rhCompanyEmployees(window._allEmployees || [])
      .filter((e) => !e.demitido && String(e.status || 'ativo').toLowerCase() !== 'demitido' && String(e.status || 'ativo').toLowerCase() !== 'inativo');
    const sysUsers = window._allSystemUsersCache || [];
    rows = _sortRhEmpByName(emps).map((e) => {
      const linked = e.user_id ? sysUsers.find((u) => String(u.id) === String(e.user_id)) : null;
      const pix = e.chave_pix || linked?.pix_key || linked?.payment_saved?.pix?.pix_key || '';
      const saved = draftMap[String(e.id)] || {};
      return {
        id: String(e.id),
        nome: e.nome || e.name || '—',
        cpf: _fmtCpf(e.cpf),
        setor: e.departamento || '—',
        cargo: _jobLabel(e.cargo_id || e.cargo),
        matricula: e.matricula || linked?.matricula || '—',
        pix: pix || '—',
        valor: saved.valor != null ? String(saved.valor) : '',
        incluido: saved.incluido !== false,
      };
    });
  } else {
    const p = (_rhFolhaPartners || []).find((x) => String(x.id) === String(orgId));
    let team = [];
    if (p?.user_id && typeof DB.getPartnerTeam === 'function') {
      team = await DB.getPartnerTeam(p.user_id).catch(() => []);
    }
    rows = (team || []).filter((u) => u.active !== false).map((u) => {
      const pix = u.pix_key || u.payment_saved?.pix?.pix_key || '';
      const saved = draftMap[String(u.id)] || {};
      return {
        id: String(u.id),
        nome: u.name || '—',
        cpf: _fmtCpf(u.cpf),
        setor: u.department || 'Parceiro',
        cargo: _RH_ROLE_LABELS[u.role] || u.role || '—',
        matricula: u.matricula || '—',
        pix: pix || '—',
        valor: saved.valor != null ? String(saved.valor) : '',
        incluido: saved.incluido !== false,
      };
    });
  }

  _rhFolhaRows = rows;
  const titleEl = document.getElementById('rhFolhaTableTitle');
  const orgLabel = orgId === '__interna__'
    ? 'Equipe Interna · SOU+BLU'
    : ((_rhFolhaPartners || []).find((x) => String(x.id) === String(orgId))?.razao_social || 'Parceiro');
  if (titleEl) titleEl.textContent = `${orgLabel} (${rows.length})`;
  const statMes = document.getElementById('rhFolhaStatMes');
  if (statMes && mes) {
    const [yy, mm] = mes.split('-');
    statMes.textContent = `Referência ${mm}/${yy}`;
  }

  if (!rows.length) {
    tbody.innerHTML = '<tr><td colspan="7" class="text-center text-muted" style="padding:28px;">Nenhum colaborador ativo encontrado.</td></tr>';
    updateRhFolhaSummary();
    return;
  }

  tbody.innerHTML = rows.map((r, idx) => `
    <tr class="rh-folha-row" data-search="${_esc(`${r.nome} ${r.cpf} ${r.setor} ${r.cargo}`.toLowerCase())}">
      <td><input type="checkbox" class="rh-folha-chk" data-idx="${idx}" ${r.incluido ? 'checked' : ''} onchange="onRhFolhaRowChange(${idx})"/></td>
      <td><strong>${_esc(r.nome)}</strong><div style="font-size:12px;color:var(--muted);">${_esc(r.cpf || '—')}</div></td>
      <td><div>${_esc(r.setor)}</div><div style="font-size:12px;color:var(--muted);">${_esc(r.cargo)}</div></td>
      <td style="white-space:nowrap;">${_esc(r.matricula)}</td>
      <td><input type="number" class="form-control rh-folha-val" data-idx="${idx}" min="0" step="0.01" placeholder="0,00" value="${_esc(r.valor)}" oninput="onRhFolhaRowChange(${idx})"/></td>
      <td style="font-size:12.5px;">${_esc(r.pix)}</td>
      <td class="rh-folha-st" data-idx="${idx}">${r.incluido ? '<span class="badge badge-info">Incluído</span>' : '<span class="badge badge-muted">Excluído</span>'}</td>
    </tr>`).join('');

  updateRhFolhaSummary();
}

function onRhFolhaRowChange(idx) {
  const row = _rhFolhaRows[idx];
  if (!row) return;
  const chk = document.querySelector(`.rh-folha-chk[data-idx="${idx}"]`);
  const inp = document.querySelector(`.rh-folha-val[data-idx="${idx}"]`);
  const st = document.querySelector(`.rh-folha-st[data-idx="${idx}"]`);
  row.incluido = !!chk?.checked;
  row.valor = inp ? inp.value : row.valor;
  if (st) {
    st.innerHTML = row.incluido
      ? '<span class="badge badge-info">Incluído</span>'
      : '<span class="badge badge-muted">Excluído</span>';
  }
  updateRhFolhaSummary();
}

function toggleRhFolhaAll(checked) {
  _rhFolhaRows.forEach((r, idx) => {
    r.incluido = !!checked;
    const chk = document.querySelector(`.rh-folha-chk[data-idx="${idx}"]`);
    const st = document.querySelector(`.rh-folha-st[data-idx="${idx}"]`);
    if (chk) chk.checked = !!checked;
    if (st) {
      st.innerHTML = r.incluido
        ? '<span class="badge badge-info">Incluído</span>'
        : '<span class="badge badge-muted">Excluído</span>';
    }
  });
  updateRhFolhaSummary();
}

function filterRhFolhaRows(q) {
  const term = String(q || '').trim().toLowerCase();
  document.querySelectorAll('#rhFolhaBody .rh-folha-row').forEach((tr) => {
    tr.style.display = (!term || (tr.dataset.search || '').includes(term)) ? '' : 'none';
  });
}

function updateRhFolhaSummary() {
  const totalEl = document.getElementById('rhFolhaStatTotal');
  const incEl = document.getElementById('rhFolhaStatInc');
  const valEl = document.getElementById('rhFolhaStatVal');
  let inc = 0;
  let sum = 0;
  _rhFolhaRows.forEach((r) => {
    const v = parseFloat(r.valor) || 0;
    if (r.incluido && v > 0) {
      inc += 1;
      sum += v;
    }
  });
  if (totalEl) totalEl.textContent = String(_rhFolhaRows.length);
  if (incEl) incEl.textContent = String(inc);
  if (valEl) valEl.textContent = _rhFolhaFmtMoney(sum);
}

function saveRhFolhaDraft() {
  const orgId = document.getElementById('rhFolhaOrg')?.value || '__interna__';
  const mes = document.getElementById('rhFolhaMes')?.value || '';
  const key = `soublu_rh_folha_${orgId}_${mes}`;
  try {
    localStorage.setItem(key, JSON.stringify({
      protocolo: _rhFolhaProto,
      orgId,
      mes,
      saved_at: new Date().toISOString(),
      rows: _rhFolhaRows.map((r) => ({ id: r.id, valor: r.valor, incluido: r.incluido })),
    }));
    showToast('Rascunho da folha salvo!', 'success');
  } catch (_) {
    showToast('Não foi possível salvar o rascunho.', 'error');
  }
}

function exportRhFolhaCsv() {
  const included = _rhFolhaRows.filter((r) => r.incluido && (parseFloat(r.valor) || 0) > 0);
  if (!included.length) {
    showToast('Informe ao menos um valor para exportar a folha.', 'warning');
    return;
  }
  const mes = document.getElementById('rhFolhaMes')?.value || 'folha';
  const total = included.reduce((s, r) => s + (parseFloat(r.valor) || 0), 0);
  const escXml = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const body = included.map((r) => `<tr><td>${escXml(r.nome)}</td><td>${escXml(r.cpf)}</td><td>${escXml(r.setor)}</td><td>${escXml(r.cargo)}</td><td>${escXml(r.matricula)}</td><td>${(parseFloat(r.valor) || 0).toFixed(2).replace('.', ',')}</td><td>${escXml(r.pix)}</td></tr>`).join('');
  const html = `<html><head><meta charset="utf-8"/></head><body><table border="1"><thead><tr><th>Nome</th><th>CPF</th><th>Setor</th><th>Cargo</th><th>Matrícula</th><th>Valor (R$)</th><th>Chave PIX</th></tr></thead><tbody>${body}<tr><td colspan="5"><strong>TOTAL (${escXml(_rhFolhaProto)})</strong></td><td><strong>${total.toFixed(2).replace('.', ',')}</strong></td><td></td></tr></tbody></table></body></html>`;
  const blob = new Blob(['\ufeff' + html], { type: 'application/vnd.ms-excel;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `Folha_SOUBLU_${mes}.xls`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  showToast('Planilha da folha exportada!', 'success');
}

function processRhFolha() {
  const included = _rhFolhaRows.filter((r) => r.incluido && (parseFloat(r.valor) || 0) > 0);
  if (!included.length) {
    showToast('Informe o valor de pelo menos um colaborador antes de processar.', 'warning');
    return;
  }
  const total = included.reduce((s, r) => s + (parseFloat(r.valor) || 0), 0);
  if (!confirm(`Confirmar folha ${_rhFolhaProto}?\n\n${included.length} colaborador(es) · Total: ${_rhFolhaFmtMoney(total)}\n\nA folha será salva e a planilha exportada.`)) return;
  saveRhFolhaDraft();
  exportRhFolhaCsv();
  _rhFolhaProto = _rhFolhaGenProto();
  const protoEl = document.getElementById('rhFolhaProto');
  if (protoEl) protoEl.textContent = _rhFolhaProto;
}

window.initRhFolhaTab = initRhFolhaTab;
window.renderRhFolhaTable = renderRhFolhaTable;
window.onRhFolhaRowChange = onRhFolhaRowChange;
window.toggleRhFolhaAll = toggleRhFolhaAll;
window.filterRhFolhaRows = filterRhFolhaRows;
window.saveRhFolhaDraft = saveRhFolhaDraft;
window.exportRhFolhaCsv = exportRhFolhaCsv;
window.processRhFolha = processRhFolha;

function _adminPanelHrefFresh(hash) {
  let base;
  if (typeof Auth !== 'undefined' && Auth.adminPageHrefFresh) {
    base = Auth.adminPageHrefFresh();
  } else if (typeof Auth !== 'undefined' && Auth.adminPageHref) {
    base = Auth.adminPageHref();
    const sep = base.includes('?') ? '&' : '?';
    base = `${base}${sep}_r=${Date.now().toString(36)}`;
  } else {
    base = typeof Auth !== 'undefined' && Auth.resolveHref
      ? Auth.resolveHref('admin.html')
      : 'admin.html';
  }
  if (!hash) return base;
  try {
    const u = new URL(base, window.location.href);
    u.hash = hash.startsWith('#') ? hash : `#${hash}`;
    return u.href;
  } catch (_) {
    return `${base}${hash.startsWith('#') ? hash : `#${hash}`}`;
  }
}

function navigateBack() {
  try {
    window.location.replace(_adminPanelHrefFresh());
  } catch (_) {
    window.location.replace(typeof Auth !== 'undefined' && Auth.resolveHref
      ? Auth.resolveHref('admin.html')
      : 'admin.html');
  }
}

function openJuridicoChamados() {
  const base = typeof Auth !== 'undefined' && Auth.juridicoManagerPageHrefFresh
    ? Auth.juridicoManagerPageHrefFresh()
    : (typeof Auth !== 'undefined' && Auth.resolveHref
      ? Auth.resolveHref('pages/juridico-manager.html')
      : 'pages/juridico-manager.html');
  try {
    const u = new URL(base, window.location.href);
    u.hash = 'chamados';
    window.location.replace(u.href);
  } catch (_) {
    window.location.replace(`${base}#chamados`);
  }
}

function openJuridicoContestacao() {
  const base = typeof Auth !== 'undefined' && Auth.juridicoManagerPageHrefFresh
    ? Auth.juridicoManagerPageHrefFresh()
    : (typeof Auth !== 'undefined' && Auth.resolveHref
      ? Auth.resolveHref('pages/juridico-manager.html')
      : 'pages/juridico-manager.html');
  window.location.replace(base);
}

/* ══ RENDER LISTAS ══ */
function _fillJobSelects() {
  const opts = '<option value="">Selecione...</option>' + _allJobs.map((j) =>
    `<option value="${_esc(j.id)}">${_esc(j.cargo || j.titulo || 'Cargo')}</option>`
  ).join('');
  ['cv_vaga', 'emp_cargo'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = opts;
  });
}

async function _fillLeadersSelects() {
  try {
    if (!window._allSystemUsersCache) {
      window._allSystemUsersCache = await DB.getUsers();
    }
    // Apenas líderes (iguais ao master)
    const leaders = (window._allSystemUsersCache || []).filter(u =>
      ['supervisor', 'parceiro', 'sup_backoffice', 'diretoria', 'gerente'].includes(u.role) && u.active !== false
    );
    
    leaders.sort((a, b) => (a.name || '').localeCompare(b.name || ''));

    const roleTag = (r) => ({
      parceiro: 'Parceiro',
      sup_backoffice: 'Sup. Backoffice',
      supervisor: 'Supervisor',
      diretoria: 'Diretoria',
      gerente: 'Gerente'
    }[r] || '');

    const opts = '<option value="">— Sem vínculo —</option>' + leaders.map(s => {
      const tag = roleTag(s.role);
      // Salva o ID para vincular no admin_id, mas guarda o nome no data-name
      return `<option value="${_esc(s.id)}" data-name="${_esc(s.name || s.email)}">${tag ? tag + ' — ' : ''}${_esc(s.name || s.email)} (${_esc(s.department || '—')})</option>`;
    }).join('');

    ['emp_supervisor', 'emp_responsavel_dpto', 'emp_diretor_dpto'].forEach(id => {
      const el = document.getElementById(id);
      if (el) {
        // Guarda o valor atual pra não perder ao repopular
        const currentVal = el.value;
        el.innerHTML = opts;
        if (currentVal) el.value = currentVal;
      }
    });
  } catch(e) {
    console.error('Error filling leaders:', e);
  }
}


function _fillCompanySelect() {
  const el = document.getElementById('emp_cnpj_registro');
  if (!el) return;
  el.innerHTML = '<option value="">Selecione a empresa...</option>' + _allCompanies.map((c) =>
    `<option value="${_esc(c.cnpj || c.id)}">${_esc(c.razao_social || 'Empresa')} — ${_esc(_fmtCnpj(c.cnpj))}</option>`
  ).join('');
}

function _jobLabel(id) {
  const j = _allJobs.find((x) => String(x.id) === String(id));
  return j ? (j.cargo || j.titulo || '—') : '—';
}

function renderCompanyList() {
  const tbody = document.getElementById('company_list_body');
  if (!tbody) return;
  if (!_allCompanies.length) {
    tbody.innerHTML = '<tr><td colspan="2" class="text-center text-muted">Nenhum registro encontrado.</td></tr>';
    return;
  }
  tbody.innerHTML = _allCompanies.map((c) => `<tr>
    <td>${_esc(_fmtCnpj(c.cnpj))}</td>
    <td><strong>${_esc(c.razao_social)}</strong></td>
  </tr>`).join('');
}

function renderResumeList() {
  const tbody = document.getElementById('resume_list_body');
  if (!tbody) return;
  if (!_allResumes.length) {
    tbody.innerHTML = '<tr><td colspan="5" class="text-center text-muted">Nenhum registro encontrado.</td></tr>';
    return;
  }
  tbody.innerHTML = _allResumes.map((r) => `<tr>
    <td><code>${_esc(r.protocolo || '—')}</code></td>
    <td><strong>${_esc(r.nome)}</strong></td>
    <td>${_esc(_fmtCpf(r.cpf))}</td>
    <td>${_esc(_jobLabel(r.vaga_id || r.vaga))}</td>
    <td style="white-space:nowrap;">
      <button type="button" class="btn btn-xs btn-outline" onclick="editCurriculo('${_esc(r.id)}')">Editar</button>
      <button type="button" class="btn btn-xs btn-danger" onclick="excluirCurriculo('${_esc(r.id)}')">Excluir</button>
    </td>
  </tr>`).join('');
}

function renderJobList() {
  const tbody = document.getElementById('job_list_body');
  if (!tbody) return;
  if (!_allJobs.length) {
    tbody.innerHTML = '<tr><td colspan="7" class="text-center text-muted">Nenhum registro encontrado.</td></tr>';
    return;
  }
  tbody.innerHTML = _allJobs.map((j) => {
    const insalubre = String(j.trabalho_insalubre || 'NÃO').toUpperCase() === 'SIM' ? 'SIM' : 'NÃO';
    const insBadge = insalubre === 'SIM' ? 'badge-warning' : 'badge-muted';
    return `<tr>
    <td><code>${_esc(j.protocolo || '—')}</code></td>
    <td><strong>${_esc(j.cargo)}</strong></td>
    <td>${_esc(j.cbo_cod || j.cbo_codigo || '—')}</td>
    <td>${_esc(j.cbo_descricao || '—')}</td>
    <td>${_esc(j.departamento || '—')}</td>
    <td><span class="badge ${insBadge}">${insalubre}</span></td>
    <td style="white-space:nowrap;">
      <button type="button" class="btn btn-xs btn-outline" onclick="editCargo('${_esc(j.id)}')">Editar</button>
      <button type="button" class="btn btn-xs btn-danger" onclick="excluirCargo('${_esc(j.id)}')">Excluir</button>
    </td>
  </tr>`;
  }).join('');
}

let _empSortField = 'nome';
let _empSortDir = 1;

function sortEmployeeList(field) {
  if (!field) return;
  if (_empSortField === field) _empSortDir = -_empSortDir;
  else { _empSortField = field; _empSortDir = 1; }
  document.querySelectorAll('#employee_list_thead .sortable-th').forEach((th) => {
    th.classList.remove('sort-asc', 'sort-desc');
    if (th.dataset.sortField === _empSortField) {
      th.classList.add(_empSortDir === 1 ? 'sort-asc' : 'sort-desc');
    }
  });
  renderEmployeeList();
}
window.sortEmployeeList = sortEmployeeList;

let _resumeSortField = 'nome';
let _resumeSortDir = 1;
function sortResumeList(field) {
  if (!field) return;
  if (_resumeSortField === field) _resumeSortDir = -_resumeSortDir;
  else { _resumeSortField = field; _resumeSortDir = 1; }
  document.querySelectorAll('#resume_list_thead .sortable-th').forEach((th) => {
    th.classList.remove('sort-asc', 'sort-desc');
    if (th.dataset.sortField === _resumeSortField) {
      th.classList.add(_resumeSortDir === 1 ? 'sort-asc' : 'sort-desc');
    }
  });
  _allResumes = (_allResumes || []).slice().sort((a, b) =>
    String(a?.[_resumeSortField] || '').localeCompare(String(b?.[_resumeSortField] || ''), 'pt-BR', { sensitivity: 'base' }) * _resumeSortDir
  );
  renderResumeList();
}
window.sortResumeList = sortResumeList;

let _jobSortField = 'nome';
let _jobSortDir = 1;
function sortJobList(field) {
  if (!field) return;
  if (_jobSortField === field) _jobSortDir = -_jobSortDir;
  else { _jobSortField = field; _jobSortDir = 1; }
  document.querySelectorAll('#job_list_thead .sortable-th').forEach((th) => {
    th.classList.remove('sort-asc', 'sort-desc');
    if (th.dataset.sortField === _jobSortField) {
      th.classList.add(_jobSortDir === 1 ? 'sort-asc' : 'sort-desc');
    }
  });
  _allJobs = (_allJobs || []).slice().sort((a, b) =>
    String(a?.[_jobSortField] || '').localeCompare(String(b?.[_jobSortField] || ''), 'pt-BR', { sensitivity: 'base' }) * _jobSortDir
  );
  renderJobList();
}
window.sortJobList = sortJobList;

function renderEmployeeList() {
  const tbody = document.getElementById('employee_list_body');
  if (!tbody) return;
  const raw = window._allEmployees || [];
  const company = _rhCompanyEmployees(raw);

  const deptSel = document.getElementById('rhEmpDeptFilter');
  if (deptSel) {
    const prev = deptSel.value;
    const depts = Array.from(new Set(company.map((e) => String(e.departamento || '').trim()).filter(Boolean)))
      .sort((a, b) => a.localeCompare(b, 'pt-BR'));
    deptSel.innerHTML = '<option value="">Todos os setores</option>' +
      depts.map((d) => `<option value="${_esc(d)}">${_esc(d)}</option>`).join('');
    if (prev && depts.includes(prev)) deptSel.value = prev;
  }

  const q = String(document.getElementById('rhEmpSearch')?.value || '').trim().toLowerCase();
  const qDigits = q.replace(/\D/g, '');
  const deptF = String(deptSel?.value || '').trim();
  const statusF = String(document.getElementById('rhEmpStatusFilter')?.value || '').trim().toLowerCase();

  const empStatusKey = (e) => {
    if (e.demitido || String(e.status || '').toLowerCase() === 'demitido') return 'demitido';
    if (String(e.status || '').toLowerCase() === 'inativo' || e.active === false) return 'inativo';
    return 'ativo';
  };

  let list = company.filter((e) => {
    if (deptF && String(e.departamento || '').trim() !== deptF) return false;
    if (statusF && empStatusKey(e) !== statusF) return false;
    if (q) {
      const nm = String(e.nome || e.name || '').toLowerCase();
      const cpf = _digits(e.cpf);
      const cargo = String(_jobLabel(e.cargo_id || e.cargo) || '').toLowerCase();
      if (!nm.includes(q) && !cargo.includes(q) && !(qDigits && cpf.includes(qDigits))) return false;
    }
    return true;
  });

  const fieldVal = (e, f) => {
    if (f === 'cargo') return String(_jobLabel(e.cargo_id || e.cargo) || '').toLowerCase();
    if (f === 'departamento') return String(e.departamento || '').toLowerCase();
    if (f === 'supervisor') return String(e.supervisor || '').toLowerCase();
    if (f === 'data_admissao') return String(e.data_admissao || '');
    if (f === 'status') return empStatusKey(e);
    return _rhEmpSortKey(e);
  };
  list.sort((a, b) => fieldVal(a, _empSortField).localeCompare(fieldVal(b, _empSortField), 'pt-BR', { sensitivity: 'base' }) * _empSortDir);

  if (!list.length) {
    tbody.innerHTML = '<tr><td colspan="9" class="text-center text-muted" style="padding:28px;">Nenhum colaborador encontrado.</td></tr>';
    return;
  }

  const sysUsers = window._allSystemUsersCache || [];
  const initials = (str) => String(str || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0] || '').join('').toUpperCase() || '?';

  tbody.innerHTML = list.map((e) => {
    const linkedU = e.user_id ? sysUsers.find((u) => String(u.id) === String(e.user_id)) : null;
    const photo = e.photo_url || linkedU?.photo_url || '';
    const avHtml = photo
      ? `<span class="avatar avatar-sm"><img src="${_esc(photo)}" alt=""/></span>`
      : `<span class="avatar avatar-sm">${_esc(initials(e.nome || e.name))}</span>`;
    const st = empStatusKey(e);
    const stBadge = st === 'ativo'
      ? '<span class="badge badge-info">Ativo</span>'
      : st === 'demitido'
        ? '<span class="badge badge-danger">Demitido</span>'
        : '<span class="badge badge-muted">Inativo</span>';
    const adv = parseInt(e.advertencias || e.advertencia || 0, 10) || 0;
    const sus = parseInt(e.suspensoes || e.suspensao || 0, 10) || 0;
    const hasMed = adv > 0 || sus > 0;
    const medidasHtml = `<span class="badge ${hasMed ? 'badge-warning' : 'badge-muted'}">${adv} adv. / ${sus} susp.</span>`;
    return `<tr>
      <td style="width:52px;">${avHtml}</td>
      <td><strong>${_esc(e.nome)}</strong><div style="font-size:12px;color:var(--color-text-muted);">${_esc(_fmtCpf(e.cpf))}</div></td>
      <td>${_esc(_jobLabel(e.cargo_id || e.cargo))}</td>
      <td>${_esc(e.departamento || '—')}</td>
      <td>${_esc(e.supervisor || '—')}</td>
      <td style="white-space:nowrap;">${_fmtDate(e.data_admissao)}</td>
      <td>${stBadge}</td>
      <td style="white-space:nowrap;">${medidasHtml}</td>
      <td style="text-align:right;white-space:nowrap;"><button type="button" class="btn btn-outline btn-sm" onclick="editFuncionario('${_esc(e.id)}')">Editar</button></td>
    </tr>`;
  }).join('');
}

function _onEmpCargoChange() {
  const jobId = _val('emp_cargo');
  const job = _allJobs.find((j) => String(j.id) === String(jobId));
  if (!job) return;
  _set('emp_cbo_cod', job.cbo_cod || job.cbo_codigo || '');
  _set('emp_cbo_descricao', job.cbo_descricao || '');
  if (!_val('emp_departamento')) _set('emp_departamento', job.departamento || '');
}

/* ══ RELOAD ══ */
async function reloadAllData(opts = {}) {
  const silent = !!opts.silent;
  if (!silent) showLoading('Carregando dados de RH...');
  try {
    await _ensureRhDatabaseReady();
    if (typeof refreshPartnerRootIdsCache === 'function') {
      await refreshPartnerRootIdsCache().catch(() => {});
    }
    try {
      window._allSystemUsersCache = await DB.getUsers().catch(() => []);
    } catch (_) {
      window._allSystemUsersCache = [];
    }
    const [companies, resumes, jobs, employees] = await Promise.all([
      DB.getRhCompanies().catch(() => []),
      DB.getRhResumes().catch(() => []),
      DB.getRhJobs().catch(() => []),
      DB.getRhEmployees().catch(() => []),
    ]);
    _allCompanies = companies || [];
    _allResumes = resumes || [];
    window._allResumes = _allResumes;
    if (typeof purgeExpiredRecusados === 'function') {
      const purged = await purgeExpiredRecusados();
      if (purged > 0) {
        _allResumes = window._allResumes || [];
        if (purged > 0 && typeof showToast === 'function' && !silent) {
          showToast(`${purged} currículo(s) recusado(s) removido(s) após 7 dias.`, 'info', 5000);
        }
      }
    }
    _allJobs = jobs || [];
    window._allEmployees = _sortRhEmpByName(employees || []);
    window._allCompanies = _allCompanies;
    window._allResumes = _allResumes;
    window._allJobs = _allJobs;

    _fillJobSelects();
    _fillCompanySelect();
    renderCompanyList();
    renderResumeList();
    renderJobList();
    renderEmployeeList();
    renderRhDashboard();

    if (typeof renderKanban === 'function') renderKanban();
    if (typeof reloadRhOpsData === 'function') await reloadRhOpsData().catch((e) => {
      console.warn('[RH] reloadRhOpsData:', e);
    });
    if (typeof renderRhFeedbackList === 'function') renderRhFeedbackList();
  } catch (e) {
    console.error('[RH] reloadAllData:', e);
    if (!silent) showToast('Erro ao carregar dados de RH.', 'error');
  } finally {
    if (!silent) hideLoading();
  }
}

/* ══ EMPRESA ══ */
function openEmpresaModal() {
  const form = document.getElementById('form-empresa');
  if (form) form.reset();
  openModalRH('empresaModal');
}

async function buscarCnpj() {
  const cnpj = _digits(_val('comp_cnpj'));
  if (cnpj.length !== 14) {
    showToast('Informe um CNPJ válido (14 dígitos).', 'warning');
    return;
  }
  showLoading('Consultando CNPJ...');
  try {
    const dup = _allCompanies.find((c) => _digits(c.cnpj) === cnpj);
    if (dup) {
      showToast('Esta empresa já está cadastrada.', 'warning');
      _set('comp_razao_social', dup.razao_social);
      return;
    }
    const res = await FonteData.lookupCnpj(cnpj);
    if (!res.ok) {
      showToast(res.error || 'Não foi possível consultar o CNPJ.', 'error');
      return;
    }
    _set('comp_razao_social', res.partner?.razao_social || '');
    showToast('Dados do CNPJ carregados.', 'success');
  } catch (e) {
    console.error('[RH] buscarCnpj:', e);
    showToast('Falha na consulta do CNPJ.', 'error');
  } finally {
    hideLoading();
  }
}

async function salvarEmpresa(event) {
  if (event) event.preventDefault();
  const cnpj = _digits(_val('comp_cnpj'));
  const razao = _val('comp_razao_social').trim();
  if (cnpj.length !== 14 || !razao) {
    showToast('Preencha CNPJ e razão social.', 'warning');
    return;
  }
  if (_allCompanies.some((c) => _digits(c.cnpj) === cnpj)) {
    showToast('CNPJ já cadastrado.', 'warning');
    return;
  }
  showLoading('Salvando empresa...');
  try {
    await DB.saveRhCompany({ cnpj, razao_social: razao });
    closeModalRH('empresaModal');
    await reloadAllData();
    showToast('Empresa salva com sucesso!', 'success');
  } catch (e) {
    console.error('[RH] salvarEmpresa:', e);
    showToast('Erro ao salvar empresa.', 'error');
  } finally {
    hideLoading();
  }
}

/* ══ CURRÍCULO ══ */
function openCurriculoModal(row) {
  const form = document.getElementById('form-curriculo');
  if (form) form.reset();
  _editingCvId = null;
  _fillJobSelects();
  gerarProtocoloCurriculo();

  if (row) {
    _editingCvId = row.id;
    _set('cv_protocolo', row.protocolo || '');
    _set('cv_cpf', _fmtCpf(row.cpf));
    _set('cv_nome', row.nome || '');
    _set('cv_data_entrevista', (row.data_entrevista || '').slice(0, 10));
    _set('cv_contato', row.contato || '');
    _set('cv_email', row.email || '');
    _set('cv_contato_terceiros', row.contato_terceiros || '');
    _set('cv_nome_terceiros', row.nome_terceiros || '');
    _set('cv_unidade', row.unidade || '');
    _set('cv_vaga', row.vaga_id || row.vaga || '');
    _loadRhFonteFieldsFromRow('cv', row);
  } else {
    _loadRhFonteFieldsFromRow('cv', null);
    _clearRhFileSavedHints(_RH_CV_FILE_FIELDS.map((f) => f[0]));
  }

  if (row) {
    _showRhAttachmentHints(_RH_CV_FILE_FIELDS, row.attachments);
  }

  openModalRH('curriculoModal');
}

function editCurriculo(id) {
  const row = _allResumes.find((r) => String(r.id) === String(id));
  if (row) openCurriculoModal(row);
}

async function excluirCurriculo(id) {
  const row = _allResumes.find((r) => String(r.id) === String(id));
  if (!row) {
    showToast('Currículo não encontrado.', 'warning');
    return;
  }
  const label = row.nome || row.protocolo || row.cpf || id;
  if (!confirm(`Excluir o currículo de "${label}"?\n\nEsta ação não pode ser desfeita.`)) return;

  showLoading('Excluindo currículo...');
  try {
    await DB.deleteRhResume(id);
    _allResumes = _allResumes.filter((r) => String(r.id) !== String(id));
    window._allResumes = _allResumes;
    if (_editingCvId && String(_editingCvId) === String(id)) {
      _editingCvId = null;
      closeModalRH('curriculoModal');
    }
    renderResumeList();
    if (typeof renderKanban === 'function') renderKanban();
    showToast('Currículo excluído.', 'success');
  } catch (e) {
    console.error('[RH] excluirCurriculo:', e);
    showToast(e?.message || 'Erro ao excluir currículo.', 'error');
  } finally {
    hideLoading();
  }
}

async function buscarCpfCurriculo() {
  await _consultarFonteDataRh('cv');
}

async function salvarCurriculo(event) {
  if (event) event.preventDefault();
  const cpf = _digits(_val('cv_cpf'));
  const nome = _val('cv_nome').trim();
  const vagaId = _val('cv_vaga');
  if (cpf.length !== 11 || !nome || !vagaId) {
    showToast('Preencha CPF, nome e vaga.', 'warning');
    return;
  }

  const existing = _allResumes.find((r) => _digits(r.cpf) === cpf && String(r.id) !== String(_editingCvId || ''));
  if (existing) {
    showToast('Já existe currículo para este CPF.', 'warning');
    return;
  }

  const row = {
    id: _editingCvId || undefined,
    protocolo: _val('cv_protocolo') || gerarProtocoloCurriculo(),
    cpf,
    nome,
    data_entrevista: _val('cv_data_entrevista') || null,
    contato: _val('cv_contato').trim(),
    email: _val('cv_email').trim(),
    contato_terceiros: _val('cv_contato_terceiros').trim(),
    nome_terceiros: _val('cv_nome_terceiros').trim(),
    unidade: _val('cv_unidade').trim(),
    vaga_id: vagaId,
    data_nascimento: _val('cv_data_nascimento') || null,
    pis: _digits(_val('cv_pis')),
    situacao_cadastral: _val('cv_situacao_rf').trim(),
    fontedata_meta: _fonteMetaForSave('cv'),
    stage: _editingCvId
      ? (_allResumes.find((r) => String(r.id) === String(_editingCvId))?.stage || 'triagem')
      : 'triagem',
  };

  showLoading('Salvando currículo...');
  try {
    const cvKey = _editingCvId || cpf;
    const prev = _editingCvId ? (_allResumes.find((r) => String(r.id) === String(_editingCvId)) || {}) : {};
    row.attachments = await _collectRhAttachments(_RH_CV_FILE_FIELDS, prev.attachments, `curriculos/${cvKey}`);
    await DB.saveRhResume(row);
    closeModalRH('curriculoModal');
    await reloadAllData();
    showToast('Currículo salvo com sucesso!', 'success');
  } catch (e) {
    console.error('[RH] salvarCurriculo:', e);
    showToast('Erro ao salvar currículo.', 'error');
  } finally {
    hideLoading();
  }
}

/* ══ CARGO ══ */
function openCargoModal(row) {
  const form = document.getElementById('form-cargo');
  if (form) form.reset();
  _editingJobId = null;
  _set('jg_id', '');
  _set('jg_trabalho_insalubre', 'NÃO');
  gerarProtocoloCargo();

  if (row) {
    _editingJobId = row.id;
    _set('jg_id', row.id);
    _set('jg_protocolo', row.protocolo || '');
    _set('jg_cargo', row.cargo || '');
    _set('jg_cbo_cod', row.cbo_cod || row.cbo_codigo || '');
    _set('jg_cbo_descricao', row.cbo_descricao || '');
    _set('jg_hierarquia', row.hierarquia || '');
    _set('jg_departamento', row.departamento || '');
    _set('jg_trabalho_insalubre', String(row.trabalho_insalubre || 'NÃO').toUpperCase() === 'SIM' ? 'SIM' : 'NÃO');
    const search = document.getElementById('jg_cbo_search');
    if (search && row.cbo_cod) {
      search.value = `${row.cbo_cod || row.cbo_codigo} — ${row.cbo_descricao || ''}`;
    }
    const att = _parseRhAttachments(row.attachments);
    const popMeta = att.pop || (row.pop ? { url: row.pop, nome: row.pop_nome || 'POP', caminho: row.pop } : null);
    _renderRhFileSavedHint('jg_pop', popMeta, 'POP');
  } else {
    _renderRhFileSavedHint('jg_pop', null, 'POP');
  }

  openModalRH('cargoModal');
}

function editCargo(id) {
  const row = _allJobs.find((j) => String(j.id) === String(id));
  if (row) openCargoModal(row);
}

async function _deleteRhJobCompat(id) {
  if (typeof DB.deleteRhJob === 'function') return DB.deleteRhJob(id);
  if (DB.online && typeof supaReq === 'function') {
    await supaReq('DELETE', 'rh_jobs', null, `?id=eq.${encodeURIComponent(id)}`);
    return true;
  }
  const lk = DB.LK?.rh_jobs || 'soublu_rh_jobs';
  try {
    const all = JSON.parse(localStorage.getItem(lk) || '[]');
    localStorage.setItem(lk, JSON.stringify(all.filter((j) => String(j.id) !== String(id))));
  } catch (_) { /* noop */ }
  return true;
}

async function excluirCargo(id) {
  const row = _allJobs.find((j) => String(j.id) === String(id));
  if (!row) {
    showToast('Cargo não encontrado.', 'warning');
    return;
  }
  const label = row.cargo || row.protocolo || id;
  if (!confirm(`Excluir o cargo "${label}"?\n\nEsta ação não pode ser desfeita.`)) return;

  showLoading('Excluindo cargo...');
  try {
    await _deleteRhJobCompat(id);
    _allJobs = _allJobs.filter((j) => String(j.id) !== String(id));
    if (_editingJobId && String(_editingJobId) === String(id)) {
      _editingJobId = null;
      closeModalRH('cargoModal');
    }
    renderJobList();
    _fillJobSelects();
    showToast('Cargo excluído.', 'success');
  } catch (e) {
    console.error('[RH] excluirCargo:', e);
    showToast(e?.message || 'Erro ao excluir cargo.', 'error');
  } finally {
    hideLoading();
  }
}

async function salvarCargo(event) {
  if (event) event.preventDefault();
  const cargo = _val('jg_cargo').trim();
  const cbo = _val('jg_cbo_cod').trim();
  const desc = _val('jg_cbo_descricao').trim();
  const dept = _val('jg_departamento').trim();
  if (!cargo || !cbo || !desc || !dept) {
    showToast('Preencha cargo, CBO e departamento.', 'warning');
    return;
  }

  const row = {
    id: _editingJobId || _val('jg_id') || undefined,
    protocolo: _val('jg_protocolo') || gerarProtocoloCargo(),
    cargo,
    cbo_cod: cbo,
    cbo_descricao: desc,
    hierarquia: _val('jg_hierarquia').trim(),
    departamento: dept,
    trabalho_insalubre: _val('jg_trabalho_insalubre') === 'SIM' ? 'SIM' : 'NÃO',
  };

  showLoading('Salvando cargo...');
  try {
    const prev = _editingJobId ? (_allJobs.find((j) => String(j.id) === String(_editingJobId)) || {}) : {};
    const jobKey = row.id || row.protocolo || `cargo_${Date.now()}`;
    const att = await _collectRhAttachments([['jg_pop', 'pop']], prev.attachments, `cargos/${jobKey}`);
    const popMeta = att.pop || null;
    if (popMeta) {
      row.attachments = att;
      row.pop = popMeta.caminho || popMeta.url || prev.pop || null;
      row.pop_nome = popMeta.nome || prev.pop_nome || null;
    } else if (prev.attachments || prev.pop) {
      row.attachments = _parseRhAttachments(prev.attachments);
      row.pop = prev.pop || null;
      row.pop_nome = prev.pop_nome || null;
    }
    await DB.saveRhJob(row);
    closeModalRH('cargoModal');
    await reloadAllData();
    showToast('Cargo salvo com sucesso!', 'success');
  } catch (e) {
    console.error('[RH] salvarCargo:', e);
    showToast('Erro ao salvar cargo.', 'error');
  } finally {
    hideLoading();
  }
}

/* ══ FUNCIONÁRIO ══ */
function limparFormFuncionario() {
  const form = document.getElementById('form-funcionario');
  if (form) form.reset();
  _set('emp_id', '');
  _set('emp_advertencia', '0');
  _set('emp_suspensao', '0');
  _fillPermissoesForm({});
  const audit = document.getElementById('emp_audit_section');
  if (audit) audit.style.display = 'none';
  const hist = document.getElementById('history_log');
  if (hist) hist.innerHTML = '';
  document.getElementById('funcModalTitle').textContent = 'Novo Funcionário';
  _loadRhFonteFieldsFromRow('emp', null);
  _clearRhFileSavedHints(_RH_EMP_FILE_FIELDS.map((f) => f[0]));
}

async function openFuncionarioModal(row) {
  limparFormFuncionario();
  _fillJobSelects();
  _fillCompanySelect();
  await _fillLeadersSelects();

  if (row) {
    _set('emp_id', row.id);
    document.getElementById('funcModalTitle').textContent = 'Editar Funcionário';
    _set('emp_cpf', _fmtCpf(row.cpf));
    _set('emp_nome', row.nome || '');
    _set('emp_cnpj_registro', row.cnpj_registro || row.cnpj || '');
    _set('emp_matricula', row.matricula || '');
    _set('emp_contato', row.contato || '');
    _set('emp_email_pessoal', row.email || row.email_pessoal || '');
    _set('emp_protocolo_entrevista', row.protocolo_entrevista || '');
    _set('emp_data_admissao', (row.data_admissao || '').slice(0, 10));
    _set('emp_departamento', row.departamento || '');
    _set('emp_chave_pix', row.chave_pix || '');
    _set('emp_cargo', row.cargo_id || row.cargo || '');
    _set('emp_cbo_cod', row.cbo_cod || '');
    _set('emp_cbo_descricao', row.cbo_descricao || '');

    const setLeader = (idEl, valId, valName) => {
      if (valId) { _set(idEl, valId); return; }
      if (valName) {
        const el = document.getElementById(idEl);
        if (el) {
          const opt = Array.from(el.options).find(o => o.dataset.name === valName);
          if (opt) el.value = opt.value;
        }
      }
    };
    setLeader('emp_supervisor', row.supervisor_id, row.supervisor);
    setLeader('emp_responsavel_dpto', row.responsavel_dpto_id, row.responsavel_dpto);
    setLeader('emp_diretor_dpto', row.diretor_dpto_id, row.diretor_dpto);

    _set('emp_cargo_confianca', row.cargo_confianca || 'NÃO');
    _set('emp_qualidade_monitoria', row.qualidade_monitoria || 'BAIXA');
    _set('emp_advertencia', String(row.advertencias || row.advertencia || 0));
    _set('emp_suspensao', String(row.suspensoes || row.suspensao || 0));
    _set('emp_emergencia_nome_1', row.emergencia_nome_1 || '');
    _set('emp_emergencia_contato_1', row.emergencia_contato_1 || '');
    _set('emp_emergencia_nome_2', row.emergencia_nome_2 || '');
    _set('emp_emergencia_contato_2', row.emergencia_contato_2 || '');
    _set('emp_role', row.system_role || row.role || 'vendedor');
    _fillPermissoesForm(row.permissions || {});
    _loadRhFonteFieldsFromRow('emp', row);

    const audit = document.getElementById('emp_audit_section');
    if (audit) audit.style.display = '';
    const hist = document.getElementById('history_log');
    if (hist) {
      const log = Array.isArray(row.audit_log) ? row.audit_log : [];
      hist.innerHTML = log.length
        ? log.map((l) => `<div style="font-size:12px;margin-bottom:6px;"><strong>${_esc(l.data || '')}</strong> — ${_esc(l.nota || l.note || '')}</div>`).join('')
        : '<span class="text-muted">Nenhuma alteração registrada.</span>';
    }
    _showRhAttachmentHints(_RH_EMP_FILE_FIELDS, row.attachments);
  }

  openModalRH('funcionarioModal');
}

function editFuncionario(id) {
  const row = (window._allEmployees || []).find((e) => String(e.id) === String(id));
  if (row) openFuncionarioModal(row);
}

async function openFuncionarioFromRef(refId) {
  if (!refId) return;
  const list = window._allEmployees || [];
  let row = list.find((e) => String(e.id) === String(refId) || String(e.user_id) === String(refId));
  if (row) {
    openFuncionarioModal(row);
    return;
  }
  const u = await DB.getUser(refId, true).catch(() => null);
  if (!u) {
    showToast('Funcionário não encontrado no cadastro RH.', 'warning');
    return;
  }
  const cpf = _digits(u.cpf);
  row = list.find((e) => (cpf && _digits(e.cpf) === cpf)
    || (u.email && String(e.email || e.email_pessoal || '').toLowerCase() === String(u.email).toLowerCase()));
  if (row) {
    openFuncionarioModal(row);
    return;
  }
  openFuncionarioModal({
    id: '',
    user_id: u.id,
    cpf: u.cpf || '',
    nome: u.name || '',
    contato: u.phone || u.phone1 || '',
    email: u.email || '',
    email_pessoal: u.email || '',
    matricula: u.matricula || '',
    departamento: u.department || '',
    system_role: u.role || 'vendedor',
    role: u.role || 'vendedor',
    permissions: u.permissions || {},
  });
}

async function buscarCpfFuncionario() {
  const cpf = _digits(_val('emp_cpf'));
  if (cpf.length !== 11) {
    showToast('Informe um CPF válido (11 dígitos).', 'warning');
    return;
  }

  const local = (window._allEmployees || []).find((e) => _digits(e.cpf) === cpf);
  if (local && !_val('emp_id')) {
    showToast('CPF já cadastrado como funcionário. Abrindo registro...', 'info');
    openFuncionarioModal(local);
    return;
  }

  const cv = _allResumes.find((r) => _digits(r.cpf) === cpf);
  if (cv) {
    if (!_val('emp_nome')) _set('emp_nome', cv.nome || '');
    if (!_val('emp_contato')) _set('emp_contato', cv.contato || '');
    if (!_val('emp_email_pessoal')) _set('emp_email_pessoal', cv.email || '');
    if (!_val('emp_protocolo_entrevista')) _set('emp_protocolo_entrevista', cv.protocolo || '');
    if (!_val('emp_cargo') && cv.vaga_id) _set('emp_cargo', cv.vaga_id);
    if (!_val('emp_data_nascimento') && cv.data_nascimento) {
      _set('emp_data_nascimento', _fonteDateToInput(cv.data_nascimento));
    }
    if (!_val('emp_pis') && cv.pis) _set('emp_pis', _fmtPis(cv.pis));
    _onEmpCargoChange();
  }

  await _consultarFonteDataRh('emp');
}

async function buscarCnpjFuncionario() {
  const cnpj = _digits(_val('emp_cnpj_registro_input'));
  if (cnpj.length !== 14) {
    showToast('Informe um CNPJ válido.', 'warning');
    return;
  }
  const found = _allCompanies.find((c) => _digits(c.cnpj) === cnpj);
  if (found) {
    _set('emp_cnpj_registro', found.cnpj);
    showToast('Empresa vinculada.', 'success');
    return;
  }
  showLoading('Consultando CNPJ...');
  try {
    const res = await FonteData.lookupCnpj(cnpj);
    if (!res.ok) {
      showToast(res.error || 'CNPJ não encontrado.', 'error');
      return;
    }
    await DB.saveRhCompany({
      cnpj,
      razao_social: res.partner?.razao_social || 'Empresa',
    });
    await reloadAllData();
    _set('emp_cnpj_registro', cnpj);
    showToast('Empresa cadastrada e vinculada.', 'success');
  } catch (e) {
    console.error('[RH] buscarCnpjFuncionario:', e);
    showToast('Erro ao buscar CNPJ.', 'error');
  } finally {
    hideLoading();
  }
}

function onEmpRoleChange() {
  const role = document.getElementById('emp_role')?.value || 'vendedor';
  const checkboxes = document.querySelectorAll('input[type="checkbox"][id^="perm_can"]');
  
  // Limpar todas primeiro
  checkboxes.forEach(cb => cb.checked = false);

  const baseVendedor = [
    'perm_canProposta', 'perm_canClientes', 'perm_canRanking', 'perm_canLoja',
    'perm_canSimulacao', 'perm_canChamados', 'perm_canLeadsManager', 
    'perm_canTreinamentos', 'perm_canPainelSonhos', 'perm_canMeuExtrato'
  ];

  const presets = {
    'vendedor': baseVendedor,
    'backoffice': [...baseVendedor, 'perm_canTimEsteira', 'perm_canContestacao'],
    'supervisor': [...baseVendedor, 'perm_canSupervisorPanel'],
    'rh': [
      'perm_canRHGestao', 'perm_canRHFolha',
      'perm_canCadFunc', 'perm_canTreinamentos', 'perm_canChamados', 'perm_canMeuExtrato'
    ],
    'financeiro': [
      'perm_canSaques', 'perm_canFiscalParceiro', 'perm_canFornecedorFinanceiro', 
      'perm_canContaCorrente', 'perm_canChamados', 'perm_canMeuExtrato'
    ],
    'portaria': [
      'perm_canLoja', 'perm_canChamados', 'perm_canPainelSonhos', 'perm_canMeuExtrato',
    ],
  };

  let toCheck = [];
  if (role === 'diretoria' || role === 'desenvolvedor') {
    // Marca tudo
    checkboxes.forEach(cb => cb.checked = true);
    return;
  } else if (role === 'gerente') {
    // Gerente tem quase tudo (Supervisor + RH + Financeiro + Marketplace)
    toCheck = [
      ...presets['supervisor'], ...presets['rh'], ...presets['financeiro'], 'perm_canMarketplaceBlu'
    ];
  } else {
    toCheck = presets[role] || [];
  }

  toCheck.forEach(id => {
    const el = document.getElementById(id);
    if (el) el.checked = true;
  });
}

async function salvarFuncionario(event) {
  if (event) event.preventDefault();

  const id = _val('emp_id');
  const cpf = _digits(_val('emp_cpf'));
  const nome = _val('emp_nome').trim();
  const cnpjReg = _digits(_val('emp_cnpj_registro'));
  const cargoId = _val('emp_cargo');
  const email = _val('emp_email_pessoal').trim();
  const password = _val('emp_password');
  const role = _val('emp_role') || 'vendedor';

  if (cpf.length !== 11 || !nome) {
    showToast('Preencha CPF e nome.', 'warning');
    return;
  }

  const dup = (window._allEmployees || []).find((e) => _digits(e.cpf) === cpf && String(e.id) !== String(id));
  if (dup) {
    showToast('CPF já cadastrado para outro funcionário.', 'warning');
    return;
  }

  const job = _allJobs.find((j) => String(j.id) === String(cargoId));
  const permissions = _collectPermissoesFromForm();
  const auditNote = _val('emp_audit_note').trim();

  const elSup = document.getElementById('emp_supervisor');
  const elResp = document.getElementById('emp_responsavel_dpto');
  const elDir = document.getElementById('emp_diretor_dpto');

  const row = {
    id: id || undefined,
    cpf,
    nome,
    cnpj_registro: cnpjReg,
    matricula: _val('emp_matricula').trim(),
    contato: _val('emp_contato').trim(),
    email,
    email_pessoal: email,
    protocolo_entrevista: _val('emp_protocolo_entrevista').trim(),
    data_admissao: _val('emp_data_admissao') || null,
    departamento: _val('emp_departamento').trim(),
    chave_pix: _val('emp_chave_pix').trim(),
    cargo_id: cargoId,
    cargo: cargoId,
    cbo_cod: _val('emp_cbo_cod').trim() || job?.cbo_cod || '',
    cbo_descricao: _val('emp_cbo_descricao').trim() || job?.cbo_descricao || '',
    supervisor: elSup.options[elSup.selectedIndex]?.dataset?.name || '',
    supervisor_id: elSup.value || null,
    responsavel_dpto: elResp.options[elResp.selectedIndex]?.dataset?.name || '',
    responsavel_dpto_id: elResp.value || null,
    diretor_dpto: elDir.options[elDir.selectedIndex]?.dataset?.name || '',
    diretor_dpto_id: elDir.value || null,
    cargo_confianca: _val('emp_cargo_confianca'),
    qualidade_monitoria: _val('emp_qualidade_monitoria'),
    advertencias: parseInt(_val('emp_advertencia'), 10) || 0,
    suspensoes: parseInt(_val('emp_suspensao'), 10) || 0,
    emergencia_nome_1: _val('emp_emergencia_nome_1').trim(),
    emergencia_contato_1: _val('emp_emergencia_contato_1').trim(),
    emergencia_nome_2: _val('emp_emergencia_nome_2').trim(),
    emergencia_contato_2: _val('emp_emergencia_contato_2').trim(),
    data_nascimento: _val('emp_data_nascimento') || null,
    pis: _digits(_val('emp_pis')),
    situacao_cadastral: _val('emp_situacao_rf').trim(),
    fontedata_meta: _fonteMetaForSave('emp'),
    system_role: role,
    role,
    permissions,
    demitido: false,
    status: 'ativo',
  };

  if (id && auditNote) {
    const prev = (window._allEmployees || []).find((e) => String(e.id) === String(id));
    const log = Array.isArray(prev?.audit_log) ? [...prev.audit_log] : [];
    const author = typeof Auth !== 'undefined' ? Auth.getSession()?.name : 'RH';
    log.unshift({
      data: new Date().toLocaleString('pt-BR'),
      nota: auditNote,
      autor: author || 'RH',
    });
    row.audit_log = log.slice(0, 50);
  }

  showLoading('Salvando funcionário...');
  try {
    const empKey = id || cpf;
    const prev = id ? ((window._allEmployees || []).find((e) => String(e.id) === String(id)) || {}) : {};
    row.attachments = await _collectRhAttachments(_RH_EMP_FILE_FIELDS, prev.attachments, `funcionarios/${empKey}`);
    if (password || email) {
      row.user_id = await _syncRhUserFromEmployee(row, password || null);
    }
    await DB.saveRhEmployee(row);
    closeModalRH('funcionarioModal');
    await reloadAllData();
    showToast(id ? 'Funcionário atualizado!' : 'Funcionário cadastrado!', 'success');
  } catch (e) {
    console.error('[RH] salvarFuncionario:', e);
    showToast(DB.formatUserDbError ? DB.formatUserDbError(e) : (e.message || 'Erro ao salvar funcionário.'), 'error');
  } finally {
    hideLoading();
  }
}

/* ══ INIT ══ */
function _wireRhEvents() {
  const cargoSel = document.getElementById('emp_cargo');
  if (cargoSel && !cargoSel.dataset.rhWired) {
    cargoSel.dataset.rhWired = '1';
    cargoSel.addEventListener('change', _onEmpCargoChange);
  }
}

function _showRhApp() {
  const loader = document.getElementById('globalLoader');
  const app = document.getElementById('appLayout');
  if (loader) loader.style.display = 'none';
  if (app) app.style.display = '';
}

async function _initRhManager() {
  try {
    await Auth.requireLogin();
  } catch (e) {
    if (e?.message === 'AUTH_REDIRECT') return;
    throw e;
  }

  await DB.init();
  const session = Auth.getSession();
  const role = String(session?.role || '').toLowerCase();

  if (!session || !_RH_ALLOWED_ROLES.includes(role)) {
    _showRhApp();
    showToast('Acesso restrito ao módulo de RH.', 'error');
    setTimeout(() => { navigateBack(); }, 2000);
    return;
  }

  currentUser = await Auth.getCurrentUser().catch(() => session);
  window.currentUser = currentUser;
  _applyRhChrome(role);
  _renderRhSidebarUser(currentUser);
  _wireRhEvents();

  _showRhApp();

  const params = new URLSearchParams(window.location.search);
  const tabParam = params.get('tab') || (window.location.hash || '').replace(/^#/, '');
  const editParam = params.get('edit');

  if (typeof initSidebarToggle === 'function') initSidebarToggle();
  const removedTabs = new Set(['sonhos', 'empresa', 'relatorios', 'ranking', 'parceiro', 'carreira']);
  const initialTab = (tabParam && !removedTabs.has(tabParam)) ? tabParam : _rhDefaultTab(role);
  switchTab(initialTab);

  reloadAllData({ silent: true }).then(async () => {
    if (editParam) {
      switchTab('funcionario');
      await openFuncionarioFromRef(editParam);
    }
  }).catch((e) => {
    console.warn('[RH] reloadAllData (boot):', e);
  });
}

/* ══ EXPORT WINDOW ══ */
window.currentUser = currentUser;
window._allCompanies = _allCompanies;
window._allResumes = _allResumes;
window._allJobs = _allJobs;

window._esc = _esc;
window._digits = _digits;
window._ensureRhDatabaseReady = _ensureRhDatabaseReady;
window._applyRhChrome = _applyRhChrome;

window.switchTab = switchTab;
window.openRhRankingTab = openRhRankingTab;
window.openRhFolhaTab = openRhFolhaTab;
window.reloadAllData = reloadAllData;
window.navigateBack = navigateBack;
window.closeModalRH = closeModalRH;
window.openModalRH = openModalRH;
window.openJuridicoChamados = openJuridicoChamados;
window.openJuridicoContestacao = openJuridicoContestacao;

window.openEmpresaModal = openEmpresaModal;
window.salvarEmpresa = salvarEmpresa;
window.buscarCnpj = buscarCnpj;

window.openCurriculoModal = openCurriculoModal;
window.salvarCurriculo = salvarCurriculo;
window.buscarCpfCurriculo = buscarCpfCurriculo;
window.gerarProtocoloCurriculo = gerarProtocoloCurriculo;
window.editCurriculo = editCurriculo;
window.excluirCurriculo = excluirCurriculo;

window.openCargoModal = openCargoModal;
window.salvarCargo = salvarCargo;
window.editCargo = editCargo;
window.excluirCargo = excluirCargo;
window.gerarProtocoloCargo = gerarProtocoloCargo;

window.openFuncionarioModal = openFuncionarioModal;
window.openFuncionarioFromRef = openFuncionarioFromRef;
window.salvarFuncionario = salvarFuncionario;
window.limparFormFuncionario = limparFormFuncionario;
window.buscarCpfFuncionario = buscarCpfFuncionario;
window.buscarCnpjFuncionario = buscarCnpjFuncionario;
window.editFuncionario = editFuncionario;
window.onEmpRoleChange = onEmpRoleChange;

document.addEventListener('DOMContentLoaded', () => {
  try {
    const u = new URL(window.location.href);
    if (u.searchParams.has('_r')) {
      u.searchParams.delete('_r');
      const qs = u.searchParams.toString();
      history.replaceState(null, '', u.pathname + (qs ? `?${qs}` : '') + u.hash);
    }
  } catch (_) { /* noop */ }

  const BOOT_MS = 30000;
  const boot = _initRhManager();
  const timer = setTimeout(() => {
    console.error('[RH] init: timeout após', BOOT_MS, 'ms');
    _showRhApp();
    if (typeof hideLoading === 'function') hideLoading();
    showToast('Carregamento demorou demais. Verifique a conexão e recarregue (Ctrl+F5).', 'error');
  }, BOOT_MS);

  boot.catch((e) => {
    console.error('[RH] init:', e);
    showToast('Erro ao iniciar o módulo de RH.', 'error');
    _showRhApp();
  }).finally(() => {
    clearTimeout(timer);
    if (typeof hideLoading === 'function') hideLoading();
  });
});

window.addEventListener('pageshow', (ev) => {
  if (!ev.persisted) return;
  reloadAllData({ silent: true }).catch((e) => console.warn('[RH] pageshow reload:', e));
});
