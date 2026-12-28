import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';

const dbPath = path.join(process.cwd(), 'ops_queue.db');
const db = new Database(dbPath);

// Initialize schema and seed data on startup if not present
function initDb() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS agents (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      skills TEXT NOT NULL,
      capacity INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS requests (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      priority INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      skill TEXT NOT NULL,
      effort_points INTEGER NOT NULL,
      assigned_agent_id TEXT,
      unassigned_reason TEXT,
      FOREIGN KEY (assigned_agent_id) REFERENCES agents(id)
    );
  `);

  const agentCount = db.prepare('SELECT COUNT(*) as count FROM agents').get() as { count: number };
  if (agentCount.count === 0) {
    const seedPath = path.join(process.cwd(), 'data', 'seed.json');
    if (fs.existsSync(seedPath)) {
      const seedData = JSON.parse(fs.readFileSync(seedPath, 'utf8'));

      const insertAgent = db.prepare('INSERT INTO agents (id, name, skills, capacity) VALUES (?, ?, ?, ?)');
      for (const agent of seedData.agents) {
        const skillsStr = Array.isArray(agent.skills) ? agent.skills.join(',') : agent.skills;
        const capacity = agent.capacity !== undefined ? agent.capacity : (agent.points || 4);
        insertAgent.run(agent.id, agent.name, skillsStr, capacity);
      }

      const insertRequest = db.prepare(
        'INSERT INTO requests (id, title, priority, created_at, skill, effort_points, assigned_agent_id, unassigned_reason) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
      );
      for (const req of seedData.requests) {
        insertRequest.run(
          req.id,
          req.title,
          req.priority,
          req.createdAt || req.created_at || new Date().toISOString(),
          req.skill,
          req.effortPoints || req.effort_points,
          req.assignedAgentId || null,
          req.unassignedReason || null
        );
      }
    } else {
      // Fallback seed data
      const insertAgent = db.prepare('INSERT INTO agents (id, name, skills, capacity) VALUES (?, ?, ?, ?)');
      insertAgent.run('A1', 'Anika', 'api,ui', 4);
      insertAgent.run('A2', 'Dev', 'api,data', 5);
      insertAgent.run('A3', 'Mira', 'ui,data', 3);

      const insertRequest = db.prepare(
        'INSERT INTO requests (id, title, priority, created_at, skill, effort_points) VALUES (?, ?, ?, ?, ?, ?)'
      );
      insertRequest.run('R101', 'Production API timeout', 1, '2026-11-10T09:00:00Z', 'api', 3);
      insertRequest.run('R102', 'Dashboard layout broken', 2, '2026-11-10T09:10:00Z', 'ui', 2);
      insertRequest.run('R103', 'Daily export failing', 1, '2026-11-10T09:20:00Z', 'data', 2);
      insertRequest.run('R104', 'Add API filter', 3, '2026-11-10T09:30:00Z', 'api', 1);
      insertRequest.run('R105', 'Security review request', 1, '2026-11-10T09:40:00Z', 'security', 1);
      insertRequest.run('R106', 'API retry handling', 2, '2026-11-10T09:50:00Z', 'api', 3);
      insertRequest.run('R107', 'Mobile navigation issue', 2, '2026-11-10T10:00:00Z', 'ui', 2);
      insertRequest.run('R108', 'Data cleanup', 2, '2026-11-10T10:10:00Z', 'data', 3);
      insertRequest.run('R109', 'Export field mapping', 3, '2026-11-10T10:20:00Z', 'data', 1);
    }
  }
}

initDb();

interface Agent {
  id: string;
  name: string;
  skills: string[];
  capacity: number;
}

interface Request {
  id: string;
  title: string;
  priority: number;
  createdAt: string;
  skill: string;
  effortPoints: number;
  assignedAgentId: string | null;
  unassignedReason: string | null;
}

export function runAssignment() {
  const rawAgents = db.prepare('SELECT * FROM agents').all() as any[];
  const agents: Agent[] = rawAgents.map(a => ({
    ...a,
    skills: a.skills.split(',').map((s: string) => s.trim())
  }));

  const rawRequests = db.prepare('SELECT * FROM requests').all() as any[];
  const requests: Request[] = rawRequests.map(r => ({
    id: r.id,
    title: r.title,
    priority: r.priority,
    createdAt: r.created_at || r.createdAt,
    skill: r.skill,
    effortPoints: r.effort_points || r.effortPoints,
    assignedAgentId: r.assigned_agent_id || r.assignedAgentId,
    unassignedReason: r.unassigned_reason || r.unassignedReason
  }));

  const getRemainingCapacities = () => {
    const usedCapacityMap: { [agentId: string]: number } = {};
    for (const req of requests) {
      if (req.assignedAgentId) {
        usedCapacityMap[req.assignedAgentId] = (usedCapacityMap[req.assignedAgentId] || 0) + req.effortPoints;
      }
    }
    const remainingMap: { [agentId: string]: number } = {};
    for (const agent of agents) {
      const used = usedCapacityMap[agent.id] || 0;
      remainingMap[agent.id] = Math.max(0, agent.capacity - used);
    }
    return remainingMap;
  };

  const unassignedRequests = requests.filter(r => !r.assignedAgentId);

  unassignedRequests.sort((a, b) => {
    if (a.priority !== b.priority) return a.priority - b.priority;
    if (a.createdAt !== b.createdAt) return a.createdAt.localeCompare(b.createdAt);
    return a.id.localeCompare(b.id);
  });

  let assignedCount = 0;
  const unassignedIds: string[] = [];

  const updateRequestStmt = db.prepare(`
    UPDATE requests 
    SET assigned_agent_id = ?, unassigned_reason = ? 
    WHERE id = ?
  `);

  const runTx = db.transaction((sortedReqs: Request[]) => {
    for (const req of sortedReqs) {
      const remainingCapacities = getRemainingCapacities();

      const eligibleAgents = agents.filter(agent => {
        const hasSkill = agent.skills.includes(req.skill);
        const hasCapacity = remainingCapacities[agent.id] >= req.effortPoints;
        return hasSkill && hasCapacity;
      });

      if (eligibleAgents.length === 0) {
        const skillExists = agents.some(agent => agent.skills.includes(req.skill));
        const reason = !skillExists ? 'no_matching_skill' : 'no_capacity';
        
        updateRequestStmt.run(null, reason, req.id);
        unassignedIds.push(req.id);
        req.assignedAgentId = null;
        req.unassignedReason = reason;
      } else {
        eligibleAgents.sort((a, b) => {
          const capA = remainingCapacities[a.id];
          const capB = remainingCapacities[b.id];
          if (capA !== capB) return capB - capA;
          return a.id.localeCompare(b.id);
        });

        const chosenAgent = eligibleAgents[0];

        updateRequestStmt.run(chosenAgent.id, null, req.id);
        assignedCount++;
        req.assignedAgentId = chosenAgent.id;
        req.unassignedReason = null;
      }
    }
  });

  runTx(unassignedRequests);

  const stillUnassigned = requests.filter(r => !r.assignedAgentId && !unassignedIds.includes(r.id));
  for (const r of stillUnassigned) {
    if (r.unassignedReason) {
      unassignedIds.push(r.id);
    }
  }

  return { assignedCount, unassignedIds };
}