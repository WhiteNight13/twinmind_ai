/**
 * TwinMind AI - Real-Time Sensor Charts Manager (Chart.js)
 * Light industrial CAD palette with clear gridlines and readable legends.
 */

class TelemetryCharts {
    constructor() {
        this.maxDataPoints = 35;
        this.charts = {};
        this.initCharts();
    }

    initCharts() {
        Chart.defaults.color = '#4a5765';
        Chart.defaults.font.family = "'IBM Plex Sans', 'Inter', sans-serif";
        Chart.defaults.font.size = 11;

        const gridConfig = {
            color: 'rgba(130, 146, 165, 0.22)',
            borderColor: 'rgba(130, 146, 165, 0.45)'
        };

        // 1. Temperature Stream Chart
        const ctxTemp = document.getElementById('chart-temperature')?.getContext('2d');
        if (ctxTemp) {
            this.charts.temperature = new Chart(ctxTemp, {
                type: 'line',
                data: {
                    labels: Array(this.maxDataPoints).fill(''),
                    datasets: [
                        {
                            label: 'Casing (°C)',
                            data: Array(this.maxDataPoints).fill(52),
                            borderColor: '#1b56a8',
                            backgroundColor: 'rgba(27, 86, 168, 0.10)',
                            borderWidth: 2,
                            tension: 0.25,
                            fill: true,
                            pointRadius: 0
                        },
                        {
                            label: 'Internal (°C)',
                            data: Array(this.maxDataPoints).fill(56),
                            borderColor: '#b26b00',
                            borderWidth: 1.5,
                            borderDash: [4, 3],
                            tension: 0.25,
                            pointRadius: 0
                        }
                    ]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    animation: false,
                    scales: {
                        x: { grid: { display: false }, ticks: { display: false } },
                        y: { grid: gridConfig, ticks: { color: '#5c6b7a' } }
                    },
                    plugins: { legend: { position: 'top', labels: { boxWidth: 10, padding: 6, color: '#3f4c5a' } } }
                }
            });
        }

        // 2. Vibration Dynamics Chart
        const ctxVib = document.getElementById('chart-vibration')?.getContext('2d');
        if (ctxVib) {
            this.charts.vibration = new Chart(ctxVib, {
                type: 'line',
                data: {
                    labels: Array(this.maxDataPoints).fill(''),
                    datasets: [
                        {
                            label: 'RMS (mm/s)',
                            data: Array(this.maxDataPoints).fill(1.4),
                            borderColor: '#1a7f37',
                            backgroundColor: 'rgba(26, 127, 55, 0.10)',
                            borderWidth: 2,
                            tension: 0.25,
                            fill: true,
                            pointRadius: 0
                        }
                    ]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    animation: false,
                    scales: {
                        x: { grid: { display: false }, ticks: { display: false } },
                        y: { grid: gridConfig, min: 0, ticks: { color: '#5c6b7a' } }
                    },
                    plugins: { legend: { position: 'top', labels: { boxWidth: 10, padding: 6, color: '#3f4c5a' } } }
                }
            });
        }

        // 3. Power & Load Chart
        const ctxPower = document.getElementById('chart-power')?.getContext('2d');
        if (ctxPower) {
            this.charts.power = new Chart(ctxPower, {
                type: 'line',
                data: {
                    labels: Array(this.maxDataPoints).fill(''),
                    datasets: [
                        {
                            label: 'Power (kW)',
                            data: Array(this.maxDataPoints).fill(11.2),
                            borderColor: '#37474f',
                            backgroundColor: 'rgba(55, 71, 79, 0.10)',
                            borderWidth: 2,
                            tension: 0.25,
                            fill: true,
                            pointRadius: 0
                        }
                    ]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    animation: false,
                    scales: {
                        x: { grid: { display: false }, ticks: { display: false } },
                        y: { grid: gridConfig, ticks: { color: '#5c6b7a' } }
                    },
                    plugins: { legend: { position: 'top', labels: { boxWidth: 10, padding: 6, color: '#3f4c5a' } } }
                }
            });
        }

        // 4. Prognostic Risk Radar Chart
        const ctxRadar = document.getElementById('chart-risk-radar')?.getContext('2d');
        if (ctxRadar) {
            this.charts.riskRadar = new Chart(ctxRadar, {
                type: 'radar',
                data: {
                    labels: ['1h Risk', '24h Risk', '7d Risk', 'Thermal', 'Vibration', 'Wear'],
                    datasets: [{
                        label: 'Risk Index (%)',
                        data: [12, 35, 60, 25, 30, 20],
                        borderColor: '#1b56a8',
                        backgroundColor: 'rgba(27, 86, 168, 0.16)',
                        borderWidth: 2,
                        pointBackgroundColor: '#1b56a8',
                        pointRadius: 2.5
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    scales: {
                        r: {
                            angleLines: { color: 'rgba(120, 136, 154, 0.35)' },
                            grid: { color: 'rgba(120, 136, 154, 0.28)' },
                            pointLabels: { color: '#3f4c5a', font: { size: 10, weight: '500' } },
                            ticks: { display: false, backdropColor: 'transparent' },
                            min: 0,
                            max: 100
                        }
                    },
                    plugins: { legend: { display: false } }
                }
            });
        }
    }

    pushTelemetry(snap, aiData) {
        if (!snap) return;

        // 1. Update Temperature Stream
        if (this.charts.temperature) {
            const chart = this.charts.temperature;
            chart.data.datasets[0].data.shift();
            chart.data.datasets[0].data.push(snap.temperature);
            chart.data.datasets[1].data.shift();
            chart.data.datasets[1].data.push(snap.stator_temp || snap.temperature + 4.0);

            if (snap.temperature > 105.0) {
                chart.data.datasets[0].borderColor = '#c62828';
                chart.data.datasets[0].backgroundColor = 'rgba(198, 40, 40, 0.12)';
            } else if (snap.temperature > 80.0) {
                chart.data.datasets[0].borderColor = '#b26b00';
                chart.data.datasets[0].backgroundColor = 'rgba(178, 107, 0, 0.12)';
            } else {
                chart.data.datasets[0].borderColor = '#1b56a8';
                chart.data.datasets[0].backgroundColor = 'rgba(27, 86, 168, 0.10)';
            }
            chart.update();
        }

        // 2. Update Vibration Stream
        if (this.charts.vibration) {
            const chart = this.charts.vibration;
            chart.data.datasets[0].data.shift();
            chart.data.datasets[0].data.push(snap.vibration);
            if (snap.vibration > 5.0) {
                chart.data.datasets[0].borderColor = '#c62828';
                chart.data.datasets[0].backgroundColor = 'rgba(198, 40, 40, 0.10)';
            } else if (snap.vibration > 3.2) {
                chart.data.datasets[0].borderColor = '#b26b00';
                chart.data.datasets[0].backgroundColor = 'rgba(178, 107, 0, 0.10)';
            } else {
                chart.data.datasets[0].borderColor = '#1a7f37';
                chart.data.datasets[0].backgroundColor = 'rgba(26, 127, 55, 0.10)';
            }
            chart.update();
        }

        // 3. Update Power Stream
        if (this.charts.power) {
            const chart = this.charts.power;
            chart.data.datasets[0].data.shift();
            chart.data.datasets[0].data.push(snap.power_kw);
            chart.update();
        }

        // 4. Update Risk Radar
        if (this.charts.riskRadar && aiData) {
            const f = aiData.failure_prediction || {};
            const chart = this.charts.riskRadar;
            chart.data.datasets[0].data = [
                f.failure_probability_1h || 5,
                f.failure_probability_24h || 12,
                f.failure_probability_7d || 25,
                Math.min(100, (snap.temperature / 120.0) * 100),
                Math.min(100, (snap.vibration / 7.5) * 100),
                snap.bearing_wear_pct || 10
            ];
            chart.update();
        }
    }
}
