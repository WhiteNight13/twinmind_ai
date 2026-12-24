"""Coupled Physical Differential Mathematical Model for Industrial Digital Twins.

Implements realistic multi-physics coupling:
- Dynamic Thermal Diffusion & Dissipation
- Electromechanical Torque-Current-Power Balance
- Frictional Degradation & Bearing Wear Dynamics
- Multi-Harmonic Vibration Modeling
- Lubrication Breakdown
"""

import math
import random
import time
from typing import Dict, Any

class AssetPhysicsEngine:
    def __init__(self, asset_id: str, config: Dict[str, Any]):
        self.asset_id = asset_id
        self.config = config
        self.nominal = config.get("nominal", {})
        self.limits = config.get("limits", {})
        
        # State variables
        self.rpm = float(self.nominal.get("rpm", 3000.0))
        self.target_rpm = self.rpm
        self.load_pct = float(self.nominal.get("load_pct", 75.0))
        self.cooling_pct = float(self.nominal.get("cooling_pct", 80.0))
        self.ambient_temp = float(self.nominal.get("ambient_temp", 24.0))
        
        self.temperature = float(self.nominal.get("temperature", 52.0))
        self.vibration = float(self.nominal.get("vibration", 1.4))
        self.current = float(self.nominal.get("current", 18.5))
        self.voltage = float(self.nominal.get("voltage", 400.0))
        self.power_kw = float(self.nominal.get("power_kw", 11.2))
        self.efficiency = float(self.nominal.get("efficiency", 92.5))
        
        self.lubrication_pct = float(self.nominal.get("lubrication_pct", 95.0))
        self.bearing_wear_pct = float(self.nominal.get("bearing_wear_pct", 5.0))
        self.stator_temp = self.temperature + 4.5
        self.bearing_temp = self.temperature + 2.0
        
        # Injected fault overrides
        self.fault_bearing_wear = False
        self.fault_cooling_failure = False
        self.fault_electrical_imbalance = False
        self.fault_sensor_spoof = False
        self.fault_load_spike = False

        self.last_update_time = time.time()

    def set_control_parameters(self, rpm: float = None, load_pct: float = None, 
                               cooling_pct: float = None, ambient_temp: float = None):
        """Update operator control inputs."""
        if rpm is not None:
            self.target_rpm = max(0.0, min(15000.0, float(rpm)))
        if load_pct is not None:
            self.load_pct = max(0.0, min(150.0, float(load_pct)))
        if cooling_pct is not None:
            self.cooling_pct = max(0.0, min(100.0, float(cooling_pct)))
        if ambient_temp is not None:
            self.ambient_temp = max(-20.0, min(65.0, float(ambient_temp)))

    def apply_fault(self, fault_type: str, active: bool = True):
        """Toggle physical or cyber faults."""
        if fault_type == "bearing_wear":
            self.fault_bearing_wear = active
            if active:
                self.bearing_wear_pct = min(92.0, self.bearing_wear_pct + 45.0)
                self.lubrication_pct = max(15.0, self.lubrication_pct - 50.0)
            else:
                self.bearing_wear_pct = float(self.nominal.get("bearing_wear_pct", 5.0))
                self.lubrication_pct = float(self.nominal.get("lubrication_pct", 95.0))
        elif fault_type == "cooling_failure":
            self.fault_cooling_failure = active
            if active:
                self.cooling_pct = 15.0
            else:
                self.cooling_pct = float(self.nominal.get("cooling_pct", 80.0))
        elif fault_type == "electrical_imbalance":
            self.fault_electrical_imbalance = active
        elif fault_type == "sensor_spoof":
            self.fault_sensor_spoof = active
        elif fault_type == "load_spike":
            self.fault_load_spike = active

    def step(self, dt: float = 0.2) -> Dict[str, Any]:
        """Advance physics simulation by dt seconds."""
        # 1. Inertial RPM convergence
        rpm_delta = (self.target_rpm - self.rpm) * min(1.0, dt * 2.5)
        self.rpm += rpm_delta

        # 2. Dynamic mechanical load & friction
        effective_load = self.load_pct * (1.35 if self.fault_load_spike else 1.0)
        friction_coeff = 0.015 + (100.0 - self.lubrication_pct) * 0.0008 + (self.bearing_wear_pct * 0.0012)
        
        # 3. Electrical power & Current calculation
        norm_rpm_ratio = max(0.1, self.rpm / max(1.0, self.nominal.get("rpm", 3000.0)))
        base_power = (self.nominal.get("power_kw", 11.2) * (effective_load / 100.0) * norm_rpm_ratio)
        friction_loss_kw = 0.8 * friction_coeff * (self.rpm / 1000.0)**1.5
        
        voltage_fluctuation = random.gauss(0, 1.2)
        if self.fault_electrical_imbalance:
            voltage_fluctuation -= 35.0  # Phase imbalance drop
        eff_voltage = max(100.0, self.voltage + voltage_fluctuation)
        
        # Efficiency model with thermal/wear penalties
        temp_penalty = max(0.0, (self.temperature - 50.0) * 0.08)
        wear_penalty = self.bearing_wear_pct * 0.06
        self.efficiency = max(65.0, self.nominal.get("efficiency", 92.0) - temp_penalty - wear_penalty)
        
        self.power_kw = max(0.5, (base_power + friction_loss_kw) / (self.efficiency / 100.0))
        
        power_factor = 0.88 if not self.fault_electrical_imbalance else 0.72
        self.current = (self.power_kw * 1000.0) / (math.sqrt(3) * eff_voltage * power_factor)
        self.current += random.gauss(0, 0.15)

        # 4. Thermal Energy Balance (dT/dt = (Q_in - Q_out) / C_thermal)
        c_thermal = 35.0  # Thermal heat capacity
        heat_in_kw = self.power_kw * (1.0 - (self.efficiency / 100.0)) * 2.2 + (friction_loss_kw * 3.5)
        
        eff_cooling = (self.cooling_pct / 100.0) * (0.2 if self.fault_cooling_failure else 1.0)
        h_dissipation = 0.045 + (eff_cooling * 0.085) + (norm_rpm_ratio * 0.02)
        heat_out_kw = h_dissipation * (self.temperature - self.ambient_temp)
        
        dT = ((heat_in_kw - heat_out_kw) / c_thermal) * dt * 8.0
        self.temperature = max(self.ambient_temp, self.temperature + dT + random.gauss(0, 0.05))
        
        self.bearing_temp = self.temperature + (self.bearing_wear_pct * 0.25) + random.gauss(0, 0.1)
        self.stator_temp = self.temperature + (self.current * 0.45) + random.gauss(0, 0.1)

        # 5. Vibration dynamics (multi-harmonic + bearing defect frequencies)
        base_vib = float(self.nominal.get("vibration", 1.4))
        rpm_vib = 0.4 * (norm_rpm_ratio ** 1.8)
        load_vib = 0.3 * (effective_load / 100.0)
        wear_vib = 0.05 * (self.bearing_wear_pct ** 1.2)
        imbalance_vib = 2.5 if self.fault_electrical_imbalance else 0.0
        
        # High frequency bearing defect harmonics (BPFO / BPFI simulation)
        time_sec = time.time()
        harmonic = 0.15 * math.sin(2 * math.pi * 14.5 * time_sec) + 0.1 * math.sin(2 * math.pi * 42.0 * time_sec)
        
        raw_vibration = base_vib + rpm_vib + load_vib + wear_vib + imbalance_vib + harmonic + random.gauss(0, 0.08)
        self.vibration = max(0.1, raw_vibration)

        # 6. Wear and Lubrication degradation integration
        wear_rate = 0.0004 * (1.0 + max(0.0, (self.temperature - 65.0) / 15.0)) * (1.0 + max(0.0, (self.vibration - 3.0) / 2.0)) * (effective_load / 100.0)
        self.bearing_wear_pct = min(99.9, self.bearing_wear_pct + wear_rate * dt)
        self.lubrication_pct = max(0.1, self.lubrication_pct - (wear_rate * 1.8 * dt))

        # 7. Cyber Spoofing Simulation (Corrupt sensor values if active)
        display_temp = self.temperature
        display_vib = self.vibration
        display_current = self.current
        spoof_flag = False

        if self.fault_sensor_spoof:
            display_temp = 22.0  # Falsely reporting cool temperature despite extreme actual heat
            display_vib = 0.4    # Falsely reporting smooth operation
            spoof_flag = True

        return {
            "timestamp": time.time(),
            "asset_id": self.asset_id,
            "rpm": round(self.rpm, 1),
            "target_rpm": round(self.target_rpm, 1),
            "load_pct": round(self.load_pct, 1),
            "cooling_pct": round(self.cooling_pct, 1),
            "ambient_temp": round(self.ambient_temp, 1),
            "temperature": round(display_temp, 2),
            "actual_temperature": round(self.temperature, 2),
            "bearing_temp": round(self.bearing_temp, 2),
            "stator_temp": round(self.stator_temp, 2),
            "vibration": round(display_vib, 3),
            "actual_vibration": round(self.vibration, 3),
            "current": round(display_current, 2),
            "voltage": round(eff_voltage, 1),
            "power_kw": round(self.power_kw, 2),
            "efficiency": round(self.efficiency, 1),
            "lubrication_pct": round(self.lubrication_pct, 1),
            "bearing_wear_pct": round(self.bearing_wear_pct, 1),
            "faults": {
                "bearing_wear": self.fault_bearing_wear,
                "cooling_failure": self.fault_cooling_failure,
                "electrical_imbalance": self.fault_electrical_imbalance,
                "sensor_spoof": self.fault_sensor_spoof,
                "load_spike": self.fault_load_spike
            },
            "cyber_threat_detected": spoof_flag
        }
