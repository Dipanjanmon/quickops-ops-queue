import { NextResponse } from 'next/server';
import Database from 'better-sqlite3';
import path from 'path';

// Absolute path to SQLite database at project root
const dbPath = path.join(process.cwd(), 'ops_queue.db');
const db = new Database(dbPath);


// Helper to generate a nice readable ID like R110
function generateRequestId(): string {
  const row = db.prepare('SELECT id FROM requests ORDER BY rowid DESC LIMIT 1').get() as { id: string } | undefined;
  if (!row || !row.id.startsWith('R')) {
    return 'R110';
  }
  const num = parseInt(row.id.replace('R', ''), 10);
  return `R${isNaN(num) ? 110 : num + 1}`;
}

export async function GET() {
  try {
    const rawRequests = db.prepare('SELECT * FROM requests').all() as any[];
    
    // Map database column names to camelCase for the frontend
    const requests = rawRequests.map(req => ({
      id: req.id,
      title: req.title,
      priority: req.priority,
      createdAt: req.created_at,
      skill: req.skill,
      effortPoints: req.effort_points,
      assignedAgentId: req.assigned_agent_id,
      unassignedReason: req.unassigned_reason
    }));

    return NextResponse.json(requests, { status: 200 });
  } catch (error) {
    console.error('Error fetching requests:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { title, priority, skill, effortPoints } = body;

    // Validation checks as required by the brief

    if (!title || typeof title !== 'string' || title.trim().length < 3 || title.trim().length > 120) {
      return NextResponse.json({ error: 'Title must be between 3 and 120 characters.' }, { status: 400 });
    }

    if (![1, 2, 3].includes(Number(priority))) {
      return NextResponse.json({ error: 'Priority must be 1, 2, or 3.' }, { status: 400 });
    }

    const validSkills = ['api', 'ui', 'data', 'security'];
    if (!validSkills.includes(skill)) {
      return NextResponse.json({ error: 'Invalid skill specified.' }, { status: 400 });
    }

    const effort = Number(effortPoints);
    if (isNaN(effort) || effort < 1 || effort > 5) {
      return NextResponse.json({ error: 'Effort points must be between 1 and 5.' }, { status: 400 });
    }

    const newId = generateRequestId();
    const createdAt = new Date().toISOString();

    const insertStmt = db.prepare(`
      INSERT INTO requests (id, title, priority, created_at, skill, effort_points, assigned_agent_id, unassigned_reason)
      VALUES (?, ?, ?, ?, ?, ?, NULL, NULL)
    `);

    insertStmt.run(newId, title.trim(), Number(priority), createdAt, skill, effort);

    const newRequest = {
      id: newId,
      title: title.trim(),
      priority: Number(priority),
      createdAt,
      skill,
      effortPoints: effort,
      assignedAgentId: null,
      unassignedReason: null
    };

    return NextResponse.json(newRequest, { status: 201 });
  } catch (error) {
    console.error('Error creating request:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}