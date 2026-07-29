import fs from "fs";
import path from "path";

const NOTEBOOK_PATH = path.join("notebooks", "QBIRS_Research_Suite.ipynb");

function md(source) {
  return {
    cell_type: "markdown",
    metadata: {},
    source: source.trim().split("\n").map((line) => `${line}\n`),
  };
}

function code(source) {
  return {
    cell_type: "code",
    execution_count: null,
    metadata: {},
    outputs: [],
    source: source.trim().split("\n").map((line) => `${line}\n`),
  };
}

const cells = [
  md(`
# Quantum Battery Intelligence Research Suite (QBIRS)

This notebook is a research-grade implementation for NASA Battery Aging Dataset analysis. It builds a full battery-health modelling pipeline for State of Health (SoH), Remaining Useful Life (RUL), model comparison, explainability, quantum-optimization integration points, and dashboard-ready exports.

The notebook intentionally avoids fake quantum machine learning claims. The quantum section exposes clean adapter interfaces for a future QuantumNow SDK integration and compares only real classical results unless a genuine quantum optimizer is provided.
  `),

  md(`
## 1. Install Libraries

The runtime installs only the libraries needed for modelling, explainability, model persistence, and progress reporting. In Colab, run this cell once before executing the rest of the notebook.
  `),
  code(`
!pip -q install xgboost shap joblib tqdm tensorflow
  `),

  md(`
## 2. Import Libraries

Imports are grouped by purpose. Global seeds and plotting defaults make runs reproducible and figures suitable for reports or slide decks.
  `),
  code(`
import json
import math
import os
import random
import re
import shutil
import time
import warnings
import zipfile
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Dict, Iterable, List, Optional, Sequence, Tuple

import joblib
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from tqdm.auto import tqdm

from sklearn.base import clone
from sklearn.compose import TransformedTargetRegressor
from sklearn.ensemble import RandomForestRegressor
from sklearn.impute import SimpleImputer
from sklearn.metrics import mean_absolute_error, mean_absolute_percentage_error, mean_squared_error, r2_score
from sklearn.model_selection import RandomizedSearchCV
from sklearn.multioutput import MultiOutputRegressor
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

from xgboost import XGBRegressor

import shap
import tensorflow as tf
from tensorflow.keras import callbacks, layers, models

warnings.filterwarnings("ignore")

SEED = 42
random.seed(SEED)
np.random.seed(SEED)
tf.random.set_seed(SEED)

plt.rcParams.update({
    "figure.figsize": (10, 6),
    "figure.dpi": 140,
    "savefig.dpi": 300,
    "font.size": 11,
    "axes.titlesize": 15,
    "axes.labelsize": 12,
    "axes.grid": True,
    "grid.alpha": 0.25,
    "legend.frameon": False,
})
  `),

  md(`
## 3. Load Dataset

The loader works with an uploaded Kaggle zip file, an extracted dataset folder, or a Colab Drive path. After the dataset is uploaded, the notebook searches automatically for \`metadata.csv\` and cycle measurement files.
  `),
  code(`
PROJECT_NAME = "QBIRS"
BASE_DIR = Path("/content") if Path("/content").exists() else Path.cwd()
DATA_DIR = BASE_DIR / "nasa_battery_aging_dataset"
OUTPUT_DIR = BASE_DIR / "qbirs_outputs"
FIGURE_DIR = OUTPUT_DIR / "figures"
MODEL_DIR = OUTPUT_DIR / "trained_models"
DASHBOARD_DIR = OUTPUT_DIR / "dashboard"

for directory in [DATA_DIR, OUTPUT_DIR, FIGURE_DIR, MODEL_DIR, DASHBOARD_DIR]:
    directory.mkdir(parents=True, exist_ok=True)

CONFIG = {
    "soh_threshold_pct": 70.0,
    "test_fraction_per_battery": 0.20,
    "lstm_window_size": 12,
    "lstm_epochs": 80,
    "lstm_batch_size": 32,
    "xgb_random_search_iter": 25,
    "shap_sample_size": 250,
    "horizons": [10, 25, 50, 100],
}


def maybe_upload_archive() -> Optional[Path]:
    """Upload a dataset archive in Colab when no local archive is present."""
    local_zips = sorted(BASE_DIR.glob("*.zip"))
    if local_zips:
        return local_zips[0]

    try:
        from google.colab import files
    except Exception:
        return None

    print("No zip found in /content. Please upload the NASA Battery Aging Dataset zip.")
    uploaded = files.upload()
    if not uploaded:
        return None
    return BASE_DIR / next(iter(uploaded.keys()))


def extract_dataset_if_needed(data_dir: Path) -> Path:
    """Extract the first available zip only when metadata is not already present."""
    existing_metadata = list(data_dir.rglob("metadata.csv"))
    if existing_metadata:
        return data_dir

    archive_path = maybe_upload_archive()
    if archive_path is None or not archive_path.exists():
        raise FileNotFoundError(
            "Dataset not found. Upload the Kaggle NASA Battery Aging Dataset zip "
            "or place an extracted dataset folder under the working directory."
        )

    print(f"Extracting dataset archive: {archive_path}")
    with zipfile.ZipFile(archive_path, "r") as archive:
        archive.extractall(data_dir)
    return data_dir


DATA_DIR = extract_dataset_if_needed(DATA_DIR)
print(f"Dataset root: {DATA_DIR}")
  `),

  md(`
## 4. Merge Metadata

Metadata is joined to file-level time-series summaries by filename. The implementation does not hard-code every column name; it normalizes column labels and uses alias-based detection for voltage, current, temperature, time, and capacity signals.
  `),
  code(`
def normalize_name(name: str) -> str:
    """Convert a raw column name into a stable snake_case identifier."""
    name = str(name).strip().replace("\\ufeff", "")
    name = re.sub(r"[^0-9a-zA-Z]+", "_", name)
    name = re.sub(r"_+", "_", name).strip("_")
    return name.lower()


def find_metadata_path(root: Path) -> Path:
    candidates = sorted(root.rglob("metadata.csv"))
    if not candidates:
        raise FileNotFoundError("metadata.csv was not found anywhere under the dataset root.")
    return candidates[0]


def find_data_files(root: Path, metadata_path: Path) -> Dict[str, Path]:
    csv_paths = [
        path for path in root.rglob("*.csv")
        if path.resolve() != metadata_path.resolve()
    ]
    return {path.name: path for path in csv_paths}


def read_csv_safely(path: Path) -> pd.DataFrame:
    """Read a CSV while tolerating common encoding quirks."""
    for encoding in ["utf-8", "utf-8-sig", "latin1"]:
        try:
            return pd.read_csv(path, encoding=encoding)
        except UnicodeDecodeError:
            continue
    return pd.read_csv(path, encoding="latin1")


metadata_path = find_metadata_path(DATA_DIR)
raw_metadata = read_csv_safely(metadata_path)
metadata = raw_metadata.copy()
metadata.columns = [normalize_name(column) for column in metadata.columns]

file_map = find_data_files(DATA_DIR, metadata_path)

print(f"Metadata path: {metadata_path}")
print(f"Metadata shape: {metadata.shape}")
print(f"Measurement CSV files found: {len(file_map):,}")
display(metadata.head())
  `),

  code(`
@dataclass
class ColumnMap:
    voltage: List[str] = field(default_factory=list)
    current: List[str] = field(default_factory=list)
    temperature: List[str] = field(default_factory=list)
    load_voltage: List[str] = field(default_factory=list)
    load_current: List[str] = field(default_factory=list)
    time: List[str] = field(default_factory=list)


def find_columns(columns: Iterable[str], includes: Sequence[str], excludes: Sequence[str] = ()) -> List[str]:
    matches = []
    for column in columns:
        lowered = normalize_name(column)
        if all(token in lowered for token in includes) and not any(token in lowered for token in excludes):
            matches.append(column)
    return matches


def infer_signal_columns(df: pd.DataFrame) -> ColumnMap:
    columns = list(df.columns)
    return ColumnMap(
        voltage=find_columns(columns, ["voltage"], excludes=["load", "charge"]),
        current=find_columns(columns, ["current"], excludes=["load", "charge", "ratio"]),
        temperature=find_columns(columns, ["temperature"]),
        load_voltage=find_columns(columns, ["voltage", "load"]) + find_columns(columns, ["voltage", "charge"]),
        load_current=find_columns(columns, ["current", "load"]) + find_columns(columns, ["current", "charge"]),
        time=find_columns(columns, ["time"]),
    )


def numeric_series(df: pd.DataFrame, column: Optional[str]) -> pd.Series:
    if column is None or column not in df.columns:
        return pd.Series(dtype=float)
    return pd.to_numeric(df[column], errors="coerce")


def summarize_measurement_file(path: Path) -> Dict[str, Any]:
    """Summarize a raw cycle file into robust numeric features."""
    df = read_csv_safely(path)
    df.columns = [normalize_name(column) for column in df.columns]
    column_map = infer_signal_columns(df)
    numeric_df = df.apply(pd.to_numeric, errors="coerce")

    voltage_col = column_map.voltage[0] if column_map.voltage else None
    current_col = column_map.current[0] if column_map.current else None
    temp_col = column_map.temperature[0] if column_map.temperature else None
    load_voltage_col = column_map.load_voltage[0] if column_map.load_voltage else None
    load_current_col = column_map.load_current[0] if column_map.load_current else None
    time_col = column_map.time[0] if column_map.time else None

    voltage = numeric_series(numeric_df, voltage_col)
    current = numeric_series(numeric_df, current_col)
    temperature = numeric_series(numeric_df, temp_col)
    load_voltage = numeric_series(numeric_df, load_voltage_col)
    load_current = numeric_series(numeric_df, load_current_col)
    time_values = numeric_series(numeric_df, time_col)

    abs_current = current.abs()
    resistance_denominator = abs_current.replace(0, np.nan)
    resistance_estimate = voltage / resistance_denominator if len(voltage) and len(abs_current) else pd.Series(dtype=float)

    if len(load_voltage) and len(load_current):
        load_resistance = load_voltage / load_current.abs().replace(0, np.nan)
    else:
        load_resistance = pd.Series(dtype=float)

    if len(voltage) and len(current):
        power = voltage * current
    else:
        power = pd.Series(dtype=float)

    duration = float(time_values.max() - time_values.min()) if time_values.notna().sum() >= 2 else np.nan

    return {
        "filename": path.name,
        "n_measurements": int(len(df)),
        "duration": duration,
        "voltage_mean": voltage.mean(),
        "voltage_std": voltage.std(),
        "voltage_min": voltage.min(),
        "voltage_max": voltage.max(),
        "voltage_drop": voltage.iloc[0] - voltage.iloc[-1] if voltage.notna().sum() >= 2 else np.nan,
        "voltage_stability": voltage.std() / max(abs(voltage.mean()), 1e-9) if voltage.notna().sum() else np.nan,
        "current_mean": current.mean(),
        "current_std": current.std(),
        "current_min": current.min(),
        "current_max": current.max(),
        "temperature_mean": temperature.mean(),
        "temperature_std": temperature.std(),
        "temperature_min": temperature.min(),
        "temperature_max": temperature.max(),
        "temperature_difference": temperature.max() - temperature.min() if temperature.notna().sum() else np.nan,
        "power_mean": power.mean(),
        "power_std": power.std(),
        "power_max": power.max(),
        "resistance_estimate_mean": resistance_estimate.replace([np.inf, -np.inf], np.nan).median(),
        "load_resistance_estimate_mean": load_resistance.replace([np.inf, -np.inf], np.nan).median(),
    }


summaries = []
missing_files = []
filename_col = "filename" if "filename" in metadata.columns else None

if filename_col is None:
    raise ValueError("Could not infer the metadata filename column.")

for filename in tqdm(metadata[filename_col].dropna().astype(str), desc="Summarizing measurement files"):
    path = file_map.get(Path(filename).name)
    if path is None:
        missing_files.append(filename)
        continue
    try:
        summaries.append(summarize_measurement_file(path))
    except Exception as exc:
        missing_files.append(f"{filename}: {exc}")

summary_df = pd.DataFrame(summaries)
master = metadata.merge(summary_df, on="filename", how="left")

print(f"Rows after metadata merge: {master.shape[0]:,}")
print(f"Files unavailable or unreadable: {len(missing_files):,}")
display(master.head())
  `),

  md(`
## 5. Dataset Validation

Validation checks confirm the merged dataset contains usable battery identifiers, file references, operation types, capacity labels, and enough cycle-level rows for supervised learning.
  `),
  code(`
def require_column(df: pd.DataFrame, candidates: Sequence[str], purpose: str) -> str:
    normalized_candidates = [normalize_name(candidate) for candidate in candidates]
    for candidate in normalized_candidates:
        if candidate in df.columns:
            return candidate
    raise ValueError(f"Could not find a column for {purpose}. Tried: {normalized_candidates}")


battery_col = require_column(master, ["battery_id", "battery", "cell_id"], "battery id")
type_col = "type" if "type" in master.columns else None
capacity_col = require_column(master, ["capacity", "Capacity"], "capacity")

master[capacity_col] = pd.to_numeric(master[capacity_col], errors="coerce")

validation_report = {
    "rows": int(master.shape[0]),
    "columns": int(master.shape[1]),
    "unique_batteries": int(master[battery_col].nunique()),
    "rows_with_capacity": int(master[capacity_col].notna().sum()),
    "missing_measurement_summaries": int(master["n_measurements"].isna().sum()) if "n_measurements" in master else None,
    "duplicate_filenames": int(master["filename"].duplicated().sum()) if "filename" in master else None,
}

print(json.dumps(validation_report, indent=2))

if validation_report["rows_with_capacity"] < 20:
    raise ValueError("Not enough capacity-labelled rows to train supervised SoH/RUL models.")
  `),

  md(`
## 6. Missing Value Analysis

Missingness is quantified before imputation. High-missing columns are retained only when they are scientifically meaningful or needed for metadata alignment.
  `),
  code(`
missing_summary = (
    master.isna()
    .mean()
    .mul(100)
    .sort_values(ascending=False)
    .rename("missing_pct")
    .reset_index()
    .rename(columns={"index": "column"})
)

display(missing_summary.head(30))

fig, ax = plt.subplots(figsize=(10, 5))
plot_data = missing_summary.head(25).iloc[::-1]
ax.barh(plot_data["column"], plot_data["missing_pct"], color="#2E86AB")
ax.set_title("Top Missing-Value Columns")
ax.set_xlabel("Missing values (%)")
fig.tight_layout()
fig.savefig(FIGURE_DIR / "missing_value_analysis.png", bbox_inches="tight")
plt.show()
  `),

  md(`
## 7. Exploratory Data Analysis

The EDA focuses on capacity degradation, SoH trajectories, measurement distributions, and battery-to-battery variability.
  `),
  code(`
def prepare_supervised_dataset(master_df: pd.DataFrame) -> pd.DataFrame:
    source = master_df.copy()
    charge_duration_by_battery = pd.Series(dtype=float)
    if type_col is not None and "duration" in source.columns:
        charge_rows = source[source[type_col].astype(str).str.lower().eq("charge")]
        charge_duration_by_battery = charge_rows.groupby(battery_col)["duration"].median()

    df = source.copy()
    if type_col is not None:
        type_values = df[type_col].astype(str).str.lower()
        df = df[(type_values.eq("discharge")) | (df[capacity_col].notna())].copy()
    else:
        df = df[df[capacity_col].notna()].copy()

    df = df[df[capacity_col].notna()].copy()
    df = df.sort_values([battery_col, "filename"]).reset_index(drop=True)
    df["cycle_index"] = df.groupby(battery_col).cumcount()
    df["baseline_capacity"] = df.groupby(battery_col)[capacity_col].transform("first")
    df["soh"] = 100.0 * df[capacity_col] / df["baseline_capacity"].replace(0, np.nan)
    df["capacity_loss"] = df["baseline_capacity"] - df[capacity_col]
    df["capacity_loss_pct"] = 100.0 * df["capacity_loss"] / df["baseline_capacity"].replace(0, np.nan)

    if "ambient_temperature" in df.columns:
        df["ambient_temperature"] = pd.to_numeric(df["ambient_temperature"], errors="coerce")
        if "temperature_mean" in df.columns:
            df["temperature_vs_ambient"] = df["temperature_mean"] - df["ambient_temperature"]

    # Derive EOL cycle from observed threshold crossing; extrapolate only when not observed.
    eol_cycles = {}
    for battery_id, group in df.groupby(battery_col):
        group = group.sort_values("cycle_index")
        crossed = group[group["soh"] <= CONFIG["soh_threshold_pct"]]
        if len(crossed):
            eol_cycle = int(crossed["cycle_index"].iloc[0])
        else:
            valid = group[["cycle_index", "soh"]].dropna()
            if len(valid) >= 3 and valid["soh"].nunique() > 1:
                slope, intercept = np.polyfit(valid["cycle_index"], valid["soh"], 1)
                if slope < 0:
                    eol_cycle = int(math.ceil((CONFIG["soh_threshold_pct"] - intercept) / slope))
                else:
                    eol_cycle = int(valid["cycle_index"].max())
            else:
                eol_cycle = int(group["cycle_index"].max())
        eol_cycles[battery_id] = max(eol_cycle, int(group["cycle_index"].max()))

    df["estimated_eol_cycle"] = df[battery_col].map(eol_cycles)
    df["rul"] = (df["estimated_eol_cycle"] - df["cycle_index"]).clip(lower=0)

    for window in [3, 5, 10]:
        df[f"capacity_rolling_mean_{window}"] = (
            df.groupby(battery_col)[capacity_col]
            .transform(lambda values: values.rolling(window, min_periods=1).mean())
        )
        df[f"capacity_rolling_var_{window}"] = (
            df.groupby(battery_col)[capacity_col]
            .transform(lambda values: values.rolling(window, min_periods=2).var())
        )
        df[f"soh_rolling_mean_{window}"] = (
            df.groupby(battery_col)["soh"]
            .transform(lambda values: values.rolling(window, min_periods=1).mean())
        )
        df[f"soh_rolling_var_{window}"] = (
            df.groupby(battery_col)["soh"]
            .transform(lambda values: values.rolling(window, min_periods=2).var())
        )

    df["battery_age"] = df["cycle_index"]
    df["discharge_duration"] = np.where(
        df[type_col].astype(str).str.lower().eq("discharge") if type_col else True,
        df.get("duration", np.nan),
        np.nan,
    )
    df["charge_duration"] = df[battery_col].map(charge_duration_by_battery)
    return df.reset_index(drop=True)


dataset = prepare_supervised_dataset(master)
print(dataset[[battery_col, "filename", capacity_col, "cycle_index", "soh", "rul"]].head())
print(f"Supervised dataset shape: {dataset.shape}")
  `),

  code(`
fig, axes = plt.subplots(1, 2, figsize=(14, 5))

for battery_id, group in dataset.groupby(battery_col):
    group = group.sort_values("cycle_index")
    axes[0].plot(group["cycle_index"], group[capacity_col], linewidth=1.6, label=str(battery_id))
    axes[1].plot(group["cycle_index"], group["soh"], linewidth=1.6, label=str(battery_id))

axes[0].set_title("Capacity Degradation by Battery")
axes[0].set_xlabel("Cycle index")
axes[0].set_ylabel("Capacity")

axes[1].axhline(CONFIG["soh_threshold_pct"], color="#C0392B", linestyle="--", linewidth=1.2, label="EOL threshold")
axes[1].set_title("State of Health Trajectory")
axes[1].set_xlabel("Cycle index")
axes[1].set_ylabel("SoH (%)")
axes[1].legend(ncol=2, fontsize=8)

fig.tight_layout()
fig.savefig(FIGURE_DIR / "eda_capacity_soh_trajectories.png", bbox_inches="tight")
plt.show()

numeric_preview_cols = [
    col for col in ["voltage_mean", "current_mean", "temperature_mean", "resistance_estimate_mean", "soh", "rul"]
    if col in dataset.columns
]

fig, axes = plt.subplots(len(numeric_preview_cols), 1, figsize=(10, 3 * len(numeric_preview_cols)))
if len(numeric_preview_cols) == 1:
    axes = [axes]
for ax, column in zip(axes, numeric_preview_cols):
    ax.hist(pd.to_numeric(dataset[column], errors="coerce").dropna(), bins=35, color="#2878B5", alpha=0.85)
    ax.set_title(f"Distribution: {column}")
    ax.set_ylabel("Count")
fig.tight_layout()
fig.savefig(FIGURE_DIR / "eda_feature_distributions.png", bbox_inches="tight")
plt.show()
  `),

  md(`
## 8. Outlier Analysis

Outliers are flagged by robust interquartile-range rules. The modelling pipeline imputes and scales features, while this section quantifies potentially anomalous rows for reporting.
  `),
  code(`
def iqr_outlier_mask(series: pd.Series, multiplier: float = 1.5) -> pd.Series:
    values = pd.to_numeric(series, errors="coerce")
    q1, q3 = values.quantile([0.25, 0.75])
    iqr = q3 - q1
    if not np.isfinite(iqr) or iqr == 0:
        return pd.Series(False, index=series.index)
    lower, upper = q1 - multiplier * iqr, q3 + multiplier * iqr
    return (values < lower) | (values > upper)


outlier_columns = [
    col for col in ["voltage_mean", "current_mean", "temperature_mean", "resistance_estimate_mean", capacity_col, "soh", "rul"]
    if col in dataset.columns
]

outlier_report = []
for column in outlier_columns:
    mask = iqr_outlier_mask(dataset[column])
    outlier_report.append({
        "column": column,
        "outlier_count": int(mask.sum()),
        "outlier_pct": float(mask.mean() * 100),
    })

outlier_df = pd.DataFrame(outlier_report).sort_values("outlier_pct", ascending=False)
display(outlier_df)

fig, ax = plt.subplots(figsize=(9, 4.5))
ax.bar(outlier_df["column"], outlier_df["outlier_pct"], color="#D95F02")
ax.set_title("IQR Outlier Rate by Feature")
ax.set_ylabel("Outlier rows (%)")
ax.tick_params(axis="x", rotation=35)
fig.tight_layout()
fig.savefig(FIGURE_DIR / "outlier_analysis.png", bbox_inches="tight")
plt.show()
  `),

  md(`
## 9. Feature Engineering

This section creates the final modelling table and includes power, voltage drop, temperature difference, voltage stability, resistance estimates, battery age, capacity loss, duration features, current/voltage/temperature statistics, rolling means, and rolling variances.
  `),
  code(`
TARGET_COLUMNS = ["soh", "rul"]
EXCLUDE_FROM_FEATURES = {
    "soh",
    "rul",
    capacity_col,
    "baseline_capacity",
    "estimated_eol_cycle",
    "filename",
    "start_time",
    battery_col,
}
if type_col:
    EXCLUDE_FROM_FEATURES.add(type_col)

numeric_columns = [
    column for column in dataset.columns
    if column not in EXCLUDE_FROM_FEATURES and pd.api.types.is_numeric_dtype(dataset[column])
]

feature_df = dataset[numeric_columns].copy()
target_df = dataset[TARGET_COLUMNS].copy()

valid_target_mask = target_df.notna().all(axis=1)
feature_df = feature_df.loc[valid_target_mask].reset_index(drop=True)
target_df = target_df.loc[valid_target_mask].reset_index(drop=True)
modelling_df = dataset.loc[valid_target_mask].reset_index(drop=True)

print(f"Feature matrix shape: {feature_df.shape}")
print(f"Targets shape: {target_df.shape}")
display(feature_df.head())
  `),

  md(`
## 10. Scaling

Tree models use median imputation and can consume unscaled features. The LSTM uses both median imputation and standard scaling because recurrent neural networks are sensitive to feature scale.
  `),
  code(`
def time_aware_split(df: pd.DataFrame, test_fraction: float) -> Tuple[np.ndarray, np.ndarray]:
    train_indices = []
    test_indices = []
    for _, group in df.groupby(battery_col, sort=False):
        ordered = group.sort_values("cycle_index")
        n_test = max(1, int(math.ceil(len(ordered) * test_fraction)))
        test_indices.extend(ordered.tail(n_test).index.tolist())
        train_indices.extend(ordered.iloc[:-n_test].index.tolist())
    return np.array(train_indices), np.array(test_indices)


train_idx, test_idx = time_aware_split(modelling_df, CONFIG["test_fraction_per_battery"])

X_train = feature_df.loc[train_idx].reset_index(drop=True)
X_test = feature_df.loc[test_idx].reset_index(drop=True)
y_train = target_df.loc[train_idx].reset_index(drop=True)
y_test = target_df.loc[test_idx].reset_index(drop=True)
test_meta = modelling_df.loc[test_idx, [battery_col, "cycle_index", "filename"]].reset_index(drop=True)

tree_preprocessor = Pipeline([
    ("imputer", SimpleImputer(strategy="median")),
])

scaled_preprocessor = Pipeline([
    ("imputer", SimpleImputer(strategy="median")),
    ("scaler", StandardScaler()),
])

X_train_tree = tree_preprocessor.fit_transform(X_train)
X_test_tree = tree_preprocessor.transform(X_test)
X_train_scaled = scaled_preprocessor.fit_transform(X_train)
X_test_scaled = scaled_preprocessor.transform(X_test)

feature_names = list(X_train.columns)
print(f"Train rows: {len(X_train):,} | Test rows: {len(X_test):,}")
  `),

  md(`
## 11. Train/Test Split

The split is chronological within each battery: earlier cycles are used for training and the final cycles are held out. This avoids leakage from future degradation states into the training set.
  `),
  code(`
split_summary = (
    modelling_df.assign(split="train")
    .assign(split=lambda df: np.where(df.index.isin(test_idx), "test", "train"))
    .groupby([battery_col, "split"])["cycle_index"]
    .agg(["count", "min", "max"])
    .reset_index()
)
display(split_summary)

fig, ax = plt.subplots(figsize=(10, 4.5))
for battery_id, group in modelling_df.groupby(battery_col):
    ax.scatter(group["cycle_index"], [str(battery_id)] * len(group), s=16, color="#A6CEE3", label="all cycles" if battery_id == modelling_df[battery_col].iloc[0] else None)
test_points = modelling_df.loc[test_idx]
ax.scatter(test_points["cycle_index"], test_points[battery_col].astype(str), s=24, color="#E31A1C", label="test holdout")
ax.set_title("Chronological Holdout by Battery")
ax.set_xlabel("Cycle index")
ax.set_ylabel("Battery")
ax.legend()
fig.tight_layout()
fig.savefig(FIGURE_DIR / "train_test_split.png", bbox_inches="tight")
plt.show()
  `),

  md(`
## Evaluation Utilities

Shared utilities calculate MAE, RMSE, MAPE, R², training time, inference time, and generate publication-quality diagnostic plots.
  `),
  code(`
metrics_records = []
prediction_frames = []
trained_models = {}


def regression_metrics(y_true: pd.DataFrame, y_pred: np.ndarray, model_name: str, train_time: float, inference_time: float) -> Dict[str, Any]:
    record = {
        "model": model_name,
        "train_time_sec": float(train_time),
        "inference_time_sec": float(inference_time),
    }
    for idx, target in enumerate(TARGET_COLUMNS):
        actual = y_true[target].to_numpy()
        predicted = y_pred[:, idx]
        record[f"{target}_mae"] = float(mean_absolute_error(actual, predicted))
        record[f"{target}_rmse"] = float(np.sqrt(mean_squared_error(actual, predicted)))
        record[f"{target}_mape"] = float(mean_absolute_percentage_error(actual, predicted))
        record[f"{target}_r2"] = float(r2_score(actual, predicted))
    return record


def add_predictions(model_name: str, y_pred: np.ndarray) -> None:
    frame = test_meta.copy()
    frame["model"] = model_name
    for idx, target in enumerate(TARGET_COLUMNS):
        frame[f"actual_{target}"] = y_test[target].to_numpy()
        frame[f"predicted_{target}"] = y_pred[:, idx]
        frame[f"residual_{target}"] = frame[f"actual_{target}"] - frame[f"predicted_{target}"]
    prediction_frames.append(frame)


def evaluate_model(model_name: str, model: Any, X_eval: np.ndarray, y_eval: pd.DataFrame, train_time: float) -> Tuple[Dict[str, Any], np.ndarray]:
    start = time.perf_counter()
    y_pred = np.asarray(model.predict(X_eval))
    inference_time = time.perf_counter() - start
    if y_pred.ndim == 1:
        y_pred = y_pred.reshape(-1, 1)
    metrics = regression_metrics(y_eval, y_pred, model_name, train_time, inference_time)
    metrics_records.append(metrics)
    add_predictions(model_name, y_pred)
    return metrics, y_pred


def plot_model_diagnostics(model_name: str, y_true: pd.DataFrame, y_pred: np.ndarray) -> None:
    for target_index, target in enumerate(TARGET_COLUMNS):
        actual = y_true[target].to_numpy()
        predicted = y_pred[:, target_index]
        residuals = actual - predicted

        fig, axes = plt.subplots(2, 2, figsize=(12, 9))
        axes[0, 0].scatter(actual, predicted, alpha=0.75, color="#1F78B4")
        low, high = np.nanmin([actual, predicted]), np.nanmax([actual, predicted])
        axes[0, 0].plot([low, high], [low, high], color="#E31A1C", linewidth=1.5)
        axes[0, 0].set_title(f"{model_name}: Actual vs Predicted {target.upper()}")
        axes[0, 0].set_xlabel("Actual")
        axes[0, 0].set_ylabel("Predicted")

        axes[0, 1].scatter(predicted, residuals, alpha=0.75, color="#33A02C")
        axes[0, 1].axhline(0, color="#E31A1C", linewidth=1.3)
        axes[0, 1].set_title("Residual Plot")
        axes[0, 1].set_xlabel("Predicted")
        axes[0, 1].set_ylabel("Residual")

        axes[1, 0].hist(residuals, bins=30, color="#6A3D9A", alpha=0.85)
        axes[1, 0].set_title("Error Distribution")
        axes[1, 0].set_xlabel("Residual")
        axes[1, 0].set_ylabel("Count")

        ordered = np.argsort(test_meta["cycle_index"].to_numpy())
        axes[1, 1].plot(actual[ordered], label="Actual", linewidth=2)
        axes[1, 1].plot(predicted[ordered], label="Predicted", linewidth=2)
        axes[1, 1].set_title("Prediction Curve")
        axes[1, 1].set_xlabel("Ordered test sample")
        axes[1, 1].set_ylabel(target.upper())
        axes[1, 1].legend()

        fig.tight_layout()
        safe_name = model_name.lower().replace(" ", "_")
        fig.savefig(FIGURE_DIR / f"{safe_name}_{target}_diagnostics.png", bbox_inches="tight")
        plt.show()
  `),

  md(`
## 12. Random Forest

Random Forest is the baseline model. It is robust for small-to-medium battery datasets and provides strong feature-importance diagnostics.
  `),
  code(`
rf_model = RandomForestRegressor(
    n_estimators=600,
    max_depth=None,
    min_samples_leaf=2,
    random_state=SEED,
    n_jobs=-1,
)

start = time.perf_counter()
rf_model.fit(X_train_tree, y_train)
rf_train_time = time.perf_counter() - start

rf_metrics, rf_pred = evaluate_model("Random Forest", rf_model, X_test_tree, y_test, rf_train_time)
trained_models["random_forest"] = rf_model

display(pd.DataFrame([rf_metrics]))
plot_model_diagnostics("Random Forest", y_test, rf_pred)
  `),

  md(`
## 13. XGBoost

XGBoost is optimized with randomized hyperparameter search over tree depth, learning rate, subsampling, regularization, and ensemble size. It is trained as a multi-output model for simultaneous SoH and RUL prediction.
  `),
  code(`
xgb_base = XGBRegressor(
    objective="reg:squarederror",
    tree_method="hist",
    random_state=SEED,
    n_jobs=-1,
)

xgb_model = MultiOutputRegressor(xgb_base)
xgb_param_dist = {
    "estimator__n_estimators": [300, 500, 800, 1000],
    "estimator__max_depth": [2, 3, 4, 5, 6],
    "estimator__learning_rate": [0.01, 0.03, 0.05, 0.08, 0.1],
    "estimator__subsample": [0.75, 0.85, 0.95, 1.0],
    "estimator__colsample_bytree": [0.70, 0.85, 1.0],
    "estimator__reg_alpha": [0.0, 0.01, 0.1, 0.5],
    "estimator__reg_lambda": [0.5, 1.0, 2.0, 4.0],
}

search = RandomizedSearchCV(
    estimator=xgb_model,
    param_distributions=xgb_param_dist,
    n_iter=CONFIG["xgb_random_search_iter"],
    scoring="neg_root_mean_squared_error",
    cv=3,
    random_state=SEED,
    n_jobs=-1,
    verbose=1,
)

start = time.perf_counter()
search.fit(X_train_tree, y_train)
xgb_train_time = time.perf_counter() - start
xgb_best = search.best_estimator_

xgb_metrics, xgb_pred = evaluate_model("XGBoost", xgb_best, X_test_tree, y_test, xgb_train_time)
trained_models["xgboost"] = xgb_best

print("Best XGBoost parameters:")
print(json.dumps(search.best_params_, indent=2))
display(pd.DataFrame([xgb_metrics]))
plot_model_diagnostics("XGBoost", y_test, xgb_pred)
  `),

  md(`
## 14. LSTM

The LSTM uses sequential windows within each battery, not randomly shuffled rows. Each window contains a chronological sequence of engineered features and predicts the SoH/RUL at the next cycle state.
  `),
  code(`
def make_lstm_windows(
    source_df: pd.DataFrame,
    features: pd.DataFrame,
    targets: pd.DataFrame,
    indices: np.ndarray,
    window_size: int,
) -> Tuple[np.ndarray, np.ndarray, np.ndarray]:
    index_set = set(indices.tolist())
    X_sequences, y_sequences, target_positions = [], [], []
    source_with_pos = source_df.copy()
    source_with_pos["_row_pos"] = np.arange(len(source_with_pos))

    for _, group in source_with_pos.groupby(battery_col):
        ordered = group.sort_values("cycle_index")
        positions = ordered["_row_pos"].to_numpy()
        for end_offset in range(window_size - 1, len(positions)):
            window_positions = positions[end_offset - window_size + 1:end_offset + 1]
            target_position = positions[end_offset]
            if target_position not in index_set:
                continue
            X_sequences.append(features.iloc[window_positions].to_numpy(dtype=float))
            y_sequences.append(targets.iloc[target_position].to_numpy(dtype=float))
            target_positions.append(target_position)

    return np.asarray(X_sequences), np.asarray(y_sequences), np.asarray(target_positions)


scaled_all = pd.DataFrame(
    scaled_preprocessor.transform(feature_df),
    columns=feature_names,
    index=feature_df.index,
)

X_lstm_train, y_lstm_train, lstm_train_positions = make_lstm_windows(
    modelling_df, scaled_all, target_df, train_idx, CONFIG["lstm_window_size"]
)
X_lstm_test, y_lstm_test, lstm_test_positions = make_lstm_windows(
    modelling_df, scaled_all, target_df, test_idx, CONFIG["lstm_window_size"]
)

print(f"LSTM train windows: {X_lstm_train.shape}")
print(f"LSTM test windows: {X_lstm_test.shape}")

if len(X_lstm_train) == 0 or len(X_lstm_test) == 0:
    raise ValueError("Not enough chronological rows per battery to build LSTM windows. Reduce CONFIG['lstm_window_size'].")
  `),

  code(`
def build_lstm_model(window_size: int, n_features: int, n_outputs: int = 2) -> tf.keras.Model:
    model = models.Sequential([
        layers.Input(shape=(window_size, n_features)),
        layers.Masking(mask_value=0.0),
        layers.LSTM(96, return_sequences=True),
        layers.Dropout(0.20),
        layers.LSTM(48),
        layers.Dense(64, activation="relu"),
        layers.Dropout(0.15),
        layers.Dense(n_outputs),
    ])
    model.compile(
        optimizer=tf.keras.optimizers.Adam(learning_rate=1e-3),
        loss="mse",
        metrics=["mae"],
    )
    return model


lstm_model = build_lstm_model(CONFIG["lstm_window_size"], X_lstm_train.shape[-1], len(TARGET_COLUMNS))
early_stop = callbacks.EarlyStopping(monitor="val_loss", patience=12, restore_best_weights=True)
reduce_lr = callbacks.ReduceLROnPlateau(monitor="val_loss", factor=0.5, patience=6, min_lr=1e-5)

start = time.perf_counter()
history = lstm_model.fit(
    X_lstm_train,
    y_lstm_train,
    validation_split=0.15,
    epochs=CONFIG["lstm_epochs"],
    batch_size=CONFIG["lstm_batch_size"],
    callbacks=[early_stop, reduce_lr],
    verbose=1,
)
lstm_train_time = time.perf_counter() - start

start = time.perf_counter()
lstm_pred = lstm_model.predict(X_lstm_test, verbose=0)
lstm_inference_time = time.perf_counter() - start

lstm_y_test = pd.DataFrame(y_lstm_test, columns=TARGET_COLUMNS)
lstm_metrics = regression_metrics(lstm_y_test, lstm_pred, "LSTM", lstm_train_time, lstm_inference_time)
metrics_records.append(lstm_metrics)
trained_models["lstm"] = lstm_model

lstm_prediction_frame = modelling_df.loc[lstm_test_positions, [battery_col, "cycle_index", "filename"]].reset_index(drop=True)
lstm_prediction_frame["model"] = "LSTM"
for idx, target in enumerate(TARGET_COLUMNS):
    lstm_prediction_frame[f"actual_{target}"] = lstm_y_test[target].to_numpy()
    lstm_prediction_frame[f"predicted_{target}"] = lstm_pred[:, idx]
    lstm_prediction_frame[f"residual_{target}"] = lstm_prediction_frame[f"actual_{target}"] - lstm_prediction_frame[f"predicted_{target}"]
prediction_frames.append(lstm_prediction_frame)

display(pd.DataFrame([lstm_metrics]))

fig, ax = plt.subplots(figsize=(8, 4.5))
ax.plot(history.history["loss"], label="Train loss", linewidth=2)
ax.plot(history.history["val_loss"], label="Validation loss", linewidth=2)
ax.set_title("LSTM Learning Curve")
ax.set_xlabel("Epoch")
ax.set_ylabel("MSE loss")
ax.legend()
fig.tight_layout()
fig.savefig(FIGURE_DIR / "lstm_learning_curve.png", bbox_inches="tight")
plt.show()

for idx, target in enumerate(TARGET_COLUMNS):
    fig, ax = plt.subplots(figsize=(7, 6))
    ax.scatter(lstm_y_test[target], lstm_pred[:, idx], alpha=0.75, color="#1F78B4")
    low, high = min(lstm_y_test[target].min(), lstm_pred[:, idx].min()), max(lstm_y_test[target].max(), lstm_pred[:, idx].max())
    ax.plot([low, high], [low, high], color="#E31A1C", linewidth=1.5)
    ax.set_title(f"LSTM Actual vs Predicted {target.upper()}")
    ax.set_xlabel("Actual")
    ax.set_ylabel("Predicted")
    fig.tight_layout()
    fig.savefig(FIGURE_DIR / f"lstm_{target}_actual_vs_predicted.png", bbox_inches="tight")
    plt.show()
  `),

  md(`
## 15. Remaining Useful Life Prediction

RUL is derived from each battery's estimated end-of-life cycle. Observed threshold crossings are used directly; otherwise a degradation slope extrapolates the crossing cycle.
  `),
  code(`
rul_audit = (
    dataset.groupby(battery_col)
    .agg(
        first_cycle=("cycle_index", "min"),
        last_cycle=("cycle_index", "max"),
        min_soh=("soh", "min"),
        estimated_eol_cycle=("estimated_eol_cycle", "max"),
        max_rul=("rul", "max"),
    )
    .reset_index()
)
display(rul_audit)

best_soh_model_name = min(metrics_records, key=lambda row: row["soh_rmse"])["model"]
best_rul_model_name = min(metrics_records, key=lambda row: row["rul_rmse"])["model"]
print(f"Best SoH model by RMSE: {best_soh_model_name}")
print(f"Best RUL model by RMSE: {best_rul_model_name}")
  `),

  md(`
## 16. Short Horizon Evaluation

Direct horizon models predict future SoH and RUL at 10 and 25 cycles ahead. Rows without future targets for a given horizon are excluded from that horizon's evaluation.
  `),
  code(`
def build_horizon_dataset(base_df: pd.DataFrame, horizon: int) -> Tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    frame = base_df.copy()
    frame[f"soh_h{horizon}"] = frame.groupby(battery_col)["soh"].shift(-horizon)
    frame[f"rul_h{horizon}"] = frame.groupby(battery_col)["rul"].shift(-horizon)
    frame = frame.dropna(subset=[f"soh_h{horizon}", f"rul_h{horizon}"]).reset_index(drop=True)
    X = frame[numeric_columns].copy()
    y = frame[[f"soh_h{horizon}", f"rul_h{horizon}"]].rename(
        columns={f"soh_h{horizon}": "soh", f"rul_h{horizon}": "rul"}
    )
    return frame, X, y


def fit_evaluate_horizon(horizon: int) -> Dict[str, Any]:
    frame, X_h, y_h = build_horizon_dataset(modelling_df, horizon)
    if len(frame) < 30:
        return {"horizon": horizon, "status": "insufficient_rows", "rows": len(frame)}

    train_h, test_h = time_aware_split(frame, CONFIG["test_fraction_per_battery"])
    prep = Pipeline([("imputer", SimpleImputer(strategy="median"))])
    X_train_h = prep.fit_transform(X_h.loc[train_h])
    X_test_h = prep.transform(X_h.loc[test_h])
    y_train_h = y_h.loc[train_h]
    y_test_h = y_h.loc[test_h]

    model = clone(xgb_best)
    start = time.perf_counter()
    model.fit(X_train_h, y_train_h)
    train_time = time.perf_counter() - start
    start = time.perf_counter()
    pred_h = np.asarray(model.predict(X_test_h))
    inference_time = time.perf_counter() - start

    result = regression_metrics(y_test_h, pred_h, f"XGBoost horizon {horizon}", train_time, inference_time)
    result["horizon"] = horizon
    result["status"] = "ok"
    result["rows"] = len(frame)
    return result


horizon_results = [fit_evaluate_horizon(horizon) for horizon in CONFIG["horizons"]]
horizon_df = pd.DataFrame(horizon_results)
short_horizon_df = horizon_df[horizon_df["horizon"].isin([10, 25])]
display(short_horizon_df)
  `),

  md(`
## 17. Long Horizon Evaluation

Long-horizon evaluation uses the same direct modelling protocol for 50 and 100 cycles ahead. This reveals how uncertainty grows as the forecast horizon increases.
  `),
  code(`
long_horizon_df = horizon_df[horizon_df["horizon"].isin([50, 100])]
display(long_horizon_df)

ok_horizons = horizon_df[horizon_df["status"].eq("ok")].sort_values("horizon")
if len(ok_horizons):
    fig, axes = plt.subplots(1, 2, figsize=(12, 4.5))
    axes[0].plot(ok_horizons["horizon"], ok_horizons["soh_rmse"], marker="o", linewidth=2)
    axes[0].set_title("SoH RMSE by Forecast Horizon")
    axes[0].set_xlabel("Horizon (cycles)")
    axes[0].set_ylabel("RMSE")

    axes[1].plot(ok_horizons["horizon"], ok_horizons["rul_rmse"], marker="o", linewidth=2, color="#D95F02")
    axes[1].set_title("RUL RMSE by Forecast Horizon")
    axes[1].set_xlabel("Horizon (cycles)")
    axes[1].set_ylabel("RMSE")
    fig.tight_layout()
    fig.savefig(FIGURE_DIR / "short_long_horizon_evaluation.png", bbox_inches="tight")
    plt.show()
  `),

  md(`
## 18. Explainability

SHAP is computed for the best available XGBoost SoH estimator. The output includes a SHAP summary plot, model feature-importance plot, and a dependence plot for the strongest feature.
  `),
  code(`
def get_xgb_soh_estimator(model: Any) -> Any:
    if hasattr(model, "estimators_"):
        return model.estimators_[0]
    return model


xgb_soh_estimator = get_xgb_soh_estimator(xgb_best)
sample_size = min(CONFIG["shap_sample_size"], X_test_tree.shape[0])
X_shap = pd.DataFrame(X_test_tree[:sample_size], columns=feature_names)

explainer = shap.TreeExplainer(xgb_soh_estimator)
shap_values = explainer.shap_values(X_shap)

plt.figure(figsize=(10, 6))
shap.summary_plot(shap_values, X_shap, show=False, plot_size=(10, 6))
plt.title("SHAP Summary for XGBoost SoH Prediction")
plt.tight_layout()
plt.savefig(FIGURE_DIR / "shap_summary_soh.png", bbox_inches="tight")
plt.show()

feature_importance = pd.DataFrame({
    "feature": feature_names,
    "importance": xgb_soh_estimator.feature_importances_,
}).sort_values("importance", ascending=False)

display(feature_importance.head(25))

fig, ax = plt.subplots(figsize=(10, 6))
top_importance = feature_importance.head(20).iloc[::-1]
ax.barh(top_importance["feature"], top_importance["importance"], color="#1F78B4")
ax.set_title("XGBoost Feature Importance for SoH")
ax.set_xlabel("Importance")
fig.tight_layout()
fig.savefig(FIGURE_DIR / "xgboost_feature_importance_soh.png", bbox_inches="tight")
plt.show()

top_feature = feature_importance.iloc[0]["feature"]
shap.dependence_plot(top_feature, shap_values, X_shap, show=False)
plt.title(f"SHAP Dependence Plot: {top_feature}")
plt.tight_layout()
plt.savefig(FIGURE_DIR / "shap_dependence_top_feature.png", bbox_inches="tight")
plt.show()
  `),

  md(`
## 19. Model Comparison

All models are compared on MAE, RMSE, MAPE, R², training time, and inference time. Random Forest is the baseline; XGBoost is the optimized tabular model; LSTM is the sequential deep-learning model.
  `),
  code(`
comparison_df = pd.DataFrame(metrics_records).sort_values("soh_rmse")
display(comparison_df)

fig, axes = plt.subplots(1, 2, figsize=(13, 5))
axes[0].bar(comparison_df["model"], comparison_df["soh_rmse"], color="#1F78B4")
axes[0].set_title("SoH RMSE by Model")
axes[0].set_ylabel("RMSE")
axes[0].tick_params(axis="x", rotation=20)

axes[1].bar(comparison_df["model"], comparison_df["rul_rmse"], color="#D95F02")
axes[1].set_title("RUL RMSE by Model")
axes[1].set_ylabel("RMSE")
axes[1].tick_params(axis="x", rotation=20)

fig.tight_layout()
fig.savefig(FIGURE_DIR / "model_comparison_rmse.png", bbox_inches="tight")
plt.show()
  `),

  md(`
## Quantum Optimization Plug-In Interfaces

This section deliberately does not invent quantum results. It provides production-ready function signatures for classical feature selection, classical hyperparameter search, and future QuantumNow feature/hyperparameter optimization.
  `),
  code(`
class QuantumNowOptimizerPlaceholder:
    """Adapter skeleton for a future QuantumNow SDK integration."""

    def __init__(self, sdk_client: Optional[Any] = None):
        self.sdk_client = sdk_client

    def select_features(self, X: pd.DataFrame, y: pd.Series, budget: int) -> Dict[str, Any]:
        if self.sdk_client is None:
            return {
                "status": "not_run",
                "reason": "QuantumNow SDK client is not configured.",
                "selected_features": [],
                "runtime_sec": None,
            }
        raise NotImplementedError("Connect QuantumNow feature-selection API here.")

    def search_hyperparameters(self, objective_payload: Dict[str, Any]) -> Dict[str, Any]:
        if self.sdk_client is None:
            return {
                "status": "not_run",
                "reason": "QuantumNow SDK client is not configured.",
                "best_params": {},
                "runtime_sec": None,
            }
        raise NotImplementedError("Connect QuantumNow hyperparameter-search API here.")


def classical_feature_selection(X: pd.DataFrame, y: pd.Series, top_k: int = 12) -> Dict[str, Any]:
    selector_model = RandomForestRegressor(n_estimators=300, random_state=SEED, n_jobs=-1)
    start = time.perf_counter()
    X_imp = pd.DataFrame(tree_preprocessor.fit_transform(X), columns=X.columns)
    selector_model.fit(X_imp, y)
    runtime = time.perf_counter() - start
    importances = pd.Series(selector_model.feature_importances_, index=X.columns).sort_values(ascending=False)
    return {
        "status": "ok",
        "selected_features": importances.head(top_k).index.tolist(),
        "runtime_sec": runtime,
        "importance": importances,
    }


classical_selection = classical_feature_selection(X_train, y_train["soh"], top_k=min(12, X_train.shape[1]))
quantum_optimizer = QuantumNowOptimizerPlaceholder()
quantum_selection = quantum_optimizer.select_features(X_train, y_train["soh"], budget=len(classical_selection["selected_features"]))

quantum_comparison_df = pd.DataFrame([
    {
        "method": "Classical RandomForest feature selection",
        "status": classical_selection["status"],
        "number_of_features": len(classical_selection["selected_features"]),
        "runtime_sec": classical_selection["runtime_sec"],
        "accuracy_reference": "Use selected features with downstream model evaluation",
    },
    {
        "method": "QuantumNow feature selection",
        "status": quantum_selection["status"],
        "number_of_features": len(quantum_selection["selected_features"]),
        "runtime_sec": quantum_selection["runtime_sec"],
        "accuracy_reference": quantum_selection["reason"],
    },
])

display(quantum_comparison_df)
print("Classical selected features:")
print(classical_selection["selected_features"])
  `),

  md(`
## 20. Export Models

Models and preprocessing objects are saved for reproducible inference and dashboard integration.
  `),
  code(`
joblib.dump(rf_model, MODEL_DIR / "random_forest.pkl")
joblib.dump(xgb_best, MODEL_DIR / "xgboost.pkl")
joblib.dump(tree_preprocessor, MODEL_DIR / "tree_preprocessor.pkl")
joblib.dump(scaled_preprocessor, MODEL_DIR / "scaler.pkl")
lstm_model.save(MODEL_DIR / "lstm.keras")

print(f"Models exported to: {MODEL_DIR}")
  `),

  md(`
## 21. Export Metrics

The notebook exports processed data, metrics, model comparisons, feature importance, and predictions in dashboard-friendly formats.
  `),
  code(`
processed_path = OUTPUT_DIR / "processed_dataset.csv"
metrics_path = OUTPUT_DIR / "metrics.json"
comparison_path = OUTPUT_DIR / "comparison.csv"
feature_importance_path = OUTPUT_DIR / "feature_importance.csv"
predictions_path = OUTPUT_DIR / "predictions.csv"
horizon_path = OUTPUT_DIR / "horizon_evaluation.csv"
quantum_path = OUTPUT_DIR / "quantum_optimization_comparison.csv"

dataset.to_csv(processed_path, index=False)
comparison_df.to_csv(comparison_path, index=False)
feature_importance.to_csv(feature_importance_path, index=False)
horizon_df.to_csv(horizon_path, index=False)
quantum_comparison_df.to_csv(quantum_path, index=False)

predictions_df = pd.concat(prediction_frames, ignore_index=True) if prediction_frames else pd.DataFrame()
predictions_df.to_csv(predictions_path, index=False)

metrics_payload = {
    "project": PROJECT_NAME,
    "random_seed": SEED,
    "config": CONFIG,
    "validation_report": validation_report,
    "model_metrics": metrics_records,
    "best_soh_model_by_rmse": best_soh_model_name,
    "best_rul_model_by_rmse": best_rul_model_name,
    "horizon_evaluation": horizon_results,
    "quantum_note": "QuantumNow adapter is present but no quantum optimizer was executed.",
}

with open(metrics_path, "w", encoding="utf-8") as handle:
    json.dump(metrics_payload, handle, indent=2)

print("Exported files:")
for path in [processed_path, metrics_path, comparison_path, feature_importance_path, predictions_path, horizon_path, quantum_path]:
    print(f"- {path}")
  `),

  md(`
## 22. Generate Dashboard Files

The final section creates compact JSON/CSV artifacts that a React dashboard can load directly. These files include KPI cards, model metrics, feature importance, predictions, degradation trajectories, and forecast-horizon summaries.
  `),
  code(`
latest_rows = (
    dataset.sort_values([battery_col, "cycle_index"])
    .groupby(battery_col)
    .tail(1)
    .copy()
)

dashboard_payload = {
    "project": PROJECT_NAME,
    "generated_at_utc": pd.Timestamp.utcnow().isoformat(),
    "kpis": {
        "battery_count": int(dataset[battery_col].nunique()),
        "cycle_rows": int(len(dataset)),
        "mean_latest_soh": float(latest_rows["soh"].mean()),
        "mean_latest_rul": float(latest_rows["rul"].mean()),
        "best_soh_model": best_soh_model_name,
        "best_rul_model": best_rul_model_name,
    },
    "latest_battery_state": latest_rows[
        [battery_col, "cycle_index", capacity_col, "soh", "rul", "capacity_loss_pct"]
    ].to_dict(orient="records"),
    "model_comparison": comparison_df.to_dict(orient="records"),
    "feature_importance": feature_importance.head(25).to_dict(orient="records"),
    "horizon_evaluation": horizon_df.to_dict(orient="records"),
    "quantum_status": quantum_comparison_df.to_dict(orient="records"),
}

trajectory_cols = [battery_col, "cycle_index", capacity_col, "soh", "rul"]
trajectory_df = dataset[trajectory_cols].copy()

with open(DASHBOARD_DIR / "dashboard_data.json", "w", encoding="utf-8") as handle:
    json.dump(dashboard_payload, handle, indent=2)
trajectory_df.to_csv(DASHBOARD_DIR / "battery_trajectories.csv", index=False)
comparison_df.to_csv(DASHBOARD_DIR / "model_comparison.csv", index=False)
feature_importance.head(25).to_csv(DASHBOARD_DIR / "feature_importance.csv", index=False)
predictions_df.to_csv(DASHBOARD_DIR / "predictions.csv", index=False)

print(f"Dashboard artifacts exported to: {DASHBOARD_DIR}")
for path in sorted(DASHBOARD_DIR.iterdir()):
    print(f"- {path.name}")
  `),

  md(`
## Research Summary

Use the exported \`metrics.json\` and \`comparison.csv\` as the source of truth for actual model results. Report SoH and RUL accuracy from the executed notebook, not from assumed or placeholder values.
  `),
];

const notebook = {
  cells,
  metadata: {
    kernelspec: {
      display_name: "Python 3",
      language: "python",
      name: "python3",
    },
    language_info: {
      name: "python",
      version: "3.10",
      mimetype: "text/x-python",
      codemirror_mode: {
        name: "ipython",
        version: 3,
      },
      file_extension: ".py",
      nbconvert_exporter: "python",
      pygments_lexer: "ipython3",
    },
    colab: {
      provenance: [],
      gpuType: "T4",
    },
    accelerator: "GPU",
  },
  nbformat: 4,
  nbformat_minor: 5,
};

fs.mkdirSync(path.dirname(NOTEBOOK_PATH), { recursive: true });
fs.writeFileSync(NOTEBOOK_PATH, `${JSON.stringify(notebook, null, 2)}\n`, "utf8");
console.log(`Wrote ${NOTEBOOK_PATH}`);
