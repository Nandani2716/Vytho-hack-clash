async function renderHistory() {
  const listEl = document.getElementById('historyList');
  let history = [];
  const res = await fetch('http://localhost:3000/api/history');
  if (res.ok) {
    history = await res.json();
  } else {
    listEl.innerHTML = '<p>Server unavailable. Please start the backend.</p>';
    return;
  }
  if (history.length === 0) {
    listEl.innerHTML = '<p>No history yet. Analyze on Dashboard and save results.</p>';
    return;
  }

  listEl.innerHTML = '';
  history.slice().reverse().forEach(item => {
    const div = document.createElement('div');
    div.className = 'history-item';
    div.innerHTML = `
      <div class="meta">${new Date(item.timestamp).toLocaleString()}</div>
      <div><strong>Source:</strong> ${item.source}</div>
      <div><strong>Location:</strong> ${item.location || 'Unknown'}</div>
      <div><strong>Result:</strong> ${item.category}</div>
      <div><strong>Concentration:</strong> ${Math.round(item.concentration)} / 100</div>
    `;
    listEl.appendChild(div);
  });
}

window.addEventListener('DOMContentLoaded', renderHistory);
