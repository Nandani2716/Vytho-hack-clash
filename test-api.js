import http from 'http';

const postData = JSON.stringify({
  email: 'nandanishukla610@gmail.com',
  password: 'password123'
});

const options = {
  hostname: 'localhost',
  port: 3000,
  path: '/api/login',
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(postData)
  }
};

const req = http.request(options, (res) => {
  console.log(`Status: ${res.statusCode}`);
  let data = '';
  res.on('data', (chunk) => data += chunk);
  res.on('end', () => {
    console.log('Response:', data);
    if (res.statusCode === 200) {
      console.log('\n✓ LOGIN SUCCESS!');
    } else {
      console.log('\n✗ LOGIN FAILED');
    }
  });
});

req.on('error', (e) => {
  console.error(`✗ Error: ${e.message}`);
});

req.write(postData);
req.end();
