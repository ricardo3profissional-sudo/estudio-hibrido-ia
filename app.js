const userApiKeyInput = document.getElementById("userApiKey");
const saveKeyBtn = document.getElementById("saveKeyBtn");
const btnGerarRoteiro = document.getElementById("btnGerarRoteiro");
const statusMsg = document.getElementById("statusMsg");
const listaCenasEl = document.getElementById("listaCenas");
const btnPreview = document.getElementById("btnPreview");
const btnExportar = document.getElementById("btnExportar");
const canvas = document.getElementById("videoCanvas");
const ctx = canvas.getContext("2d");

let cenas = [];
let isPlaying = false;

// Carregar chave salva localmente (protege a cota do dono)
const savedKey = localStorage.getItem("USER_GEMINI_API_KEY");
if (savedKey) userApiKeyInput.value = savedKey;

saveKeyBtn.addEventListener("click", () => {
  const val = userApiKeyInput.value.trim();
  if (val) {
    localStorage.setItem("USER_GEMINI_API_KEY", val);
    statusMsg.textContent = "Sua chave Gemini foi salva apenas no seu navegador.";
  } else {
    localStorage.removeItem("USER_GEMINI_API_KEY");
    statusMsg.textContent = "Chave local removida. Usando chave padrão do servidor (se configurada).";
  }
});

btnGerarRoteiro.addEventListener("click", async () => {
  const prompt = document.getElementById("promptPrincipal").value.trim();
  const link = document.getElementById("linkProduto").value.trim();
  const modo = document.getElementById("modoGeracao").value;
  const qtdCenas = Number(document.getElementById("qtdCenas").value);

  if (!prompt && !link) {
    statusMsg.textContent = "Digite um prompt ou cole o link de um produto.";
    return;
  }

  btnGerarRoteiro.disabled = true;
  statusMsg.textContent = "Gerando roteiro e estrutura de cenas com IA...";

  try {
    const res = await fetch("/api/gerar-roteiro", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        prompt,
        link,
        modo,
        qtdCenas,
        userApiKey: userApiKeyInput.value.trim()
      })
    });

    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Falha ao gerar roteiro");

    cenas = (data.roteiro.cenas || []).map((c, idx) => ({
      id: idx,
      tipo: c.tipo || "MOTION",
      badge: c.badge || `CENA ${idx + 1}`,
      narracao: c.narracao || "",
      icone: c.icone || "✨",
      promptVisual: c.promptVisual || "",
      mediaType: null, // "image" ou "video"
      mediaElement: null
    }));

    renderizarListaCenas();
    desenharCena(cenas[0], 0.5);

    btnPreview.disabled = cenas.length === 0;
    btnExportar.disabled = cenas.length === 0;

    if (data.linkBloqueado) {
      statusMsg.textContent =
        "Roteiro criado! A loja bloqueou leitura automática do link — se quiser, cole detalhes do anúncio no prompt e gere novamente.";
    } else {
      statusMsg.textContent = `Roteiro pronto com ${cenas.length} cenas!`;
    }
  } catch (err) {
    statusMsg.textContent = `Erro: ${err.message}`;
  } finally {
    btnGerarRoteiro.disabled = false;
  }
});

function renderizarListaCenas() {
  listaCenasEl.innerHTML = "";

  cenas.forEach((cena, index) => {
    const div = document.createElement("div");
    div.className = "cena-item";

    const badgeClass = cena.tipo === "CINEMA" ? "badge-cinema" : "badge-motion";

    div.innerHTML = `
      <div class="cena-header">
        <strong>Cena ${index + 1}</strong>
        <span class="badge ${badgeClass}">${cena.tipo}</span>
      </div>
      <label>Destaque / Badge</label>
      <input type="text" value="${escapeHtml(cena.badge)}" data-idx="${index}" data-field="badge" />
      <label>Narração / Legenda</label>
      <textarea rows="2" data-idx="${index}" data-field="narracao">${escapeHtml(cena.narracao)}</textarea>
      <div class="prompt-colab">
        <strong>Prompt Colab / Imagem:</strong> ${escapeHtml(cena.promptVisual)}
      </div>
      <div class="media-upload">
        <label>Enviar Foto ou Clipe MP4 do Colab para esta cena:</label>
        <input type="file" accept="image/*,video/mp4,video/webm" data-idx="${index}" />
      </div>
    `;

    div.querySelectorAll("input[type='text'], textarea").forEach((el) => {
      el.addEventListener("input", (e) => {
        const i = Number(e.target.dataset.idx);
        const field = e.target.dataset.field;
        cenas[i][field] = e.target.value;
        if (i === 0) desenharCena(cenas[0], 0.5);
      });
    });

    div.querySelector("input[type='file']").addEventListener("change", (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const url = URL.createObjectURL(file);

      if (file.type.startsWith("video/")) {
        const vid = document.createElement("video");
        vid.src = url;
        vid.muted = true;
        vid.loop = true;
        vid.playsInline = true;
        vid.onloadeddata = () => {
          cena.mediaType = "video";
          cena.mediaElement = vid;
          desenharCena(cena, 0.5);
        };
      } else {
        const img = new Image();
        img.src = url;
        img.onload = () => {
          cena.mediaType = "image";
          cena.mediaElement = img;
          desenharCena(cena, 0.5);
        };
      }
    });

    listaCenasEl.appendChild(div);
  });
}

function desenharCena(cena, progresso = 0.5) {
  if (!cena) return;
  const w = canvas.width;
  const h = canvas.height;

  // Fundo escuro estilo Dark UI
  ctx.fillStyle = "#090d16";
  ctx.fillRect(0, 0, w, h);

  // Grade sutil estilo Motion Graphics
  ctx.strokeStyle = "rgba(56, 189, 248, 0.08)";
  ctx.lineWidth = 1;
  for (let x = 0; x < w; x += 60) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 0; y < h; y += 60) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Se houver foto ou vídeo do Colab anexado, desenha com zoom suave (Ken Burns)
  if (cena.mediaElement) {
    const scale = 1 + progresso * 0.08;
    const dw = w * scale;
    const dh = h * scale;
    const dx = (w - dw) / 2;
    const dy = (h - dh) / 2;
    ctx.save();
    ctx.globalAlpha = 0.88;
    ctx.drawImage(cena.mediaElement, dx, dy, dw, dh);
    ctx.restore();

    // Vinheta escura para leitura perfeita da legenda
    const grad = ctx.createLinearGradient(0, h * 0.45, 0, h);
    grad.addColorStop(0, "rgba(0,0,0,0.15)");
    grad.addColorStop(1, "rgba(0,0,0,0.92)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  } else {
    // Modo Motion puro: círculo luminoso + ícone central animado
    const pulse = 130 + Math.sin(progresso * Math.PI) * 18;
    const glow = ctx.createRadialGradient(w / 2, h * 0.42, 20, w / 2, h * 0.42, pulse * 1.8);
    glow.addColorStop(0, "rgba(250, 204, 21, 0.28)");
    glow.addColorStop(1, "rgba(250, 204, 21, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    ctx.font = "130px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(cena.icone || "✨", w / 2, h * 0.42);
  }

  // Badge superior
  ctx.fillStyle = "#facc15";
  roundRect(ctx, w / 2 - 190, 110, 380, 56, 28);
  ctx.fill();

  ctx.fillStyle = "#090d16";
  ctx.font = "bold 28px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText((cena.badge || "").toUpperCase(), w / 2, 138);

  // Legenda dinâmica na parte inferior
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 40px sans-serif";
  ctx.textAlign = "center";
  quebrarTexto(ctx, cena.narracao, w / 2, h * 0.74, w - 90, 52);

  // Barra de progresso da cena
  ctx.fillStyle = "rgba(255,255,255,0.2)";
  ctx.fillRect(60, h - 55, w - 120, 8);
  ctx.fillStyle = "#facc15";
  ctx.fillRect(60, h - 55, (w - 120) * progresso, 8);
}

function quebrarTexto(context, text, x, y, maxWidth, lineHeight) {
  const words = text.split(" ");
  let line = "";
  let currentY = y;

  for (let n = 0; n < words.length; n++) {
    const testLine = line + words[n] + " ";
    const metrics = context.measureText(testLine);
    if (metrics.width > maxWidth && n > 0) {
      context.strokeStyle = "#000000";
      context.lineWidth = 7;
      context.strokeText(line, x, currentY);
      context.fillText(line, x, currentY);
      line = words[n] + " ";
      currentY += lineHeight;
    } else {
      line = testLine;
    }
  }
  context.strokeStyle = "#000000";
  context.lineWidth = 7;
  context.strokeText(line, x, currentY);
  context.fillText(line, x, currentY);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function falarTexto(texto, rate) {
  return new Promise((resolve) => {
    if (!("speechSynthesis" in window)) {
      setTimeout(resolve, Math.max(2500, texto.length * 65));
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(texto);
    utter.lang = "pt-BR";
    utter.rate = rate;
    utter.onend = () => resolve();
    utter.onerror = () => resolve();
    window.speechSynthesis.speak(utter);
  });
}

async function executarSequencia(gravar = false) {
  if (isPlaying || cenas.length === 0) return;
  isPlaying = true;
  btnPreview.disabled = true;
  btnExportar.disabled = true;

  const rate = Number(document.getElementById("vozVelocidade").value) || 1.1;
  let recorder = null;
  const chunks = [];

  if (gravar) {
    const stream = canvas.captureStream(30);
    const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
      ? "video/webm;codecs=vp9"
      : "video/webm";
    recorder = new MediaRecorder(stream, { mimeType });
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    recorder.start();
    statusMsg.textContent = "Renderizando vídeo... aguarde até o fim da última cena.";
  } else {
    statusMsg.textContent = "Reproduzindo prévia...";
  }

  for (let i = 0; i < cenas.length; i++) {
    const cena = cenas[i];
    if (cena.mediaType === "video" && cena.mediaElement) {
      cena.mediaElement.currentTime = 0;
      cena.mediaElement.play().catch(() => {});
    }

    const duracaoEstimada = Math.max(2600, (cena.narracao.length * 68) / rate);
    const inicio = performance.now();

    let animando = true;
    const loop = (now) => {
      if (!animando) return;
      const p = Math.min(1, (now - inicio) / duracaoEstimada);
      desenharCena(cena, p);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);

    await falarTexto(cena.narracao, rate);
    animando = false;
    desenharCena(cena, 1);

    if (cena.mediaType === "video" && cena.mediaElement) {
      cena.mediaElement.pause();
    }
  }

  if (gravar && recorder) {
    recorder.stop();
    await new Promise((r) => (recorder.onstop = r));
    const blob = new Blob(chunks, { type: "video/webm" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `video-hibrido-${Date.now()}.webm`;
    a.click();
    statusMsg.textContent = "Vídeo baixado com sucesso!";
  } else {
    statusMsg.textContent = "Prévia concluída.";
  }

  isPlaying = false;
  btnPreview.disabled = false;
  btnExportar.disabled = false;
}

btnPreview.addEventListener("click", () => executarSequencia(false));
btnExportar.addEventListener("click", () => executarSequencia(true));
