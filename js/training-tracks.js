/* SOU+BLU · Juris — Trilhas de Desenvolvimento (Universidade Corporativa) */
(function (g) {
  'use strict';

  const SECTOR_DEFAULTS = [
    {
      id: 'trktrk_consultor_vendas',
      title: 'Trilha Consultor de Vendas',
      sector: 'Consultor de Vendas',
      level: 'Base',
      description: 'Formação essencial do consultor: produtos e abordagens comerciais.',
      sort_order: 10,
      courses: [],
    },
    {
      id: 'trktrk_lideranca',
      title: 'Trilha Liderança',
      sector: 'Liderança',
      level: 'Gestão',
      description: 'Desenvolvimento de líderes: pessoas e gestão do tempo.',
      sort_order: 20,
      courses: [],
    },
  ];

  const LEGACY_SEED_COURSE_IDS = [
    'trn_track_produtos',
    'trn_track_abordagens',
    'trn_track_gestao_pessoas',
    'trn_track_gestao_tempo',
  ];

  const FORCE_PURGE_COURSE_IDS = [
    'trn_track_gestao_pessoas',
    'trn_track_gestao_tempo',
  ];

  function esc(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function notify(msg, type) {
    if (typeof g.showToast === 'function') g.showToast(msg, type || 'info');
    else alert(msg);
  }

  function openJurisModal(id) {
    if (typeof g.openModal === 'function') {
      g.openModal(id);
      return;
    }
    const el = document.getElementById(id);
    if (el) {
      el.classList.add('active', 'open');
      el.style.display = 'flex';
    }
  }

  function closeJurisModal(id) {
    if (typeof g.closeModal === 'function') g.closeModal(id);
    const el = document.getElementById(id);
    if (el) {
      el.classList.remove('active', 'open', 'show');
      el.style.display = '';
      el.style.opacity = '';
      el.style.visibility = '';
    }
  }

  function sessionUser() {
    try {
      return (typeof Auth !== 'undefined' && Auth.getSession) ? (Auth.getSession() || {}) : {};
    } catch (_) {
      return {};
    }
  }

  function canManage(user) {
    const role = String(user?.role || '').toLowerCase();
    return ['master', 'dev', 'desenvolvedor', 'supervisor', 'gerente', 'gerencia', 'rh', 'financeiro', 'backoffice', 'admin', 'fundador', 'parceiro'].includes(role);
  }

  function audienceOk(track, user) {
    const roles = track?.audience_roles || ['*'];
    if (roles.includes('*')) return true;
    const ur = String(user?.role || '').toLowerCase();
    return roles.map((x) => String(x).toLowerCase()).includes(ur);
  }

  const SEED_FLAG_KEY = 'soublu_uc_tracks_seeded_v2';
  const BLOCKED_SEED_KEY = 'soublu_blocked_seed_trainings';

  function seedCourseIds() {
    return LEGACY_SEED_COURSE_IDS.slice();
  }

  function readBlockedSeedIds() {
    try {
      const raw = localStorage.getItem(BLOCKED_SEED_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return new Set(Array.isArray(arr) ? arr.map(String) : []);
    } catch (_) {
      return new Set();
    }
  }

  function blockSeedCourseId(id) {
    if (!id) return;
    const known = new Set(seedCourseIds());
    if (!known.has(String(id))) return;
    const set = readBlockedSeedIds();
    set.add(String(id));
    try {
      localStorage.setItem(BLOCKED_SEED_KEY, JSON.stringify([...set]));
    } catch (_) { /* noop */ }
  }

  function blockAllLegacySeedCourses() {
    LEGACY_SEED_COURSE_IDS.forEach((id) => blockSeedCourseId(id));
  }

  async function purgeLegacySeedCourses() {
    blockAllLegacySeedCourses();
    if (typeof DB === 'undefined' || typeof DB.deleteTraining !== 'function') return;
    for (const id of FORCE_PURGE_COURSE_IDS) {
      try {
        const row = await DB.getTraining(id, { bypassCache: true }).catch(() => null);
        if (row) await DB.deleteTraining(id);
      } catch (e) {
        console.warn('[Trilhas] purge seed course', id, e?.message || e);
      }
    }
  }

  function markTracksSeeded() {
    try { localStorage.setItem(SEED_FLAG_KEY, '1'); } catch (_) { /* noop */ }
  }

  function tracksAlreadySeeded() {
    try { return localStorage.getItem(SEED_FLAG_KEY) === '1'; } catch (_) { return false; }
  }

  async function ensureSeedTracks() {
    if (typeof DB === 'undefined') return;
    blockAllLegacySeedCourses();
    await DB.ensureTrainingTracksOnline(true).catch(() => null);
    await purgeLegacySeedCourses().catch(() => null);

    let existing;
    try {
      existing = await DB.getTrainingTracks({ activeOnly: false, limit: 100, throwOnError: true });
    } catch (e) {
      console.warn('[Trilhas] skip seed (tracks read failed):', e?.message || e);
      return;
    }

    if ((existing || []).length > 0) {
      markTracksSeeded();
      return;
    }

    if (tracksAlreadySeeded()) {
      return;
    }

    for (const def of SECTOR_DEFAULTS) {
      await DB.saveTrainingTrack({
        id: def.id,
        title: def.title,
        description: def.description,
        sector: def.sector,
        level: def.level,
        training_ids: [],
        audience_roles: ['*'],
        sort_order: def.sort_order,
        active: true,
        created_by: sessionUser().id || null,
      }).catch((e) => console.warn('[Trilhas] seed track:', e));
    }

    markTracksSeeded();
  }

  async function computeTrackProgress(track, userId, attemptsByTraining) {
    const ids = track.training_ids || [];
    let done = 0;
    const items = ids.map((tid) => {
      const att = attemptsByTraining.get(String(tid));
      const passed = !!(att && (att.passed || att.status === 'passed'));
      if (passed) done += 1;
      return { training_id: tid, passed, score: att?.score ?? null };
    });
    const total = ids.length || 0;
    const pct = total ? Math.round((done / total) * 100) : 0;
    return { done, total, pct, complete: total > 0 && done >= total, items };
  }

  async function loadAttemptsMap(userId) {
    const map = new Map();
    if (!userId || typeof DB.getTrainingAttempts !== 'function') return map;
    const rows = await DB.getTrainingAttempts({ userId, limit: 500 }).catch(() => []);
    (rows || []).forEach((a) => {
      if (a?.training_id) map.set(String(a.training_id), a);
    });
    return map;
  }

  async function maybeCompleteTrack(track, progress, user) {
    if (!progress.complete || !user?.id) return null;
    const existing = await DB.getTrackCompletions({ userId: user.id, trackId: track.id, limit: 1 });
    if (existing[0]?.certificate_code) return existing[0];
    const code = 'CERT-' + String(track.id).slice(-6).toUpperCase() + '-' + Date.now().toString(36).toUpperCase();
    return DB.saveTrackCompletion({
      track_id: track.id,
      user_id: user.id,
      completed_at: existing[0]?.completed_at || new Date().toISOString(),
      certificate_code: code,
      certificate_issued_at: new Date().toISOString(),
    });
  }

  function groupBySector(tracks) {
    const map = new Map();
    (tracks || []).forEach((t) => {
      const key = t.sector || 'Geral';
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(t);
    });
    return [...map.entries()];
  }

  async function renderTracks(rootId) {
    const root = document.getElementById(rootId || 'tracksRoot');
    if (!root) return;
    const user = sessionUser();
    const isMgr = canManage(user);
    root.innerHTML = '<div class="lms-empty"><div class="lms-empty-text">Carregando trilhas...</div></div>';

    try {
      await ensureSeedTracks();
      const partnerRoot = window.PARTNER_ROOT_ID || (user.role === 'parceiro' ? user.id : null);
      let tracks = await DB.getTrainingTracks({ partnerRootId: partnerRoot, activeOnly: true });
      tracks = (tracks || []).filter((t) => audienceOk(t, user));
      const attempts = await loadAttemptsMap(user.id);
      const trainings = await DB.getTrainings({ activeOnly: false, limit: 500 }).catch(() => []);
      const trById = new Map((trainings || []).map((t) => [t.id, t]));

      let html = `
        <div class="tt-hero">
          <div>
            <h2 class="tt-hero__title">Universidade Corporativa</h2>
            <p class="tt-hero__sub">Trilhas por setor e nível com progresso sincronizado e certificado de conclusão.</p>
          </div>
          ${isMgr ? '<button type="button" class="btn btn-primary btn-sm" onclick="TrainingTracks.openAdminEditor()">+ Nova trilha</button>' : ''}
        </div>`;

      if (!tracks.length) {
        html += '<div class="trn-empty"><p>Nenhuma trilha disponível para o seu perfil no momento.</p></div>';
        root.innerHTML = html;
        return;
      }

      const sectors = groupBySector(tracks);
      for (const [sector, list] of sectors) {
        html += `<section class="tt-sector">
          <div class="tt-sector__head">
            <h3 class="tt-sector__title">${esc(sector)}</h3>
            <span class="tt-sector__line"></span>
          </div>
          <div class="tt-grid">`;

        for (const track of list) {
          const progress = await computeTrackProgress(track, user.id, attempts);
          let completion = null;
          if (progress.complete) {
            completion = await maybeCompleteTrack(track, progress, user).catch(() => null);
          }
          const ids = track.training_ids || [];
          const nextId = ids.find((tid) => {
            const att = attempts.get(String(tid));
            return !(att && (att.passed || att.status === 'passed'));
          }) || ids[0] || '';

          const lessons = ids.map((tid) => {
            const tr = trById.get(tid);
            const att = attempts.get(String(tid));
            const ok = !!(att && (att.passed || att.status === 'passed'));
            return `<li class="tt-lesson ${ok ? 'is-done' : ''}">
              <span class="tt-lesson__mark">${ok ? '✓' : ''}</span>
              <button type="button" class="tt-lesson__link" onclick="TrainingTracks.openCourse('${esc(tid)}')">${esc(tr?.title || tid)}</button>
            </li>`;
          }).join('');

          let actionBtn = '';
          if (progress.complete) {
            actionBtn = `<button type="button" class="btn btn-primary btn-sm" onclick="TrainingTracks.openCertificate('${esc(track.id)}')">Emitir certificado</button>`;
          } else if (nextId) {
            actionBtn = `<button type="button" class="btn btn-primary btn-sm" onclick="TrainingTracks.openCourse('${esc(nextId)}')">Continuar trilha</button>`;
          } else if (isMgr) {
            actionBtn = `<button type="button" class="btn btn-outline btn-sm" onclick="TrainingTracks.openAdminEditor('${esc(track.id)}')">Vincular cursos</button>`;
          }

          html += `
            <article class="tt-card">
              <div class="tt-card__top">
                <span class="tt-level-pill">${esc(track.level || 'Base')}</span>
                <span class="tt-pct">${progress.pct}%</span>
              </div>
              <h4 class="tt-card__title">${esc(track.title)}</h4>
              ${track.description ? `<p class="tt-card__desc">${esc(track.description)}</p>` : ''}
              <div class="tt-progress" role="progressbar" aria-valuenow="${progress.pct}" aria-valuemin="0" aria-valuemax="100">
                <div class="tt-progress__bar" style="width:${progress.pct}%"></div>
              </div>
              <p class="tt-count">${progress.done} de ${progress.total} treinamentos concluídos</p>
              <ul class="tt-lessons">${lessons || '<li class="text-muted" style="font-size:12.5px;">Nenhum curso vinculado a esta trilha.</li>'}</ul>
              <div class="tt-card__actions">
                <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
                  ${actionBtn}
                  ${isMgr ? `<button type="button" class="btn btn-ghost btn-sm" onclick="TrainingTracks.openAdminEditor('${esc(track.id)}')">Editar</button>` : ''}
                </div>
                ${completion?.certificate_code ? `<span class="tt-cert-code">Cód: ${esc(completion.certificate_code)}</span>` : ''}
              </div>
            </article>`;
        }
        html += '</div></section>';
      }

      root.innerHTML = html;
    } catch (e) {
      console.error('[Trilhas] render:', e);
      root.innerHTML = `<div class="trn-empty"><p>Não foi possível carregar as trilhas (${esc(e.message || e)}).</p></div>`;
    }
  }

  function openCourse(trainingId) {
    if (!trainingId) return;
    if (typeof g.LMS !== 'undefined' && typeof LMS.openCourse === 'function') {
      LMS.openCourse(trainingId);
      return;
    }
    if (typeof g.Trainings !== 'undefined' && typeof Trainings.openTake === 'function') {
      Trainings.openTake(trainingId);
    }
  }

  async function openCertificate(trackId) {
    const user = sessionUser();
    const track = await DB.getTrainingTrack(trackId);
    if (!track) {
      notify('Trilha não encontrada.', 'error');
      return;
    }
    const attempts = await loadAttemptsMap(user.id);
    const progress = await computeTrackProgress(track, user.id, attempts);
    if (!progress.complete) {
      notify('Conclua todos os treinamentos da trilha para emitir o certificado.', 'warning');
      return;
    }
    const completion = await maybeCompleteTrack(track, progress, user);
    const issued = completion?.certificate_issued_at || completion?.completed_at || new Date().toISOString();
    const dateLabel = new Date(issued).toLocaleDateString('pt-BR');
    const code = completion?.certificate_code || '—';

    let modal = document.getElementById('ttCertificateModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'ttCertificateModal';
      modal.className = 'modal-overlay';
      modal.innerHTML = `
        <div class="modal" style="max-width:680px;">
          <div class="modal-header">
            <h3>Certificado de Conclusão</h3>
            <button type="button" class="modal-close" onclick="TrainingTracks.closeCertificate()" aria-label="Fechar"></button>
          </div>
          <div class="modal-body" id="ttCertificateBody"></div>
          <div class="modal-footer">
            <button type="button" class="btn btn-ghost" onclick="TrainingTracks.closeCertificate()">Fechar</button>
            <button type="button" class="btn btn-primary" onclick="window.print()">Imprimir / Salvar PDF</button>
          </div>
        </div>`;
      document.body.appendChild(modal);
    }

    const body = document.getElementById('ttCertificateBody');
    body.innerHTML = `
      <div class="tt-cert" id="ttCertPrint">
        <div class="tt-cert__brand">SOU+BLU · Universidade Corporativa</div>
        <h2 class="tt-cert__heading">Certificado de Conclusão</h2>
        <p class="tt-cert__text">Certificamos que</p>
        <p class="tt-cert__name">${esc(user.name || 'Colaborador')}</p>
        <p class="tt-cert__text">concluiu com êxito a trilha</p>
        <p class="tt-cert__track">${esc(track.title)}</p>
        <p class="tt-cert__meta">Setor: <strong>${esc(track.sector)}</strong> · Nível: <strong>${esc(track.level)}</strong></p>
        <p class="tt-cert__meta">Emitido em ${esc(dateLabel)} · Código ${esc(code)}</p>
      </div>`;

    openJurisModal('ttCertificateModal');
  }

  function closeCertificate() {
    closeJurisModal('ttCertificateModal');
  }

  async function openAdminEditor(trackId) {
    const user = sessionUser();
    if (!canManage(user)) {
      notify('Sem permissão para gerenciar trilhas.', 'error');
      return;
    }
    const trainings = await DB.getTrainings({ activeOnly: true, limit: 500 }).catch(() => []);
    const track = trackId ? await DB.getTrainingTrack(trackId) : null;
    const selected = new Set((track?.training_ids || []).map(String));

    let modal = document.getElementById('ttTrackEditorModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'ttTrackEditorModal';
      modal.className = 'modal-overlay';
      modal.innerHTML = `
        <div class="modal" style="max-width:620px;">
          <div class="modal-header">
            <h3 id="ttTrackEditorTitle">Nova trilha</h3>
            <button type="button" class="modal-close" onclick="TrainingTracks.closeAdminEditor()" aria-label="Fechar"></button>
          </div>
          <div class="modal-body" style="max-height:74vh;overflow-y:auto;">
            <input type="hidden" id="ttTrackId"/>
            <div class="form-group">
              <label>Título *</label>
              <input class="form-control" id="ttTrackTitle" placeholder="Ex: Trilha Consultor de Vendas"/>
            </div>
            <div class="form-row">
              <div class="form-group">
                <label>Setor *</label>
                <input class="form-control" id="ttTrackSector" list="ttSectorList" placeholder="Consultor de Vendas"/>
                <datalist id="ttSectorList">
                  <option value="Consultor de Vendas"></option>
                  <option value="Liderança"></option>
                  <option value="Operacional"></option>
                  <option value="Backoffice"></option>
                  <option value="RH"></option>
                  <option value="Financeiro"></option>
                </datalist>
              </div>
              <div class="form-group">
                <label>Nível</label>
                <input class="form-control" id="ttTrackLevel" placeholder="Base / Gestão / Avançado"/>
              </div>
            </div>
            <div class="form-group">
              <label>Descrição</label>
              <textarea class="form-control" id="ttTrackDesc" rows="2" placeholder="Objetivo resumido da trilha..."></textarea>
            </div>
            <div class="form-group">
              <label>Treinamentos da trilha (ordem de seleção)</label>
              <div id="ttTrackCourses" class="tt-course-pick"></div>
            </div>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-ghost" onclick="TrainingTracks.closeAdminEditor()">Cancelar</button>
            <button type="button" class="btn btn-primary" onclick="TrainingTracks.saveAdminEditor()">Salvar trilha</button>
          </div>
        </div>`;
      document.body.appendChild(modal);
    }

    document.getElementById('ttTrackEditorTitle').textContent = track ? 'Editar trilha' : 'Nova trilha';
    document.getElementById('ttTrackId').value = track?.id || '';
    document.getElementById('ttTrackTitle').value = track?.title || '';
    document.getElementById('ttTrackSector').value = track?.sector || '';
    document.getElementById('ttTrackLevel').value = track?.level || 'Base';
    document.getElementById('ttTrackDesc').value = track?.description || '';
    document.getElementById('ttTrackCourses').innerHTML = (trainings || []).map((t) => `
      <label class="tt-course-pick__item">
        <input type="checkbox" value="${esc(t.id)}" ${selected.has(String(t.id)) ? 'checked' : ''}/>
        <span>${esc(t.title)}</span>
      </label>`).join('') || '<p class="text-muted" style="margin:4px 0;font-size:13px;">Cadastre cursos na aba Gestão primeiro.</p>';

    openJurisModal('ttTrackEditorModal');
  }

  function closeAdminEditor() {
    closeJurisModal('ttTrackEditorModal');
  }

  async function saveAdminEditor() {
    const title = document.getElementById('ttTrackTitle')?.value?.trim();
    const sector = document.getElementById('ttTrackSector')?.value?.trim();
    if (!title || !sector) {
      notify('Informe título e setor da trilha.', 'warning');
      return;
    }
    const ids = [...document.querySelectorAll('#ttTrackCourses input[type=checkbox]:checked')].map((el) => el.value);
    const id = document.getElementById('ttTrackId')?.value || undefined;
    try {
      if (typeof g.showLoading === 'function') g.showLoading('Salvando trilha...');
      await DB.saveTrainingTrack({
        id,
        title,
        sector,
        level: document.getElementById('ttTrackLevel')?.value?.trim() || 'Base',
        description: document.getElementById('ttTrackDesc')?.value?.trim() || '',
        training_ids: ids,
        audience_roles: ['*'],
        active: true,
        sort_order: 100,
        created_by: sessionUser().id || null,
      });
      closeAdminEditor();
      await renderTracks('tracksRoot');
      if (typeof g.Trainings !== 'undefined' && Trainings._adminTab === 'trilhas') {
        await Trainings.renderAdminManage();
      }
      notify('Trilha salva com sucesso.', 'success');
    } catch (e) {
      notify('Erro ao salvar trilha: ' + (e.message || e), 'error');
    } finally {
      if (typeof g.hideLoading === 'function') g.hideLoading();
    }
  }

  async function renderAdminTracksTable(bodyEl) {
    if (!bodyEl) return;
    await ensureSeedTracks();
    const tracks = await DB.getTrainingTracks({ activeOnly: false, limit: 200 });
    bodyEl.innerHTML = `
      <div class="trn-admin-bar">
        <span class="text-muted" style="font-size:13px;">Trilhas organizadas por setor e vinculadas aos cursos do catálogo.</span>
        <button type="button" class="btn btn-primary btn-sm" onclick="TrainingTracks.openAdminEditor()">+ Nova trilha</button>
      </div>
      <div class="card card-padded">
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Setor</th>
                <th>Trilha</th>
                <th>Nível</th>
                <th>Cursos</th>
                <th>Status</th>
                <th style="text-align:right;">Ações</th>
              </tr>
            </thead>
            <tbody>
              ${(tracks || []).map((t) => `<tr>
                <td>${esc(t.sector)}</td>
                <td><strong>${esc(t.title)}</strong></td>
                <td><span class="badge badge-muted">${esc(t.level || 'Base')}</span></td>
                <td>${(t.training_ids || []).length}</td>
                <td>${t.active ? '<span class="badge badge-primary">Ativa</span>' : '<span class="badge badge-muted">Inativa</span>'}</td>
                <td style="text-align:right;white-space:nowrap;">
                  <button type="button" class="btn btn-ghost btn-sm" onclick="TrainingTracks.openAdminEditor('${esc(t.id)}')">Editar</button>
                  <button type="button" class="btn btn-ghost btn-sm" style="color:var(--color-danger);" onclick="TrainingTracks.removeTrack('${esc(t.id)}')">Excluir</button>
                </td>
              </tr>`).join('') || '<tr><td colspan="6" class="text-center text-muted">Nenhuma trilha cadastrada.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>`;
  }

  async function removeTrack(id) {
    if (!id || !confirm('Excluir esta trilha?')) return;
    try {
      if (typeof g.showLoading === 'function') g.showLoading('Excluindo...');
      await DB.deleteTrainingTrack(id);
      notify('Trilha excluída.', 'success');
      const tracksRoot = document.getElementById('tracksRoot');
      if (tracksRoot) await renderTracks('tracksRoot');
      if (typeof g.Trainings !== 'undefined') await Trainings.renderAdminManage();
    } catch (e) {
      notify('Erro ao excluir trilha: ' + (e?.message || String(e)), 'error');
    } finally {
      if (typeof g.hideLoading === 'function') g.hideLoading();
    }
  }

  g.TrainingTracks = {
    renderTracks,
    openCourse,
    openCertificate,
    closeCertificate,
    openAdminEditor,
    closeAdminEditor,
    saveAdminEditor,
    renderAdminTracksTable,
    removeTrack,
    ensureSeedTracks,
    blockSeedCourseId,
    purgeLegacySeedCourses,
  };
})(typeof window !== 'undefined' ? window : globalThis);
