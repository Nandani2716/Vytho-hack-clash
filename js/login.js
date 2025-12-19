const form = document.getElementById('loginForm');
const msg = document.getElementById('loginMsg');

// Use localhost:3000 if file:// protocol or not on port 3000
const API_BASE = (window.location.protocol === 'file:' || (window.location.hostname === 'localhost' && window.location.port !== '3000'))
  ? 'http://localhost:3000'
  : '';

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  msg.textContent = '';
  const email = document.getElementById('email').value.trim();
  const password = document.getElementById('password').value;
  if (!email || !password) {
    msg.textContent = 'Enter email and password.';
    return;
  }
  try {
    console.log('Attempting login to:', `${API_BASE}/api/login`);
    const res = await fetch(`${API_BASE}/api/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    console.log('Response status:', res.status);
    let data = {};
    try { 
      data = await res.json();
      console.log('Response data:', data);
    } catch (e) {
      console.error('Failed to parse JSON:', e);
    }
    if (!res.ok) throw new Error(data.error || `Login failed (${res.status})`);
    localStorage.setItem('aquasnap_token', data.token);
    localStorage.setItem('aquasnap_user', JSON.stringify(data.user));
    window.location.href = 'index.html';
  } catch (err) {
    console.error('Login error:', err);
    msg.textContent = (err.name === 'TypeError') ? 'Network error: server unreachable.' : err.message;
  }
});
