/* ===================================================================
   DDI-KG — Logique de gestion des utilisateurs
   =================================================================== */

let _editingUser = null;

function toggleUserForm() {
  const f = document.getElementById('user-form');
  f.style.display = f.style.display === 'none' ? 'block' : 'none';
}

async function loadUsers() {
  const tbody = document.getElementById('users-tbody');
  try {
    const resp = await fetch('/api/users');
    const data = await resp.json();
    if (!data.success) return;
    if (data.users.length === 0) {
      tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;color:var(--muted);">Aucun utilisateur.</td></tr>';
      return;
    }
    tbody.innerHTML = data.users.map(u => {
      let row = `<tr>
        <td class="font-mono">${u.username}</td>
        <td>${u.name}</td>
        <td><span class="badge ${u.role === 'admin' ? 'badge-admin' : 'badge-user'}">
          ${u.role === 'admin' ? '🛡️ Admin' : '👋 Pharmacien'}
        </span></td>
        <td style="text-align:right;">
          <button class="btn btn-xs btn-orange" onclick="editUser('${u.username}')">✏️ Modifier</button>
          <button class="btn btn-xs btn-danger" onclick="deleteUser('${u.username}')"
                  ${u.username === 'admin' ? 'disabled style="opacity:0.4;cursor:not-allowed;"' : ''}>
            🗑️ Supprimer
          </button>
        </td>
      </tr>`;
      if (_editingUser === u.username) {
        row += `<tr><td colspan="4" style="background:var(--muted-bg);">
          <div style="padding:12px;">
            <h4 style="font-size:12px;margin-bottom:8px;">Modifier "${u.username}"</h4>
            <div class="grid grid-3" style="margin-bottom:12px;">
              <div><label class="label">Nom complet</label><input id="edit-user-name" class="input" value="${u.name}"></div>
              <div>
                <label class="label">Rôle</label>
                <select id="edit-user-role" class="select">
                  <option value="user" ${u.role === 'user' ? 'selected' : ''}>Pharmacien</option>
                  <option value="admin" ${u.role === 'admin' ? 'selected' : ''}>Administrateur</option>
                </select>
              </div>
              <div><label class="label">Nouveau mot de passe</label><input id="edit-user-password" class="input" type="password" placeholder="Laisser vide"></div>
            </div>
            <div style="display:flex;gap:8px;">
              <button class="btn btn-sm btn-primary" onclick="saveUser('${u.username}')">✅ Enregistrer</button>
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

async function addUser() {
  const username = document.getElementById('new-user-username').value.trim();
  const name = document.getElementById('new-user-name').value.trim();
  const password = document.getElementById('new-user-password').value;
  const role = document.getElementById('new-user-role').value;
  if (!username || !password) {
    showUserMsg('error', "Nom d'utilisateur et mot de passe requis.");
    return;
  }
  try {
    const resp = await fetch('/api/users/add', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, name, password, role })
    });
    const data = await resp.json();
    showUserMsg(data.success ? 'success' : 'error', data.message);
    if (data.success) {
      document.getElementById('new-user-username').value = '';
      document.getElementById('new-user-name').value = '';
      document.getElementById('new-user-password').value = '';
      document.getElementById('user-form').style.display = 'none';
      loadUsers();
    }
  } catch (e) {
    showUserMsg('error', 'Erreur réseau : ' + e.message);
  }
}

function editUser(username) {
  _editingUser = username;
  loadUsers();
}

function cancelEdit() {
  _editingUser = null;
  loadUsers();
}

async function saveUser(username) {
  const name = document.getElementById('edit-user-name').value.trim();
  const role = document.getElementById('edit-user-role').value;
  const password = document.getElementById('edit-user-password').value;
  try {
    const resp = await fetch('/api/users/update', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, name, role, password })
    });
    const data = await resp.json();
    showUserMsg(data.success ? 'success' : 'error', data.message);
    _editingUser = null;
    loadUsers();
  } catch (e) {
    showUserMsg('error', 'Erreur réseau : ' + e.message);
  }
}

async function deleteUser(username) {
  if (username === 'admin') {
    showUserMsg('error', 'Impossible de supprimer l\'administrateur principal.');
    return;
  }
  if (!confirm(`Supprimer l'utilisateur "${username}" ?`)) return;
  try {
    const resp = await fetch('/api/users/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username })
    });
    const data = await resp.json();
    showUserMsg(data.success ? 'success' : 'error', data.message);
    loadUsers();
  } catch (e) {
    showUserMsg('error', 'Erreur réseau : ' + e.message);
  }
}

function showUserMsg(type, text) {
  const msgDiv = document.getElementById('user-msg');
  msgDiv.style.display = 'block';
  msgDiv.className = 'alert ' + (type === 'error' ? 'alert-destructive' : 'alert-success');
  msgDiv.textContent = text;
  setTimeout(() => { msgDiv.style.display = 'none'; }, 5000);
}

document.addEventListener('DOMContentLoaded', loadUsers);
