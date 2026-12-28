import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
import { runAssignment } from '../lib/assignment';

describe('QuickOps Assignment Engine Tests', () => {
  let db: any;
  const dbPath = path.join(process.cwd(), 'ops_queue.db');

  beforeEach(() => {
    // Reset test database before each test
    if (fs.existsSync(dbPath)) {
      fs.unlinkSync(dbPath);
    }
    db = new Database(dbPath);
    
    // Setup schema
    db.exec(`
      CREATE TABLE agents (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        skills TEXT NOT NULL,
        capacity INTEGER NOT NULL
      );

      CREATE TABLE requests (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        priority INTEGER NOT NULL,
        created_at TEXT NOT NULL,
        skill TEXT NOT NULL,
        effort_points INTEGER NOT NULL,
        assigned_agent_id TEXT,
        unassigned_reason TEXT
      );
    `);
  });

  afterEach(() => {
    if (db) db.close();
    if (fs.existsSync(dbPath)) {
      fs.unlinkSync(dbPath);
    }
  });

  test('1. Skill Mismatch Test -> records no_matching_skill', () => {
    // Agent only has 'api' skill
    db.prepare('INSERT INTO agents (id, name, skills, capacity) VALUES (?, ?, ?, ?)').run('A1', 'Anika', 'api', 5);
    // Request requires 'security' skill which no agent has
    db.prepare('INSERT INTO requests (id, title, priority, created_at, skill, effort_points) VALUES (?, ?, ?, ?, ?, ?)').run(
      'R105', 'Security Audit', 1, '2026-11-10T09:40:00Z', 'security', 1
    );

    const result = runAssignment();
    expect(result.assignedCount).toBe(0);
    expect(result.unassignedIds).toContain('R105');

    const req = db.prepare('SELECT * FROM requests WHERE id = ?').get('R105');
    expect(req.assigned_agent_id).toBeNull();
    expect(req.unassigned_reason).toBe('no_matching_skill');
  });

  test('2. Insufficient Capacity Test -> records no_capacity', () => {
    // Agent has 'api' skill but only 2 capacity points
    db.prepare('INSERT INTO agents (id, name, skills, capacity) VALUES (?, ?, ?, ?)').run('A1', 'Anika', 'api', 2);
    // Request requires 'api' skill but 3 effort points
    db.prepare('INSERT INTO requests (id, title, priority, created_at, skill, effort_points) VALUES (?, ?, ?, ?, ?, ?)').run(
      'R101', 'Heavy API Work', 1, '2026-11-10T09:00:00Z', 'api', 3
    );

    const result = runAssignment();
    expect(result.assignedCount).toBe(0);
    expect(result.unassignedIds).toContain('R101');

    const req = db.prepare('SELECT * FROM requests WHERE id = ?').get('R101');
    expect(req.assigned_agent_id).toBeNull();
    expect(req.unassigned_reason).toBe('no_capacity');
  });

  test('3. Deterministic Tie-Breaking Test -> chooses agent with most remaining capacity, then lowest ID', () => {
    // Two agents with 'api' skill and same capacity (5)
    db.prepare('INSERT INTO agents (id, name, skills, capacity) VALUES (?, ?, ?, ?)').run('A1', 'Anika', 'api', 5);
    db.prepare('INSERT INTO agents (id, name, skills, capacity) VALUES (?, ?, ?, ?)').run('A2', 'Dev', 'api', 5);

    // Assign an existing request to A1 so A1 has less remaining capacity (5 - 3 = 2 remaining; A2 has 5 remaining)
    db.prepare('INSERT INTO requests (id, title, priority, created_at, skill, effort_points, assigned_agent_id) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
      'R999', 'Existing Task', 1, '2026-11-10T08:00:00Z', 'api', 3, 'A1'
    );

    // New request needing 2 effort points. A2 has more remaining capacity (5 vs 2), so it should go to A2.
    db.prepare('INSERT INTO requests (id, title, priority, created_at, skill, effort_points) VALUES (?, ?, ?, ?, ?, ?)').run(
      'R101', 'New API Task', 1, '2026-11-10T09:00:00Z', 'api', 2
    );

    runAssignment();
    const req = db.prepare('SELECT * FROM requests WHERE id = ?').get('R101');
    expect(req.assigned_agent_id).toBe('A2');
  });

  test('4. Idempotent Reruns Test -> running twice produces identical state', () => {
    db.prepare('INSERT INTO agents (id, name, skills, capacity) VALUES (?, ?, ?, ?)').run('A1', 'Anika', 'api', 5);
    db.prepare('INSERT INTO requests (id, title, priority, created_at, skill, effort_points) VALUES (?, ?, ?, ?, ?, ?)').run(
      'R101', 'API Task', 1, '2026-11-10T09:00:00Z', 'api', 2
    );

    // First run
    const run1 = runAssignment();
    const state1 = db.prepare('SELECT * FROM requests').all();

    // Second run
    const run2 = runAssignment();
    const state2 = db.prepare('SELECT * FROM requests').all();

    expect(run2.assignedCount).toBe(0); // No new requests to assign
    expect(state1).toEqual(state2); // State remains completely untouched
  });
});