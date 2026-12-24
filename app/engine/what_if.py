"""What-If Counterfactual Simulation Engine.

Allows engineers to test operational modifications in virtual sandboxes
without risking hardware, showing forward predictive trajectories and delta metrics.
"""

from typing import Dict, Any, List
import copy
from app.engine.physics import AssetPhysicsEngine

class WhatIfSimulator:
    def __init__(self, fleet_manager):
        self.fleet_manager = fleet_manager

    def simulate_scenario(self, asset_id: str, 
                          rpm: float = None, 
                          load_pct: float = None, 
                          cooling_pct: float = None, 
                          ambient_temp: float = None,
                          bearing_wear_pct: float = None,
                          sim_steps: int = 50) -> Dict[str, Any]:
        """Run a forward physics simulation on a cloned asset state."""
        live_engine = self.fleet_manager.get_engine(asset_id)
        if not live_engine:
            return {"error": f"Asset {asset_id} not found"}

        # Deep-copy current state to sandbox engine
        sandbox_engine = AssetPhysicsEngine(asset_id, live_engine.config)
        sandbox_engine.rpm = live_engine.rpm
        sandbox_engine.target_rpm = rpm if rpm is not None else live_engine.target_rpm
        sandbox_engine.load_pct = load_pct if load_pct is not None else live_engine.load_pct
        sandbox_engine.cooling_pct = cooling_pct if cooling_pct is not None else live_engine.cooling_pct
        sandbox_engine.ambient_temp = ambient_temp if ambient_temp is not None else live_engine.ambient_temp
        sandbox_engine.temperature = live_engine.temperature
        sandbox_engine.vibration = live_engine.vibration
        sandbox_engine.lubrication_pct = live_engine.lubrication_pct
        sandbox_engine.bearing_wear_pct = bearing_wear_pct if bearing_wear_pct is not None else live_engine.bearing_wear_pct
        
        # Baseline snapshot
        baseline_temp = live_engine.temperature
        baseline_power = live_engine.power_kw
        baseline_vib = live_engine.vibration
        
        # Forward integrate
        trajectory = []
        for step in range(sim_steps):
            snap = sandbox_engine.step(dt=0.5)
            trajectory.append({
                "step": step + 1,
                "temperature": snap["temperature"],
                "vibration": snap["vibration"],
                "power_kw": snap["power_kw"],
                "efficiency": snap["efficiency"],
                "bearing_wear_pct": snap["bearing_wear_pct"]
            })

        final_snap = trajectory[-1]
        
        # Delta calculations
        delta_temp = round(final_snap["temperature"] - baseline_temp, 2)
        delta_temp_pct = round(((final_snap["temperature"] - baseline_temp) / max(1.0, baseline_temp)) * 100.0, 1)
        delta_power = round(final_snap["power_kw"] - baseline_power, 2)
        delta_power_pct = round(((final_snap["power_kw"] - baseline_power) / max(0.1, baseline_power)) * 100.0, 1)
        delta_vib = round(final_snap["vibration"] - baseline_vib, 2)

        # Predicted RUL impact
        # Higher temperature and wear reduce lifespan exponentially
        wear_stress_factor = (final_snap["temperature"] / max(1.0, baseline_temp)) * (final_snap["vibration"] / max(0.1, baseline_vib))
        rul_impact_pct = round((1.0 - wear_stress_factor) * 35.0, 1)
        if rul_impact_pct > 60.0: rul_impact_pct = 60.0
        if rul_impact_pct < -75.0: rul_impact_pct = -75.0

        # Estimated failure risk change
        failure_risk_delta = round((delta_temp * 1.2) + (delta_vib * 4.5), 1)

        return {
            "asset_id": asset_id,
            "inputs": {
                "rpm": sandbox_engine.target_rpm,
                "load_pct": sandbox_engine.load_pct,
                "cooling_pct": sandbox_engine.cooling_pct,
                "ambient_temp": sandbox_engine.ambient_temp,
                "bearing_wear_pct": sandbox_engine.bearing_wear_pct
            },
            "baseline": {
                "temperature": baseline_temp,
                "power_kw": baseline_power,
                "vibration": baseline_vib
            },
            "projected": {
                "temperature": final_snap["temperature"],
                "power_kw": final_snap["power_kw"],
                "vibration": final_snap["vibration"],
                "efficiency": final_snap["efficiency"]
            },
            "deltas": {
                "delta_temperature_c": delta_temp,
                "delta_temperature_pct": delta_temp_pct,
                "delta_power_kw": delta_power,
                "delta_power_pct": delta_power_pct,
                "delta_vibration": delta_vib,
                "rul_impact_pct": rul_impact_pct,
                "failure_risk_delta_pct": failure_risk_delta
            },
            "trajectory": trajectory[::2]  # Subsample for lightweight transport
        }

    def get_preset_scenarios(self, asset_id: str) -> List[Dict[str, Any]]:
        """Return 3 standard operational presets for comparative what-if analysis."""
        live_engine = self.fleet_manager.get_engine(asset_id)
        if not live_engine:
            return []
        
        nom_rpm = live_engine.nominal.get("rpm", 3000.0)
        nom_load = live_engine.nominal.get("load_pct", 75.0)
        
        scenarios = [
            {
                "id": "scenario_a",
                "name": "Scenario A: High-Throughput Sprint",
                "description": "Increase speed by 15% and load to 90% to meet peak production demand.",
                "result": self.simulate_scenario(asset_id, rpm=nom_rpm * 1.15, load_pct=nom_load * 1.20)
            },
            {
                "id": "scenario_b",
                "name": "Scenario B: Eco & Energy Conservation",
                "description": "Reduce speed by 12%, maximize cooling efficiency (95%) to reduce energy & thermal fatigue.",
                "result": self.simulate_scenario(asset_id, rpm=nom_rpm * 0.88, load_pct=nom_load * 0.85, cooling_pct=95.0)
            },
            {
                "id": "scenario_c",
                "name": "Scenario C: Post-Maintenance Overhaul",
                "description": "Simulates brand-new zero-wear ceramic bearings and fresh lubricant.",
                "result": self.simulate_scenario(asset_id, bearing_wear_pct=0.5, cooling_pct=85.0)
            }
        ]
        return scenarios
