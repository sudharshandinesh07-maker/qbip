import sys
import json
import traceback

from qnn_inference import load_model, predict_soh

def main():
    try:
        load_model()
    except Exception as e:
        print(json.dumps({"status": "error", "message": f"Failed to load model: {str(e)}"}))
        sys.stdout.flush()
        return

    import qnn_inference
    # Signal to Node.js that the model is ready, including real specs from the checkpoint
    print(json.dumps({
        "status": "ready",
        "specs": {
            "n_qubits": qnn_inference._checkpoint["n_qubits"],
            "n_layers": qnn_inference._checkpoint["n_layers"]
        }
    }))
    sys.stdout.flush()

    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
            
        try:
            data = json.loads(line)
            prediction = predict_soh(data)
            result = {"status": "success", "prediction": prediction}
        except Exception as e:
            result = {"status": "error", "message": str(e), "traceback": traceback.format_exc()}
            
        print(json.dumps(result))
        sys.stdout.flush()

if __name__ == "__main__":
    main()
