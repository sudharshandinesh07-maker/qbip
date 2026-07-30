"""
QBIP Quantum Inference Module
==============================
Loads the already-trained hybrid QNN (weights + scalers produced by
QBIP_Quantum_ML.py) and exposes a single predict_soh() function.

This is the file to paste into Anti-Gravity in place of the classical
model's predict function — NOT the training script. It does no training,
no data aggregation, no plotting. It just loads and runs.

Requires: torch, pennylane, joblib, numpy  (same env you trained in)
Expects three files sitting next to it (or pass paths explicitly):
    qnn_outputs/qnn_model.pt
    qnn_outputs/scaler_X.joblib
    qnn_outputs/scaler_y.joblib
"""

import numpy as np
import torch
import torch.nn as nn
import joblib
import pennylane as qml

MODEL_PATH    = "qnn_outputs/qnn_model.pt"
SCALER_X_PATH = "qnn_outputs/scaler_X.joblib"
SCALER_Y_PATH = "qnn_outputs/scaler_y.joblib"

_checkpoint = None
_model = None
_scaler_X = None
_scaler_y = None
_quantum_circuit = None


class HybridQNN(nn.Module):
    """Must match the architecture in QBIP_Quantum_ML.py exactly."""
    def __init__(self, n_qubits, n_layers, quantum_circuit):
        super().__init__()
        self.n_qubits = n_qubits
        self.pre = nn.Linear(n_qubits, n_qubits, bias=False)
        w_shape = qml.StronglyEntanglingLayers.shape(n_layers=n_layers, n_wires=n_qubits)
        self.q_weights = nn.Parameter(torch.zeros(w_shape))
        self.post = nn.Linear(1, 1)
        self._circuit = quantum_circuit

    def forward(self, x):
        x = torch.tanh(self.pre(x))
        x = (x + 1) / 2 * np.pi
        q_out = torch.stack([self._circuit(x[i], self.q_weights) for i in range(x.shape[0])])
        out = self.post(q_out.float().unsqueeze(1)).squeeze(1)
        return out


def _build_circuit(n_qubits, n_layers):
    dev = qml.device("default.qubit", wires=n_qubits)

    @qml.qnode(dev, interface="torch", diff_method="backprop")
    def circuit(inputs, weights):
        qml.AngleEmbedding(inputs, wires=range(n_qubits), rotation="Y")
        qml.Hadamard(wires=0)
        qml.CNOT(wires=[0, 1])
        qml.StronglyEntanglingLayers(weights, wires=range(n_qubits))
        return qml.expval(qml.PauliZ(0))

    return circuit


def load_model(model_path=MODEL_PATH, scaler_x_path=SCALER_X_PATH, scaler_y_path=SCALER_Y_PATH):
    """Call this once at app startup (not per-request)."""
    global _checkpoint, _model, _scaler_X, _scaler_y, _quantum_circuit

    _checkpoint = torch.load(model_path, map_location="cpu")
    n_qubits = _checkpoint["n_qubits"]
    n_layers = _checkpoint["n_layers"]

    _quantum_circuit = _build_circuit(n_qubits, n_layers)
    _model = HybridQNN(n_qubits, n_layers, _quantum_circuit)
    _model.load_state_dict(_checkpoint["state_dict"])
    _model.eval()

    _scaler_X = joblib.load(scaler_x_path)
    _scaler_y = joblib.load(scaler_y_path)
    return _model


def predict_soh(feature_dict: dict) -> float:
    """
    feature_dict: e.g. (matches the web app's existing CSV columns)
        {
            "Cycle": 42, "Voltage": 3.65, "Current": 2.8, "Temperature": 38.5,
            "Capacity": 98.2, "Internal_Resistance": 0.018, "Charge_Time": 71.2,
            "Discharge_Time": 90.4, "Ambient_Temperature": 29.5,
        }
    Keys must match _checkpoint["features"] (order doesn't matter, this
    function reorders for you). Returns predicted SoH as a float percent.
    """
    if _model is None:
        raise RuntimeError("Call load_model() once before predict_soh().")

    ordered_features = _checkpoint["features"]
    missing = [f for f in ordered_features if f not in feature_dict]
    if missing:
        raise ValueError(f"Missing required features: {missing}")

    x_raw = np.array([[feature_dict[f] for f in ordered_features]], dtype=np.float32)
    x_scaled = _scaler_X.transform(x_raw)
    x_tensor = torch.tensor(x_scaled, dtype=torch.float32)

    import sys
    print(f"DEBUG: x_raw: {x_raw}", file=sys.stderr)
    print(f"DEBUG: x_scaled: {x_scaled}", file=sys.stderr)

    with torch.no_grad():
        y_scaled = _model(x_tensor).numpy()

    print(f"DEBUG: y_scaled: {y_scaled}", file=sys.stderr)

    y_real = _scaler_y.inverse_transform(y_scaled.reshape(-1, 1)).flatten()
    print(f"DEBUG: y_real: {y_real}", file=sys.stderr)
    return float(y_real[0])


if __name__ == "__main__":
    # Quick smoke test
    load_model()
    example = {f: 1.0 for f in _checkpoint["features"]}  # replace with real values
    print("Predicted SoH:", predict_soh(example))
