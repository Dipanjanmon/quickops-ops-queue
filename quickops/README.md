# QuickOps Ops Queue

QuickOps is a request management and assignment system that distributes incoming tasks among a team of agents based on their skills, available capacity, and request priority.

The idea behind this project is straightforward: when multiple requests arrive, how do we decide which one should be handled first and who should handle it?

Instead of assigning tasks manually, QuickOps uses a deterministic assignment algorithm. It considers the priority of each request, checks whether an agent has the required skill, and verifies that the agent has enough remaining capacity before making an assignment.

The application also provides a web interface to create requests, monitor workloads, filter the queue, and run the assignment process.

## How it works

Every request contains a priority, a required skill, and an estimated effort. Every agent has a fixed capacity and a list of skills they can handle.

When the assignment process runs, QuickOps:

1. Sorts pending requests by priority, creation time, and request ID.
2. Finds agents who have the skill required by each request.
3. Checks whether those agents have enough remaining capacity.
4. Selects the eligible agent with the highest remaining capacity.
5. Uses the agent ID as a tie-breaker when multiple agents have equal capacity.

If a request cannot be assigned, the system keeps it in the queue and records why the assignment failed.

The important part is that the assignment process is deterministic. Given the same initial data and conditions, it follows the same rules and produces the same results.

## Tech Stack

| Technology | Purpose |
|---|---|
| Next.js (App Router) | Frontend and backend application |
| TypeScript | Application logic and type safety |
| Tailwind CSS | Styling |
| SQLite | Persistent data storage |
| better-sqlite3 | SQLite database access |
| Next.js Route Handlers | REST API |
| Node.js Test Suite / Jest | Testing |

## Project Structure

The application is organized around three main responsibilities:

- **Request management:** Creating requests, retrieving queue data, and applying filters.
- **Agent management:** Maintaining agent information, skills, capacity, and assigned workloads.
- **Assignment engine:** Processing pending requests and deciding which agent should receive each task.

The frontend communicates with the backend through API endpoints, while the database maintains the application data.

## Agent Capacity Pool

The system starts with three agents. Each has a maximum capacity of four effort points.

| Agent ID | Name | Capacity | Skills |
|---|---|---:|---|
| A1 | Anika | 4 | API, UI |
| A2 | Dev | 4 | API, DATA |
| A3 | Mira | 4 | UI, DATA |

An agent cannot receive work that would exceed their maximum capacity. Only agents with the required skill are considered during assignment.

## Data Models

### Agent

An agent represents a team member who can handle requests based on their skills and available capacity.

```typescript
interface Agent {
  id: string;
  name: string;
  capacity: number;
  skills: string[];
}
```

### Request

A request represents an individual task waiting to be assigned.

```typescript
interface Request {
  id: string;
  title: string;
  priority: "P1" | "P2" | "P3";
  skill: string;
  effort: number;
  status: "Assigned" | "Unassigned";
  assignedAgentId?: string | null;
  unassignedReason?: "no_matching_skill" | "no_capacity" | null;
  createdAt: string;
}
```

## Assignment Logic

This is the central part of QuickOps. The assignment engine follows a fixed sequence of rules rather than making arbitrary assignment decisions.

### 1. Request ordering

Only requests with `Unassigned` status are considered.

Before processing, requests are sorted using the following order:

| Priority | Rule |
|---|---|
| First | Priority: P1 before P2 before P3 |
| Second | Creation timestamp: oldest request first |
| Third | Request ID: alphabetical ascending |

This ensures that higher-priority work is considered before lower-priority work. Requests with the same priority are processed in the order they were created.

### 2. Finding eligible agents

For each request, the system first checks which agents have the required skill.

If no agent has that skill, the request remains unassigned with the reason:

`no_matching_skill`

If matching agents exist, the algorithm moves to the capacity check.

### 3. Checking available capacity

Remaining capacity is calculated by subtracting the effort of currently assigned requests from the agent's total capacity.

**Remaining Capacity = Total Capacity − Assigned Workload**

An agent is eligible only when their remaining capacity is greater than or equal to the effort required by the request.

If no matching agent has enough capacity, the request remains unassigned with the reason:

`no_capacity`

### 4. Selecting an agent

When multiple agents are eligible, the algorithm selects the one with the highest remaining capacity.

If two or more agents have the same remaining capacity, the agent with the lowest ID is selected.

For example, if A1 and A2 both have three points available, A1 is selected.

This selection rule helps distribute work consistently without relying on random decisions.

## Seed Data and Expected Results

The following table shows the expected queue state after running the assignment engine against the supplied seed data.

| ID | Request | Priority | Skill | Effort | Status | Result |
|---|---|---|---|---:|---|---|
| R101 | Production API timeout | P1 | API | 3 | Assigned | Anika (A1) |
| R102 | Dashboard layout broken | P2 | UI | 2 | Assigned | Mira (A3) |
| R103 | Daily export failing | P1 | DATA | 2 | Assigned | Dev (A2) |
| R104 | Add API filter | P3 | API | 1 | Assigned | Dev (A2) |
| R105 | Security review request | P1 | SECURITY | 1 | Unassigned | `no_matching_skill` |
| R106 | API retry handling | P1 | API | 3 | Unassigned | `no_capacity` |
| R107 | Mobile navigation issue | P2 | UI | 2 | Assigned | Mira (A3) |
| R108 | Data cleanup field mapping | P3 | DATA | 3 | Unassigned | `no_capacity` |
| R109 | Export data cleanup | P3 | DATA | 1 | Assigned | Dev (A2) |

The system distinguishes between two reasons for an unsuccessful assignment:

- `no_matching_skill`: No agent has the required skill.
- `no_capacity`: Matching agents exist, but none have enough remaining capacity.

## API Endpoints

The backend exposes the following endpoints through Next.js Route Handlers.

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/agents` | Returns the agent capacity pool and current workloads. |
| GET | `/api/requests` | Returns requests, with optional priority and status filters. |
| POST | `/api/requests` | Creates a new request after server-side validation. |
| POST | `/api/assign` | Runs the assignment algorithm on unassigned requests. |
| POST | `/api/reset` | Resets the application queue. |

### Creating a request

**POST `/api/requests`**

Example request body:

```json
{
  "title": "Fix API timeout bug",
  "priority": "P1",
  "skill": "API",
  "effort": 1
}
```

The server validates the submitted request before creating it.

### Retrieving requests

**GET `/api/requests`**

Optional query filters:

```http
GET /api/requests?priority=P1
GET /api/requests?status=Unassigned
```

### Running the assignment engine

**POST `/api/assign`**

This endpoint executes the assignment process across all currently unassigned requests.

## Running Locally

### Requirements

- Node.js 18 or later
- npm or yarn
- Git

### Installation

Clone the repository:

```bash
git clone https://github.com/your-username/quickops-queue.git
```

Move into the project directory:

```bash
cd quickops-queue
```

Install the dependencies:

```bash
npm install
```

Start the development server:

```bash
npm run dev
```

Open the application:

```text
http://localhost:3000
```

### Running tests

To execute the test suite:

```bash
npm test
```

## Using the Application

Once the application is running, the typical workflow is:

1. Check the capacity pool to understand which agents are available and what skills they support.
2. Create requests with the appropriate priority, required skill, and effort points.
3. Review the request queue and use filters to find specific requests.
4. Run the assignment engine to process pending requests.
5. Review the results to see which agents received tasks and which requests could not be assigned.

The queue provides visibility into both successful assignments and requests that still need attention.

---

## Project Goal

QuickOps was built to explore how a rule-based task assignment system can handle workload distribution in a predictable way.

The focus is not just assigning a request to an available person. It is about considering priority, skill compatibility, and capacity together, while keeping the decision process transparent and repeatable.

**The goal is simple: make task assignment consistent, explainable, and easier to manage.**