# 🚀 Docker Preview Orchestrator

> **An automated Internal Developer Platform (IDP) that spins up isolated preview environments for every GitHub Pull Request.**

Built with **Node.js**, **Docker**, and **Traefik**, this tool simulates how platforms like Vercel or Netlify work under the hood. It listens for GitHub Webhooks, dynamically provisions infrastructure, and routes traffic instantly.

![Preview Orchestrator Dashboard](preview-orchestrator-screenshot.png)

---

## 🏗 Architecture

The system follows an event-driven architecture to bridge the gap between code pushes and live deployments.

```mermaid
graph LR
    A[GitHub Webhook] -- JSON Payload --> B(Ngrok Tunnel)
    B -- Forward Request --> C{Node.js Orchestrator}
    C -- 1. Create Container --> D[Docker Engine]
    C -- 2. Update Config --> E[Traefik Router]
    D -- Host Content --> F[Preview Container]
    E -- Route Request --> F
```

## 🌟 Features

* **⚡ Zero-Touch Provisioning:** Automatically provisions a fresh Nginx environment instantly when a Pull Request is opened or reopened.
* **🔀 Dynamic Routing:** Uses Traefik's file provider to map distinct URLs (e.g., `http://pr-101.localhost`) to specific containers without restarting the router.
* **📦 Data Isolation:** Each environment mounts a unique local volume (`/sites/{id}`), ensuring file systems never overlap between previews.
* **🖥️ Admin Dashboard:** A built-in web UI to visualize active environments, manually spawn test instances, and terminate stale containers.
* **♻️ Lifecycle Management:** Automatically garbage-collects containers and routing rules when a PR is closed to save resources.

## 🛠 Tech Stack

* **Runtime:** Node.js (Express)
* **Container Engine:** Docker & Docker Compose
* **Reverse Proxy:** Traefik v2 (configured for dynamic file watching)
* **Tunneling:** Ngrok (exposes local server to GitHub)
* **Frontend:** Vanilla HTML/JS (Dashboard)

## 📂 Project Structure
```
preview-orchestrator/
├── dynamic_conf.yml    # Traefik routing rules (Auto-updated by Node)
├── server.js           # The "Brain": API & Webhook handler
├── docker-compose.yml  # Infrastructure setup (Traefik)
├── public/             # Dashboard Frontend
│   └── index.html
├── sites/              # Generated content for active PRs
│   ├── pr1/index.html
│   └── pr2/index.html
└── README.md
```

## 🚀 Getting Started

### Prerequisites
* Node.js (v14+)
* Docker Desktop
* Ngrok (for public webhook testing)

### 1. Installation
Clone the repo and install dependencies:

```bash
git clone https://github.com/TouseefQ/preview-orchestrator.git
cd preview-orchestrator
npm install
```

### 2. Start the Infrastructure
Boot up the Traefik router. This runs on port ``80`` and watches for config changes.
```
docker-compose up -d
```

### 3. Start the Orchestrator
Run the Node.js server. This listens on port ``3000`` for API calls and Webhooks.
```
node server.js
```

### 4. Access the Dashboard
Open your browser to http://localhost:3000. You can use this UI to manually spawn and kill environments for testing.

## 📡 Connecting to GitHub (Real Automation)
To make this react to actual Pull Requests, you need to expose your local Node server to the internet.

### 1. Start Ngrok Tunnel:
```
ngrok http 3000
```
Copy the HTTPS URL generated (e.g., ``https://a1b2-c3d4.ngrok-free.app``).

### 2. Configure GitHub Webhook:

* Go to your Repository Settings -> Webhooks.

* Payload URL: ``https://YOUR-NGROK-URL/preview/start``

* Content type: ``application/json``

* Events: Select "Pull requests".

### 3. Test It: Open a new Pull Request in your repo. Watch your terminal—a new environment will spin up automatically!

## 🔧 Troubleshooting
* 404 Not Found on ``pr-*.localhost``:

    * Ensure Traefik is running (``docker ps``).

    * If on Windows, Traefik's file watcher can sometimes lag. Restart Traefik: ``docker-compose restart traefik``.

* Webhook Error (400 Bad Request):

    * Ensure your Node server is running the latest version that supports the GitHub payload format.

* "Container Conflict" Error:

    * The orchestrator tries to prevent duplicates. Use the Dashboard to "Terminate" the old environment before spawning a new one for the same PR ID.