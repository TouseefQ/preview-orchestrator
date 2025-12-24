const express = require('express');
const fs = require('fs');
const yaml = require('js-yaml');
const path = require('path');
const { exec } = require('child_process');

const app = express();
app.use(express.json());

// 🟢 SERVE FRONTEND (Dashboard)
app.use(express.static('public'));

// CONFIGURATION
const CONFIG_PATH = path.join(__dirname, 'dynamic_conf.yml');
// ⚠️ IMPORTANT: Ensure this matches your actual network name from "docker network ls"
// It is usually "preview-orchestrator_preview-net" or just "preview-net"
const NETWORK_NAME = 'preview-orchestrator_preview-net'; 

// --- HELPERS ---
function getConfig() {
    try {
        const file = fs.readFileSync(CONFIG_PATH, 'utf8');
        return yaml.load(file) || { http: { routers: {}, services: {} } };
    } catch (e) {
        return { http: { routers: {}, services: {} } };
    }
}

function saveConfig(config) {
    fs.writeFileSync(CONFIG_PATH, yaml.dump(config));
    console.log("📝 Traefik Config updated!");
}

// --- API ENDPOINTS ---

// 1. GET: List active previews
app.get('/api/previews', (req, res) => {
    const config = getConfig();
    const routers = config.http.routers || {};
    const activeIds = Object.keys(routers)
        .filter(key => key.startsWith('router-'))
        .map(key => key.replace('router-', ''));
    res.json(activeIds);
});

// 2. POST: Start Preview (Smart Handler)
app.post('/preview/start', async (req, res) => {
    let prId;

    // SCENARIO A: Request from Dashboard (Simple JSON)
    if (req.body.prId) {
        prId = req.body.prId;
    } 
    // SCENARIO B: Request from GitHub Webhook
    else if (req.body.action === 'opened' || req.body.action === 'reopened') {
        prId = req.body.number; // GitHub sends the ID as "number"
    } 
    // SCENARIO C: Other GitHub events (like labels, comments) -> Ignore them
    else {
        console.log("Ignoring event:", req.body.action);
        return res.status(200).send("Ignoring non-open event");
    }

    if (!prId) return res.status(400).send("Could not determine PR ID");

    const containerName = `pr-${prId}-app`;
    const hostRule = `pr-${prId}.localhost`;

    console.log(`🚀 Request received: Start Preview for PR #${prId}`);

    // --- Create Custom Site Content ---
    const siteDir = path.join(__dirname, 'sites', String(prId));
    if (!fs.existsSync(siteDir)) {
        fs.mkdirSync(siteDir, { recursive: true });
    }
    
    const htmlContent = `
        <div style="font-family: sans-serif; text-align: center; padding: 50px;">
            <h1>🚀 Preview for PR #${prId}</h1>
            <p>This environment was triggered automatically!</p>
            <p style="color: gray;">Container: ${containerName}</p>
        </div>
    `;
    fs.writeFileSync(path.join(siteDir, 'index.html'), htmlContent);

    // --- Prepare Docker Mount Path ---
    const absPath = path.join(process.cwd(), 'sites', String(prId));
    // Cross-platform path fix for Docker volumes
    const dockerVolumePath = absPath.replace(/\\/g, '/').replace(/^([a-zA-Z]):/, (match, char) => `/${char.toLowerCase()}`);

    // --- Run Container ---
    const dockerCmd = `docker run -d --name ${containerName} --network ${NETWORK_NAME} -v "${dockerVolumePath}:/usr/share/nginx/html" nginx:alpine`;

    exec(dockerCmd, (error, stdout, stderr) => {
        if (error) {
            // If the error is NOT just "Container already exists", report it
            if (!stderr.includes("Conflict")) {
                console.error(`❌ Docker Error: ${stderr}`);
                return res.status(500).send("Failed to start container");
            }
            console.log("⚠️ Container already running, updating config anyway...");
        } else {
            console.log(`🐳 Container started: ${containerName}`);
        }

        // --- Update Traefik Config ---
        const config = getConfig();
        config.http.services[`service-${prId}`] = {
            loadBalancer: { servers: [{ url: `http://${containerName}:80` }] }
        };
        config.http.routers[`router-${prId}`] = {
            rule: `Host(\`${hostRule}\`)`,
            service: `service-${prId}`
        };
        saveConfig(config);
        
        res.json({ 
            message: "Preview Environment Created!", 
            url: `http://${hostRule}` 
        });
    });
});

// 3. POST: Stop Preview
app.post('/preview/stop', (req, res) => {
    const { prId } = req.body;
    const containerName = `pr-${prId}-app`;
    console.log(`🛑 Request received: Stop PR #${prId}`);

    exec(`docker rm -f ${containerName}`, () => {
        const config = getConfig();
        if (config.http.routers[`router-${prId}`]) {
            delete config.http.routers[`router-${prId}`];
            delete config.http.services[`service-${prId}`];
            saveConfig(config);
        }
        res.send("Environment destroyed.");
    });
});

app.listen(3000, () => console.log('🤖 Dashboard running at http://localhost:3000'));