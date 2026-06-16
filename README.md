# TaxPilot AI — Autonomous Tax Compliance Copilot

> **Submitted to the Global AI Hackathon with Qwen Cloud 2026**  
> Track 4: Autopilot Agent (Primary) · Track 1: MemoryAgent (Supporting)

TaxPilot AI is a **production-grade autonomous tax compliance assistant** designed for Nigerian individuals and small/medium enterprises (SMEs). It understands tax obligations, parses government tax notices, drafts formal objection letters, manages compliance workflows, and learns from every interaction using a persistent memory engine — all powered by **Qwen Cloud**.

---

## 🏆 Hackathon Track Coverage

### Track 4: Autopilot Agent
- **End-to-End Workflow Automation**: Automatically generates formal tax response objection drafts when users upload FIRS/LIRS audit notices or demand letters.
- **Ambiguous Input Handling**: Uses a dual-pipeline (PDF text extraction → Qwen LLM extraction with heuristic fallback) to identify TIN, assessment year, principal tax, penalty, and response deadlines.
- **Human-in-the-Loop Checkpoints**: High-risk actions (drafting official objection letters, preparing compliance filings) are marked `PENDING_APPROVAL` and pause the agent until the user explicitly reviews, edits, and approves the draft.

### Track 1: MemoryAgent
- **Episodic & Long-Term Memory**: Extracts and stores business context in real-time from conversations (state of operation, industry, TIN, CAC number, turnover category).
- **Cognitive Retrieval Scoring**: Ranks memories by keyword relevance, importance multiplier (1–5), and recency decay boost before injecting into LLM context.
- **Contextual Forgetting Strategy**: Automatically caps at 25 memory nodes per user, deleting the least important/oldest memories to prevent context pollution in LLM prompt windows.

---

## 🏗️ System Architecture

```mermaid
graph LR
    A[Browser - Next.js UI] -->|HTTPS API Requests| B[Next.js API Layer]
    B -->|JWT Session Auth| C[(SQLite via Prisma ORM)]
    B -->|LLM Inference - qwen-plus| D[Qwen Cloud DashScope API]
    B -->|File Upload - OSS SDK| E[Alibaba Cloud OSS]
    B -->|Memory Read/Write + Forgetting| C
    B -->|Workflow State Machine| C
    D -->|Structured JSON Extraction| B
    E -->|Secure File URL| B
```

---

## ☁️ Alibaba Cloud Integration

TaxPilot AI is designed for **production deployment on Alibaba Cloud**:

| Service | Usage |
|---|---|
| **ECS** (Elastic Compute Service) | Hosts the Node.js / Next.js runtime |
| **OSS** (Object Storage Service) | Stores and archives uploaded PDF/TXT tax notices |
| **RDS** (Relational Database Service) | PostgreSQL for production database (Prisma-compatible) |
| **Qwen Cloud** (DashScope API) | Powers the AI chat engine and document extraction |

**Proof of Alibaba Cloud Integration:** [`src/lib/alibabaCloud.ts`](./src/lib/alibabaCloud.ts) — contains the Node.js OSS SDK upload controller with production credentials support and local-disk fallback.

---

## 🌟 Core Features

| Feature | Description |
|---|---|
| 🔐 Real Authentication | JWT sessions, bcrypt password hashing, HttpOnly cookies |
| 🤖 AI Tax Chat | Ask anything about VAT, CIT, PAYE, WHT with memory-powered personalized answers |
| 🧠 Persistent Memory | 25-node episodic memory with importance scoring and automatic forgetting |
| 📄 Document Center | Upload real PDF/TXT notices → Qwen LLM extracts tax type, amount, deadline, TIN |
| ⚙️ Workflow Engine | Human-in-the-loop approval for all high-risk compliance actions |
| 📋 Audit Logs | Full history of agent actions, memory operations, and user decisions |
| ☁️ Alibaba Cloud OSS | Uploaded documents stored securely in cloud object storage |
| 🔌 Qwen + OpenAI | Configurable LLM backend via Settings or `QWEN_API_KEY` environment variable |

---

## 🛠️ Setup & Installation

### Prerequisites
- Node.js v18+
- npm

### 1. Clone the repository
```bash
git clone https://github.com/YOUR_USERNAME/taxpilot-ai.git
cd taxpilot-ai
```

### 2. Install dependencies
```bash
npm install
```

### 3. Configure environment variables
```bash
cp .env.example .env
```
Edit `.env` and fill in your values:
```env
DATABASE_URL="file:./dev.db"
JWT_SECRET="your-secret-key"

# Qwen Cloud — get key at https://home.qwencloud.com/
QWEN_API_KEY="your-qwen-api-key"

# Alibaba Cloud OSS (optional — falls back to local disk)
ALIBABA_OSS_REGION="oss-cn-hangzhou"
ALIBABA_OSS_ACCESS_KEY_ID=""
ALIBABA_OSS_ACCESS_KEY_SECRET=""
ALIBABA_OSS_BUCKET=""
```

### 4. Initialize database
```bash
npx prisma db push
```

### 5. Run development server
```bash
npm run dev
```
App runs at **http://localhost:3000**

---

## 🔍 Live Demo Walkthrough

1. **Register** a new account with your business type, industry, and Nigerian state
2. **Chat** with TaxPilot AI — ask about "VAT filing deadlines" or "my PAYE obligations in Lagos"
3. **Watch Memory** populate in real-time as the agent learns your business context
4. **Upload a tax notice** (PDF or TXT) in the Document Center — the agent extracts all details via Qwen
5. **Ask the AI** to "draft a reply to the LIRS assessment notice" — a Workflow is created with `PENDING_APPROVAL`
6. **Review and Approve** the objection letter in the Workflows tab
7. Visit **`/api/status`** to verify all systems are live

---

## 🔌 API Endpoints

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| GET | `/api/status` | Public | Health check + live system stats |
| POST | `/api/auth` | Public | Register or Login |
| GET | `/api/auth` | Cookie | Session check |
| DELETE | `/api/auth` | Cookie | Logout |
| POST | `/api/chat` | Cookie | Send message to AI agent |
| GET | `/api/memory` | Cookie | List memory nodes |
| POST | `/api/memory` | Cookie | Add/update a memory node |
| DELETE | `/api/memory?id=` | Cookie | Delete a memory node |
| POST | `/api/documents` | Cookie | Upload & parse a tax notice |
| GET | `/api/documents` | Cookie | List uploaded documents |
| DELETE | `/api/documents?id=` | Cookie | Delete a document |
| GET | `/api/workflows` | Cookie | List compliance workflows |
| POST | `/api/workflows` | Cookie | Approve or reject a draft |

---

## 🗂️ Project Structure

```
src/
├── app/
│   ├── page.tsx              # Full SPA — Auth, Dashboard, Chat, Memory, Documents, Workflows
│   ├── layout.tsx            # Root layout + SEO metadata + Inter font
│   ├── globals.css           # Glassmorphism design system + animations
│   └── api/
│       ├── auth/route.ts     # JWT auth + bcrypt
│       ├── chat/route.ts     # Qwen Agent message handler
│       ├── memory/route.ts   # Memory CRUD + forgetting trigger
│       ├── documents/route.ts # PDF parse + OSS upload + LLM extraction
│       ├── workflows/route.ts # HITL workflow state machine
│       └── status/route.ts   # Public health + feature status
├── lib/
│   ├── agent.ts              # Core Qwen/heuristic tax compliance agent
│   ├── memory.ts             # Episodic memory engine with relevance scoring
│   ├── documentProcessor.ts  # PDF text extraction + LLM/heuristic parsing
│   ├── alibabaCloud.ts       # Alibaba OSS SDK integration
│   └── db.ts                 # Prisma singleton client
└── prisma/
    └── schema.prisma         # User, Memory, Document, Workflow, AuditLog schemas
```

---

## 📝 License

This project is open-source and licensed under the **MIT License** — see [LICENSE](./LICENSE) for details.

---

*Built with ❤️ for the Global AI Hackathon with Qwen Cloud 2026*
