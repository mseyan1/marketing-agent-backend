const express = require("express");
const cors = require("cors");

const app = express();
app.use(cors());
app.use(express.json({ limit: "2mb" }));

const VERCEL_TOKEN = process.env.VERCEL_TOKEN;

app.get("/", (req, res) => {
  res.json({ status: "Marketing Agent backend running ✅" });
});

app.post("/deploy", async (req, res) => {
  const { html, businessName } = req.body;

  if (!html || !businessName) {
    return res.status(400).json({ error: "Missing html or businessName" });
  }

  if (!VERCEL_TOKEN) {
    return res.status(500).json({ error: "VERCEL_TOKEN not set on server" });
  }

  try {
    const projectName = businessName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .slice(0, 40) + "-" + Date.now().toString(36);

    // Create deployment
    const deployRes = await fetch("https://api.vercel.com/v13/deployments", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${VERCEL_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        name: projectName,
        files: [{ file: "index.html", data: html }],
        projectSettings: { framework: null },
        target: "production",
      }),
    });

    if (!deployRes.ok) {
      const err = await deployRes.json().catch(() => ({}));
      return res.status(500).json({ error: err?.error?.message || `Vercel error ${deployRes.status}` });
    }

    const deployData = await deployRes.json();
    const deployId = deployData.id;

    // Poll until ready
    for (let i = 0; i < 24; i++) {
      await new Promise((r) => setTimeout(r, 2500));
      const check = await fetch(`https://api.vercel.com/v13/deployments/${deployId}`, {
        headers: { Authorization: `Bearer ${VERCEL_TOKEN}` },
      });
      const checkData = await check.json();
      if (checkData.readyState === "READY") {
        return res.json({ url: `https://${checkData.url}` });
      }
      if (checkData.readyState === "ERROR") {
        return res.status(500).json({ error: "Vercel deployment failed during build." });
      }
    }

    // Timed out polling — return the url anyway, it may still be deploying
    return res.json({ url: `https://${deployData.url}`, note: "Still deploying, check in ~30s" });

  } catch (err) {
    return res.status(500).json({ error: err.message || "Unknown server error" });
  }
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`Backend running on port ${PORT}`));
