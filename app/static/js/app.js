/**
 * TwinMind AI - Main Application Controller & Telemetry Coordinator
 */

document.addEventListener('DOMContentLoaded', () => {
    const twin3D = new DigitalTwin3D('twin-canvas-container');
    const charts = new TelemetryCharts();
    const copilot = new VoiceCopilot();
    const scenarioLab = new ScenarioLab();

    let activeAssetId = 'motor_01';
    let isTimeTravelMode = false;
    let ws = null;

    const btnViewAll = document.getElementById('btn-view-all');
    const btnViewFocus = document.getElementById('btn-view-focus');
    const btnExplode = document.getElementById('btn-explode-view');
    const btnWireframe = document.getElementById('btn-wireframe');
    const btnAutoRotate = document.getElementById('btn-autorotate');
    const btnPauseMotion = document.getElementById('btn-pause-motion');
    const btnResetView = document.getElementById('btn-reset-view');
    const viewportHint = document.getElementById('viewport-hint');

    const titleMap = {
        'motor_01': 'Motor 01 (CNC Drive Spindle)',
        'f1_engine_v6': 'Formula 1 Power Unit (1.6L V6 Turbo Hybrid)',
        'motorbike_engine_07': 'Superbike Engine 07 (1000cc V-Twin)',
        'water_purifier_05': 'Water Purifier Plant 05 (Multi-Stage RO)',
        'server_rack_04': 'Server Rack 04 (AI Compute Blade)',
        'pump_station_02': 'Pump Station 02 (Hydraulic Booster)',
        'robot_arm_06': 'Robotic Arm 06 (6-Axis Welder)',
        'ev_powertrain_03': 'EV Powertrain 03 (Drive Inverter)'
    };

    // Fleet asset navigation
    const fleetButtons = document.querySelectorAll('.fleet-btn');
    fleetButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            fleetButtons.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            activeAssetId = btn.getAttribute('data-asset');
            if (btnViewFocus) btnViewFocus.classList.add('btn-primary');
            if (btnViewAll) btnViewAll.classList.remove('btn-primary');
            if (btnExplode) {
                btnExplode.style.display = 'inline-flex';
                btnExplode.innerText = 'Explode';
                btnExplode.classList.remove('btn-primary');
            }
            if (viewportHint) {
                viewportHint.innerText = 'Drag to orbit · Scroll to zoom · Right-drag to pan · Click part to inspect';
            }
            twin3D.loadAssetModel(activeAssetId);
            scenarioLab.setAsset(activeAssetId);
            updateAssetHeader();
        });
    });

    function updateAssetHeader() {
        const el = document.getElementById('active-asset-title');
        if (el) el.innerText = titleMap[activeAssetId] || activeAssetId;
    }

    // View mode switcher: Workshop floor (all 8) vs Single machine
    if (btnViewAll) {
        btnViewAll.addEventListener('click', () => {
            twin3D.setViewMode('fleet_all');
            btnViewAll.classList.add('btn-primary');
            if (btnViewFocus) btnViewFocus.classList.remove('btn-primary');
            const el = document.getElementById('active-asset-title');
            if (el) el.innerText = 'Workshop Floor — All 8 Digital Twins';
            if (viewportHint) {
                viewportHint.innerText = 'Workshop floor overview · Click any machine pedestal to zoom in and inspect';
            }
        });
    }

    if (btnViewFocus) {
        btnViewFocus.addEventListener('click', () => {
            twin3D.setViewMode('focus');
            btnViewFocus.classList.add('btn-primary');
            if (btnViewAll) btnViewAll.classList.remove('btn-primary');
            if (btnExplode) {
                btnExplode.innerText = 'Explode';
                btnExplode.classList.remove('btn-primary');
            }
            if (viewportHint) {
                viewportHint.innerText = 'Drag to orbit · Scroll to zoom · Right-drag to pan · Click part to inspect';
            }
            updateAssetHeader();
        });
    }

    // Sub-tab switcher
    const subTabButtons = document.querySelectorAll('.sub-tab-btn');
    const subTabContents = document.querySelectorAll('.sub-tab-content');

    subTabButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            const targetId = btn.getAttribute('data-tab');
            subTabButtons.forEach(b => b.classList.remove('active'));
            subTabContents.forEach(c => c.style.display = 'none');

            btn.classList.add('active');
            const targetContent = document.getElementById(targetId);
            if (targetContent) targetContent.style.display = 'block';
        });
    });

    // 3D viewport toolbar controls
    if (btnExplode) {
        btnExplode.addEventListener('click', () => {
            const exploded = twin3D.toggleExplode();
            btnExplode.innerText = exploded ? 'Assemble' : 'Explode';
            btnExplode.classList.toggle('btn-primary', exploded);
        });
    }

    if (btnWireframe) {
        btnWireframe.addEventListener('click', () => {
            const wf = twin3D.toggleWireframe();
            btnWireframe.classList.toggle('btn-primary', wf);
        });
    }

    if (btnAutoRotate) {
        btnAutoRotate.addEventListener('click', () => {
            const rotating = twin3D.toggleAutoRotate();
            btnAutoRotate.classList.toggle('btn-primary', rotating);
        });
    }

    if (btnPauseMotion) {
        btnPauseMotion.addEventListener('click', () => {
            const paused = twin3D.togglePause();
            btnPauseMotion.innerText = paused ? 'Play' : 'Pause';
            btnPauseMotion.classList.toggle('btn-primary', paused);
        });
    }

    if (btnResetView) {
        btnResetView.addEventListener('click', () => twin3D.resetView());
    }

    // Fault injection switches
    const faultCheckboxes = document.querySelectorAll('.fault-switch-input');
    faultCheckboxes.forEach(cb => {
        cb.addEventListener('change', async () => {
            const faultId = cb.getAttribute('data-fault');
            const active = cb.checked;
            try {
                await fetch(`/api/asset/${activeAssetId}/fault`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ fault_id: faultId, active: active })
                });
            } catch (e) {
                console.warn('Fault toggle error:', e);
            }
        });
    });

    // Time travel replay scrubber
    const timeSlider = document.getElementById('time-travel-slider');
    const timeReadout = document.getElementById('time-readout-display');
    const btnLiveMode = document.getElementById('btn-return-live');

    if (timeSlider) {
        timeSlider.addEventListener('input', async () => {
            isTimeTravelMode = true;
            if (btnLiveMode) btnLiveMode.style.display = 'inline-flex';
            const frameIdx = parseInt(timeSlider.value, 10);
            try {
                const res = await fetch(`/api/time-travel/${activeAssetId}/frame/${frameIdx}`);
                const frame = await res.json();
                if (frame) {
                    renderTelemetrySnapshot(frame, null, true);
                    if (timeReadout) {
                        const date = new Date(frame.recorded_at * 1000);
                        timeReadout.innerText = `REPLAY ${date.toLocaleTimeString()} · #${frame.frame_id}`;
                    }
                }
            } catch (e) {}
        });
    }

    if (btnLiveMode) {
        btnLiveMode.addEventListener('click', () => {
            isTimeTravelMode = false;
            btnLiveMode.style.display = 'none';
            if (timeReadout) timeReadout.innerText = 'LIVE STREAM';
        });
    }

    // Report export button
    const btnReport = document.getElementById('btn-generate-report');
    if (btnReport) {
        btnReport.addEventListener('click', () => {
            window.open('/api/reports/executive', '_blank');
        });
    }

    // Retrain trigger button
    const btnRetrain = document.getElementById('btn-trigger-retrain');
    if (btnRetrain) {
        btnRetrain.addEventListener('click', async () => {
            btnRetrain.disabled = true;
            btnRetrain.innerText = 'Running cycle...';
            try {
                const res = await fetch('/api/self-learning/retrain', { method: 'POST' });
                const data = await res.json();
                alert(`Training cycle #${data.cycle} completed. Simulated validation accuracy: ${data.new_accuracy_pct}%.`);
            } catch (e) {
                alert('Retrain cycle failed.');
            } finally {
                btnRetrain.disabled = false;
                btnRetrain.innerText = 'Run Retrain Cycle';
            }
        });
    }

    // WebSocket live telemetry stream
    function connectWebSocket() {
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const wsUrl = `${protocol}//${window.location.host}/ws/telemetry`;

        ws = new WebSocket(wsUrl);

        ws.onopen = () => {
            const pill = document.getElementById('ws-connection-pill');
            if (pill) {
                pill.className = 'status-pill status-healthy';
                pill.innerHTML = '<span class="live-dot"></span> Telemetry Connected';
            }
        };

        ws.onmessage = (event) => {
            try {
                const data = JSON.parse(event.data);
                if (data.type === 'telemetry_packet') {
                    handleTelemetryPacket(data);
                }
            } catch (err) {
                console.warn('WebSocket parse error:', err);
            }
        };

        ws.onclose = () => {
            const pill = document.getElementById('ws-connection-pill');
            if (pill) {
                pill.className = 'status-pill status-critical';
                pill.innerHTML = '<span class="live-dot reconnecting"></span> Reconnecting...';
            }
            setTimeout(connectWebSocket, 2000);
        };
    }

    connectWebSocket();

    function handleTelemetryPacket(packet) {
        const kpis = packet.fleet_kpis;
        if (kpis) {
            updateElement('kpi-fleet-health', `${kpis.overall_health_score}%`);
            updateElement('kpi-availability', `${kpis.machine_availability_pct}%`);
            updateElement('kpi-oee', `${kpis.oee_pct}%`);
            updateElement('kpi-total-power', `${kpis.total_power_kw} kW`);
            updateElement('kpi-total-energy', `${kpis.accumulated_energy_kwh} kWh`);
            updateElement('kpi-carbon', `${kpis.carbon_footprint_kg} kg`);
            renderFleetHeatmap(kpis.heatmap);
        }

        if (packet.self_learning) {
            updateElement('self-learning-accuracy', `${packet.self_learning.current_accuracy_pct}%`);
            updateElement('self-learning-cycles', `Cycle #${packet.self_learning.total_cycles_completed}`);
        }

        // Update 3D workshop floor rings/status for all 8 assets
        if (packet.assets && typeof twin3D.updateFleetTelemetry === 'function') {
            twin3D.updateFleetTelemetry(packet.assets);
        }

        const assetData = packet.assets ? packet.assets[activeAssetId] : null;
        if (assetData && !isTimeTravelMode) {
            renderTelemetrySnapshot(assetData.telemetry, assetData, false);
            twin3D.updateTelemetry(assetData.telemetry, assetData);
            charts.pushTelemetry(assetData.telemetry, assetData);
            renderRootCauseAndPrescriptions(assetData);
            renderEnergyOptimization(assetData.energy_optimization);
        }

        if (!isTimeTravelMode && timeSlider) {
            const maxVal = parseInt(timeSlider.max || 100, 10);
            timeSlider.max = Math.max(maxVal, maxVal + 1);
            timeSlider.value = timeSlider.max;
        }
    }

    function renderTelemetrySnapshot(snap, aiData) {
        if (!snap) return;
        updateElement('stat-rpm', `${snap.rpm} RPM`);
        updateElement('stat-temp', `${snap.temperature}°C`);
        updateElement('stat-vibration', `${snap.vibration} mm/s`);
        updateElement('stat-current', `${snap.current} A`);
        updateElement('stat-power', `${snap.power_kw} kW`);
        updateElement('stat-efficiency', `${snap.efficiency}%`);
        updateElement('stat-wear', `${snap.bearing_wear_pct}%`);
        updateElement('stat-lubrication', `${snap.lubrication_pct}%`);

        if (aiData) {
            const f = aiData.failure_prediction || {};
            const r = aiData.rul || {};
            updateElement('prognostic-1h', `${f.failure_probability_1h}%`);
            updateElement('prognostic-24h', `${f.failure_probability_24h}%`);
            updateElement('prognostic-7d', `${f.failure_probability_7d}%`);
            updateElement('prognostic-rul', `${r.estimated_rul_hours} hrs`);
            updateElement('prognostic-confidence', `${r.confidence_pct}%`);

            const p1h = document.getElementById('prognostic-1h');
            const p24 = document.getElementById('prognostic-24h');
            const p7d = document.getElementById('prognostic-7d');
            if (p1h) p1h.style.color = f.failure_probability_1h > 45 ? '#c62828' : (f.failure_probability_1h > 20 ? '#a66300' : '#17202a');
            if (p24) p24.style.color = f.failure_probability_24h > 65 ? '#c62828' : (f.failure_probability_24h > 35 ? '#a66300' : '#17202a');
            if (p7d) p7d.style.color = f.failure_probability_7d > 75 ? '#c62828' : (f.failure_probability_7d > 50 ? '#a66300' : '#17202a');

            const statusBadge = document.getElementById('asset-status-badge');
            if (statusBadge) {
                statusBadge.innerText = f.status || 'HEALTHY';
                statusBadge.className = `status-pill status-${(f.status || 'healthy').toLowerCase()}`;
            }

            const cyberAlert = document.getElementById('cyber-alert-box');
            if (cyberAlert) {
                const threat = aiData.anomaly?.cyber_security?.threat_detected;
                cyberAlert.style.display = threat ? 'block' : 'none';
            }
        }
    }

    function renderRootCauseAndPrescriptions(assetData) {
        const rca = assetData.root_cause;
        if (!rca) return;

        const causeEl = document.getElementById('rca-primary-cause');
        const chainEl = document.getElementById('rca-causal-chain');
        const actionEl = document.getElementById('rca-prescribed-action');
        const downtimeEl = document.getElementById('rca-downtime-saved');

        if (causeEl) causeEl.innerText = `${rca.primary_cause} (${rca.confidence_pct}% confidence)`;
        if (chainEl && rca.causal_chain) {
            chainEl.innerHTML = rca.causal_chain.map(item => `<li>${item}</li>`).join('');
        }
        if (actionEl) actionEl.innerText = rca.recommended_action;
        if (downtimeEl) downtimeEl.innerText = `${rca.downtime_saved_hours || 0} Hours ($${rca.estimated_cost_saved_usd || 0} USD saved)`;
    }

    function renderEnergyOptimization(opt) {
        if (!opt) return;
        updateElement('opt-savings-pct', `${opt.expected_savings_pct}%`);
        updateElement('opt-power-reduction', `${opt.power_reduction_kw} kW`);
        updateElement('opt-cost-saved', `$${opt.annual_projections.cost_saved_usd}`);
        updateElement('opt-co2-saved', `${opt.annual_projections.co2_reduction_kg} kg`);
        updateElement('opt-explanation', opt.explanation);
    }

    function renderFleetHeatmap(heatmapData) {
        const container = document.getElementById('fleet-heatmap-container');
        if (!container || !heatmapData) return;

        container.innerHTML = '';
        heatmapData.forEach(item => {
            const box = document.createElement('div');
            box.className = `heatmap-box ${item.status_color}`;
            box.innerHTML = `
                <h4>${item.name}</h4>
                <div class="heatmap-stat">${item.type}</div>
                <div class="heatmap-score">${item.health_score}%</div>
                <div class="heatmap-stat">${item.temperature}°C &middot; ${item.power_kw} kW</div>
            `;
            box.addEventListener('click', () => {
                fleetButtons.forEach(b => {
                    if (b.getAttribute('data-asset') === item.asset_id) b.click();
                });
            });
            container.appendChild(box);
        });
    }

    function updateElement(id, text) {
        const el = document.getElementById(id);
        if (el) el.innerText = text;
    }
});
