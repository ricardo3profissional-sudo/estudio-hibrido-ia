const els = {
  apiKey: document.getElementById("apiKeyInput"),
  estilo: document.getElementById("estiloSelect"),
  link: document.getElementById("linkInput"),
  prompt: document.getElementById("promptInput"),
  qtdCenas: document.getElementById("qtdCenasSelect"),
  ritmo: document.getElementById("ritmoSelect"),
  btnGerar: document.getElementById("btnGerarBtn"),
  statusGeracao: document.getElementById("statusGeracao"),
  cenasContainer: document.getElementById("cenasContainer"),
  canvas: document.getElementById("previewCanvas"),
  btnPreview: document.getElementById("btnPreviewBtn"),
  btnExportar: document.getElementById("btnExportarBtn"),
  btnParar: document.getElementById("btnPararBtn"),
  statusRender: document.getElementById("statusRender"),
  vozSelect: document.getElementById("vozSelect"),
  velocidadeRange: document.getElementById("velocidadeRange"),
  velocidadeValor: document.getElementById("velocidadeValor"),
  tomRange: document.getElementById("tomRange"),
  tomValor: document.getElementById("tomValor"),
  audioGeralInput: document.getElementById("audioGeralInput"),
  btnLimparAudioGeral: document.getElementById("btnLimparAudioGeral"),
  statusAudioGeral: document.getElementById("statusAudioGeral"),
  btnBaixarColab: document.getElementById("btnBaixarColabBtn")
};

const ctx = els.canvas ? els.canvas.getContext("2d") : null;

const state = {
  titulo: "Estúdio Híbrido IA",
  cenas: [],
  audioGeralUrl: null,
  audioGeralNome: "",
  rodando: false,
  cancelar: false,
  vozesPt: []
};

const particulas = Array.from({ length: 34 }, (_, i) => ({
  x: (i * 97) % 1080,
  y: (i * 173) % 1920,
  r: 1.5 + (i % 4) * 1.1,
  vx: ((i % 5) - 2) * 0.25,
  vy: -0.35 - (i % 4) * 0.18,
  alpha: 0.12 + (i % 5) * 0.06
}));

function setStatus(el, msg, tipo = "") {
  if (!el) return;
  el.textContent = msg || "";
  el.className = "status-msg" + (tipo ? ` ${tipo}` : "");
}

function carregarVozes() {
  if (!("speechSynthesis" in window) || !els.vozSelect) return;
  const vozes = window.speechSynthesis.getVoices() || [];
  const pt = vozes.filter((v) => /pt[-_]?BR/i.test(v.lang) || /portuguese/i.test(v.lang));
  state.vozesPt = pt.length ? pt : vozes;

  const valorAtual = els.vozSelect.value;
  els.vozSelect.innerHTML = "";

  if (!state.vozesPt.length) {
    const opt = document.createElement("option");
    opt.value = "";
    opt.textContent = "Voz padrão do navegador";
    els.vozSelect.appendChild(opt);
    return;
  }

  state.vozesPt.forEach((voz, idx) => {
    const opt = document.createElement("option");
    opt.value = String(idx);
    opt.textContent = `${voz.name} (${voz.lang})`;
    els.vozSelect.appendChild(opt);
  });

  if (valorAtual) {
    els.vozSelect.value = valorAtual;
  }
}

if ("speechSynthesis" in window) {
  carregarVozes();
  window.speechSynthesis.onvoiceschanged = carregarVozes;
}

if (els.velocidadeRange && els.velocidadeValor) {
  els.velocidadeRange.addEventListener("input", () => {
    els.velocidadeValor.textContent = `${Number(els.velocidadeRange.value).toFixed(2)}x`;
  });
}

if (els.tomRange && els.tomValor) {
  els.tomRange.addEventListener("input", () => {
    els.tomValor.textContent = Number(els.tomRange.value).toFixed(2);
  });
}

if (els.audioGeralInput) {
  els.audioGeralInput.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (state.audioGeralUrl) URL.revokeObjectURL(state.audioGeralUrl);
    state.audioGeralUrl = URL.createObjectURL(file);
    state.audioGeralNome = file.name;
    setStatus(els.statusAudioGeral, `Áudio geral carregado: ${file.name}`, "ok");
  });
}

if (els.btnLimparAudioGeral) {
  els.btnLimparAudioGeral.addEventListener("click", () => {
    if (state.audioGeralUrl) URL.revokeObjectURL(state.audioGeralUrl);
    state.audioGeralUrl = null;
    state.audioGeralNome = "";
    if (els.audioGeralInput) els.audioGeralInput.value = "";
    setStatus(els.statusAudioGeral, "Áudio geral removido. Usando locução por cena.");
  });
}

function normalizarCena(cena, index) {
  return {
    id: cena.id || `${Date.now()}-${index}`,
    tipo: cena.tipo === "CINEMA" ? "CINEMA" : "MOTION",
    badge: (cena.badge || `CENA ${index + 1}`).slice(0, 24),
    narracao: cena.narracao || "",
    icone: cena.icone || "🎬",
    promptVisual: cena.promptVisual || "dark moody vertical scene, cinematic lighting, 9:16",
    mediaUrl: cena.mediaUrl || null,
    mediaType: cena.mediaType || null, // "image" | "video" | null
    mediaNome: cena.mediaNome || "",
    imgEl: cena.imgEl || null,
    vidEl: cena.vidEl || null,
    audioUrl: cena.audioUrl || null,
    audioNome: cena.audioNome || "",
    duracaoSeg: cena.duracaoSeg || 6
  };
}

function renderizarCenas() {
  if (!els.cenasContainer) return;
  els.cenasContainer.innerHTML = "";

  if (!state.cenas.length) {
    els.cenasContainer.innerHTML = `<p class="hint">Gere um roteiro ao lado para editar as cenas, enviar fotos ou encaixar clipes do Google Colab.</p>`;
    return;
  }

  state.cenas.forEach((cena, idx) => {
    const card = document.createElement("div");
    card.className = "cena-card";

    card.innerHTML = `
      <div class="cena-header">
        <strong>Cena ${idx + 1}</strong>
        <select class="cena-tipo">
          <option value="MOTION" ${cena.tipo === "MOTION" ? "selected" : ""}>MOTION</option>
          <option value="CINEMA" ${cena.tipo === "CINEMA" ? "selected" : ""}>CINEMA</option>
        </select>
      </div>
      <label>Badge / Destaque</label>
      <input type="text" class="cena-badge" value="${escapeHtml(cena.badge)}" maxlength="24" />
      <label>Narração</label>
      <textarea class="cena-narracao" rows="3">${escapeHtml(cena.narracao)}</textarea>
      <label>Emoji / Ícone</label>
      <input type="text" class="cena-icone" value="${escapeHtml(cena.icone)}" maxlength="6" />
      <label>Prompt Visual (Inglês para Colab / IA)</label>
      <input type="text" class="cena-prompt" value="${escapeHtml(cena.promptVisual)}" />
      <label>Imagem ou Vídeo da Cena (9:16)</label>
      <input type="file" class="cena-media" accept="image/*,video/*" />
      <small class="hint cena-media-status">${
        cena.mediaNome ? `Mídia ativa: ${escapeHtml(cena.mediaNome)}` : "Sem mídia (usa fundo animado + ícone)"
      }</small>
      <label>Áudio de Voz da Cena (opcional .mp3/.wav/.m4a)</label>
      <input type="file" class="cena-audio" accept="audio/*" />
      <small class="hint cena-audio-status">${
        cena.audioNome ? `Áudio ativo: ${escapeHtml(cena.audioNome)}` : "Sem áudio externo (usa voz do navegador)"
      }</small>
    `;

    card.querySelector(".cena-tipo").addEventListener("change", (e) => {
      cena.tipo = e.target.value;
    });
    card.querySelector(".cena-badge").addEventListener("input", (e) => {
      cena.badge = e.target.value;
    });
    card.querySelector(".cena-narracao").addEventListener("input", (e) => {
      cena.narracao = e.target.value;
    });
    card.querySelector(".cena-icone").addEventListener("input", (e) => {
      cena.icone = e.target.value || "🎬";
    });
    card.querySelector(".cena-prompt").addEventListener("input", (e) => {
      cena.promptVisual = e.target.value;
    });

    card.querySelector(".cena-media").addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (cena.mediaUrl) URL.revokeObjectURL(cena.mediaUrl);
      const url = URL.createObjectURL(file);
      cena.mediaUrl = url;
      cena.mediaNome = file.name;

      if (file.type.startsWith("video/")) {
        cena.mediaType = "video";
        cena.imgEl = null;
        const vid = document.createElement("video");
        vid.src = url;
        vid.muted = true;
        vid.loop = true;
        vid.playsInline = true;
        vid.preload = "auto";
        await vid.play().catch(() => {});
        cena.vidEl = vid;
      } else {
        cena.mediaType = "image";
        cena.vidEl = null;
        const img = new Image();
        img.src = url;
        await img.decode().catch(() => {});
        cena.imgEl = img;
      }
      card.querySelector(".cena-media-status").textContent = `Mídia ativa: ${file.name}`;
    });

    card.querySelector(".cena-audio").addEventListener("change", (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (cena.audioUrl) URL.revokeObjectURL(cena.audioUrl);
      cena.audioUrl = URL.createObjectURL(file);
      cena.audioNome = file.name;
      card.querySelector(".cena-audio-status").textContent = `Áudio ativo: ${file.name}`;
    });

    els.cenasContainer.appendChild(card);
  });
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

async function gerarRoteiro() {
  if (!els.prompt?.value.trim() && !els.link?.value.trim()) {
    setStatus(els.statusGeracao, "Digite um prompt ou cole um link antes de gerar.", "erro");
    return;
  }

  setStatus(els.statusGeracao, "Gerando roteiro com a Gemini IA...", "");
  if (els.btnGerar) els.btnGerar.disabled = true;

  try {
    const resp = await fetch("/api/gerar-roteiro", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        prompt: els.prompt?.value || "",
        link: els.link?.value || "",
        modo: els.estilo?.value || "HIBRIDO",
        qtdCenas: Number(els.qtdCenas?.value || 6),
        ritmo: els.ritmo?.value || "",
        userApiKey: els.apiKey?.value || ""
      })
    });

    const data = await resp.json();
    if (!resp.ok || data.error) {
      throw new Error(data.error || "Falha ao gerar roteiro.");
    }

    const brutoCenas = Array.isArray(data.roteiro?.cenas) ? data.roteiro.cenas : [];
    state.titulo = data.roteiro?.titulo || "Estúdio Híbrido IA";
    state.cenas = brutoCenas.map((c, i) => normalizarCena(c, i));

    renderizarCenas();
    setStatus(
      els.statusGeracao,
      `Roteiro pronto com ${state.cenas.length} cenas! Agora você pode anexar imagens/vídeos ou clicar em Visualizar Prévia.`,
      "ok"
    );
  } catch (err) {
    setStatus(els.statusGeracao, `Erro: ${err.message}`, "erro");
  } finally {
    if (els.btnGerar) els.btnGerar.disabled = false;
  }
}

function quebrarLinhas(contexto, texto, maxWidth) {
  const palavras = String(texto || "").split(/\s+/).filter(Boolean);
  const linhas = [];
  let atual = "";

  for (const palavra of palavras) {
    const teste = atual ? `${atual} ${palavra}` : palavra;
    if (contexto.measureText(teste).width <= maxWidth) {
      atual = teste;
    } else {
      if (atual) linhas.push(atual);
      atual = palavra;
    }
  }
  if (atual) linhas.push(atual);
  return linhas;
}

function cenaTemTensao(cena) {
  const texto = `${cena.badge} ${cena.narracao}`.toUpperCase();
  return /SOMBR|ALERT|PERIG|LOBO|MEDO|TENS|ARMADIL|ATAQU|ESCUR|CORTE|FARSA|SANG/.test(texto);
}

function desenharFrameCena(cena, progressoCena, progressoTotal, tempoMs) {
  if (!ctx || !els.canvas) return;
  const w = els.canvas.width;
  const h = els.canvas.height;
  const tensao = cenaTemTensao(cena);
  const shakeX = tensao ? Math.sin(tempoMs * 0.045) * 5 : 0;
  const shakeY = tensao ? Math.cos(tempoMs * 0.055) * 4 : 0;

  ctx.save();
  ctx.translate(shakeX, shakeY);

  // Fundo base
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  if (cena.tipo === "CINEMA") {
    grad.addColorStop(0, "#090b10");
    grad.addColorStop(0.5, "#121622");
    grad.addColorStop(1, "#07080c");
  } else {
    grad.addColorStop(0, "#0b0e17");
    grad.addColorStop(0.5, "#151926");
    grad.addColorStop(1, "#090b11");
  }
  ctx.fillStyle = grad;
  ctx.fillRect(-15, -15, w + 30, h + 30);

  // Mídia anexada (imagem ou vídeo) com movimento Ken Burns
  let usouMidia = false;
  if (cena.mediaType === "image" && cena.imgEl && cena.imgEl.complete) {
    const scale = 1.04 + progressoCena * 0.1;
    const panX = Math.sin(progressoCena * Math.PI) * 28;
    const panY = -progressoCena * 24;
    const iw = cena.imgEl.naturalWidth || w;
    const ih = cena.imgEl.naturalHeight || h;
    const ratio = Math.max(w / iw, h / ih) * scale;
    const dw = iw * ratio;
    const dh = ih * ratio;
    const dx = (w - dw) / 2 + panX;
    const dy = (h - dh) / 2 + panY;
    ctx.drawImage(cena.imgEl, dx, dy, dw, dh);
    usouMidia = true;
  } else if (cena.mediaType === "video" && cena.vidEl && cena.vidEl.readyState >= 2) {
    const scale = 1.02 + Math.sin(progressoCena * Math.PI) * 0.04;
    const vw = cena.vidEl.videoWidth || w;
    const vh = cena.vidEl.videoHeight || h;
    const ratio = Math.max(w / vw, h / vh) * scale;
    const dw = vw * ratio;
    const dh = vh * ratio;
    ctx.drawImage(cena.vidEl, (w - dw) / 2, (h - dh) / 2, dw, dh);
    usouMidia = true;
  }

  // Vinheta escura para leitura e clima sombrio
  const vinheta = ctx.createRadialGradient(w / 2, h * 0.45, w * 0.15, w / 2, h * 0.5, w * 0.85);
  vinheta.addColorStop(0, usouMidia ? "rgba(0,0,0,0.18)" : "rgba(255,255,255,0.03)");
  vinheta.addColorStop(1, usouMidia ? "rgba(0,0,0,0.78)" : "rgba(0,0,0,0.72)");
  ctx.fillStyle = vinheta;
  ctx.fillRect(0, 0, w, h);

  // Partículas animadas subindo/flutuando
  for (const p of particulas) {
    p.x += p.vx;
    p.y += p.vy;
    if (p.y < -20) p.y = h + 20;
    if (p.x < -20) p.x = w + 20;
    if (p.x > w + 20) p.x = -20;

    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fillStyle = tensao
      ? `rgba(239, 68, 68, ${p.alpha})`
      : `rgba(250, 204, 21, ${p.alpha})`;
    ctx.fill();
  }

  // Ícone animado quando não há mídia
  if (!usouMidia) {
    const pulse = 1 + Math.sin(tempoMs * 0.005) * 0.09;
    const floatY = Math.cos(tempoMs * 0.003) * 14;
    ctx.save();
    ctx.translate(w / 2, h * 0.36 + floatY);
    ctx.scale(pulse, pulse);
    ctx.font = "170px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(cena.icone || "🎬", 0, 0);
    ctx.restore();
  }

  // Badge superior animado
  const badgeSlide = Math.min(1, progressoCena * 5);
  const badgeY = 170 - (1 - badgeSlide) * 40;
  ctx.font = "bold 36px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const textoBadge = String(cena.badge || "").toUpperCase();
  const badgeWidth = Math.min(w - 120, Math.max(220, ctx.measureText(textoBadge).width + 64));
  const badgeX = (w - badgeWidth) / 2;

  ctx.fillStyle = tensao ? "rgba(185, 28, 28, 0.9)" : "rgba(234, 179, 8, 0.92)";
  ctx.beginPath();
  ctx.roundRect(badgeX, badgeY - 34, badgeWidth, 68, 18);
  ctx.fill();

  ctx.fillStyle = tensao ? "#ffffff" : "#090b10";
  ctx.fillText(textoBadge, w / 2, badgeY);

  // Legenda inferior com destaque progressivo
  ctx.fillStyle = "rgba(5, 7, 12, 0.78)";
  ctx.beginPath();
  ctx.roundRect(64, h - 540, w - 128, 340, 28);
  ctx.fill();

  ctx.font = "600 44px sans-serif";
  ctx.fillStyle = "#f8fafc";
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  const linhas = quebrarLinhas(ctx, cena.narracao, w - 190).slice(0, 5);
  const linhaAltura = 58;
  const totalLinhasVisiveis = Math.max(1, Math.ceil(linhas.length * Math.min(1, 0.35 + progressoCena * 0.85)));

  linhas.slice(0, totalLinhasVisiveis).forEach((linha, idxLinha) => {
    ctx.fillText(linha, w / 2, h - 495 + idxLinha * linhaAltura);
  });

  // Barra de progresso inferior
  const barraY = h - 90;
  ctx.fillStyle = "rgba(255, 255, 255, 0.16)";
  ctx.fillRect(64, barraY, w - 128, 14);
  ctx.fillStyle = tensao ? "#ef4444" : "#facc15";
  ctx.fillRect(64, barraY, (w - 128) * Math.min(1, Math.max(0, progressoTotal)), 14);

  ctx.restore();
}

function falarNarracao(texto) {
  return new Promise((resolve) => {
    if (!("speechSynthesis" in window) || !texto?.trim()) {
      resolve();
      return;
    }

    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(texto);
    const idxVoz = Number(els.vozSelect?.value);
    if (!Number.isNaN(idxVoz) && state.vozesPt[idxVoz]) {
      utter.voice = state.vozesPt[idxVoz];
      utter.lang = state.vozesPt[idxVoz].lang;
    } else {
      utter.lang = "pt-BR";
    }
    utter.rate = Number(els.velocidadeRange?.value || 1.02);
    utter.pitch = Number(els.tomRange?.value || 0.92);

    let finalizado = false;
    const concluir = () => {
      if (!finalizado) {
        finalizado = true;
        resolve();
      }
    };

    utter.onend = concluir;
    utter.onerror = concluir;

    // Fallback de segurança caso o navegador trave o evento onend
    const estimativaMs = Math.max(2500, texto.split(/\s+/).length * 360);
    const timerSeguranca = setTimeout(concluir, estimativaMs + 2500);

    const originalEnd = utter.onend;
    utter.onend = () => {
      clearTimeout(timerSeguranca);
      originalEnd();
    };

    window.speechSynthesis.speak(utter);
  });
}

function tocarAudioArquivo(url) {
  return new Promise((resolve) => {
    if (!url) {
      resolve(false);
      return;
    }
    const audio = new Audio(url);
    let terminado = false;
    const fim = (ok) => {
      if (!terminado) {
        terminado = true;
        resolve(ok);
      }
    };
    audio.onended = () => fim(true);
    audio.onerror = () => fim(false);
    audio.play().then(() => {}).catch(() => fim(false));
  });
}

async function reproduzirSequencia({ exportar = false } = {}) {
  if (!state.cenas.length) {
    setStatus(els.statusRender, "Gere um roteiro primeiro antes de visualizar ou exportar.", "erro");
    return;
  }
  if (!ctx || !els.canvas) return;

  state.rodando = true;
  state.cancelar = false;
  if (els.btnPreview) els.btnPreview.disabled = true;
  if (els.btnExportar) els.btnExportar.disabled = true;
  if (els.btnParar) els.btnParar.disabled = false;

  let recorder = null;
  const chunks = [];

  if (exportar && typeof MediaRecorder !== "undefined" && els.canvas.captureStream) {
    try {
      const stream = els.canvas.captureStream(30);
      const mimeTypes = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"];
      const mimeType = mimeTypes.find((m) => MediaRecorder.isTypeSupported(m)) || "";
      recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };
      recorder.start();
      setStatus(els.statusRender, "Gravando vídeo vertical (9:16)...", "");
    } catch {
      recorder = null;
    }
  } else {
    setStatus(els.statusRender, "Reproduzindo prévia animada...", "");
  }

  let audioGeralEl = null;
  if (state.audioGeralUrl) {
    audioGeralEl = new Audio(state.audioGeralUrl);
    audioGeralEl.play().catch(() => {});
  }

  const totalCenas = state.cenas.length;

  for (let i = 0; i < totalCenas; i++) {
    if (state.cancelar) break;
    const cena = state.cenas[i];
    if (cena.vidEl) {
      cena.vidEl.currentTime = 0;
      cena.vidEl.play().catch(() => {});
    }

    const palavras = String(cena.narracao || "").trim().split(/\s+/).filter(Boolean).length;
    const duracaoCenaMs = Math.max(3200, Math.min(9500, palavras * 340 + 1200));
    const inicioCena = performance.now();

    let promessaAudio = Promise.resolve();
    if (!audioGeralEl) {
      if (cena.audioUrl) {
        promessaAudio = tocarAudioArquivo(cena.audioUrl).then((tocou) => {
          if (!tocou && !exportar) return falarNarracao(cena.narracao);
        });
      } else if (!exportar) {
        promessaAudio = falarNarracao(cena.narracao);
      }
    }

    await new Promise((resolve) => {
      function loop(agora) {
        if (state.cancelar) {
          resolve();
          return;
        }
        const decorrido = agora - inicioCena;
        const progCena = Math.min(1, decorrido / duracaoCenaMs);
        const progTotal = (i + progCena) / totalCenas;
        desenharFrameCena(cena, progCena, progTotal, agora);

        if (decorrido < duracaoCenaMs) {
          requestAnimationFrame(loop);
        } else {
          resolve();
        }
      }
      requestAnimationFrame(loop);
    });

    await promessaAudio;
  }

  if (audioGeralEl) {
    audioGeralEl.pause();
  }
  if ("speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }

  if (recorder && recorder.state !== "inactive") {
    await new Promise((resolve) => {
      recorder.onstop = resolve;
      recorder.stop();
    });

    if (!state.cancelar && chunks.length) {
      const blob = new Blob(chunks, { type: "video/webm" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${(state.titulo || "video-hibrido").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.webm`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      setStatus(els.statusRender, "Vídeo exportado com sucesso!", "ok");
    } else {
      setStatus(els.statusRender, "Exportação interrompida.", "erro");
    }
  } else if (!state.cancelar) {
    setStatus(els.statusRender, "Prévia concluída.", "ok");
  } else {
    setStatus(els.statusRender, "Reprodução parada.", "");
  }

  state.rodando = false;
  if (els.btnPreview) els.btnPreview.disabled = false;
  if (els.btnExportar) els.btnExportar.disabled = false;
  if (els.btnParar) els.btnParar.disabled = true;
}

if (els.btnGerar) {
  els.btnGerar.addEventListener("click", gerarRoteiro);
}

if (els.btnPreview) {
  els.btnPreview.addEventListener("click", () => {
    if (!state.rodando) reproduzirSequencia({ exportar: false });
  });
}

if (els.btnExportar) {
  els.btnExportar.addEventListener("click", () => {
    if (!state.rodando) reproduzirSequencia({ exportar: true });
  });
}

if (els.btnParar) {
  els.btnParar.addEventListener("click", () => {
    state.cancelar = true;
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  });
}

// Desenho inicial na tela
desenharFrameCena(
  normalizarCena(
    {
      tipo: "MOTION",
      badge: "ESTÚDIO HÍBRIDO IA",
      narracao: "Gere um roteiro ou anexe cenas visuais para criar seu vídeo vertical.",
      icone: "🎬"
    },
    0
  ),
  0.3,
  0.1,
  0
);
