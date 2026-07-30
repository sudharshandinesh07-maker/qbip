const fs = require('fs');

async function testApi() {
  const SAMPLE_CSV = `Cycle,Voltage,Current,Temperature,Capacity,Internal_Resistance,Charge_Time,Discharge_Time,Ambient_Temperature
1,3.68,2.32,30.68,100.04,0.01535,97.3,107.46,24.46
25,3.67,2.44,31.82,98.83,0.01703,94.7,107.66,25.2
50,3.66,2.51,33.12,97.81,0.01891,92.8,106.44,26.1
75,3.64,2.62,34.27,96.45,0.02063,91.1,105.2,27.3
100,3.62,2.49,33.91,95.2,0.02245,90.4,103.9,26.8
125,3.61,2.58,35.38,93.78,0.02402,88.2,102.5,28.4
150,3.6,2.66,36.11,92.5,0.02612,86.9,100.8,29.2
175,3.58,2.7,35.64,91.28,0.02813,85.8,99.4,28.9
200,3.585,2.541,30.29,90.43,0.02905,85.02,96.01,23.38`;

  try {
    const response = await fetch('http://localhost:3000/api/analyze-battery-csv', {
      method: 'POST',
      body: SAMPLE_CSV,
      headers: {
        'Content-Type': 'text/csv'
      }
    });
    
    if (!response.ok) {
        console.error("HTTP error:", response.status, await response.text());
        return;
    }
    const data = await response.json();
    console.log("=== PREDICTIONS ===");
    console.log(`Classical SoH: ${data.classical_prediction}%`);
    console.log(`Quantum QNN SoH: ${data.quantum_prediction}%`);
    console.log(`Model Used Flag: ${data.model_used}`);
  } catch (error) {
    console.error("Fetch error:", error.message);
  }
}

testApi();
