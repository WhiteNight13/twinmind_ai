"""FastAPI Application & Real-Time WebSocket Server for TwinMind AI."""

import asyncio
import time
from contextlib import asynccontextmanager
from typing import Dict, Any, List, Optional
from fastapi import FastAPI, WebSocket, WebSocketDisconnect, HTTPException
from fastapi.responses import HTMLResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from app.config import ASSET_DEFINITIONS, SIMULATION_SETTINGS
from app.engine.fleet_manager import FleetManager
from app.engine.what_if import WhatIfSimulator
from app.ai.failure_predictor import FailurePredictor
from app.ai.rul_model import RULPredictor
from app.ai.anomaly_detector import AnomalyDetector
from app.ai.root_cause import RootCauseAnalyzer
from app.ai.energy_optimizer import EnergyOptimizer
from app.ai.self_learning import SelfLearningTracker
from app.ai.copilot_assistant import DigitalTwinCopilot
from app.reports.report_generator import ReportGenerator

# Initialize Core Subsystems
fleet_manager = FleetManager()
what_if_simulator = WhatIfSimulator(fleet_manager)
failure_predictor = FailurePredictor()
rul_predictor = RULPredictor()
anomaly_detector = AnomalyDetector()
root_cause_analyzer = RootCauseAnalyzer()
energy_optimizer = EnergyOptimizer()
self_learning_tracker = SelfLearningTracker()
copilot = DigitalTwinCopilot(
    fleet_manager, failure_predictor, rul_predictor,
    anomaly_detector, root_cause_analyzer, energy_optimizer
)
report_generator = ReportGenerator(
    fleet_manager, failure_predictor, rul_predictor,
    anomaly_detector, root_cause_analyzer, energy_optimizer
)

# Active WebSocket connections
active_connections: List[WebSocket] = []
is_simulating = True

# Background Telemetry & AI Evaluation Worker
async def simulation_worker():
    while is_simulating:
        try:
            # 1. Step physics engine
            dt = SIMULATION_SETTINGS["tick_interval_ms"] / 1000.0
            snapshots = fleet_manager.tick(dt=dt)
            
            # 2. Run AI prognostic models for all assets
            ai_results = {}
            for asset_id, snap in snapshots.items():
                nominal = ASSET_DEFINITIONS[asset_id].get("nominal", {})
                fail_eval = failure_predictor.predict(snap, nominal)
                rul_eval = rul_predictor.estimate_rul(snap, nominal)
                anom_eval = anomaly_detector.evaluate(snap, nominal)
                rca_eval = root_cause_analyzer.analyze(snap, nominal, fail_eval)
                opt_eval = energy_optimizer.optimize(snap, nominal)

                ai_results[asset_id] = {
                    "telemetry": snap,
                    "failure_prediction": fail_eval,
                    "rul": rul_eval,
                    "anomaly": anom_eval,
                    "root_cause": rca_eval,
                    "energy_optimization": opt_eval,
                    "health_score": fail_eval["health_score"],
                    "failure_probability_24h": fail_eval["failure_probability_24h"],
                    "status": fail_eval["status"]
                }

            fleet_kpis = fleet_manager.compute_fleet_kpis(ai_results)
            learning_data = self_learning_tracker.get_learning_status()

            payload = {
                "type": "telemetry_packet",
                "timestamp": time.time(),
                "fleet_kpis": fleet_kpis,
                "assets": ai_results,
                "self_learning": learning_data
            }

            # 3. Broadcast to all active clients
            disconnected = []
            for ws in active_connections:
                try:
                    await ws.send_json(payload)
                except Exception:
                    disconnected.append(ws)

            for ws in disconnected:
                if ws in active_connections:
                    active_connections.remove(ws)

        except Exception as e:
            print(f"Simulation loop error: {e}")

        await asyncio.sleep(SIMULATION_SETTINGS["tick_interval_ms"] / 1000.0)

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup
    sim_task = asyncio.create_task(simulation_worker())
    yield
    # Shutdown
    global is_simulating
    is_simulating = False
    sim_task.cancel()

app = FastAPI(title="TwinMind AI", version="1.0.0", lifespan=lifespan)

# Request Models
class ControlParametersRequest(BaseModel):
    rpm: Optional[float] = None
    load_pct: Optional[float] = None
    cooling_pct: Optional[float] = None
    ambient_temp: Optional[float] = None

class FaultInjectionRequest(BaseModel):
    fault_id: str
    active: bool = True

class WhatIfRequest(BaseModel):
    asset_id: str
    rpm: Optional[float] = None
    load_pct: Optional[float] = None
    cooling_pct: Optional[float] = None
    ambient_temp: Optional[float] = None
    bearing_wear_pct: Optional[float] = None
    sim_steps: Optional[int] = 50

class CopilotChatRequest(BaseModel):
    query: str
    active_asset_id: Optional[str] = "motor_01"

# ----------------- REST API Endpoints ----------------- #

@app.get("/api/fleet")
async def get_fleet_overview():
    """Retrieve full fleet metadata and baseline configurations."""
    return {
        "assets": fleet_manager.get_all_assets_info(),
        "definitions": ASSET_DEFINITIONS
    }

@app.post("/api/asset/{asset_id}/controls")
async def set_asset_controls(asset_id: str, req: ControlParametersRequest):
    """Dynamically adjust operator control variables."""
    engine = fleet_manager.get_engine(asset_id)
    if not engine:
        raise HTTPException(status_code=404, detail="Asset not found")
    engine.set_control_parameters(
        rpm=req.rpm, load_pct=req.load_pct,
        cooling_pct=req.cooling_pct, ambient_temp=req.ambient_temp
    )
    return {"status": "success", "asset_id": asset_id}

@app.post("/api/asset/{asset_id}/fault")
async def inject_asset_fault(asset_id: str, req: FaultInjectionRequest):
    """Trigger or clear a physical or cyber fault."""
    engine = fleet_manager.get_engine(asset_id)
    if not engine:
        raise HTTPException(status_code=404, detail="Asset not found")
    engine.apply_fault(req.fault_id, req.active)
    return {"status": "success", "asset_id": asset_id, "fault_id": req.fault_id, "active": req.active}

@app.post("/api/what-if/simulate")
async def run_what_if_simulation(req: WhatIfRequest):
    """Execute counterfactual forward simulation trajectory."""
    result = what_if_simulator.simulate_scenario(
        asset_id=req.asset_id,
        rpm=req.rpm,
        load_pct=req.load_pct,
        cooling_pct=req.cooling_pct,
        ambient_temp=req.ambient_temp,
        bearing_wear_pct=req.bearing_wear_pct,
        sim_steps=req.sim_steps or 50
    )
    return result

@app.get("/api/what-if/presets/{asset_id}")
async def get_what_if_presets(asset_id: str):
    """Retrieve 3 standard operational scenarios (Sprint, Eco, Overhaul)."""
    return {"scenarios": what_if_simulator.get_preset_scenarios(asset_id)}

@app.get("/api/time-travel/{asset_id}/timeline")
async def get_time_travel_timeline(asset_id: str):
    """Retrieve recorded frame boundary limits for scrubber."""
    return fleet_manager.time_travel.get_timeline_range(asset_id)

@app.get("/api/time-travel/{asset_id}/frame/{index}")
async def get_time_travel_frame(asset_id: str, index: int):
    """Retrieve recorded telemetry snapshot at given frame index."""
    frame = fleet_manager.time_travel.get_frame_at_index(asset_id, index)
    if not frame:
        raise HTTPException(status_code=404, detail="Frame not found")
    return frame

@app.post("/api/copilot/chat")
async def copilot_chat(req: CopilotChatRequest):
    """Process natural language or voice query."""
    res = copilot.process_query(req.query, req.active_asset_id or "motor_01")
    return res

@app.get("/api/self-learning/status")
async def get_self_learning_status():
    """Retrieve model training metrics and accuracy progression."""
    return self_learning_tracker.get_learning_status()

@app.post("/api/self-learning/retrain")
async def trigger_retrain():
    """Trigger online model fine-tuning pass."""
    return self_learning_tracker.trigger_online_retrain()

@app.get("/api/reports/{report_type}", response_class=HTMLResponse)
async def generate_report(report_type: str = "executive"):
    """Generate printable HTML/PDF diagnostic report."""
    html_content = report_generator.generate_html_report(report_type)
    return HTMLResponse(content=html_content)

# ----------------- WebSocket Live Telemetry ----------------- #

@app.websocket("/ws/telemetry")
async def websocket_telemetry_endpoint(websocket: WebSocket):
    await websocket.accept()
    active_connections.append(websocket)
    try:
        while True:
            # Keep-alive / handle client incoming messages
            data = await websocket.receive_text()
    except WebSocketDisconnect:
        if websocket in active_connections:
            active_connections.remove(websocket)
    except Exception:
        if websocket in active_connections:
            active_connections.remove(websocket)

# Mount Static Assets
app.mount("/", StaticFiles(directory="app/static", html=True), name="static")
