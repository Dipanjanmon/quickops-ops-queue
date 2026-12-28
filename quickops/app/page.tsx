'use client';

import { useState, useEffect } from 'react';

interface Agent {
  id: string;
  name: string;
  skills: string[];
  capacity: number;
}

interface RequestItem {
  id: string;
  title: string;
  priority: number;
  createdAt: string;
  skill: string;
  effortPoints: number;
  assignedAgentId: string | null;
  unassignedReason: string | null;
}

export default function OpsQueueDashboard() {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [requests, setRequests] = useState<RequestItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [assigning, setAssigning] = useState<boolean>(false);
  const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Filters
  const [priorityFilter, setPriorityFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  // Form state
  const [title, setTitle] = useState<string>('');
  const [priority, setPriority] = useState<number>(1);
  const [skill, setSkill] = useState<string>('api');
  const [effortPoints, setEffortPoints] = useState<number>(1);

  const fetchData = async () => {
    try {
      setLoading(true);
      const [agentsRes, requestsRes] = await Promise.all([
        fetch('/api/agents'),
        fetch('/api/requests'),
      ]);

      if (agentsRes.ok && requestsRes.ok) {
        setAgents(await agentsRes.json());
        setRequests(await requestsRes.json());
      } else {
        setMessage({ text: 'Failed to load queue data.', type: 'error' });
      }
    } catch (err) {
      console.error(err);
      setMessage({ text: 'An error occurred while connecting to server.', type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleCreateRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);

    try {
      const res = await fetch('/api/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, priority, skill, effortPoints }),
      });

      const data = await res.json();

      if (res.ok) {
        setRequests((prev) => [...prev, data]);
        setTitle('');
        setPriority(1);
        setSkill('api');
        setEffortPoints(1);
        setMessage({ text: `Successfully created request ${data.id}`, type: 'success' });
      } else {
        setMessage({ text: data.error || 'Failed to create request.', type: 'error' });
      }
    } catch (err) {
      console.error(err);
      setMessage({ text: 'Network error while creating request.', type: 'error' });
    }
  };

  const handleRunAssignment = async () => {
    setMessage(null);
    setAssigning(true);

    try {
      const res = await fetch('/api/assign', { method: 'POST' });
      const data = await res.json();

      if (res.ok) {
        await fetchData();
        setMessage({
          text: `Assignment run complete! Assigned ${data.assignedCount} request(s). Unassigned IDs: ${
            data.unassignedIds.length > 0 ? data.unassignedIds.join(', ') : 'None'
          }`,
          type: 'success',
        });
      } else {
        setMessage({ text: data.error || 'Failed to run assignment.', type: 'error' });
      }
    } catch (err) {
      console.error(err);
      setMessage({ text: 'Network error while running assignment.', type: 'error' });
    } finally {
      setAssigning(false);
    }
  };

  const filteredRequests = requests.filter((req) => {
    if (priorityFilter !== 'all' && req.priority.toString() !== priorityFilter) return false;
    if (statusFilter === 'assigned' && !req.assignedAgentId) return false;
    if (statusFilter === 'unassigned' && req.assignedAgentId) return false;
    return true;
  });

  return (
    <main className="min-h-screen bg-slate-900 text-slate-100 p-4 md:p-8">
      <div className="max-w-7xl mx-auto space-y-8">
        
        {/* Header */}
        <header className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-slate-800/50 backdrop-blur border border-slate-700/60 p-6 rounded-2xl shadow-xl">
          <div>
            <div className="flex items-center gap-3">
              <span className="h-3 w-3 rounded-full bg-emerald-500 animate-pulse"></span>
              <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-white">QuickOps Ops Queue</h1>
            </div>
            <p className="text-sm text-slate-400 mt-1">Deterministic Request Triage & Assignment Engine</p>
          </div>
          <button
            onClick={handleRunAssignment}
            disabled={assigning}
            className="bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-semibold px-6 py-3 rounded-xl shadow-lg shadow-blue-900/30 transition-all transform active:scale-95 disabled:opacity-50 flex items-center gap-2"
          >
            {assigning ? (
              <span className="flex items-center gap-2">
                <svg className="animate-spin h-4 w-4 text-white" viewBox="0 0 24 24" fill="none">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"></path>
                </svg>
                Running Engine...
              </span>
            ) : (
              'Run Assignment'
            )}
          </button>
        </header>

        {/* Global Feedback Banner */}
        {message && (
          <div
            className={`p-4 rounded-xl text-sm font-medium border flex items-center justify-between shadow-md ${
              message.type === 'success'
                ? 'bg-emerald-950/60 text-emerald-300 border-emerald-800/80'
                : 'bg-rose-950/60 text-rose-300 border-rose-800/80'
            }`}
          >
            <span>{message.text}</span>
            <button onClick={() => setMessage(null)} className="text-xs opacity-75 hover:opacity-100">✕ Dismiss</button>
          </div>
        )}

        {/* Agents Overview */}
        <section>
          <h2 className="text-lg font-bold text-slate-200 mb-4 flex items-center gap-2">
            <span>Agents Capacity Pool</span>
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
            {agents.map((agent) => (
              <div key={agent.id} className="bg-slate-800/80 border border-slate-700/80 p-5 rounded-2xl shadow-lg hover:border-slate-600 transition-all">
                <div className="flex justify-between items-center">
                  <span className="font-bold text-lg text-white">{agent.name}</span>
                  <span className="text-xs font-mono bg-slate-700 text-slate-300 px-2.5 py-1 rounded-md">{agent.id}</span>
                </div>
                <div className="mt-3 flex items-center justify-between text-sm text-slate-300">
                  <span>Capacity</span>
                  <span className="font-semibold text-blue-400">{agent.capacity} pts</span>
                </div>
                <div className="mt-3 pt-3 border-t border-slate-700/60 flex flex-wrap gap-1.5">
                  {agent.skills.map((s) => (
                    <span key={s} className="text-xs bg-indigo-950 text-indigo-300 border border-indigo-800/60 px-2.5 py-0.5 rounded-full font-medium uppercase tracking-wider">
                      {s}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Main Workspace (Form + Queue Table) */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
          
          {/* Create Request Form */}
          <section className="bg-slate-800/80 border border-slate-700/80 p-6 rounded-2xl shadow-xl lg:col-span-1">
            <h2 className="text-lg font-bold text-white mb-4">Create New Request</h2>
            <form onSubmit={handleCreateRequest} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">Title</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Fix API timeout bug"
                  required
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">Priority</label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(Number(e.target.value))}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value={1}>P1 - Highest</option>
                  <option value={2}>P2 - Medium</option>
                  <option value={3}>P3 - Lowest</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">Skill Required</label>
                <select
                  value={skill}
                  onChange={(e) => setSkill(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-2.5 text-sm text-white uppercase focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="api">API</option>
                  <option value="ui">UI</option>
                  <option value="data">Data</option>
                  <option value="security">Security</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">Effort Points (1 - 5)</label>
                <input
                  type="number"
                  min={1}
                  max={5}
                  value={effortPoints}
                  onChange={(e) => setEffortPoints(Number(e.target.value))}
                  required
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <button
                type="submit"
                className="w-full bg-slate-700 hover:bg-slate-600 text-white font-semibold py-3 rounded-xl transition shadow-md text-sm mt-2"
              >
                Add to Queue
              </button>
            </form>
          </section>

          {/* Queue Table */}
          <section className="bg-slate-800/80 border border-slate-700/80 p-6 rounded-2xl shadow-xl lg:col-span-2">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
              <h2 className="text-lg font-bold text-white">
                Request Queue <span className="text-xs font-normal text-slate-400 bg-slate-700 px-2 py-0.5 rounded-full ml-2">{filteredRequests.length} items</span>
              </h2>
              
              {/* Filters */}
              <div className="flex flex-wrap gap-2.5">
                <select
                  value={priorityFilter}
                  onChange={(e) => setPriorityFilter(e.target.value)}
                  className="bg-slate-900 border border-slate-700 text-slate-300 rounded-xl px-3 py-2 text-xs focus:outline-none"
                >
                  <option value="all">All Priorities</option>
                  <option value="1">Priority 1</option>
                  <option value="2">Priority 2</option>
                  <option value="3">Priority 3</option>
                </select>

                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="bg-slate-900 border border-slate-700 text-slate-300 rounded-xl px-3 py-2 text-xs focus:outline-none"
                >
                  <option value="all">All Statuses</option>
                  <option value="assigned">Assigned</option>
                  <option value="unassigned">Unassigned</option>
                </select>
              </div>
            </div>

            {loading ? (
              <div className="py-16 text-center text-slate-500 text-sm">Loading queue items...</div>
            ) : filteredRequests.length === 0 ? (
              <div className="py-16 text-center text-slate-500 text-sm">No requests match your filter criteria.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-900/60 text-slate-400 uppercase text-xs font-semibold border-b border-slate-700">
                    <tr>
                      <th className="py-3.5 px-4">ID</th>
                      <th className="py-3.5 px-4">Title</th>
                      <th className="py-3.5 px-4">Priority</th>
                      <th className="py-3.5 px-4">Skill</th>
                      <th className="py-3.5 px-4">Effort</th>
                      <th className="py-3.5 px-4">Assignment Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-700/60">
                    {filteredRequests.map((req) => (
                      <tr key={req.id} className="hover:bg-slate-700/30 transition-colors">
                        <td className="py-4 px-4 font-mono font-medium text-slate-300">{req.id}</td>
                        <td className="py-4 px-4 text-white font-medium max-w-xs truncate" title={req.title}>{req.title}</td>
                        <td className="py-4 px-4">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-md text-xs font-bold ${
                              req.priority === 1
                                ? 'bg-rose-950 text-rose-300 border border-rose-800'
                                : req.priority === 2
                                ? 'bg-amber-950 text-amber-300 border border-amber-800'
                                : 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                            }`}
                          >
                            P{req.priority}
                          </span>
                        </td>
                        <td className="py-4 px-4 uppercase text-xs font-mono font-semibold text-slate-400">{req.skill}</td>
                        <td className="py-4 px-4 text-slate-300">{req.effortPoints} pts</td>
                        <td className="py-4 px-4">
                          {req.assignedAgentId ? (
                            <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium bg-blue-950 text-blue-300 border border-blue-800">
                              Assigned: <strong className="ml-1 text-white">{agents.find((a) => a.id === req.assignedAgentId)?.name || req.assignedAgentId}</strong>
                            </span>
                          ) : req.unassignedReason ? (
                            <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium bg-orange-950 text-orange-300 border border-orange-800">
                              Unassigned: <strong className="ml-1 text-white">{req.unassignedReason}</strong>
                            </span>
                          ) : (
                            <span className="text-slate-500 text-xs italic">Pending Run</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

        </div>
      </div>
    </main>
  );
}