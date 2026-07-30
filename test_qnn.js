const csv150 = `Cycle,Voltage,Current,Temperature,Capacity,Internal_Resistance,Charge_Time,Discharge_Time,Ambient_Temperature
1,3.68,2.32,30.68,100.04,0.01535,97.3,107.46,24.46
150,3.6,2.66,36.11,92.5,0.02612,86.9,100.8,29.2`;

const csv200 = `Cycle,Voltage,Current,Temperature,Capacity,Internal_Resistance,Charge_Time,Discharge_Time,Ambient_Temperature
1,3.68,2.32,30.68,100.04,0.01535,97.3,107.46,24.46
200,3.585,2.541,30.29,90.43,0.02905,85.02,96.01,23.38`;

async function test(csv, name) {
  const resp = await fetch('http://localhost:3000/api/analyze-battery-csv', {
    method: 'POST',
    headers: { 'Content-Type': 'text/csv' },
    body: csv
  });
  const data = await resp.json();
  console.log(name, '-> Classical:', data.classical_prediction, 'Quantum:', data.quantum_prediction);
}

(async () => {
  await test(csv150, '150-cycle');
  await test(csv200, '200-cycle');
})();
