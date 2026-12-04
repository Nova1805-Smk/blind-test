(function (root) {
  'use strict';

  const THREE_CDN = 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.min.js';

  function loadThree() {
    if (root.THREE) return Promise.resolve(root.THREE);
    return new Promise((resolve, reject) => {
      const existing = document.querySelector(`script[src="${THREE_CDN}"]`);
      if (existing) {
        existing.addEventListener('load', () => resolve(root.THREE));
        existing.addEventListener('error', reject);
        return;
      }
      const script = document.createElement('script');
      script.src = THREE_CDN;
      script.async = true;
      script.onload = () => resolve(root.THREE);
      script.onerror = reject;
      document.head.appendChild(script);
    });
  }

  async function mountRevolverHero(container, options = {}) {
    if (!container) return null;

    let THREE;
    try {
      THREE = await loadThree();
    } catch {
      container.innerHTML = '<div class="gun3d-fallback">🥃 L’Anatomie du Coup</div>';
      return null;
    }

    const compact = Boolean(options.compact);
    const showLabels = options.showLabels !== false;

    container.innerHTML = '';
    container.classList.add('gun3d-stage');

    const canvas = document.createElement('canvas');
    canvas.className = 'gun3d-canvas';
    container.appendChild(canvas);

    // Minimal Art Deco callout layer
    const labelsLayer = document.createElement('div');
    labelsLayer.className = 'gun3d-labels';
    if (showLabels) {
      container.appendChild(labelsLayer);
    }

    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance'
    });
    renderer.setPixelRatio(Math.min(root.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.25;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 50);
    camera.position.set(0.2, 0.4, compact ? 6.8 : 6.1);

    // Studio Lighting (Warm Champagne Gold + Crimson Rim + Cool Steel Fill)
    scene.add(new THREE.AmbientLight(0x28202c, 1.3));

    const keyLight = new THREE.DirectionalLight(0xffe6a3, 2.8);
    keyLight.position.set(4, 5, 5);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xdc2626, 1.8);
    rimLight.position.set(-5, 2, -4);
    scene.add(rimLight);

    const fillLight = new THREE.PointLight(0x60a5fa, 1.1, 16);
    fillLight.position.set(-3, -2, 4);
    scene.add(fillLight);

    const goldUnderLight = new THREE.PointLight(0xd4af37, 1.5, 14);
    goldUnderLight.position.set(1.5, -3, 2.5);
    scene.add(goldUnderLight);

    // Materials
    const gunmetalMat = new THREE.MeshStandardMaterial({
      color: 0x222630,
      metalness: 0.88,
      roughness: 0.26
    });
    const darkSteelMat = new THREE.MeshStandardMaterial({
      color: 0x13151b,
      metalness: 0.82,
      roughness: 0.36
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xd4af37,
      metalness: 0.94,
      roughness: 0.18
    });
    const copperTipMat = new THREE.MeshStandardMaterial({
      color: 0xb87333,
      metalness: 0.85,
      roughness: 0.25
    });
    const walnutMat = new THREE.MeshStandardMaterial({
      color: 0x3b1f12,
      metalness: 0.12,
      roughness: 0.58
    });

    // Root Assembly
    const gunRoot = new THREE.Group();
    scene.add(gunRoot);

    // 1. FRAME GROUP
    const frameGroup = new THREE.Group();
    gunRoot.add(frameGroup);

    const receiver = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.72, 0.34), gunmetalMat);
    receiver.position.set(-0.2, 0.18, 0);
    frameGroup.add(receiver);

    const topStrap = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.13, 0.28), darkSteelMat);
    topStrap.position.set(0.05, 0.62, 0);
    frameGroup.add(topStrap);

    const lowerFrame = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.22, 0.28), darkSteelMat);
    lowerFrame.position.set(0.06, -0.1, 0);
    frameGroup.add(lowerFrame);

    // Gold trigger guard
    const guard = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.036, 12, 28), goldMat);
    guard.position.set(-0.22, -0.28, 0);
    frameGroup.add(guard);

    // 2. BARREL GROUP
    const barrelGroup = new THREE.Group();
    gunRoot.add(barrelGroup);

    const barrelCore = new THREE.Mesh(
      new THREE.CylinderGeometry(0.145, 0.155, 2.25, 8),
      gunmetalMat
    );
    barrelCore.rotation.z = -Math.PI / 2;
    barrelCore.position.set(1.52, 0.42, 0);
    barrelGroup.add(barrelCore);

    const barrelRib = new THREE.Mesh(new THREE.BoxGeometry(2.22, 0.08, 0.14), darkSteelMat);
    barrelRib.position.set(1.52, 0.58, 0);
    barrelGroup.add(barrelRib);

    const underLug = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.14, 0.18), darkSteelMat);
    underLug.position.set(1.3, 0.24, 0);
    barrelGroup.add(underLug);

    const frontSight = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.05), goldMat);
    frontSight.position.set(2.42, 0.66, 0);
    barrelGroup.add(frontSight);

    const muzzleRing = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.025, 10, 24), goldMat);
    muzzleRing.rotation.y = Math.PI / 2;
    muzzleRing.position.set(2.64, 0.42, 0);
    barrelGroup.add(muzzleRing);

    const ejectorRod = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.5, 12), goldMat);
    ejectorRod.rotation.z = -Math.PI / 2;
    ejectorRod.position.set(1.22, 0.11, 0);
    barrelGroup.add(ejectorRod);

    // 3. CYLINDER GROUP
    const cylinderGroup = new THREE.Group();
    cylinderGroup.position.set(0.06, 0.29, 0);
    gunRoot.add(cylinderGroup);

    const cylinderBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.32, 0.68, 24),
      gunmetalMat
    );
    cylinderBody.rotation.z = -Math.PI / 2;
    cylinderGroup.add(cylinderBody);

    // Gold decorative flutes & axis pin
    const axisPin = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.86, 12), goldMat);
    axisPin.rotation.z = -Math.PI / 2;
    cylinderGroup.add(axisPin);

    for (let i = 0; i < 6; i += 1) {
      const angle = (i / 6) * Math.PI * 2;
      const flute = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.62, 10), goldMat);
      flute.rotation.z = -Math.PI / 2;
      flute.position.set(0, Math.cos(angle) * 0.29, Math.sin(angle) * 0.29);
      cylinderGroup.add(flute);
    }

    // 4. BULLETS GROUP (6 gold cartridges)
    const bulletsGroup = new THREE.Group();
    bulletsGroup.position.set(0.06, 0.29, 0);
    gunRoot.add(bulletsGroup);

    const bulletMeshes = [];
    for (let i = 0; i < 6; i += 1) {
      const angle = (i / 6) * Math.PI * 2;
      const bGroup = new THREE.Group();
      const casing = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.42, 12), goldMat);
      casing.rotation.z = -Math.PI / 2;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.054, 0.16, 12), copperTipMat);
      tip.rotation.z = -Math.PI / 2;
      tip.position.x = 0.28;
      bGroup.add(casing, tip);
      bGroup.position.set(-0.08, Math.cos(angle) * 0.19, Math.sin(angle) * 0.19);
      bGroup.userData.angle = angle;
      bulletsGroup.add(bGroup);
      bulletMeshes.push(bGroup);
    }

    // 5. HAMMER GROUP
    const hammerGroup = new THREE.Group();
    hammerGroup.position.set(-0.62, 0.46, 0);
    gunRoot.add(hammerGroup);

    const hammerBody = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 0.1), goldMat);
    hammerBody.position.set(-0.04, 0.08, 0);
    hammerBody.rotation.z = 0.35;
    const hammerSpur = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.07, 0.11), goldMat);
    hammerSpur.position.set(-0.14, 0.2, 0);
    hammerSpur.rotation.z = -0.35;
    hammerGroup.add(hammerBody, hammerSpur);

    // 6. TRIGGER GROUP
    const triggerGroup = new THREE.Group();
    triggerGroup.position.set(-0.2, -0.2, 0);
    gunRoot.add(triggerGroup);

    const triggerBlade = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.22, 0.06), goldMat);
    triggerBlade.position.set(0, -0.05, 0);
    triggerBlade.rotation.z = -0.28;
    triggerGroup.add(triggerBlade);

    // 7. GRIP GROUP (Walnut + Gold Medallions)
    const gripGroup = new THREE.Group();
    gripGroup.position.set(-0.88, -0.45, 0);
    gunRoot.add(gripGroup);

    const gripCore = new THREE.Mesh(new THREE.BoxGeometry(0.56, 1.15, 0.36), walnutMat);
    gripCore.rotation.z = -0.34;
    gripGroup.add(gripCore);

    const buttCap = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.1, 0.38), goldMat);
    buttCap.position.set(-0.18, -0.54, 0);
    buttCap.rotation.z = -0.34;
    gripGroup.add(buttCap);

    [-0.19, 0.19].forEach((zPos) => {
      const medallion = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.03, 18), goldMat);
      medallion.rotation.x = Math.PI / 2;
      medallion.position.set(-0.04, -0.1, zPos);
      gripGroup.add(medallion);
    });

    // Subtle floating gold dust particles
    const particleCount = 70;
    const pPositions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i += 1) {
      pPositions[i * 3] = (Math.random() - 0.5) * 9;
      pPositions[i * 3 + 1] = (Math.random() - 0.5) * 5;
      pPositions[i * 3 + 2] = (Math.random() - 0.5) * 4;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
    const pMat = new THREE.PointsMaterial({
      color: 0xf6df8b,
      size: 0.04,
      transparent: true,
      opacity: 0.55
    });
    const dust = new THREE.Points(pGeo, pMat);
    scene.add(dust);

    // Center the whole gun nicely
    gunRoot.position.set(-0.45, 0.05, 0);

    // Callout annotations tracking 3D parts
    const calloutDefs = [
      { id: 'barrel', title: '01 • Canon Rayé', target: barrelGroup, offset: new THREE.Vector3(1.5, 0.72, 0) },
      { id: 'cylinder', title: '02 • Barillet 6 Coups', target: cylinderGroup, offset: new THREE.Vector3(0, 0.42, 0) },
      { id: 'bullets', title: '03 • Cartouches Or', target: bulletsGroup, offset: new THREE.Vector3(-0.35, 0.12, 0.25) },
      { id: 'hammer', title: '04 • Chien & Percuteur', target: hammerGroup, offset: new THREE.Vector3(-0.15, 0.3, 0) },
      { id: 'grip', title: '05 • Crosse Noyer', target: gripGroup, offset: new THREE.Vector3(-0.1, -0.3, 0) }
    ];

    const calloutEls = calloutDefs.map((def) => {
      const el = document.createElement('div');
      el.className = 'gun3d-callout';
      el.innerHTML = `<span class="gun3d-dot"></span><span class="gun3d-tag">${def.title}</span>`;
      if (showLabels) labelsLayer.appendChild(el);
      return { ...def, el };
    });

    // Interaction state
    let targetExplode = options.initialExplode || 0;
    let currentExplode = targetExplode;
    let targetRotY = -0.35;
    let targetRotX = 0.08;
    let currentRotY = targetRotY;
    let currentRotX = targetRotX;
    let recoil = 0;
    let gameMood = 'idle'; // idle | armed | buzzed
    let isDragging = false;
    let lastX = 0;
    let lastY = 0;
    let manualExplodeOverride = null;

    container.addEventListener('pointerdown', (e) => {
      isDragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
    });

    root.addEventListener('pointermove', (e) => {
      if (isDragging) {
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
        targetRotY += dx * 0.008;
        targetRotX = Math.max(-0.55, Math.min(0.55, targetRotX + dy * 0.005));
      } else {
        const rect = container.getBoundingClientRect();
        if (rect.width > 0) {
          const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
          const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
          targetRotY = -0.35 + nx * 0.35;
          targetRotX = 0.08 + ny * 0.16;
        }
      }
    }, { passive: true });

    root.addEventListener('pointerup', () => {
      isDragging = false;
    }, { passive: true });

    if (options.scrollExplode) {
      root.addEventListener('scroll', () => {
        if (manualExplodeOverride !== null) return;
        const maxScroll = Math.max(240, 380);
        const progress = Math.min(1, Math.max(0, root.scrollY / maxScroll));
        targetExplode = progress;
      }, { passive: true });
    }

    function resize() {
      const w = container.clientWidth || 360;
      const h = container.clientHeight || 280;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    resize();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    if (ro) ro.observe(container);

    const tempVec = new THREE.Vector3();
    let rafId = 0;
    let clock = 0;

    function animate() {
      rafId = root.requestAnimationFrame(animate);
      clock += 0.016;

      // Smooth interpolation
      currentExplode += (targetExplode - currentExplode) * 0.09;
      currentRotY += (targetRotY - currentRotY) * 0.08;
      currentRotX += (targetRotX - currentRotX) * 0.08;
      recoil *= 0.86;

      const e = currentExplode;

      // Apply Exploded Anatomy Offsets (like Slider Revolution 3D car anatomy)
      barrelGroup.position.set(e * 1.15, e * 0.32, 0);
      cylinderGroup.position.set(0.06, 0.29 + e * 0.38, e * 0.65);
      bulletsGroup.position.set(0.06 - e * 0.85, 0.29 + e * 0.38, e * 0.65);
      bulletMeshes.forEach((b) => {
        const ang = b.userData.angle;
        b.position.y = Math.cos(ang) * (0.19 + e * 0.14);
        b.position.z = Math.sin(ang) * (0.19 + e * 0.14);
        b.position.x = -0.08 - e * 0.25;
      });
      hammerGroup.position.set(-0.62 - e * 0.48, 0.46 + e * 0.42, 0);
      triggerGroup.position.set(-0.2, -0.2 - e * 0.45, 0);
      gripGroup.position.set(-0.88 - e * 0.58, -0.45 - e * 0.55, 0);

      // Cylinder spin & hammer action by game mood
      if (gameMood === 'armed') {
        cylinderGroup.rotation.x += 0.06;
        bulletsGroup.rotation.x = cylinderGroup.rotation.x;
        hammerGroup.rotation.z = 0.48;
      } else {
        cylinderGroup.rotation.x += 0.005;
        bulletsGroup.rotation.x = cylinderGroup.rotation.x;
        hammerGroup.rotation.z = recoil * -0.45;
      }

      gunRoot.rotation.y = currentRotY + Math.sin(clock * 0.6) * 0.05;
      gunRoot.rotation.x = currentRotX;
      gunRoot.rotation.z = recoil * 0.22;
      gunRoot.position.y = 0.05 + Math.sin(clock * 1.1) * 0.04;

      dust.rotation.y = clock * 0.03;

      renderer.render(scene, camera);

      // Update projected 2D callout labels
      if (showLabels) {
        const w = container.clientWidth;
        const h = container.clientHeight;
        const visibleOpacity = Math.max(0, Math.min(1, (e - 0.22) * 2.2));
        labelsLayer.style.opacity = String(visibleOpacity);

        if (visibleOpacity > 0.02) {
          calloutEls.forEach((c) => {
            tempVec.copy(c.offset);
            c.target.localToWorld(tempVec);
            tempVec.project(camera);
            const sx = (tempVec.x * 0.5 + 0.5) * w;
            const sy = (-tempVec.y * 0.5 + 0.5) * h;
            c.el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0)`;
          });
        }
      }
    }

    animate();

    return {
      setExplode(value, isManual = false) {
        const clamped = Math.max(0, Math.min(1, Number(value) || 0));
        if (isManual) manualExplodeOverride = clamped;
        targetExplode = clamped;
      },
      clearManualExplode() {
        manualExplodeOverride = null;
      },
      setMood(mood) {
        gameMood = mood;
        if (mood === 'buzzed') {
          recoil = 1;
        }
      },
      destroy() {
        root.cancelAnimationFrame(rafId);
        if (ro) ro.disconnect();
        renderer.dispose();
      }
    };
  }

  root.Gun3D = {
    mountRevolverHero
  };
}(window));
