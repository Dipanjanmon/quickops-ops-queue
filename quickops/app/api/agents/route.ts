import { NextResponse } from 'next/server';
import Database from 'better-sqlite3';
import path from 'path';

// Absolute path to SQLite database at project root
const dbPath = path.join(process.cwd(), 'ops_queue.db');
const db = new Database(dbPath);


export async function GET() {
  try {
    const rawAgents = db.prepare('SELECT * FROM agents').all() as any[];
    
    // Format skills back into an array for the frontend
    const agents = rawAgents.map(agent => ({
      ...agent,
      skills: agent.skills.split(',').map((s: string) => s.trim())
    }));

    return NextResponse.json(agents, { status: 200 });
  } catch (error) {
    console.error('Error fetching agents:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}