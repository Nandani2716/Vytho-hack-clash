const form = document.getElementById('signupForm');
const msg = document.getElementById('signupMsg');

// Use localhost:3000 if file:// protocol or not on port 3000
const API_BASE = (window.location.protocol === 'file:' || (window.location.hostname === 'localhost' && window.location.port !== '3000'))
  ? 'http://localhost:3000'
  : '';

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  msg.textContent = '';
  const name = document.getElementById('name').value.trim();
  const email = document.getElementById('email').value.trim();
  const password = document.getElementById('password').value;
  if (!name || !email || !password) {
    msg.textContent = 'Please fill all fields.';
    return;
  }
  try {
    console.log('Attempting signup to:', `${API_BASE}/api/signup`);
    const res = await fetch(`${API_BASE}/api/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, password })
    });
    console.log('Response status:', res.status);
    // Handle possible network failure before parsing JSON
    let data = {};
    try { 
      data = await res.json();
      console.log('Response data:', data);
    } catch (e) {
      console.error('Failed to parse JSON:', e);
    }
    if (!res.ok) throw new Error(data.error || `Signup failed (${res.status})`);
    localStorage.setItem('aquasnap_token', data.token);
    localStorage.setItem('aquasnap_user', JSON.stringify(data.user));
    window.location.href = 'index.html';
  } catch (err) {
    console.error('Signup error:', err);
    if (err.name === 'TypeError') {
      msg.textContent = 'Network error: server unreachable.';
    } else {
      msg.textContent = err.message;
    }
  }
});
