# OpsMind AI — Industrial Knowledge Intelligence Platform

> **ET AI Hackathon 2026 — Problem Statement #8**
> AI for Industrial Knowledge Intelligence: Unified Asset & Operations Brain

OpsMind AI transforms fragmented industrial knowledge scattered across maintenance logs, SOPs, incident reports, inspection records, and equipment manuals into one intelligent operational knowledge layer capable of searching, reasoning, connecting relationships, detecting compliance issues, and supporting maintenance decisions.

---

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                        Frontend                              │
│     React + TypeScript + Custom CSS Design System            │
│  Dashboard │ Documents │ KG │ Copilot │ Compliance │ ...    │
└─────────────────────────┬───────────────────────────────────┘
                          │ REST API
┌─────────────────────────┴───────────────────────────────────┐
│                     FastAPI Backend                           │
│  Auth │ DocEngine │ AI Copilot │ KG │ Compliance │ RCA      │
│  Incidents │ Memory │ Tribal │ Analytics │ Timeline          │
└──────┬──────────────────┬──────────────────┬────────────────┘
       │                  │                  │
  ┌────┴────┐      ┌─────┴─────┐     ┌─────┴─────┐
  │PostgreSQL│      │  ChromaDB  │     │ Gemini AI │
  │  + KG    │      │  Vectors   │     │   2.5     │
  └──────────┘      └───────────┘     └───────────┘
```

## Quick Start

### Prerequisites
- Python 3.12+
- Node.js 20+
- PostgreSQL 16+
- (Optional) Tesseract OCR for scanned PDFs

### 1. Clone & Setup Environment

```bash
cp .env.example .env
# Edit .env with your GEMINI_API_KEY
```

### 2. Start PostgreSQL

```bash
docker compose up postgres -d
```

Or use an existing PostgreSQL instance and update `DATABASE_URL` in `.env`.

### 3. Start Backend

```bash
cd backend
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

### 4. Start Frontend

```bash
cd frontend
npm install
npm run dev
```

### 5. Open Application

Navigate to **http://localhost:5173**

Demo credentials:
- Admin: `admin@opsmind.ai` / `admin123`
- Engineer: `engineer@opsmind.ai` / `engineer123`
- Operator: `operator@opsmind.ai` / `operator123`

---

## 16 Modules

| # | Module | Description |
|---|--------|-------------|
| 1 | Document Intelligence Engine | Multi-format document upload, OCR, chunking, embedding, entity extraction |
| 2 | Knowledge Graph | Auto-generated graph from entities with interactive visualization |
| 3 | Industrial AI Copilot | Evidence-grounded Q&A with confidence scores and source citations |
| 4 | Compliance Intelligence | Automated gap detection against OISD, PESO, Factory Act regulations |
| 5 | Incident Similarity Engine | Vector-based similar incident search with matching scores |
| 6 | Root Cause Analysis Agent | AI-powered RCA with historical correlation |
| 7 | Operational Memory Engine | Searchable organizational experience store |
| 8 | Tribal Knowledge Capture | Field knowledge entry separate from official SOPs |
| 9 | Knowledge Decay Detection | Document freshness scoring and staleness flagging |
| 10 | Version Conflict Detection | Multiple SOP version and conflict identification |
| 11 | Decision Impact Simulator | Equipment failure impact estimation and alternatives |
| 12 | AI Generated Timeline | Equipment event timeline reconstruction |
| 13 | Expert vs Document Confidence | Source type classification in AI answers |
| 14 | Evidence Trail | Full audit log of every AI interaction |
| 15 | Analytics Dashboard | Operational metrics, risk assessment, trend analysis |
| 16 | Responsive Design | Mobile-ready interface with optimized views |

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React, TypeScript, Custom CSS |
| Backend | FastAPI, Python 3.12 |
| Database | PostgreSQL 16 |
| Vector DB | ChromaDB |
| AI | Google Gemini 2.5 Flash |
| Embeddings | SentenceTransformers (all-MiniLM-L6-v2) |
| OCR | pytesseract + pdf2image |
| Auth | JWT + bcrypt |
| Container | Docker Compose |

## API Documentation

Start the backend and visit: **http://localhost:8000/docs** for interactive Swagger documentation.

## Docker Deployment

```bash
docker compose up --build
```

This starts PostgreSQL, backend, and frontend in containers.

## License

Built for ET AI Hackathon 2026.
