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
  return html;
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
