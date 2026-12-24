/**
 * TwinMind AI — Detailed Procedural 3D Digital Twin Engine (Three.js r128)
 *
 * Studio-lit CAD/workshop visualization featuring:
 *  - Procedural PBR canvas textures (brushed metal, carbon weave, concrete floor,
 *    PCB, analog gauge dial, radiator core, perforated vent, bay nameplates)
 *  - Procedural studio environment map (PMREMGenerator) for realistic reflections
 *  - Shared mechanical helpers (bolted flanges, involute gears/sprockets, bent
 *    TubeGeometry pipes, cooling fin stacks, ball bearings, analog gauges)
 *  - High-detail multi-part assemblies for all 8 machines + Workshop Floor mode
 */

class DigitalTwin3D {
    constructor(containerId) {
        this.container = document.getElementById(containerId);
        if (!this.container) return;

        this.scene = null;
        this.camera = null;
        this.renderer = null;
        this.controls = null;
        this.raycaster = new THREE.Raycaster();
        this.mouse = new THREE.Vector2();

        this.viewMode = 'focus'; // 'focus' | 'fleet_all'
        this.currentAssetId = 'motor_01';

        this.targetCamPos = new THREE.Vector3(6.2, 3.8, 7.2);
        this.targetControlsTarget = new THREE.Vector3(0, 0.0, 0);
        this.isTransitioningCamera = false;

        this.singleModelGroup = null;
        this.fleetShowroomGroup = null;
        this.gridHelper = null;
        this.floorMesh = null;

        this.components = {};
        this.rotatables = [];          // { obj, axis, speedFactor }
        this.reciprocators = [];       // { obj, baseY, amp, phase, speedFactor }
        this.animatedJoints = null;    // robotic arm articulation refs
        this.thermalTargets = [];      // [{ mesh, nomTemp, warnTemp, critTemp }]
        this.motionCallbacks = [];
        this.fleetMotionCallbacks = [];

        this.fleetMachines = {};
        this.fleetRotatables = [];
        this.fleetReciprocators = [];

        this.isExploded = false;
        this.explodeProgress = 0.0;
        this.isWireframe = false;
        this.autoRotate = false;
        this.isPaused = false;
        this.selectedMesh = null;
        this.selectedSavedEmissive = null;

        this.liveTemperature = 52.0;
        this.liveVibration = 1.4;
        this.liveRpm = 3000.0;
        this.liveLoadPct = 75.0;
        this.liveCoolingPct = 80.0;
        this.liveStatus = 'HEALTHY';
        this.liveNomTemp = 52.0;
        this.simTime = 0.0;
        this.clock = new THREE.Clock();

        this.textures = {};
        this.materials = {};

        this.init();
    }

    // ========================================================================
    // Initialization & Studio Lighting Rig
    // ========================================================================
    init() {
        const width = this.container.clientWidth || 720;
        const height = this.container.clientHeight || 460;

        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0xdfe5ec);
        this.scene.fog = new THREE.Fog(0xdfe5ec, 28, 78);

        this.camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 200);
        this.camera.position.copy(this.targetCamPos);

        this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
        this.renderer.setSize(width, height);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.04;
        this.renderer.outputEncoding = THREE.sRGBEncoding;
        this.container.appendChild(this.renderer.domElement);

        // Procedural Studio Environment Map for realistic metal reflections
        this.setupEnvironmentMap();

        // OrbitControls
        if (typeof THREE.OrbitControls !== 'undefined') {
            this.controls = new THREE.OrbitControls(this.camera, this.renderer.domElement);
            this.controls.enableDamping = true;
            this.controls.dampingFactor = 0.06;
            this.controls.maxPolarAngle = Math.PI / 2 - 0.03;
            this.controls.minDistance = 1.8;
            this.controls.maxDistance = 52;
            this.controls.autoRotateSpeed = 1.1;
            this.controls.addEventListener('start', () => {
                // Immediately release camera glide if user grabs the scene
                this.isTransitioningCamera = false;
            });
        }

        // Balanced Workshop / CAD Studio Lighting
        const hemi = new THREE.HemisphereLight(0xf6f9fc, 0x9aa4b0, 0.78);
        hemi.position.set(0, 20, 0);
        this.scene.add(hemi);

        const keyLight = new THREE.DirectionalLight(0xfff9f0, 1.35);
        keyLight.position.set(9, 14, 10);
        keyLight.castShadow = true;
        keyLight.shadow.mapSize.width = 2048;
        keyLight.shadow.mapSize.height = 2048;
        keyLight.shadow.camera.near = 2;
        keyLight.shadow.camera.far = 45;
        const d = 18;
        keyLight.shadow.camera.left = -d;
        keyLight.shadow.camera.right = d;
        keyLight.shadow.camera.top = d;
        keyLight.shadow.camera.bottom = -d;
        keyLight.shadow.bias = -0.0005;
        keyLight.shadow.radius = 2.5;
        this.scene.add(keyLight);

        const fillLight = new THREE.DirectionalLight(0xd9e8fa, 0.55);
        fillLight.position.set(-10, 6, -6);
        this.scene.add(fillLight);

        const rimLight = new THREE.DirectionalLight(0xffffff, 0.45);
        rimLight.position.set(-4, 10, -12);
        this.scene.add(rimLight);

        // Textures & Shared PBR Materials
        this.initTextures();
        this.initMaterials();

        // Matte Epoxy Workshop Floor & Subtle CAD Grid
        const floorGeom = new THREE.PlaneGeometry(90, 90);
        const floorMat = new THREE.MeshStandardMaterial({
            map: this.textures.floor,
            color: 0xe6ebf0,
            roughness: 0.86,
            metalness: 0.04
        });
        this.floorMesh = new THREE.Mesh(floorGeom, floorMat);
        this.floorMesh.rotation.x = -Math.PI / 2;
        this.floorMesh.position.y = -1.6;
        this.floorMesh.receiveShadow = true;
        this.scene.add(this.floorMesh);

        this.gridHelper = new THREE.GridHelper(48, 48, 0xb8c3d0, 0xcfd7e1);
        this.gridHelper.position.y = -1.595;
        this.gridHelper.material.opacity = 0.55;
        this.gridHelper.material.transparent = true;
        this.scene.add(this.gridHelper);

        // Build Initial Asset
        this.loadAssetModel(this.currentAssetId);

        // Listeners
        window.addEventListener('resize', () => this.onWindowResize());
        this.renderer.domElement.addEventListener('pointerdown', (e) => {
            this._downPos = { x: e.clientX, y: e.clientY };
        });
        this.renderer.domElement.addEventListener('pointerup', (e) => {
            if (!this._downPos) return;
            const dx = Math.abs(e.clientX - this._downPos.x);
            const dy = Math.abs(e.clientY - this._downPos.y);
            // Only treat as click (not orbit drag)
            if (dx < 6 && dy < 6) this.onPointerClick(e);
        });
        this.renderer.domElement.addEventListener('pointermove', (e) => this.onPointerMove(e));

        this.animate = this.animate.bind(this);
        requestAnimationFrame(this.animate);
    }

    setupEnvironmentMap() {
        try {
            const pmrem = new THREE.PMREMGenerator(this.renderer);
            pmrem.compileEquirectangularShader();
            const envScene = new THREE.Scene();
            envScene.background = new THREE.Color(0xc8d2de);

            const softboxMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
            const warmMat = new THREE.MeshBasicMaterial({ color: 0xfff3e0 });
            const coolMat = new THREE.MeshBasicMaterial({ color: 0xdbeafe });

            const topBox = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), softboxMat);
            topBox.position.set(0, 10, 0);
            topBox.rotation.x = Math.PI / 2;
            envScene.add(topBox);

            const leftBox = new THREE.Mesh(new THREE.PlaneGeometry(12, 8), coolMat);
            leftBox.position.set(-10, 4, 2);
            leftBox.rotation.y = Math.PI / 2;
            envScene.add(leftBox);

            const rightBox = new THREE.Mesh(new THREE.PlaneGeometry(12, 8), warmMat);
            rightBox.position.set(10, 4, 4);
            rightBox.rotation.y = -Math.PI / 2;
            envScene.add(rightBox);

            const frontBox = new THREE.Mesh(new THREE.PlaneGeometry(14, 6), softboxMat);
            frontBox.position.set(0, 5, 11);
            frontBox.rotation.y = Math.PI;
            envScene.add(frontBox);

            const floorBounce = new THREE.Mesh(
                new THREE.PlaneGeometry(24, 24),
                new THREE.MeshBasicMaterial({ color: 0x7c8794 })
            );
            floorBounce.position.set(0, -6, 0);
            floorBounce.rotation.x = -Math.PI / 2;
            envScene.add(floorBounce);

            this.scene.environment = pmrem.fromScene(envScene, 0.04).texture;
            pmrem.dispose();
        } catch (err) {
            // Fallback gracefully without env map
            console.warn('EnvMap init skipped:', err);
        }
    }

    // ========================================================================
    // Procedural Canvas Textures
    // ========================================================================
    initTextures() {
        this.textures.floor = this.makeConcreteTexture();
        this.textures.brushed = this.makeBrushedMetalTexture('#c9d2dc', '#b4bfcc');
        this.textures.brushedDark = this.makeBrushedMetalTexture('#4c5664', '#38414e');
        this.textures.carbon = this.makeCarbonWeaveTexture();
        this.textures.pcb = this.makePCBTexture();
        this.textures.radiator = this.makeRadiatorTexture();
        this.textures.gauge = this.makeGaugeDialTexture();
        this.textures.vent = this.makeVentGrillTexture();
        this.textures.plcScreen = this.makePLCScreenTexture();
        this.textures.knurled = this.makeBrushedMetalTexture('#8a94a0', '#6d7785');
    }

    makeConcreteTexture() {
        const c = document.createElement('canvas');
        c.width = 512; c.height = 512;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#dde3ea';
        ctx.fillRect(0, 0, 512, 512);
        // Subtle surface grain
        for (let i = 0; i < 6000; i++) {
            const x = Math.random() * 512;
            const y = Math.random() * 512;
            const a = 0.02 + Math.random() * 0.04;
            ctx.fillStyle = Math.random() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(80,95,115,${a})`;
            ctx.fillRect(x, y, 2, 2);
        }
        // Subtle expansion joints
        ctx.strokeStyle = 'rgba(130,145,165,0.22)';
        ctx.lineWidth = 2;
        ctx.strokeRect(0, 0, 512, 512);
        const tex = new THREE.CanvasTexture(c);
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(16, 16);
        return tex;
    }

    makeBrushedMetalTexture(base, streak) {
        const c = document.createElement('canvas');
        c.width = 256; c.height = 256;
        const ctx = c.getContext('2d');
        ctx.fillStyle = base;
        ctx.fillRect(0, 0, 256, 256);
        for (let y = 0; y < 256; y += 1) {
            ctx.fillStyle = Math.random() > 0.5 ? streak : base;
            ctx.globalAlpha = 0.18 + Math.random() * 0.25;
            ctx.fillRect(0, y, 256, 1);
        }
        ctx.globalAlpha = 1.0;
        const tex = new THREE.CanvasTexture(c);
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        return tex;
    }

    makeCarbonWeaveTexture() {
        const c = document.createElement('canvas');
        c.width = 64; c.height = 64;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#1b1e23';
        ctx.fillRect(0, 0, 64, 64);
        const s = 8;
        for (let y = 0; y < 64; y += s) {
            for (let x = 0; x < 64; x += s) {
                const alt = ((x + y) / s) % 2 === 0;
                ctx.fillStyle = alt ? '#2c3138' : '#1f2329';
                ctx.fillRect(x, y, s - 1, s - 1);
                ctx.fillStyle = alt ? '#3a414a' : '#252a31';
                ctx.fillRect(x + 1, y + 1, s - 4, 2);
            }
        }
        const tex = new THREE.CanvasTexture(c);
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(6, 6);
        return tex;
    }

    makePCBTexture() {
        const c = document.createElement('canvas');
        c.width = 256; c.height = 256;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#164d36';
        ctx.fillRect(0, 0, 256, 256);
        ctx.strokeStyle = '#2d8a62';
        ctx.lineWidth = 2;
        for (let i = 0; i < 36; i++) {
            const x = Math.floor(Math.random() * 16) * 16;
            const y = Math.floor(Math.random() * 16) * 16;
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x + (Math.random() > 0.5 ? 48 : 0), y + (Math.random() > 0.5 ? 48 : 0));
            ctx.stroke();
        }
        ctx.fillStyle = '#d4b46b';
        for (let i = 0; i < 60; i++) {
            ctx.beginPath();
            ctx.arc(Math.random() * 256, Math.random() * 256, 2.2, 0, Math.PI * 2);
            ctx.fill();
        }
        const tex = new THREE.CanvasTexture(c);
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        return tex;
    }

    makeRadiatorTexture() {
        const c = document.createElement('canvas');
        c.width = 128; c.height = 128;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#6c7682';
        ctx.fillRect(0, 0, 128, 128);
        ctx.fillStyle = '#28303a';
        for (let y = 0; y < 128; y += 6) ctx.fillRect(0, y, 128, 2);
        ctx.fillStyle = '#9aa5b1';
        for (let x = 0; x < 128; x += 10) ctx.fillRect(x, 0, 2, 128);
        const tex = new THREE.CanvasTexture(c);
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(3, 2);
        return tex;
    }

    makeVentGrillTexture() {
        const c = document.createElement('canvas');
        c.width = 128; c.height = 128;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#2a3038';
        ctx.fillRect(0, 0, 128, 128);
        ctx.fillStyle = '#0f1318';
        for (let y = 8; y < 128; y += 12) {
            for (let x = 8; x < 128; x += 12) {
                ctx.beginPath();
                ctx.arc(x, y, 3.6, 0, Math.PI * 2);
                ctx.fill();
            }
        }
        const tex = new THREE.CanvasTexture(c);
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(2, 2);
        return tex;
    }

    makeGaugeDialTexture() {
        const c = document.createElement('canvas');
        c.width = 128; c.height = 128;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#fbfcfd';
        ctx.beginPath();
        ctx.arc(64, 64, 62, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 3;
        ctx.stroke();

        // Redline arc
        ctx.strokeStyle = '#c62828';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(64, 64, 48, -Math.PI * 0.2, Math.PI * 0.25);
        ctx.stroke();

        // Tick marks
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 2;
        for (let i = 0; i <= 10; i++) {
            const ang = (Math.PI * 0.75) + (i / 10) * (Math.PI * 1.5);
            ctx.beginPath();
            ctx.moveTo(64 + Math.cos(ang) * 40, 64 + Math.sin(ang) * 40);
            ctx.lineTo(64 + Math.cos(ang) * 51, 64 + Math.sin(ang) * 51);
            ctx.stroke();
        }

        // Needle
        ctx.strokeStyle = '#c62828';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(64, 64);
        ctx.lineTo(64 + Math.cos(-0.6) * 40, 64 + Math.sin(-0.6) * 40);
        ctx.stroke();

        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.arc(64, 64, 5, 0, Math.PI * 2);
        ctx.fill();

        ctx.font = 'bold 14px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('BAR', 64, 98);
        return new THREE.CanvasTexture(c);
    }

    makePLCScreenTexture() {
        const c = document.createElement('canvas');
        c.width = 160; c.height = 96;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#132d46';
        ctx.fillRect(0, 0, 160, 96);
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        ctx.strokeRect(4, 4, 152, 88);
        ctx.fillStyle = '#e0f2fe';
        ctx.font = 'bold 13px monospace';
        ctx.fillText('RO-SYS ONLINE', 14, 24);
        ctx.fillStyle = '#86efac';
        ctx.font = '12px monospace';
        ctx.fillText('P-IN : 64.8 BAR', 14, 46);
        ctx.fillText('TDS  :  14 PPM', 14, 64);
        ctx.fillText('FLOW : 420 LPM', 14, 82);
        return new THREE.CanvasTexture(c);
    }

    makeLabelTexture(text, subText = '', accentColor = '#1b56a8') {
        const c = document.createElement('canvas');
        c.width = 384; c.height = 96;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, 384, 96);
        ctx.fillStyle = accentColor;
        ctx.fillRect(0, 0, 12, 96);
        ctx.strokeStyle = '#c2cbd6';
        ctx.lineWidth = 4;
        ctx.strokeRect(2, 2, 380, 92);
        ctx.fillStyle = '#17202a';
        ctx.font = 'bold 28px sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(text, 28, subText ? 44 : 58);
        if (subText) {
            ctx.fillStyle = '#5a6776';
            ctx.font = '18px monospace';
            ctx.fillText(subText, 28, 74);
        }
        return new THREE.CanvasTexture(c);
    }

    // ========================================================================
    // Shared Realistic Industrial PBR Materials
    // ========================================================================
    initMaterials() {
        this.materials = {
            castIron: new THREE.MeshStandardMaterial({ color: 0x3b434d, metalness: 0.62, roughness: 0.56 }),
            steelMachined: new THREE.MeshStandardMaterial({ map: this.textures.brushed, color: 0xd9e0e7, metalness: 0.88, roughness: 0.24 }),
            chrome: new THREE.MeshStandardMaterial({ color: 0xf1f5f9, metalness: 0.96, roughness: 0.1 }),
            aluminum: new THREE.MeshStandardMaterial({ map: this.textures.brushed, color: 0xc2cad3, metalness: 0.78, roughness: 0.34 }),
            aluminumDark: new THREE.MeshStandardMaterial({ map: this.textures.brushedDark, color: 0x4b5563, metalness: 0.72, roughness: 0.42 }),
            titanium: new THREE.MeshStandardMaterial({ color: 0x9aa3ad, metalness: 0.85, roughness: 0.28 }),
            inconelHeat: new THREE.MeshStandardMaterial({ color: 0x9e7d63, metalness: 0.82, roughness: 0.32 }),
            copper: new THREE.MeshStandardMaterial({ color: 0xb86f3e, metalness: 0.86, roughness: 0.26 }),
            brass: new THREE.MeshStandardMaterial({ color: 0xc9a24b, metalness: 0.88, roughness: 0.28 }),
            goldAnodized: new THREE.MeshStandardMaterial({ color: 0xc79628, metalness: 0.82, roughness: 0.24 }),
            carbon: new THREE.MeshStandardMaterial({ map: this.textures.carbon, color: 0xffffff, metalness: 0.25, roughness: 0.42 }),
            rubber: new THREE.MeshStandardMaterial({ color: 0x23272c, metalness: 0.05, roughness: 0.88 }),
            motorBlue: new THREE.MeshStandardMaterial({ color: 0x234c7a, metalness: 0.32, roughness: 0.38 }),
            pumpGreen: new THREE.MeshStandardMaterial({ color: 0x2b6254, metalness: 0.35, roughness: 0.42 }),
            robotOrange: new THREE.MeshStandardMaterial({ color: 0xd96b1f, metalness: 0.22, roughness: 0.36 }),
            racingRed: new THREE.MeshStandardMaterial({ color: 0xa61f24, metalness: 0.45, roughness: 0.3 }),
            hvOrange: new THREE.MeshStandardMaterial({ color: 0xe36414, metalness: 0.1, roughness: 0.55 }),
            cabinetGray: new THREE.MeshStandardMaterial({ color: 0xbfc7d1, metalness: 0.25, roughness: 0.5 }),
            steelDark: new THREE.MeshStandardMaterial({ color: 0x2a313a, metalness: 0.55, roughness: 0.48 }),
            pcb: new THREE.MeshStandardMaterial({ map: this.textures.pcb, roughness: 0.48, metalness: 0.2 }),
            radiator: new THREE.MeshStandardMaterial({ map: this.textures.radiator, metalness: 0.72, roughness: 0.4 }),
            vent: new THREE.MeshStandardMaterial({ map: this.textures.vent, metalness: 0.55, roughness: 0.55 }),
            ceramic: new THREE.MeshStandardMaterial({ color: 0xf4f4f0, metalness: 0.1, roughness: 0.2 }),
            filterWhite: new THREE.MeshStandardMaterial({ color: 0xf2f4f7, metalness: 0.0, roughness: 0.78 }),
            roVessel: new THREE.MeshStandardMaterial({ color: 0xe8edf2, metalness: 0.15, roughness: 0.28 }),
            glassBlue: new THREE.MeshStandardMaterial({ color: 0x4ea3d9, metalness: 0.1, roughness: 0.15, transparent: true, opacity: 0.42 }),
            glassClear: new THREE.MeshStandardMaterial({ color: 0xdbeafe, metalness: 0.1, roughness: 0.08, transparent: true, opacity: 0.32 }),
            ledGreen: new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x16a34a, emissiveIntensity: 0.8 }),
            ledBlue: new THREE.MeshStandardMaterial({ color: 0x3b82f6, emissive: 0x2563eb, emissiveIntensity: 0.7 }),
            ledAmber: new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.7 }),
            ledRed: new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 0.9 }),
            yellowSafety: new THREE.MeshStandardMaterial({ color: 0xd4a017, metalness: 0.2, roughness: 0.45 }),
            pipeBlue: new THREE.MeshStandardMaterial({ color: 0x2e6ba4, metalness: 0.35, roughness: 0.36 }),
            plinth: new THREE.MeshStandardMaterial({ color: 0xcbd3dc, metalness: 0.18, roughness: 0.58 })
        };
    }

    // ========================================================================
    // Shared CAD Geometry Helpers
    // ========================================================================
    enableShadows(obj) {
        obj.traverse(child => {
            if (child.isMesh) {
                child.castShadow = true;
                child.receiveShadow = true;
            }
        });
        return obj;
    }

    tagPart(obj, id, name, desc, assetId) {
        obj.name = name;
        obj.userData = { id, desc, assetId };
        obj.traverse(child => {
            if (child.isMesh && !child.userData.id) {
                child.userData = { id, desc, assetId, partName: name };
            }
        });
        return obj;
    }

    registerComponent(isFocus, id, mesh, explodeOffset) {
        if (isFocus && mesh) {
            this.components[id] = {
                mesh,
                origPos: mesh.position.clone(),
                explodeOffset: explodeOffset || new THREE.Vector3(0, 0, 0)
            };
        }
    }

    registerThermal(isFocus, mesh, nomTemp, warnTemp, critTemp) {
        if (!isFocus || !mesh || !mesh.material) return;
        // Clone material so thermal emissive tint never mutates shared materials
        mesh.traverse(child => {
            if (child.isMesh && child.material && child.material.emissive) {
                child.material = child.material.clone();
                this.thermalTargets.push({ mesh: child, nomTemp, warnTemp, critTemp });
            }
        });
    }

    createBoltRing(radius, count, boltR, height, mat, axis = 'y') {
        const g = new THREE.Group();
        const headGeom = new THREE.CylinderGeometry(boltR, boltR, height, 6);
        for (let i = 0; i < count; i++) {
            const a = (i / count) * Math.PI * 2;
            const b = new THREE.Mesh(headGeom, mat || this.materials.steelMachined);
            if (axis === 'y') {
                b.position.set(Math.cos(a) * radius, 0, Math.sin(a) * radius);
            } else if (axis === 'x') {
                b.rotation.z = Math.PI / 2;
                b.position.set(0, Math.cos(a) * radius, Math.sin(a) * radius);
            } else {
                b.rotation.x = Math.PI / 2;
                b.position.set(Math.cos(a) * radius, Math.sin(a) * radius, 0);
            }
            g.add(b);
        }
        return g;
    }

    createGear(outerR, innerR, teeth, thickness, mat, holeR = 0.08) {
        const shape = new THREE.Shape();
        const step = (Math.PI * 2) / teeth;
        for (let i = 0; i < teeth; i++) {
            const a0 = i * step;
            const a1 = a0 + step * 0.22;
            const a2 = a0 + step * 0.42;
            const a3 = a0 + step * 0.62;
            const a4 = a0 + step * 0.82;
            if (i === 0) shape.moveTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
            else shape.lineTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
            shape.lineTo(Math.cos(a1) * innerR, Math.sin(a1) * innerR);
            shape.lineTo(Math.cos(a2) * outerR, Math.sin(a2) * outerR);
            shape.lineTo(Math.cos(a3) * outerR, Math.sin(a3) * outerR);
            shape.lineTo(Math.cos(a4) * innerR, Math.sin(a4) * innerR);
        }
        shape.closePath();

        if (holeR > 0) {
            const hole = new THREE.Path();
            hole.absarc(0, 0, holeR, 0, Math.PI * 2, true);
            shape.holes.push(hole);
        }

        const geom = new THREE.ExtrudeGeometry(shape, {
            depth: thickness,
            bevelEnabled: true,
            bevelThickness: thickness * 0.12,
            bevelSize: thickness * 0.08,
            bevelSegments: 2
        });
        geom.translate(0, 0, -thickness / 2);
        return new THREE.Mesh(geom, mat || this.materials.steelMachined);
    }

    createPipe(points, radius, mat, segments = 28) {
        const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(p[0], p[1], p[2])));
        const geom = new THREE.TubeGeometry(curve, segments, radius, 12, false);
        return new THREE.Mesh(geom, mat);
    }

    createFlange(outerR, innerR, thickness, bolts, mat, axis = 'x') {
        const g = new THREE.Group();
        const shape = new THREE.Shape();
        shape.absarc(0, 0, outerR, 0, Math.PI * 2, false);
        if (innerR > 0) {
            const hole = new THREE.Path();
            hole.absarc(0, 0, innerR, 0, Math.PI * 2, true);
            shape.holes.push(hole);
        }
        const geom = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 1 });
        geom.translate(0, 0, -thickness / 2);
        const plate = new THREE.Mesh(geom, mat);
        if (axis === 'x') plate.rotation.y = Math.PI / 2;
        else if (axis === 'y') plate.rotation.x = Math.PI / 2;
        g.add(plate);

        if (bolts > 0) {
            const br = (outerR + innerR) * 0.52;
            const ring = this.createBoltRing(br, bolts, Math.min(0.032, (outerR - innerR) * 0.16), thickness + 0.04, this.materials.steelMachined, axis);
            g.add(ring);
        }
        return g;
    }

    createAnalogGauge(radius = 0.22) {
        const g = new THREE.Group();
        const bezel = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.07, 24), this.materials.chrome);
        bezel.rotation.x = Math.PI / 2;
        g.add(bezel);

        const face = new THREE.Mesh(
            new THREE.CircleGeometry(radius * 0.86, 24),
            new THREE.MeshBasicMaterial({ map: this.textures.gauge })
        );
        face.position.z = 0.038;
        g.add(face);

        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.16, 12), this.materials.brass);
        stem.position.y = -radius - 0.05;
        g.add(stem);

        const hexNut = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.045, 6), this.materials.brass);
        hexNut.position.y = -radius - 0.04;
        g.add(hexNut);
        return g;
    }

    // ========================================================================
    // View Mode Switching & Asset Loading
    // ========================================================================
    setViewMode(mode) {
        this.viewMode = mode;
        this.clearSelection();
        if (mode === 'fleet_all') {
            this.buildAllMachinesShowroom();
            this.targetCamPos.set(0, 14.5, 22.5);
            this.targetControlsTarget.set(0, -0.3, 0);
            this.isTransitioningCamera = true;
            const btnExplode = document.getElementById('btn-explode-view');
            if (btnExplode) btnExplode.style.display = 'none';
        } else {
            this.loadAssetModel(this.currentAssetId);
            const btnExplode = document.getElementById('btn-explode-view');
            if (btnExplode) btnExplode.style.display = 'inline-flex';
        }
    }

    loadAssetModel(assetId) {
        this.currentAssetId = assetId;
        this.viewMode = 'focus';
        this.isExploded = false;
        this.explodeProgress = 0.0;
        this.components = {};
        this.rotatables = [];
        this.reciprocators = [];
        this.thermalTargets = [];
        this.motionCallbacks = [];
        this.animatedJoints = null;
        this.clearSelection();

        if (this.fleetShowroomGroup) {
            this.scene.remove(this.fleetShowroomGroup);
            this.fleetShowroomGroup = null;
        }
        if (this.singleModelGroup) {
            this.scene.remove(this.singleModelGroup);
        }

        this.singleModelGroup = new THREE.Group();
        this.scene.add(this.singleModelGroup);

        this.createModelForAsset(assetId, this.singleModelGroup, true);
        this.enableShadows(this.singleModelGroup);

        if (this.isWireframe) this.applyWireframe(this.singleModelGroup, true);

        // Set tailored camera framing per asset
        const camPresets = {
            f1_engine_v6: [6.0, 3.6, 6.4],
            motorbike_engine_07: [5.2, 3.0, 5.8],
            water_purifier_05: [6.6, 3.2, 7.2],
            server_rack_04: [5.4, 3.6, 5.8],
            robot_arm_06: [5.8, 3.6, 6.2],
            pump_station_02: [6.0, 3.2, 6.0],
            ev_powertrain_03: [5.6, 3.2, 6.0],
            motor_01: [5.6, 3.2, 6.0]
        };
        const p = camPresets[assetId] || [5.8, 3.4, 6.4];
        this.targetCamPos.set(p[0], p[1], p[2]);
        this.targetControlsTarget.set(0, -0.1, 0);
        this.isTransitioningCamera = true;
    }

    buildAllMachinesShowroom() {
        if (this.singleModelGroup) {
            this.scene.remove(this.singleModelGroup);
            this.singleModelGroup = null;
        }
        if (this.fleetShowroomGroup) {
            this.scene.remove(this.fleetShowroomGroup);
        }

        this.fleetShowroomGroup = new THREE.Group();
        this.scene.add(this.fleetShowroomGroup);
        this.fleetMachines = {};
        this.fleetRotatables = [];
        this.fleetReciprocators = [];
        this.fleetMotionCallbacks = [];
        this.fleetReciprocators = [];

        const grid = [
            { id: 'motor_01', code: '01 CNC MOTOR', spec: '3000 RPM · 11.2 kW', pos: [-9.0, 0, -4.6], scale: 0.78 },
            { id: 'f1_engine_v6', code: '02 F1 V6 TURBO', spec: '12500 RPM · 745 kW', pos: [-3.0, 0, -4.6], scale: 0.78 },
            { id: 'motorbike_engine_07', code: '03 SUPERBIKE V-TWIN', spec: '10500 RPM · 160 kW', pos: [3.0, 0, -4.6], scale: 0.85 },
            { id: 'water_purifier_05', code: '04 RO WATER PLANT', spec: '65 BAR · 18.5 kW', pos: [9.0, 0, -4.6], scale: 0.72 },
            { id: 'server_rack_04', code: '05 AI SERVER BLADE', spec: '8500 RPM · 7.4 kW', pos: [-9.0, 0, 4.6], scale: 0.78 },
            { id: 'pump_station_02', code: '06 BOOSTER PUMP', spec: '1750 RPM · 15.0 kW', pos: [-3.0, 0, 4.6], scale: 0.78 },
            { id: 'robot_arm_06', code: '07 6-AXIS ROBOT', spec: '2200 RPM · 8.5 kW', pos: [3.0, 0, 4.6], scale: 0.72 },
            { id: 'ev_powertrain_03', code: '08 EV POWERTRAIN', spec: '6000 RPM · 35.8 kW', pos: [9.0, 0, 4.6], scale: 0.78 }
        ];

        grid.forEach(item => {
            const bayGroup = new THREE.Group();
            bayGroup.position.set(item.pos[0], item.pos[1], item.pos[2]);
            bayGroup.name = item.code;
            bayGroup.userData = { isFleetBay: true, assetId: item.id };

            // Beveled rectangular concrete/steel machine plinth
            const plinth = new THREE.Mesh(new THREE.BoxGeometry(4.7, 0.28, 4.4), this.materials.plinth);
            plinth.position.y = -1.46;
            plinth.receiveShadow = true;
            plinth.castShadow = true;
            bayGroup.add(plinth);

            // Recessed status trim bar around plinth
            const trimMat = new THREE.MeshStandardMaterial({
                color: item.id === this.currentAssetId ? 0x1b56a8 : 0x1a7f37,
                roughness: 0.4,
                metalness: 0.2
            });
            const frontStrip = new THREE.Mesh(new THREE.BoxGeometry(4.72, 0.06, 0.08), trimMat);
            frontStrip.position.set(0, -1.32, 2.18);
            const backStrip = frontStrip.clone(); backStrip.position.z = -2.18;
            const leftStrip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 4.42), trimMat);
            leftStrip.position.set(-2.33, -1.32, 0);
            const rightStrip = leftStrip.clone(); rightStrip.position.x = 2.33;
            bayGroup.add(frontStrip, backStrip, leftStrip, rightStrip);

            // Printed floor nameplate sign
            const signTex = this.makeLabelTexture(item.code, item.spec, item.id === this.currentAssetId ? '#1b56a8' : '#1a7f37');
            const sign = new THREE.Mesh(
                new THREE.PlaneGeometry(3.3, 0.82),
                new THREE.MeshBasicMaterial({ map: signTex })
            );
            sign.rotation.x = -Math.PI / 2;
            sign.position.set(0, -1.312, 1.72);
            bayGroup.add(sign);

            // Actual detailed machine
            const machineGroup = new THREE.Group();
            machineGroup.scale.setScalar(item.scale);
            machineGroup.position.y = -0.22;
            this.createModelForAsset(item.id, machineGroup, false);
            this.enableShadows(machineGroup);
            bayGroup.add(machineGroup);

            this.fleetShowroomGroup.add(bayGroup);
            this.fleetMachines[item.id] = { bayGroup, trimMat, machineGroup, baseY: -0.22 };
        });

        if (this.isWireframe) this.applyWireframe(this.fleetShowroomGroup, true);
    }

    createModelForAsset(assetId, targetGroup, isFocusMode) {
        switch (assetId) {
            case 'f1_engine_v6': this.buildF1Engine(targetGroup, isFocusMode); break;
            case 'motorbike_engine_07': this.buildMotorbikeEngine(targetGroup, isFocusMode); break;
            case 'water_purifier_05': this.buildWaterPurifier(targetGroup, isFocusMode); break;
            case 'server_rack_04': this.buildServerRack(targetGroup, isFocusMode); break;
            case 'robot_arm_06': this.buildRobotArm(targetGroup, isFocusMode); break;
            case 'pump_station_02': this.buildPumpStation(targetGroup, isFocusMode); break;
            case 'ev_powertrain_03': this.buildEvPowertrain(targetGroup, isFocusMode); break;
            default: this.buildMotor01(targetGroup, isFocusMode); break;
        }
        if (typeof this.attachMachineDetails === 'function') {
            this.attachMachineDetails(assetId, targetGroup, isFocusMode);
        }
    }

    // ========================================================================
    // 1. CNC Spindle 3-Phase Induction Motor (Industrial TEFC)
    // ========================================================================
    buildMotor01(parent, isFocus) {
        const aid = 'motor_01';

        // Heavy welded steel baseplate & vibration pads
        const baseGroup = new THREE.Group();
        const plate = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.16, 2.3), this.materials.steelDark);
        plate.position.y = -1.26;
        baseGroup.add(plate);
        [[-1.3, -0.9], [1.3, -0.9], [-1.3, 0.9], [1.3, 0.9]].forEach(([x, z]) => {
            const pad = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.08, 0.36), this.materials.rubber);
            pad.position.set(x, -1.38, z);
            baseGroup.add(pad);
            const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.09, 6), this.materials.chrome);
            bolt.position.set(x, -1.14, z);
            baseGroup.add(bolt);
        });
        // Cast mounting feet
        [-0.82, 0.82].forEach(z => {
            const foot = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.28, 0.36), this.materials.motorBlue);
            foot.position.set(0, -1.04, z);
            baseGroup.add(foot);
        });
        this.tagPart(baseGroup, 'base', 'Vibration-Damped Baseplate', 'Welded steel bedplate with elastomeric isolation pads and M16 anchor bolts.', aid);
        parent.add(baseGroup);
        this.registerComponent(isFocus, 'base', baseGroup, new THREE.Vector3(0, -0.8, 0));

        // Finned Cast-Iron Stator Housing
        const housingGroup = new THREE.Group();
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 1.06, 2.15, 32, 1, true), this.materials.motorBlue);
        barrel.rotation.z = Math.PI / 2;
        barrel.material = this.materials.motorBlue.clone();
        barrel.material.side = THREE.DoubleSide;
        housingGroup.add(barrel);

        // 22 longitudinal radial cooling fins
        for (let i = 0; i < 22; i++) {
            const ang = (i / 22) * Math.PI * 2;
            const fin = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.22, 0.038), this.materials.motorBlue);
            fin.position.set(0, Math.cos(ang) * 1.13, Math.sin(ang) * 1.13);
            fin.rotation.x = ang;
            housingGroup.add(fin);
        }
        // Brass nameplate on side
        const plateSide = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.28, 0.03), this.materials.brass);
        plateSide.position.set(0, 0.05, 1.24);
        housingGroup.add(plateSide);
        // Lifting eyebolt on top-rear
        const eyeStem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.16, 10), this.materials.steelMachined);
        eyeStem.position.set(-0.55, 1.25, 0);
        const eyeRing = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.032, 10, 20), this.materials.steelMachined);
        eyeRing.position.set(-0.55, 1.42, 0);
        housingGroup.add(eyeStem, eyeRing);

        this.tagPart(housingGroup, 'casing', 'Finned TEFC Stator Housing', 'Cast-iron frame with 22 radial convection fins dissipating stator copper and core losses.', aid);
        parent.add(housingGroup);
        this.registerComponent(isFocus, 'casing', housingGroup, new THREE.Vector3(0, 1.55, 0));
        this.registerThermal(isFocus, barrel, 52, 72, 88);

        // Top Terminal Junction Box + Cable Gland + Conduit
        const jboxGroup = new THREE.Group();
        const jbox = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.42, 0.72), this.materials.motorBlue);
        jbox.position.set(0.35, 1.28, 0);
        const jLid = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.06, 0.76), this.materials.aluminumDark);
        jLid.position.set(0.35, 1.51, 0);
        jboxGroup.add(jbox, jLid);
        [[-0.32, -0.3], [0.32, -0.3], [-0.32, 0.3], [0.32, 0.3]].forEach(([dx, dz]) => {
            const sc = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.04, 6), this.materials.chrome);
            sc.position.set(0.35 + dx, 1.55, dz);
            jboxGroup.add(sc);
        });
        const gland = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.22, 6), this.materials.brass);
        gland.rotation.x = Math.PI / 2;
        gland.position.set(0.35, 1.26, 0.46);
        jboxGroup.add(gland);
        const cable = this.createPipe([[0.35, 1.26, 0.56], [0.35, 1.2, 0.95], [0.42, 0.2, 1.1], [0.55, -1.1, 1.05]], 0.042, this.materials.rubber);
        jboxGroup.add(cable);
        this.tagPart(jboxGroup, 'terminal_box', '3-Phase Terminal Box', 'IP55 electrical junction box housing U/V/W star-delta lugs with brass cable gland.', aid);
        parent.add(jboxGroup);
        this.registerComponent(isFocus, 'terminal_box', jboxGroup, new THREE.Vector3(0.4, 2.35, 0));

        // Internal Copper Stator Core (visible in explode!)
        const statorGroup = new THREE.Group();
        const lamStack = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 1.5, 28, 1, true), this.materials.castIron);
        lamStack.rotation.z = Math.PI / 2;
        lamStack.material = this.materials.castIron.clone();
        lamStack.material.side = THREE.DoubleSide;
        statorGroup.add(lamStack);
        // End-turn copper coil bundles
        for (let i = 0; i < 12; i++) {
            const ang = (i / 12) * Math.PI * 2;
            const coil = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.068, 10, 18), this.materials.copper);
            coil.position.set(0.76, Math.cos(ang) * 0.76, Math.sin(ang) * 0.76);
            coil.rotation.y = Math.PI / 2;
            statorGroup.add(coil);
            const coil2 = coil.clone();
            coil2.position.x = -0.76;
            statorGroup.add(coil2);
        }
        this.tagPart(statorGroup, 'stator', '3-Phase Copper Stator Windings', 'Laminated silicon-steel core with Class-H enameled copper stator coils.', aid);
        parent.add(statorGroup);
        this.registerComponent(isFocus, 'stator', statorGroup, new THREE.Vector3(0, 0.25, -1.65));

        // Front Drive-End Bell with Bolt Ring
        const deBell = new THREE.Group();
        const bellCap = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 1.09, 0.36, 32), this.materials.motorBlue);
        bellCap.rotation.z = Math.PI / 2;
        bellCap.position.x = 1.24;
        deBell.add(bellCap);
        const deBolts = this.createBoltRing(0.98, 8, 0.042, 0.08, this.materials.chrome, 'x');
        deBolts.position.x = 1.41;
        deBell.add(deBolts);
        this.tagPart(deBell, 'de_bell', 'Drive-End Shield', 'Precision-spigoted cast end-bell carrying the radial drive-end bearing seat.', aid);
        parent.add(deBell);
        this.registerComponent(isFocus, 'de_bell', deBell, new THREE.Vector3(1.55, 0, 0));

        // Detailed Drive-End Ball Bearing (Inner/Outer race + 10 Chrome Balls)
        const bearingGroup = new THREE.Group();
        bearingGroup.position.set(1.42, 0, 0);
        const outerRace = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.065, 14, 32), this.materials.steelMachined);
        outerRace.rotation.y = Math.PI / 2;
        const innerRace = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.055, 14, 32), this.materials.steelMachined);
        innerRace.rotation.y = Math.PI / 2;
        bearingGroup.add(outerRace, innerRace);
        for (let b = 0; b < 10; b++) {
            const ang = (b / 10) * Math.PI * 2;
            const ball = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 12), this.materials.chrome);
            ball.position.set(0, Math.cos(ang) * 0.36, Math.sin(ang) * 0.36);
            bearingGroup.add(ball);
        }
        this.tagPart(bearingGroup, 'bearing_de', '6309 Deep-Groove Ball Bearing', 'High-load chrome steel ball bearing supporting radial & axial spindle forces.', aid);
        parent.add(bearingGroup);
        this.registerComponent(isFocus, 'bearing_de', bearingGroup, new THREE.Vector3(2.55, 0, 0));
        this.registerThermal(isFocus, outerRace, 54, 72, 88);

        // Rotating Shaft + Rotor Cage + Keyed Coupling
        const rotorGroup = new THREE.Group();
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 4.9, 24), this.materials.chrome);
        shaft.rotation.z = Math.PI / 2;
        shaft.position.x = 0.22;
        rotorGroup.add(shaft);
        const rotorCore = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 1.38, 24), this.materials.aluminum);
        rotorCore.rotation.z = Math.PI / 2;
        rotorGroup.add(rotorCore);
        for (let b = 0; b < 12; b++) {
            const ang = (b / 12) * Math.PI * 2;
            const bar = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.04, 0.04), this.materials.copper);
            bar.position.set(0, Math.cos(ang) * 0.625, Math.sin(ang) * 0.625);
            bar.rotation.x = ang;
            rotorGroup.add(bar);
        }
        // Keyway & Output Coupling Flange
        const coupling = this.createFlange(0.46, 0.19, 0.24, 6, this.materials.aluminumDark, 'x');
        coupling.position.x = 2.48;
        rotorGroup.add(coupling);
        const key = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.06, 0.07), this.materials.brass);
        key.position.set(2.05, 0.19, 0);
        rotorGroup.add(key);

        this.tagPart(rotorGroup, 'shaft', 'Squirrel-Cage Rotor & Shaft', 'Precision-balanced alloy shaft with skewed copper rotor bars and flanged coupling.', aid);
        parent.add(rotorGroup);
        this.registerComponent(isFocus, 'shaft', rotorGroup, new THREE.Vector3(0.45, 0, 1.45));
        if (isFocus) this.rotatables.push({ obj: rotorGroup, axis: 'x', factor: 1.0 });
        else this.fleetRotatables.push({ obj: rotorGroup, axis: 'x', factor: 1.0 });

        // Rear Cooling Fan (7 curved blades)
        const fanGroup = new THREE.Group();
        fanGroup.position.set(-1.62, 0, 0);
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.3, 0.24, 20), this.materials.aluminumDark);
        hub.rotation.z = Math.PI / 2;
        fanGroup.add(hub);
        for (let i = 0; i < 7; i++) {
            const ang = (i / 7) * Math.PI * 2;
            const blade = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.62, 0.22), this.materials.steelMachined);
            blade.position.set(0, Math.cos(ang) * 0.56, Math.sin(ang) * 0.56);
            blade.rotation.x = ang;
            blade.rotation.y = 0.38;
            fanGroup.add(blade);
        }
        this.tagPart(fanGroup, 'fan', '7-Blade Radial Cooling Fan', 'Shaft-mounted impeller drawing ambient air across the finned stator barrel.', aid);
        parent.add(fanGroup);
        this.registerComponent(isFocus, 'fan', fanGroup, new THREE.Vector3(-1.55, 0, 0));
        if (isFocus) this.rotatables.push({ obj: fanGroup, axis: 'x', factor: 1.0 });
        else this.fleetRotatables.push({ obj: fanGroup, axis: 'x', factor: 1.0 });

        // Rear Fan Cowl / Perforated Shroud
        const cowlGroup = new THREE.Group();
        cowlGroup.position.set(-1.62, 0, 0);
        const cowlBody = new THREE.Mesh(new THREE.CylinderGeometry(1.04, 1.04, 0.72, 32, 1, true), this.materials.aluminumDark);
        cowlBody.rotation.z = Math.PI / 2;
        cowlBody.material = this.materials.aluminumDark.clone();
        cowlBody.material.side = THREE.DoubleSide;
        const grill = new THREE.Mesh(new THREE.CircleGeometry(1.04, 32), this.materials.vent);
        grill.rotation.y = -Math.PI / 2;
        grill.position.x = -0.36;
        cowlGroup.add(cowlBody, grill);
        this.tagPart(cowlGroup, 'cowl', 'Fan Shroud & Intake Grill', 'Protective perforated sheet-metal cowl directing axial airflow onto casing fins.', aid);
        parent.add(cowlGroup);
        this.registerComponent(isFocus, 'cowl', cowlGroup, new THREE.Vector3(-2.75, 0, 0));
    }

    // ========================================================================
    // 2. Formula 1 1.6L V6 Turbo Hybrid Power Unit
    // ========================================================================
    buildF1Engine(parent, isFocus) {
        const aid = 'f1_engine_v6';

        // Carbon-fiber dyno stand / mount
        const stand = new THREE.Group();
        const standBase = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.14, 2.5), this.materials.carbon);
        standBase.position.y = -1.28;
        stand.add(standBase);
        [[-1.2, -0.85], [1.2, -0.85], [-1.2, 0.85], [1.2, 0.85]].forEach(([x, z]) => {
            const strut = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.42, 0.16), this.materials.steelDark);
            strut.position.set(x, -1.0, z);
            stand.add(strut);
        });
        parent.add(stand);

        // Lower Billet Crankcase & Dry-Sump Oil Pan
        const blockGroup = new THREE.Group();
        const sump = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.36, 1.4), this.materials.aluminumDark);
        sump.position.y = -0.78;
        const crankcase = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.82, 1.62), this.materials.aluminum);
        crankcase.position.y = -0.22;
        blockGroup.add(sump, crankcase);
        // Side machined lightening ribs
        for (let r = -2; r <= 2; r++) {
            const rib = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.65, 1.68), this.materials.aluminumDark);
            rib.position.set(r * 0.46, -0.22, 0);
            blockGroup.add(rib);
        }
        // Front Clutch Bellhousing / Flywheel flange
        const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.86, 0.42, 24), this.materials.carbon);
        bell.rotation.z = Math.PI / 2;
        bell.position.set(1.38, -0.26, 0);
        blockGroup.add(bell);
        this.tagPart(blockGroup, 'f1_block', '90° V6 Billet Block & Dry Sump', 'High-strength machined aluminum crankcase with structural dry-sump oil scavenge pan.', aid);
        parent.add(blockGroup);
        this.registerComponent(isFocus, 'f1_block', blockGroup, new THREE.Vector3(0, -0.4, 0));
        this.registerThermal(isFocus, crankcase, 96, 115, 135);

        // Twin 45° Angled Cylinder Banks (3 cyls each, crimson cam covers, coil packs)
        for (let b = 0; b < 2; b++) {
            const side = b === 0 ? 1 : -1;
            const bank = new THREE.Group();
            bank.position.set(0, 0.25, side * 0.56);
            bank.rotation.x = side * 0.78;

            const bankHead = new THREE.Mesh(new THREE.BoxGeometry(2.22, 0.72, 0.74), this.materials.aluminum);
            bankHead.position.y = 0.28;
            const camCover = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.24, 0.66), this.materials.racingRed);
            camCover.position.y = 0.76;
            bank.add(bankHead, camCover);

            for (let c = 0; c < 3; c++) {
                const cx = (c - 1) * 0.7;
                // Individual coil pack cap
                const coil = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.16, 14), this.materials.steelDark);
                coil.position.set(cx, 0.92, 0);
                bank.add(coil);
                // Cam cover bolt row
                const bolt1 = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.08, 6), this.materials.chrome);
                bolt1.position.set(cx, 0.89, 0.24);
                const bolt2 = bolt1.clone(); bolt2.position.z = -0.24;
                bank.add(bolt1, bolt2);
            }
            this.tagPart(bank, `bank_${b}`, `Cylinder Bank ${b === 0 ? 'Left (1–3)' : 'Right (4–6)'}`, 'Pneumatic-valve 4-valve/cyl head with 500-bar direct injection and carbon-lined ports.', aid);
            parent.add(bank);
            this.registerComponent(isFocus, `bank_${b}`, bank, new THREE.Vector3(0, 0.85, side * 1.15));
            this.registerThermal(isFocus, camCover, 96, 115, 135);
        }

        // Carbon Intake Plenum & Overhead Airbox Trumpet
        const plenumGroup = new THREE.Group();
        const plenum = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.42, 0.88), this.materials.carbon);
        plenum.position.set(0.1, 1.04, 0);
        const scoop = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.95, 20), this.materials.carbon);
        scoop.rotation.z = Math.PI / 2;
        scoop.position.set(0.85, 1.18, 0);
        const intakeRing = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.04, 12, 24), this.materials.chrome);
        intakeRing.rotation.y = Math.PI / 2;
        intakeRing.position.set(1.32, 1.18, 0);
        plenumGroup.add(plenum, scoop, intakeRing);
        this.tagPart(plenumGroup, 'plenum', 'Carbon Intake Plenum & Airbox', 'Autoclave carbon-fiber plenum feeding variable-length intake trumpets at 4 bar boost.', aid);
        parent.add(plenumGroup);
        this.registerComponent(isFocus, 'plenum', plenumGroup, new THREE.Vector3(0, 1.85, 0));

        // Sweeping 3-into-1 Hydroformed Inconel Exhaust Headers (both sides!)
        for (let s = 0; s < 2; s++) {
            const side = s === 0 ? 1 : -1;
            const exhGroup = new THREE.Group();
            for (let c = 0; c < 3; c++) {
                const startX = (c - 1) * 0.68;
                const pipe = this.createPipe([
                    [startX, 0.38, side * 1.05],
                    [startX - 0.12, 0.18, side * 1.48],
                    [-0.65, -0.02, side * 1.38],
                    [-1.32, 0.25, side * 0.82],
                    [-1.58, 0.45, side * 0.28]
                ], 0.095, this.materials.inconelHeat, 30);
                exhGroup.add(pipe);
                this.registerThermal(isFocus, pipe, 96, 114, 130);
            }
            const collector = this.createFlange(0.24, 0.12, 0.08, 6, this.materials.steelMachined, 'x');
            collector.position.set(-1.58, 0.45, side * 0.28);
            exhGroup.add(collector);
            this.tagPart(exhGroup, `exhaust_${s}`, `Inconel Exhaust Header ${s === 0 ? 'L' : 'R'}`, 'Thin-wall hydroformed Inconel 625 3-into-1 manifold routing 950°C gases to the turbine.', aid);
            parent.add(exhGroup);
            this.registerComponent(isFocus, `exhaust_${s}`, exhGroup, new THREE.Vector3(-0.6, 0, side * 1.45));
        }

        // Split Single-Stage Turbocharger + MGU-H
        const turboGroup = new THREE.Group();
        turboGroup.position.set(-1.68, 0.56, 0);
        const hotScroll = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.18, 16, 28), this.materials.inconelHeat);
        hotScroll.rotation.y = Math.PI / 2;
        const tailPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.72, 20), this.materials.titanium);
        tailPipe.rotation.z = Math.PI / 2;
        tailPipe.position.x = -0.45;
        turboGroup.add(hotScroll, tailPipe);
        this.registerThermal(isFocus, hotScroll, 96, 114, 130);

        const compWheel = new THREE.Group();
        compWheel.position.set(0.25, 0, 0);
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.22, 16), this.materials.chrome);
        cone.rotation.z = -Math.PI / 2;
        compWheel.add(cone);
        for (let i = 0; i < 8; i++) {
            const ang = (i / 8) * Math.PI * 2;
            const vane = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, 0.03), this.materials.steelMachined);
            vane.position.set(-0.04, Math.cos(ang) * 0.16, Math.sin(ang) * 0.16);
            vane.rotation.x = ang;
            compWheel.add(vane);
        }
        turboGroup.add(compWheel);
        if (isFocus) this.rotatables.push({ obj: compWheel, axis: 'x', factor: 2.2 });
        else this.fleetRotatables.push({ obj: compWheel, axis: 'x', factor: 2.2 });

        this.tagPart(turboGroup, 'turbo', 'Hot Turbine Scroll (125k RPM)', 'Single-stage split turbocharger turbine housing coupled directly to MGU-H shaft.', aid);
        parent.add(turboGroup);
        this.registerComponent(isFocus, 'turbo', turboGroup, new THREE.Vector3(-1.35, 1.15, 0));

        // MGU-H Motor in center of V-bank
        const mguhGroup = new THREE.Group();
        mguhGroup.position.set(-0.35, 0.56, 0);
        const mguhBody = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 1.2, 20), this.materials.copper);
        mguhBody.rotation.z = Math.PI / 2;
        const mguhShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.55, 14), this.materials.chrome);
        mguhShaft.rotation.z = Math.PI / 2;
        mguhShaft.position.x = -0.35;
        mguhGroup.add(mguhBody, mguhShaft);
        // Front compressor housing
        const compHousing = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.16, 16, 26), this.materials.aluminum);
        compHousing.rotation.y = Math.PI / 2;
        compHousing.position.x = 1.48;
        mguhGroup.add(compHousing);
        this.tagPart(mguhGroup, 'mguh', 'MGU-H & Split Compressor', 'Co-axial heat recovery motor-generator harvesting exhaust energy and eliminating turbo lag.', aid);
        parent.add(mguhGroup);
        this.registerComponent(isFocus, 'mguh', mguhGroup, new THREE.Vector3(0, 1.55, 0));

        // MGU-K (120 kW Kinetic Motor) + HV Orange Cables
        const mgukGroup = new THREE.Group();
        const mguk = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 1.2, 20), this.materials.aluminumDark);
        mguk.rotation.z = Math.PI / 2;
        mguk.position.set(0.35, -0.45, -1.06);
        const mgukEnd = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.12, 20), this.materials.hvOrange);
        mgukEnd.rotation.z = Math.PI / 2;
        mgukEnd.position.set(0.98, -0.45, -1.06);
        const hvCable = this.createPipe([[0.95, -0.32, -1.16], [1.22, -0.1, -1.15], [1.18, 0.52, -0.65]], 0.04, this.materials.hvOrange);
        mgukGroup.add(mguk, mgukEnd, hvCable);
        this.tagPart(mgukGroup, 'mguk', 'MGU-K Hybrid Motor (120 kW)', 'Crankshaft-geared electric motor delivering regenerative braking and acceleration deployment.', aid);
        parent.add(mgukGroup);
        this.registerComponent(isFocus, 'mguk', mgukGroup, new THREE.Vector3(0.5, -0.35, -1.35));

        // Sidepod Radiator Heat Exchanger Core
        const radGroup = new THREE.Group();
        radGroup.position.set(0.0, -0.22, 1.72);
        const radCore = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.92, 0.18), this.materials.radiator);
        const radTankL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.96, 0.24), this.materials.aluminum);
        radTankL.position.x = -0.82;
        const radTankR = radTankL.clone(); radTankR.position.x = 0.82;
        radGroup.add(radCore, radTankL, radTankR);
        this.tagPart(radGroup, 'radiator', 'Sidepod Water/Oil Radiator', 'High-density aluminum bar-and-plate heat exchanger cooling ERS and ICE fluid loops.', aid);
        parent.add(radGroup);
        this.registerComponent(isFocus, 'radiator', radGroup, new THREE.Vector3(0, -0.15, 1.55));
    }

    // ========================================================================
    // 3. Superbike 1000cc Racing V-Twin Engine
    // ========================================================================
    buildMotorbikeEngine(parent, isFocus) {
        const aid = 'motorbike_engine_07';

        // Display steel paddock engine stand
        const stand = new THREE.Group();
        [-0.78, 0.78].forEach(x => {
            const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 2.2), this.materials.steelDark);
            rail.position.set(x, -1.24, 0);
            stand.add(rail);
            [-0.7, 0.7].forEach(z => {
                const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.65, 12), this.materials.steelDark);
                post.position.set(x, -0.88, z);
                stand.add(post);
            });
        });
        parent.add(stand);

        // Magnesium Alloy Crankcase with Ribs & Oil Sight Glass
        const caseGroup = new THREE.Group();
        const mainCase = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.05, 1.48), this.materials.aluminumDark);
        mainCase.position.y = -0.25;
        caseGroup.add(mainCase);
        const sump = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.28, 1.3), this.materials.castIron);
        sump.position.y = -0.88;
        caseGroup.add(sump);
        // Oil sight glass
        const sightRing = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.02, 10, 20), this.materials.chrome);
        sightRing.position.set(-0.48, -0.52, 0.75);
        const sightOil = new THREE.Mesh(new THREE.CircleGeometry(0.09, 20), this.materials.goldAnodized);
        sightOil.position.set(-0.48, -0.52, 0.745);
        caseGroup.add(sightRing, sightOil);
        // Alternator left cover with bolt ring
        const altCover = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.5, 0.18, 24), this.materials.aluminum);
        altCover.rotation.x = Math.PI / 2;
        altCover.position.set(0.18, -0.22, -0.82);
        const altBolts = this.createBoltRing(0.4, 8, 0.028, 0.06, this.materials.chrome, 'z');
        altBolts.position.set(0.18, -0.22, -0.92);
        caseGroup.add(altCover, altBolts);
        this.tagPart(caseGroup, 'crankcase', 'Magnesium Crankcase', 'Cast magnesium split crankcase housing counter-rotating crankshaft and 6-speed gearbox.', aid);
        parent.add(caseGroup);
        this.registerComponent(isFocus, 'crankcase', caseGroup, new THREE.Vector3(0, -0.35, 0));
        this.registerThermal(isFocus, mainCase, 82, 102, 120);

        // Helper for detailed Desmodromic cylinder bank
        const buildVtwinBank = (angleZ, pos, id, label) => {
            const cylG = new THREE.Group();
            cylG.position.set(pos[0], pos[1], pos[2]);
            cylG.rotation.z = angleZ;
            // Barrel
            const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.44, 0.92, 24), this.materials.aluminum);
            cylG.add(barrel);
            // Machined cooling fins
            for (let f = 0; f < 6; f++) {
                const fin = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.04, 24), this.materials.aluminum);
                fin.position.y = -0.28 + f * 0.11;
                cylG.add(fin);
            }
            // Cylinder Head & Red Valve Cover
            const head = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.4, 0.98), this.materials.aluminum);
            head.position.y = 0.62;
            const valveCover = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.18, 0.92), this.materials.racingRed);
            valveCover.position.y = 0.9;
            const headBolts = this.createBoltRing(0.36, 4, 0.032, 0.05, this.materials.chrome, 'y');
            headBolts.position.y = 1.0;
            // Intake velocity trumpet
            const throttle = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.13, 0.36, 16), this.materials.goldAnodized);
            throttle.position.set(-0.28, 1.08, 0);
            throttle.rotation.z = 0.25;
            cylG.add(head, valveCover, headBolts, throttle);
            this.tagPart(cylG, id, label, 'Liquid-cooled 4-valve desmodromic cylinder head rated to 14,000 RPM.', aid);
            parent.add(cylG);
            this.registerThermal(isFocus, valveCover, 82, 102, 120);
            return cylG;
        };

        const frontBank = buildVtwinBank(-1.12, [0.85, 0.22, 0], 'head_front', 'Front Horizontal Desmo Head');
        const rearBank = buildVtwinBank(0.32, [-0.26, 0.68, 0], 'head_rear', 'Rear Vertical Desmo Head');
        this.registerComponent(isFocus, 'head_front', frontBank, new THREE.Vector3(1.15, 0.75, 0));
        this.registerComponent(isFocus, 'head_rear', rearBank, new THREE.Vector3(-0.75, 1.35, 0));

        // Exposed Multi-Plate Gold Dry Slipper Clutch
        const clutchGroup = new THREE.Group();
        clutchGroup.position.set(0.32, -0.22, 0.84);
        const outerHousing = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.065, 14, 32), this.materials.aluminumDark);
        const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.2, 24), this.materials.goldAnodized);
        basket.rotation.x = Math.PI / 2;
        const pressurePlate = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.07, 20), this.materials.racingRed);
        pressurePlate.rotation.x = Math.PI / 2;
        pressurePlate.position.z = 0.1;
        clutchGroup.add(outerHousing, basket, pressurePlate);
        // 6 spring caps
        for (let s = 0; s < 6; s++) {
            const ang = (s / 6) * Math.PI * 2;
            const springCap = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.1, 12), this.materials.chrome);
            springCap.rotation.x = Math.PI / 2;
            springCap.position.set(Math.cos(ang) * 0.22, Math.sin(ang) * 0.22, 0.13);
            clutchGroup.add(springCap);
        }
        this.tagPart(clutchGroup, 'clutch', 'Dry Slipper Clutch Assembly', 'Exposed vented gold basket with 6 preload springs and anti-hopping Kevlar plate stack.', aid);
        parent.add(clutchGroup);
        this.registerComponent(isFocus, 'clutch', clutchGroup, new THREE.Vector3(0.32, -0.22, 1.45));
        if (isFocus) this.rotatables.push({ obj: clutchGroup, axis: 'z', factor: 0.9 });
        else this.fleetRotatables.push({ obj: clutchGroup, axis: 'z', factor: 0.9 });

        // Extruded Toothed Final Drive Sprocket (520 Pitch)
        const sprocketGroup = new THREE.Group();
        sprocketGroup.position.set(-0.68, -0.28, -0.84);
        const gear = this.createGear(0.44, 0.36, 16, 0.09, this.materials.steelMachined, 0.14);
        const nut = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.16, 6), this.materials.chrome);
        nut.rotation.x = Math.PI / 2;
        sprocketGroup.add(gear, nut);
        this.tagPart(sprocketGroup, 'sprocket', '520-Pitch Drive Sprocket', 'Hardened chromoly 16-tooth front sprocket transferring gearbox torque to rear wheel.', aid);
        parent.add(sprocketGroup);
        this.registerComponent(isFocus, 'sprocket', sprocketGroup, new THREE.Vector3(-0.68, -0.28, -1.45));
        if (isFocus) this.rotatables.push({ obj: sprocketGroup, axis: 'z', factor: 0.7 });
        else this.fleetRotatables.push({ obj: sprocketGroup, axis: 'z', factor: 0.7 });

        // Sweeping Titanium Exhaust Headers & Carbon Muffler
        const exhGroup = new THREE.Group();
        const header1 = this.createPipe([
            [1.15, -0.1, 0.25], [1.45, -0.68, 0.42], [0.6, -1.06, 0.56], [-0.95, -0.98, 0.68]
        ], 0.088, this.materials.inconelHeat, 28);
        const header2 = this.createPipe([
            [-0.65, 0.9, 0.32], [-1.08, 0.32, 0.56], [-0.92, -0.58, 0.66], [-0.95, -0.98, 0.68]
        ], 0.088, this.materials.inconelHeat, 28);
        const muffler = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.17, 1.05, 20), this.materials.carbon);
        muffler.rotation.z = Math.PI / 2 - 0.15;
        muffler.position.set(-1.42, -0.9, 0.72);
        const endTip = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.17, 0.2, 18), this.materials.titanium);
        endTip.rotation.z = Math.PI / 2 - 0.15;
        endTip.position.set(-1.98, -0.82, 0.72);
        exhGroup.add(header1, header2, muffler, endTip);
        this.tagPart(exhGroup, 'exhaust', 'Titanium Headers & Carbon Muffler', 'TIG-welded titanium twin exhaust pipes with carbon-fiber acoustic silencer.', aid);
        parent.add(exhGroup);
        this.registerComponent(isFocus, 'exhaust', exhGroup, new THREE.Vector3(-0.6, -0.3, 1.25));

        // Front Oil Cooler Radiator
        const cooler = new THREE.Group();
        cooler.position.set(1.75, -0.55, 0);
        cooler.rotation.z = 0.25;
        const cCore = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.72, 1.05), this.materials.radiator);
        const cFrame = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.76, 1.12), this.materials.aluminumDark);
        cFrame.position.x = -0.02;
        cooler.add(cFrame, cCore);
        this.tagPart(cooler, 'cooler', 'Oil Cooler Core', 'Aluminum stacked-plate oil cooler mounted beneath front cylinder.', aid);
        parent.add(cooler);
        this.registerComponent(isFocus, 'cooler', cooler, new THREE.Vector3(1.15, -0.1, 0));
    }

    // ========================================================================
    // 4. Industrial Multi-Stage RO Water Purifier Skid
    // ========================================================================
    buildWaterPurifier(parent, isFocus) {
        const aid = 'water_purifier_05';

        // Welded Stainless Tubular Skid Frame
        const frame = new THREE.Group();
        const beamMat = this.materials.aluminumDark;
        const W = 3.8, H = 2.5, D = 1.65;
        const postGeom = new THREE.BoxGeometry(0.1, H, 0.1);
        [[-W / 2, -D / 2], [W / 2, -D / 2], [-W / 2, D / 2], [W / 2, D / 2]].forEach(([x, z]) => {
            const p = new THREE.Mesh(postGeom, beamMat);
            p.position.set(x, -0.15, z);
            frame.add(p);
            const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.08, 12), this.materials.rubber);
            foot.position.set(x, -1.42, z);
            frame.add(foot);
        });
        // Horizontal rails & deck
        [-1.32, 1.06].forEach(y => {
            [-D / 2, D / 2].forEach(z => {
                const rail = new THREE.Mesh(new THREE.BoxGeometry(W + 0.1, 0.1, 0.1), beamMat);
                rail.position.set(0, y, z);
                frame.add(rail);
            });
            [-W / 2, W / 2].forEach(x => {
                const railZ = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, D), beamMat);
                railZ.position.set(x, y, 0);
                frame.add(railZ);
            });
        });
        const deck = new THREE.Mesh(new THREE.BoxGeometry(W, 0.06, D), this.materials.steelMachined);
        deck.position.y = -1.26;
        frame.add(deck);
        this.tagPart(frame, 'skid_frame', 'Stainless Tubular Skid Frame', 'Powder-coated heavy structural frame with anti-vibration leveling feet.', aid);
        parent.add(frame);

        // 3 Stacked 8" RO Membrane Pressure Vessels + Inner Membrane Element
        for (let i = 0; i < 3; i++) {
            const vy = 0.72 - i * 0.56;
            const vz = 0.34;
            const vGroup = new THREE.Group();
            vGroup.position.set(-0.22, vy, vz);
            const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 2.75, 24), this.materials.roVessel);
            shell.rotation.z = Math.PI / 2;
            vGroup.add(shell);
            // Clamps & end-caps
            [-1.38, 1.38].forEach(ex => {
                const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.245, 0.16, 20), this.materials.steelDark);
                cap.rotation.z = Math.PI / 2;
                cap.position.x = ex;
                vGroup.add(cap);
            });
            [-0.78, 0.78].forEach(sx => {
                const saddle = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.028, 10, 20), this.materials.steelDark);
                saddle.rotation.y = Math.PI / 2;
                saddle.position.x = sx;
                vGroup.add(saddle);
            });
            // Feed pipe connector elbow
            const port = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.18, 12), this.materials.brass);
            port.position.set(-1.3, 0.0, 0.2);
            port.rotation.x = Math.PI / 2;
            vGroup.add(port);

            this.tagPart(vGroup, `ro_vessel_${i}`, `RO Membrane Vessel #0${i + 1}`, '8-inch FRP pressure vessel rated 69 bar housing spiral-wound polyamide thin-film membrane.', aid);
            parent.add(vGroup);
            this.registerComponent(isFocus, `ro_vessel_${i}`, vGroup, new THREE.Vector3(-0.22, 0, 1.15 + i * 0.25));
            this.registerThermal(isFocus, shell, 28, 45, 60);

            // Inner membrane cartridge (slides out when exploded)
            if (isFocus) {
                const mem = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.165, 2.35, 18), this.materials.pipeBlue);
                mem.rotation.z = Math.PI / 2;
                mem.position.set(-0.22, vy, vz);
                this.tagPart(mem, `ro_membrane_${i}`, `RO Membrane Cartridge #0${i + 1}`, 'Spiral-wound desalination element rejecting 99.6% dissolved salts and TDS.', aid);
                parent.add(mem);
                this.registerComponent(isFocus, `ro_membrane_${i}`, mem, new THREE.Vector3(-2.15, 0, 1.15 + i * 0.25));
            }
        }

        // High-Pressure Feed & Permeate Manifolds + Analog Bourdon Gauges
        const manifold = new THREE.Group();
        const feedHeader = this.createPipe([
            [-1.55, -0.58, -0.3], [-1.55, 0.72, -0.3], [-1.55, 0.72, 0.34]
        ], 0.065, this.materials.steelMachined);
        const permHeader = this.createPipe([
            [1.16, 0.72, 0.34], [1.16, -0.4, 0.34], [1.16, -0.4, -0.3], [0.8, -0.4, -0.3]
        ], 0.055, this.materials.pipeBlue);
        const g1 = this.createAnalogGauge(0.2);
        g1.position.set(-1.55, 1.28, 0.4);
        const g2 = this.createAnalogGauge(0.2);
        g2.position.set(1.16, 1.15, 0.4);
        manifold.add(feedHeader, permHeader, g1, g2);
        this.tagPart(manifold, 'manifold', 'SS316 Manifold & Pressure Gauges', 'High-pressure feed and permeate piping with Bourdon gauges monitoring transmembrane ΔP.', aid);
        parent.add(manifold);

        // Triplex Ceramic Plunger Pump (65 Bar) + Drive Motor
        const pumpGroup = new THREE.Group();
        pumpGroup.position.set(-0.95, -0.82, -0.36);
        const pumpBody = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.62, 0.68), this.materials.aluminumDark);
        const brassHead = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.28, 0.64), this.materials.brass);
        brassHead.position.y = 0.44;
        pumpGroup.add(pumpBody, brassHead);
        for (let p = 0; p < 3; p++) {
            const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.34, 16), this.materials.ceramic);
            piston.position.set((p - 1) * 0.28, 0.62, 0);
            pumpGroup.add(piston);
            const recEntry = { obj: piston, baseY: 0.62, amp: 0.075, phase: p * 2.094, factor: 1.0 };
            if (isFocus) this.reciprocators.push(recEntry);
            else this.fleetReciprocators.push(recEntry);
        }
        // Coupled electric motor
        const pMotor = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.88, 22), this.materials.motorBlue);
        pMotor.rotation.z = Math.PI / 2;
        pMotor.position.set(-0.95, -0.05, 0);
        pumpGroup.add(pMotor);
        this.tagPart(pumpGroup, 'hp_pump', '65-Bar Triplex Plunger Pump', 'Positive-displacement ceramic plunger pump pressurizing feed water above osmotic pressure.', aid);
        parent.add(pumpGroup);
        this.registerComponent(isFocus, 'hp_pump', pumpGroup, new THREE.Vector3(-0.7, -0.5, -1.25));

        // Dual Translucent Pre-Treatment Filter Housings
        for (let f = 0; f < 2; f++) {
            const fg = new THREE.Group();
            fg.position.set(0.38 + f * 0.56, -0.58, -0.36);
            const outerGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 1.12, 20), this.materials.glassBlue);
            const innerCartridge = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.96, 16), this.materials.filterWhite);
            const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.225, 0.18, 20), this.materials.steelDark);
            cap.position.y = 0.58;
            fg.add(innerCartridge, outerGlass, cap);
            this.tagPart(fg, `filter_${f}`, f === 0 ? '5μm Sediment Pre-Filter' : 'Activated Carbon Block Filter', 'Pre-treatment stage removing suspended solids and free chlorine to protect RO membranes.', aid);
            parent.add(fg);
            this.registerComponent(isFocus, `filter_${f}`, fg, new THREE.Vector3(0.4 + f * 0.3, 0, -1.35));
        }

        // Wall-Mounted PLC Control Cabinet with LCD Screen & E-Stop
        const plc = new THREE.Group();
        plc.position.set(1.52, 0.08, -0.18);
        const cab = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.38, 0.44), this.materials.cabinetGray);
        const screen = new THREE.Mesh(
            new THREE.PlaneGeometry(0.5, 0.3),
            new THREE.MeshBasicMaterial({ map: this.textures.plcScreen })
        );
        screen.position.set(0, 0.28, 0.225);
        const estopBase = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.04, 16), this.materials.yellowSafety);
        estopBase.rotation.x = Math.PI / 2;
        estopBase.position.set(0.12, -0.22, 0.23);
        const estopCap = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.06, 16), this.materials.ledRed);
        estopCap.rotation.x = Math.PI / 2;
        estopCap.position.set(0.12, -0.22, 0.27);
        const runLed = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 10), this.materials.ledGreen);
        runLed.position.set(-0.14, -0.22, 0.23);
        const warnLed = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 10), this.materials.ledAmber);
        warnLed.position.set(-0.04, -0.22, 0.23);
        plc.add(cab, screen, estopBase, estopCap, runLed, warnLed);
        this.tagPart(plc, 'plc', 'PLC Automation Cabinet', 'Controls Clean-in-Place (CIP) cycles, VFD pump speed, TDS interlocks, and emergency stop.', aid);
        parent.add(plc);
        this.registerComponent(isFocus, 'plc', plc, new THREE.Vector3(1.15, 0, -0.2));
    }

    // ========================================================================
    // 5. Data Center 2U High-Density AI Compute Server Blade
    // ========================================================================
    buildServerRack(parent, isFocus) {
        const aid = 'server_rack_04';

        // Main 2U Steel Chassis + Rack Ears
        const chassis = new THREE.Group();
        const bottom = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.12, 2.5), this.materials.steelDark);
        bottom.position.y = -0.78;
        const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.72, 2.5), this.materials.aluminumDark);
        leftWall.position.set(-2.06, -0.4, 0);
        const rightWall = leftWall.clone(); rightWall.position.x = 2.06;
        const backWall = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.72, 0.08), this.materials.aluminumDark);
        backWall.position.set(0, -0.4, -1.21);
        chassis.add(bottom, leftWall, rightWall, backWall);

        // Front rack mounting ears with thumbscrews
        [-2.2, 2.2].forEach(ex => {
            const ear = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.72, 0.06), this.materials.steelMachined);
            ear.position.set(ex, -0.4, 1.24);
            chassis.add(ear);
            [-0.22, 0.22].forEach(ey => {
                const sc = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.06, 10), this.materials.chrome);
                sc.rotation.x = Math.PI / 2;
                sc.position.set(ex, -0.4 + ey, 1.28);
                chassis.add(sc);
            });
        });

        // 8 Hot-swap NVMe Drive Bays on front bezel
        for (let d = 0; d < 8; d++) {
            const dx = -1.68 + d * 0.48;
            const bay = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.52, 0.24), this.materials.castIron);
            bay.position.set(dx, -0.4, 1.15);
            const latch = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 0.04), this.materials.aluminum);
            latch.position.set(dx, -0.58, 1.28);
            const led = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.03), d % 3 === 0 ? this.materials.ledBlue : this.materials.ledGreen);
            led.position.set(dx + 0.14, -0.22, 1.28);
            chassis.add(bay, latch, led);
        }

        // Dual 1600W Redundant Hot-Plug PSUs on rear
        [-1.35, 1.35].forEach(px => {
            const psu = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.58, 0.8), this.materials.aluminum);
            psu.position.set(px, -0.4, -0.82);
            const handle = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.08), this.materials.hvOrange);
            handle.position.set(px, -0.4, -1.27);
            chassis.add(psu, handle);
        });

        this.tagPart(chassis, 'server_chassis', '2U Rackmount Chassis & NVMe Array', 'Steel 19-inch server chassis with 8 hot-swap NVMe bays and redundant 1600W PSUs.', aid);
        parent.add(chassis);
        this.registerComponent(isFocus, 'server_chassis', chassis, new THREE.Vector3(0, -0.65, 0));

        // Motherboard PCB & 16 Vertical DIMM RAM Sticks
        const moboGroup = new THREE.Group();
        const pcb = new THREE.Mesh(new THREE.BoxGeometry(3.85, 0.06, 1.85), this.materials.pcb);
        pcb.position.set(0, -0.68, -0.18);
        moboGroup.add(pcb);
        for (let r = 0; r < 16; r++) {
            const rx = -1.55 + (r < 8 ? r * 0.08 : 2.15 + (r - 8) * 0.08);
            const dimm = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.28, 0.82), this.materials.aluminumDark);
            dimm.position.set(rx, -0.52, -0.18);
            moboGroup.add(dimm);
        }
        this.tagPart(moboGroup, 'mobo', 'Dual-Socket System Board & DDR5', 'Multi-layer PCIe Gen5 PCB hosting dual host CPUs and 16 ECC memory DIMMs.', aid);
        parent.add(moboGroup);

        // 4 Finned Copper GPU Vapor-Chamber Heat Sinks with Heat-Pipes
        for (let g = 0; g < 4; g++) {
            const gx = -0.9 + (g % 2) * 1.1;
            const gz = g < 2 ? -0.52 : 0.22;
            const hs = new THREE.Group();
            hs.position.set(gx, -0.42, gz);
            const base = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.1, 0.62), this.materials.copper);
            hs.add(base);
            for (let f = 0; f < 11; f++) {
                const fin = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.36, 0.6), this.materials.copper);
                fin.position.set(-0.42 + f * 0.084, 0.2, 0);
                hs.add(fin);
            }
            const heatPipe = this.createPipe([[-0.38, 0.08, 0.15], [0, 0.22, 0.2], [0.38, 0.08, 0.15]], 0.024, this.materials.copper, 16);
            hs.add(heatPipe);
            this.tagPart(hs, `gpu_hs_${g}`, `GPU Vapor-Chamber Heatsink #${g + 1}`, 'Copper skived-fin heatsink cooling a 700W TDP AI accelerator die.', aid);
            parent.add(hs);
            this.registerComponent(isFocus, `gpu_hs_${g}`, hs, new THREE.Vector3((g % 2 === 0 ? -0.3 : 0.3), 1.05, gz * 0.8));
            this.registerThermal(isFocus, base, 58, 78, 92);
        }

        // 5 High-Static-Pressure Axial Fans in Shroud Bank
        const fanBank = new THREE.Group();
        fanBank.position.set(0, -0.4, 0.72);
        for (let i = 0; i < 5; i++) {
            const fx = -1.48 + i * 0.74;
            const shroud = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.56, 0.22), this.materials.rubber);
            shroud.position.x = fx;
            fanBank.add(shroud);
            const rotor = new THREE.Group();
            rotor.position.set(fx, 0, 0);
            const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.14, 14), this.materials.aluminum);
            hub.rotation.x = Math.PI / 2;
            rotor.add(hub);
            for (let b = 0; b < 7; b++) {
                const ang = (b / 7) * Math.PI * 2;
                const blade = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 0.03), this.materials.steelMachined);
                blade.position.set(Math.cos(ang) * 0.16, Math.sin(ang) * 0.16, 0);
                blade.rotation.z = ang;
                blade.rotation.x = 0.45;
                rotor.add(blade);
            }
            fanBank.add(rotor);
            if (isFocus) this.rotatables.push({ obj: rotor, axis: 'z', factor: 1.8 });
            else this.fleetRotatables.push({ obj: rotor, axis: 'z', factor: 1.8 });
        }
        this.tagPart(fanBank, 'server_fans', 'Counter-Rotating Fan Bank (5x)', 'PWM-controlled high-static-pressure axial blowers maintaining front-to-back cooling.', aid);
        parent.add(fanBank);
        this.registerComponent(isFocus, 'server_fans', fanBank, new THREE.Vector3(0, 0.45, 1.3));

        // Translucent Removable Top Cover (clearly shows internals and lifts up cleanly on explode)
        const lid = new THREE.Mesh(new THREE.BoxGeometry(4.14, 0.05, 2.44), this.materials.glassClear);
        lid.position.set(0, -0.02, 0);
        this.tagPart(lid, 'server_lid', 'Removable Top Service Cover', 'Quick-release polycarbonate inspection lid (shown translucent for internal visibility).', aid);
        parent.add(lid);
        this.registerComponent(isFocus, 'server_lid', lid, new THREE.Vector3(0, 1.85, 0));
    }

    // ========================================================================
    // 6. Hydraulic Centrifugal Booster Pump
    // ========================================================================
    buildPumpStation(parent, isFocus) {
        const aid = 'pump_station_02';

        // Heavy Common Steel Skid Baseplate
        const base = new THREE.Group();
        const slab = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.22, 2.1), this.materials.steelDark);
        slab.position.set(-0.2, -1.24, 0);
        base.add(slab);
        [[-2.2, -0.82], [1.8, -0.82], [-2.2, 0.82], [1.8, 0.82]].forEach(([x, z]) => {
            const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.1, 6), this.materials.chrome);
            bolt.position.set(x, -1.1, z);
            base.add(bolt);
        });
        this.tagPart(base, 'pump_base', 'Common Structural Baseplate', 'Grouted channel-steel baseplate keeping pump and motor shafts laser-aligned.', aid);
        parent.add(base);

        // TEFC Industrial Drive Motor (Left)
        const motorG = new THREE.Group();
        motorG.position.set(-1.35, -0.18, 0);
        const mBody = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.76, 1.55, 28), this.materials.motorBlue);
        mBody.rotation.z = Math.PI / 2;
        motorG.add(mBody);
        for (let i = 0; i < 16; i++) {
            const ang = (i / 16) * Math.PI * 2;
            const fin = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.12, 0.032), this.materials.motorBlue);
            fin.position.set(0, Math.cos(ang) * 0.81, Math.sin(ang) * 0.81);
            fin.rotation.x = ang;
            motorG.add(fin);
        }
        const jbox = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.34, 0.54), this.materials.motorBlue);
        jbox.position.set(0.2, 0.9, 0);
        const foot = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.34, 1.2), this.materials.motorBlue);
        foot.position.y = -0.82;
        motorG.add(jbox, foot);
        this.tagPart(motorG, 'pump_motor', '15 kW TEFC Drive Motor', 'Continuous-duty 1750 RPM induction motor driving the centrifugal pump shaft.', aid);
        parent.add(motorG);
        this.registerComponent(isFocus, 'pump_motor', motorG, new THREE.Vector3(-1.35, 0, 0));

        // Flexible Jaw Coupling & Safety Guard
        const coupGroup = new THREE.Group();
        coupGroup.position.set(-0.22, -0.18, 0);
        const hubL = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.18, 18), this.materials.steelDark);
        hubL.rotation.z = Math.PI / 2; hubL.position.x = -0.14;
        const spider = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.12, 12), this.materials.yellowSafety);
        spider.rotation.z = Math.PI / 2;
        const hubR = hubL.clone(); hubR.position.x = 0.14;
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.35, 16), this.materials.chrome);
        shaft.rotation.z = Math.PI / 2; shaft.position.x = 0.45;
        coupGroup.add(hubL, spider, hubR, shaft);
        this.tagPart(coupGroup, 'coupling', 'Elastomeric Jaw Coupling', 'Flexible shaft coupling with polyurethane spider damping torsional shock and misalignment.', aid);
        parent.add(coupGroup);
        if (isFocus) this.rotatables.push({ obj: coupGroup, axis: 'x', factor: 1.0 });
        else this.fleetRotatables.push({ obj: coupGroup, axis: 'x', factor: 1.0 });

        // Oil-Lubricated Bearing Frame
        const frameG = new THREE.Group();
        frameG.position.set(0.42, -0.18, 0);
        const bf = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.48, 0.72, 20), this.materials.pumpGreen);
        bf.rotation.z = Math.PI / 2;
        const bfFoot = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.78, 0.62), this.materials.pumpGreen);
        bfFoot.position.y = -0.62;
        const oilGlass = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 12), this.materials.goldAnodized);
        oilGlass.position.set(0, -0.18, 0.42);
        frameG.add(bf, bfFoot, oilGlass);
        this.tagPart(frameG, 'bearing_frame', 'Mechanical Seal & Bearing Housing', 'Oil-bath bearing bracket with SiC mechanical shaft seal preventing fluid leakage.', aid);
        parent.add(frameG);

        // Spiral Volute Casing + Bolted Suction & Discharge Flanges
        const voluteG = new THREE.Group();
        voluteG.position.set(1.22, -0.18, 0);
        const volute = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.32, 20, 32), this.materials.pumpGreen);
        volute.rotation.y = Math.PI / 2;
        const backPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.14, 28), this.materials.pumpGreen);
        backPlate.rotation.z = Math.PI / 2;
        backPlate.position.x = -0.26;
        // Vertical Discharge Nozzle & Bolted Flange
        const disNozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.92, 20), this.materials.pumpGreen);
        disNozzle.position.set(0, 1.05, 0.32);
        const disFlange = this.createFlange(0.42, 0.2, 0.1, 8, this.materials.steelMachined, 'y');
        disFlange.position.set(0, 1.5, 0.32);
        // Horizontal Suction Nozzle & Bolted Flange
        const sucNozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.65, 22), this.materials.pumpGreen);
        sucNozzle.rotation.z = Math.PI / 2;
        sucNozzle.position.set(0.55, 0, 0);
        const sucFlange = this.createFlange(0.52, 0.26, 0.1, 8, this.materials.steelMachined, 'x');
        sucFlange.position.set(0.88, 0, 0);
        // Discharge Pressure Gauge
        const pGauge = this.createAnalogGauge(0.2);
        pGauge.position.set(0.35, 1.15, 0.56);
        voluteG.add(volute, backPlate, disNozzle, disFlange, sucNozzle, sucFlange, pGauge);
        this.tagPart(voluteG, 'pump_volute', 'Cast Spiral Volute Casing', 'Heavy ductile-iron spiral casing converting fluid kinetic energy to static head pressure.', aid);
        parent.add(voluteG);
        this.registerComponent(isFocus, 'pump_volute', voluteG, new THREE.Vector3(1.55, 0, 0));
        this.registerThermal(isFocus, volute, 48, 68, 84);

        // Bronze Closed 6-Vane Radial Impeller (visible in Explode View!)
        const impGroup = new THREE.Group();
        impGroup.position.set(1.22, -0.18, 0);
        const shroud = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.08, 24), this.materials.brass);
        shroud.rotation.z = Math.PI / 2;
        shroud.position.x = -0.12;
        impGroup.add(shroud);
        for (let v = 0; v < 6; v++) {
            const ang = (v / 6) * Math.PI * 2;
            const vane = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.36, 0.055), this.materials.goldAnodized);
            vane.position.set(0, Math.cos(ang) * 0.34, Math.sin(ang) * 0.34);
            vane.rotation.x = ang + 0.55;
            impGroup.add(vane);
        }
        this.tagPart(impGroup, 'pump_impeller', '6-Vane Bronze Impeller', 'Dynamically balanced backward-curved centrifugal impeller generating smooth hydraulic head.', aid);
        parent.add(impGroup);
        this.registerComponent(isFocus, 'pump_impeller', impGroup, new THREE.Vector3(0.45, 0, 0.95));
        if (isFocus) this.rotatables.push({ obj: impGroup, axis: 'x', factor: 1.2 });
        else this.fleetRotatables.push({ obj: impGroup, axis: 'x', factor: 1.2 });
    }

    // ========================================================================
    // 7. 6-Axis Automotive Robotic Welder (Industrial Articulated)
    // ========================================================================
    buildRobotArm(parent, isFocus) {
        const aid = 'robot_arm_06';

        // Heavy Octagonal Bolted Floor Pedestal (Fixed)
        const baseGroup = new THREE.Group();
        const anchor = new THREE.Mesh(new THREE.CylinderGeometry(1.08, 1.16, 0.24, 8), this.materials.steelDark);
        anchor.position.y = -1.24;
        const baseDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.88, 0.62, 24), this.materials.castIron);
        baseDrum.position.y = -0.82;
        const anchorBolts = this.createBoltRing(0.96, 8, 0.055, 0.08, this.materials.chrome, 'y');
        anchorBolts.position.y = -1.1;
        baseGroup.add(anchor, baseDrum, anchorBolts);
        this.tagPart(baseGroup, 'robot_base', 'J1 Base Pedestal & Harmonic Drive', 'Floor-anchored octagonal cast steel base housing the J1 azimuth servo and reducer.', aid);
        parent.add(baseGroup);
        this.registerComponent(isFocus, 'robot_base', baseGroup, new THREE.Vector3(0, -0.4, 0));

        // J1 Rotating Waist Turret
        const j1Pivot = new THREE.Group();
        j1Pivot.position.set(0, -0.5, 0);
        const turret = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.65, 1.12), this.materials.robotOrange);
        turret.position.y = 0.3;
        const j1Servo = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.62, 18), this.materials.steelDark);
        j1Servo.position.set(-0.62, 0.28, 0);
        j1Servo.rotation.z = Math.PI / 2;
        const shoulderYoke = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 1.24, 20), this.materials.aluminumDark);
        shoulderYoke.rotation.x = Math.PI / 2;
        shoulderYoke.position.set(0.15, 0.52, 0);
        j1Pivot.add(turret, j1Servo, shoulderYoke);
        this.tagPart(j1Pivot, 'robot_turret', 'J1 Waist Turret Casting', 'Rotating aluminum yoke housing counterbalance mount and primary cabling loop.', aid);
        parent.add(j1Pivot);

        // J2 Lower Shoulder Arm + Counterbalance Cylinder
        const j2Pivot = new THREE.Group();
        j2Pivot.position.set(0.15, 0.52, 0);
        j2Pivot.rotation.z = 0.32;
        const lowerArm = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.78, 0.42), this.materials.robotOrange);
        lowerArm.position.y = 0.85;
        const counterbalance = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.9, 16), this.materials.aluminum);
        counterbalance.position.set(-0.42, 0.48, 0);
        const elbowDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.82, 20), this.materials.steelDark);
        elbowDrum.rotation.x = Math.PI / 2;
        elbowDrum.position.set(0, 1.74, 0);
        j2Pivot.add(lowerArm, counterbalance, elbowDrum);
        j1Pivot.add(j2Pivot);
        this.registerThermal(isFocus, lowerArm, 44, 65, 80);

        // J3 Upper Forearm Boom + Dress Pack Conduit
        const j3Pivot = new THREE.Group();
        j3Pivot.position.set(0, 1.74, 0);
        j3Pivot.rotation.z = -1.25;
        const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.34, 1.72, 0.34), this.materials.robotOrange);
        forearm.position.y = 0.82;
        const j3Motor = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.52, 16), this.materials.steelDark);
        j3Motor.rotation.z = Math.PI / 2;
        j3Motor.position.set(-0.18, 0.08, 0.34);
        const dressPack = this.createPipe([
            [-0.1, 0.1, 0.28], [0.22, 0.6, 0.32], [0.2, 1.25, 0.24], [0.06, 1.72, 0.1]
        ], 0.065, this.materials.rubber, 24);
        j3Pivot.add(forearm, j3Motor, dressPack);
        j2Pivot.add(j3Pivot);

        // J4/J5/J6 Wrist Gimbal & MIG/Laser Welding Torch
        const wrist = new THREE.Group();
        wrist.position.set(0, 1.72, 0);
        const wBlock = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 0.42, 16), this.materials.aluminumDark);
        wBlock.position.y = 0.18;
        const neck = this.createPipe([[0, 0.38, 0], [0.0, 0.62, 0], [0.22, 0.84, 0]], 0.048, this.materials.steelMachined, 16);
        const nozzle = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.26, 16), this.materials.copper);
        nozzle.position.set(0.34, 0.94, 0);
        nozzle.rotation.z = -Math.PI * 0.25;
        const tipGlow = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 10), this.materials.ledAmber);
        tipGlow.position.set(0.44, 1.04, 0);
        wrist.add(wBlock, neck, nozzle, tipGlow);
        this.tagPart(wrist, 'robot_tool', '6-Axis Wrist & MIG Torch', 'Hollow-shaft wrist gimbal fitted with water-cooled copper gas shield welding nozzle.', aid);
        j3Pivot.add(wrist);

        this.tagPart(j2Pivot, 'robot_shoulder', 'J2 Shoulder & Harmonic Drive', 'Main articulation link supporting dynamic welding payload with pneumatic counterbalance.', aid);
        this.tagPart(j3Pivot, 'robot_arm', 'J3 Forearm Boom & Dress Pack', 'Lightweight cast boom carrying flexible corrugated welding gas and wire-feed conduit.', aid);

        if (isFocus) {
            this.animatedJoints = { j1: j1Pivot, j2: j2Pivot, j3: j3Pivot, baseJ2: 0.32, baseJ3: -1.25 };
            this.registerComponent(isFocus, 'robot_turret', j1Pivot, new THREE.Vector3(0, 0.55, 0));
        }
    }

    // ========================================================================
    // 8. EV Dual-Housing PMSM Motor & 800V SiC Inverter
    // ========================================================================
    buildEvPowertrain(parent, isFocus) {
        const aid = 'ev_powertrain_03';

        // Subframe Rubber Isolation Cradle
        const cradle = new THREE.Group();
        const frame = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.16, 2.0), this.materials.steelDark);
        frame.position.y = -1.22;
        cradle.add(frame);
        [[-1.3, -0.78], [1.3, -0.78], [-1.3, 0.78], [1.3, 0.78]].forEach(([x, z]) => {
            const mount = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.24, 14), this.materials.rubber);
            mount.position.set(x, -1.04, z);
            cradle.add(mount);
        });
        parent.add(cradle);

        // Ribbed Cast-Aluminum PMSM Traction Motor Housing
        const motorGroup = new THREE.Group();
        motorGroup.position.set(-0.35, -0.15, 0);
        const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.86, 1.85, 32, 1, true), this.materials.aluminum);
        housing.rotation.z = Math.PI / 2;
        housing.material = this.materials.aluminum.clone();
        housing.material.side = THREE.DoubleSide;
        motorGroup.add(housing);
        // Circumferential cooling jacket ribs
        for (let r = -4; r <= 4; r++) {
            const rib = new THREE.Mesh(new THREE.TorusGeometry(0.89, 0.032, 10, 32), this.materials.aluminum);
            rib.rotation.y = Math.PI / 2;
            rib.position.x = r * 0.19;
            motorGroup.add(rib);
        }
        // Coolant inlet/outlet ports
        [-0.55, 0.55].forEach(px => {
            const port = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.22, 14), this.materials.brass);
            port.rotation.x = Math.PI / 2;
            port.position.set(px, 0.25, 0.94);
            motorGroup.add(port);
        });
        // Internal Hairpin Copper Stator
        for (let c = 0; c < 12; c++) {
            const ang = (c / 12) * Math.PI * 2;
            const pin = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.09, 0.09), this.materials.copper);
            pin.position.set(0, Math.cos(ang) * 0.72, Math.sin(ang) * 0.72);
            pin.rotation.x = ang;
            motorGroup.add(pin);
        }
        this.tagPart(motorGroup, 'ev_motor', 'Hairpin PMSM Traction Motor', 'Liquid-cooled permanent magnet synchronous motor delivering 350 Nm instant peak torque.', aid);
        parent.add(motorGroup);
        this.registerComponent(isFocus, 'ev_motor', motorGroup, new THREE.Vector3(-0.35, -0.5, -0.6));
        this.registerThermal(isFocus, housing, 55, 82, 105);

        // Dual Output Half-Shafts + CV Boots (Spinning!)
        const shaftGroup = new THREE.Group();
        shaftGroup.position.set(0.35, -0.15, 0);
        const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 4.35, 16), this.materials.chrome);
        axle.rotation.z = Math.PI / 2;
        shaftGroup.add(axle);
        [-1.78, 1.78].forEach(bx => {
            const boot = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.36, 14), this.materials.rubber);
            boot.rotation.z = bx > 0 ? -Math.PI / 2 : Math.PI / 2;
            boot.position.x = bx;
            shaftGroup.add(boot);
        });
        parent.add(shaftGroup);
        if (isFocus) this.rotatables.push({ obj: shaftGroup, axis: 'x', factor: 0.7 });
        else this.fleetRotatables.push({ obj: shaftGroup, axis: 'x', factor: 0.7 });

        // Integrated Helical Reduction Gearbox with REAL Meshing Extruded Gears
        const gearGroup = new THREE.Group();
        gearGroup.position.set(1.05, -0.15, 0);
        const gCase = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.84, 0.65, 24, 1, true), this.materials.aluminumDark);
        gCase.rotation.z = Math.PI / 2;
        gCase.material = this.materials.aluminumDark.clone();
        gCase.material.side = THREE.DoubleSide;
        const smallGearPivot = new THREE.Group();
        smallGearPivot.position.set(0, 0.28, 0);
        smallGearPivot.rotation.y = Math.PI / 2;
        const smallGear = this.createGear(0.32, 0.25, 12, 0.16, this.materials.steelMachined, 0.09);
        smallGearPivot.add(smallGear);

        const largeGearPivot = new THREE.Group();
        largeGearPivot.position.set(0, -0.22, 0);
        largeGearPivot.rotation.y = Math.PI / 2;
        const largeGear = this.createGear(0.56, 0.48, 22, 0.16, this.materials.brass, 0.12);
        largeGearPivot.add(largeGear);

        gearGroup.add(gCase, smallGearPivot, largeGearPivot);
        this.tagPart(gearGroup, 'ev_gearbox', 'Single-Speed Reduction Gearbox', 'Helical planetary reduction stage with integrated open differential and axle seals.', aid);
        parent.add(gearGroup);
        this.registerComponent(isFocus, 'ev_gearbox', gearGroup, new THREE.Vector3(1.55, 0, 0));
        if (isFocus) {
            this.rotatables.push({ obj: smallGear, axis: 'z', factor: 1.83 });
            this.rotatables.push({ obj: largeGear, axis: 'z', factor: -1.0 });
        } else {
            this.fleetRotatables.push({ obj: smallGear, axis: 'z', factor: 1.83 });
            this.fleetRotatables.push({ obj: largeGear, axis: 'z', factor: -1.0 });
        }

        // Top 800V SiC Inverter Base (PCB + 6 SiC Modules + 3 Film Capacitors + 3-Phase Busbars)
        const invGroup = new THREE.Group();
        invGroup.position.set(-0.35, 0.85, 0);
        const invTray = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.24, 1.38), this.materials.aluminumDark);
        const pcb = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.04, 1.2), this.materials.pcb);
        pcb.position.y = 0.13;
        invGroup.add(invTray, pcb);
        // 6 SiC MOSFET Power Bricks
        for (let m = 0; m < 6; m++) {
            const brick = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.3), this.materials.castIron);
            brick.position.set(-0.56 + (m % 3) * 0.56, 0.2, m < 3 ? -0.3 : 0.08);
            invGroup.add(brick);
        }
        // 3 DC-link film capacitors
        for (let c = 0; c < 3; c++) {
            const cap = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.16, 0.22), this.materials.motorBlue);
            cap.position.set(-0.56 + c * 0.56, 0.22, 0.42);
            invGroup.add(cap);
        }
        // Dual thick Orange HV DC Cables
        const hv1 = this.createPipe([[-0.96, 0.02, -0.22], [-1.32, 0.02, -0.22], [-1.42, -0.58, -0.25]], 0.055, this.materials.hvOrange);
        const hv2 = this.createPipe([[-0.96, 0.02, 0.22], [-1.32, 0.02, 0.22], [-1.42, -0.58, 0.25]], 0.055, this.materials.hvOrange);
        invGroup.add(hv1, hv2);
        this.tagPart(invGroup, 'ev_inverter', '800V SiC Power Inverter', 'Six Silicon Carbide MOSFET half-bridge modules switching DC pack power into 3-phase AC.', aid);
        parent.add(invGroup);
        this.registerComponent(isFocus, 'ev_inverter', invGroup, new THREE.Vector3(0, 0.85, 0));

        // Removable Bolt-Down Inverter Top Lid
        const invLid = new THREE.Group();
        invLid.position.set(-0.35, 1.18, 0);
        const lidPlate = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.08, 1.4), this.materials.aluminum);
        const lidLabel = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.02, 0.3), this.materials.hvOrange);
        lidLabel.position.y = 0.05;
        invLid.add(lidPlate, lidLabel);
        [[-0.86, -0.6], [0.86, -0.6], [-0.86, 0.6], [0.86, 0.6], [0, -0.6], [0, 0.6]].forEach(([bx, bz]) => {
            const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.06, 6), this.materials.chrome);
            bolt.position.set(bx, 0.06, bz);
            invLid.add(bolt);
        });
        this.tagPart(invLid, 'ev_inv_lid', 'Sealed EMI Inverter Cover', 'Machined IP67 lid with perimeter hex bolts shielding 800V switching stages.', aid);
        parent.add(invLid);
        this.registerComponent(isFocus, 'ev_inv_lid', invLid, new THREE.Vector3(0, 1.95, 0));
    }

    // ========================================================================
    // Controls, Telemetry Updates & Raycasting
    // ========================================================================
    toggleExplode() {
        this.isExploded = !this.isExploded;
        return this.isExploded;
    }

    toggleWireframe() {
        this.isWireframe = !this.isWireframe;
        if (this.singleModelGroup) this.applyWireframe(this.singleModelGroup, this.isWireframe);
        if (this.fleetShowroomGroup) this.applyWireframe(this.fleetShowroomGroup, this.isWireframe);
        return this.isWireframe;
    }

    applyWireframe(group, enabled) {
        group.traverse(child => {
            if (child.isMesh && child.material && child.material !== undefined) {
                if (Array.isArray(child.material)) {
                    child.material.forEach(m => { m.wireframe = enabled; });
                } else {
                    child.material.wireframe = enabled;
                }
            }
        });
    }

    toggleAutoRotate() {
        this.autoRotate = !this.autoRotate;
        if (this.controls) this.controls.autoRotate = this.autoRotate;
        return this.autoRotate;
    }

    togglePause() {
        this.isPaused = !this.isPaused;
        return this.isPaused;
    }

    resetView() {
        if (this.viewMode === 'fleet_all') {
            this.targetCamPos.set(0, 14.5, 22.5);
            this.targetControlsTarget.set(0, -0.3, 0);
        } else {
            const p = {
                f1_engine_v6: [6.0, 3.6, 6.4],
                motorbike_engine_07: [5.2, 3.0, 5.8],
                water_purifier_05: [6.6, 3.2, 7.2],
                server_rack_04: [5.4, 3.6, 5.8],
                robot_arm_06: [5.8, 3.6, 6.2],
                pump_station_02: [6.0, 3.2, 6.0],
                ev_powertrain_03: [5.6, 3.2, 6.0],
                motor_01: [5.6, 3.2, 6.0]
            }[this.currentAssetId] || [5.8, 3.4, 6.4];
            this.targetCamPos.set(p[0], p[1], p[2]);
            this.targetControlsTarget.set(0, -0.1, 0);
        }
        this.isTransitioningCamera = true;
    }

    updateTelemetry(snap, aiData) {
        if (!snap) return;
        this.liveTemperature = snap.temperature ?? 52.0;
        this.liveVibration = snap.vibration ?? 1.4;
        this.liveRpm = snap.rpm ?? 3000.0;
        this.liveLoadPct = snap.load_pct ?? 75.0;
        this.liveCoolingPct = snap.cooling_pct ?? 80.0;
        if (aiData && aiData.failure_prediction && aiData.failure_prediction.status) {
            this.liveStatus = aiData.failure_prediction.status;
        }

        // Subtle emissive thermal glow only when approaching/exceeding warning limits
        this.thermalTargets.forEach(({ mesh, warnTemp, critTemp }) => {
            if (!mesh.material || !mesh.material.emissive) return;
            const t = this.liveTemperature;
            if (t >= critTemp) {
                mesh.material.emissive.lerp(new THREE.Color(0xc62828), 0.12);
                mesh.material.emissiveIntensity = 0.55;
            } else if (t >= warnTemp) {
                mesh.material.emissive.lerp(new THREE.Color(0xd97706), 0.12);
                const frac = Math.min(1, (t - warnTemp) / Math.max(1, critTemp - warnTemp));
                mesh.material.emissiveIntensity = 0.15 + frac * 0.35;
            } else {
                mesh.material.emissive.lerp(new THREE.Color(0x000000), 0.1);
                mesh.material.emissiveIntensity = Math.max(0, mesh.material.emissiveIntensity * 0.9);
            }
        });
    }

    updateFleetTelemetry(assetsMap) {
        if (!assetsMap || !this.fleetShowroomGroup) return;
        Object.keys(this.fleetMachines).forEach(aid => {
            const entry = this.fleetMachines[aid];
            const data = assetsMap[aid];
            if (!entry || !data) return;
            const status = data.failure_prediction?.status || 'HEALTHY';
            const hex = status === 'CRITICAL' ? 0xc62828 : (status === 'WARNING' ? 0xd9822b : (aid === this.currentAssetId ? 0x1b56a8 : 0x1a7f37));
            entry.trimMat.color.setHex(hex);
        });
    }

    clearSelection() {
        if (this.selectedMesh && this.selectedSavedEmissive) {
            this.selectedMesh.material.emissive.copy(this.selectedSavedEmissive.color);
            this.selectedMesh.material.emissiveIntensity = this.selectedSavedEmissive.intensity;
        }
        this.selectedMesh = null;
        this.selectedSavedEmissive = null;
    }

    onPointerMove(event) {
        const searchGroup = this.viewMode === 'fleet_all' ? this.fleetShowroomGroup : this.singleModelGroup;
        if (!searchGroup) return;
        const rect = this.renderer.domElement.getBoundingClientRect();
        this.mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
        this.mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
        this.raycaster.setFromCamera(this.mouse, this.camera);
        const hits = this.raycaster.intersectObjects(searchGroup.children, true);
        this.renderer.domElement.style.cursor = hits.length > 0 ? 'pointer' : 'grab';
    }

    onPointerClick(event) {
        const rect = this.renderer.domElement.getBoundingClientRect();
        this.mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
        this.mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

        this.raycaster.setFromCamera(this.mouse, this.camera);
        const searchGroup = this.viewMode === 'fleet_all' ? this.fleetShowroomGroup : this.singleModelGroup;
        if (!searchGroup) return;

        const intersects = this.raycaster.intersectObjects(searchGroup.children, true);
        if (intersects.length === 0) return;

        let hit = intersects[0].object;

        if (this.viewMode === 'fleet_all') {
            let curr = hit;
            while (curr && !curr.userData.isFleetBay) curr = curr.parent;
            if (curr && curr.userData.assetId) {
                const btn = document.querySelector(`.fleet-btn[data-asset="${curr.userData.assetId}"]`);
                if (btn) btn.click();
            }
            return;
        }

        // Resolve logical parent assembly with userData.desc
        let partNode = hit;
        while (partNode.parent && partNode.parent !== searchGroup && !partNode.userData.desc) {
            partNode = partNode.parent;
        }
        this.inspectComponent(partNode, hit);
    }

    inspectComponent(partNode, hitMesh) {
        this.clearSelection();

        if (hitMesh && hitMesh.isMesh && hitMesh.material && hitMesh.material.emissive) {
            this.selectedMesh = hitMesh;
            this.selectedSavedEmissive = {
                color: hitMesh.material.emissive.clone(),
                intensity: hitMesh.material.emissiveIntensity || 0
            };
            // Clone once if shared before highlighting
            hitMesh.material = hitMesh.material.clone();
            hitMesh.material.emissive.setHex(0x1b56a8);
            hitMesh.material.emissiveIntensity = 0.28;
        }

        const name = partNode.name || hitMesh?.userData?.partName || 'Sub-Assembly';
        const desc = partNode.userData?.desc || 'Monitored mechanical or electrical component.';
        const id = partNode.userData?.id || '';

        const hudPartName = document.getElementById('hud-part-name');
        const hudPartDesc = document.getElementById('hud-part-desc');
        const hudPartTemp = document.getElementById('hud-part-temp');
        const hudPartHealth = document.getElementById('hud-part-health');

        if (hudPartName) hudPartName.innerText = name;
        if (hudPartDesc) hudPartDesc.innerText = desc;
        const offset = (id.includes('bearing') || id.includes('turbo') || id.includes('exhaust')) ? 6.5 : 0;
        if (hudPartTemp) hudPartTemp.innerText = `${(this.liveTemperature + offset).toFixed(1)} °C`;
        if (hudPartHealth) {
            const stressed = this.liveVibration > 4.5 || this.liveTemperature > 95.0;
            hudPartHealth.innerText = stressed ? 'Elevated Stress' : 'Normal';
            hudPartHealth.style.color = stressed ? '#a66300' : '#1a7f37';
        }
    }

    // ========================================================================
    // Animation Loop
    // ========================================================================
    animate() {
        requestAnimationFrame(this.animate);
        const dt = Math.min(0.05, this.clock.getDelta());
        if (!this.isPaused) {
            this.simTime += dt;
        }
        const t = this.simTime;

        // Smooth one-shot camera transitions that stop once arrived or user interacts
        if (this.isTransitioningCamera) {
            this.camera.position.lerp(this.targetCamPos, 0.08);
            if (this.controls) {
                this.controls.target.lerp(this.targetControlsTarget, 0.08);
            }
            if (this.camera.position.distanceTo(this.targetCamPos) < 0.08) {
                this.isTransitioningCamera = false;
            }
        }
        if (this.controls) this.controls.update();

        // Rotations driven by live RPM
        const baseSpeed = this.isPaused ? 0 : Math.min(0.28, Math.max(0.02, (this.liveRpm / 6000.0) * 0.14)) * (dt * 60);
        if (this.viewMode === 'focus') {
            this.rotatables.forEach(item => {
                if (item.obj && baseSpeed > 0) item.obj.rotation[item.axis] += baseSpeed * (item.factor || 1);
            });
            this.reciprocators.forEach(item => {
                if (item.obj && !this.isPaused) item.obj.position.y = item.baseY + Math.sin(t * 9.0 * (item.factor || 1) + item.phase) * item.amp;
            });
            if (this.animatedJoints && !this.isPaused && !this.motionCallbacks.some(fn => fn._handlesRobotArm)) {
                this.animatedJoints.j1.rotation.y = Math.sin(t * 0.55) * 0.48;
                this.animatedJoints.j2.rotation.z = this.animatedJoints.baseJ2 + Math.sin(t * 1.1) * 0.12;
                this.animatedJoints.j3.rotation.z = this.animatedJoints.baseJ3 + Math.cos(t * 1.1) * 0.16;
            }

            if (!this.isPaused) {
                this.motionCallbacks.forEach(fn => fn(t, dt, this));
            }

            // Realistic micro-vibration tied to live RMS
            if (this.singleModelGroup && !this.isPaused && this.liveVibration > 0.6) {
                const amp = Math.min(0.036, (this.liveVibration / 10.0) * 0.02);
                this.singleModelGroup.position.x = (Math.random() - 0.5) * amp;
                this.singleModelGroup.position.y = (Math.random() - 0.5) * amp;
            } else if (this.singleModelGroup && this.isPaused) {
                // Keep still when paused
            } else if (this.singleModelGroup) {
                this.singleModelGroup.position.set(0, 0, 0);
            }

            // Smooth Explode / Assemble interpolation
            const targetExp = this.isExploded ? 1.0 : 0.0;
            this.explodeProgress += (targetExp - this.explodeProgress) * 0.09;
            for (const k in this.components) {
                const c = this.components[k];
                if (c && c.mesh) {
                    const dest = c.origPos.clone().addScaledVector(c.explodeOffset, this.explodeProgress);
                    c.mesh.position.lerp(dest, 0.18);
                }
            }
        } else {
            const fleetStep = this.isPaused ? 0 : 0.075 * (dt * 60);
            this.fleetRotatables.forEach(item => {
                if (item.obj && fleetStep > 0) item.obj.rotation[item.axis] += fleetStep * (item.factor || 1);
            });
            this.fleetReciprocators.forEach(item => {
                if (item.obj && !this.isPaused) item.obj.position.y = item.baseY + Math.sin(t * 8.0 + item.phase) * item.amp;
            });
            if (!this.isPaused) {
                this.fleetMotionCallbacks.forEach(fn => fn(t, dt, this));
            }
        }

        this.renderer.render(this.scene, this.camera);
    }

    onWindowResize() {
        if (!this.container || !this.renderer || !this.camera) return;
        const w = this.container.clientWidth;
        const h = this.container.clientHeight;
        this.camera.aspect = w / h;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(w, h);
    }
}
