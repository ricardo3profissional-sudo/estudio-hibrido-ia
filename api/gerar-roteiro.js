export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Método não permitido" });
  }

  try {
    const { prompt, link, modo, qtdCenas, userApiKey } = req.body;
    const apiKey = (userApiKey && userApiKey.trim()) || process.env.GEMINI_API_KEY;

    if (!apiKey) {
      return res.status(400).json({
        error: "Chave da API Gemini não configurada. Cole sua chave gratuita no topo da página."
      });
    }

    let contextoLink = "";
    let linkBloqueado = false;

    if (link && link.trim()) {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 3500);
        const pageRes = await fetch(link.trim(), {
          signal: controller.signal,
          headers: {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
          }
        });
        clearTimeout(timeout);

        if (pageRes.ok) {
          const html = await pageRes.text();
          const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
          const descMatch = html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i);
          const titulo = titleMatch ? titleMatch[1].trim() : "";
          const desc = descMatch ? descMatch[1].trim() : "";
          if (titulo || desc) {
            contextoLink = `Dados extraídos do link: Título="${titulo}". Descrição="${desc}".`;
          } else {
            linkBloqueado = true;
          }
        } else {
          linkBloqueado = true;
        }
      } catch {
        linkBloqueado = true;
      }
    }

    const systemPrompt = `Você é um diretor de vídeos curtos verticais (Reels/TikTok/Shorts) estilo híbrido.
Gere um roteiro dividido em exatamente ${qtdCenas || 6} cenas.
Modo escolhido: ${modo || "HIBRIDO"}.
Regras:
- Cada cena deve ter:
  1. "tipo": "MOTION" (infográfico dark/texto animado/ícone) ou "CINEMA" (cena visual realista para foto ou clipe do Colab). Se modo="MOTION", use apenas "MOTION".
  2. "badge": palavra-chave ou número curto de impacto (máx 18 caracteres, ex: "ROAS 4.5x", "PASSO 1", "OFERTA").
  3. "narracao": frase direta e natural em português (entre 10 e 22 palavras) para locução.
  4. "icone": um emoji grande que represente a cena (ex: "🚀", "💰", "📈", "🔥", "🎯", "✅").
  5. "promptVisual": prompt detalhado em inglês para gerar imagem ou vídeo no Google Colab (ex: "cinematic vertical shot, glowing neon chart, dark studio background, 9:16").
Responda APENAS com um JSON válido no formato:
{
  "titulo": "Título do vídeo",
  "cenas": [
    {
      "tipo": "MOTION",
      "badge": "EXEMPLO",
      "narracao": "Texto falado na cena.",
      "icone": "🚀",
      "promptVisual": "Prompt visual in English"
    }
  ]
}`;

    const userMessage = `${contextoLink}\nSolicitação do usuário: ${prompt || "Crie um vídeo envolvente sobre o link informado."}`;

    const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(apiKey)}`;

    const aiRes = await fetch(geminiUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [{ text: `${systemPrompt}\n\n${userMessage}` }]
          }
        ],
        generationConfig: {
          temperature: 0.7,
          responseMimeType: "application/json"
        }
      })
    });

    if (!aiRes.ok) {
      const errText = await aiRes.text();
      return res.status(502).json({ error: `Erro na API Gemini: ${errText}` });
    }

    const aiData = await aiRes.json();
    const rawText = aiData?.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
    const roteiro = JSON.parse(rawText);

    return res.status(200).json({
      roteiro,
      linkBloqueado
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || "Erro interno ao gerar roteiro." });
  }
}
