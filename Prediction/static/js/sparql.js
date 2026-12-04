/* ===================================================================
   DDI-KG — Logique de la console SPARQL
   =================================================================== */

// Les requêtes d'exemple sont injectées depuis le template
const EXAMPLES = window.EXAMPLE_QUERIES || [];
const EXAMPLE_MAP = {};
EXAMPLES.forEach(e => EXAMPLE_MAP[e.id] = e);

function initSparql() {
  const sel = document.getElementById('example-select');
  if (!sel) return;
  sel.addEventListener('change', () => {
    const q = EXAMPLE_MAP[sel.value];
    if (!q) return;
    document.getElementById('sparql-query').value = q.query;
    document.getElementById('example-desc').textContent = q.desc;
  });
  if (EXAMPLES[0]) {
    sel.value = EXAMPLES[0].id;
    document.getElementById('sparql-query').value = EXAMPLES[0].query;
    document.getElementById('example-desc').textContent = EXAMPLES[0].desc;
  }
}

async function runSparql() {
  const query = document.getElementById('sparql-query').value;
  if (!query.trim()) return;
  const resultCard = document.getElementById('sparql-result-card');
  const metaDiv = document.getElementById('sparql-meta');
  const resultDiv = document.getElementById('sparql-result');
  metaDiv.innerHTML = '<span class="badge">Exécution…</span>';
  resultDiv.innerHTML = '';
  resultCard.style.display = 'block';

  try {
    const resp = await fetch('/api/sparql/execute', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: query })
    });
    const data = await resp.json();
    if (!data.success) {
      metaDiv.innerHTML = '<span class="badge sev-severe">Erreur</span>';
      resultDiv.innerHTML = `<div class="alert alert-destructive"><strong>Erreur :</strong> ${data.error}</div>`;
      return;
    }
    metaDiv.innerHTML = `
      <span class="badge badge-bleu">SELECT</span>
      <span class="badge">${data.total} ligne(s)</span>
      <span class="badge">${data.elapsed_ms} ms</span>
    `;
    if (data.bindings.length === 0) {
      resultDiv.innerHTML = '<p style="font-size:13px;color:var(--muted);">Aucun résultat.</p>';
    } else {
      const vars = data.vars;
      let html = '<div class="scroll-table"><table><thead><tr>';
      html += vars.map(v => `<th>?${v}</th>`).join('');
      html += '</tr></thead><tbody>';
      data.bindings.forEach(b => {
        html += '<tr>';
        html += vars.map(v => {
          const val = b[v];
          if (!val) return '<td>—</td>';
          const style = val.type === 'uri' ? 'color:var(--bleu);' : '';
          return `<td><span style="${style}">${val.value}</span></td>`;
        }).join('');
        html += '</tr>';
      });
      html += '</tbody></table></div>';
      resultDiv.innerHTML = html;
    }
  } catch (e) {
    metaDiv.innerHTML = '<span class="badge sev-severe">Erreur réseau</span>';
    resultDiv.innerHTML = `<div class="alert alert-destructive"><strong>Erreur :</strong> ${e.message}</div>`;
  }
}

document.addEventListener('DOMContentLoaded', initSparql);
