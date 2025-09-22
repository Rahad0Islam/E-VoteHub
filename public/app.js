const API = '';
let currentUser = null;

const sel = (q) => document.querySelector(q);

async function post(url, body) {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Request failed');
  return data;
}

function showDashboard(user) {
  currentUser = user;
  sel('#dash').style.display = 'block';
  sel('#dashOut').textContent = JSON.stringify(user, null, 2);
}

sel('#signupForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  sel('#signupMsg').textContent = '';
  try {
    const name = sel('#suName').value.trim();
    const email = sel('#suEmail').value.trim();
    const password = sel('#suPass').value;
    const role = sel('#suRole').value;
    const data = await post('/api/auth/register', { name, email, password, role });
    sel('#signupMsg').textContent = 'Signed up. You can login now.';
  } catch (err) {
    sel('#signupMsg').textContent = err.message;
  }
});

sel('#loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  sel('#loginMsg').textContent = '';
  try {
    const email = sel('#liEmail').value.trim();
    const password = sel('#liPass').value;
    const data = await post('/api/auth/login', { email, password });
    showDashboard(data.user);
  } catch (err) {
    sel('#loginMsg').textContent = err.message;
  }
});

sel('#logoutBtn').addEventListener('click', () => {
  currentUser = null;
  sel('#dash').style.display = 'none';
});
