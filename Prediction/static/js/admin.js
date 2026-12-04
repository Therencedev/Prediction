/* ===================================================================
   DDI-KG — Logique d'administration (médicaments + GNN + SHACL)
   =================================================================== */

let _currentPage = 1;
let _totalPages = 1;
let _searchTimeout = null;
let _editingDrugId = null;
let _chartsInit = false;

// === Ajout de médicament ===
function onDrugIdInput() {
  const input = document.getElementById('add-drug-id');
  const v = input.value.toUpperCase();
  input.value = v;
  const valid = /^DB[0-9]{5}$/.test(v);
  const btn = document.getElementById('add-drug-btn');
  const fb = document.getElementById('drug-id-feedback');
  if (!v) {
    fb.innerHTML = 'Pattern <code>^DB[0-9]{5}$</code>.';
    fb.style.color = '';
    btn.disabled = true;
  } else if (!valid) {
    fb.innerHTML = '⚠️ Format DB + 5 chiffres.';
    fb.style.color = 'var(--rouge)';
    btn.disabled = true;
  } else {
    fb.innerHTML = '✅ Valide.';
    fb.style.color = 'var(--vert)';
    btn.disabled = false;
  }
}

async function addDrug() {
  const drugId = document.getElementById('add-drug-id').value.trim().toUpperCase();
  const name = document.getElementById('add-drug-name').value.trim();
  const className = document.getElementById('add-drug-class').value.trim();
  const resultDiv = document.getElementById('add-drug-result');
  if (!drugId || !name || !className) {
    resultDiv.innerHTML = '<div class="alert alert-destructive">Champs invalides.</div>';
    return;
  }
  try {
    const resp = await fetch('/api/admin/drugs/add', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ drug_id: drugId, name: name, class: className })
    });
    const data = await resp.json();
    if (data.success) {
      resultDiv.innerHTML = `<div class="alert alert-success">✅ ${data.message}</div>`;
      document.getElementById('add-drug-id').value = '';
      document.getElementById('add-drug-name').value = '';
      document.getElementById('add-drug-class').value = '';
      document.getElementById('add-drug-btn').disabled = true;
      document.getElementById('drug-id-feedback').innerHTML = 'Pattern <code>^DB[0-9]{5}$</code>.';
      loadDrugs();
    } else {
      resultDiv.innerHTML = `<div class="alert alert-destructive">${data.message}</div>`;
    }
  } catch (e) {
    resultDiv.innerHTML = `<div class="alert alert-destructive">Erreur réseau : ${e.message}</div>`;
  }
}

// === Liste paginée des médicaments ===
function onDrugSearch() {
  clearTimeout(_searchTimeout);
  _searchTimeout = setTimeout(() => {
    _currentPage = 1;
    loadDrugs();
  }, 300);
}

async function loadDrugs() {
  const search = document.getElementById('drug-search').value.trim();
  const tbody = document.getElementById('drug-crud-tbody');
  tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;color:var(--muted);">Chargement…</td></tr>';
  try {
    const url = `/api/admin/drugs?page=${_currentPage}&q=${encodeURIComponent(search)}`;
    const resp = await fetch(url);
    const data = await resp.json();
    if (!data.success) return;
    _totalPages = data.total_pages;
    document.getElementById('page-info').textContent = `Page ${data.page} / ${data.total_pages || 1}`;
    document.getElementById('drug-pagination-info').textContent = `${data.total} médicament(s)`;
    if (data.drugs.length === 0) {
      tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;color:var(--muted);">Aucun médicament.</td></tr>';
      return;
    }
    tbody.innerHTML = data.drugs.map(d => {
      let row = `<tr>
        <td class="font-mono">${d.drug_id}</td>
        <td>${d.name}</td>
        <td>${d.class}</td>
        <td style="text-align:right;">
          <button class="btn btn-xs btn-orange" onclick="editDrug('${d.drug_id}')">✏️ Modifier</button>
          <button class="btn btn-xs btn-danger" onclick="deleteDrug('${d.drug_id}')">🗑️ Supprimer</button>
        </td>
      </tr>`;
      if (_editingDrugId === d.drug_id) {
        row += `<tr><td colspan="4" style="background:var(--muted-bg);">
          <div style="padding:12px;">
            <h4 style="font-size:12px;margin-bottom:8px;">Modifier "${d.name}" (${d.drug_id})</h4>
            <div class="grid grid-2" style="margin-bottom:12px;">
              <div><label class="label">Nom</label><input id="edit-drug-name" class="input" value="${d.name}"></div>
              <div><label class="label">Classe</label><input id="edit-drug-class" class="input" value="${d.class}"></div>
            </div>
            <div style="display:flex;gap:8px;">
              <button class="btn btn-sm btn-primary" onclick="saveDrug('${d.drug_id}')">✅ Enregistrer</button>
              <button class="btn btn-sm" onclick="cancelEdit()">Annuler</button>
            </div>
          </div>
        </td></tr>`;
      }
      return row;
    }).join('');
  } catch (e) {
    tbody.innerHTML = `<tr><td colspan="4" style="text-align:center;color:var(--rouge);">Erreur : ${e.message}</td></tr>`;
  }
}

function editDrug(drugId) {
  _editingDrugId = drugId;
  loadDrugs();
}

function cancelEdit() {
  _editingDrugId = null;
  loadDrugs();
}

async function saveDrug(drugId) {
  const name = document.getElementById('edit-drug-name').value.trim();
  const className = document.getElementById('edit-drug-class').value.trim();
  try {
    const resp = await fetch('/api/admin/drugs/update', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ drug_id: drugId, name: name, class: className })
    });
    const data = await resp.json();
    showDrugMsg(data.success ? 'success' : 'error', data.message);
    _editingDrugId = null;
    loadDrugs();
  } catch (e) {
    showDrugMsg('error', 'Erreur réseau : ' + e.message);
  }
}

async function deleteDrug(drugId) {
  if (!confirm(`Supprimer le médicament ${drugId} ? Cette action supprimera aussi ses interactions.`)) return;
  try {
    const resp = await fetch('/api/admin/drugs/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ drug_id: drugId })
    });
    const data = await resp.json();
    showDrugMsg(data.success ? 'success' : 'error', data.message);
    loadDrugs();
  } catch (e) {
    showDrugMsg('error', 'Erreur réseau : ' + e.message);
  }
}

function showDrugMsg(type, text) {
  const msgDiv = document.getElementById('drug-crud-msg');
  msgDiv.style.display = 'block';
  msgDiv.className = 'alert ' + (type === 'error' ? 'alert-destructive' : 'alert-success');
  msgDiv.textContent = text;
  setTimeout(() => { msgDiv.style.display = 'none'; }, 5000);
}

function prevPage() {
  if (_currentPage > 1) {
    _currentPage--;
    loadDrugs();
  }
}

function nextPage() {
  if (_currentPage < _totalPages) {
    _currentPage++;
    loadDrugs();
  }
}

// === Graphiques GNN ===
function initCharts() {
  if (_chartsInit) return;
  const m = window.METRICS;
  if (!m || !m.history) return;
  setTimeout(() => {
    const aucCanvas = document.getElementById('chart-auc');
    const compareCanvas = document.getElementById('chart-compare');
    if (!aucCanvas || !compareCanvas) return;
    const aucData = (m.history.val_auc || []).map((v, i) => ({ x: i + 1, y: v }));
    new Chart(aucCanvas, {
      type: 'line',
      data: {
        labels: aucData.map(d => d.x),
        datasets: [{
          label: 'AUC',
          data: aucData.map(d => d.y),
          borderColor: '#16a34a',
          backgroundColor: 'rgba(22, 163, 74, 0.1)',
          fill: true,
          tension: 0.3
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: { y: { min: 0.45, max: 0.85 } }
      }
    });
    const testAuc = m.test ? m.test.auc : 0;
    const testAp = m.test ? m.test.ap : 0;
    const aaAuc = m.baseline_adamic_adar ? m.baseline_adamic_adar.auc : 0;
    const aaAp = m.baseline_adamic_adar ? m.baseline_adamic_adar.ap : 0;
    new Chart(compareCanvas, {
      type: 'bar',
      data: {
        labels: ['GNN', 'Adamic-Adar', 'Aléatoire'],
        datasets: [
          { label: 'AUC', data: [testAuc, aaAuc, 0.5], backgroundColor: '#2563eb' },
          { label: 'AP',  data: [testAp, aaAp, 0.5], backgroundColor: '#7c3aed' }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: { y: { min: 0, max: 1 } }
      }
    });
    _chartsInit = true;
  }, 100);
}

// === Démarrage ===
document.addEventListener('DOMContentLoaded', () => {
  loadDrugs();
  initCharts();
});
