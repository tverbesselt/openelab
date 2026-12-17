"use client";

import React, { useEffect, useRef } from "react";
import {
  ACESFilmicToneMapping,
  BoxGeometry,
  CanvasTexture,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  Fog,
  Group,
  HemisphereLight,
  InstancedMesh,
  Mesh,
  MeshStandardMaterial,
  NearestFilter,
  Object3D,
  PCFSoftShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  RepeatWrapping,
  Scene,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { CircuitVorm } from "./circuitData";
import type { Piloot } from "./Wagens";
import { bochten, dwars, lint, middenlijn, naastDeBaan, zaadVan } from "./baan3d";
import { bouwWagen, ruimOp } from "./wagen3d";

/*
 * Het circuit in 3D, met de camera achter de wagen. Net als het bovenaanzicht zegt het
 * alleen hoe ver je zelf staat: er rijdt niemand anders en er loopt geen klok.
 *
 * Het beeld staat stil zolang de wagen stilstaat. Er wordt alleen getekend terwijl de wagen
 * naar zijn nieuwe plaats rijdt; dat spaart de batterij van een gsm.
 */

const BREED = 12;
const ASFALT = 0.09;

/** Een textuur van blokjes: strepen voor de kerbs, een dambord voor de streep. */
function blokjes(kleuren: string[][]): CanvasTexture {
  const doek = document.createElement("canvas");
  doek.width = kleuren[0].length;
  doek.height = kleuren.length;
  const ctx = doek.getContext("2d");
  if (ctx) {
    kleuren.forEach((rij, y) =>
      rij.forEach((kleur, x) => {
        ctx.fillStyle = kleur;
        ctx.fillRect(x, y, 1, 1);
      })
    );
  }
  const textuur = new CanvasTexture(doek);
  textuur.colorSpace = SRGBColorSpace;
  textuur.magFilter = NearestFilter;
  textuur.minFilter = NearestFilter;
  textuur.generateMipmaps = false;
  textuur.wrapS = RepeatWrapping;
  textuur.wrapT = RepeatWrapping;
  return textuur;
}

/** Alles wat stilstaat: gras, asfalt, kerbs, de streep met de boog erboven, en bomen. */
function bouwOmgeving(circuit: CircuitVorm): { groep: Group; lijn: ReturnType<typeof middenlijn> } {
  const groep = new Group();
  const lijn = middenlijn(circuit.punten);

  const gras = new Mesh(new PlaneGeometry(2400, 2400), new MeshStandardMaterial({ color: 0x4f9a5e, roughness: 1 }));
  gras.rotation.x = -Math.PI / 2;
  gras.receiveShadow = true;
  groep.add(gras);

  // Van onder naar boven: kerbs, de witte lijn langs de rand, het asfalt.
  const strepen = blokjes([["#dc2626", "#f8fafc"]]);
  strepen.repeat.set(1 / 3.2, 1);
  const kerb = new MeshStandardMaterial({ map: strepen, roughness: 0.8 });
  let eersteKerb = true;
  for (const [van, tot] of bochten(lijn)) {
    // Eén materiaal voor alle kerbs; ruimOp geeft het één keer vrij.
    const stuk = new Mesh(lint(lijn, BREED + 3.2, 0.03, van, tot), kerb);
    stuk.receiveShadow = true;
    groep.add(stuk);
    eersteKerb = false;
  }
  if (eersteKerb) {
    strepen.dispose();
    kerb.dispose();
  }
  const rand = new Mesh(lint(lijn, BREED + 0.7, 0.06), new MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.9 }));
  rand.receiveShadow = true;
  groep.add(rand);
  const asfalt = new Mesh(lint(lijn, BREED, ASFALT), new MeshStandardMaterial({ color: 0x3f4651, roughness: 0.95 }));
  asfalt.receiveShadow = true;
  groep.add(asfalt);

  // De streep: een dambord dwars over de baan, met een boog erboven.
  const start = lijn.getPointAt(0);
  const richting = lijn.getTangentAt(0);
  const hoek = -Math.atan2(richting.z, richting.x);
  const streep = new Group();
  streep.position.copy(start);
  streep.rotation.y = hoek;
  const dambord = blokjes([
    ["#f8fafc", "#0f172a"],
    ["#0f172a", "#f8fafc"],
  ]);
  dambord.repeat.set(1, 4);
  const vlak = new Mesh(new PlaneGeometry(3, BREED), new MeshStandardMaterial({ map: dambord, roughness: 0.9 }));
  vlak.rotation.x = -Math.PI / 2;
  vlak.position.y = ASFALT + 0.03;
  vlak.receiveShadow = true;
  streep.add(vlak);
  const staal = new MeshStandardMaterial({ color: 0x475569, roughness: 0.6, metalness: 0.4 });
  for (const kant of [-1, 1]) {
    const paal = new Mesh(new CylinderGeometry(0.28, 0.28, 8, 12), staal);
    paal.position.set(0, 4, kant * (BREED / 2 + 2.4));
    streep.add(paal);
  }
  const bord = blokjes([
    ["#f8fafc", "#0f172a"],
    ["#0f172a", "#f8fafc"],
  ]);
  bord.repeat.set(9, 1);
  const balk = new Mesh(new BoxGeometry(0.5, 1.5, BREED + 5.4), new MeshStandardMaterial({ map: bord, roughness: 0.8 }));
  balk.position.y = 8;
  streep.add(balk);
  groep.add(streep);

  // Bomen: een stam en een kruin, overal een eind van de baan.
  const plaatsen = naastDeBaan(lijn, 170, zaadVan(circuit.id), BREED / 2 + 9);
  if (plaatsen.length > 0) {
    const kruinen = new InstancedMesh(
      new ConeGeometry(1, 1, 7),
      new MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true }),
      plaatsen.length
    );
    const stammen = new InstancedMesh(
      new CylinderGeometry(0.35, 0.45, 1, 6),
      new MeshStandardMaterial({ color: 0x6b4f3a, roughness: 1 }),
      plaatsen.length
    );
    const hulp = new Object3D();
    const tint = new Color();
    plaatsen.forEach((p, i) => {
      const hoogte = 6 + p.y * 6;
      hulp.position.set(p.x, 2 + hoogte / 2, p.z);
      hulp.scale.set(2.2 + p.y * 1.6, hoogte, 2.2 + p.y * 1.6);
      hulp.rotation.y = p.y * 6;
      hulp.updateMatrix();
      kruinen.setMatrixAt(i, hulp.matrix);
      kruinen.setColorAt(i, tint.setHSL(0.36 + p.y * 0.05, 0.42, 0.3 + ((i * 7) % 5) * 0.022));
      hulp.position.set(p.x, 1.2, p.z);
      hulp.scale.set(1, 2.4, 1);
      hulp.updateMatrix();
      stammen.setMatrixAt(i, hulp.matrix);
    });
    groep.add(kruinen, stammen);
  }

  return { groep, lijn };
}

export default function Circuit3D({
  circuit,
  piloot,
  deel,
  label,
  onMislukt,
}: {
  circuit: CircuitVorm;
  piloot: Piloot;
  /** Hoe ver de wagen staat: 0 is de start, 1 is terug over de streep. */
  deel: number;
  label: string;
  /** WebGL werkt hier niet: de rit valt terug op het bovenaanzicht. */
  onMislukt: () => void;
}) {
  const houder = useRef<HTMLDivElement>(null);
  const rijNaar = useRef<((deel: number) => void) | null>(null);
  const laatste = useRef(deel);
  laatste.current = deel;
  const mislukt = useRef(onMislukt);
  mislukt.current = onMislukt;

  useEffect(() => {
    const vak = houder.current;
    if (!vak) return;

    let renderer: WebGLRenderer;
    try {
      renderer = new WebGLRenderer({ antialias: true });
    } catch {
      mislukt.current();
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = SRGBColorSpace;
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.95;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFSoftShadowMap;
    const doek = renderer.domElement;
    doek.style.display = "block";
    doek.style.width = "100%";
    doek.style.height = "100%";
    vak.appendChild(doek);

    const lucht = new Color(0xcfe6f5);
    const scene = new Scene();
    scene.background = lucht;
    scene.fog = new Fog(lucht, 160, 620);
    const camera = new PerspectiveCamera(40, 2, 1, 900);

    const pmrem = new PMREMGenerator(renderer);
    const studio = new RoomEnvironment();
    const omgeving = pmrem.fromScene(studio, 0.04).texture;
    scene.environment = omgeving;
    scene.environmentIntensity = 0.45;
    scene.add(new HemisphereLight(0xffffff, 0x86bf8c, 0.4));
    // De zon rijdt mee: zo blijft de schaduw onder de wagen scherp, waar hij ook staat.
    const zon = new DirectionalLight(0xfff7e6, 2);
    zon.castShadow = true;
    zon.shadow.mapSize.set(1024, 1024);
    zon.shadow.camera.left = -9;
    zon.shadow.camera.right = 9;
    zon.shadow.camera.top = 9;
    zon.shadow.camera.bottom = -9;
    zon.shadow.camera.near = 1;
    zon.shadow.camera.far = 60;
    zon.shadow.bias = -0.0005;
    zon.shadow.radius = 4;
    scene.add(zon, zon.target);

    const { groep: wereld, lijn } = bouwOmgeving(circuit);
    scene.add(wereld);
    const wagen = new Group();
    wagen.add(bouwWagen(piloot));
    scene.add(wagen);

    // Waar de wagen staat, en waar de camera en haar blik naartoe willen.
    const rustig = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const klem = (d: number) => Math.min(1, Math.max(0, d));
    let nu = klem(laatste.current);
    let van = nu;
    let doel = nu;
    let begin = 0;
    let duur = 1;
    let rijdt = false;
    let lus = 0;
    let vorige = 0;
    const plek = new Vector3();
    const blik = new Vector3();
    const wilPlek = new Vector3();
    const wilBlik = new Vector3();
    const zij = new Vector3();

    const zet = (d: number) => {
      const p = lijn.getPointAt(d);
      const t = lijn.getTangentAt(d);
      wagen.position.set(p.x, ASFALT, p.z);
      wagen.rotation.y = -Math.atan2(t.z, t.x);
      // Iets naast de lijn kijken geeft diepte: je ziet de baan voor de wagen wegdraaien.
      dwars(lijn, d, zij);
      wilPlek.set(p.x - t.x * 8.5 + zij.x * 0.9, 3.7, p.z - t.z * 8.5 + zij.z * 0.9);
      wilBlik.set(p.x + t.x * 6, 1, p.z + t.z * 6);
      zon.position.set(p.x + 9, 22, p.z + 7);
      zon.target.position.set(p.x, 0, p.z);
    };
    const teken = () => {
      camera.position.copy(plek);
      camera.lookAt(blik);
      renderer.render(scene, camera);
    };
    const spring = () => {
      zet(nu);
      plek.copy(wilPlek);
      blik.copy(wilBlik);
      teken();
    };

    const beeld = (tijd: number) => {
      const verstreken = Math.min(0.1, (tijd - vorige) / 1000);
      vorige = tijd;
      if (rijdt) {
        const k = Math.min(1, (tijd - begin) / duur);
        const zacht = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
        nu = van + (doel - van) * zacht;
        if (k >= 1) rijdt = false;
      }
      zet(nu);
      // De camera volgt met een kleine vertraging: zo zwiept ze niet mee in een haarspeld.
      const volg = 1 - Math.exp(-verstreken * 5);
      plek.lerp(wilPlek, volg);
      blik.lerp(wilBlik, volg);
      teken();
      lus = rijdt || plek.distanceTo(wilPlek) > 0.03 ? requestAnimationFrame(beeld) : 0;
    };

    rijNaar.current = (d: number) => {
      const naar = klem(d);
      if (Math.abs(naar - doel) < 1e-5) return;
      if (rustig) {
        cancelAnimationFrame(lus);
        lus = 0;
        rijdt = false;
        nu = doel = naar;
        spring();
        return;
      }
      van = nu;
      doel = naar;
      begin = performance.now();
      // Een grote sprong mag iets langer duren, maar nooit zo lang dat je erop wacht.
      duur = 900 + 1500 * Math.min(1, Math.abs(doel - van) * 5);
      rijdt = true;
      if (!lus) {
        vorige = begin;
        lus = requestAnimationFrame(beeld);
      }
    };

    const pasAan = () => {
      const breedte = vak.clientWidth || 1;
      const hoogte = vak.clientHeight || 1;
      renderer.setSize(breedte, hoogte, false);
      camera.aspect = breedte / hoogte;
      camera.updateProjectionMatrix();
      if (!lus) teken();
    };
    zet(nu);
    plek.copy(wilPlek);
    blik.copy(wilBlik);
    const kijker = new ResizeObserver(pasAan);
    kijker.observe(vak);
    pasAan();

    return () => {
      cancelAnimationFrame(lus);
      kijker.disconnect();
      rijNaar.current = null;
      ruimOp(wereld);
      ruimOp(wagen);
      omgeving.dispose();
      pmrem.dispose();
      studio.dispose();
      renderer.dispose();
      doek.remove();
    };
  }, [circuit, piloot]);

  // Een antwoord gegeven: de wagen rijdt naar zijn nieuwe plaats.
  useEffect(() => {
    rijNaar.current?.(deel);
  }, [deel]);

  return <div ref={houder} role="img" aria-label={`${circuit.naam} in 3D. ${label}`} className="w-full h-full" />;
}
