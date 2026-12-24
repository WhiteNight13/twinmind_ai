# TwinMind AI – Autonomous Digital Twin Intelligence Platform

> *"A self-learning AI Digital Twin that predicts, simulates, optimizes, and explains the future behavior of physical systems."*

---

## 🌟 Multi-Machine 3D Digital Twin Fleet

TwinMind AI now features **8 distinct 3D digital twins** across diverse industrial, automotive, and high-performance engineering sectors:

1. 🏎️ **Formula 1 1.6L V6 Turbo Hybrid Power Unit (`f1_engine_v6`)**: 90° V6 Cylinder Block, Split Turbocharger, MGU-H, 120kW MGU-K Hybrid Motor, Inconel Headers (12,500 RPM / 745 kW).
2. 🏍️ **Superbike 1000cc Racing V-Twin Engine (`motorbike_engine_07`)**: Desmodromic 4-Valve Heads, Exposed Slipper Clutch Basket, Final Drive Sprocket, Magnesium Crankcase (10,500 RPM / 160 kW).
3. 💧 **Industrial Multi-Stage RO Water Purifier Plant (`water_purifier_05`)**: 3x Stacked 8-inch RO Membrane Vessels, 65-Bar Triplex Ceramic Plunger Pump, Sediment Pre-Filters.
4. ⚙️ **Motor 01 CNC Drive Spindle (`motor_01`)**: 3-Phase Induction Motor with Stator Windings, Rotor, Ceramic Bearings, Bi-directional Cooling Fan (3,000 RPM / 11.2 kW).
5. 🖥️ **Data Center AI Server Blade (`server_rack_04`)**: Dual GPU Vapor-Chamber Heat Sinks, 4x Counter-Rotating 18k RPM Cooling Blowers, 2U Chassis.
6. 🚰 **Pump Station 02 Hydraulic Booster (`pump_station_02`)**: Cast Steel Spiral Volute Casing, Closed Curved Impeller, TEFC Drive Motor (1,750 RPM / 15 kW).
7. 🦾 **Robotic Arm 06 Automotive Welder (`robot_arm_06`)**: 6-Axis Articulated Arm, Shoulder Turret, Forearm Boom, Laser/MIG Torch End-Effector.
8. ⚡ **EV Powertrain 03 Drive Inverter (`ev_powertrain_03`)**: Hairpin Permanent Magnet Synchronous Motor (PMSM), 800V SiC MOSFET Inverter, Planetary Differential (6,000 RPM / 35.8 kW).

---

## 🏗️ Interactive 3D WebGL Features (Three.js)

- **360° Orbit, Zoom & Pan Controls**: Full viewport freedom to inspect machinery from any angle.
- **Explode / Disassembly View**: Smoothly disassembles internal components outward (e.g. Turbo lifts from F1 engine, RO membranes slide out of pressure vessels, clutch basket separates from motorbike crankcase).
- **Raycasting Subsystem Inspection**: Click any internal component in the 3D scene to inspect real-time temperature, wear degradation, and health in the HUD.
- **Dynamic Thermal Gradient Shaders**: Real-time material color transition (Cool Green $\to$ Amber $\to$ Glowing Red) mapped to live thermodynamic sensors.
- **Vibration Jitter Simulation**: 3D meshes oscillate dynamically in synchronization with simulated accelerometer frequencies.

---

## 🚀 Quick Start Guide

### 1-Click Launch on Windows
Double-click:
```cmd
run.bat
```
*(Or run in terminal:)*
```cmd
cd C:\Users\Hamza\.gemini\antigravity\scratch\twinmind_ai
.venv\Scripts\python.exe run.py
```
The server will start on `http://localhost:8000` and automatically open your default browser.

---

## 🧪 Automated Testing
Run the comprehensive test suite (12 unit tests + 4 integration tests):
```cmd
.venv\Scripts\python.exe test_suite.py
.venv\Scripts\python.exe test_api.py
```
