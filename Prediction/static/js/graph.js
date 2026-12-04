/* ===================================================================
   DDI-KG — Logique du graphe de connaissances
   Utilise cytoscape.js pour la visualisation
   =================================================================== */

let _cy = null;
let _graphDrugs = [];
let _focusMode = false;

// Charger les données du graphe depuis l'API
async function loadGraph() {
  try {
    const resp = await fetch('/api/graph/data');
    const data = await resp.json();
    _graphDrugs = data.elements.filter(e => !e.data.source);
    renderGraph(data);
  } catch (e) {
    document.getElementById('graph-desc').textContent = 'Erreur de chargement : ' + e.message;
  }
}

function renderGraph(data) {
  const container = document.getElementById('cy');
  if (!container) return;
  if (container.offsetWidth === 0 || container.offsetHeight === 0) {
    container.style.height = '560px';
  }

  const cy = cytoscape({
    container: container,
    elements: data.elements,
    style: [
      {
        selector: 'node',
        style: {
          'background-color': 'data(color)',
          'label': 'data(label)',
          'font-size': '9px',
          'color': '#1e293b',
          'text-valign': 'bottom',
          'text-halign': 'center',
          'text-max-width': '60px',
          'text-wrap': 'wrap',
          'width': 18,
          'height': 18,
          'border-width': 1,
          'border-color': '#cbd5e1'
        }
      },
      {
        selector: 'edge',
        style: {
          'width': 1,
          'line-color': 'data(color)',
          'curve-style': 'bezier',
          'opacity': 0.4
        }
      }
    ],
    layout: {
      name: 'cose',
      animate: false,
      padding: 30,
      idealEdgeLength: 80,
      nodeRepulsion: 4000,
      randomize: true
    }
  });

  _cy = cy;

  // Remplir le filtre par classe
  const classMap = {};
  data.elements.forEach(e => {
    if (!e.data.source && e.data.class) {
      classMap[e.data.class] = (classMap[e.data.class] || 0) + 1;
    }
  });
  const sel = document.getElementById('class-filter');
  Object.entries(classMap).sort((a, b) => b[1] - a[1]).forEach(([name, count]) => {
    const opt = document.createElement('option');
    opt.value = name;
    opt.textContent = `${name} (${count})`;
    sel.appendChild(opt);
  });

  // Description
  const desc = document.getElementById('graph-desc');
  if (desc) {
    desc.textContent = `${data.drugs_count} médicaments affichés (sur ${data.total_drugs} total) · ${data.edges_count} interactions.`;
  }

  // Clic sur un nœud → aller à la prédiction
  cy.on('tap', 'node', (evt) => {
    const id = evt.target.id();
    window.location.href = '/predict?drug=' + id;
  });

  // Recherche
  const searchInput = document.getElementById('search');
  if (searchInput) {
    searchInput.addEventListener('input', () => {
      if (_focusMode) {
        _focusMode = false;
        const fc = document.getElementById('focus-clear');
        if (fc) fc.style.display = 'none';
      }
      updateSuggestions();
      filterGraph();
    });
    searchInput.addEventListener('focus', updateSuggestions);
    searchInput.addEventListener('blur', () => {
      setTimeout(() => {
        const s = document.getElementById('suggestions');
        if (s) s.style.display = 'none';
      }, 200);
    });
    searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        const s = document.getElementById('suggestions');
        if (s) s.style.display = 'none';
        if (_focusMode) clearFocus();
      }
      if (e.key === 'Enter') {
        const q = searchInput.value.toLowerCase().trim();
        const first = _graphDrugs.find(d =>
          d.data.label.toLowerCase().includes(q) || d.data.id.toLowerCase().includes(q)
        );
        if (first) selectSuggestion(first.data.id);
      }
    });
  }

  const classFilter = document.getElementById('class-filter');
  if (classFilter) {
    classFilter.addEventListener('change', filterGraph);
  }
}

function resetGraph() {
  document.getElementById('search').value = '';
  document.getElementById('class-filter').value = 'all';
  document.getElementById('focus-clear').style.display = 'none';
  document.getElementById('suggestions').style.display = 'none';
  _focusMode = false;
  filterGraph();
}

function clearFocus() {
  _focusMode = false;
  document.getElementById('search').value = '';
  document.getElementById('focus-clear').style.display = 'none';
  filterGraph();
}

async function updateSuggestions() {
  const q = document.getElementById('search').value.toLowerCase().trim();
  const sugDiv = document.getElementById('suggestions');
  if (!q || _focusMode) {
    sugDiv.style.display = 'none';
    return;
  }
  try {
    const resp = await fetch('/api/search/drugs?q=' + encodeURIComponent(q));
    const data = await resp.json();
    const matches = data.results || [];
    if (matches.length === 0) {
      sugDiv.style.display = 'block';
      sugDiv.innerHTML = '<div style="padding:12px;font-size:12px;color:var(--muted);">Aucun médicament trouvé.</div>';
      return;
    }
    sugDiv.style.display = 'block';
    sugDiv.innerHTML = matches.map((d, i) => `
      <div class="suggestion-item" data-drug-id="${d.drug_id}" style="${i === 0 ? 'background:var(--orange-bg);' : ''}">
        <div>
          <div style="font-size:13px;font-weight:500;">${d.name}</div>
          <div style="font-size:11px;color:var(--muted);">${d.class}</div>
        </div>
        <div style="font-family:ui-monospace,monospace;font-size:11px;padding:2px 8px;background:#f1f5f9;border-radius:4px;">${d.drug_id}</div>
      </div>
    `).join('');
    sugDiv.querySelectorAll('[data-drug-id]').forEach(el => {
      el.addEventListener('click', () => selectSuggestion(el.getAttribute('data-drug-id')));
    });
  } catch (e) {
    sugDiv.style.display = 'none';
  }
}

function selectSuggestion(drugId) {
  document.getElementById('search').value = drugId;
  document.getElementById('suggestions').style.display = 'none';
  _focusMode = true;
  document.getElementById('focus-clear').style.display = 'block';
  filterGraph();
}

function filterGraph() {
  if (!_cy) return;
  const q = document.getElementById('search').value.toLowerCase().trim();
  const cls = document.getElementById('class-filter').value;
  if (_focusMode && q) {
    const focusNode = _cy.getElementById(q.toUpperCase());
    if (focusNode && focusNode.length > 0) {
      const neighborIds = new Set([q.toUpperCase()]);
      _cy.edges().forEach(e => {
        if (e.source().id() === q.toUpperCase()) neighborIds.add(e.target().id());
        if (e.target().id() === q.toUpperCase()) neighborIds.add(e.source().id());
      });
      _cy.nodes().forEach(n => {
        n.style('display', neighborIds.has(n.id()) ? 'element' : 'none');
      });
      _cy.edges().forEach(e => {
        const ok = neighborIds.has(e.source().id()) && neighborIds.has(e.target().id());
        e.style('display', ok ? 'element' : 'none');
      });
      return;
    }
  }
  _cy.nodes().forEach(n => {
    const ms = !q || n.data('label').toLowerCase().includes(q) || n.id().toLowerCase().includes(q);
    const mc = cls === 'all' || n.data('class') === cls;
    n.style('display', ms && mc ? 'element' : 'none');
  });
  _cy.edges().forEach(e => {
    e.style('display', (e.source().style('display') !== 'none' && e.target().style('display') !== 'none') ? 'element' : 'none');
  });
}

// Démarrage
document.addEventListener('DOMContentLoaded', loadGraph);
