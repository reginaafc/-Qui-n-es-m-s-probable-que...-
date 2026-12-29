import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getDatabase,
  ref,
  set,
  get,
  update,
  remove,
  onValue,
  onDisconnect
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
import { firebaseConfig, ROOM_ID } from "./firebase-config.js";

// ===================== DATOS FIJOS =====================
const PLAYERS = ["Mari", "Rafa", "Jime", "Lalo", "Chucho", "Moni", "Regina", "César", "Laura", "Fa"];

const QUESTIONS = [
  "¿Quién tiene más probabilidades de sobrevivir hasta el final de una película de terror?",
  "¿Quién es más probable de cometer fraude en un cargo público?",
  "¿Quién es más probable de llorar viendo una película de Pixar o Disney?",
  "¿Quién es más probable de esconderse en su casa para no ver a nadie?",
  "¿Quién es más probable de caerse estando sobrio?",
  "¿Quién es más probable de comprar algo absurdamente caro solo porque \"estaba en descuento\"?",
  "¿Quién es más probable de sobrevivir en una isla desierta?",
  "¿Quién es más probable de adoptar 5 perros o gatos sin pedir permiso?",
  "¿Quién es más probable de llegar 2 horas tarde a un evento y decir \"ya voy saliendo\"?",
  "¿Quién es más probable de creerle a una noticia falsa de WhatsApp y reenviarla?",
  "¿Quién es más probable de contar el mismo chiste o anécdota en todas las cenas familiares?",
  "¿Quién es más probable de hacerse amigo del perro de la fiesta y no hablar con nadie más?",
  "¿Quién es más probable de irse sin despedirse de la fiesta (aplicar la bomba de humo)?",
  "¿Quién es más probable que sea un espía?",
  "¿Quién es más probable que se tire un pedo en un ascensor lleno?",
  "¿Quién es más probable que provoque un incendio mientras cocina?",
  "¿Quién es más probable que crea en teorías de conspiración?",
  "¿Quién es más probable que se reporte enfermo por tener cruda?"
];

const ROUND_SECONDS = 20;

// ===================== SONIDOS (WEB AUDIO API) =====================
let audioCtx = null;
let isMuted = false;

function ensureAudio() {
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
  }
  if (audioCtx && audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
}

function playTone(freq, duration = 0.12, type = "sine", volume = 0.14, delay = 0) {
  if (isMuted) return;
  ensureAudio();
  if (!audioCtx) return;

  const now = audioCtx.currentTime + delay;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

function sfxTick(urgent = false) {
  playTone(urgent ? 880 : 620, 0.07, "triangle", 0.12);
}

function sfxCloseVote() {
  playTone(440, 0.16, "sawtooth", 0.08, 0);
  playTone(330, 0.28, "sawtooth", 0.08, 0.12);
}

function sfxFanfare() {
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((n, i) => {
    playTone(n, i === notes.length - 1 ? 0.55 : 0.16, "triangle", 0.14, i * 0.11);
  });
}

// ===================== CONFETI (CANVAS) =====================
const confettiCanvas = document.getElementById("confetti-canvas");
const confettiCtx = confettiCanvas.getContext("2d");
let confettiParticles = [];
let confettiAnimId = null;

function resizeCanvas() {
  confettiCanvas.width = window.innerWidth;
  confettiCanvas.height = window.innerHeight;
}
window.addEventListener("resize", resizeCanvas);
resizeCanvas();

function launchConfetti(durationMs = 3500) {
  const colors = ["#f5c542", "#ffd97d", "#fffaf0", "#f7e7ce", "#e8a838"];
  const count = 110;
  for (let i = 0; i < count; i++) {
    confettiParticles.push({
      x: Math.random() * confettiCanvas.width,
      y: -20 - Math.random() * 140,
      w: 6 + Math.random() * 8,
      h: 4 + Math.random() * 6,
      vx: (Math.random() - 0.5) * 4.5,
      vy: 2.5 + Math.random() * 4.5,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.2,
      color: colors[Math.floor(Math.random() * colors.length)],
      life: durationMs
    });
  }
  if (!confettiAnimId) {
    let last = performance.now();
    const step = (now) => {
      const dt = now - last;
      last = now;
      confettiCtx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
      confettiParticles = confettiParticles.filter((p) => {
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vrot;
        p.life -= dt;
        confettiCtx.save();
        confettiCtx.translate(p.x, p.y);
        confettiCtx.rotate(p.rot);
        confettiCtx.globalAlpha = Math.max(0, Math.min(1, p.life / 800));
        confettiCtx.fillStyle = p.color;
        confettiCtx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        confettiCtx.restore();
        return p.life > 0 && p.y < confettiCanvas.height + 40;
      });
      if (confettiParticles.length > 0) {
        confettiAnimId = requestAnimationFrame(step);
      } else {
        confettiAnimId = null;
        confettiCtx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
      }
    };
    confettiAnimId = requestAnimationFrame(step);
  }
}

// ===================== UTILIDADES =====================
function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function showOnly(ids, activeId) {
  ids.forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.classList.toggle("hidden", id !== activeId);
  });
}

function computeRoundResults(votesObj = {}) {
  const counts = {};
  Object.values(votesObj).forEach((target) => {
    if (PLAYERS.includes(target)) {
      counts[target] = (counts[target] || 0) + 1;
    }
  });
  const totalVotes = Object.values(counts).reduce((a, b) => a + b, 0);
  const ranked = Object.entries(counts)
    .map(([name, votes]) => ({
      name,
      votes,
      pct: totalVotes > 0 ? Math.round((votes / totalVotes) * 100) : 0
    }))
    .sort((a, b) => b.votes - a.votes || a.name.localeCompare(b.name, "es"));

  const maxVotes = ranked.length > 0 ? ranked[0].votes : 0;
  const winners = maxVotes > 0 ? ranked.filter((r) => r.votes === maxVotes).map((r) => r.name) : [];
  return { ranked, winners, totalVotes, maxVotes };
}

// ===================== FIREBASE INIT =====================
const isConfigured =
  firebaseConfig.apiKey &&
  !firebaseConfig.apiKey.includes("TU_API_KEY") &&
  firebaseConfig.databaseURL &&
  !firebaseConfig.databaseURL.includes("TU_PROYECTO");

if (!isConfigured) {
  document.getElementById("config-warning").classList.remove("hidden");
}

const app = initializeApp(firebaseConfig);
const db = getDatabase(app);
const roomRef = ref(db, `rooms/${ROOM_ID}`);
const playersRef = ref(db, `rooms/${ROOM_ID}/players`);
const votesRef = ref(db, `rooms/${ROOM_ID}/votes`);
const stateRef = ref(db, `rooms/${ROOM_ID}/state`);
const scoresRef = ref(db, `rooms/${ROOM_ID}/scores`);

// ===================== ROUTING =====================
const params = new URLSearchParams(window.location.search);
const role = params.get("role");

if (role === "host") {
  document.getElementById("view-host").classList.remove("hidden");
  initHost();
} else if (role === "player") {
  document.getElementById("view-player").classList.remove("hidden");
  initPlayer();
} else {
  document.getElementById("view-landing").classList.remove("hidden");
}

// ===================== VISTA HOST =====================
function initHost() {
  const hostSections = ["host-lobby", "host-question", "host-results", "host-final"];
  const joinUrl = `${window.location.origin}${window.location.pathname}?role=player`;
  document.getElementById("join-url").textContent = joinUrl;
  document.getElementById("qr-image").src =
    `https://api.qrserver.com/v1/create-qr-code/?size=240x240&margin=6&data=${encodeURIComponent(joinUrl)}`;

  let roomData = null;
  let timerInterval = null;
  let lastBeepSec = null;
  let isRevealing = false;

  // Botón silenciar
  const btnMute = document.getElementById("btn-mute");
  btnMute.addEventListener("click", () => {
    isMuted = !isMuted;
    btnMute.textContent = isMuted ? "🔇" : "🔊";
    if (!isMuted) ensureAudio();
  });

  // Botón reiniciar
  const resetRoom = async () => {
    const ok = confirm("¿Reiniciar la sala completa y borrar los puntajes?");
    if (!ok) return;
    stopTimer();
    await set(roomRef, {
      state: {
        phase: "lobby",
        roundIndex: 0,
        order: [],
        questionText: "",
        endsAt: 0,
        winners: [],
        ranked: []
      },
      players: null,
      votes: null,
      scores: null
    });
  };
  document.getElementById("btn-reset").addEventListener("click", resetRoom);
  document.getElementById("btn-final-restart").addEventListener("click", resetRoom);

  // Botón iniciar juego
  document.getElementById("btn-start-game").addEventListener("click", async () => {
    ensureAudio();
    const shouldShuffle = document.getElementById("chk-shuffle").checked;
    const order = shouldShuffle
      ? shuffleArray(QUESTIONS.map((_, i) => i))
      : QUESTIONS.map((_, i) => i);
    const initialScores = {};
    PLAYERS.forEach((p) => (initialScores[p] = 0));

    await update(roomRef, {
      scores: initialScores,
      votes: null,
      state: {
        phase: "question",
        roundIndex: 0,
        order,
        questionText: QUESTIONS[order[0]],
        endsAt: Date.now() + ROUND_SECONDS * 1000,
        winners: [],
        ranked: []
      }
    });
  });

  // Botón avanzar / saltar
  const btnSkip = document.getElementById("btn-skip");
  btnSkip.addEventListener("click", async () => {
    if (!roomData || !roomData.state) return;
    const phase = roomData.state.phase;
    if (phase === "question") {
      await revealResults();
    } else if (phase === "results") {
      await goNextRound();
    }
  });

  document.getElementById("btn-next-round").addEventListener("click", () => {
    ensureAudio();
    goNextRound();
  });

  function stopTimer() {
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
    lastBeepSec = null;
  }

  function startTimer(endsAt) {
    stopTimer();
    const bar = document.getElementById("host-timer-bar");
    const num = document.getElementById("host-timer-num");

    const tick = () => {
      const remainingMs = Math.max(0, endsAt - Date.now());
      const sec = Math.ceil(remainingMs / 1000);
      const pct = (remainingMs / (ROUND_SECONDS * 1000)) * 100;

      bar.style.width = `${pct}%`;
      num.textContent = sec;

      const urgent = sec <= 5 && sec > 0;
      bar.classList.toggle("urgent", urgent);
      num.classList.toggle("urgent", urgent);

      if (urgent && sec !== lastBeepSec) {
        lastBeepSec = sec;
        sfxTick(true);
      }

      if (remainingMs <= 0) {
        stopTimer();
        revealResults();
      }
    };

    tick();
    timerInterval = setInterval(tick, 120);
  }

  async function revealResults() {
    if (isRevealing || !roomData || !roomData.state || roomData.state.phase !== "question") return;
    isRevealing = true;
    stopTimer();

    try {
      const votesSnap = await get(votesRef);
      const votesObj = votesSnap.val() || {};
      const { ranked, winners, totalVotes } = computeRoundResults(votesObj);

      // Sumar +1 gomita a todos los ganadores (maneja empates)
      const currentScores = roomData.scores ? { ...roomData.scores } : {};
      winners.forEach((w) => {
        currentScores[w] = (currentScores[w] || 0) + 1;
      });

      sfxCloseVote();
      setTimeout(() => {
        sfxFanfare();
        if (winners.length > 0) launchConfetti(3200);
      }, 280);

      await update(roomRef, {
        scores: currentScores,
        state: {
          ...roomData.state,
          phase: "results",
          endsAt: 0,
          winners,
          ranked,
          totalVotes
        }
      });
    } finally {
      isRevealing = false;
    }
  }

  async function goNextRound() {
    if (!roomData || !roomData.state) return;
    const { roundIndex, order } = roomData.state;
    const nextIdx = roundIndex + 1;

    if (nextIdx >= order.length) {
      launchConfetti(4800);
      sfxFanfare();
      await update(stateRef, {
        phase: "final",
        endsAt: 0
      });
      return;
    }

    await update(roomRef, {
      votes: null,
      state: {
        phase: "question",
        roundIndex: nextIdx,
        order,
        questionText: QUESTIONS[order[nextIdx]],
        endsAt: Date.now() + ROUND_SECONDS * 1000,
        winners: [],
        ranked: []
      }
    });
  }

  // Renderizado reactivo del Host
  onValue(roomRef, (snap) => {
    roomData = snap.val() || {};
    const state = roomData.state || { phase: "lobby", roundIndex: 0, order: [] };
    const connectedPlayers = Object.keys(roomData.players || {}).filter((n) => PLAYERS.includes(n));
    const votesObj = roomData.votes || {};
    const roundLabel = document.getElementById("host-round-indicator");

    if (state.phase === "lobby") {
      stopTimer();
      showOnly(hostSections, "host-lobby");
      roundLabel.textContent = "Lobby";
      btnSkip.classList.add("hidden");

      const grid = document.getElementById("lobby-players-grid");
      grid.innerHTML = "";
      PLAYERS.forEach((name) => {
        const div = document.createElement("div");
        div.className = `lobby-chip ${connectedPlayers.includes(name) ? "connected" : ""}`;
        div.textContent = name;
        grid.appendChild(div);
      });

      document.getElementById("lobby-count").textContent = `${connectedPlayers.length} / ${PLAYERS.length}`;
      document.getElementById("btn-start-game").disabled = connectedPlayers.length === 0;
    }

    if (state.phase === "question") {
      showOnly(hostSections, "host-question");
      btnSkip.classList.remove("hidden");

      const numRound = state.roundIndex + 1;
      const totalRounds = state.order?.length || QUESTIONS.length;
      roundLabel.textContent = `Ronda ${numRound} / ${totalRounds}`;
      document.getElementById("host-question-kicker").textContent = `Ronda ${numRound} de ${totalRounds}`;
      document.getElementById("host-question-text").textContent = state.questionText;

      const votedList = Object.keys(votesObj);
      document.getElementById("host-votes-count").textContent = `${votedList.length} / ${connectedPlayers.length}`;

      const pillsWrap = document.getElementById("host-voted-pills");
      pillsWrap.innerHTML = "";
      connectedPlayers.forEach((name) => {
        const pill = document.createElement("span");
        pill.className = `voted-pill ${votesObj[name] ? "done" : ""}`;
        pill.textContent = votesObj[name] ? `✓ ${name}` : name;
        pillsWrap.appendChild(pill);
      });

      if (!timerInterval && state.endsAt) {
        startTimer(state.endsAt);
      }

      // Cerrar ronda automáticamente si todos los conectados ya votaron
      if (connectedPlayers.length > 0 && votedList.length >= connectedPlayers.length) {
        revealResults();
      }
    }

    if (state.phase === "results") {
      stopTimer();
      showOnly(hostSections, "host-results");
      btnSkip.classList.remove("hidden");

      const numRound = state.roundIndex + 1;
      const totalRounds = state.order?.length || QUESTIONS.length;
      roundLabel.textContent = `Resultados · ${numRound}/${totalRounds}`;
      document.getElementById("host-results-question").textContent = state.questionText;

      const winners = state.winners || [];
      const ranked = state.ranked || [];
      const banner = document.getElementById("winner-banner");
      if (winners.length > 0) {
        banner.textContent = `¡${winners.join(", ")} te toca gomita de vodka!`;
      } else {
        banner.textContent = "¡Nadie votó en esta ronda!";
      }

      const podium = document.getElementById("podium-container");
      podium.innerHTML = "";
      const top3 = ranked.slice(0, 3);
      top3.forEach((entry, idx) => {
        const place = idx + 1;
        const slot = document.createElement("div");
        slot.className = `podium-slot place-${place}`;

        const nameEl = document.createElement("div");
        nameEl.className = "podium-name";
        nameEl.textContent = entry.name;

        const votesEl = document.createElement("div");
        votesEl.className = "podium-votes";
        votesEl.textContent = `${entry.votes} voto${entry.votes === 1 ? "" : "s"} (${entry.pct}%)`;

        const barEl = document.createElement("div");
        barEl.className = "podium-bar";
        barEl.textContent = place === 1 ? "🥇" : place === 2 ? "🥈" : "🥉";

        slot.append(nameEl, votesEl, barEl);
        podium.appendChild(slot);
      });

      const nextBtn = document.getElementById("btn-next-round");
      nextBtn.textContent = numRound >= totalRounds ? "Ver Ranking Final 🏆" : "Siguiente Ronda →";
    }

    if (state.phase === "final") {
      stopTimer();
      showOnly(hostSections, "host-final");
      roundLabel.textContent = "Final";
      btnSkip.classList.add("hidden");

      const scoresObj = roomData.scores || {};
      const sorted = PLAYERS.map((name) => ({ name, score: scoresObj[name] || 0 }))
        .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name, "es"));

      const container = document.getElementById("final-ranking");
      container.innerHTML = "";
      sorted.forEach((item, idx) => {
        const row = document.createElement("div");
        row.className = `rank-row ${idx < 3 && item.score > 0 ? "top-rank" : ""}`;

        const left = document.createElement("div");
        left.className = "rank-left";

        const pos = document.createElement("span");
        pos.className = "rank-pos";
        pos.textContent = idx === 0 && item.score > 0 ? "👑" : `${idx + 1}`;

        const name = document.createElement("span");
        name.textContent = item.name;

        const score = document.createElement("span");
        score.className = "rank-score";
        score.textContent = `${item.score} 🍸`;

        left.append(pos, name);
        row.append(left, score);
        container.appendChild(row);
      });
    }
  });
}

// ===================== VISTA JUGADOR =====================
function initPlayer() {
  const playerSections = [
    "player-select",
    "player-lobby",
    "player-vote",
    "player-voted",
    "player-result",
    "player-final"
  ];

  let myName = sessionStorage.getItem("nye_player_name") || null;
  let roomData = null;
  let timerInterval = null;

  const badge = document.getElementById("player-identity-badge");

  function setIdentity(name) {
    myName = name;
    if (name) {
      sessionStorage.setItem("nye_player_name", name);
      badge.textContent = name;
      badge.classList.remove("hidden");
    } else {
      sessionStorage.removeItem("nye_player_name");
      badge.classList.add("hidden");
    }
  }

  async function claimName(name) {
    const playerRef = ref(db, `rooms/${ROOM_ID}/players/${name}`);
    await set(playerRef, { joinedAt: Date.now() });
    onDisconnect(playerRef).remove();
    setIdentity(name);
    renderPlayerView();
  }

  async function releaseName(name) {
    const playerRef = ref(db, `rooms/${ROOM_ID}/players/${name}`);
    await remove(playerRef);
    if (myName === name) setIdentity(null);
  }

  document.getElementById("btn-change-name").addEventListener("click", async () => {
    if (myName) await releaseName(myName);
    renderPlayerView();
  });

  function stopPlayerTimer() {
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
  }

  function startPlayerTimer(endsAt) {
    stopPlayerTimer();
    const badgeTimer = document.getElementById("player-timer-badge");
    const tick = () => {
      const sec = Math.ceil(Math.max(0, endsAt - Date.now()) / 1000);
      badgeTimer.textContent = `${sec}s`;
      badgeTimer.classList.toggle("urgent", sec <= 5 && sec > 0);
      if (sec <= 0) stopPlayerTimer();
    };
    tick();
    timerInterval = setInterval(tick, 200);
  }

  function renderNameSelection(takenMap) {
    const grid = document.getElementById("player-name-grid");
    grid.innerHTML = "";

    PLAYERS.forEach((name) => {
      const isTaken = Boolean(takenMap && takenMap[name]);
      const card = document.createElement("div");
      card.className = `name-card ${isTaken ? "taken" : ""}`;

      if (!isTaken) {
        card.textContent = name;
        card.addEventListener("click", () => claimName(name));
      } else {
        const label = document.createElement("span");
        label.textContent = name;
        const unlock = document.createElement("button");
        unlock.className = "unlock-btn";
        unlock.title = `Liberar ${name}`;
        unlock.textContent = "🔓";
        unlock.addEventListener("click", async (e) => {
          e.stopPropagation();
          if (confirm(`¿Liberar el nombre "${name}"?`)) {
            await releaseName(name);
          }
        });
        card.append(label, unlock);
      }

      grid.appendChild(card);
    });
  }

  function renderPlayerView() {
    if (!roomData) return;
    const state = roomData.state || { phase: "lobby", roundIndex: 0, order: [] };
    const playersMap = roomData.players || {};
    const votesMap = roomData.votes || {};

    // Verificar si el nombre guardado sigue siendo válido
    if (myName && !playersMap[myName]) {
      setIdentity(null);
    }

    if (!myName) {
      stopPlayerTimer();
      showOnly(playerSections, "player-select");
      renderNameSelection(playersMap);
      return;
    }

    badge.textContent = myName;
    badge.classList.remove("hidden");

    if (state.phase === "lobby") {
      stopPlayerTimer();
      showOnly(playerSections, "player-lobby");
      document.getElementById("player-welcome-name").textContent = `¡Hola, ${myName}!`;
    }

    if (state.phase === "question") {
      const myVote = votesMap[myName];
      if (myVote) {
        stopPlayerTimer();
        showOnly(playerSections, "player-voted");
        document.getElementById("player-voted-target").textContent = myVote;
        return;
      }

      showOnly(playerSections, "player-vote");
      const numRound = state.roundIndex + 1;
      const totalRounds = state.order?.length || QUESTIONS.length;
      document.getElementById("player-round-label").textContent = `Ronda ${numRound} / ${totalRounds}`;
      document.getElementById("player-question-text").textContent = state.questionText;

      const voteGrid = document.getElementById("player-vote-grid");
      voteGrid.innerHTML = "";
      PLAYERS.forEach((target) => {
        const btn = document.createElement("button");
        btn.className = "vote-btn";
        btn.textContent = target === myName ? `${target} (Yo)` : target;
        btn.addEventListener("click", async () => {
          await set(ref(db, `rooms/${ROOM_ID}/votes/${myName}`), target);
        });
        voteGrid.appendChild(btn);
      });

      if (state.endsAt) startPlayerTimer(state.endsAt);
    }

    if (state.phase === "results") {
      stopPlayerTimer();
      showOnly(playerSections, "player-result");
      const winners = state.winners || [];
      const iWon = winners.includes(myName);
      const card = document.getElementById("player-result-card");
      card.classList.toggle("winner-glow", iWon);

      document.getElementById("player-result-emoji").textContent = iWon ? "🍸" : "👀";
      document.getElementById("player-result-title").textContent = iWon
        ? "¡Te toca gomita de vodka!"
        : "Te salvaste esta ronda";
      document.getElementById("player-result-desc").textContent =
        winners.length > 0
          ? `Más votado(s): ${winners.join(", ")}`
          : "No hubo votos en esta ronda.";
    }

    if (state.phase === "final") {
      stopPlayerTimer();
      showOnly(playerSections, "player-final");
      const myScore = (roomData.scores && roomData.scores[myName]) || 0;
      document.getElementById("player-final-summary").textContent =
        `${myName}, te tomaste ${myScore} gomita${myScore === 1 ? "" : "s"} de vodka en total.`;
    }
  }

  // Si ya había un nombre en sesión, re-registrar presencia
  if (myName) {
    claimName(myName).catch(() => setIdentity(null));
  }

  onValue(roomRef, (snap) => {
    roomData = snap.val() || {};
    renderPlayerView();
  });
}
