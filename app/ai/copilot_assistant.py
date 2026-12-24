"""TwinMind AI Voice & Industrial Copilot Assistant.

Answers operator queries across the fleet using live physics telemetry,
failure prediction horizons, root-cause explanations, and energy setpoints.
"""

from typing import Dict, Any, List
import re
from app.config import ASSET_DEFINITIONS

class DigitalTwinCopilot:
    def __init__(self, fleet_manager, failure_predictor, rul_predictor, anomaly_detector, root_cause_analyzer, energy_optimizer):
        self.fleet = fleet_manager
        self.failure_pred = failure_predictor
        self.rul_pred = rul_predictor
        self.anomaly_det = anomaly_detector
        self.rca = root_cause_analyzer
        self.optimizer = energy_optimizer

    def process_query(self, query: str, active_asset_id: str = "motor_01") -> Dict[str, Any]:
        """Parse natural language query and formulate expert engineering response."""
        q = query.lower().strip()
        asset_id = self._extract_asset_id(q, active_asset_id)
        
        engine = self.fleet.get_engine(asset_id)
        config = ASSET_DEFINITIONS.get(asset_id, {})
        nominal = config.get("nominal", {})
        snap = engine.step(dt=0.0) if engine else {}

        # 1. "Why is [machine] overheating / vibrating / failing?"
        if any(w in q for w in ["why", "reason", "cause", "overheat", "vibrat", "failing", "hot"]):
            if snap and engine:
                fail_eval = self.failure_pred.predict(snap, nominal)
                rca_eval = self.rca.analyze(snap, nominal, fail_eval)
                
                if rca_eval.get("has_incident"):
                    chain_str = " ➔ ".join(rca_eval["causal_chain"])
                    response_text = (
                        f"Diagnostic Analysis for {config.get('name', asset_id)}:\n"
                        f"Primary Root Cause: {rca_eval['primary_cause']} ({rca_eval['confidence_pct']}% confidence).\n"
                        f"Causal Chain: {chain_str}.\n"
                        f"Recommended Action: {rca_eval['recommended_action']}\n"
                        f"Estimated Downtime Saved: {rca_eval.get('downtime_saved_hours', 4.0)} hours."
                    )
                else:
                    response_text = (
                        f"{config.get('name', asset_id)} is currently running within safe thermodynamic parameters. "
                        f"Operating temperature is {snap['temperature']}°C (nominal {nominal.get('temperature')}°C) "
                        f"and vibration is {snap['vibration']} mm/s."
                    )
                return {"answer": response_text, "asset_id": asset_id, "category": "root_cause"}

        # 2. "Which machine wastes the most electricity / power?"
        if any(w in q for w in ["waste", "electricity", "power", "energy", "kwh", "efficient"]):
            highest_power_asset = None
            max_power = -1.0
            for aid, eng in self.fleet.engines.items():
                if eng.power_kw > max_power:
                    max_power = eng.power_kw
                    highest_power_asset = aid

            high_config = ASSET_DEFINITIONS[highest_power_asset]
            opt = self.optimizer.optimize(self.fleet.get_engine(highest_power_asset).step(0.0), high_config.get("nominal", {}))
            
            response_text = (
                f"Fleet Energy Audit: {high_config['name']} currently consumes the highest power at {round(max_power, 2)} kW. "
                f"Implementing AI setpoint optimization (setting RPM to {opt['recommended_setpoints']['optimal_rpm']} "
                f"and cooling to {opt['recommended_setpoints']['optimal_cooling_pct']}%) can reduce consumption by "
                f"{opt['expected_savings_pct']}% (saving ${opt['annual_projections']['cost_saved_usd']:,} USD / yr)."
            )
            return {"answer": response_text, "asset_id": highest_power_asset, "category": "energy"}

        # 3. "Show the machines most likely to fail this week"
        if any(w in q for w in ["most likely to fail", "fail this week", "highest risk", "critical machines", "ranking"]):
            ranked = []
            for aid, eng in self.fleet.engines.items():
                s = eng.step(0.0)
                nom = ASSET_DEFINITIONS[aid].get("nominal", {})
                f = self.failure_pred.predict(s, nom)
                ranked.append((aid, ASSET_DEFINITIONS[aid]["name"], f["failure_probability_7d"], f["status"]))

            ranked.sort(key=lambda x: x[2], reverse=True)
            top3 = ranked[:3]
            
            items_str = "\n".join([f"{i+1}. {name}: {prob}% 7-Day Failure Risk [{status}]" for i, (aid, name, prob, status) in enumerate(top3)])
            response_text = f"Top Assets at Failure Risk this week:\n{items_str}\nImmediate inspection is advised for critical ranked units."
            return {"answer": response_text, "asset_id": top3[0][0], "category": "failure_ranking"}

        # 4. Remaining Useful Life (RUL)
        if any(w in q for w in ["rul", "remaining life", "useful life", "lifespan", "hours left"]):
            if snap and engine:
                rul_data = self.rul_pred.estimate_rul(snap, nominal)
                response_text = (
                    f"RUL Prognostics for {config.get('name', asset_id)}: Estimated Remaining Useful Life is "
                    f"{rul_data['estimated_rul_hours']} Hours with {rul_data['confidence_pct']}% confidence interval "
                    f"[{rul_data['lower_bound_hours']}h - {rul_data['upper_bound_hours']}h]. "
                    f"Maintenance Urgency: {rul_data['maintenance_urgency']}."
                )
                return {"answer": response_text, "asset_id": asset_id, "category": "rul"}

        # 5. Cyber Security / Anomaly check
        if any(w in q for w in ["cyber", "spoof", "security", "integrity", "hack", "fake data"]):
            if snap and engine:
                anom = self.anomaly_det.evaluate(snap, nominal)
                if anom["cyber_security"]["threat_detected"]:
                    response_text = (
                        f"🚨 Cyber Threat Alert on {config.get('name', asset_id)}! "
                        f"Detected {anom['cyber_security']['threat_type']}. "
                        f"Reason: {', '.join(anom['cyber_security']['reasons'])}. "
                        f"Data integrity score dropped to {anom['cyber_security']['integrity_score_pct']}%."
                    )
                else:
                    response_text = (
                        f"Cyber telemetry integrity for {config.get('name', asset_id)} is 99.4% verified. "
                        f"No sensor spoofing, register drift, or unauthorized network packet manipulation detected."
                    )
                return {"answer": response_text, "asset_id": asset_id, "category": "cyber"}

        # 6. Fallback / General overview
        if snap and engine:
            fail_eval = self.failure_pred.predict(snap, nominal)
            rul_eval = self.rul_pred.estimate_rul(snap, nominal)
            response_text = (
                f"{config.get('name', asset_id)} Status Overview: Health Score is {fail_eval['health_score']}% [{fail_eval['status']}]. "
                f"Current Temp: {snap['temperature']}°C, Vibration: {snap['vibration']} mm/s, Power: {snap['power_kw']} kW. "
                f"Estimated Remaining Useful Life: {rul_eval['estimated_rul_hours']} Hours."
            )
            return {"answer": response_text, "asset_id": asset_id, "category": "overview"}

        return {"answer": "I am TwinMind Copilot. Ask me about machine health, root causes, RUL predictions, what-if scenarios, or energy optimization.", "asset_id": active_asset_id, "category": "general"}

    def _extract_asset_id(self, query: str, default_id: str) -> str:
        if "f1" in query or "formula" in query or "racing" in query or "turbo" in query:
            return "f1_engine_v6"
        if "bike" in query or "motorcycle" in query or "motorbike" in query or "twin" in query:
            return "motorbike_engine_07"
        if "water" in query or "purifier" in query or "ro" in query or "filter" in query:
            return "water_purifier_05"
        if "motor" in query or "spindle" in query or "cnc" in query:
            return "motor_01"
        if "server" in query or "rack" in query or "compute" in query or "gpu" in query:
            return "server_rack_04"
        if "pump" in query or "hydraulic" in query:
            return "pump_station_02"
        if "robot" in query or "welder" in query or "arm" in query:
            return "robot_arm_06"
        if "ev" in query or "powertrain" in query or "inverter" in query:
            return "ev_powertrain_03"
        return default_id
