import { NextResponse } from 'next/server';
import { runAssignment } from '@/lib/assignment';

export async function POST() {
  try {
    const result = runAssignment();
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    console.error('Error running assignment:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}