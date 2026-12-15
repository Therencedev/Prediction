/* ===================================================================
   DDI-KG — Logique de prédiction d'interactions
   =================================================================== */

async function updateIntSuggestions(which) {
  const input = document.getElementById('drug-' + which);
  const q = input.value.toLowerCase().trim();
  const suggDiv = document.getElementById('sugg-' + which);
  if (!q) {
    suggDiv.style.display = 'none';
    return;
  }
  try {
    const resp = await fetch('/api/search/drugs?q=' + encodeURIComponent(q));
    const data = await resp.json();
    const matches = data.results || [];
    if (matches.length === 0) {
      suggDiv.style.display = 'none';
      return;
    }
    suggDiv.style.display = 'block';
    suggDiv.innerHTML = matches.map((d, i) => `
      <div class="suggestion-item" data-drug-id="${d.drug_id}" style="${i === 0 ? 'background:var(--orange-bg);' : ''}">
        <div>
          <div style="font-size:13px;font-weight:500;">${d.name}</div>
          <div style="font-size:11px;color:var(--muted);">${d.class}</div>
        </div>
        <div style="font-family:ui-monospace,monospace;font-size:11px;padding:2px 8px;background:#f1f5f9;border-radius:4px;">${d.drug_id}</div>
      </div>
    `).join('');
    suggDiv.querySelectorAll('[data-drug-id]').forEach(el => {
      el.addEventListener('click', () => {
        input.value = el.getAttribute('data-drug-id');
        suggDiv.style.display = 'none';
      });
    });
  } catch (e) {
    suggDiv.style.display = 'none';
  }
}

async function pickRandomPair() {
  try {
    const resp = await fetch('/api/predict/random-pair');
    const data = await resp.json();
    if (data.success) {
      document.getElementById('drug-a').value = data.drug_a;
      document.getElementById('drug-b').value = data.drug_b;
      document.getElementById('int-result').innerHTML = '';
      document.getElementById('int-error').style.display = 'none';
      // Afficher un message indiquant qu'on tire d'une interaction réelle
      if (data.has_interaction) {
        const infoDiv = document.getElementById('int-result');
        infoDiv.innerHTML = `
          <div class="alert alert-info" style="margin-bottom:12px;">
            <strong>🎲 Tirage aléatoire</strong> — paire tirée parmi les
            <strong>${data.total_interactions.toLocaleString('fr-FR')}</strong> interactions documentées.
            Sévérité : <span class="badge-sev sev-${(data.severity || 'Inconnue').toLowerCase()}">${data.severity || 'Inconnue'}</span>
            Cliquez sur « Tester l'interaction » pour voir le détail.
          </div>
        `;
      }
    }
  } catch (e) {}
}

function clearIntInputs() {
  document.getElementById('drug-a').value = '';
  document.getElementById('drug-b').value = '';
  document.getElementById('int-result').innerHTML = '';
  document.getElementById('int-error').style.display = 'none';
}

async function testInteraction() {
  const a = document.getElementById('drug-a').value.trim().toUpperCase();
  const b = document.getElementById('drug-b').value.trim().toUpperCase();
  const errDiv = document.getElementById('int-error');
  const resultDiv = document.getElementById('int-result');
  errDiv.style.display = 'none';
  resultDiv.innerHTML = '';

  if (!a || !b) {
    errDiv.textContent = 'Sélectionnez deux médicaments.';
    errDiv.style.display = 'block';
    return;
  }
  if (a === b) {
    errDiv.textContent = 'Les deux médicaments doivent être différents.';
    errDiv.style.display = 'block';
    return;
  }

  resultDiv.innerHTML = '<p style="color:var(--muted);">Analyse en cours…</p>';

  try {
    const resp = await fetch('/api/predict/interaction', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ drug_a: a, drug_b: b })
    });
    const data = await resp.json();
    if (!data.success) {
      errDiv.textContent = data.error;
      errDiv.style.display = 'block';
      resultDiv.innerHTML = '';
      return;
    }
    resultDiv.innerHTML = renderInteractionResult(data);
  } catch (e) {
    errDiv.textContent = 'Erreur réseau : ' + e.message;
    errDiv.style.display = 'block';
    resultDiv.innerHTML = '';
  }
}

function renderInteractionResult(data) {
  const { drug_a, drug_b, known_interaction, gnn_prediction, verdict, verdict_label, verdict_color, verdict_icon, same_class } = data;
  let html = `<div class="verdict-box verdict-${verdict_color}">
    <span class="verdict-icon">${verdict_icon}</span>
    <div>
      <div class="verdict-label ${verdict_color}">${verdict_label}</div>
      <div style="font-size:12px;color:var(--fg-soft);margin-top:4px;">
        Entre <strong>${drug_a.name}</strong> (${drug_a.drug_id}) et <strong>${drug_b.name}</strong> (${drug_b.drug_id})
      </div>
    </div>
  </div>`;

  html += '<div class="grid grid-2" style="margin-bottom:16px;">';
  html += `<div style="border:1px solid var(--border);border-radius:6px;padding:12px;background:white;">
    <div style="font-size:11px;font-weight:600;margin-bottom:4px;">Médicament A</div>
    <div style="font-size:14px;font-weight:500;">${drug_a.name}</div>
    <div style="font-size:11px;color:var(--muted);margin-top:4px;">
      <span class="badge font-mono">${drug_a.drug_id}</span> Classe : ${drug_a.class}
    </div>
  </div>`;
  html += `<div style="border:1px solid var(--border);border-radius:6px;padding:12px;background:white;">
    <div style="font-size:11px;font-weight:600;margin-bottom:4px;">Médicament B</div>
    <div style="font-size:14px;font-weight:500;">${drug_b.name}</div>
    <div style="font-size:11px;color:var(--muted);margin-top:4px;">
      <span class="badge font-mono">${drug_b.drug_id}</span> Classe : ${drug_b.class}
    </div>
  </div>`;
  html += '</div>';

  html += '<div class="grid grid-2">';
  // Graphe de connaissances
  html += '<div style="border:1px solid var(--border);border-radius:6px;padding:12px;">';
  html += '<div style="font-size:12px;font-weight:600;margin-bottom:8px;">📦 Graphe de connaissances</div>';
  if (known_interaction) {
    const sev = known_interaction.severity || 'Inconnue';
    html += `<span class="badge-sev sev-${sev.toLowerCase()}">Sévérité : ${sev}</span>`;
    if (known_interaction.description) {
      const fr = translateInteraction(known_interaction.description);
      html += `<p style="font-size:11px;color:var(--fg-soft);margin-top:8px;">${fr}</p>`;
      html += `<p style="font-size:10px;color:var(--muted);margin-top:4px;font-style:italic;">Source : ${known_interaction.description}</p>`;
    }
  } else {
    html += '<p style="font-size:11px;color:var(--muted);">Aucune interaction documentée.</p>';
  }
  html += '</div>';

  // Prédiction GNN
  html += '<div style="border:1px solid var(--border);border-radius:6px;padding:12px;">';
  html += '<div style="font-size:12px;font-weight:600;margin-bottom:8px;">🧠 Prédiction GNN</div>';
  if (gnn_prediction) {
    const pct = (gnn_prediction.probability * 100).toFixed(1);
    html += `<div style="display:flex;align-items:center;gap:8px;">
      <div class="progress" style="flex:1;height:8px;">
        <div class="progress-bar" style="width:${pct}%;"></div>
      </div>
      <span style="font-size:12px;font-weight:700;">${pct}%</span>
    </div>`;
  } else {
    html += '<p style="font-size:11px;color:var(--muted);">Paire non évaluée par le GNN.</p>';
  }
  html += '</div></div>';

  if (same_class) {
    html += `<div class="alert alert-info" style="margin-top:12px;">
      <strong>💡 Insight :</strong> ces deux médicaments sont de la même classe (${drug_a.class}).
    </div>`;
  }

  // Bouton d'export du reçu médical
  const dataJson = encodeURIComponent(JSON.stringify(data));
  html += `
    <div style="margin-top:16px;padding-top:16px;border-top:1px solid var(--border);display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
      <button class="btn btn-primary" onclick="generateReceipt(decodeAndParse(this));"
              data-payload="${dataJson}"
              style="display:inline-flex;align-items:center;gap:7px;">
        <svg style="width:16px;height:16px;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/>
        </svg>
        Exporter le reçu médical
      </button>
      <span style="font-size:11px;color:var(--muted);">Format imprimable — PDF via le navigateur</span>
    </div>`;

  return html;
}

/** Récupère le payload JSON encodé sur le bouton cliqué. */
function decodeAndParse(btn) {
  return JSON.parse(decodeURIComponent(btn.getAttribute('data-payload')));
}

/** Détermine l'impact clinique à partir du verdict et de la description. */
function buildClinicalImpact(verdict, known) {
  const impacts = {
    confirmed: {
      level: 'ÉLEVÉ — Interaction confirmée dans le graphe de connaissances',
      color: '#dc2626',
      bg: '#fef2f2',
      border: '#fca5a5',
      risks: [],
      recommendation: "Association contre-indiquée ou à surveiller très étroitement. Consulter impérativement un médecin ou pharmacien avant toute co-administration."
    },
    probable: {
      level: 'MODÉRÉ — Interaction probable (prédiction GNN)',
      color: '#ea580c',
      bg: '#fff7ed',
      border: '#fed7aa',
      risks: [],
      recommendation: "Association déconseillée sans avis médical. Une surveillance clinique et biologique est recommandée."
    },
    none: {
      level: 'FAIBLE — Aucune interaction probable (GNN peu confiant)',
      color: '#16a34a',
      bg: '#f0fdf4',
      border: '#bbf7d0',
      risks: [],
      recommendation: "Pas d'interaction connue à ce jour. Continuer à surveiller l'apparition de tout effet inhabituel."
    },
    unknown: {
      level: 'INCONNU — Données insuffisantes',
      color: '#64748b',
      bg: '#f8fafc',
      border: '#e2e8f0',
      risks: [],
      recommendation: "Données insuffisantes pour conclure. Consulter un professionnel de santé."
    }
  };

  const info = impacts[verdict] || impacts.unknown;

  // Extraire les risques spécifiques depuis la description
  if (known && known.description) {
    const d = known.description.toLowerCase();
    if (d.includes('bleeding') || d.includes('hemorrhage') || d.includes('anticoagulant')) {
      info.risks.push('⛔ Risque hémorragique accru (saignements internes ou externes)');
    }
    if (d.includes('arrhythmia') || d.includes('qtc') || d.includes('cardiac')) {
      info.risks.push('🫀 Risque d\'arythmie cardiaque ou de troubles du rythme');
    }
    if (d.includes('hyperkalemia') || d.includes('potassium')) {
      info.risks.push('⚡ Risque d\'hyperkaliémie (taux élevé de potassium)');
    }
    if (d.includes('renal failure') || d.includes('kidney')) {
      info.risks.push('🫘 Risque d\'insuffisance rénale');
    }
    if (d.includes('hypertension')) {
      info.risks.push('📈 Risque d\'hypertension artérielle');
    }
    if (d.includes('hypotension')) {
      info.risks.push('📉 Risque d\'hypotension artérielle');
    }
    if (d.includes('serotonin syndrome')) {
      info.risks.push('🧠 Risque de syndrome sérotoninergique');
    }
    if (d.includes('serum level') && d.includes('higher')) {
      info.risks.push('💊 Concentration sérique augmentée → risque de surdosage');
    }
    if (d.includes('serum level') && d.includes('lower')) {
      info.risks.push('📉 Concentration sérique réduite → risque de sous-dosage ou perte d\'efficacité');
    }
    if (d.includes('efficacy') && d.includes('decreased')) {
      info.risks.push('❌ Réduction de l\'efficacité thérapeutique');
    }
    if (d.includes('efficacy') && d.includes('increased')) {
      info.risks.push('✅ Potentialisation de l\'effet thérapeutique (surveiller le surdosage)');
    }
    if (info.risks.length === 0) {
      info.risks.push('⚠️ Effets indésirables potentiels — voir la description ci-dessus');
    }
  } else {
    info.risks.push('ℹ️ Aucune donnée documentée sur les effets secondaires pour cette paire');
  }

  return info;
}

/** Génère et ouvre le reçu médical dans une nouvelle fenêtre. */
function generateReceipt(data) {
  const { drug_a, drug_b, known_interaction, gnn_prediction, verdict, verdict_label, verdict_icon, same_class } = data;
  const now = new Date();
  const dateStr = now.toLocaleDateString('fr-FR', { year: 'numeric', month: 'long', day: 'numeric' });
  const timeStr = now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  const refNum  = 'DDI-' + now.getFullYear() + String(now.getMonth()+1).padStart(2,'0') +
                  String(now.getDate()).padStart(2,'0') + '-' +
                  Math.floor(1000 + Math.random() * 9000);

  const impact   = buildClinicalImpact(verdict, known_interaction);
  const sevLabel = known_interaction ? (known_interaction.severity || 'Inconnue') : '—';
  const sevColors = { Severe:'#dc2626', Modere:'#ea580c', Faible:'#16a34a', Inconnue:'#64748b' };
  const sevColor  = sevColors[sevLabel] || '#64748b';

  const descFR  = known_interaction ? translateInteraction(known_interaction.description) : '—';
  const descEN  = known_interaction ? known_interaction.description : '';
  const gnnPct  = gnn_prediction ? (gnn_prediction.probability * 100).toFixed(1) : null;

  const risksHTML = impact.risks.map(r =>
    `<li style="margin-bottom:6px;">${r}</li>`
  ).join('');

  const html = `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<title>Reçu médical — ${drug_a.name} × ${drug_b.name}</title>
<style>
  @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap');
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: 'Inter', 'Segoe UI', Arial, sans-serif;
    font-size: 13px;
    color: #1e293b;
    background: #fff;
    padding: 32px;
    max-width: 760px;
    margin: 0 auto;
    line-height: 1.6;
  }

  /* ── En-tête ── */
  .header {
    display: flex; justify-content: space-between; align-items: flex-start;
    border-bottom: 3px solid #16a34a;
    padding-bottom: 16px; margin-bottom: 20px;
  }
  .header-brand { display: flex; align-items: center; gap: 12px; }
  .brand-icon {
    width: 44px; height: 44px; border-radius: 10px;
    background: linear-gradient(135deg, #16a34a, #2563eb);
    display: flex; align-items: center; justify-content: center;
    color: white; font-size: 22px; font-weight: 700; flex-shrink: 0;
  }
  .brand-name { font-size: 20px; font-weight: 700; color: #15803d; letter-spacing: -0.5px; }
  .brand-sub  { font-size: 11px; color: #64748b; }
  .header-meta { text-align: right; font-size: 11px; color: #64748b; }
  .header-meta .ref { font-size: 13px; font-weight: 600; color: #1e293b; }

  /* ── Titre du reçu ── */
  .receipt-title {
    text-align: center; margin-bottom: 20px;
    padding: 12px; background: #f8fafc;
    border-radius: 8px; border: 1px solid #e2e8f0;
  }
  .receipt-title h1 { font-size: 16px; font-weight: 700; color: #1e293b; margin-bottom: 2px; }
  .receipt-title p  { font-size: 12px; color: #64748b; }

  /* ── Section ── */
  .section { margin-bottom: 18px; }
  .section-title {
    font-size: 11px; font-weight: 700; text-transform: uppercase;
    letter-spacing: 0.08em; color: #64748b;
    border-bottom: 1px solid #e2e8f0;
    padding-bottom: 5px; margin-bottom: 10px;
  }

  /* ── Grille médicaments ── */
  .drug-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  .drug-card {
    border: 1px solid #e2e8f0; border-radius: 8px;
    padding: 12px; background: #f8fafc;
  }
  .drug-card-label { font-size: 10px; font-weight: 600; color: #64748b; margin-bottom: 4px; }
  .drug-card-name  { font-size: 15px; font-weight: 700; color: #1e293b; margin-bottom: 4px; }
  .drug-id {
    display: inline-block; font-family: 'Courier New', monospace;
    font-size: 11px; background: #e2e8f0; border-radius: 4px; padding: 2px 6px; margin-right: 6px;
  }
  .drug-class { font-size: 11px; color: #64748b; }

  /* ── Verdict ── */
  .verdict-box {
    display: flex; align-items: center; gap: 14px;
    padding: 14px 16px; border-radius: 8px;
    background: ${impact.bg}; border: 2px solid ${impact.border};
    margin-bottom: 12px;
  }
  .verdict-icon-big { font-size: 28px; flex-shrink: 0; }
  .verdict-label-main { font-size: 14px; font-weight: 700; color: ${impact.color}; }
  .verdict-sub { font-size: 12px; color: #64748b; margin-top: 2px; }

  /* ── Badge sévérité ── */
  .sev-badge {
    display: inline-block; padding: 3px 10px; border-radius: 20px;
    font-size: 12px; font-weight: 600; border: 1px solid;
    background: ${impact.bg}; color: ${sevColor}; border-color: ${sevColor}33;
  }

  /* ── Description ── */
  .desc-box {
    background: #f8fafc; border: 1px solid #e2e8f0;
    border-radius: 6px; padding: 10px 12px;
    font-size: 12px; color: #334155; margin-bottom: 8px;
  }
  .desc-en {
    font-size: 11px; color: #94a3b8; font-style: italic;
    padding: 6px 10px; border-left: 2px solid #e2e8f0;
  }

  /* ── GNN ── */
  .gnn-bar-wrap { display: flex; align-items: center; gap: 10px; margin-top: 8px; }
  .gnn-bar {
    flex: 1; height: 10px; background: #e2e8f0; border-radius: 20px; overflow: hidden;
  }
  .gnn-bar-fill {
    height: 100%; border-radius: 20px;
    background: linear-gradient(90deg, #2563eb, #7c3aed);
  }
  .gnn-pct { font-size: 13px; font-weight: 700; color: #2563eb; min-width: 48px; text-align: right; }

  /* ── Impact / Risques ── */
  .impact-box {
    background: ${impact.bg}; border: 1px solid ${impact.border};
    border-radius: 8px; padding: 12px 14px;
  }
  .impact-box ul { margin-left: 16px; }
  .impact-box li { font-size: 12px; color: #334155; }

  /* ── Recommandation ── */
  .reco-box {
    background: #fffbeb; border: 1px solid #fcd34d;
    border-radius: 8px; padding: 12px 14px;
  }
  .reco-box p { font-size: 12px; color: #92400e; }
  .reco-label { font-size: 11px; font-weight: 700; color: #b45309; margin-bottom: 4px; }

  /* ── Insight ── */
  .insight-box {
    background: #eff6ff; border: 1px solid #bfdbfe;
    border-radius: 6px; padding: 10px 12px;
    font-size: 12px; color: #1e40af;
  }

  /* ── Pied de page ── */
  .footer {
    border-top: 1px solid #e2e8f0;
    padding-top: 14px; margin-top: 20px;
    font-size: 10px; color: #94a3b8; text-align: center; line-height: 1.8;
  }
  .footer strong { color: #64748b; }

  /* ── Impression ── */
  @media print {
    body { padding: 0; }
    .no-print { display: none !important; }
  }
</style>
</head>
<body>

<!-- ══════════════════ EN-TÊTE ══════════════════ -->
<div class="header">
  <div class="header-brand">
    <div class="brand-icon">⚕</div>
    <div>
      <div class="brand-name">DDI-KG</div>
      <div class="brand-sub">Centre de pharmacovigilance · Graphe de connaissances médicamenteux</div>
    </div>
  </div>
  <div class="header-meta">
    <div class="ref">Réf. ${refNum}</div>
    <div>${dateStr}</div>
    <div>${timeStr}</div>
    <div style="margin-top:4px;">
      <span style="background:#dcfce7;color:#15803d;padding:2px 8px;border-radius:10px;font-weight:600;font-size:10px;">
        REÇU MÉDICAL OFFICIEL
      </span>
    </div>
  </div>
</div>

<!-- ══════════════════ TITRE ══════════════════ -->
<div class="receipt-title">
  <h1>Rapport d'interaction médicamenteuse</h1>
  <p>Analyse de la co-administration de deux médicaments — Document généré automatiquement par DDI-KG</p>
</div>

<!-- ══════════════════ MÉDICAMENTS ══════════════════ -->
<div class="section">
  <div class="section-title">🔬 Médicaments analysés</div>
  <div class="drug-grid">
    <div class="drug-card">
      <div class="drug-card-label">MÉDICAMENT A</div>
      <div class="drug-card-name">${drug_a.name}</div>
      <span class="drug-id">${drug_a.drug_id}</span>
      <span class="drug-class">Classe : ${drug_a.class}</span>
    </div>
    <div class="drug-card">
      <div class="drug-card-label">MÉDICAMENT B</div>
      <div class="drug-card-name">${drug_b.name}</div>
      <span class="drug-id">${drug_b.drug_id}</span>
      <span class="drug-class">Classe : ${drug_b.class}</span>
    </div>
  </div>
</div>

<!-- ══════════════════ VERDICT ══════════════════ -->
<div class="section">
  <div class="section-title">⚖️ Résultat de l'analyse</div>
  <div class="verdict-box">
    <div class="verdict-icon-big">${verdict_icon}</div>
    <div>
      <div class="verdict-label-main">${verdict_label}</div>
      <div class="verdict-sub">Entre <strong>${drug_a.name}</strong> (${drug_a.drug_id}) et <strong>${drug_b.name}</strong> (${drug_b.drug_id})</div>
    </div>
  </div>
</div>

<!-- ══════════════════ DEGRÉ D'INTERACTION ══════════════════ -->
<div class="section">
  <div class="section-title">📊 Degré d'interaction</div>
  <div style="display:flex;align-items:center;gap:12px;margin-bottom:10px;flex-wrap:wrap;">
    <div>
      <span style="font-size:11px;color:#64748b;">Sévérité documentée (graphe de connaissances) :</span><br>
      <span class="sev-badge" style="margin-top:4px;display:inline-block;">${sevLabel}</span>
    </div>
    <div>
      <span style="font-size:11px;color:#64748b;">Niveau d'alerte :</span><br>
      <span style="font-size:12px;font-weight:700;color:${impact.color};margin-top:4px;display:inline-block;">
        ${impact.level}
      </span>
    </div>
  </div>

  ${known_interaction ? `
  <div class="desc-box">
    <strong>Description (traduite) :</strong><br>${descFR}
  </div>
  ${descEN ? `<div class="desc-en">Source originale (anglais) : ${descEN}</div>` : ''}
  ` : '<p style="font-size:12px;color:#64748b;">Aucune interaction documentée dans le graphe de connaissances.</p>'}

  ${gnnPct ? `
  <div style="margin-top:12px;">
    <span style="font-size:11px;color:#64748b;display:block;margin-bottom:4px;">
      🧠 Score de probabilité GNN (GraphSAGE) :
    </span>
    <div class="gnn-bar-wrap">
      <div class="gnn-bar">
        <div class="gnn-bar-fill" style="width:${gnnPct}%;"></div>
      </div>
      <span class="gnn-pct">${gnnPct}%</span>
    </div>
  </div>
  ` : ''}
</div>

<!-- ══════════════════ IMPACT CLINIQUE ══════════════════ -->
<div class="section">
  <div class="section-title">⚠️ Impact clinique potentiel</div>
  <div class="impact-box">
    <ul>${risksHTML}</ul>
  </div>
</div>

<!-- ══════════════════ RECOMMANDATION ══════════════════ -->
<div class="section">
  <div class="section-title">💡 Recommandation</div>
  <div class="reco-box">
    <div class="reco-label">Avis clinique DDI-KG</div>
    <p>${impact.recommendation}</p>
  </div>
</div>

${same_class ? `
<!-- ══════════════════ INSIGHT CLASSE ══════════════════ -->
<div class="section">
  <div class="section-title">🔗 Insight pharmacologique</div>
  <div class="insight-box">
    <strong>💡 Même classe pharmacologique :</strong> ${drug_a.name} et ${drug_b.name} appartiennent tous deux à la classe <strong>${drug_a.class}</strong>.
    La co-administration de deux médicaments de même classe peut amplifier les effets (souhaités ou indésirables) et nécessite une vigilance particulière.
  </div>
</div>
` : ''}

<!-- ══════════════════ SOURCES ══════════════════ -->
<div class="section">
  <div class="section-title">📚 Sources de données</div>
  <table style="width:100%;font-size:11px;border-collapse:collapse;">
    <tr style="background:#f8fafc;">
      <td style="padding:5px 8px;border:1px solid #e2e8f0;font-weight:600;">Base de données</td>
      <td style="padding:5px 8px;border:1px solid #e2e8f0;">OGBL-DDI (Stanford Open Graph Benchmark) · DrugBank</td>
    </tr>
    <tr>
      <td style="padding:5px 8px;border:1px solid #e2e8f0;font-weight:600;">Modèle prédictif</td>
      <td style="padding:5px 8px;border:1px solid #e2e8f0;">GraphSAGE (Graph Neural Network) — prédiction de liens</td>
    </tr>
    <tr style="background:#f8fafc;">
      <td style="padding:5px 8px;border:1px solid #e2e8f0;font-weight:600;">ID médicament A</td>
      <td style="padding:5px 8px;border:1px solid #e2e8f0;">${drug_a.drug_id} — ${drug_a.name}</td>
    </tr>
    <tr>
      <td style="padding:5px 8px;border:1px solid #e2e8f0;font-weight:600;">ID médicament B</td>
      <td style="padding:5px 8px;border:1px solid #e2e8f0;">${drug_b.drug_id} — ${drug_b.name}</td>
    </tr>
    <tr style="background:#f8fafc;">
      <td style="padding:5px 8px;border:1px solid #e2e8f0;font-weight:600;">Référence du rapport</td>
      <td style="padding:5px 8px;border:1px solid #e2e8f0;">${refNum}</td>
    </tr>
    <tr>
      <td style="padding:5px 8px;border:1px solid #e2e8f0;font-weight:600;">Date de génération</td>
      <td style="padding:5px 8px;border:1px solid #e2e8f0;">${dateStr} à ${timeStr}</td>
    </tr>
  </table>
</div>

<!-- ══════════════════ BOUTON IMPRESSION ══════════════════ -->
<div class="no-print" style="text-align:center;margin:20px 0;">
  <button onclick="window.print()"
    style="background:linear-gradient(135deg,#16a34a,#2563eb);color:white;border:none;
           padding:10px 28px;border-radius:8px;font-size:14px;font-weight:600;cursor:pointer;">
    🖨️ Imprimer / Enregistrer en PDF
  </button>
  <p style="font-size:11px;color:#94a3b8;margin-top:8px;">
    Dans la boîte d'impression, choisissez « Enregistrer en PDF » comme imprimante.
  </p>
</div>

<!-- ══════════════════ PIED DE PAGE ══════════════════ -->
<div class="footer">
  <strong>⚕ DDI-KG — Centre de pharmacovigilance</strong><br>
  Ce document est généré automatiquement à partir du graphe de connaissances DDI-KG.<br>
  <strong>⚠️ Avertissement légal :</strong> Ce rapport est fourni à titre informatif et scientifique uniquement.
  Il ne constitue pas un avis médical, un diagnostic ou une prescription.
  Toute décision thérapeutique doit être prise par un professionnel de santé qualifié.<br>
  Source : OGBL-DDI (Stanford OGB) · DrugBank · Modèle GraphSAGE<br>
  Réf. ${refNum} · Généré le ${dateStr} à ${timeStr}
</div>

</body>
</html>`;

  // Ouvrir dans une nouvelle fenêtre
  const win = window.open('', '_blank', 'width=820,height=900,scrollbars=yes,resizable=yes');
  if (win) {
    win.document.write(html);
    win.document.close();
  } else {
    alert("Le navigateur a bloqué l'ouverture du reçu. Autorisez les popups pour ce site.");
  }
}

function selectDrug(id) {
  document.getElementById('drug-id').value = id;
  predict();
}

async function predict() {
  const id = document.getElementById('drug-id').value.trim();
  if (!id) return;
  const resultDiv = document.getElementById('predict-result');
  resultDiv.innerHTML = '<p style="color:var(--muted);">Analyse en cours…</p>';

  try {
    const resp = await fetch('/api/predict/drug', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ drug_id: id })
    });
    const data = await resp.json();
    if (!data.success) {
      resultDiv.innerHTML = `<div class="alert alert-destructive">${data.error}</div>`;
      return;
    }
    resultDiv.innerHTML = renderPredictionResult(data);
  } catch (e) {
    resultDiv.innerHTML = `<div class="alert alert-destructive">Erreur réseau : ${e.message}</div>`;
  }
}

function renderPredictionResult(data) {
  const { drug, known_interactions, gnn_predictions } = data;
  let html = `<div class="card">
    <h3>${drug.name} <span class="muted" style="font-size:12px;">${drug.drug_id} · ${drug.class}</span></h3>
  </div>`;

  html += '<div class="grid grid-auto">';
  // Interactions documentées
  html += '<div class="card"><h3 style="font-size:14px;margin-bottom:12px;">📦 Interactions documentées (graphe de connaissances)</h3>';
  if (known_interactions.length === 0) {
    html += '<p style="font-size:12px;color:var(--muted);">Aucune.</p>';
  } else {
    html += '<div class="scroll" style="max-height:360px;">';
    known_interactions.forEach(i => {
      const sev = i.severity || 'Inconnue';
      html += `<div style="border:1px solid var(--border);border-radius:6px;padding:8px;font-size:12px;margin-bottom:8px;">
        <div style="display:flex;justify-content:space-between;margin-bottom:4px;">
          <span style="font-weight:500;">${i.drug_name || ''}</span>
          <span class="badge-sev sev-${sev.toLowerCase()}">${sev}</span>
        </div>`;
      if (i.description) {
        const fr = translateInteraction(i.description);
        html += `<p style="font-size:11px;color:var(--fg-soft);">${fr}</p>`;
        html += `<p style="font-size:10px;color:var(--muted);margin-top:4px;font-style:italic;">Source : ${i.description}</p>`;
      }
      html += '</div>';
    });
    html += '</div>';
  }
  html += '</div>';

  // Prédictions GNN
  html += '<div class="card"><h3 style="font-size:14px;margin-bottom:12px;">🧠 Prédictions GNN</h3>';
  if (gnn_predictions.length === 0) {
    html += '<p style="font-size:12px;color:var(--muted);">Aucune.</p>';
  } else {
    gnn_predictions.forEach(p => {
      const pct = (p.probability * 100).toFixed(1);
      html += `<div style="border:1px solid var(--border);border-radius:6px;padding:8px;font-size:12px;margin-bottom:8px;">
        <div style="display:flex;justify-content:space-between;margin-bottom:4px;">
          <span style="font-weight:500;">${p.target_name || ''}</span>
          <span class="badge badge-admin">p = ${p.probability.toFixed(3)}</span>
        </div>
        <div class="progress" style="margin-top:4px;">
          <div class="progress-bar" style="width:${pct}%;"></div>
        </div>
      </div>`;
    });
  }
  html += '</div></div>';
  return html;
}

// Traduction des descriptions d'interactions (anglais → français)
function translateInteraction(desc) {
  if (!desc) return '';
  let t = desc;
  const rules = [
    [/The metabolism of (\w+) can be decreased when combined with (\w+)/gi,
     "Le métabolisme de $1 peut être diminué lorsqu'il est combiné avec $2"],
    [/The metabolism of (\w+) can be increased when combined with (\w+)/gi,
     "Le métabolisme de $1 peut être augmenté lorsqu'il est combiné avec $2"],
    [/The serum concentration of (\w+) can be increased when it is combined with (\w+)/gi,
     "La concentration sérique de $1 peut être augmentée lorsqu'elle est combinée avec $2"],
    [/The serum concentration of (\w+) can be decreased when it is combined with (\w+)/gi,
     "La concentration sérique de $1 peut être diminuée lorsqu'elle est combinée avec $2"],
    [/The risk or severity of (\w+) can be increased when (\w+) is combined with (\w+)/gi,
     "Le risque ou la sévérité de $1 peut être augmenté lorsque $2 est combiné avec $3"],
    [/(\w+) may decrease the excretion rate of (\w+) which could result in a higher serum level/gi,
     "$1 peut diminuer le taux d'excrétion de $2, ce qui pourrait entraîner un taux sérique plus élevé"],
    [/(\w+) may increase the excretion rate of (\w+) which could result in a lower serum level and potentially a reduction in efficacy/gi,
     "$1 peut augmenter le taux d'excrétion de $2, ce qui pourrait entraîner un taux sérique plus faible et potentiellement une réduction de l'efficacité"],
    [/(\w+) may increase the arrhythmogenic activities of (\w+)/gi,
     "$1 peut augmenter les activités arythmogènes de $2"],
    [/The risk or severity of QTc prolongation can be increased when (\w+) is combined with (\w+)/gi,
     "Le risque ou la sévérité de l'allongement du QTc peut être augmenté lorsque $1 est combiné avec $2"],
    [/The risk or severity of hypotension can be increased when (\w+) is combined with (\w+)/gi,
     "Le risque ou la sévérité de l'hypotension peut être augmenté lorsque $1 est combiné avec $2"],
    [/The risk or severity of hypertension can be increased when (\w+) is combined with (\w+)/gi,
     "Le risque ou la sévérité de l'hypertension peut être augmenté lorsque $1 est combiné avec $2"],
    [/The risk or severity of adverse effects can be increased when (\w+) is combined with (\w+)/gi,
     "Le risque ou la sévérité des effets indésirables peut être augmenté lorsque $1 est combiné avec $2"],
    [/The risk or severity of serotonin syndrome can be increased when (\w+) is combined with (\w+)/gi,
     "Le risque ou la sévérité du syndrome sérotoninergique peut être augmenté lorsque $1 est combiné avec $2"],
    [/The therapeutic efficacy of (\w+) can be increased when used in combination with (\w+)/gi,
     "L'efficacité thérapeutique de $1 peut être augmentée lorsqu'elle est utilisée en combinaison avec $2"],
    [/The therapeutic efficacy of (\w+) can be decreased when used in combination with (\w+)/gi,
     "L'efficacité thérapeutique de $1 peut être diminuée lorsqu'elle est utilisée en combinaison avec $2"],
  ];
  rules.forEach(([pattern, replacement]) => {
    t = t.replace(pattern, replacement);
  });
  return t;
}

// Pré-remplir si paramètres dans l'URL (drug, drug_a, drug_b)
document.addEventListener('DOMContentLoaded', () => {
  const params = new URLSearchParams(window.location.search);
  const drugId = params.get('drug');
  const drugA = params.get('drug_a');
  const drugB = params.get('drug_b');

  // Cas 1 : un seul médicament (paramètre drug)
  if (drugId) {
    document.getElementById('drug-id').value = drugId;
    predict();
  }

  // Cas 2 : deux médicaments (paramètres drug_a et drug_b) — depuis la page interactions
  if (drugA && drugB) {
    document.getElementById('drug-a').value = drugA;
    document.getElementById('drug-b').value = drugB;
    // Faire défiler jusqu'au formulaire de test d'interaction
    document.getElementById('drug-a').scrollIntoView({ behavior: 'smooth', block: 'center' });
    // Lancer automatiquement le test
    setTimeout(() => testInteraction(), 400);
  }
});
