"""Multi-Twin Fleet Management & Industrial Coordination Hub."""

import time
from typing import Dict, Any, List, Optional
from app.config import ASSET_DEFINITIONS, SIMULATION_SETTINGS
from app.engine.physics import AssetPhysicsEngine
from app.engine.time_travel import TimeTravelRecorder
from app.engine.fault_injection import FaultManager

class FleetManager:
    def __init__(self):
        self.engines: Dict[str, AssetPhysicsEngine] = {}
        self.fault_managers: Dict[str, FaultManager] = {}
        self.time_travel = TimeTravelRecorder(max_history_per_asset=SIMULATION_SETTINGS["time_travel_max_points"])
        
        # Initialize all 5 industrial digital twins
        for asset_id, config in ASSET_DEFINITIONS.items():
            engine = AssetPhysicsEngine(asset_id, config)
            self.engines[asset_id] = engine
            self.fault_managers[asset_id] = FaultManager(engine)

        self.last_tick_time = time.time()
        self.total_energy_kwh = 1420.5  # Simulated accumulated fleet consumption
        self.total_operating_hours = 3840.0

    def get_engine(self, asset_id: str) -> Optional[AssetPhysicsEngine]:
        return self.engines.get(asset_id)

    def get_all_assets_info(self) -> List[Dict[str, Any]]:
        assets_info = []
        for asset_id, config in ASSET_DEFINITIONS.items():
            engine = self.engines[asset_id]
            assets_info.append({
                "id": asset_id,
                "name": config["name"],
                "type": config["type"],
                "icon": config["icon"],
                "description": config["description"],
                "current_temp": engine.temperature,
                "current_vib": engine.vibration,
                "current_power": engine.power_kw,
                "bearing_wear": engine.bearing_wear_pct
            })
        return assets_info

    def tick(self, dt: float = 0.2) -> Dict[str, Any]:
        """Advance all digital twin simulations and record telemetry."""
        snapshots = {}
        fleet_power = 0.0

        for asset_id, engine in self.engines.items():
            snap = engine.step(dt=dt)
            self.time_travel.record(asset_id, snap)
            snapshots[asset_id] = snap
            fleet_power += snap["power_kw"]

        # Accumulate energy (kWh = kW * hours)
        hours_elapsed = dt / 3600.0
        self.total_energy_kwh += fleet_power * hours_elapsed
        self.total_operating_hours += hours_elapsed

        return snapshots

    def compute_fleet_kpis(self, ai_evaluations: Dict[str, Any]) -> Dict[str, Any]:
        """Compute high-level industrial fleet KPI statistics."""
        total_health = 0.0
        max_failure_prob = 0.0
        total_power = 0.0
        critical_count = 0
        warning_count = 0
        healthy_count = 0

        heatmap = []

        for asset_id, engine in self.engines.items():
            ai_data = ai_evaluations.get(asset_id, {})
            health_score = ai_data.get("health_score", 95.0)
            failure_prob = ai_data.get("failure_probability_24h", 5.0)
            status = ai_data.get("status", "HEALTHY")

            total_health += health_score
            max_failure_prob = max(max_failure_prob, failure_prob)
            total_power += engine.power_kw

            if status == "CRITICAL" or failure_prob >= 75.0:
                color = "CRITICAL"
                critical_count += 1
            elif status == "WARNING" or failure_prob >= 35.0:
                color = "WARNING"
                warning_count += 1
            else:
                color = "HEALTHY"
                healthy_count += 1

            heatmap.append({
                "asset_id": asset_id,
                "name": ASSET_DEFINITIONS[asset_id]["name"],
                "type": ASSET_DEFINITIONS[asset_id]["type"],
                "health_score": health_score,
                "failure_probability_24h": failure_prob,
                "status_color": color,
                "temperature": engine.temperature,
                "vibration": engine.vibration,
                "power_kw": engine.power_kw
            })

        avg_health = round(total_health / max(1, len(self.engines)), 1)
        oee = round(min(98.5, max(60.0, avg_health * 0.94 + 3.2)), 1)
        carbon_kg = round(self.total_energy_kwh * 0.42, 1)  # 0.42 kg CO2 per kWh

        return {
            "overall_health_score": avg_health,
            "machine_availability_pct": round(99.2 if critical_count == 0 else 94.5 - (critical_count * 8.0), 1),
            "oee_pct": oee,
            "total_power_kw": round(total_power, 2),
            "accumulated_energy_kwh": round(self.total_energy_kwh, 2),
            "carbon_footprint_kg": carbon_kg,
            "mtbf_hours": 720.0 if critical_count == 0 else 180.0,
            "mttr_hours": 2.5,
            "fleet_counts": {
                "total": len(self.engines),
                "healthy": healthy_count,
                "warning": warning_count,
                "critical": critical_count
            },
            "heatmap": heatmap
        }
