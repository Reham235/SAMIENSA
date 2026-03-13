const fs = require('fs');
const content = fs.readFileSync('src/pages/Wholesale/WholesaleHistory.jsx', 'utf8');
const lines = content.split('\n');
const line = lines[20];
console.log(line);
for(let i=0; i<line.length; i++) {
  console.log(line[i], line.charCodeAt(i).toString(16));
}
let b = Buffer.from(line, 'latin1');
console.log(b.toString('utf8'));

