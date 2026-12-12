# Company Research AI Agent

A full-stack MERN business intelligence application that researches companies using **Tavily Live Search**, synthesizes grounded reports using **Google Gemini**, enforces a deterministic **Evidence & Hallucination Guard**, stores reports in **MongoDB**, exports **PDF / CSV / JSON**, supports **CSV batch research (up to 5 companies)**, and integrates with **Meta WhatsApp Cloud API** (with an interactive **Webhook Simulator** fallback).

---

## 1. Architecture Overview

```text
React + Vite + Tailwind (Frontend, :5173)
        │
        ▼  Axios / Fetch NDJSON Stream
Express.js Modular API (Backend, :5000)
  ├── /api/health           → MongoDB & route readiness diagnostics
  ├── /api/research         → Single-company pipeline, history, CRUD
  ├── /api/research/batch   → Multer CSV upload (max 5) + NDJSON progress stream
  ├── /api/export           → PDF (PDFKit), CSV, JSON report exports
  └── /api/whatsapp         → Meta Cloud API send/webhook + Simulator mode
        │
        ├──► searchService.js      (Tavily 8-dimension live web search)
        ├──► aiService.js          (Gemini structured JSON synthesis)
        ├──► evidenceValidator.js  (URL allowlist + numeric/contact guard)
        └──► Research.js           (Mongoose persistence in MongoDB)
```

### Project Structure

```text
company-research-agent/
├── backend/
│   ├── src/
│   │   ├── config/db.js
│   │   ├── controllers/
│   │   │   ├── batchResearchController.js
│   │   │   ├── exportController.js
│   │   │   ├── healthController.js
│   │   │   ├── researchController.js
│   │   │   └── whatsappController.js
│   │   ├── middleware/
│   │   │   ├── errorHandler.js
│   │   │   ├── notFound.js
│   │   │   └── validateRequest.js
│   │   ├── models/Research.js
│   │   ├── routes/
│   │   │   ├── batchResearchRoutes.js
│   │   │   ├── exportRoutes.js
│   │   │   ├── healthRoutes.js
│   │   │   ├── researchRoutes.js
│   │   │   └── whatsappRoutes.js
│   │   ├── services/
│   │   │   ├── aiService.js
│   │   │   ├── exportService.js
│   │   │   ├── researchService.js
│   │   │   ├── searchService.js
│   │   │   └── whatsappService.js
│   │   ├── utils/
│   │   │   ├── AppError.js
│   │   │   ├── apiResponse.js
│   │   │   ├── asyncHandler.js
│   │   │   ├── csvParser.js
│   │   │   └── evidenceValidator.js
│   │   ├── app.js
│   │   └── server.js
│   ├── .env.example
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── api/
│   │   │   ├── axios.js
│   │   │   └── researchApi.js
│   │   ├── components/
│   │   │   ├── CompanySearch.jsx
│   │   │   ├── Dashboard.jsx
│   │   │   ├── EvidenceList.jsx
│   │   │   ├── Navbar.jsx
│   │   │   ├── ResearchHistory.jsx
│   │   │   ├── Settings.jsx
│   │   │   ├── Sidebar.jsx
│   │   │   ├── StatCard.jsx
│   │   │   └── WhatsAppIntegration.jsx
│   │   ├── App.jsx
│   │   ├── index.css
│   │   └── main.jsx
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   └── vite.config.js
└── README.md
```

---

## 2. Installation Guide

### Prerequisites
- **Node.js** v20+ (tested on v22.17.1) and **npm**
- **MongoDB** (local MongoDB Community Server or MongoDB Atlas URI)
- API Keys:
  - **Tavily API Key** (`TAVILY_API_KEY`) for live web search
  - **Google Gemini API Key** (`GEMINI_API_KEY`) for report synthesis
  - *(Optional)* **Meta WhatsApp Cloud API** credentials (`WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET`) — if omitted, the app runs in **Simulator Mode** automatically.

### Step 1: Install Backend Dependencies
```bash
cd company-research-agent/backend
npm install
```

### Step 2: Install Frontend Dependencies
```bash
cd company-research-agent/frontend
npm install
```

---

## 3. Environment Variables (`.env.example`)

### Backend (`backend/.env`)
Copy `backend/.env.example` to `backend/.env`:
```env
PORT=5000
NODE_ENV=development
MONGO_URI=mongodb://localhost:27017/company-research-agent
CLIENT_URL=http://localhost:5173

TAVILY_API_KEY=your_tavily_api_key_here
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-3.5-flash-lite

WHATSAPP_ACCESS_TOKEN=your_meta_whatsapp_access_token_here
WHATSAPP_PHONE_NUMBER_ID=your_whatsapp_phone_number_id_here
WHATSAPP_VERIFY_TOKEN=your_webhook_verify_token_here
WHATSAPP_APP_SECRET=your_meta_app_secret_here
WHATSAPP_API_VERSION=v21.0
```

### Frontend (`frontend/.env`)
Copy `frontend/.env.example` to `frontend/.env`:
```env
VITE_API_BASE_URL=http://localhost:5000/api
```

---

## 4. Running Locally & Demo Instructions

Start **Backend** (Terminal 1):
```bash
cd company-research-agent/backend
npm run dev
```

Start **Frontend** (Terminal 2):
```bash
cd company-research-agent/frontend
npm run dev
```

Open `http://localhost:5173` in your browser:
1. **Dashboard (`/`)**: View total companies researched, B2B / B2C / Both KPIs, distribution donut chart, and recent reports.
2. **New Research (`/new-research`)**:
   - **Single Company**: Enter a company name (and optional website) and click **Research Company**.
   - **Batch CSV**: Upload a `.csv` with up to 5 companies (`company_name,website`) and watch live per-company progress, then export results as CSV or JSON.
3. **Research History (`/history`)**: Search, filter by B2B/B2C/Both, expand any row to inspect **Verified** (Green), **Inferred** (Orange), and **Not found** (Gray) evidence badges with original source links, download **PDF / CSV / JSON**, or delete records.
4. **WhatsApp Integration (`/whatsapp`)**: Use the **Webhook Simulator** to send a company name message, trigger the backend pipeline, and view simulated incoming/outgoing messages.

---

## 5. API Documentation

Base URL: `http://localhost:5000/api`

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/health` | Server health, MongoDB state, and available endpoint groups |
| `POST` | `/research` | Runs Tavily + Gemini + Evidence Guard + saves to MongoDB (or saves a completed payload directly) |
| `GET` | `/research/history` | Paginated history (`?businessType=B2B&search=...&page=1&limit=20`) + aggregate stats |
| `GET` | `/research/:id` | Fetch single research report by MongoDB ObjectId |
| `DELETE` | `/research/:id` | Delete a research report by MongoDB ObjectId |
| `POST` | `/research/batch` | Upload `.csv` (`multipart/form-data` field `file`) or `{ csvText }` / `{ companies }` (max 5). Add `?stream=true` for NDJSON progress |
| `GET` | `/export/:id/pdf` | Download formatted PDF report |
| `GET` | `/export/:id/csv` | Download structured CSV report |
| `GET` | `/export/:id/json` | Download complete JSON report |
| `GET` | `/whatsapp/status` | Returns `{ configured, mode: 'live' \| 'simulator', apiVersion }` (no secrets) |
| `POST` | `/whatsapp/send` | Send or simulate research summary + meeting prep questions (`{ to, reportId \| companyName }`) |
| `GET` | `/whatsapp/webhook` | Meta webhook verification challenge (`hub.mode`, `hub.verify_token`, `hub.challenge`) |
| `POST` | `/whatsapp/webhook` | Receive Meta webhook or `{ simulator: true, from, companyName }` |

---

## 6. Testing Checklist

- [ ] **Health Check**: `GET /api/health` returns `200` with `database: "connected"` and `endpoints`.
- [ ] **Single Company Research**: `POST /api/research` with `TAVILY_API_KEY` & `GEMINI_API_KEY` set returns `201` with `verifiedFacts`, `verificationSummary`, and `aiSuggestions`.
- [ ] **Evidence & Hallucination Guard**: Verify invented URLs, contacts, employee counts, and revenue figures are blocked (`Not found`), while cited facts show `Verified` (Green) or `Inferred` (Orange).
- [ ] **CSV Batch Limit**: Uploading 6 companies returns `400`; uploading 1–5 companies processes each independently without halting on single-company failures.
- [ ] **History & Exports**: Reports appear in **Research History**; **PDF**, **CSV**, and **JSON** downloads open valid files; **Delete** removes records from MongoDB.
- [ ] **WhatsApp Simulator**: Without Meta credentials, `POST /api/whatsapp/webhook` and `POST /api/whatsapp/send` clearly report `simulated: true` and never claim a real message was sent.
- [ ] **Error Handling & Security**: Invalid ObjectIds return `400`, missing reports return `404`, and no API keys or MongoDB credentials appear in logs or frontend responses.

---

## 7. Deployment Instructions

1. **Database (MongoDB Atlas)**:
   - Create a cluster, whitelist your backend host IP, and copy the connection string (`MONGO_URI`).
2. **Backend (Render / Railway / Fly.io)**:
   - Deploy `company-research-agent/backend` with start command `npm start` (`node src/server.js`).
   - Set environment variables: `NODE_ENV=production`, `PORT=5000`, `MONGO_URI`, `CLIENT_URL=https://your-frontend-domain.vercel.app`, `TAVILY_API_KEY`, `GEMINI_API_KEY`, `GEMINI_MODEL=gemini-3.5-flash-lite`, and Meta WhatsApp variables if using live WhatsApp.
3. **Frontend (Vercel / Netlify)**:
   - Deploy `company-research-agent/frontend` with build command `npm run build` and output directory `dist`.
   - Set `VITE_API_BASE_URL=https://your-backend-domain.onrender.com/api`.
   - Configure SPA rewrite rules so client-side React Router routes (`/new-research`, `/history`, `/whatsapp`, `/settings`) resolve to `index.html`.
