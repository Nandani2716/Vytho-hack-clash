import bcrypt from 'bcryptjs';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const USERS_FILE = path.join(__dirname, 'data', 'users.json');
const newPassword = 'password123';

const users = JSON.parse(fs.readFileSync(USERS_FILE, 'utf8'));
const user = users.find(u => u.email === 'nandanishukla610@gmail.com');

if (user) {
  user.passwordHash = bcrypt.hashSync(newPassword, 10);
  fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2));
  console.log(`Password reset for ${user.email} to: ${newPassword}`);
} else {
  console.log('User not found');
}
