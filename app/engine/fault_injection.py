"""Fault Injection & Stress Testing Framework for Digital Twins."""

from typing import Dict, Any, List

AVAILABLE_FAULTS = [
    {
        "id": "bearing_wear",
        "name": "Bearing Fatigue & Micro-Fracture",
        "description": "Induces heavy physical bearing wear (90%), destroying lubricant and spiking high-frequency vibration.",
        "category": "Mechanical",
        "severity": "CRITICAL"
    },
    {
        "id": "cooling_failure",
        "name": "Cooling Fan & Heat Sink Blockage",
        "description": "Restricts cooling efficiency by 80%, triggering rapid thermal runaway and insulation stress.",
        "category": "Thermal",
        "severity": "WARNING"
    },
    {
        "id": "electrical_imbalance",
        "name": "3-Phase Voltage Asymmetry",
        "description": "Drops phase voltage by 35V, reducing power factor and inducing torque ripple.",
        "category": "Electrical",
        "severity": "WARNING"
    },
    {
        "id": "sensor_spoof",
        "name": "Cyber Data Injection / Spoofing Attack",
        "description": "Falsely reports low temperature and minimal vibration despite real hardware overheating.",
        "category": "Cyber-Security",
        "severity": "CRITICAL"
    },
    {
        "id": "load_spike",
        "name": "Transient Mechanical Overload (+35%)",
        "description": "Subjects the powertrain to continuous 135% rated mechanical torque load.",
        "category": "Operational",
        "severity": "WARNING"
    }
]

class FaultManager:
    def __init__(self, physics_engine):
        self.physics = physics_engine

    def inject_fault(self, fault_id: str, active: bool = True) -> Dict[str, Any]:
        self.physics.apply_fault(fault_id, active)
        return {
            "status": "success",
            "fault_id": fault_id,
            "active": active,
            "timestamp": self.physics.last_update_time
        }
