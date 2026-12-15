/* ===================================================================
   DDI-KG — Logique de parcours des 3000 interactions
   =================================================================== */

let _intPage = 1;
let _intTotalPages = 1;
let _intSearchTimeout = null;
let _intSeverity = "all";
let _intSearch = "";

function onIntSearch() {
  clearTimeout(_intSearchTimeout);
  _intSearchTimeout = setTimeout(() => {
    _intPage = 1;
    _intSearch = document.getElementById("int-search").value.trim().toLowerCase();
    loadInteractions();
  }, 300);
}

function onIntFilter() {
  _intSeverity = document.getElementById("int-severity").value;
  _intPage = 1;
  loadInteractions();
}

function resetFilters() {
  document.getElementById("int-search").value = "";
  document.getElementById("int-severity").value = "all";
  _intSearch = "";
  _intSeverity = "all";
  _intPage = 1;
  loadInteractions();
}

async function loadInteractions() {
  const tbody = document.getElementById("int-tbody");
  const info = document.getElementById("int-info");
  tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:24px;">Chargement…</td></tr>';
  info.textContent = "Chargement…";

  const params = new URLSearchParams({
    page: _intPage,
    severity: _intSeverity,
    q: _intSearch
  });

  try {
    const resp = await fetch("/api/predict/interactions?" + params.toString());
    const data = await resp.json();
    if (!data.success) {
      tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:var(--rouge);">Erreur de chargement</td></tr>';
      return;
    }
    _intTotalPages = data.total_pages || 1;
    document.getElementById("page-info").textContent = `Page ${data.page} / ${data.total_pages || 1}`;
    info.textContent = `${data.total} interaction(s) trouvée(s) sur ${data.total_interactions || data.total} au total`;

    if (data.interactions.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:24px;">Aucune interaction trouvée.</td></tr>';
      return;
    }

    const startIdx = (data.page - 1) * data.per_page;
    tbody.innerHTML = data.interactions.map((e, i) => {
      const sev = e.severity || "Inconnue";
      const desc = e.description || "—";
      const descShort = desc.length > 100 ? desc.substring(0, 100) + "…" : desc;
      return `
        <tr>
          <td style="color:var(--muted);">${startIdx + i + 1}</td>
          <td>
            <div style="font-weight:500;color:var(--fg);">${e.source_name || e.source}</div>
            <div style="font-size:10px;color:var(--muted);">${e.source}</div>
          </td>
          <td>
            <div style="font-weight:500;color:var(--fg);">${e.target_name || e.target}</div>
            <div style="font-size:10px;color:var(--muted);">${e.target}</div>
          </td>
          <td><span class="badge-sev sev-${sev.toLowerCase()}">${sev}</span></td>
          <td style="font-size:11px;color:var(--fg-soft);max-width:400px;">${descShort}</td>
          <td style="text-align:right;">
            <button class="btn btn-xs btn-orange" onclick="testThisPair('${e.source}','${e.target}')">🧪 Tester</button>
          </td>
        </tr>
      `;
    }).join("");

    // Activer/désactiver les boutons de pagination
    document.getElementById("prev-btn").disabled = (data.page <= 1);
    document.getElementById("next-btn").disabled = (data.page >= data.total_pages);
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:var(--rouge);">Erreur : ${err.message}</td></tr>`;
  }
}

function testThisPair(drugA, drugB) {
  // Rediriger vers la page predict avec les deux médicaments pré-remplis
  window.location.href = `/predict?drug_a=${drugA}&drug_b=${drugB}`;
}

function prevPage() {
  if (_intPage > 1) {
    _intPage--;
    loadInteractions();
  }
}

function nextPage() {
  if (_intPage < _intTotalPages) {
    _intPage++;
    loadInteractions();
  }
}

document.addEventListener("DOMContentLoaded", loadInteractions);

function exportInteractions(format) {
  const params = new URLSearchParams({
    severity: _intSeverity,
    q: _intSearch
  });
  const url = `/api/predict/interactions/export/${format}?` + params.toString();
  const a = document.createElement("a");
  a.href = url;
  a.download = `interactions.${format}`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
