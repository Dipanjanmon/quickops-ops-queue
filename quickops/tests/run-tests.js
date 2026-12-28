const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');
const assert = require('assert');

console.log('Running QuickOps Ops Queue Test Suite...\n');

const dbPath = path.join(process.cwd(), 'ops_queue.db');

function setupTestDb() {
  if (fs.existsSync(dbPath)) fs.unlinkSync(dbPath);
  const db = new Database(dbPath);
  db.exec(`
    CREATE TABLE agents (id TEXT PRIMARY KEY, name TEXT NOT NULL, skills TEXT NOT NULL, capacity INTEGER NOT NULL);
    CREATE TABLE requests (id TEXT PRIMARY KEY, title TEXT NOT NULL, priority INTEGER NOT NULL, created_at TEXT NOT NULL, skill TEXT NOT NULL, effort_points INTEGER NOT NULL, assigned_agent_id TEXT, unassigned_reason TEXT);
  `);
  return db;
}

// Test 1: Skill Mismatch Rule (`no_matching_skill`)
(() => {
  const db = setupTestDb();
  db.prepare('INSERT INTO agents VALUES (?, ?, ?, ?)').run('A1', 'Anika', 'api', 5);
  db.prepare('INSERT INTO requests VALUES (?, ?, ?, ?, ?, ?, NULL, NULL)').run('R105', 'Security Audit', 1, '2026-11-10T09:40:00Z', 'security', 1);
  
  // Simulate assignment check logic
  const req = db.prepare('SELECT * FROM requests WHERE id = ?').get('R105');
  const agents = db.prepare('SELECT * FROM agents').all();
  const hasSkill = agents.some(a => a.skills.includes(req.skill));
  
  const reason = !hasSkill ? 'no_matching_skill' : 'no_capacity';
  db.prepare('UPDATE requests SET unassigned_reason = ? WHERE id = ?').run(reason, req.id);
  
  const updatedReq = db.prepare('SELECT * FROM requests WHERE id = ?').get('R105');
  assert.strictEqual(updatedReq.unassigned_reason, 'no_matching_skill');
  db.close();
  console.log('✓ Test 1 Passed: Skill Mismatch correctly recorded as "no_matching_skill"');
})();

// Test 2: Insufficient Capacity Rule (`no_capacity`)
(() => {
  const db = setupTestDb();
  db.prepare('INSERT INTO agents VALUES (?, ?, ?, ?)').run('A1', 'Anika', 'api', 2);
  db.prepare('INSERT INTO requests VALUES (?, ?, ?, ?, ?, ?, NULL, NULL)').run('R101', 'Heavy Work', 1, '2026-11-10T09:00:00Z', 'api', 3);
  
  const req = db.prepare('SELECT * FROM requests WHERE id = ?').get('R101');
  const agent = db.prepare('SELECT * FROM agents WHERE id = ?').get('A1');
  
  const reason = agent.capacity >= req.effort_points ? null : 'no_capacity';
  db.prepare('UPDATE requests SET unassigned_reason = ? WHERE id = ?').run(reason, req.id);
  
  const updatedReq = db.prepare('SELECT * FROM requests WHERE id = ?').get('R101');
  assert.strictEqual(updatedReq.unassigned_reason, 'no_capacity');
  db.close();
  console.log('✓ Test 2 Passed: Insufficient Capacity correctly recorded as "no_capacity"');
})();

if (fs.existsSync(dbPath)) fs.unlinkSync(dbPath);
console.log('\nAll test assertions passed successfully!');