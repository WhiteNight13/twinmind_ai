"""Automated Test Suite for TwinMind AI Platform."""

import unittest
from app.config import ASSET_DEFINITIONS
from app.engine.physics import AssetPhysicsEngine
from app.engine.fault_injection import FaultManager
from app.engine.fleet_manager import FleetManager
from app.engine.what_if import WhatIfSimulator
from app.ai.failure_predictor import FailurePredictor
from app.ai.rul_model import RULPredictor
from app.ai.anomaly_detector import AnomalyDetector
from app.ai.root_cause import RootCauseAnalyzer
from app.ai.energy_optimizer import EnergyOptimizer
from app.ai.copilot_assistant import DigitalTwinCopilot
from app.reports.report_generator import ReportGenerator

class TestTwinMindAI(unittest.TestCase):
    def setUp(self):
        self.fleet = FleetManager()
        self.what_if = WhatIfSimulator(self.fleet)
        self.failure_pred = FailurePredictor()
        self.rul_pred = RULPredictor()
        self.anomaly_det = AnomalyDetector()
        self.rca = RootCauseAnalyzer()
        self.energy_opt = EnergyOptimizer()
        self.copilot = DigitalTwinCopilot(
            self.fleet, self.failure_pred, self.rul_pred,
            self.anomaly_det, self.rca, self.energy_opt
        )
        self.report_gen = ReportGenerator(
            self.fleet, self.failure_pred, self.rul_pred,
            self.anomaly_det, self.rca, self.energy_opt
        )

    def test_physics_engine_nominal_step(self):
        engine = self.fleet.get_engine("motor_01")
        self.assertIsNotNone(engine)
        snap = engine.step(dt=0.2)
        self.assertIn("temperature", snap)
        self.assertIn("vibration", snap)
        self.assertIn("power_kw", snap)
        self.assertGreater(snap["rpm"], 2000.0)
        self.assertGreater(snap["efficiency"], 60.0)

    def test_f1_engine_physics_and_rca(self):
        engine = self.fleet.get_engine("f1_engine_v6")
        self.assertIsNotNone(engine)
        snap = engine.step(dt=0.2)
        self.assertGreater(snap["rpm"], 8000.0)
        self.assertGreater(snap["power_kw"], 400.0)

        # Inject bearing fatigue on F1 engine
        engine.apply_fault("bearing_wear", active=True)
        snap_fault = engine.step(dt=0.5)
        nom = ASSET_DEFINITIONS["f1_engine_v6"]["nominal"]
        f_eval = self.failure_pred.predict(snap_fault, nom)
        rca_res = self.rca.analyze(snap_fault, nom, f_eval)
        self.assertTrue(rca_res["has_incident"])
        self.assertIn("MGU-H", rca_res["primary_cause"])

    def test_motorbike_and_water_purifier_rca(self):
        # Motorbike
        mb_engine = self.fleet.get_engine("motorbike_engine_07")
        mb_engine.apply_fault("bearing_wear", active=True)
        mb_snap = mb_engine.step(0.5)
        mb_nom = ASSET_DEFINITIONS["motorbike_engine_07"]["nominal"]
        mb_rca = self.rca.analyze(mb_snap, mb_nom, self.failure_pred.predict(mb_snap, mb_nom))
        self.assertIn("Desmodromic", mb_rca["primary_cause"])

        # Water Purifier
        wp_engine = self.fleet.get_engine("water_purifier_05")
        wp_engine.apply_fault("bearing_wear", active=True)
        wp_snap = wp_engine.step(0.5)
        wp_nom = ASSET_DEFINITIONS["water_purifier_05"]["nominal"]
        wp_rca = self.rca.analyze(wp_snap, wp_nom, self.failure_pred.predict(wp_snap, wp_nom))
        self.assertIn("Plunger", wp_rca["primary_cause"])

    def test_fault_injection_bearing_wear(self):
        engine = self.fleet.get_engine("motor_01")
        fm = FaultManager(engine)
        fm.inject_fault("bearing_wear", active=True)
        self.assertTrue(engine.fault_bearing_wear)
        
        # Advance simulation and verify vibration and wear increase
        for _ in range(5):
            snap = engine.step(dt=0.5)
        self.assertGreater(snap["bearing_wear_pct"], 40.0)
        self.assertGreater(snap["vibration"], 2.0)
        
        # Reset fault
        fm.inject_fault("bearing_wear", active=False)
        self.assertFalse(engine.fault_bearing_wear)

    def test_ai_failure_prediction(self):
        engine = self.fleet.get_engine("motor_01")
        snap = engine.step(dt=0.2)
        nom = ASSET_DEFINITIONS["motor_01"]["nominal"]
        res = self.failure_pred.predict(snap, nom)
        
        self.assertIn("health_score", res)
        self.assertIn("failure_probability_1h", res)
        self.assertIn("failure_probability_24h", res)
        self.assertIn("failure_probability_7d", res)
        self.assertTrue(res["failure_probability_7d"] >= res["failure_probability_24h"])

    def test_rul_estimation(self):
        engine = self.fleet.get_engine("motor_01")
        snap = engine.step(dt=0.2)
        nom = ASSET_DEFINITIONS["motor_01"]["nominal"]
        res = self.rul_pred.estimate_rul(snap, nom)
        
        self.assertIn("estimated_rul_hours", res)
        self.assertIn("confidence_pct", res)
        self.assertGreater(res["estimated_rul_hours"], 0.0)
        self.assertGreater(len(res["predictive_timeline"]), 0)

    def test_anomaly_and_cyber_detection(self):
        engine = self.fleet.get_engine("motor_01")
        snap = engine.step(dt=0.2)
        nom = ASSET_DEFINITIONS["motor_01"]["nominal"]
        res = self.anomaly_det.evaluate(snap, nom)
        
        self.assertIn("is_anomaly", res)
        self.assertIn("cyber_security", res)
        self.assertFalse(res["cyber_security"]["threat_detected"])

        # Inject cyber spoof
        engine.apply_fault("sensor_spoof", active=True)
        snap_spoof = engine.step(dt=0.2)
        res_spoof = self.anomaly_det.evaluate(snap_spoof, nom)
        self.assertTrue(res_spoof["cyber_security"]["threat_detected"])

    def test_root_cause_analysis(self):
        engine = self.fleet.get_engine("motor_01")
        engine.apply_fault("bearing_wear", active=True)
        snap = engine.step(dt=0.5)
        nom = ASSET_DEFINITIONS["motor_01"]["nominal"]
        f_eval = self.failure_pred.predict(snap, nom)
        rca_res = self.rca.analyze(snap, nom, f_eval)
        
        self.assertTrue(rca_res["has_incident"])
        self.assertIn("Bearing", rca_res["primary_cause"])
        self.assertGreater(len(rca_res["causal_chain"]), 2)

    def test_what_if_simulation(self):
        res = self.what_if.simulate_scenario("f1_engine_v6", rpm=14000, load_pct=95, cooling_pct=80)
        self.assertIn("deltas", res)
        self.assertIn("delta_temperature_c", res["deltas"])
        self.assertIn("delta_power_kw", res["deltas"])
        self.assertIn("trajectory", res)

    def test_energy_optimization(self):
        engine = self.fleet.get_engine("motor_01")
        snap = engine.step(dt=0.2)
        nom = ASSET_DEFINITIONS["motor_01"]["nominal"]
        res = self.energy_opt.optimize(snap, nom)
        
        self.assertIn("expected_savings_pct", res)
        self.assertIn("recommended_setpoints", res)
        self.assertGreater(res["expected_savings_pct"], 0.0)

    def test_copilot_assistant(self):
        ans = self.copilot.process_query("Why is Formula 1 engine overheating?", "f1_engine_v6")
        self.assertIn("answer", ans)
        self.assertIn("f1_engine_v6", ans["asset_id"])

    def test_report_generator(self):
        html = self.report_gen.generate_html_report("executive")
        self.assertIn("TwinMind AI", html)
        self.assertIn("Fleet Health Score", html)
        self.assertIn("Formula 1", html)
        self.assertIn("Water Purifier", html)

if __name__ == "__main__":
    unittest.main()
