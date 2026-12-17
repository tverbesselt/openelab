import {
  BoxGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  type BufferGeometry,
  type Material,
  type Texture,
} from "three";
import type { Piloot } from "./Wagens";
import { huid } from "./romp3d";

/*
 * De wagen in 3D, voor de garage en voor het circuit. Zelf opgebouwd: een gladde romp uit
 * doorsneden, banden met een ronde schouder, draagarmen, een beugel boven de piloot en
 * vleugels. Er is geen model om te downloaden en geen bestaande wagen nagemaakt; de kleuren
 * komen van de piloot.
 */

function blok(b: number, h: number, d: number, materiaal: Material, x: number, y: number, z: number) {
  const mesh = new Mesh(new BoxGeometry(b, h, d), materiaal);
  mesh.position.set(x, y, z);
  return mesh;
}

/** Het startnummer als textuur, voor op de zijkant en de neus. */
function nummerTextuur(nummer: number, kleur: string) {
  const doek = document.createElement("canvas");
  doek.width = 128;
  doek.height = 128;
  const ctx = doek.getContext("2d");
  if (ctx) {
    ctx.fillStyle = kleur;
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = "#ffffff";
    ctx.font = "800 84px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(nummer), 64, 70);
  }
  const textuur = new CanvasTexture(doek);
  textuur.colorSpace = SRGBColorSpace;
  return textuur;
}

/** Een dunne staaf tussen twee punten: voor de draagarmen en de steunen. */
function staaf(van: [number, number, number], naar: [number, number, number], dikte: number, materiaal: Material) {
  const a = new Vector3(...van);
  const b = new Vector3(...naar);
  const mesh = new Mesh(new CylinderGeometry(dikte, dikte, a.distanceTo(b), 8), materiaal);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), b.clone().sub(a).normalize());
  return mesh;
}

/** De wagen: de neus wijst naar +x, de wielen staan op y = 0. */
export function bouwWagen(piloot: Piloot): Group {
  const wagen = new Group();
  const lak = new MeshPhysicalMaterial({
    color: new Color(piloot.kleur),
    roughness: 0.32,
    metalness: 0.15,
    clearcoat: 1,
    clearcoatRoughness: 0.08,
  });
  const accent = new MeshPhysicalMaterial({
    color: new Color(piloot.accent),
    roughness: 0.4,
    metalness: 0.1,
    clearcoat: 0.8,
    clearcoatRoughness: 0.15,
  });
  const koolstof = new MeshStandardMaterial({ color: 0x15181d, roughness: 0.55, metalness: 0.3 });
  const rubber = new MeshStandardMaterial({ color: 0x0b0d10, roughness: 0.95 });
  const velg = new MeshStandardMaterial({ color: 0x9aa4b2, roughness: 0.3, metalness: 0.85 });
  const glas = new MeshPhysicalMaterial({ color: 0x0f172a, roughness: 0.1, metalness: 0.6, clearcoat: 1 });

  // De romp: van de smalle neus over de kuip en de luchthapper naar de smalle achterkant.
  wagen.add(
    new Mesh(
      huid([
        { x: 2.35, b: 0.05, onder: 0.3, boven: 0.37 },
        { x: 2.2, b: 0.09, onder: 0.28, boven: 0.41 },
        { x: 1.7, b: 0.14, onder: 0.27, boven: 0.48 },
        { x: 1.15, b: 0.2, onder: 0.24, boven: 0.56 },
        { x: 0.75, b: 0.27, onder: 0.2, boven: 0.64 },
        { x: 0.4, b: 0.32, onder: 0.18, boven: 0.68 },
        { x: 0, b: 0.33, onder: 0.18, boven: 0.74 },
        { x: -0.25, b: 0.28, onder: 0.18, boven: 0.98, hoekig: 2.2 },
        { x: -0.6, b: 0.26, onder: 0.18, boven: 0.9, hoekig: 2.2 },
        { x: -1.1, b: 0.2, onder: 0.2, boven: 0.66 },
        { x: -1.55, b: 0.12, onder: 0.24, boven: 0.48 },
        { x: -1.8, b: 0.06, onder: 0.28, boven: 0.4 },
      ]),
      lak
    )
  );
  // De punt van de neus in de tweede kleur.
  wagen.add(
    new Mesh(
      huid([
        { x: 2.4, b: 0.045, onder: 0.3, boven: 0.365 },
        { x: 2.28, b: 0.085, onder: 0.275, boven: 0.4 },
        { x: 2.05, b: 0.115, onder: 0.268, boven: 0.435 },
        { x: 2.0, b: 0.1, onder: 0.28, boven: 0.42 },
      ]),
      accent
    )
  );
  // De vin op de motorkap.
  wagen.add(blok(0.95, 0.26, 0.025, accent, -1.0, 0.8, 0));

  // Zijkasten met een donkere luchtinlaat vooraan.
  for (const z of [-0.5, 0.5]) {
    wagen.add(
      new Mesh(
        huid(
          [
            { x: 0.72, b: 0.17, onder: 0.24, boven: 0.6, hoekig: 4 },
            { x: 0.3, b: 0.2, onder: 0.2, boven: 0.62, hoekig: 4 },
            { x: -0.3, b: 0.2, onder: 0.2, boven: 0.56, hoekig: 3 },
            { x: -0.9, b: 0.14, onder: 0.2, boven: 0.44 },
            { x: -1.4, b: 0.06, onder: 0.22, boven: 0.34 },
          ],
          z
        ),
        lak
      )
    );
    wagen.add(blok(0.02, 0.24, 0.24, koolstof, 0.728, 0.43, z));
  }

  // De vloer en de diffuser.
  wagen.add(blok(2.5, 0.04, 1.28, koolstof, -0.15, 0.15, 0));
  wagen.add(blok(0.9, 0.04, 0.5, koolstof, 1.5, 0.15, 0));
  const diffuser = blok(0.45, 0.04, 1.0, koolstof, -1.6, 0.21, 0);
  diffuser.rotation.z = -0.28;
  wagen.add(diffuser);

  // De kuip, de helm en de beugel erboven.
  const kuip = new Mesh(new SphereGeometry(1, 24, 16), koolstof);
  kuip.scale.set(0.4, 0.1, 0.2);
  kuip.position.set(0.32, 0.68, 0);
  wagen.add(kuip);
  const helm = new Mesh(new SphereGeometry(0.165, 28, 20), accent);
  helm.position.set(0.22, 0.8, 0);
  wagen.add(helm);
  const vizier = new Mesh(new SphereGeometry(0.168, 24, 12, -0.9, 1.8, 1.15, 0.5), glas);
  vizier.position.copy(helm.position);
  vizier.rotation.y = Math.PI / 2;
  wagen.add(vizier);
  const inlaat = new Mesh(new SphereGeometry(1, 16, 12), koolstof);
  inlaat.scale.set(0.05, 0.075, 0.11);
  inlaat.position.set(-0.07, 0.9, 0);
  wagen.add(inlaat);
  const beugel = new CatmullRomCurve3([
    new Vector3(-0.12, 0.88, 0.25),
    new Vector3(0.3, 0.92, 0.25),
    new Vector3(0.6, 0.89, 0.14),
    new Vector3(0.68, 0.87, 0),
    new Vector3(0.6, 0.89, -0.14),
    new Vector3(0.3, 0.92, -0.25),
    new Vector3(-0.12, 0.88, -0.25),
  ]);
  wagen.add(new Mesh(new TubeGeometry(beugel, 40, 0.026, 8), koolstof));
  wagen.add(staaf([0.68, 0.87, 0], [0.8, 0.6, 0], 0.022, koolstof));

  // Spiegels.
  for (const z of [-0.42, 0.42]) {
    wagen.add(blok(0.05, 0.07, 0.14, lak, 0.58, 0.76, z));
    wagen.add(staaf([0.58, 0.74, z], [0.5, 0.62, z * 0.7], 0.012, koolstof));
  }

  // Voorvleugel: een hoofdvlak, een flap en twee eindplaten, opgehangen onder de neus.
  wagen.add(blok(0.46, 0.035, 1.84, koolstof, 2.22, 0.13, 0));
  const flapVoor = blok(0.28, 0.03, 1.8, accent, 2.08, 0.21, 0);
  flapVoor.rotation.z = -0.3;
  wagen.add(flapVoor);
  for (const z of [-0.93, 0.93]) wagen.add(blok(0.56, 0.2, 0.03, lak, 2.2, 0.21, z));
  for (const z of [-0.07, 0.07]) wagen.add(staaf([2.2, 0.3, z], [2.24, 0.14, z], 0.018, koolstof));

  // Achtervleugel: twee vlakken tussen eindplaten, op een steun, met een lage vleugel eronder.
  const vlakAchter = blok(0.4, 0.04, 1.2, koolstof, -1.72, 0.98, 0);
  vlakAchter.rotation.z = 0.2;
  wagen.add(vlakAchter);
  const flapAchter = blok(0.24, 0.035, 1.2, accent, -1.92, 1.1, 0);
  flapAchter.rotation.z = 0.55;
  wagen.add(flapAchter);
  for (const z of [-0.61, 0.61]) wagen.add(blok(0.62, 0.66, 0.03, lak, -1.78, 0.86, z));
  wagen.add(blok(0.28, 0.5, 0.045, koolstof, -1.66, 0.7, 0));
  wagen.add(blok(0.24, 0.03, 1.2, koolstof, -1.78, 0.56, 0));
  // Het rode regenlicht.
  wagen.add(blok(0.03, 0.1, 0.07, new MeshBasicMaterial({ color: 0xdc2626 }), -1.82, 0.34, 0));

  // Wielen: een band met ronde schouders, een velg met spaken en een gekleurde ring.
  const wiel = (x: number, z: number, straal: number, breedte: number) => {
    const rond = 0.07;
    const half = breedte / 2;
    const profiel = [
      new Vector2(straal * 0.56, -half),
      new Vector2(straal - rond, -half),
      new Vector2(straal - rond * 0.3, -half + rond * 0.3),
      new Vector2(straal, -half + rond),
      new Vector2(straal, half - rond),
      new Vector2(straal - rond * 0.3, half - rond * 0.3),
      new Vector2(straal - rond, half),
      new Vector2(straal * 0.56, half),
    ];
    const groep = new Group();
    groep.add(new Mesh(new LatheGeometry(profiel, 40), rubber));
    groep.add(new Mesh(new CylinderGeometry(straal * 0.58, straal * 0.58, breedte * 0.86, 32), velg));
    const buiten = Math.sign(z) * (half * 0.86 + 0.004);
    for (let i = 0; i < 5; i++) {
      const spaak = new Mesh(new BoxGeometry(straal * 1.08, 0.012, 0.06), koolstof);
      spaak.position.y = buiten;
      spaak.rotation.y = (i / 5) * Math.PI;
      groep.add(spaak);
    }
    const moer = new Mesh(new CylinderGeometry(0.05, 0.05, 0.05, 12), accent);
    moer.position.y = buiten;
    groep.add(moer);
    const ring = new Mesh(new TorusGeometry(straal * 0.8, 0.012, 8, 48), accent);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = Math.sign(z) * (half + 0.002);
    groep.add(ring);
    // De as van de band ligt nu langs y: een kwartslag, zodat het wiel op de baan staat.
    groep.rotation.x = Math.PI / 2;
    groep.position.set(x, straal, z);
    wagen.add(groep);
  };
  for (const kant of [-1, 1]) {
    wiel(1.45, kant * 0.82, 0.34, 0.34);
    wiel(-1.25, kant * 0.84, 0.36, 0.44);
    // Draagarmen: boven en onder, in een V van de romp naar de naaf.
    const z = kant;
    for (const y of [0.42, 0.26]) {
      wagen.add(staaf([1.72, y, z * 0.12], [1.45, y - 0.03, z * 0.66], 0.014, koolstof));
      wagen.add(staaf([1.08, y, z * 0.19], [1.45, y - 0.03, z * 0.66], 0.014, koolstof));
    }
    wagen.add(staaf([1.4, 0.5, z * 0.15], [1.45, 0.3, z * 0.66], 0.012, koolstof));
    for (const y of [0.46, 0.28]) {
      wagen.add(staaf([-0.95, y, z * 0.2], [-1.25, y - 0.04, z * 0.62], 0.014, koolstof));
      wagen.add(staaf([-1.55, y, z * 0.11], [-1.25, y - 0.04, z * 0.62], 0.014, koolstof));
    }
  }

  // Het startnummer op de zijkasten en op de neus.
  const cijfer = new MeshBasicMaterial({ map: nummerTextuur(piloot.nummer, piloot.kleur), toneMapped: false });
  for (const kant of [-1, 1]) {
    const plaat = new Mesh(new PlaneGeometry(0.44, 0.25), cijfer);
    plaat.position.set(0.05, 0.42, kant * 0.703);
    if (kant === -1) plaat.rotation.y = Math.PI;
    wagen.add(plaat);
  }
  const opNeus = new Mesh(new PlaneGeometry(0.22, 0.22), cijfer);
  opNeus.rotation.set(-Math.PI / 2, -0.17, -Math.PI / 2, "ZYX");
  opNeus.position.set(1.0, 0.59, 0);
  wagen.add(opNeus);

  wagen.traverse((deel) => {
    if (deel instanceof Mesh) deel.castShadow = true;
  });
  // Het midden van de wagen op het midden van het plateau.
  wagen.position.x = -0.25;
  return wagen;
}

/** Geeft alles vrij wat een groep op de grafische kaart zette: vormen, materialen en texturen. */
export function ruimOp(groep: Group) {
  const meetkunde = new Set<BufferGeometry>();
  const materialen = new Set<Material>();
  groep.traverse((deel) => {
    if (deel instanceof Mesh) {
      meetkunde.add(deel.geometry as BufferGeometry);
      materialen.add(deel.material as Material);
    }
  });
  meetkunde.forEach((g) => g.dispose());
  materialen.forEach((m) => {
    (m as Material & { map?: Texture | null }).map?.dispose();
    m.dispose();
  });
}
