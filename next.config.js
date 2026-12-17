/** @type {import('next').NextConfig} */

// Nodig zolang authDomain niet naar het eigen domein geflipt is: signInWithRedirect
// (de terugval op mobiel) stuurt de gebruiker langs /__/auth/*.
const firebaseProject = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;

// Met een Moodle-koppeling (MOODLE_URL) mogen alleen Open E-lab zelf en die Moodle de app in
// een iframe tonen. Zonder MOODLE_URL is er geen beperking. Next legt dit vast bij het
// bouwen: zet MOODLE_URL dus ook in de bouwomgeving.
const moodle = (process.env.MOODLE_URL || "").trim().replace(/\/+$/, "");

const nextConfig = {
  reactStrictMode: true,
  // Voor lichte Docker-images (Dockerfile zet STANDALONE=1).
  ...(process.env.STANDALONE === "1" ? { output: "standalone" } : {}),
  // Een tweede dev-server in dezelfde map (bv. de LTI-proef op poort 3020) krijgt een eigen
  // buildmap; twee servers op één .next blokkeren elkaar.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  async headers() {
    if (!moodle) return [];
    return [
      {
        source: "/:path*",
        headers: [{ key: "Content-Security-Policy", value: `frame-ancestors 'self' ${moodle}` }],
      },
    ];
  },
  async rewrites() {
    if (!firebaseProject) return [];
    return [
      {
        source: "/__/auth/:path*",
        destination: `https://${firebaseProject}.firebaseapp.com/__/auth/:path*`,
      },
    ];
  },
};

module.exports = nextConfig;
