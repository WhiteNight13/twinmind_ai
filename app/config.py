"""TwinMind AI Configuration & Industrial Asset Definitions."""

from typing import Dict, Any, List

ASSET_DEFINITIONS: Dict[str, Dict[str, Any]] = {
    "motor_01": {
        "id": "motor_01",
        "name": "Motor 01 (CNC Drive Spindle)",
        "type": "Induction Motor",
        "icon": "cog",
        "nominal": {
            "rpm": 3000.0,
            "load_pct": 75.0,
            "cooling_pct": 80.0,
            "ambient_temp": 24.0,
            "voltage": 400.0,
            "current": 18.5,
            "temperature": 52.0,
            "vibration": 1.4,
            "power_kw": 11.2,
            "efficiency": 92.5,
            "lubrication_pct": 95.0,
            "bearing_wear_pct": 5.0
        },
        "limits": {
            "temp_warn": 72.0,
            "temp_crit": 88.0,
            "vib_warn": 3.8,
            "vib_crit": 6.5,
            "current_crit": 28.0
        },
        "description": "High-torque 3-phase induction motor driving a 5-axis precision CNC milling spindle."
    },
    "f1_engine_v6": {
        "id": "f1_engine_v6",
        "name": "Formula 1 Power Unit (1.6L V6 Turbo Hybrid)",
        "type": "Formula 1 Hybrid Engine",
        "icon": "award",
        "nominal": {
            "rpm": 12500.0,
            "load_pct": 88.0,
            "cooling_pct": 90.0,
            "ambient_temp": 30.0,
            "voltage": 800.0,
            "current": 120.0,
            "temperature": 96.0,
            "vibration": 2.8,
            "power_kw": 745.0, # 1000 BHP Equivalent
            "efficiency": 52.0,
            "lubrication_pct": 99.0,
            "bearing_wear_pct": 2.0
        },
        "limits": {
            "temp_warn": 115.0,
            "temp_crit": 135.0,
            "vib_warn": 5.8,
            "vib_crit": 8.8,
            "current_crit": 220.0
        },
        "description": "1.6L 90° V6 turbo-hybrid racing power unit integrated with 120kW MGU-K and 125k RPM MGU-H turbo energy recovery."
    },
    "motorbike_engine_07": {
        "id": "motorbike_engine_07",
        "name": "Superbike Engine 07 (1000cc V-Twin)",
        "type": "Motorbike Racing Engine",
        "icon": "compass",
        "nominal": {
            "rpm": 10500.0,
            "load_pct": 78.0,
            "cooling_pct": 75.0,
            "ambient_temp": 26.0,
            "voltage": 14.2,
            "current": 28.0,
            "temperature": 82.0,
            "vibration": 3.2,
            "power_kw": 160.0, # 215 BHP
            "efficiency": 38.0,
            "lubrication_pct": 92.0,
            "bearing_wear_pct": 6.0
        },
        "limits": {
            "temp_warn": 102.0,
            "temp_crit": 120.0,
            "vib_warn": 6.2,
            "vib_crit": 9.2,
            "current_crit": 48.0
        },
        "description": "1000cc liquid-cooled 4-valve desmodromic V-twin racing motorcycle engine with slipper clutch and chain drive."
    },
    "water_purifier_05": {
        "id": "water_purifier_05",
        "name": "Water Purifier Plant 05 (Multi-Stage RO)",
        "type": "Industrial RO Water Purifier",
        "icon": "filter",
        "nominal": {
            "rpm": 1450.0,
            "load_pct": 70.0,
            "cooling_pct": 85.0,
            "ambient_temp": 22.0,
            "voltage": 415.0,
            "current": 16.0,
            "temperature": 28.0,
            "vibration": 0.9,
            "power_kw": 18.5,
            "efficiency": 94.0,
            "lubrication_pct": 96.0,
            "bearing_wear_pct": 4.0
        },
        "limits": {
            "temp_warn": 45.0,
            "temp_crit": 60.0,
            "vib_warn": 2.8,
            "vib_crit": 5.0,
            "current_crit": 28.0
        },
        "description": "Multi-stage industrial reverse osmosis desalination & purification unit with high-pressure triplex plunger pump."
    },
    "server_rack_04": {
        "id": "server_rack_04",
        "name": "Server Rack 04 (AI Compute Blade)",
        "type": "Data Center Server",
        "icon": "server",
        "nominal": {
            "rpm": 8500.0, # Server Fan RPM
            "load_pct": 82.0,
            "cooling_pct": 85.0,
            "ambient_temp": 20.0,
            "voltage": 230.0,
            "current": 32.0,
            "temperature": 58.0,
            "vibration": 0.5,
            "power_kw": 7.4,
            "efficiency": 95.0,
            "lubrication_pct": 98.0,
            "bearing_wear_pct": 2.0
        },
        "limits": {
            "temp_warn": 78.0,
            "temp_crit": 92.0,
            "vib_warn": 1.5,
            "vib_crit": 2.8,
            "current_crit": 45.0
        },
        "description": "High-density 8x GPU cluster compute blade performing real-time inference workloads."
    },
    "pump_station_02": {
        "id": "pump_station_02",
        "name": "Pump Station 02 (Hydraulic Booster)",
        "type": "Centrifugal Pump",
        "icon": "droplet",
        "nominal": {
            "rpm": 1750.0,
            "load_pct": 68.0,
            "cooling_pct": 70.0,
            "ambient_temp": 22.0,
            "voltage": 440.0,
            "current": 24.0,
            "temperature": 48.0,
            "vibration": 2.0,
            "power_kw": 15.0,
            "efficiency": 89.0,
            "lubrication_pct": 90.0,
            "bearing_wear_pct": 8.0
        },
        "limits": {
            "temp_warn": 68.0,
            "temp_crit": 84.0,
            "vib_warn": 4.5,
            "vib_crit": 7.2,
            "current_crit": 36.0
        },
        "description": "Heavy-duty industrial centrifugal booster pump circulating cooling fluid for production lines."
    },
    "robot_arm_06": {
        "id": "robot_arm_06",
        "name": "Robotic Arm 06 (6-Axis Welder)",
        "type": "Industrial Robot",
        "icon": "activity",
        "nominal": {
            "rpm": 2200.0,
            "load_pct": 60.0,
            "cooling_pct": 75.0,
            "ambient_temp": 25.0,
            "voltage": 380.0,
            "current": 14.2,
            "temperature": 44.0,
            "vibration": 1.8,
            "power_kw": 8.5,
            "efficiency": 91.0,
            "lubrication_pct": 94.0,
            "bearing_wear_pct": 4.0
        },
        "limits": {
            "temp_warn": 65.0,
            "temp_crit": 80.0,
            "vib_warn": 4.0,
            "vib_crit": 6.8,
            "current_crit": 22.0
        },
        "description": "High-precision 6-axis articulated robotic arm operating on the automotive chassis assembly line."
    },
    "ev_powertrain_03": {
        "id": "ev_powertrain_03",
        "name": "EV Powertrain 03 (Drive Inverter)",
        "type": "EV Motor & Inverter",
        "icon": "zap",
        "nominal": {
            "rpm": 6000.0,
            "load_pct": 70.0,
            "cooling_pct": 85.0,
            "ambient_temp": 28.0,
            "voltage": 650.0,
            "current": 55.0,
            "temperature": 55.0,
            "vibration": 1.2,
            "power_kw": 35.8,
            "efficiency": 96.0,
            "lubrication_pct": 99.0,
            "bearing_wear_pct": 3.0
        },
        "limits": {
            "temp_warn": 82.0,
            "temp_crit": 105.0,
            "vib_warn": 3.2,
            "vib_crit": 5.8,
            "current_crit": 90.0
        },
        "description": "High-voltage permanent magnet synchronous motor with silicon carbide (SiC) traction inverter."
    }
}

SIMULATION_SETTINGS = {
    "tick_interval_ms": 200,      # Telemetry tick every 200ms (5 Hz)
    "history_buffer_size": 300,   # Keep last 300 historical points per asset in memory
    "time_travel_max_points": 1000
}
