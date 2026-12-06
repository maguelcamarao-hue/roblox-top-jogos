/* Busca o ranking "Top Playing Now" do Roblox e regrava dados.js.
   Rodado pelo GitHub Actions a cada 6 horas e também localmente:
     node scripts/atualizar.js
   Sem dependências: usa o fetch nativo do Node 18+. */

const fs = require("fs");
const path = require("path");

const OUT = path.join(__dirname, "..", "dados.js");
const HEADERS = { "user-agent": "Mozilla/5.0", accept: "application/json" };

function cleanName(n) {
  return String(n || "")
    .replace(/[^\x20-\x7E\xC0-\xFF]/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim()
    .replace(/^\s*\[[^\]]*\]\s*/, "")
    .trim();
}

async function main() {
  const sid = globalThis.crypto?.randomUUID?.() || String(Date.now());
  const url = `https://apis.roblox.com/explore-api/v1/get-sorts?sessionId=${sid}&device=computer&country=BR`;

  const res = await fetch(url, { headers: HEADERS });
  if (!res.ok) throw new Error("Roblox respondeu " + res.status);
  const data = await res.json();

  const sorts = Array.isArray(data.sorts) ? data.sorts : [];
  const sort = sorts.find(s => s.sortDisplayName === "Top Playing Now")
    || sorts.find(s => Array.isArray(s.games) && s.games.length);
  if (!sort) throw new Error("lista Top Playing Now não encontrada");

  const raw = (sort.games || []).slice(0, 30);

  const icons = {};
  try {
    const ids = raw.map(g => g.universeId).join(",");
    const ir = await fetch(
      `https://thumbnails.roblox.com/v1/games/icons?universeIds=${ids}&size=150x150&format=Png&isCircular=false`,
      { headers: HEADERS }
    );
    if (ir.ok) {
      const ij = await ir.json();
      for (const d of (ij.data || [])) {
        if (d.state === "Completed" && d.imageUrl) icons[d.targetId] = d.imageUrl;
      }
    }
  } catch (_) { /* segue sem fotos */ }

  const games = raw.map(g => ({
    name: cleanName(g.name),
    players: Number(g.playerCount || 0),
    universeId: g.universeId,
    placeId: g.rootPlaceId,
    genre: g.genreL1 || "Outros",
    up: Number(g.totalUpVotes || 0),
    dn: Number(g.totalDownVotes || 0),
    icon: icons[g.universeId] || ""
  }));

  const obj = { updated: new Date().toISOString(), games };
  const js = "/* Gerado automaticamente por scripts/atualizar.js - nao edite a mao */\n" +
             "window.ROBLOX_DATA = " + JSON.stringify(obj, null, 2) + ";\n";

  if (fs.existsSync(OUT) && fs.readFileSync(OUT, "utf8") === js) {
    console.log("dados.js sem mudancas (" + games.length + " jogos)");
    return;
  }
  fs.writeFileSync(OUT, js, "utf8");
  console.log("dados.js atualizado: " + games.length + " jogos, " + games.filter(g => g.icon).length + " fotos");
}

main().catch(err => { console.error("ERRO: " + err.message); process.exit(1); });
