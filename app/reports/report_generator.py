"""Automated Multi-Report Generator for TwinMind AI.

Renders executive, engineering, maintenance, and energy diagnostic reports
with styling ready for PDF printing and executive export.
"""

from typing import Dict, Any
import datetime
from app.config import ASSET_DEFINITIONS

class ReportGenerator:
    def __init__(self, fleet_manager, failure_pred, rul_pred, anomaly_det, root_cause, energy_opt):
        self.fleet = fleet_manager
        self.failure_pred = failure_pred
        self.rul_pred = rul_pred
        self.anomaly_det = anomaly_det
        self.rca = root_cause
        self.energy_opt = energy_opt

    def generate_html_report(self, report_type: str = "executive") -> str:
        """Generate a styled, printable HTML report."""
        timestamp_str = datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        
        # Gather live telemetry & AI evaluations for all assets
        asset_reports = []
        total_downtime_saved = 0.0
        total_cost_saved = 0.0
        total_energy_saved_kwh = 0.0

        for asset_id, engine in self.fleet.engines.items():
            snap = engine.step(0.0)
            nominal = ASSET_DEFINITIONS[asset_id].get("nominal", {})
            f_eval = self.failure_pred.predict(snap, nominal)
            r_eval = self.rul_pred.estimate_rul(snap, nominal)
            a_eval = self.anomaly_det.evaluate(snap, nominal)
            rca_eval = self.rca.analyze(snap, nominal, f_eval)
            e_eval = self.energy_opt.optimize(snap, nominal)

            if rca_eval.get("has_incident"):
                total_downtime_saved += rca_eval.get("downtime_saved_hours", 0.0)
                total_cost_saved += rca_eval.get("estimated_cost_saved_usd", 0.0)
            total_energy_saved_kwh += e_eval["annual_projections"]["kwh_saved"]

            asset_reports.append({
                "asset_id": asset_id,
                "name": ASSET_DEFINITIONS[asset_id]["name"],
                "type": ASSET_DEFINITIONS[asset_id]["type"],
                "snap": snap,
                "failure": f_eval,
                "rul": r_eval,
                "anomaly": a_eval,
                "rca": rca_eval,
                "energy": e_eval
            })

        fleet_kpis = self.fleet.compute_fleet_kpis({r["asset_id"]: r["failure"] for r in asset_reports})

        # Generate HTML template
        html = f"""<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>TwinMind AI - {report_type.upper()} Industrial Intelligence Report</title>
    <style>
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;600;700;800&family=JetBrains+Mono:wght@400;600&display=swap');
        
        * {{ box-sizing: border-box; margin: 0; padding: 0; }}
        body {{
            font-family: 'Inter', sans-serif;
            background: #0d1117;
            color: #c9d1d9;
            padding: 40px;
            line-height: 1.5;
        }}
        .report-card {{
            max-width: 1000px;
            margin: 0 auto;
            background: #161b22;
            border: 1px solid #30363d;
            border-radius: 12px;
            padding: 40px;
            box-shadow: 0 16px 40px rgba(0,0,0,0.5);
        }}
        .header {{
            display: flex;
            justify-content: space-between;
            align-items: center;
            border-bottom: 2px solid #238636;
            padding-bottom: 20px;
            margin-bottom: 30px;
        }}
        .header h1 {{
            font-size: 26px;
            font-weight: 800;
            color: #58a6ff;
            letter-spacing: -0.5px;
        }}
        .badge {{
            background: rgba(88, 166, 255, 0.15);
            color: #58a6ff;
            padding: 6px 14px;
            border-radius: 20px;
            font-size: 12px;
            font-weight: 700;
            text-transform: uppercase;
        }}
        .kpi-grid {{
            display: grid;
            grid-template-columns: repeat(4, 1fr);
            gap: 16px;
            margin-bottom: 35px;
        }}
        .kpi-box {{
            background: #0d1117;
            border: 1px solid #30363d;
            border-radius: 8px;
            padding: 16px;
            text-align: center;
        }}
        .kpi-title {{
            font-size: 11px;
            color: #8b949e;
            text-transform: uppercase;
            letter-spacing: 0.5px;
            margin-bottom: 6px;
        }}
        .kpi-val {{
            font-size: 24px;
            font-weight: 800;
            color: #f0f6fc;
            font-family: 'JetBrains Mono', monospace;
        }}
        .section-title {{
            font-size: 18px;
            font-weight: 700;
            color: #f0f6fc;
            margin-top: 30px;
            margin-bottom: 16px;
            border-left: 4px solid #58a6ff;
            padding-left: 10px;
        }}
        table {{
            width: 100%;
            border-collapse: collapse;
            margin-bottom: 30px;
            font-size: 13px;
        }}
        th, td {{
            padding: 12px 14px;
            text-align: left;
            border-bottom: 1px solid #21262d;
        }}
        th {{
            background: #0d1117;
            color: #8b949e;
            font-weight: 600;
            text-transform: uppercase;
            font-size: 11px;
        }}
        .status-healthy {{ color: #3fb950; font-weight: 700; }}
        .status-warning {{ color: #d29922; font-weight: 700; }}
        .status-critical {{ color: #f85149; font-weight: 700; }}
        .code {{ font-family: 'JetBrains Mono', monospace; font-size: 12px; }}
        .action-box {{
            background: rgba(56, 139, 253, 0.08);
            border-left: 4px solid #58a6ff;
            padding: 16px;
            border-radius: 4px;
            margin-bottom: 20px;
        }}
        .footer {{
            margin-top: 40px;
            border-top: 1px solid #30363d;
            padding-top: 20px;
            display: flex;
            justify-content: space-between;
            color: #8b949e;
            font-size: 12px;
        }}
        @media print {{
            body {{ background: #fff; color: #111; padding: 0; }}
            .report-card {{ border: none; box-shadow: none; max-width: 100%; }}
            .header h1 {{ color: #0969da; }}
            .kpi-box {{ background: #f6f8fa; border-color: #d0d7de; }}
            .kpi-val {{ color: #1f2328; }}
            table th {{ background: #f6f8fa; color: #57606a; }}
            table td {{ border-bottom: 1px solid #d0d7de; color: #1f2328; }}
            .section-title {{ color: #1f2328; }}
            .no-print {{ display: none; }}
        }}
    </style>
</head>
<body>
    <div class="report-card">
        <div class="header">
            <div>
                <h1>TwinMind AI – Digital Twin Diagnostic Report</h1>
                <div style="font-size: 13px; color: #8b949e; margin-top: 4px;">
                    Generated on {timestamp_str} | Platform Engine v1.0.0
                </div>
            </div>
            <div>
                <span class="badge">{report_type} AUDIT</span>
                <button class="no-print" onclick="window.print()" style="margin-left: 10px; background: #238636; color: #fff; border: none; padding: 8px 16px; border-radius: 6px; cursor: pointer; font-weight: 600;">Print / Save PDF</button>
            </div>
        </div>

        <div class="kpi-grid">
            <div class="kpi-box">
                <div class="kpi-title">Fleet Health Score</div>
                <div class="kpi-val" style="color: {'#3fb950' if fleet_kpis['overall_health_score'] > 85 else '#f85149'};">{fleet_kpis['overall_health_score']}%</div>
            </div>
            <div class="kpi-box">
                <div class="kpi-title">Fleet Availability</div>
                <div class="kpi-val">{fleet_kpis['machine_availability_pct']}%</div>
            </div>
            <div class="kpi-box">
                <div class="kpi-title">Est. Downtime Saved</div>
                <div class="kpi-val" style="color: #58a6ff;">{round(total_downtime_saved, 1)} hrs</div>
            </div>
            <div class="kpi-box">
                <div class="kpi-title">Est. Cost Avoidance</div>
                <div class="kpi-val" style="color: #3fb950;">${int(total_cost_saved):,}</div>
            </div>
        </div>

        <div class="section-title">Industrial Fleet Telemetry & Prognostics Matrix</div>
        <table>
            <thead>
                <tr>
                    <th>Asset Name</th>
                    <th>Type</th>
                    <th>Temp (°C)</th>
                    <th>Vib (mm/s)</th>
                    <th>Power (kW)</th>
                    <th>1h / 24h / 7d Risk</th>
                    <th>Est. RUL</th>
                    <th>Status</th>
                </tr>
            </thead>
            <tbody>
        """

        for item in asset_reports:
            status_cls = f"status-{item['failure']['status'].lower()}"
            html += f"""
                <tr>
                    <td><strong>{item['name']}</strong></td>
                    <td>{item['type']}</td>
                    <td class="code">{item['snap']['temperature']}°C</td>
                    <td class="code">{item['snap']['vibration']}</td>
                    <td class="code">{item['snap']['power_kw']} kW</td>
                    <td class="code">{item['failure']['failure_probability_1h']}% / {item['failure']['failure_probability_24h']}% / {item['failure']['failure_probability_7d']}%</td>
                    <td><strong>{item['rul']['estimated_rul_hours']} hrs</strong></td>
                    <td class="{status_cls}">{item['failure']['status']}</td>
                </tr>
            """

        html += f"""
            </tbody>
        </table>

        <div class="section-title">Autonomous Root Cause Analysis & Prescriptions</div>
        """

        for item in asset_reports:
            rca = item["rca"]
            if rca.get("has_incident"):
                html += f"""
                <div class="action-box">
                    <div style="font-weight: 700; color: #f85149; margin-bottom: 6px;">
                        🚨 {item['name']} – Root Cause: {rca['primary_cause']} ({rca['confidence_pct']}% Confidence)
                    </div>
                    <div style="font-size: 13px; margin-bottom: 8px;">
                        <strong>Causal Chain:</strong> {' ➔ '.join(rca['causal_chain'])}
                    </div>
                    <div style="font-size: 13px; color: #3fb950;">
                        <strong>Prescribed Action:</strong> {rca['recommended_action']}
                    </div>
                </div>
                """

        html += f"""
        <div class="section-title">AI Energy Optimization & Carbon Audit</div>
        <table>
            <thead>
                <tr>
                    <th>Asset Name</th>
                    <th>Current Power</th>
                    <th>Optimal Power</th>
                    <th>Expected Savings</th>
                    <th>Recommended Setpoints</th>
                    <th>Annual Cost Saved</th>
                </tr>
            </thead>
            <tbody>
        """

        for item in asset_reports:
            e = item["energy"]
            html += f"""
                <tr>
                    <td>{item['name']}</td>
                    <td class="code">{e['current_power_kw']} kW</td>
                    <td class="code" style="color: #3fb950;">{e['optimized_power_kw']} kW</td>
                    <td><strong>{e['expected_savings_pct']}%</strong></td>
                    <td class="code">RPM: {e['recommended_setpoints']['optimal_rpm']} | Cooling: {e['recommended_setpoints']['optimal_cooling_pct']}%</td>
                    <td class="code" style="color: #3fb950;">${e['annual_projections']['cost_saved_usd']:,}</td>
                </tr>
            """

        html += f"""
            </tbody>
        </table>

        <div class="footer">
            <div>TwinMind AI Autonomous Industrial Intelligence</div>
            <div>Confidential & Proprietary Digital Twin Report</div>
        </div>
    </div>
</body>
</html>
        """
        return html
