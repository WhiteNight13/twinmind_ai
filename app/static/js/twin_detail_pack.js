/**
 * TwinMind AI — Mechanical Detail & Live Kinematics Extension Pack
 *
 * Plugs into DigitalTwin3D.prototype to add realistic industrial sub-assemblies
 * and physics-driven moving animations across all 8 machines:
 *  - Closed-loop roller chain & belt drives with moving links/lugs
 *  - Animated slider-crank reciprocating pistons & con-rods
 *  - Live flowing fluid, coolant, airflow & exhaust pulse particle streams
 *  - Live-sweeping analog Bourdon pressure gauge needles
 *  - Full robotic MIG welding workcell with arc flash, sparks & cooling bead
 *  - Blinking NVMe/QSFP server activity LEDs & animated Andon stack lights
 *  - Cross-drilled spinning EV brake rotors, calipers & 3-phase power pulses
 */

(function () {
    if (typeof DigitalTwin3D === 'undefined') return;

    // ------------------------------------------------------------------------
    // Reusable Animation Helpers
    // ------------------------------------------------------------------------

    /** Creates an animated particle/pulse stream moving along a CatmullRomCurve3. */
    DigitalTwin3D.prototype.createFlowStream = function (points, count, radius, color, emissiveIntensity = 0.65, opacity = 0.9) {
        const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(p[0], p[1], p[2])));
        const geom = new THREE.SphereGeometry(radius, 8, 8);
        const mat = new THREE.MeshStandardMaterial({
            color,
            emissive: color,
            emissiveIntensity,
            roughness: 0.25,
            transparent: opacity < 1,
            opacity
        });
        const group = new THREE.Group();
        const items = [];
        for (let i = 0; i < count; i++) {
            const m = new THREE.Mesh(geom, mat);
            m.castShadow = false;
            m.receiveShadow = false;
            const u = i / count;
            curve.getPointAt(u, m.position);
            group.add(m);
            items.push({ mesh: m, offset: u });
        }
        return {
            group,
            update(phase) {
                for (let i = 0; i < items.length; i++) {
                    const u = ((items[i].offset + phase) % 1 + 1) % 1;
                    curve.getPointAt(u, items[i].mesh.position);
                }
            }
        };
    };

    /** Builds a real closed-loop stadium track (for drive belts & roller chains). */
    DigitalTwin3D.prototype.createStadiumLoop = function (x1, y1, r1, x2, y2, r2, z, linkCount, linkBuilder) {
        const pts = [];
        const samplesPerArc = 12;
        const dx = x2 - x1;
        const dy = y2 - y1;
        const baseAng = Math.atan2(dy, dx);
        const dist = Math.hypot(dx, dy);
        const alpha = Math.acos(Math.max(-0.98, Math.min(0.98, (r1 - r2) / Math.max(0.01, dist))));

        // Arc around pulley 2 (front/right)
        const start2 = baseAng - alpha;
        const end2 = baseAng + alpha;
        for (let i = 0; i <= samplesPerArc; i++) {
            const a = start2 + (i / samplesPerArc) * (end2 - start2);
            pts.push(new THREE.Vector3(x2 + Math.cos(a) * r2, y2 + Math.sin(a) * r2, z));
        }
        // Arc around pulley 1 (rear/left)
        const start1 = baseAng + alpha;
        const end1 = baseAng + Math.PI * 2 - alpha;
        for (let i = 0; i <= samplesPerArc; i++) {
            const a = start1 + (i / samplesPerArc) * (end1 - start1);
            pts.push(new THREE.Vector3(x1 + Math.cos(a) * r1, y1 + Math.sin(a) * r1, z));
        }

        const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal', 0.25);
        const group = new THREE.Group();
        const links = [];
        const pos = new THREE.Vector3();
        const tan = new THREE.Vector3();
        for (let i = 0; i < linkCount; i++) {
            const mesh = linkBuilder(i);
            const u = i / linkCount;
            curve.getPointAt(u, pos);
            curve.getTangentAt(u, tan);
            mesh.position.copy(pos);
            mesh.rotation.z = Math.atan2(tan.y, tan.x);
            group.add(mesh);
            links.push({ mesh, offset: u });
        }

        return {
            group,
            curve,
            update(phase) {
                for (let i = 0; i < links.length; i++) {
                    const u = ((links[i].offset + phase) % 1 + 1) % 1;
                    curve.getPointAt(u, pos);
                    curve.getTangentAt(u, tan);
                    links[i].mesh.position.copy(pos);
                    links[i].mesh.rotation.z = Math.atan2(tan.y, tan.x);
                }
            }
        };
    };

    /** Builds a clean riveted industrial spec nameplate using a canvas texture. */
    DigitalTwin3D.prototype.createSpecPlaque = function (title, line1, line2, width = 0.85, height = 0.34) {
        const c = document.createElement('canvas');
        c.width = 256; c.height = 104;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#1f2630';
        ctx.fillRect(0, 0, 256, 104);
        ctx.strokeStyle = '#d4af37';
        ctx.lineWidth = 4;
        ctx.strokeRect(4, 4, 248, 96);
        ctx.fillStyle = '#f8fafc';
        ctx.font = 'bold 20px monospace';
        ctx.fillText(title, 16, 32);
        ctx.fillStyle = '#d4af37';
        ctx.font = '15px monospace';
        ctx.fillText(line1, 16, 60);
        ctx.fillStyle = '#cbd5e1';
        ctx.font = '14px monospace';
        ctx.fillText(line2, 16, 84);
        const tex = new THREE.CanvasTexture(c);
        return new THREE.Mesh(
            new THREE.PlaneGeometry(width, height),
            new THREE.MeshBasicMaterial({ map: tex })
        );
    };

    /** Adds an animated red needle overlaid on an existing analog gauge. */
    DigitalTwin3D.prototype.createLiveGauge = function (radius = 0.22) {
        const g = this.createAnalogGauge(radius);
        // Remove the static drawn needle by covering the center dot slightly and overlaying a live pivot
        const pivot = new THREE.Group();
        pivot.position.set(0, 0, 0.046);
        const needle = new THREE.Mesh(
            new THREE.BoxGeometry(radius * 0.72, 0.014, 0.008),
            new THREE.MeshBasicMaterial({ color: 0xc62828 })
        );
        needle.position.x = radius * 0.3;
        const cap = new THREE.Mesh(
            new THREE.CylinderGeometry(0.022, 0.022, 0.016, 12),
            this.materials.steelDark
        );
        cap.rotation.x = Math.PI / 2;
        pivot.add(needle, cap);
        g.add(pivot);
        g.userData.needlePivot = pivot;
        return g;
    };

    // ------------------------------------------------------------------------
    // Dispatcher
    // ------------------------------------------------------------------------
    DigitalTwin3D.prototype.attachMachineDetails = function (assetId, parent, isFocus) {
        const targetList = isFocus ? this.motionCallbacks : this.fleetMotionCallbacks;
        switch (assetId) {
            case 'motor_01': this.enhanceMotor01(parent, isFocus, targetList); break;
            case 'f1_engine_v6': this.enhanceF1Engine(parent, isFocus, targetList); break;
            case 'motorbike_engine_07': this.enhanceMotorbike(parent, isFocus, targetList); break;
            case 'water_purifier_05': this.enhanceWaterPurifier(parent, isFocus, targetList); break;
            case 'server_rack_04': this.enhanceServerRack(parent, isFocus, targetList); break;
            case 'pump_station_02': this.enhancePumpStation(parent, isFocus, targetList); break;
            case 'robot_arm_06': this.enhanceRobotArm(parent, isFocus, targetList); break;
            case 'ev_powertrain_03': this.enhanceEvPowertrain(parent, isFocus, targetList); break;
        }
    };

    // ========================================================================
    // 1. CNC Induction Motor — Belt Drive, Epicyclic Bearing Cage, Airflow & Flux
    // ========================================================================
    DigitalTwin3D.prototype.enhanceMotor01 = function (parent, isFocus, motionList) {
        const aid = 'motor_01';

        // Riveted Spec Nameplate on Front Side of Housing
        const plaque = this.createSpecPlaque('TM-IND-15KW', '400V 3~  50Hz', '3000 RPM  IP55', 0.72, 0.29);
        plaque.position.set(0, 0.05, 1.258);
        parent.add(plaque);

        // Rear NDE Grease Nipple & Bearing Cap
        const ndeCap = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 0.14, 18), this.materials.aluminumDark);
        ndeCap.rotation.z = Math.PI / 2;
        ndeCap.position.set(-1.18, 0, 0);
        const zerk = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.04, 0.12, 8), this.materials.brass);
        zerk.position.set(1.42, 0.56, 0);
        parent.add(ndeCap, zerk);

        // Auxiliary Driven Spindle & Moving V-Belt Assembly on Drive End
        const beltGroup = new THREE.Group();
        const driveX = 2.02;
        const p1R = 0.28, p2R = 0.44;
        const p2Y = -0.62, p2Z = 1.05;

        const drivePulley = new THREE.Mesh(new THREE.CylinderGeometry(p1R, p1R, 0.2, 24), this.materials.aluminumDark);
        drivePulley.rotation.z = Math.PI / 2;
        drivePulley.position.set(driveX, 0, 0);

        const drivenPulley = new THREE.Group();
        drivenPulley.position.set(driveX, p2Y, p2Z);
        const p2Drum = new THREE.Mesh(new THREE.CylinderGeometry(p2R, p2R, 0.22, 28), this.materials.steelMachined);
        p2Drum.rotation.z = Math.PI / 2;
        const p2Spoke1 = new THREE.Mesh(new THREE.BoxGeometry(0.24, p2R * 1.65, 0.07), this.materials.aluminumDark);
        const p2Spoke2 = p2Spoke1.clone();
        p2Spoke2.rotation.x = Math.PI / 2;
        const p2Shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.85, 16), this.materials.chrome);
        p2Shaft.rotation.z = Math.PI / 2;
        drivenPulley.add(p2Drum, p2Spoke1, p2Spoke2, p2Shaft);

        // Pillow block bracket supporting driven shaft
        const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.68, 0.32), this.materials.castIron);
        pillow.position.set(driveX, -0.96, p2Z);
        const beltLoopBase = new THREE.Group();
        // Rotate stadium loop from XY into YZ plane around X axis
        const beltLoop = this.createStadiumLoop(0, 0, p1R + 0.02, p2Z, p2Y, p2R + 0.02, 0, 28, (i) => {
            return new THREE.Mesh(
                new THREE.BoxGeometry(0.14, 0.06, 0.16),
                i % 4 === 0 ? this.materials.aluminumDark : this.materials.rubber
            );
        });
        beltLoopBase.position.set(driveX, 0, 0);
        beltLoopBase.rotation.y = -Math.PI / 2;
        beltLoopBase.add(beltLoop.group);

        beltGroup.add(drivePulley, drivenPulley, pillow, beltLoopBase);
        this.tagPart(beltGroup, 'vbelt_drive', 'V-Belt Spindle Drive', 'Twin-groove pulley and reinforced rubber V-belt transferring torque to auxiliary spindle.', aid);
        parent.add(beltGroup);
        this.registerComponent(isFocus, 'vbelt_drive', beltGroup, new THREE.Vector3(2.2, 0, 0.6));

        // 3-Phase Rotating Stator Flux Ring Indicator (subtle visual cue on Explode)
        const fluxGroup = new THREE.Group();
        if (isFocus) {
            for (let i = 0; i < 6; i++) {
                const ang = (i / 6) * Math.PI * 2;
                const dot = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), this.materials.ledAmber);
                dot.position.set(0.84, Math.cos(ang) * 0.78, Math.sin(ang) * 0.78);
                fluxGroup.add(dot);
            }
            parent.add(fluxGroup);
            this.registerComponent(isFocus, 'flux_ring', fluxGroup, new THREE.Vector3(0, 0.25, -1.65));
        }

        // Cooling Airflow Streamlines along fins (Focus View)
        let airflowStreams = [];
        if (isFocus) {
            [-0.95, 0.95].forEach(zOff => {
                const s = this.createFlowStream(
                    [[-2.55, 0.15, zOff * 0.4], [-1.95, 0.2, zOff * 0.85], [-0.8, 0.25, zOff * 1.28], [0.8, 0.22, zOff * 1.28], [1.75, 0.18, zOff * 1.05]],
                    8, 0.032, 0x3b82f6, 0.45, 0.55
                );
                airflowStreams.push(s);
                parent.add(s.group);
            });
            const sTop = this.createFlowStream(
                [[-2.55, 0.5, 0], [-1.85, 0.85, 0], [-0.5, 1.32, 0], [1.0, 1.28, 0], [1.85, 0.9, 0]],
                7, 0.03, 0x60a5fa, 0.4, 0.48
            );
            airflowStreams.push(sTop);
            parent.add(sTop.group);
        }

        let beltPhase = 0;
        motionList.push((t, dt, twin) => {
            const rpmNorm = Math.max(0.15, twin.liveRpm / 3000.0);
            const dirSpeed = dt * 0.95 * rpmNorm;
            beltPhase += dirSpeed * (p1R / 1.2);
            beltLoop.update(beltPhase);
            drivePulley.rotation.x += dt * 4.5 * rpmNorm;
            drivenPulley.rotation.x += dt * 4.5 * rpmNorm * (p1R / p2R);
            fluxGroup.rotation.x += dt * 3.0 * rpmNorm;
            airflowStreams.forEach((st, idx) => st.update(t * (0.45 + twin.liveCoolingPct * 0.008) + idx * 0.2));
        });
    };

    // ========================================================================
    // 2. Formula 1 1.6L V6 Turbo Hybrid — Timing Gears, 6 Pistons, Exhaust Pulses & ERS
    // ========================================================================
    DigitalTwin3D.prototype.enhanceF1Engine = function (parent, isFocus, motionList) {
        const aid = 'f1_engine_v6';

        // Front Exposed Timing Gear Train (Crank + Twin Overhead Cam Gears)
        const timingGroup = new THREE.Group();
        timingGroup.position.set(1.24, 0.08, 0);
        const crankGearPivot = new THREE.Group();
        crankGearPivot.position.set(0, -0.34, 0);
        crankGearPivot.rotation.y = Math.PI / 2;
        const crankGear = this.createGear(0.24, 0.18, 12, 0.08, this.materials.steelMachined, 0.07);
        crankGearPivot.add(crankGear);

        const camGears = [];
        [-0.78, 0.78].forEach((cz, idx) => {
            const pivot = new THREE.Group();
            pivot.position.set(0.02, 0.48, cz);
            pivot.rotation.y = Math.PI / 2;
            const cg = this.createGear(0.32, 0.26, 18, 0.07, idx === 0 ? this.materials.goldAnodized : this.materials.racingRed, 0.09);
            pivot.add(cg);
            timingGroup.add(pivot);
            camGears.push(cg);

            // Idler pulley between crank and cam
            const idPivot = new THREE.Group();
            idPivot.position.set(0.02, 0.08, cz * 0.52);
            idPivot.rotation.y = Math.PI / 2;
            const idler = this.createGear(0.16, 0.12, 10, 0.07, this.materials.aluminumDark, 0.05);
            idPivot.add(idler);
            timingGroup.add(idPivot);
            camGears.push(idler);
        });
        timingGroup.add(crankGearPivot);
        this.tagPart(timingGroup, 'timing_train', 'Front Gear-Driven Timing Train', 'Precision spur-gear cascade replacing belts to handle 15,000 RPM valve accelerations.', aid);
        parent.add(timingGroup);
        this.registerComponent(isFocus, 'timing_train', timingGroup, new THREE.Vector3(1.15, 0.2, 0));

        // 6 Reciprocating Pistons + Connecting Rods (visible in open upper/explode bay!)
        const pistons = [];
        if (isFocus) {
            const pGroup = new THREE.Group();
            const offsets = [0, 2.094, 4.188, 1.047, 3.141, 5.235];
            for (let b = 0; b < 2; b++) {
                const side = b === 0 ? 1 : -1;
                for (let c = 0; c < 3; c++) {
                    const bankFrame = new THREE.Group();
                    bankFrame.position.set((c - 1) * 0.7, 0.08, side * 0.34);
                    bankFrame.rotation.x = side * 0.78;
                    const rod = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 0.06), this.materials.titanium);
                    const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.14, 16), this.materials.chrome);
                    piston.position.y = 0.22;
                    bankFrame.add(rod, piston);
                    pGroup.add(bankFrame);
                    pistons.push({ piston, rod, phase: offsets[b * 3 + c] });
                }
            }
            this.tagPart(pGroup, 'pistons', '6× Forged Titanium Pistons & Con-Rods', 'Short-skirt racing pistons stroking at 15,000 RPM (visible clearly in Explode View).', aid);
            parent.add(pGroup);
            this.registerComponent(isFocus, 'pistons', pGroup, new THREE.Vector3(0, 1.35, 0));
        }

        // Rear ERS Energy Store (Carbon Battery Pack) + Control Electronics on Stand
        const ersGroup = new THREE.Group();
        const esBox = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.36, 0.85), this.materials.carbon);
        esBox.position.set(1.05, -0.96, -0.82);
        const esBand = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.06, 0.87), this.materials.hvOrange);
        esBand.position.set(1.05, -0.9, -0.82);
        const plaque = this.createSpecPlaque('PU-1.6 V6T', '12,500 RPM ERS', '745 kW  1000 BHP', 0.9, 0.26);
        plaque.position.set(0, -0.96, 1.26);
        ersGroup.add(esBox, esBand, plaque);
        this.tagPart(ersGroup, 'ers_store', 'ERS Energy Store (Battery Pack)', 'Lithium-ion hybrid pack buffering 4 MJ/lap from MGU-K braking & MGU-H exhaust recovery.', aid);
        parent.add(ersGroup);

        // Twin Hot Exhaust Gas Pulse Streams through headers + Turbo Plume
        const exhPulses = [];
        if (isFocus) {
            [-1, 1].forEach(side => {
                const st = this.createFlowStream([
                    [0.68, 0.38, side * 1.05], [0.2, 0.18, side * 1.48],
                    [-0.65, -0.02, side * 1.38], [-1.32, 0.25, side * 0.82],
                    [-1.62, 0.52, side * 0.22]
                ], 6, 0.052, 0xf97316, 0.95, 0.88);
                exhPulses.push(st);
                parent.add(st.group);
            });
            // Exhaust tailpipe plume
            const plume = this.createFlowStream(
                [[-2.05, 0.56, 0], [-2.45, 0.58, 0], [-2.95, 0.65, 0], [-3.35, 0.78, 0]],
                5, 0.08, 0xfb923c, 0.85, 0.45
            );
            exhPulses.push(plume);
            parent.add(plume.group);

            // HV ERS energy pulses traveling along orange cable from MGU-K to Energy Store
            const ersPulse = this.createFlowStream(
                [[0.95, -0.32, -1.16], [1.22, -0.1, -1.15], [1.18, 0.52, -0.65]],
                4, 0.055, 0xfacc15, 1.0, 0.9
            );
            exhPulses.push(ersPulse);
            parent.add(ersPulse.group);

            // Warm radiator exit airflow
            const radAir = this.createFlowStream(
                [[-0.4, -0.22, 1.85], [0.0, -0.18, 2.25], [0.4, -0.1, 2.7]],
                5, 0.036, 0xfca5a5, 0.5, 0.42
            );
            exhPulses.push(radAir);
            parent.add(radAir.group);
        }

        // Twin Wastegate Actuator Cans
        [-0.36, 0.36].forEach(wz => {
            const wg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.24, 14), this.materials.goldAnodized);
            wg.position.set(-1.55, 0.98, wz);
            parent.add(wg);
        });

        motionList.push((t, dt, twin) => {
            const rpmNorm = Math.max(0.2, twin.liveRpm / 12500.0);
            crankGear.rotation.z += dt * 7.5 * rpmNorm;
            camGears.forEach((g, idx) => {
                g.rotation.z += (idx % 2 === 0 ? -0.5 : 0.9) * dt * 7.5 * rpmNorm;
            });
            pistons.forEach(p => {
                const stroke = Math.sin(t * 16.0 * rpmNorm + p.phase) * 0.14;
                p.piston.position.y = 0.22 + stroke;
                p.rod.position.y = stroke * 0.5;
                p.rod.rotation.z = Math.cos(t * 16.0 * rpmNorm + p.phase) * 0.16;
            });
            exhPulses.forEach((st, idx) => st.update(t * (1.2 + idx * 0.15) * rpmNorm));
        });
    };

    // ========================================================================
    // 3. Superbike 1000cc V-Twin — Moving 520 Chain Drive, Rear Sprocket, Cam Gears & Throttle
    // ========================================================================
    DigitalTwin3D.prototype.enhanceMotorbike = function (parent, isFocus, motionList) {
        const aid = 'motorbike_engine_07';

        // Rear Dummy Axle Stub + 38-Tooth Rear Sprocket on Paddock Frame
        const rearX = -2.28, rearY = -0.22, chainZ = -0.84;
        const frontX = -0.68, frontY = -0.28;
        const rearMount = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.92, 0.16), this.materials.steelDark);
        rearMount.position.set(rearX, -0.76, chainZ + 0.14);
        const swingarm = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.14, 0.1), this.materials.aluminum);
        swingarm.position.set((rearX + frontX) * 0.5, -0.25, chainZ + 0.14);
        parent.add(rearMount, swingarm);

        const rearSprocketPivot = new THREE.Group();
        rearSprocketPivot.position.set(rearX, rearY, chainZ);
        const rearSprocket = this.createGear(0.68, 0.59, 32, 0.08, this.materials.goldAnodized, 0.22);
        const rearHub = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.18, 16), this.materials.steelDark);
        rearHub.rotation.x = Math.PI / 2;
        rearSprocketPivot.add(rearSprocket, rearHub);
        this.tagPart(rearSprocketPivot, 'rear_sprocket', '38T Rear Driven Sprocket', 'CNC-anodized 7075 aluminum rear sprocket connected via O-ring 520 racing chain.', aid);
        parent.add(rearSprocketPivot);

        // Moving Closed-Loop 520-Pitch Roller Drive Chain (34 links!)
        const chainLoop = this.createStadiumLoop(rearX, rearY, 0.65, frontX, frontY, 0.41, chainZ, 34, (i) => {
            const link = new THREE.Group();
            const plate = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.068, 0.11), i % 2 === 0 ? this.materials.goldAnodized : this.materials.steelDark);
            const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.135, 8), this.materials.chrome);
            pin.rotation.x = Math.PI / 2;
            link.add(plate, pin);
            return link;
        });
        this.tagPart(chainLoop.group, 'drive_chain', '520 Racing Roller Chain', 'High-tensile O-ring chain driving the rear sprocket in sync with gearbox output.', aid);
        parent.add(chainLoop.group);

        // Spinning Cam Gears visible through inspection caps on BOTH Desmo Heads
        const camWheels = [];
        [{ pos: [1.35, 0.42, 0.52], rot: -1.12 }, { pos: [-0.36, 1.32, 0.52], rot: 0.32 }].forEach((cfg, i) => {
            const gPivot = new THREE.Group();
            gPivot.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
            gPivot.rotation.z = cfg.rot;
            const glassCap = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.04, 18), this.materials.glassClear);
            glassCap.rotation.x = Math.PI / 2;
            glassCap.position.z = 0.06;
            const camGear = this.createGear(0.2, 0.15, 14, 0.06, this.materials.brass, 0.05);
            gPivot.add(camGear, glassCap);
            parent.add(gPivot);
            camWheels.push(camGear);
        });

        // Electric Oil-Cooler Fan spinning in front of radiator
        const coolerFan = new THREE.Group();
        coolerFan.position.set(1.86, -0.52, 0);
        coolerFan.rotation.z = 0.25;
        const cHub = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 12), this.materials.steelDark);
        cHub.rotation.z = Math.PI / 2;
        coolerFan.add(cHub);
        for (let b = 0; b < 6; b++) {
            const a = (b / 6) * Math.PI * 2;
            const bl = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.28, 0.08), this.materials.aluminum);
            bl.position.set(0.02, Math.cos(a) * 0.22, Math.sin(a) * 0.22);
            bl.rotation.x = a;
            coolerFan.add(bl);
        }
        parent.add(coolerFan);

        // Animated exhaust puffs from carbon muffler tip
        let exhStream = null;
        if (isFocus) {
            exhStream = this.createFlowStream(
                [[-2.08, -0.8, 0.72], [-2.55, -0.74, 0.74], [-3.1, -0.62, 0.78], [-3.55, -0.46, 0.8]],
                6, 0.075, 0x94a3b8, 0.15, 0.4
            );
            parent.add(exhStream.group);
        }

        // Spec plate on front frame rail
        const plaque = this.createSpecPlaque('SBK-1000RR', '90° L-TWIN DESMO', '10,500 RPM  215 BHP', 0.86, 0.26);
        plaque.position.set(0, -1.04, 1.05);
        parent.add(plaque);

        let chainPhase = 0;
        motionList.push((t, dt, twin) => {
            const rpmNorm = Math.max(0.18, twin.liveRpm / 10500.0);
            chainPhase -= dt * 0.55 * rpmNorm;
            chainLoop.update(chainPhase);
            rearSprocket.rotation.z += dt * 3.1 * rpmNorm;
            camWheels.forEach(w => { w.rotation.z += dt * 5.0 * rpmNorm; });
            coolerFan.rotation.x += dt * 9.0 * rpmNorm;
            if (exhStream) exhStream.update(t * 1.45 * rpmNorm);
        });
    };

    // ========================================================================
    // 4. Industrial RO Water Purifier — Complete Water Flow, UV Lamp, Andon Tower & Live Gauges
    // ========================================================================
    DigitalTwin3D.prototype.enhanceWaterPurifier = function (parent, isFocus, motionList) {
        const aid = 'water_purifier_05';

        // UV Sterilizer Stainless Cylinder with Glowing Violet Quartz End-Caps
        const uvGroup = new THREE.Group();
        uvGroup.position.set(0.32, 0.96, -0.36);
        const uvTube = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 1.45, 20), this.materials.chrome);
        uvTube.rotation.z = Math.PI / 2;
        const uvGlowMat = new THREE.MeshStandardMaterial({ color: 0x6366f1, emissive: 0x818cf8, emissiveIntensity: 1.0, roughness: 0.2 });
        const uvEndL = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.12, 16), uvGlowMat);
        uvEndL.rotation.z = Math.PI / 2; uvEndL.position.x = -0.76;
        const uvEndR = uvEndL.clone(); uvEndR.position.x = 0.76;
        uvGroup.add(uvTube, uvEndL, uvEndR);
        this.tagPart(uvGroup, 'uv_sterilizer', 'UV-C Disinfection Chamber', '254 nm germicidal quartz-sleeve sterilizer polishing RO permeate before storage.', aid);
        parent.add(uvGroup);
        this.registerComponent(isFocus, 'uv_sterilizer', uvGroup, new THREE.Vector3(0.3, 1.05, -0.75));

        // 3-Stack Industrial Andon Beacon Tower on top of PLC Cabinet
        const tower = new THREE.Group();
        tower.position.set(1.52, 1.08, -0.18);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.48, 12), this.materials.chrome);
        pole.position.y = -0.16;
        const gMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, emissive: 0x22c55e, emissiveIntensity: 0.9 });
        const aMat = new THREE.MeshStandardMaterial({ color: 0xd97706, emissive: 0xf59e0b, emissiveIntensity: 0.1 });
        const rMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, emissive: 0xef4444, emissiveIntensity: 0.1 });
        const gLamp = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.13, 16), gMat); gLamp.position.y = 0.12;
        const aLamp = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.13, 16), aMat); aLamp.position.y = 0.27;
        const rLamp = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.13, 16), rMat); rLamp.position.y = 0.42;
        tower.add(pole, gLamp, aLamp, rLamp);
        parent.add(tower);

        // Spinning Triplex Pump Flywheel
        const flywheel = new THREE.Group();
        flywheel.position.set(-1.35, -0.82, -0.36);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.045, 10, 24), this.materials.steelMachined);
        rim.rotation.y = Math.PI / 2;
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.52, 0.06), this.materials.steelDark);
        flywheel.add(rim, spoke);
        parent.add(flywheel);

        // Live Analog Pressure Gauges with Moving Needles (placed right beside existing manifold)
        const liveGauge1 = this.createLiveGauge(0.18);
        liveGauge1.position.set(-1.55, 1.28, 0.44);
        const liveGauge2 = this.createLiveGauge(0.18);
        liveGauge2.position.set(1.16, 1.15, 0.44);
        parent.add(liveGauge1, liveGauge2);

        // Antiscalant Chemical Dosing Tank (Translucent with liquid column)
        const tank = new THREE.Group();
        tank.position.set(1.52, -0.94, 0.52);
        const tankShell = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.62, 18), this.materials.glassClear);
        const tankLiquid = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.42, 18), this.materials.glassBlue);
        tankLiquid.position.y = -0.06;
        const tankCap = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.06, 18), this.materials.motorBlue);
        tankCap.position.y = 0.31;
        tank.add(tankLiquid, tankShell, tankCap);
        parent.add(tank);

        // Animated Water Flow Particle Network
        const streams = [];
        if (isFocus) {
            // Raw feed -> filters -> triplex pump -> manifold -> RO vessels -> permeate out
            streams.push(this.createFlowStream([
                [0.94, -0.1, -0.36], [0.38, -0.1, -0.36], [-0.45, -0.68, -0.36],
                [-1.55, -0.58, -0.3], [-1.55, 0.72, -0.3], [-1.55, 0.72, 0.34]
            ], 12, 0.036, 0x38bdf8, 0.7, 0.88));
            // Permeate water inside the 3 RO vessels
            for (let i = 0; i < 3; i++) {
                const vy = 0.72 - i * 0.56;
                streams.push(this.createFlowStream([
                    [-1.5, vy, 0.58], [-0.2, vy, 0.58], [1.14, vy, 0.58]
                ], 6, 0.032, 0x0ea5e9, 0.75, 0.9));
            }
            // Reject brine amber stream going downward
            streams.push(this.createFlowStream([
                [1.16, 0.72, 0.34], [1.16, -0.4, 0.34], [1.16, -1.05, 0.34], [1.16, -1.18, -0.35]
            ], 7, 0.03, 0xd97706, 0.6, 0.85));
            streams.forEach(s => parent.add(s.group));
        }

        motionList.push((t, dt, twin) => {
            const rpmNorm = Math.max(0.2, twin.liveRpm / 1450.0);
            flywheel.rotation.x += dt * 4.5 * rpmNorm;
            uvGlowMat.emissiveIntensity = 0.78 + Math.sin(t * 4.0) * 0.22;

            // Analog gauge needles react to RPM/load pressure
            const targetAng1 = -2.2 + Math.min(2.7, rpmNorm * 1.4 + Math.sin(t * 7.5) * 0.06);
            const targetAng2 = -2.2 + Math.min(2.3, rpmNorm * 1.05 + Math.cos(t * 6.2) * 0.05);
            liveGauge1.userData.needlePivot.rotation.z = -targetAng1;
            liveGauge2.userData.needlePivot.rotation.z = -targetAng2;

            // Liquid subtle slosh
            tankLiquid.position.y = -0.06 + Math.sin(t * 2.2) * 0.025;

            // Andon stack light matches asset health
            const st = twin.liveStatus || 'HEALTHY';
            gMat.emissiveIntensity = st === 'HEALTHY' ? 1.0 : 0.05;
            aMat.emissiveIntensity = st === 'WARNING' ? (0.4 + Math.abs(Math.sin(t * 5.0)) * 0.8) : 0.05;
            rMat.emissiveIntensity = st === 'CRITICAL' ? (0.5 + Math.abs(Math.sin(t * 9.0)) * 1.0) : 0.05;

            streams.forEach((s, idx) => s.update(t * (0.48 + idx * 0.04) * rpmNorm));
        });
    };

    // ========================================================================
    // 5. Data Center AI Server Blade — Blinking NVMe LEDs, Thermal Airflow & Liquid Loop
    // ========================================================================
    DigitalTwin3D.prototype.enhanceServerRack = function (parent, isFocus, motionList) {
        const aid = 'server_rack_04';

        // Independent Blinking Activity LEDs on Front NVMe Bays
        const leds = [];
        for (let d = 0; d < 8; d++) {
            const dx = -1.68 + d * 0.48;
            const m = new THREE.MeshStandardMaterial({
                color: 0x22c55e,
                emissive: d % 2 === 0 ? 0x22c55e : 0x3b82f6,
                emissiveIntensity: 0.9
            });
            const led = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 0.035), m);
            led.position.set(dx - 0.14, -0.22, 1.285);
            parent.add(led);
            leds.push({ mat: m, freq: 3.5 + (d * 1.73), phase: d * 1.31 });
        }

        // Rear Liquid-Cooling Quick-Disconnect Manifold & Braided Tubing
        const lcGroup = new THREE.Group();
        const pipeSupply = this.createPipe([[-0.9, -0.18, 0.22], [-0.9, -0.18, -0.52], [-0.9, -0.24, -1.05]], 0.032, this.materials.pipeBlue);
        const pipeReturn = this.createPipe([[0.2, -0.18, 0.22], [0.2, -0.18, -0.52], [0.2, -0.24, -1.05]], 0.032, this.materials.racingRed);
        lcGroup.add(pipeSupply, pipeReturn);
        this.tagPart(lcGroup, 'lc_loop', 'Direct-to-Chip Liquid Cooling', 'Braided glycol loop routing GPU vapor-chamber heat directly to rack CDU manifold.', aid);
        parent.add(lcGroup);

        // Animated Front-to-Back Airflow Streamlines (Cool Blue Intake -> Warm Amber Exhaust)
        const streams = [];
        if (isFocus) {
            [-1.1, 0, 1.1].forEach(xOff => {
                streams.push(this.createFlowStream(
                    [[xOff, -0.38, 1.85], [xOff, -0.38, 1.15], [xOff, -0.32, 0.55]],
                    5, 0.032, 0x38bdf8, 0.65, 0.6
                ));
                streams.push(this.createFlowStream(
                    [[xOff, -0.34, -0.65], [xOff, -0.32, -1.35], [xOff, -0.26, -1.95]],
                    5, 0.038, 0xf59e0b, 0.65, 0.52
                ));
            });
            // Liquid coolant pulses inside supply loop
            streams.push(this.createFlowStream(
                [[-0.9, -0.16, 0.24], [-0.9, -0.16, -0.52], [-0.9, -0.22, -1.05]],
                5, 0.044, 0x67e8f9, 0.9, 0.9
            ));
            streams.forEach(s => parent.add(s.group));
        }

        motionList.push((t, dt, twin) => {
            const rpmNorm = Math.max(0.25, twin.liveRpm / 8500.0);
            leds.forEach(l => {
                const wave = Math.sin(t * l.freq * 2.2 + l.phase) * Math.cos(t * (l.freq * 0.7));
                l.mat.emissiveIntensity = wave > 0.1 ? 1.35 : 0.12;
            });
            streams.forEach((s, idx) => s.update(t * (0.7 + idx * 0.05) * rpmNorm));
        });
    };

    // ========================================================================
    // 6. Hydraulic Centrifugal Booster Pump — Sight-Glass Piping Loop, Swirling Water & Live Gauge
    // ========================================================================
    DigitalTwin3D.prototype.enhancePumpStation = function (parent, isFocus, motionList) {
        const aid = 'pump_station_02';

        // Translucent Acrylic Suction Sight-Glass Spool & Discharge Riser
        const pipeLoop = new THREE.Group();
        const sucGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.95, 22), this.materials.glassBlue);
        sucGlass.rotation.z = Math.PI / 2;
        sucGlass.position.set(2.58, -0.18, 0);
        const endFlange = this.createFlange(0.46, 0.22, 0.09, 8, this.materials.steelMachined, 'x');
        endFlange.position.set(3.06, -0.18, 0);

        const disRiser = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.65, 20), this.materials.pipeBlue);
        disRiser.position.set(1.22, 1.68, 0.32);

        // Red Cast Handwheel Gate Valve on Discharge Line
        const valveWheel = new THREE.Group();
        valveWheel.position.set(1.62, 1.72, 0.32);
        const vStem = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.42, 10), this.materials.brass);
        vStem.rotation.z = Math.PI / 2;
        vStem.position.x = -0.2;
        const vRim = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.032, 10, 20), this.materials.racingRed);
        vRim.rotation.y = Math.PI / 2;
        const vSpoke = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.42, 0.04), this.materials.racingRed);
        const vSpoke2 = vSpoke.clone(); vSpoke2.rotation.x = Math.PI / 2;
        valveWheel.add(vStem, vRim, vSpoke, vSpoke2);

        pipeLoop.add(sucGlass, endFlange, disRiser, valveWheel);
        this.tagPart(pipeLoop, 'pump_piping', 'Sight-Glass Suction & Gate Valve', 'Transparent test spool verifying cavitation-free laminar inflow and discharge throttling.', aid);
        parent.add(pipeLoop);
        this.registerComponent(isFocus, 'pump_piping', pipeLoop, new THREE.Vector3(1.85, 0.25, 0));

        // Rear TEFC Motor Cooling Fan (spinning visibly at rear of motor)
        const rearFan = new THREE.Group();
        rearFan.position.set(-2.18, -0.18, 0);
        for (let i = 0; i < 6; i++) {
            const a = (i / 6) * Math.PI * 2;
            const bl = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.46, 0.14), this.materials.steelMachined);
            bl.position.set(0, Math.cos(a) * 0.34, Math.sin(a) * 0.34);
            bl.rotation.x = a;
            rearFan.add(bl);
        }
        parent.add(rearFan);

        // Live Analog Pressure Gauge on Discharge
        const liveGauge = this.createLiveGauge(0.2);
        liveGauge.position.set(1.57, 0.97, 0.6);
        parent.add(liveGauge);

        // Spec Plaque on Baseplate
        const plaque = this.createSpecPlaque('PMP-CENT-15', '1750 RPM · 15 kW', 'HEAD 42m · 85 m³/h', 0.92, 0.26);
        plaque.position.set(-0.2, -0.96, 1.07);
        parent.add(plaque);

        // Animated Swirling Water & Micro-Bubble Flow Streams
        const streams = [];
        if (isFocus) {
            streams.push(this.createFlowStream([
                [3.2, -0.18, 0.08], [2.4, -0.12, -0.06], [1.65, -0.22, 0.06],
                [1.22, 0.38, 0.3], [1.22, 1.38, 0.32], [1.22, 2.08, 0.32]
            ], 12, 0.042, 0x38bdf8, 0.72, 0.85));
            streams.push(this.createFlowStream([
                [3.2, -0.22, -0.08], [2.5, -0.24, 0.08], [1.75, -0.14, -0.08],
                [1.22, 0.55, 0.26], [1.22, 1.98, 0.34]
            ], 10, 0.028, 0xe0f2fe, 0.8, 0.85));
            streams.forEach(s => parent.add(s.group));
        }

        motionList.push((t, dt, twin) => {
            const rpmNorm = Math.max(0.2, twin.liveRpm / 1750.0);
            rearFan.rotation.x += dt * 7.0 * rpmNorm;
            liveGauge.userData.needlePivot.rotation.z = -(-2.2 + Math.min(2.6, rpmNorm * 1.35 + Math.sin(t * 8.5) * 0.06));
            streams.forEach((s, idx) => s.update(t * (0.72 + idx * 0.14) * rpmNorm));
        });
    };

    // ========================================================================
    // 7. 6-Axis Robotic Welder — Welding Workcell, Arc Flash, Sparks & Cooling Bead
    // ========================================================================
    DigitalTwin3D.prototype.enhanceRobotArm = function (parent, isFocus, motionList) {
        const aid = 'robot_arm_06';

        // Heavy Steel Welding Table + Clamped Automotive Sheet-Metal Workpiece
        const cell = new THREE.Group();
        const tableTop = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.12, 2.35), this.materials.castIron);
        tableTop.position.set(2.45, -0.08, 0);
        cell.add(tableTop);
        [[1.75, -0.95], [3.15, -0.95], [1.75, 0.95], [3.15, 0.95]].forEach(([lx, lz]) => {
            const leg = new THREE.Mesh(new THREE.BoxGeometry(0.11, 1.24, 0.11), this.materials.steelDark);
            leg.position.set(lx, -0.74, lz);
            cell.add(leg);
        });
        // Two clamped steel plates forming weld seam along Z axis
        const pL = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.08, 1.6), this.materials.aluminum);
        pL.position.set(2.14, 0.02, 0);
        const pR = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.08, 1.6), this.materials.aluminum);
        pR.position.set(2.74, 0.02, 0);
        cell.add(pL, pR);
        // Red toggle clamps
        [-0.65, 0.65].forEach(cz => {
            const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.12), this.materials.racingRed);
            clamp.position.set(2.96, 0.12, cz);
            cell.add(clamp);
        });

        // Glowing Cooling Weld Seam Bead Segments
        const beadSegs = [];
        for (let i = 0; i < 16; i++) {
            const bm = new THREE.MeshStandardMaterial({
                color: 0x94a3b8,
                emissive: 0xff6b00,
                emissiveIntensity: 0.0,
                metalness: 0.7,
                roughness: 0.35
            });
            const seg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.045, 0.095), bm);
            seg.position.set(2.44, 0.055, -0.72 + i * 0.096);
            cell.add(seg);
            beadSegs.push({ mat: bm, z: seg.position.z, heat: 0 });
        }

        // Yellow safety floor boundary strips
        const stripMat = this.materials.yellowSafety;
        const sFront = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.015, 0.08), stripMat);
        sFront.position.set(1.25, -1.35, 1.65);
        const sBack = sFront.clone(); sBack.position.z = -1.65;
        cell.add(sFront, sBack);

        // Compact Control Cabinet + Pulsing Amber Safety Beacon
        const cab = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.25, 0.56), this.materials.cabinetGray);
        cab.position.set(-1.55, -0.74, -0.95);
        const beaconMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 0.9 });
        const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.16, 14), beaconMat);
        beacon.position.set(-1.55, -0.02, -0.95);
        cell.add(cab, beacon);

        this.tagPart(cell, 'weld_cell', 'Welding Fixture & Seam Table', 'Clamped automotive sheet-metal jig receiving automated MIG seam welding passes.', aid);
        parent.add(cell);

        // Arc Flash Mesh + Dynamic Local PointLight + Flying Incandescent Sparks
        const arcGroup = new THREE.Group();
        const arcMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.95 });
        const arcCore = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), arcMat);
        const arcLight = new THREE.PointLight(0x93c5fd, 0, 5.5);
        arcGroup.add(arcCore, arcLight);
        parent.add(arcGroup);

        const sparkCount = isFocus ? 18 : 6;
        const sparks = [];
        const sparkGeom = new THREE.SphereGeometry(0.028, 6, 6);
        const sparkMat = new THREE.MeshBasicMaterial({ color: 0xfdba74 });
        for (let s = 0; s < sparkCount; s++) {
            const sp = new THREE.Mesh(sparkGeom, sparkMat);
            sp.visible = false;
            parent.add(sp);
            sparks.push({
                mesh: sp,
                vel: new THREE.Vector3(),
                life: 0,
                maxLife: 0.3 + Math.random() * 0.35
            });
        }

        const fn = (t, dt, twin) => {
            beaconMat.emissiveIntensity = 0.25 + Math.pow(Math.abs(Math.sin(t * 2.8)), 2) * 1.1;

            // Coordinated welding cycle: travel along seam back & forth
            const cycle = (Math.sin(t * 0.72) + 1) * 0.5; // 0..1
            const seamZ = -0.68 + cycle * 1.36;
            const weldingActive = true;

            if (twin.animatedJoints && isFocus) {
                // Aim J1 subtly to track the seam along Z
                twin.animatedJoints.j1.rotation.y = Math.atan2(-seamZ, 2.38) * 0.85;
                twin.animatedJoints.j2.rotation.z = twin.animatedJoints.baseJ2 - 0.18 + Math.sin(t * 1.44) * 0.04;
                twin.animatedJoints.j3.rotation.z = twin.animatedJoints.baseJ3 + 0.14 + Math.cos(t * 1.44) * 0.03;
            }

            // Place arc right at the active seam point
            arcGroup.position.set(2.44, 0.11, seamZ);
            if (weldingActive) {
                const flick = 0.65 + Math.random() * 0.75;
                arcCore.visible = true;
                arcCore.scale.setScalar(0.75 + Math.random() * 0.65);
                arcLight.intensity = 2.6 * flick;
            }

            // Heat weld bead behind torch & cool gradually
            beadSegs.forEach(seg => {
                const dist = Math.abs(seg.z - seamZ);
                if (dist < 0.08) seg.heat = 1.0;
                else seg.heat = Math.max(0, seg.heat - dt * 0.22);
                seg.mat.emissiveIntensity = seg.heat * 1.45;
            });

            // Gravity-arcing sparks bouncing on the welding table
            sparks.forEach(sp => {
                sp.life += dt;
                if (sp.life > sp.maxLife) {
                    sp.life = 0;
                    sp.maxLife = 0.25 + Math.random() * 0.4;
                    sp.mesh.position.set(2.44, 0.12, seamZ);
                    sp.vel.set(
                        (Math.random() - 0.5) * 2.8,
                        1.4 + Math.random() * 2.2,
                        (Math.random() - 0.5) * 2.8
                    );
                    sp.mesh.visible = true;
                } else {
                    sp.vel.y -= 9.5 * dt;
                    sp.mesh.position.addScaledVector(sp.vel, dt);
                    if (sp.mesh.position.y < 0.02) {
                        sp.mesh.position.y = 0.02;
                        sp.vel.y *= -0.35;
                    }
                }
            });
        };
        fn._handlesRobotArm = true;
        motionList.push(fn);
    };

    // ========================================================================
    // 8. EV Powertrain — Cross-Drilled Brake Discs, Calipers, 3-Phase AC & Glycol Loop
    // ========================================================================
    DigitalTwin3D.prototype.enhanceEvPowertrain = function (parent, isFocus, motionList) {
        const aid = 'ev_powertrain_03';

        // Dual Spinning Cross-Drilled Brake Rotors & Red 4-Piston Calipers on Half-Shafts
        const discs = [];
        [-1.82, 2.52].forEach((dx, idx) => {
            const hub = new THREE.Group();
            hub.position.set(dx, -0.15, 0);
            const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.06, 28), this.materials.steelMachined);
            disc.rotation.z = Math.PI / 2;
            const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.16, 18), this.materials.aluminumDark);
            hat.rotation.z = Math.PI / 2;
            hub.add(disc, hat);
            // Cross-drilled slots & spokes for unmistakable visual spin
            for (let s = 0; s < 8; s++) {
                const a = (s / 8) * Math.PI * 2;
                const hole = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.035), this.materials.steelDark);
                hole.position.set(0, Math.cos(a) * 0.44, Math.sin(a) * 0.44);
                hole.rotation.x = a;
                hub.add(hole);
            }
            this.tagPart(hub, `brake_disc_${idx}`, 'Ventilated Ceramic Brake Disc', 'Cross-drilled rotor assembly mounted to CV output hub showing live axle speed.', aid);
            parent.add(hub);
            discs.push(hub);

            // Stationary Red Brembo-style Caliper
            const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.44, 0.26), this.materials.racingRed);
            caliper.position.set(dx, 0.28, -0.44);
            parent.add(caliper);
        });

        // Spec Plaque
        const plaque = this.createSpecPlaque('EV-PMSM-800V', '350 Nm · SiC INV', '6000 RPM · 96% EFF', 0.92, 0.26);
        plaque.position.set(-0.35, -0.96, 1.02);
        parent.add(plaque);

        // Animated 800V DC Input Pulses + 3-Phase AC Output Pulses + Glycol Coolant Loop
        const streams = [];
        if (isFocus) {
            // Orange 800V HV DC power pulses
            streams.push(this.createFlowStream(
                [[-1.42, -0.58, -0.25], [-1.32, 0.02, -0.22], [-0.96, 0.85, -0.22]],
                5, 0.048, 0xf97316, 0.95, 0.9
            ));
            streams.push(this.createFlowStream(
                [[-1.42, -0.58, 0.25], [-1.32, 0.02, 0.22], [-0.96, 0.85, 0.22]],
                5, 0.048, 0xfacc15, 0.95, 0.9
            ));
            // 3-phase AC sine pulses feeding inverter down into PMSM stator
            [-0.6, -0.35, -0.1].forEach((px, idx) => {
                const cols = [0xef4444, 0x22c55e, 0x3b82f6];
                streams.push(this.createFlowStream(
                    [[px, 0.82, 0], [px, 0.45, 0.1], [px, 0.1, 0]],
                    4, 0.04, cols[idx], 0.9, 0.9
                ));
            });
            // Glycol coolant loop
            streams.push(this.createFlowStream(
                [[-0.9, 0.1, 0.94], [-0.35, 0.12, 1.04], [0.2, 0.1, 0.94]],
                5, 0.036, 0x22d3ee, 0.75, 0.85
            ));
            streams.forEach(s => parent.add(s.group));
        }

        motionList.push((t, dt, twin) => {
            const rpmNorm = Math.max(0.18, twin.liveRpm / 6000.0);
            discs.forEach(d => { d.rotation.x += dt * 3.8 * rpmNorm; });
            streams.forEach((s, idx) => s.update(t * (0.9 + idx * 0.12) * rpmNorm));
        });
    };
})();
