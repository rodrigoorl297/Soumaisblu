/* ==========================================================================
   SOU+BLU — Modo Telão do Ranking de Vendas (v5 · Foto Avatar + Tempo Real Sem Polling)
   5 Cenas: Fórmula 1 · Atletismo · Corrida Espacial · Escalada · Regata
   Zero requisições periódicas: atualiza apenas por evento real e anima in-place.
   ========================================================================== */
(function () {
  'use strict';

  const THEMES = [
    { id: 'f1', label: 'Fórmula 1', subtitle: 'Grande Prêmio de Vendas' },
    { id: 'run', label: 'Atletismo', subtitle: 'Corrida de Bonequinhos' },
    { id: 'space', label: 'Espacial', subtitle: 'Corrida de Foguetes' },
    { id: 'climb', label: 'Escalada', subtitle: 'Escalada Rumo ao Topo' },
    { id: 'boat', label: 'Regata', subtitle: 'Regata Oceânica' },
  ];

  const LANE_COLORS = [
    '#f59e0b', // 1º Ouro
    '#94a3b8', // 2º Prata
    '#d97706', // 3º Bronze
    '#2d6df6', // 4º Cobalto
    '#3b82f6', // 5º Azul
    '#0ea5e9', // 6º Sky
    '#6366f1', // 7º Indigo
    '#8b5cf6', // 8º Violeta
  ];

  const PERIOD_LABELS = {
    total: 'Período Total',
    month: 'Este Mês',
    week: 'Esta Semana',
    day: 'Hoje',
  };

  function esc(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getUser(r) {
    return r?.user || r?.employee || {};
  }

  function getPhotoUrl(r) {
    const u = getUser(r);
    return String(u.photo_url || u.photoUrl || u.avatar_url || u.avatar || '').trim();
  }

  function shortName(name) {
    const parts = String(name || 'Vendedor').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return 'Vendedor';
    if (parts.length <= 2) return parts.join(' ');
    return `${parts[0]} ${parts[parts.length - 1]}`;
  }

  function vendorKey(r, fallbackIdx) {
    const u = getUser(r);
    const id = u.id ?? r?.vendorId ?? u.matricula ?? u.name;
    return String(id || `v_${fallbackIdx}`);
  }

  function fmtMoney(v) {
    return 'R$ ' + (Number(v) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function fmtMoneyCompact(v) {
    const n = Number(v) || 0;
    if (n >= 1000000) return 'R$ ' + (n / 1000000).toFixed(2).replace('.', ',') + 'M';
    if (n >= 1000) return 'R$ ' + (n / 1000).toFixed(1).replace('.', ',') + 'k';
    return fmtMoney(n);
  }

  const USER_PHOTO_ICON_SVG = `<svg class="rt-avatar__fallback-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="8" r="4"/></svg>`;

  /** Renderiza avatar circular com foto real ou ícone de foto/usuário (sem números). */
  function renderAvatarBadge(r, color, extraClass = '') {
    const url = getPhotoUrl(r);
    const u = getUser(r);
    const alt = esc(shortName(u.name));
    if (url) {
      return `<span class="rt-avatar ${extraClass}" style="--rt-av-color:${color};">
        <img src="${esc(url)}" alt="${alt}" loading="lazy" onerror="this.style.display='none';this.nextElementSibling.style.display='flex';"/>
        <span class="rt-avatar__fallback" style="display:none;">${USER_PHOTO_ICON_SVG}</span>
      </span>`;
    }
    return `<span class="rt-avatar ${extraClass}" style="--rt-av-color:${color};">
      <span class="rt-avatar__fallback">${USER_PHOTO_ICON_SVG}</span>
    </span>`;
  }

  /* ==========================================================================
     Motor de Áudio (WAV PCM 16-bit alto via HTML5 <audio> + Locutor PT-BR)
     ========================================================================== */
  const TelaoSound = {
    _playWavSynth(durationSec, sampleFn) {
      try {
        const sr = 22050;
        const numSamples = Math.floor(sr * durationSec);
        const buffer = new ArrayBuffer(44 + numSamples * 2);
        const view = new DataView(buffer);
        const writeStr = (off, str) => {
          for (let i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i));
        };
        writeStr(0, 'RIFF');
        view.setUint32(4, 36 + numSamples * 2, true);
        writeStr(8, 'WAVE');
        writeStr(12, 'fmt ');
        view.setUint32(16, 16, true);
        view.setUint16(20, 1, true);
        view.setUint16(22, 1, true);
        view.setUint32(24, sr, true);
        view.setUint32(28, sr * 2, true);
        view.setUint16(32, 2, true);
        view.setUint16(34, 16, true);
        writeStr(36, 'data');
        view.setUint32(40, numSamples * 2, true);

        for (let i = 0; i < numSamples; i++) {
          const t = i / sr;
          let s = sampleFn(t, durationSec);
          if (s > 0.96) s = 0.96;
          else if (s < -0.96) s = -0.96;
          view.setInt16(44 + i * 2, Math.floor(s * 32767), true);
        }

        const blob = new Blob([buffer], { type: 'audio/wav' });
        const url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        audio.volume = 0.95;
        const cleanup = () => { try { URL.revokeObjectURL(url); } catch (_) {} };
        audio.addEventListener('ended', cleanup, { once: true });
        audio.addEventListener('error', cleanup, { once: true });
        const p = audio.play();
        if (p && typeof p.catch === 'function') p.catch(() => cleanup());
      } catch (_) { /* noop */ }
    },

    playSceneStart(themeId) {
      if (themeId === 'f1') {
        let phase = 0;
        this._playWavSynth(1.35, (t) => {
          if (t < 0.11) return Math.sin(2 * Math.PI * 880 * t) * 0.65;
          if (t >= 0.20 && t < 0.31) return Math.sin(2 * Math.PI * 880 * t) * 0.65;
          if (t >= 0.40 && t < 0.58) return Math.sin(2 * Math.PI * 1320 * t) * 0.8;
          if (t >= 0.56) {
            const rt = t - 0.56;
            const freq = 175 + rt * 560;
            phase += freq / 22050;
            const saw = (phase % 1) * 2 - 1;
            const env = Math.min(1, rt * 10) * Math.max(0, 1 - rt / 0.82);
            return (saw * 0.55 + Math.sin(2 * Math.PI * freq * 0.5 * rt) * 0.35) * env;
          }
          return 0;
        });
      } else if (themeId === 'run') {
        this._playWavSynth(0.85, (t) => {
          const trill = 1 + 0.03 * Math.sin(2 * Math.PI * 38 * t);
          if (t < 0.18) return Math.sin(2 * Math.PI * 2650 * trill * t) * 0.72;
          if (t >= 0.25 && t < 0.72) {
            const env = Math.max(0, 1 - (t - 0.25) / 0.48);
            return Math.sin(2 * Math.PI * 2780 * trill * t) * 0.78 * env;
          }
          return 0;
        });
      } else if (themeId === 'space') {
        let ph = 0;
        this._playWavSynth(0.95, (t) => {
          const freq = 150 * Math.pow(8.5, t / 0.95);
          ph += freq / 22050;
          const env = Math.sin(Math.PI * (t / 0.95));
          const noise = (Math.random() * 2 - 1) * 0.18 * (1 - t / 0.95);
          return (Math.sin(2 * Math.PI * ph) * 0.65 + noise) * env;
        });
      } else if (themeId === 'boat') {
        this._playWavSynth(0.9, (t) => {
          const env = Math.min(1, t * 18) * Math.max(0, 1 - Math.max(0, t - 0.5) / 0.4);
          const s1 = Math.sin(2 * Math.PI * 220 * t) + 0.45 * Math.sin(2 * Math.PI * 440 * t);
          const s2 = Math.sin(2 * Math.PI * 277.18 * t) + 0.4 * Math.sin(2 * Math.PI * 554.37 * t);
          return (s1 + s2) * 0.34 * env;
        });
      } else {
        const notes = [523.25, 659.25, 783.99, 1046.5];
        this._playWavSynth(0.95, (t) => {
          let sum = 0;
          notes.forEach((f, idx) => {
            const dt = t - idx * 0.12;
            if (dt >= 0) sum += Math.sin(2 * Math.PI * f * dt) * Math.exp(-dt * 5.2) * 0.42;
          });
          return sum;
        });
      }
    },

    playOvertake(themeId, isNewLeader, overtakeInfo, voiceEnabled) {
      let enginePh = 0;
      const chord = isNewLeader
        ? [523.25, 659.25, 783.99, 1046.5, 1318.51]
        : [440.0, 554.37, 659.25, 880.0];

      this._playWavSynth(1.75, (t) => {
        let out = 0;
        if (t < 0.76) {
          if (themeId === 'f1') {
            const doppler = t < 0.36 ? 210 + (t / 0.36) * 620 : 830 - ((t - 0.36) / 0.4) * 470;
            enginePh += doppler / 22050;
            const saw = (enginePh % 1) * 2 - 1;
            const env = Math.sin(Math.PI * (t / 0.76));
            out += (saw * 0.52 + Math.sin(2 * Math.PI * enginePh * 1.5) * 0.28) * env;
          } else if (themeId === 'space') {
            const f = 190 + Math.sin((t / 0.76) * Math.PI) * 1150;
            enginePh += f / 22050;
            out += Math.sin(2 * Math.PI * enginePh) * 0.62 * Math.sin(Math.PI * (t / 0.76));
          } else if (themeId === 'boat') {
            const env = Math.sin(Math.PI * (t / 0.76));
            out += (Math.sin(2 * Math.PI * 233.08 * t) + 0.5 * Math.sin(2 * Math.PI * 466.16 * t)) * 0.38 * env;
          } else {
            const trill = 1 + 0.025 * Math.sin(2 * Math.PI * 40 * t);
            if (t < 0.32) out += Math.sin(2 * Math.PI * 2720 * trill * t) * 0.55 * (1 - t / 0.34);
            out += (Math.random() * 2 - 1) * 0.25 * Math.sin(Math.PI * (t / 0.76));
          }
        }
        chord.forEach((freq, idx) => {
          const nt = t - (0.28 + idx * 0.105);
          if (nt >= 0) {
            const isLast = idx === chord.length - 1;
            const decay = isLast ? 2.1 : 6.2;
            const env = Math.min(1, nt * 45) * Math.exp(-nt * decay);
            const tone = Math.sin(2 * Math.PI * freq * nt)
              + 0.35 * Math.sin(2 * Math.PI * freq * 2 * nt)
              + 0.15 * Math.sin(2 * Math.PI * freq * 3 * nt);
            out += tone * (isLast ? 0.42 : 0.32) * env;
          }
        });
        return out * 0.9;
      });

      if (voiceEnabled && overtakeInfo && typeof window.speechSynthesis !== 'undefined') {
        try {
          window.speechSynthesis.cancel();
          const speechText = overtakeInfo.isNewLeader
            ? `Novo líder! ${overtakeInfo.name} assumiu a liderança!`
            : (overtakeInfo.passedName
                ? `Ultrapassagem! ${overtakeInfo.name} passou ${overtakeInfo.passedName}!`
                : `Ultrapassagem de ${overtakeInfo.name}!`);
          const u = new SpeechSynthesisUtterance(speechText);
          u.lang = 'pt-BR';
          u.rate = 1.1;
          u.pitch = 1.06;
          u.volume = 1.0;
          const voices = window.speechSynthesis.getVoices?.() || [];
          const ptVoice = voices.find(v => /pt[-_]BR/i.test(v.lang)) || voices.find(v => /^pt/i.test(v.lang));
          if (ptVoice) u.voice = ptVoice;
          setTimeout(() => { try { window.speechSynthesis.speak(u); } catch (_) {} }, 420);
        } catch (_) { /* noop */ }
      }
    },
  };

  /* ==========================================================================
     Motor Canvas 60fps (Partículas em tempo real + Confetes na Ultrapassagem)
     ========================================================================== */
  const TelaoFX = {
    _raf: 0,
    _particles: [],
    _confetti: [],
    _stars: [],
    _lastT: 0,

    start() {
      if (this._raf) return;
      this._particles = [];
      this._stars = Array.from({ length: 75 }, () => ({
        x: Math.random(),
        y: Math.random(),
        s: 0.8 + Math.random() * 2.2,
        v: 0.08 + Math.random() * 0.32,
      }));
      this._lastT = performance.now();
      const loop = (now) => {
        const dt = Math.min(0.05, (now - this._lastT) / 1000);
        this._lastT = now;
        this._tick(dt, now / 1000);
        this._raf = requestAnimationFrame(loop);
      };
      this._raf = requestAnimationFrame(loop);
    },

    stop() {
      if (this._raf) {
        cancelAnimationFrame(this._raf);
        this._raf = 0;
      }
      this._particles = [];
      this._confetti = [];
    },

    burstOvertake(targetNode, isLeader) {
      const canvas = document.getElementById('rtFxCanvas');
      if (!canvas) return;
      const cRect = canvas.getBoundingClientRect();
      let cx = cRect.width * 0.55;
      let cy = cRect.height * 0.35;
      if (targetNode) {
        const sp = targetNode.querySelector('.rt-sprite-wrap') || targetNode;
        const r = sp.getBoundingClientRect();
        cx = r.left - cRect.left + r.width * 0.5;
        cy = r.top - cRect.top + r.height * 0.5;
      }
      const palette = isLeader
        ? ['#fbbf24', '#f59e0b', '#fef08a', '#ffffff', '#38bdf8']
        : ['#2d6df6', '#60a5fa', '#fbbf24', '#ffffff', '#38bdf8'];
      for (let i = 0; i < 85; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 90 + Math.random() * 340;
        this._confetti.push({
          x: cx,
          y: cy,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 90,
          w: 4 + Math.random() * 5,
          h: 3 + Math.random() * 4,
          rot: Math.random() * 6.28,
          vr: (Math.random() - 0.5) * 14,
          life: 1.0 + Math.random() * 0.8,
          color: palette[i % palette.length],
        });
      }
    },

    _tick(dt, timeSec) {
      const canvas = document.getElementById('rtFxCanvas');
      if (!canvas) return;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (!w || !h) return;
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, w, h);

      const theme = window.RankingTelao?._theme || 'f1';
      const cRect = canvas.getBoundingClientRect();

      if (theme === 'space') {
        for (const st of this._stars) {
          st.x -= st.v * dt;
          if (st.x < 0) { st.x = 1; st.y = Math.random(); }
          ctx.fillStyle = st.s > 2 ? '#bae6fd' : 'rgba(255,255,255,0.75)';
          ctx.fillRect(st.x * w, st.y * h, st.s * 2.2, st.s * 0.9);
        }
      } else if (theme === 'f1') {
        ctx.strokeStyle = 'rgba(255,255,255,0.06)';
        ctx.lineWidth = 1.5;
        for (let i = 0; i < 10; i++) {
          const sx = ((w - ((timeSec * 680 + i * 190) % (w + 160))));
          const sy = ((i * 83) % h);
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx + 68, sy);
          ctx.stroke();
        }
      } else if (theme === 'climb') {
        for (const st of this._stars) {
          st.x -= st.v * 0.25 * dt;
          st.y += st.v * 0.22 * dt;
          if (st.x < 0) st.x = 1;
          if (st.y > 1) st.y = 0;
          ctx.fillStyle = 'rgba(226,232,240,0.42)';
          ctx.beginPath();
          ctx.arc(st.x * w, st.y * h, st.s * 0.9, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (theme === 'boat') {
        [
          { amp: 7, freq: 0.014, spd: 2.2, yOff: h - 26, col: 'rgba(56, 189, 248, 0.16)' },
          { amp: 5, freq: 0.02, spd: -1.7, yOff: h - 14, col: 'rgba(14, 165, 233, 0.22)' },
        ].forEach((wv) => {
          ctx.fillStyle = wv.col;
          ctx.beginPath();
          ctx.moveTo(0, h);
          for (let x = 0; x <= w; x += 16) {
            const y = wv.yOff + Math.sin(x * wv.freq + timeSec * wv.spd) * wv.amp;
            ctx.lineTo(x, y);
          }
          ctx.lineTo(w, h);
          ctx.closePath();
          ctx.fill();
        });
      }

      const sprites = document.querySelectorAll('#rankingTelaoOverlay .rt-sprite');
      sprites.forEach((sp, idx) => {
        if (Math.random() > (idx === 0 ? 0.68 : 0.42)) return;
        const r = sp.getBoundingClientRect();
        if (!r.width) return;
        const rx = r.left - cRect.left;
        const ry = r.top - cRect.top;

        if (theme === 'f1') {
          this._particles.push({
            x: rx + 14,
            y: ry + r.height * 0.62 + (Math.random() - 0.5) * 6,
            vx: -140 - Math.random() * 120,
            vy: (Math.random() - 0.5) * 32,
            r: 1.8 + Math.random() * 2.4,
            life: 0.35 + Math.random() * 0.25,
            maxLife: 0.6,
            color: idx === 0 ? '#fbbf24' : (Math.random() > 0.4 ? '#f97316' : '#94a3b8'),
          });
        } else if (theme === 'run') {
          this._particles.push({
            x: rx + 14,
            y: ry + r.height * 0.86,
            vx: -55 - Math.random() * 45,
            vy: -12 - Math.random() * 22,
            r: 2.5 + Math.random() * 3.2,
            life: 0.45,
            maxLife: 0.45,
            color: 'rgba(241,245,249,0.45)',
          });
        } else if (theme === 'space') {
          this._particles.push({
            x: rx + 18,
            y: ry + r.height * 0.5 + (Math.random() - 0.5) * 7,
            vx: -170 - Math.random() * 110,
            vy: (Math.random() - 0.5) * 26,
            r: 2 + Math.random() * 2.5,
            life: 0.42,
            maxLife: 0.42,
            color: Math.random() > 0.35 ? '#38bdf8' : '#fbbf24',
          });
        } else if (theme === 'boat') {
          this._particles.push({
            x: rx + r.width * 0.78,
            y: ry + r.height * 0.82,
            vx: -65 - Math.random() * 40,
            vy: -8 - Math.random() * 18,
            r: 2 + Math.random() * 2.4,
            life: 0.48,
            maxLife: 0.48,
            color: 'rgba(186,230,253,0.75)',
          });
        }
      });

      for (let i = this._particles.length - 1; i >= 0; i--) {
        const p = this._particles[i];
        p.life -= dt;
        if (p.life <= 0) { this._particles.splice(i, 1); continue; }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }

      for (let i = this._confetti.length - 1; i >= 0; i--) {
        const c = this._confetti[i];
        c.life -= dt;
        if (c.life <= 0) { this._confetti.splice(i, 1); continue; }
        c.vy += 320 * dt;
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.rot += c.vr * dt;
        ctx.save();
        ctx.globalAlpha = Math.min(1, c.life / 0.5);
        ctx.translate(c.x, c.y);
        ctx.rotate(c.rot);
        ctx.fillStyle = c.color;
        ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    },
  };

  /* ==========================================================================
     5 SVGs com Foto / Ícone de Foto Integrado no Bonequinho (Sem Números)
     ========================================================================== */

  function svgF1Car(color, isFirst) {
    return `
      <svg class="rt-sprite rt-sprite--f1" viewBox="0 0 144 54" aria-hidden="true">
        <g class="rt-exhaust-flame" style="transform-origin:24px 30px">
          <polygon points="24,25 1,30 24,35" fill="#f97316"/>
          <polygon points="24,27 11,30 24,33" fill="#fef08a"/>
        </g>
        <ellipse cx="76" cy="46" rx="54" ry="4.5" fill="rgba(0,0,0,0.5)"/>
        <path d="M22 10 L33 10 L30 30 L22 30 Z" fill="#0b1d3a" stroke="${color}" stroke-width="1.8"/>
        <line x1="21" y1="14" x2="34" y2="14" stroke="#ffffff" stroke-width="1.8"/>
        <path d="M28 31 L43 16 L88 16 L118 25 L133 29.5 L133 35 L28 35 Z" fill="${color}"/>
        <path d="M46 18 L86 18 L109 25.5 L46 25.5 Z" fill="rgba(255,255,255,0.28)"/>
        <path d="M48 26 L95 26 L90 33 L46 33 Z" fill="rgba(7,19,39,0.42)"/>
        <ellipse cx="72" cy="17.5" rx="13" ry="5.5" fill="#071327"/>
        <path d="M123 27.5 L140 29.5 L140 36 L122 36 Z" fill="#0b1d3a" stroke="${color}" stroke-width="1.6"/>
        <g class="rt-wheel" style="transform-origin:45px 38px">
          <circle cx="45" cy="38" r="10" fill="#0f172a" stroke="#1e293b" stroke-width="2"/>
          <circle cx="45" cy="38" r="7.2" fill="none" stroke="${isFirst ? '#fbbf24' : '#ef4444'}" stroke-width="1.6" stroke-dasharray="7 4"/>
          <circle cx="45" cy="38" r="3" fill="#94a3b8"/>
        </g>
        <g class="rt-wheel" style="transform-origin:109px 38px">
          <circle cx="109" cy="38" r="9.5" fill="#0f172a" stroke="#1e293b" stroke-width="2"/>
          <circle cx="109" cy="38" r="6.8" fill="none" stroke="${isFirst ? '#fbbf24' : '#ef4444'}" stroke-width="1.6" stroke-dasharray="7 4"/>
          <circle cx="109" cy="38" r="2.8" fill="#94a3b8"/>
        </g>
      </svg>`;
  }

  function svgRunner(color) {
    return `
      <svg class="rt-sprite rt-sprite--run" viewBox="0 0 82 72" aria-hidden="true">
        <ellipse class="rt-runner-shadow" cx="42" cy="65" rx="18" ry="3.8" fill="rgba(0,0,0,0.4)"/>
        <g class="rt-runner-body">
          <g class="rt-limb-a" style="transform-origin:40px 31px">
            <path d="M40 31 L27 37 L22 29" fill="none" stroke="#cbd5e1" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/>
          </g>
          <g class="rt-limb-b" style="transform-origin:38px 46px">
            <path d="M38 46 L26 55 L18 51" fill="none" stroke="#cbd5e1" stroke-width="4.6" stroke-linecap="round" stroke-linejoin="round"/>
            <path d="M18 49 L14 55 L21 56 Z" fill="#ffffff"/>
          </g>
          <rect x="33" y="26" width="14" height="20" rx="5" transform="rotate(8 40 36)" fill="${color}" stroke="#ffffff" stroke-width="1.6"/>
          <g class="rt-limb-a" style="transform-origin:40px 46px">
            <path d="M40 46 L52 53 L57 62" fill="none" stroke="${color}" stroke-width="4.8" stroke-linecap="round" stroke-linejoin="round"/>
            <path d="M55 62 L64 61 L63 64.5 L54 64.5 Z" fill="#ffffff"/>
          </g>
          <g class="rt-limb-b" style="transform-origin:42px 31px">
            <path d="M42 31 L54 36 L60 27" fill="none" stroke="#ffffff" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/>
          </g>
        </g>
      </svg>`;
  }

  function svgRocket(color) {
    return `
      <svg class="rt-sprite rt-sprite--space" viewBox="0 0 132 56" aria-hidden="true">
        <g class="rt-flame" style="transform-origin:36px 28px">
          <path d="M36 18 L2 28 L36 38 Z" fill="#f97316"/>
          <path d="M36 21.5 L14 28 L36 34.5 Z" fill="#fde047"/>
          <path d="M36 24.5 L24 28 L36 31.5 Z" fill="#ffffff"/>
        </g>
        <path d="M40 16 L26 5 L53 16 Z" fill="${color}"/>
        <path d="M40 40 L26 51 L53 40 Z" fill="${color}"/>
        <rect x="33" y="20" width="6" height="16" rx="2" fill="#1e293b" stroke="#94a3b8" stroke-width="1.3"/>
        <path d="M37 17 C37 13.5 84 11.5 114 28 C84 44.5 37 42.5 37 39 Z" fill="#f8fafc" stroke="${color}" stroke-width="2.4"/>
        <path d="M94 19.5 C104 22 110 25 116 28 C110 31 104 34 94 36.5 Z" fill="${color}"/>
      </svg>`;
  }

  function svgClimber(color, isFirst) {
    return `
      <svg class="rt-sprite rt-sprite--climb" viewBox="0 0 72 74" aria-hidden="true">
        <line x1="40" y1="0" x2="40" y2="70" stroke="rgba(226,232,240,0.5)" stroke-width="2.2" stroke-dasharray="4 3"/>
        <g class="rt-climber-bob">
          ${isFirst ? '<line x1="54" y1="7" x2="54" y2="33" stroke="#f8fafc" stroke-width="2.4"/><polygon points="54,7 69,13 54,19" fill="#fbbf24"/>' : ''}
          <rect x="18" y="28" width="11" height="17" rx="4" fill="${color}" stroke="#ffffff" stroke-width="1.4"/>
          <rect x="28" y="28" width="11" height="18" rx="4" fill="${color}" stroke="#ffffff" stroke-width="1.5"/>
          <g class="rt-limb-a" style="transform-origin:36px 29px">
            <path d="M36 29 L42 19 L40 13" fill="none" stroke="#ffffff" stroke-width="3.8" stroke-linecap="round" stroke-linejoin="round"/>
          </g>
          <path d="M29 33 L40 27" fill="none" stroke="#e2e8f0" stroke-width="3.4" stroke-linecap="round"/>
          <g class="rt-limb-b" style="transform-origin:35px 46px">
            <path d="M35 46 L45 53 L43 63" fill="none" stroke="${color}" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round"/>
          </g>
          <path d="M30 46 L23 56 L20 63" fill="none" stroke="#ffffff" stroke-width="3.8" stroke-linecap="round" stroke-linejoin="round"/>
        </g>
      </svg>`;
  }

  function svgBoat(color, isFirst) {
    return `
      <svg class="rt-sprite rt-sprite--boat" viewBox="0 0 118 68" aria-hidden="true">
        <g class="rt-boat-rock" style="transform-origin:58px 50px">
          <line x1="56" y1="6" x2="56" y2="45" stroke="#e2e8f0" stroke-width="2.8" stroke-linecap="round"/>
          <path d="M58 8 Q83 22 94 41 L58 41 Z" fill="${color}"/>
          <path d="M54 12 Q36 26 27 41 L54 41 Z" fill="#ffffff" opacity="0.95"/>
          ${isFirst ? '<polygon points="56,4 71,8 56,12" fill="#fbbf24"/>' : ''}
          <path d="M18 44 L100 44 L88 56 L28 56 Z" fill="#f8fafc" stroke="${color}" stroke-width="2.4"/>
          <line x1="26" y1="50" x2="92" y2="50" stroke="${color}" stroke-width="2.6"/>
        </g>
        <g class="rt-bow-foam">
          <path d="M84 56 Q96 51 105 57" fill="none" stroke="#bae6fd" stroke-width="2.6" stroke-linecap="round"/>
          <circle cx="101" cy="53" r="2.2" fill="#e0f2fe"/>
        </g>
      </svg>`;
  }

  /** Monta o bonequinho/veículo com o avatar de foto real posicionado na cabeça/cabine */
  function renderSpriteWithPhoto(themeId, r, color, isFirst) {
    let svg = '';
    if (themeId === 'f1') svg = svgF1Car(color, isFirst);
    else if (themeId === 'run') svg = svgRunner(color);
    else if (themeId === 'space') svg = svgRocket(color);
    else if (themeId === 'climb') svg = svgClimber(color, isFirst);
    else svg = svgBoat(color, isFirst);

    return `<div class="rt-sprite-wrap rt-sprite-wrap--${themeId}">
      ${svg}
      ${renderAvatarBadge(r, isFirst ? '#fbbf24' : color, `rt-head-avatar rt-head-avatar--${themeId}`)}
    </div>`;
  }

  /* ==========================================================================
     Controlador Principal do Modo Telão (Zero Polling · Sync Reativo por Evento)
     ========================================================================== */
  const RankingTelao = {
    _open: false,
    _cfgOpen: false,
    _theme: 'f1',
    _auto: false,
    _muted: localStorage.getItem('soublu_telao_mute') === '1',
    _voice: localStorage.getItem('soublu_telao_voice') !== '0',
    _autoTimer: null,
    _bannerTimer: null,
    _el: null,
    _prevRanks: new Map(),
    _prevNames: new Map(),
    _simOverrideRows: null,
    _simStep: 0,
    _activeBanner: null,
    _renderedTheme: null,
    _lastSignature: '',
    _bc: null,

    isOpen() {
      return this._open;
    },

    _computeSignature(rows, period, billing) {
      return `${this._theme}|${period}|${billing}|` + rows.slice(0, 8).map((r, i) => {
        const k = vendorKey(r, i);
        return `${k}:${Number(r.total || 0).toFixed(2)}:${r.paidCount || 0}:${r.count || 0}`;
      }).join(';');
    },

    _getData() {
      const d = window.SalesRanking?._lastTelaoData;
      const base = (d && Array.isArray(d.rows))
        ? d
        : {
            rows: [],
            totalSales: 0,
            totalCount: 0,
            totalPaid: 0,
            showSales: true,
            period: window.SalesRanking?._filters?.period || 'month',
            billing: window.SalesRanking?._filters?.billing || 'total',
          };
      if (this._simOverrideRows) {
        return { ...base, rows: this._simOverrideRows };
      }
      return base;
    },

    /** Conecta acompanhamento em tempo real orientado a eventos (zero polling em background!) */
    _wireRealtimeEvents() {
      if (this._eventsWired) return;
      this._eventsWired = true;

      // 1) BroadcastChannel + storage entre abas (ex: proposta salva/paga em outra aba atualiza o Telão na hora)
      try {
        if (typeof BroadcastChannel !== 'undefined') {
          this._bc = new BroadcastChannel('soublu_ranking_live');
          this._bc.onmessage = () => {
            if (this._open) void this._onRealProposalEvent();
          };
        }
      } catch (_) { /* noop */ }

      window.addEventListener('storage', (e) => {
        if (!this._open) return;
        if (e.key === 'soublu_last_proposal_mutation' || (e.key && /proposal/i.test(e.key))) {
          void this._onRealProposalEvent();
        }
      });

      // 2) Intercepta salvamento/edição/exclusão real de propostas no DB sem polling
      const hookDb = () => {
        const db = window.DB;
        if (!db || db.__telaoHooked) return;
        db.__telaoHooked = true;
        ['saveProposal', 'updateProposal', 'createProposal', 'deleteProposal'].forEach((fn) => {
          if (typeof db[fn] !== 'function') return;
          const orig = db[fn];
          db[fn] = async function (...args) {
            const res = await orig.apply(this, args);
            try {
              localStorage.setItem('soublu_last_proposal_mutation', String(Date.now()));
              RankingTelao._bc?.postMessage({ ts: Date.now() });
            } catch (_) { /* noop */ }
            if (RankingTelao._open) {
              void RankingTelao._onRealProposalEvent();
            }
            return res;
          };
        });
      };
      hookDb();
      setTimeout(hookDb, 1500);
    },

    /** Busca silenciosa APENAS quando uma proposta real muda (sem loader e sem piscar a tela) */
    async _onRealProposalEvent() {
      if (!this._open || !window.SalesRanking?._prepareRankingData) return;
      try {
        this._simOverrideRows = null;
        const { rows } = await window.SalesRanking._prepareRankingData({ force: true });
        if (!Array.isArray(rows)) return;
        const cleanRows = rows.filter(r =>
          String(r.user?.id || '') !== 'umt7ab7yqx1yf4'
          && !['desenvolvedor', 'desenvolvimento', 'developer', 'dev', 'ti'].includes(window.SalesRanking._norm(r.user?.role))
        );
        const totalSales = cleanRows.reduce((s, r) => s + (r.total || 0), 0);
        const totalPaid = cleanRows.reduce((s, r) => s + (r.paidCount || 0), 0);
        const totalCount = cleanRows.reduce((s, r) => s + (r.count || 0), 0);
        window.SalesRanking._lastTelaoData = {
          ...(window.SalesRanking._lastTelaoData || {}),
          rows: cleanRows,
          totalSales,
          totalPaid,
          totalCount,
        };
        this.refresh({ checkOvertake: true });
      } catch (_) { /* noop */ }
    },

    _ensureOverlay() {
      this._wireRealtimeEvents();
      if (this._el && document.body.contains(this._el)) return this._el;
      const el = document.createElement('div');
      el.id = 'rankingTelaoOverlay';
      el.className = 'rt-overlay';
      el.setAttribute('role', 'dialog');
      el.setAttribute('aria-modal', 'true');
      el.setAttribute('aria-label', 'Modo Telão — Ranking de Vendas');
      document.body.appendChild(el);
      this._el = el;

      el.addEventListener('click', (e) => {
        if (!this._cfgOpen) return;
        const pop = document.getElementById('rtCfgPopover');
        const btn = document.getElementById('rtCfgBtn');
        if (pop?.contains(e.target) || btn?.contains(e.target)) return;
        this._cfgOpen = false;
        pop?.classList.remove('is-open');
        btn?.classList.remove('is-active');
      });

      if (!this._keyWired) {
        this._keyWired = true;
        document.addEventListener('keydown', (e) => {
          if (!this._open) return;
          if (e.key === 'Escape') {
            if (this._cfgOpen) { this.toggleConfig(); return; }
            this.close();
            return;
          }
          if (e.key >= '1' && e.key <= '5') {
            const t = THEMES[parseInt(e.key, 10) - 1];
            if (t) this.setTheme(t.id);
          } else if (e.key === 'f' || e.key === 'F') {
            this.toggleFullscreen();
          } else if (e.key === 'm' || e.key === 'M') {
            this.toggleMute();
          } else if (e.key === 'u' || e.key === 'U') {
            this.simulateOvertake();
          }
        });
      }
      return el;
    },

    open(initialTheme) {
      if (initialTheme && THEMES.some(t => t.id === initialTheme)) {
        this._theme = initialTheme;
      }
      this._cfgOpen = false;
      this._stopAuto(); // Sempre inicia fixo na cena escolhida, sem ficar trocando sozinho!
      this._simOverrideRows = null;
      this._prevRanks.clear();
      this._prevNames.clear();
      this._activeBanner = null;
      this._renderedTheme = null;
      this._lastSignature = '';

      const el = this._ensureOverlay();
      this._open = true;
      document.documentElement.classList.add('rt-lock-scroll');
      el.classList.add('is-open');
      this.refresh({ checkOvertake: false, forceMount: true });
      TelaoFX.start();

      if (!this._muted) {
        TelaoSound.playSceneStart(this._theme);
      }
    },

    close() {
      this._open = false;
      this._cfgOpen = false;
      this._simOverrideRows = null;
      this._activeBanner = null;
      this._renderedTheme = null;
      this._lastSignature = '';
      TelaoFX.stop();
      this._stopAuto();
      try { window.speechSynthesis?.cancel(); } catch (_) { /* noop */ }
      if (this._bannerTimer) { clearTimeout(this._bannerTimer); this._bannerTimer = null; }
      document.documentElement.classList.remove('rt-lock-scroll');
      if (this._el) this._el.classList.remove('is-open');
      if (document.fullscreenElement) {
        try { document.exitFullscreen(); } catch (_) { /* noop */ }
      }
    },

    toggleConfig(ev) {
      if (ev) ev.stopPropagation();
      this._cfgOpen = !this._cfgOpen;
      document.getElementById('rtCfgPopover')?.classList.toggle('is-open', this._cfgOpen);
      document.getElementById('rtCfgBtn')?.classList.toggle('is-active', this._cfgOpen);
    },

    setTheme(themeId, silent) {
      if (!THEMES.some(t => t.id === themeId) || this._theme === themeId) return;
      this._theme = themeId;
      this.refresh({ checkOvertake: false, forceMount: true });
      if (!silent && !this._muted) {
        TelaoSound.playSceneStart(this._theme);
      }
    },

    _syncConfigButtons() {
      const muteRow = document.getElementById('rtCfgMuteRow');
      if (muteRow) {
        muteRow.classList.toggle('is-on', !this._muted);
        const st = muteRow.querySelector('strong');
        if (st) st.textContent = this._muted ? 'Desligado' : 'Ligado';
      }
      const voiceRow = document.getElementById('rtCfgVoiceRow');
      if (voiceRow) {
        const on = this._voice && !this._muted;
        voiceRow.classList.toggle('is-on', on);
        const st = voiceRow.querySelector('strong');
        if (st) st.textContent = on ? 'Ligado' : 'Desligado';
      }
      const autoRow = document.getElementById('rtCfgAutoRow');
      if (autoRow) {
        autoRow.classList.toggle('is-on', this._auto);
        const st = autoRow.querySelector('strong');
        if (st) st.textContent = this._auto ? 'Ativo' : 'Desligado';
      }
    },

    toggleMute() {
      this._muted = !this._muted;
      try { localStorage.setItem('soublu_telao_mute', this._muted ? '1' : '0'); } catch (_) { /* noop */ }
      if (this._muted) {
        try { window.speechSynthesis?.cancel(); } catch (_) { /* noop */ }
      } else {
        TelaoSound.playSceneStart(this._theme);
      }
      this._syncConfigButtons();
    },

    toggleVoice() {
      this._voice = !this._voice;
      try { localStorage.setItem('soublu_telao_voice', this._voice ? '1' : '0'); } catch (_) { /* noop */ }
      if (!this._voice) {
        try { window.speechSynthesis?.cancel(); } catch (_) { /* noop */ }
      }
      this._syncConfigButtons();
    },

    toggleAuto() {
      this._auto = !this._auto;
      if (this._auto) {
        this._stopAuto();
        this._auto = true;
        this._autoTimer = setInterval(() => {
          if (!this._open) return;
          const idx = THEMES.findIndex(t => t.id === this._theme);
          const next = THEMES[(idx + 1) % THEMES.length];
          this.setTheme(next.id, false);
        }, 20000);
      } else {
        this._stopAuto();
      }
      this._syncConfigButtons();
    },

    _stopAuto() {
      this._auto = false;
      if (this._autoTimer) {
        clearInterval(this._autoTimer);
        this._autoTimer = null;
      }
    },

    simulateOvertake() {
      if (this._muted) {
        this._muted = false;
        try { localStorage.setItem('soublu_telao_mute', '0'); } catch (_) { /* noop */ }
        this._syncConfigButtons();
      }
      this._cfgOpen = false;
      document.getElementById('rtCfgPopover')?.classList.remove('is-open');
      document.getElementById('rtCfgBtn')?.classList.remove('is-active');

      const current = this._getData();
      const srcRows = Array.isArray(current.rows) ? current.rows : [];
      if (srcRows.length < 2) return;

      const cloned = srcRows.map(r => ({
        ...r,
        user: r.user ? { ...r.user } : r.user,
        employee: r.employee ? { ...r.employee } : r.employee,
      }));

      const maxPair = Math.min(4, cloned.length - 1);
      const targetIdx = (this._simStep % maxPair) + 1;
      this._simStep += 1;

      const ahead = cloned[targetIdx - 1];
      const chaser = cloned[targetIdx];
      const aheadVal = Number(ahead.total || 0);
      const boost = aheadVal > 0 ? Math.max(850, Math.round(aheadVal * 0.045)) : 2500;
      chaser.total = aheadVal + boost;
      chaser.paidCount = Math.max(Number(chaser.paidCount || 0), Number(ahead.paidCount || 0)) + 1;
      chaser.count = Math.max(Number(chaser.count || 0), chaser.paidCount);

      cloned.sort((a, b) => (Number(b.total || 0) - Number(a.total || 0)));
      this._simOverrideRows = cloned;
      this.refresh({ checkOvertake: true });
    },

    toggleFullscreen() {
      const el = this._el || document.documentElement;
      if (!document.fullscreenElement) {
        try { el.requestFullscreen?.(); } catch (_) { /* noop */ }
      } else {
        try { document.exitFullscreen?.(); } catch (_) { /* noop */ }
      }
    },

    _capturePositions() {
      const map = new Map();
      if (!this._el) return map;
      this._el.querySelectorAll('[data-rt-vendor]').forEach((node) => {
        const key = node.getAttribute('data-rt-vendor');
        const rect = node.getBoundingClientRect();
        const racer = node.querySelector('.rt-lane__racer');
        const track = node.querySelector('.rt-lane__track');
        let racerPct = null;
        if (racer && track) {
          const tRect = track.getBoundingClientRect();
          const rRect = racer.getBoundingClientRect();
          if (tRect.width > 0) {
            racerPct = ((rRect.left + rRect.width / 2 - tRect.left) / tRect.width) * 100;
          }
        }
        map.set(key, { top: rect.top, left: rect.left, racerPct });
      });
      return map;
    },

    _detectOvertake(topRows, showSales) {
      if (!this._prevRanks.size) return null;
      let best = null;
      topRows.forEach((r, newIdx) => {
        const key = vendorKey(r, newIdx);
        const oldIdx = this._prevRanks.get(key);
        if (oldIdx !== undefined && newIdx < oldIdx) {
          if (!best || newIdx < best.newIdx) {
            let passedName = '';
            let passedKey = '';
            for (const [prevKey, pIdx] of this._prevRanks.entries()) {
              if (pIdx === newIdx && prevKey !== key) {
                passedName = this._prevNames.get(prevKey) || '';
                passedKey = prevKey;
                break;
              }
            }
            const u = getUser(r);
            const metricText = showSales
              ? fmtMoney(r.total)
              : `${r.paidCount || 0} proposta(s) paga(s)`;
            best = {
              key,
              passedKey,
              row: r,
              name: shortName(u.name),
              passedName,
              oldRank: oldIdx + 1,
              newRank: newIdx + 1,
              newIdx,
              isNewLeader: newIdx === 0,
              metricText,
            };
          }
        }
      });
      return best;
    },

    _recordRanks(topRows) {
      this._prevRanks.clear();
      this._prevNames.clear();
      topRows.forEach((r, idx) => {
        const key = vendorKey(r, idx);
        const u = getUser(r);
        this._prevRanks.set(key, idx);
        this._prevNames.set(key, shortName(u.name));
      });
    },

    /** Atualiza posições, textos e ordem das pistas IN-PLACE (sem recriar tela nem canvas!) */
    _updateStageInPlace(topRows, maxVal, showSales, totalSales, periodLabel, activeTheme) {
      const prevRects = this._capturePositions();
      const overtake = topRows.length >= 2 ? this._detectOvertake(topRows, showSales) : null;
      this._recordRanks(topRows);

      const subEl = this._el.querySelector('.rt-hud__sub');
      if (subEl) {
        subEl.textContent = `${activeTheme.label} · ${periodLabel}${showSales ? ` · ${fmtMoney(totalSales)}` : ''}`;
      }

      if (this._theme === 'climb') {
        const stage = this._el.querySelector('.rt-climb-stage');
        if (stage) {
          const count = topRows.length;
          topRows.forEach((r, i) => {
            const key = vendorKey(r, i);
            const escKey = typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(key) : key;
            const node = stage.querySelector(`[data-rt-vendor="${escKey}"]`);
            if (!node) return;
            const val = showSales ? (r.total || 0) : (r.paidCount || r.count || 0);
            const ratio = maxVal > 0 ? Math.max(0.08, Math.min(1, val / maxVal)) : 0.1;
            const leftPct = count === 1 ? 50 : 12 + (i * (76 / Math.max(1, count - 1)));
            const bottomPct = 10 + ratio * 68;
            node.classList.add('no-intro');
            node.classList.toggle('is-leader', i === 0);
            node.style.setProperty('--rt-left', `${leftPct.toFixed(1)}%`);
            node.style.setProperty('--rt-bottom', `${bottomPct.toFixed(1)}%`);
            const st = node.querySelector('.rt-climber-tag strong');
            if (st) st.textContent = showSales ? fmtMoneyCompact(r.total) : `${r.paidCount || 0} pagas`;
            const pctEl = node.querySelector('.rt-climber-pct');
            if (pctEl) pctEl.textContent = `${Math.round(ratio * 100)}%`;
            stage.appendChild(node);
          });
        }
      } else {
        const lanesBox = this._el.querySelector('.rt-lanes');
        if (lanesBox) {
          topRows.forEach((r, i) => {
            const key = vendorKey(r, i);
            const escKey = typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(key) : key;
            const lane = lanesBox.querySelector(`[data-rt-vendor="${escKey}"]`);
            if (!lane) return;
            const val = showSales ? (r.total || 0) : (r.paidCount || r.count || 0);
            const ratio = maxVal > 0 ? Math.max(0.08, Math.min(1, val / maxVal)) : 0.08;
            const trackPct = (8 + ratio * 77).toFixed(1);
            const color = LANE_COLORS[i % LANE_COLORS.length];

            lane.classList.add('no-intro');
            lane.classList.toggle('is-leader', i === 0);
            lane.dataset.rtPct = trackPct;
            lane.style.setProperty('--rt-pos', `${trackPct}%`);
            lane.style.setProperty('--rt-color', color);

            const prog = lane.querySelector('.rt-lane__progress');
            if (prog) prog.style.width = `${trackPct}%`;
            const racer = lane.querySelector('.rt-lane__racer');
            if (racer) racer.style.left = `${trackPct}%`;
            const sm = lane.querySelector('.rt-lane__who small');
            if (sm) sm.textContent = showSales ? fmtMoney(r.total) : `${r.paidCount || 0} pagas · ${r.count || 0} prop.`;
            const chip = lane.querySelector('.rt-racer-chip');
            if (chip) chip.textContent = `${Math.round(ratio * 100)}%`;

            lanesBox.appendChild(lane);
          });
        }
      }

      // Atualiza rodapé Top 3 sem recriar a tela
      const footer = this._el.querySelector('.rt-footer');
      if (footer) {
        footer.innerHTML = this._buildFooterCardsHtml(topRows.slice(0, 3), showSales);
      }

      this._applyFlipAndOvertakeFx(prevRects, overtake);
      if (overtake) {
        this._showBannerInPlace(overtake);
      }
    },

    _showBannerInPlace(b) {
      this._activeBanner = b;
      if (!this._muted) {
        TelaoSound.playOvertake(this._theme, b.isNewLeader, b, this._voice);
      }
      const el = document.getElementById('rtOvertakeBanner');
      if (el) {
        el.className = `rt-overtake-banner is-visible${b.isNewLeader ? ' is-leader-takeover' : ''}`;
        el.innerHTML = `
          ${renderAvatarBadge(b.row, b.isNewLeader ? '#fbbf24' : '#2d6df6', 'rt-avatar--sm')}
          <span class="rt-overtake-banner__tag">${b.isNewLeader ? 'NOVO LÍDER' : 'ULTRAPASSAGEM'}</span>
          <div class="rt-overtake-banner__main">
            <strong>${esc(b.name)}</strong>
            <span>${b.passedName ? `ultrapassou ${esc(b.passedName)}` : 'subiu no ranking'}</span>
          </div>
          <span class="rt-overtake-banner__val">${esc(b.metricText)}</span>`;
      }
      if (this._bannerTimer) clearTimeout(this._bannerTimer);
      this._bannerTimer = setTimeout(() => {
        this._activeBanner = null;
        document.getElementById('rtOvertakeBanner')?.classList.remove('is-visible');
      }, 5400);
    },

    _applyFlipAndOvertakeFx(prevRects, overtake) {
      if (!this._el || !prevRects.size) return;
      this._el.querySelectorAll('[data-rt-vendor]').forEach((node) => {
        const key = node.getAttribute('data-rt-vendor');
        const old = prevRects.get(key);
        if (!old) return;
        const cur = node.getBoundingClientRect();
        const dy = old.top - cur.top;
        const dx = old.left - cur.left;
        if (Math.abs(dy) > 2 || Math.abs(dx) > 2) {
          node.animate(
            [
              { transform: `translate(${dx}px, ${dy}px)` },
              { transform: 'translate(0, 0)' },
            ],
            { duration: 960, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
          );
        }

        const racer = node.querySelector('.rt-lane__racer');
        const targetPct = parseFloat(node.dataset.rtPct || '0');
        if (racer && old.racerPct !== null && Number.isFinite(targetPct) && Math.abs(targetPct - old.racerPct) > 0.4) {
          racer.animate(
            [
              { left: `${old.racerPct.toFixed(1)}%` },
              { left: `${targetPct.toFixed(1)}%` },
            ],
            { duration: 1100, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
          );
        }
      });

      if (overtake) {
        const escKey = typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(overtake.key) : overtake.key;
        const winnerNode = this._el.querySelector(`[data-rt-vendor="${escKey}"]`);
        if (winnerNode) {
          winnerNode.classList.add('is-overtaking');
          setTimeout(() => TelaoFX.burstOvertake(winnerNode, overtake.isNewLeader), 250);
          setTimeout(() => winnerNode.classList.remove('is-overtaking'), 3800);
        } else {
          TelaoFX.burstOvertake(null, overtake.isNewLeader);
        }
      }
    },

    _buildFooterCardsHtml(top3, showSales) {
      return top3.map((r, i) => {
        const u = getUser(r);
        const color = LANE_COLORS[i];
        const conv = r.count ? Math.round(((r.paidCount || 0) / r.count) * 100) : 0;
        return `<div class="rt-foot-card" style="--rt-color:${color};">
          ${renderAvatarBadge(r, color, 'rt-avatar--md')}
          <div class="rt-foot-card__info">
            <strong>${esc(shortName(u.name))}</strong>
            <small>${r.paidCount || 0} pagas · ${conv}% conv.</small>
          </div>
          <div class="rt-foot-card__val">${showSales ? fmtMoney(r.total) : `${r.paidCount || 0} pagas`}</div>
        </div>`;
      }).join('');
    },

    _renderClimbScene(topRows, maxVal, showSales) {
      const count = topRows.length;
      const itemsHtml = topRows.map((r, i) => {
        const u = getUser(r);
        const key = vendorKey(r, i);
        const val = showSales ? (r.total || 0) : (r.paidCount || r.count || 0);
        const ratio = maxVal > 0 ? Math.max(0.08, Math.min(1, val / maxVal)) : 0.1;
        const pct = Math.round(ratio * 100);
        const color = LANE_COLORS[i % LANE_COLORS.length];
        const leftPct = count === 1 ? 50 : 12 + (i * (76 / Math.max(1, count - 1)));
        const bottomPct = 10 + ratio * 68;
        const metricLabel = showSales ? fmtMoneyCompact(r.total) : `${r.paidCount || 0} pagas`;
        return `
          <div class="rt-climber-node${i === 0 ? ' is-leader' : ''}" data-rt-vendor="${esc(key)}" style="--rt-left:${leftPct.toFixed(1)}%;--rt-bottom:${bottomPct.toFixed(1)}%;--rt-delay:${i * 75}ms;--rt-color:${color};">
            <div class="rt-climber-tag">
              ${renderAvatarBadge(r, color, 'rt-avatar--xs')}
              <span class="rt-climber-name">${esc(shortName(u.name))}</span>
              <strong>${esc(metricLabel)}</strong>
            </div>
            <div class="rt-racer-aura">
              ${renderSpriteWithPhoto('climb', r, color, i === 0)}
            </div>
            <span class="rt-climber-pct">${pct}%</span>
          </div>`;
      }).join('');

      return `
        <div class="rt-scene rt-scene--climb">
          <canvas id="rtFxCanvas" class="rt-fx-canvas" aria-hidden="true"></canvas>
          <div class="rt-clouds" aria-hidden="true"><span></span><span></span></div>
          <div class="rt-climb-grid">
            <div class="rt-climb-line" style="bottom:78%"><span>CUME · 100%</span></div>
            <div class="rt-climb-line" style="bottom:55%"><span>75%</span></div>
            <div class="rt-climb-line" style="bottom:32%"><span>50%</span></div>
            <div class="rt-climb-line" style="bottom:10%"><span>BASE</span></div>
          </div>
          <svg class="rt-mountain-bg" viewBox="0 0 1200 420" preserveAspectRatio="none" aria-hidden="true">
            <polygon points="0,420 260,145 520,420" fill="rgba(29,86,194,0.2)"/>
            <polygon points="260,420 620,44 980,420" fill="rgba(29,86,194,0.34)"/>
            <polygon points="560,420 930,115 1200,420" fill="rgba(15,35,70,0.62)"/>
            <polygon points="570,105 620,44 670,105 640,92 620,110 598,93" fill="rgba(255,255,255,0.3)"/>
          </svg>
          <div class="rt-climb-stage">${itemsHtml}</div>
        </div>`;
    },

    _renderTrackScene(themeId, topRows, maxVal, showSales) {
      const lanesHtml = topRows.map((r, i) => {
        const u = getUser(r);
        const key = vendorKey(r, i);
        const val = showSales ? (r.total || 0) : (r.paidCount || r.count || 0);
        const ratio = maxVal > 0 ? Math.max(0.08, Math.min(1, val / maxVal)) : 0.08;
        const trackPct = (8 + ratio * 77).toFixed(1);
        const pctInt = Math.round(ratio * 100);
        const color = LANE_COLORS[i % LANE_COLORS.length];
        const metricLabel = showSales ? fmtMoney(r.total) : `${r.paidCount || 0} pagas · ${r.count || 0} prop.`;
        const surgeDur = (2.2 + (i % 5) * 0.35).toFixed(2);
        return `
          <div class="rt-lane${i === 0 ? ' is-leader' : ''}" data-rt-vendor="${esc(key)}" data-rt-pct="${trackPct}" style="--rt-pos:${trackPct}%;--rt-delay:${i * 65}ms;--rt-color:${color};--rt-surge:${surgeDur}s;">
            <div class="rt-lane__meta">
              ${renderAvatarBadge(r, color, 'rt-avatar--md')}
              <div class="rt-lane__who">
                <strong>${esc(shortName(u.name))}</strong>
                <small>${esc(metricLabel)}</small>
              </div>
            </div>
            <div class="rt-lane__track">
              <div class="rt-lane__progress" style="width:${trackPct}%;"></div>
              <div class="rt-lane__racer">
                <div class="rt-racer-cruise">
                  ${renderSpriteWithPhoto(themeId, r, color, i === 0)}
                  <span class="rt-racer-chip">${pctInt}%</span>
                </div>
              </div>
            </div>
          </div>`;
      }).join('');

      const decor = themeId === 'space'
        ? '<div class="rt-meteor" aria-hidden="true"></div><div class="rt-planet" aria-hidden="true"></div>'
        : themeId === 'boat'
          ? '<div class="rt-buoy" aria-hidden="true"></div>'
          : themeId === 'f1'
            ? '<div class="rt-kerb rt-kerb--top" aria-hidden="true"></div><div class="rt-kerb rt-kerb--bottom" aria-hidden="true"></div><div class="rt-finish-line" aria-hidden="true"></div>'
            : '<div class="rt-finish-line" aria-hidden="true"></div>';

      return `
        <div class="rt-scene rt-scene--${themeId}">
          <canvas id="rtFxCanvas" class="rt-fx-canvas" aria-hidden="true"></canvas>
          ${decor}
          <div class="rt-lanes">${lanesHtml}</div>
        </div>`;
    },

    refresh(opts = {}) {
      if (!this._open || !this._el) return;
      const data = this._getData();
      const rows = Array.isArray(data.rows) ? data.rows : [];
      const topRows = rows.slice(0, 8);
      const showSales = data.showSales !== false;
      const sig = this._computeSignature(topRows, data.period, data.billing);

      // Se nada mudou e não foi pedida remontagem explícita, NÃO toca no DOM (zero piscada!)
      if (!opts.forceMount && sig === this._lastSignature && this._renderedTheme === this._theme) {
        return;
      }

      const maxVal = topRows.reduce((m, r) => Math.max(m, showSales ? (r.total || 0) : (r.paidCount || r.count || 0)), 0);
      const activeTheme = THEMES.find(t => t.id === this._theme) || THEMES[0];
      const periodLabel = PERIOD_LABELS[data.period] || 'Este Mês';

      // Se a mesma cena já está montada e os mesmos vendedores estão na tela, atualiza IN-PLACE!
      const canUpdateInPlace = !opts.forceMount
        && this._renderedTheme === this._theme
        && topRows.length > 0
        && topRows.every((r, i) => {
          const k = vendorKey(r, i);
          const escK = typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(k) : k;
          return !!this._el.querySelector(`[data-rt-vendor="${escK}"]`);
        });

      this._lastSignature = sig;

      if (canUpdateInPlace) {
        this._updateStageInPlace(topRows, maxVal, showSales, data.totalSales, periodLabel, activeTheme);
        return;
      }

      this._renderedTheme = this._theme;
      this._recordRanks(topRows);

      const stageHtml = !topRows.length
        ? '<div class="rt-empty">Nenhum vendedor encontrado no período selecionado.</div>'
        : (this._theme === 'climb'
            ? this._renderClimbScene(topRows, maxVal, showSales)
            : this._renderTrackScene(this._theme, topRows, maxVal, showSales));

      const top3 = topRows.slice(0, 3);
      const podiumFooter = top3.length
        ? `<div class="rt-footer">${this._buildFooterCardsHtml(top3, showSales)}</div>`
        : '';

      this._el.innerHTML = `
        <div class="rt-shell">
          <div class="rt-overtake-banner" id="rtOvertakeBanner" aria-live="polite"></div>

          <header class="rt-hud rt-hud--clean">
            <div class="rt-hud__brand">
              <span class="rt-live-dot" aria-hidden="true"></span>
              <strong>SOU+BLU</strong>
              <span class="rt-hud__sep" aria-hidden="true">·</span>
              <span class="rt-hud__sub">${esc(activeTheme.label)} · ${esc(periodLabel)}${showSales ? ` · ${fmtMoney(data.totalSales)}` : ''}</span>
            </div>

            <div class="rt-hud__actions">
              <div class="rt-cfg-wrap">
                <button type="button" class="rt-icon-circle${this._cfgOpen ? ' is-active' : ''}" id="rtCfgBtn" onclick="RankingTelao.toggleConfig(event)" title="Configurações do Telão" aria-label="Configurações do Telão">
                  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
                </button>

                <div class="rt-cfg-popover${this._cfgOpen ? ' is-open' : ''}" id="rtCfgPopover" role="menu">
                  <div class="rt-cfg-section">
                    <span class="rt-cfg-label">Tema da Animação</span>
                    <div class="rt-cfg-themes">
                      ${THEMES.map(t => `<button type="button" class="rt-cfg-theme-btn${t.id === this._theme ? ' is-active' : ''}" onclick="RankingTelao.setTheme('${t.id}')">${esc(t.label)}</button>`).join('')}
                    </div>
                  </div>

                  <div class="rt-cfg-section">
                    <span class="rt-cfg-label">Áudio e Exibição</span>
                    <div class="rt-cfg-toggles">
                      <button type="button" class="rt-cfg-row${!this._muted ? ' is-on' : ''}" id="rtCfgMuteRow" onclick="RankingTelao.toggleMute()">
                        <span>Som de efeitos</span>
                        <strong>${this._muted ? 'Desligado' : 'Ligado'}</strong>
                      </button>
                      <button type="button" class="rt-cfg-row${this._voice && !this._muted ? ' is-on' : ''}" id="rtCfgVoiceRow" onclick="RankingTelao.toggleVoice()">
                        <span>Locutor por voz</span>
                        <strong>${this._voice && !this._muted ? 'Ligado' : 'Desligado'}</strong>
                      </button>
                      <button type="button" class="rt-cfg-row${this._auto ? ' is-on' : ''}" id="rtCfgAutoRow" onclick="RankingTelao.toggleAuto()">
                        <span>Alternar cenas sozinho</span>
                        <strong>${this._auto ? 'Ativo' : 'Desligado'}</strong>
                      </button>
                      <button type="button" class="rt-cfg-row" onclick="RankingTelao.toggleFullscreen()">
                        <span>Tela cheia</span>
                        <strong>F</strong>
                      </button>
                    </div>
                  </div>

                  <div class="rt-cfg-section">
                    <button type="button" class="rt-cfg-sim-btn" onclick="RankingTelao.simulateOvertake()">
                      <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
                      <span>Simular Ultrapassagem com Som</span>
                    </button>
                  </div>
                </div>
              </div>

              <button type="button" class="rt-icon-circle rt-icon-circle--close" onclick="RankingTelao.close()" title="Fechar Telão (Esc)" aria-label="Fechar Telão">
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
              </button>
            </div>
          </header>

          <main class="rt-main">
            ${stageHtml}
          </main>

          ${podiumFooter}
        </div>`;
    },
  };

  window.RankingTelao = RankingTelao;
})();
