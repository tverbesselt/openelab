import { createContext } from "react";

/**
 * Ziet deze gebruiker ook wat uit staat maar open is voor testers? AuthProvider vult dit in,
 * useInstellingen() leest het. Apart, omdat AuthProvider zelf de instellingen nodig heeft
 * (de toegang): zo hangen de twee providers niet in een kring van elkaar af.
 */
export const TesterContext = createContext(false);
