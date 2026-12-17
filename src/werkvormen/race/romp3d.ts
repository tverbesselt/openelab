import { BufferGeometry, Float32BufferAttribute } from "three";

/*
 * De gladde romp van de 3D-wagen. Los van het toneel, zodat de vorm te testen is zonder scherm.
 */

/** Eén doorsnede van de romp, dwars op de rijrichting. */
export interface Snede {
  x: number;
  /** Halve breedte. */
  b: number;
  onder: number;
  boven: number;
  /** 2 is een ellips; hoger maakt de doorsnede hoekiger. */
  hoekig?: number;
}

const RING = 28;

/**
 * Een gladde huid over een rij doorsneden, van de neus (hoogste x) naar achteren. Zo krijgt
 * de romp vloeiende lijnen in plaats van blokken.
 */
export function huid(sneden: Snede[], z = 0): BufferGeometry {
  const punten: number[] = [];
  for (const s of sneden) {
    const macht = 2 / (s.hoekig ?? 2.6);
    const midden = (s.onder + s.boven) / 2;
    const hoogte = (s.boven - s.onder) / 2;
    for (let j = 0; j < RING; j++) {
      const hoek = (j / RING) * Math.PI * 2;
      const c = Math.cos(hoek);
      const si = Math.sin(hoek);
      punten.push(
        s.x,
        midden + hoogte * Math.sign(si) * Math.abs(si) ** macht,
        z + s.b * Math.sign(c) * Math.abs(c) ** macht
      );
    }
  }
  const eerste = sneden[0];
  const laatste = sneden[sneden.length - 1];
  const kopVoor = punten.length / 3;
  punten.push(eerste.x, (eerste.onder + eerste.boven) / 2, z);
  const kopAchter = kopVoor + 1;
  punten.push(laatste.x, (laatste.onder + laatste.boven) / 2, z);

  const vlakken: number[] = [];
  for (let i = 0; i < sneden.length - 1; i++) {
    for (let j = 0; j < RING; j++) {
      const p = i * RING + j;
      const q = i * RING + ((j + 1) % RING);
      vlakken.push(p, q, p + RING, q, q + RING, p + RING);
    }
  }
  const eind = (sneden.length - 1) * RING;
  for (let j = 0; j < RING; j++) {
    const volgende = (j + 1) % RING;
    vlakken.push(kopVoor, volgende, j);
    vlakken.push(kopAchter, eind + j, eind + volgende);
  }

  const vorm = new BufferGeometry();
  vorm.setAttribute("position", new Float32BufferAttribute(punten, 3));
  vorm.setIndex(vlakken);
  vorm.computeVertexNormals();
  return vorm;
}
