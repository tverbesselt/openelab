"use client";

import React, { useEffect, useRef } from "react";
import {
  ACESFilmicToneMapping,
  CylinderGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  PCFSoftShadowMap,
  PerspectiveCamera,
  PMREMGenerator,
  Scene,
  SRGBColorSpace,
  WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { Piloot } from "./Wagens";
import { bouwWagen, ruimOp } from "./wagen3d";

/*
 * De wagen in 3D, op een draaiplateau. three.js zit in een eigen stuk van de bundel en komt
 * pas binnen als de cursist de garage of het circuit in 3D opent.
 * Lukt WebGL niet (oud toestel, geblokkeerd), dan meldt het dat en toont de garage de
 * getekende wagens.
 * De wagen zelf staat in wagen3d.ts.
 */


export default function Garage3D({
  piloot,
  onMislukt,
}: {
  piloot: Piloot;
  /** WebGL werkt hier niet: de garage valt terug op de getekende wagens. */
  onMislukt: () => void;
}) {
  const houder = useRef<HTMLDivElement>(null);
  // Wat de tekenlus nodig heeft en wat een andere piloot moet kunnen vervangen.
  const toneel = useRef<{ plateau: Group; wagen: Group | null; teken: () => void } | null>(null);
  const mislukt = useRef(onMislukt);
  mislukt.current = onMislukt;

  // Het toneel: één keer opbouwen, bij het weggaan alles vrijgeven.
  useEffect(() => {
    const vak = houder.current;
    if (!vak) return;

    let renderer: WebGLRenderer;
    try {
      renderer = new WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      mislukt.current();
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = SRGBColorSpace;
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFSoftShadowMap;
    const doek = renderer.domElement;
    doek.style.display = "block";
    doek.style.width = "100%";
    doek.style.height = "100%";
    doek.style.touchAction = "pan-y";
    doek.style.cursor = "grab";
    vak.appendChild(doek);

    const scene = new Scene();
    const camera = new PerspectiveCamera(32, 1, 0.1, 50);
    camera.position.set(0, 2.4, 6.2);
    camera.lookAt(0, 0.45, 0);

    // Een lichte studio rond de wagen: daardoor glanst de lak en spiegelen de velgen.
    const pmrem = new PMREMGenerator(renderer);
    const studio = new RoomEnvironment();
    const omgeving = pmrem.fromScene(studio, 0.04).texture;
    scene.environment = omgeving;
    scene.environmentIntensity = 0.75;
    scene.add(new HemisphereLight(0xffffff, 0x94a3b8, 0.5));
    const zon = new DirectionalLight(0xffffff, 2.4);
    zon.position.set(3, 6.5, 4);
    zon.castShadow = true;
    zon.shadow.mapSize.set(1024, 1024);
    zon.shadow.camera.left = -3.5;
    zon.shadow.camera.right = 3.5;
    zon.shadow.camera.top = 3.5;
    zon.shadow.camera.bottom = -3.5;
    zon.shadow.camera.near = 1;
    zon.shadow.camera.far = 16;
    zon.shadow.bias = -0.0004;
    zon.shadow.radius = 5;
    scene.add(zon);

    const plateau = new Group();
    const schijf = new Mesh(
      new CylinderGeometry(2.9, 2.9, 0.08, 64),
      new MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.9 })
    );
    schijf.position.y = -0.04;
    schijf.receiveShadow = true;
    plateau.add(schijf);
    plateau.rotation.y = -0.6;
    scene.add(plateau);

    const teken = () => renderer.render(scene, camera);
    toneel.current = { plateau, wagen: null, teken };

    const pasAan = () => {
      const breedte = vak.clientWidth || 1;
      const hoogte = vak.clientHeight || 1;
      renderer.setSize(breedte, hoogte, false);
      camera.aspect = breedte / hoogte;
      // Op een smal scherm staat de camera verder weg, zodat de hele wagen in beeld blijft.
      camera.position.z = camera.aspect < 1.5 ? 6.2 * (1.5 / camera.aspect) ** 0.8 : 6.2;
      camera.updateProjectionMatrix();
      teken();
    };
    const kijker = new ResizeObserver(pasAan);
    kijker.observe(vak);

    // Slepen draait het plateau; loslaten laat het weer vanzelf draaien.
    const rustig = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let sleept = false;
    let vorigeX = 0;
    const neer = (e: PointerEvent) => {
      sleept = true;
      vorigeX = e.clientX;
      doek.setPointerCapture(e.pointerId);
      doek.style.cursor = "grabbing";
    };
    const beweeg = (e: PointerEvent) => {
      if (!sleept) return;
      plateau.rotation.y += (e.clientX - vorigeX) * 0.012;
      vorigeX = e.clientX;
      teken();
    };
    const los = () => {
      sleept = false;
      doek.style.cursor = "grab";
    };
    doek.addEventListener("pointerdown", neer);
    doek.addEventListener("pointermove", beweeg);
    doek.addEventListener("pointerup", los);
    doek.addEventListener("pointercancel", los);

    let lus = 0;
    let vorige = performance.now();
    const draai = (nu: number) => {
      lus = requestAnimationFrame(draai);
      const verstreken = Math.min(0.1, (nu - vorige) / 1000);
      vorige = nu;
      if (!sleept && !rustig) {
        plateau.rotation.y += verstreken * 0.45;
        teken();
      }
    };
    lus = requestAnimationFrame(draai);

    return () => {
      cancelAnimationFrame(lus);
      kijker.disconnect();
      doek.removeEventListener("pointerdown", neer);
      doek.removeEventListener("pointermove", beweeg);
      doek.removeEventListener("pointerup", los);
      doek.removeEventListener("pointercancel", los);
      ruimOp(plateau);
      omgeving.dispose();
      pmrem.dispose();
      studio.dispose();
      renderer.dispose();
      doek.remove();
      toneel.current = null;
    };
  }, []);

  // Een andere piloot: de oude wagen weg, de nieuwe erop.
  useEffect(() => {
    const t = toneel.current;
    if (!t) return;
    if (t.wagen) {
      t.plateau.remove(t.wagen);
      ruimOp(t.wagen);
    }
    t.wagen = bouwWagen(piloot);
    t.plateau.add(t.wagen);
    t.teken();
  }, [piloot]);

  return (
    <div
      ref={houder}
      role="img"
      aria-label={`De wagen van ${piloot.naam}, nummer ${piloot.nummer}. Sleep om hem te draaien.`}
      className="w-full h-full"
    />
  );
}
