import sys
import torch
import pennylane as qml
import qiskit
import pandas as pd
import numpy as np
import sklearn

print("=" * 50)
print("QBIRS Quantum Environment Verification")
print("=" * 50)

print(f"Python      : {sys.version.split()[0]}")
print(f"PyTorch     : {torch.__version__}")
print(f"PennyLane   : {qml.__version__}")
print(f"Qiskit      : {qiskit.__version__}")
print(f"Pandas      : {pd.__version__}")
print(f"NumPy       : {np.__version__}")
print(f"Scikit-Learn: {sklearn.__version__}")

print("=" * 50)
print("✅ All libraries imported successfully!")
