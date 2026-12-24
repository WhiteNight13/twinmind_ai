/**
 * TwinMind AI - What-If Scenario Simulator Workbench
 */

class ScenarioLab {
    constructor() {
        this.activeAssetId = 'motor_01';
        this.initControls();
        this.loadPresets();
    }

    initControls() {
        this.rpmSlider = document.getElementById('whatif-rpm');
        this.loadSlider = document.getElementById('whatif-load');
        this.coolingSlider = document.getElementById('whatif-cooling');
        this.tempSlider = document.getElementById('whatif-temp');
        this.wearSlider = document.getElementById('whatif-wear');

        const sliders = [this.rpmSlider, this.loadSlider, this.coolingSlider, this.tempSlider, this.wearSlider];
        sliders.forEach(s => {
            if (s) {
                s.addEventListener('input', () => {
                    this.updateSliderDisplays();
                    this.runSimulation();
                });
            }
        });

        // Apply to live button
        const applyBtn = document.getElementById('btn-apply-whatif-live');
        if (applyBtn) {
            applyBtn.addEventListener('click', () => this.applyToLiveAsset());
        }
    }

    updateSliderDisplays() {
        if (this.rpmSlider) document.getElementById('val-whatif-rpm').innerText = `${this.rpmSlider.value} RPM`;
        if (this.loadSlider) document.getElementById('val-whatif-load').innerText = `${this.loadSlider.value}%`;
        if (this.coolingSlider) document.getElementById('val-whatif-cooling').innerText = `${this.coolingSlider.value}%`;
        if (this.tempSlider) document.getElementById('val-whatif-temp').innerText = `${this.tempSlider.value}°C`;
        if (this.wearSlider) document.getElementById('val-whatif-wear').innerText = `${this.wearSlider.value}%`;
    }

    setAsset(assetId) {
        this.activeAssetId = assetId;
        this.loadPresets();
        this.runSimulation();
    }

    async loadPresets() {
        try {
            const res = await fetch(`/api/what-if/presets/${this.activeAssetId}`);
            const data = await res.json();
            const container = document.getElementById('preset-scenarios-container');
            if (!container || !data.scenarios) return;

            container.innerHTML = '';
            data.scenarios.forEach(sc => {
                const card = document.createElement('div');
                card.className = 'scenario-card';
                card.innerHTML = `
                    <h4>${sc.name}</h4>
                    <p>${sc.description}</p>
                `;
                card.addEventListener('click', () => {
                    document.querySelectorAll('.scenario-card').forEach(c => c.classList.remove('active'));
                    card.classList.add('active');
                    this.loadPresetValues(sc.result.inputs);
                });
                container.appendChild(card);
            });
        } catch (e) {
            console.warn("Error loading what-if presets:", e);
        }
    }

    loadPresetValues(inputs) {
        if (!inputs) return;
        if (this.rpmSlider && inputs.rpm) this.rpmSlider.value = inputs.rpm;
        if (this.loadSlider && inputs.load_pct) this.loadSlider.value = inputs.load_pct;
        if (this.coolingSlider && inputs.cooling_pct) this.coolingSlider.value = inputs.cooling_pct;
        if (this.tempSlider && inputs.ambient_temp) this.tempSlider.value = inputs.ambient_temp;
        if (this.wearSlider && inputs.bearing_wear_pct !== undefined) this.wearSlider.value = inputs.bearing_wear_pct;
        this.updateSliderDisplays();
        this.runSimulation();
    }

    async runSimulation() {
        const payload = {
            asset_id: this.activeAssetId,
            rpm: this.rpmSlider ? parseFloat(this.rpmSlider.value) : 3000,
            load_pct: this.loadSlider ? parseFloat(this.loadSlider.value) : 75,
            cooling_pct: this.coolingSlider ? parseFloat(this.coolingSlider.value) : 80,
            ambient_temp: this.tempSlider ? parseFloat(this.tempSlider.value) : 24,
            bearing_wear_pct: this.wearSlider ? parseFloat(this.wearSlider.value) : 5,
            sim_steps: 40
        };

        try {
            const res = await fetch('/api/what-if/simulate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            const data = await res.json();
            this.renderResults(data);
        } catch (e) {
            console.warn("What-If simulation error:", e);
        }
    }

    renderResults(data) {
        if (!data || !data.deltas) return;
        const d = data.deltas;
        const p = data.projected;

        const deltaTempEl = document.getElementById('delta-temp');
        const deltaPowerEl = document.getElementById('delta-power');
        const deltaRulEl = document.getElementById('delta-rul');
        const deltaRiskEl = document.getElementById('delta-risk');

        if (deltaTempEl) {
            const sign = d.delta_temperature_c > 0 ? '+' : '';
            deltaTempEl.innerText = `${p.temperature}°C (${sign}${d.delta_temperature_c}°C)`;
            deltaTempEl.style.color = d.delta_temperature_c > 5 ? '#c62828' : (d.delta_temperature_c < -2 ? '#1a7f37' : '#17202a');
        }

        if (deltaPowerEl) {
            const sign = d.delta_power_kw > 0 ? '+' : '';
            deltaPowerEl.innerText = `${p.power_kw} kW (${sign}${d.delta_power_pct}%)`;
            deltaPowerEl.style.color = d.delta_power_kw > 0 ? '#a66300' : '#1a7f37';
        }

        if (deltaRulEl) {
            const sign = d.rul_impact_pct > 0 ? '+' : '';
            deltaRulEl.innerText = `${sign}${d.rul_impact_pct}%`;
            deltaRulEl.style.color = d.rul_impact_pct >= 0 ? '#1a7f37' : '#c62828';
        }

        if (deltaRiskEl) {
            const sign = d.failure_risk_delta_pct > 0 ? '+' : '';
            deltaRiskEl.innerText = `${sign}${d.failure_risk_delta_pct}%`;
            deltaRiskEl.style.color = d.failure_risk_delta_pct > 10 ? '#c62828' : (d.failure_risk_delta_pct < 0 ? '#1a7f37' : '#17202a');
        }
    }

    async applyToLiveAsset() {
        const payload = {
            rpm: this.rpmSlider ? parseFloat(this.rpmSlider.value) : 3000,
            load_pct: this.loadSlider ? parseFloat(this.loadSlider.value) : 75,
            cooling_pct: this.coolingSlider ? parseFloat(this.coolingSlider.value) : 80,
            ambient_temp: this.tempSlider ? parseFloat(this.tempSlider.value) : 24
        };

        try {
            await fetch(`/api/asset/${this.activeAssetId}/controls`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            alert(`Simulation setpoints successfully committed to live physical twin (${this.activeAssetId})!`);
        } catch (e) {
            alert("Failed to commit setpoints to physical twin.");
        }
    }
}
