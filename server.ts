import "dotenv/config";
import express from "express";
import path from "path";
import { GoogleGenAI } from "@google/genai";
import { createServer as createViteServer } from "vite";
import { spawn, ChildProcess } from "child_process";
import readline from "readline";
import { Resend } from 'resend';

type BatteryRow = {
  Cycle: number;
  Voltage: number;
  Current: number;
  Temperature: number;
  Capacity: number;
  Internal_Resistance: number;
  Charge_Time: number;
  Discharge_Time: number;
  Ambient_Temperature: number;
};

const REQUIRED_COLUMNS = [
  "Cycle",
  "Voltage",
  "Current",
  "Temperature",
  "Capacity",
  "Internal_Resistance",
  "Charge_Time",
  "Discharge_Time",
  "Ambient_Temperature",
] as const;

const SAMPLE_CSV = `${REQUIRED_COLUMNS.join(",")}
1,3.68,2.32,30.68,100.04,0.01535,97.3,107.46,24.46
25,3.67,2.44,31.82,98.83,0.01703,94.7,107.66,25.2
50,3.66,2.51,33.12,97.81,0.01891,92.8,106.44,26.1
75,3.64,2.62,34.27,96.45,0.02063,91.1,105.2,27.3
100,3.62,2.49,33.91,95.2,0.02245,90.4,103.9,26.8
125,3.61,2.58,35.38,93.78,0.02402,88.2,102.5,28.4
150,3.6,2.66,36.11,92.5,0.02612,86.9,100.8,29.2
175,3.58,2.7,35.64,91.28,0.02813,85.8,99.4,28.9
200,3.585,2.541,30.29,90.43,0.02905,85.02,96.01,23.38`;

function parseCsvLine(line: string) {
  const values: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let index = 0; index < line.length; index++) {
    const char = line[index];
    const next = line[index + 1];

    if (char === '"' && next === '"') {
      current += '"';
      index++;
    } else if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === "," && !inQuotes) {
      values.push(current.trim());
      current = "";
    } else {
      current += char;
    }
  }

  values.push(current.trim());
  return values;
}

function parseBatteryCsv(csvText: string): BatteryRow[] {
  const lines = csvText
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    throw new Error("CSV must include a header row and at least one data row.");
  }

  const headers = parseCsvLine(lines[0]);
  const missingColumns = REQUIRED_COLUMNS.filter((column) => !headers.includes(column));

  if (missingColumns.length > 0) {
    throw new Error(`Missing required columns: ${missingColumns.join(", ")}`);
  }

  return lines.slice(1).map((line, rowIndex) => {
    const values = parseCsvLine(line);
    const row = Object.fromEntries(headers.map((header, index) => [header, values[index]]));
    const parsed = Object.fromEntries(
      REQUIRED_COLUMNS.map((column) => [column, Number(row[column])])
    ) as BatteryRow;

    const invalidColumn = REQUIRED_COLUMNS.find((column) => !Number.isFinite(parsed[column]));
    if (invalidColumn) {
      throw new Error(`Invalid numeric value for ${invalidColumn} on row ${rowIndex + 2}.`);
    }

    return parsed;
  });
}

function average(values: number[]) {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function analyzeBatteryRows(rows: BatteryRow[]) {
  const sortedRows = [...rows].sort((a, b) => a.Cycle - b.Cycle);
  const first = sortedRows[0];
  const latest = sortedRows[sortedRows.length - 1];
  const baselineCapacity = Math.max(first.Capacity, 100);
  const soh = clamp((latest.Capacity / baselineCapacity) * 100, 0, 100);
  const latestCycle = latest.Cycle;
  const highTempShare = sortedRows.filter((row) => row.Temperature >= 35).length / sortedRows.length;
  const highCurrentShare = sortedRows.filter((row) => Math.abs(row.Current) >= 2.6).length / sortedRows.length;
  const avgTemp = average(sortedRows.map((row) => row.Temperature));
  const avgAmbientTemp = average(sortedRows.map((row) => row.Ambient_Temperature));
  const resistanceGrowth = ((latest.Internal_Resistance - first.Internal_Resistance) / first.Internal_Resistance) * 100;
  const chargeDischargeImbalance = Math.abs(
    average(sortedRows.map((row) => row.Charge_Time)) - average(sortedRows.map((row) => row.Discharge_Time))
  );
  const degradationPerCycle = Math.max((baselineCapacity - latest.Capacity) / Math.max(latestCycle - first.Cycle, 1), 0.01);
  const rul = Math.max(0, Math.round((latest.Capacity - 80) / degradationPerCycle));
  const healthScore = Math.round(
    clamp(
      soh - highTempShare * 8 - highCurrentShare * 6 - clamp(resistanceGrowth / 12, 0, 8),
      0,
      100
    )
  );
  const riskLevel = healthScore >= 80 ? "Low" : healthScore >= 60 ? "Medium" : "High";

  const factors = [
    { name: "Internal Resistance Growth", raw: Math.max(resistanceGrowth, 0) },
    { name: "Average Operating Temperature", raw: Math.max(avgTemp - 25, 0) * 4 },
    { name: "High Current Events", raw: highCurrentShare * 100 },
    { name: "Capacity Fade Rate", raw: degradationPerCycle * 1000 },
    { name: "Ambient Heat Exposure", raw: Math.max(avgAmbientTemp - 24, 0) * 4 },
  ];
  const totalFactor = factors.reduce((sum, factor) => sum + factor.raw, 0) || 1;
  const featureImportance = factors
    .map((factor) => ({ name: factor.name, value: Math.round((factor.raw / totalFactor) * 100) }))
    .sort((a, b) => b.value - a.value);
  const totalImportance = featureImportance.reduce((sum, factor) => sum + factor.value, 0);
  if (featureImportance[0]) {
    featureImportance[0].value += 100 - totalImportance;
  }

  const targetPoints = 60;
  const sampleEvery = Math.max(1, Math.floor(sortedRows.length / targetPoints));

  // Build per-cycle trajectory (SoH + simple linear RUL)
  const baselineForTraj = average(sortedRows.slice(0, Math.min(5, sortedRows.length)).map((r) => r.Capacity));
  const batteryTrajectories = sortedRows.map((row, i) => {
    const trajSoh = clamp((row.Capacity / baselineForTraj) * 100, 0, 110);
    const priorRows = sortedRows.slice(0, i + 1);
    let rul_traj = sortedRows.length - i;
    if (priorRows.length >= 2) {
      const xs = priorRows.map((r) => r.Cycle);
      const ys = priorRows.map((r) => r.Capacity);
      const mx = average(xs);
      const my = average(ys);
      let num = 0; let denom = 0;
      for (let j = 0; j < xs.length; j++) { num += (xs[j]-mx)*(ys[j]-my); denom += (xs[j]-mx)**2; }
      const slope = denom === 0 ? 0 : num / denom;
      if (slope < 0) {
        const intercept = my - slope * mx;
        rul_traj = Math.max(0, Math.round(((baselineForTraj * 0.8) - intercept) / slope - row.Cycle));
      }
    }
    return { batteryLabel: "Uploaded", cycle: row.Cycle, capacity: row.Capacity, soh: Number(trajSoh.toFixed(2)), rul: rul_traj };
  });

  // Horizon evaluation proxy (rolling SoH std at different windows)
  const sohValues = batteryTrajectories.map((t) => t.soh);
  function rollingStd(vals: number[], w: number) {
    if (vals.length < w) return 0;
    const stds: number[] = [];
    for (let i = 0; i <= vals.length - w; i++) {
      const sl = vals.slice(i, i+w);
      const m = average(sl);
      stds.push(Math.sqrt(sl.reduce((s,v) => s+(v-m)**2, 0)/sl.length));
    }
    return average(stds);
  }
  return {
    soh: Number(soh.toFixed(1)),
    rul,
    healthScore,
    riskLevel,
    capacityData: sortedRows
      .filter((_, index) => index % sampleEvery === 0 || index === sortedRows.length - 1)
      .map((row) => ({ cycle: row.Cycle, capacity: Number(row.Capacity.toFixed(2)) })),
    featureImportance,
    recentCyclesData: sortedRows.slice(-20).map((row) => ({
      cycle: row.Cycle,
      voltage: Number(row.Voltage.toFixed(3)),
      temperature: Number(row.Temperature.toFixed(2)),
    })),
    topFactor: featureImportance[0]?.name ?? "Capacity Fade Rate",
    batteryTrajectories,
    totalCycles: sortedRows.length,
    batteryCount: 1,
    analysisLabel: `Uploaded — ${sortedRows.length} Cycles`,
  };
}


async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: "10mb" }));

  // API route for generating explanations
  app.post("/api/recommendation-explanation", async (req, res) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        return res.status(500).json({ error: "GEMINI_API_KEY environment variable is required" });
      }

      const ai = new GoogleGenAI({ apiKey });
      const { recommendation, impact, context } = req.body;

      const prompt = `
        You are an AI battery management assistant providing actionable insights for EV fleet managers.
        You need to explain a recommendation for a specific battery pack. 
        Write a concise, 2-3 sentence plain-English explanation of why this specific recommendation matters for this battery.
        Do not use complicated ML jargon; write it for a fleet manager.
        
        Battery Context:
        - State of Health (SoH): ${context.soh}%
        - Remaining Useful Life: ${context.rul} cycles
        - Overall Health Score: ${context.healthScore}/100
        - Top contributing factor: ${context.topFactor}
        
        Recommendation: ${recommendation}
        Expected Impact: ${impact}
        
        Explain why this matters and how it leads to the expected impact.
      `;

      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: prompt,
      });

      res.json({ explanation: response.text });
    } catch (error) {
      res.json({ explanation: "This recommendation targets the specific degradation patterns observed in this battery pack. Adhering to this guidance directly mitigates the primary factors driving capacity fade and extends operational lifespan." });
    }
  });

  app.post("/api/analyze-battery-csv", express.text({ type: ["text/csv", "text/plain"], limit: "10mb" }), async (req, res) => {
    try {
      const csvText = typeof req.body === "string" ? req.body : "";
      const rows = parseBatteryCsv(csvText);
      const analysis = analyzeBatteryRows(rows);
      
      const original_classical_soh = analysis.soh;
      
      const latestCycle = [...rows].sort((a, b) => a.Cycle - b.Cycle).pop();
      let quantum_prediction = null;
      if (latestCycle) {
        // The QNN was trained on raw NASA data, but the dashboard uses different units.
        // We must convert the frontend units to match the scaler's expectations:
        // - Capacity: Dashboard uses % (~100), QNN expects Ah (~2.0)
        // - Current: Dashboard uses positive values, QNN expects negative discharge current
        // - Charge/Discharge Time: Dashboard uses minutes, QNN expects seconds
        const qnnFeatures = {
          ...latestCycle,
          Capacity: (latestCycle.Capacity / 100) * 2.0,
          Current: -Math.abs(latestCycle.Current),
          Charge_Time: latestCycle.Charge_Time * 60,
          Discharge_Time: latestCycle.Discharge_Time * 60,
        };
        quantum_prediction = await predictQuantumSoH(qnnFeatures);
        
        // Recompute downstream metrics based on the quantum SoH
        const q_soh = clamp(quantum_prediction, 0, 100);
        const sortedRows = [...rows].sort((a, b) => a.Cycle - b.Cycle);
        const first = sortedRows[0];
        const baselineCapacity = Math.max(first.Capacity, 100);
        const quantumCapacity = (q_soh / 100) * baselineCapacity;
        
        const degradationPerCycle = Math.max((baselineCapacity - quantumCapacity) / Math.max(latestCycle.Cycle - first.Cycle, 1), 0.01);
        const rul = Math.max(0, Math.round((quantumCapacity - 80) / degradationPerCycle));
        
        const highTempShare = sortedRows.filter((row) => row.Temperature >= 35).length / sortedRows.length;
        const highCurrentShare = sortedRows.filter((row) => Math.abs(row.Current) >= 2.6).length / sortedRows.length;
        const resistanceGrowth = ((latestCycle.Internal_Resistance - first.Internal_Resistance) / first.Internal_Resistance) * 100;
        
        const healthScore = Math.round(
          clamp(q_soh - highTempShare * 8 - highCurrentShare * 6 - clamp(resistanceGrowth / 12, 0, 8), 0, 100)
        );
        const riskLevel = healthScore >= 80 ? "Low" : healthScore >= 60 ? "Medium" : "High";
        
        analysis.soh = q_soh;
        analysis.rul = rul;
        analysis.healthScore = healthScore;
        analysis.riskLevel = riskLevel as "Low" | "Medium" | "High";
      }
      
      res.json({
        ...analysis,
        classical_prediction: original_classical_soh,
        quantum_prediction,
        model_used: quantum_prediction !== null ? "Hybrid QNN & Classical Heuristics" : "Classical Heuristics",
        quantum_specs: qnnSpecs
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to analyze uploaded CSV.";
      res.status(400).json({ error: message });
    }
  });

  app.get("/api/analyze-sample", (_req, res) => {
    try {
      res.json(analyzeBatteryRows(parseBatteryCsv(SAMPLE_CSV)));
    } catch (error) {
      res.status(500).json({ error: "Unable to analyze the sample dataset." });
    }
  });

  app.post("/api/send-report", async (req, res) => {
    try {
      const apiKey = process.env.RESEND_API_KEY;
      const recipientEmail = process.env.REPORT_RECIPIENT_EMAIL;
      if (!apiKey || !recipientEmail) {
        return res.status(500).json({ error: "RESEND_API_KEY and REPORT_RECIPIENT_EMAIL must be set in .env" });
      }

      const { battery_id, pdf_base64 } = req.body;
      if (!pdf_base64) {
        return res.status(400).json({ error: "pdf_base64 is required" });
      }

      const batteryLabel = battery_id || "EV-204";
      const dateStr = new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });

      const resend = new Resend(apiKey);
      await resend.emails.send({
        from: "QBIP Reports <onboarding@resend.dev>",
        to: recipientEmail,
        subject: `QBIP Battery Report — ${batteryLabel} — ${dateStr}`,
        html: `
          <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; background: #f8fafc; padding: 32px;">
            <div style="background: #0f172a; padding: 24px 32px; border-radius: 12px 12px 0 0;">
              <h1 style="margin: 0; color: #fff; font-size: 20px;">QBIP — Battery Health Report</h1>
              <p style="margin: 8px 0 0; color: #94a3b8; font-size: 13px;">${batteryLabel} | Generated ${dateStr}</p>
            </div>
            <div style="background: #fff; padding: 24px 32px; border: 1px solid #e2e8f0; border-top: none; border-radius: 0 0 12px 12px;">
              <p style="color: #334155; font-size: 14px; line-height: 1.6;">Your battery health report is attached as a PDF. This report includes the full analysis summary, top contributing degradation factors, and recommended actions.</p>
              <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
              <p style="color: #64748b; font-size: 12px;">Generated by QBIP — Quantum Battery Intelligence Platform · Prototype Demo</p>
            </div>
          </div>
        `,
        attachments: [
          {
            filename: `QBIP-${batteryLabel.replace(/[^a-z0-9]+/gi, "-")}-Report.pdf`,
            content: pdf_base64,
          },
        ],
      });

      res.json({ success: true });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to send email";
      console.error("Resend email error:", message);
      res.status(500).json({ error: message });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

let qnnProcess: ChildProcess | null = null;
let qnnResolvers: Array<(result: any) => void> = [];
let qnnSpecs: any = null;

function startQNNProcess() {
  qnnProcess = spawn("python", ["qnn_wrapper.py"]);
  
  if (!qnnProcess.stdout) return;
  const rl = readline.createInterface({ input: qnnProcess.stdout });
  rl.on("line", (line) => {
    try {
      const data = JSON.parse(line);
      if (data.status === "ready") {
        console.log("QNN process is ready.");
        if (data.specs) {
          qnnSpecs = data.specs;
          console.log("QNN Specs loaded:", qnnSpecs);
        }
      } else if (qnnResolvers.length > 0) {
        const resolve = qnnResolvers.shift();
        if (resolve) resolve(data);
      }
    } catch (err) {
      console.error("Failed to parse QNN output:", line);
    }
  });

  qnnProcess.stderr?.on("data", (data) => {
    console.error(`QNN Error: ${data}`);
  });

  qnnProcess.on("exit", (code) => {
    console.log(`QNN process exited with code ${code}`);
    qnnProcess = null;
    while(qnnResolvers.length > 0) {
      const resolve = qnnResolvers.shift();
      if(resolve) resolve({status: "error", message: "QNN process exited"});
    }
  });
}

async function predictQuantumSoH(features: any): Promise<number | null> {
  if (!qnnProcess) {
    return null;
  }
  return new Promise((resolve) => {
    qnnResolvers.push((result) => {
      if (result.status === "success" && typeof result.prediction === "number") {
        resolve(result.prediction);
      } else {
        console.error("QNN prediction failed:", result.message);
        resolve(null);
      }
    });
    try {
      console.log("Sending features to QNN:", JSON.stringify(features));
      qnnProcess.stdin?.write(JSON.stringify(features) + "\n");
    } catch (e) {
      console.error("Failed to write to QNN process stdin");
      resolve(null);
    }
  });
}

startQNNProcess();
startServer();
