// Los bestand om dezelfde reden als weergaveScript.ts: de layout is een servercomponent en
// moet de tekst van het script krijgen, geen verwijzing naar een clientmodule.

/**
 * Staat Open E-lab ingesloten, bijvoorbeeld in een Moodle-cursus? Dan krijgt <html> het
 * kenmerk data-inbed, nog vóór de eerste tekening. De CSS verbergt dan de kop- en
 * voettekst, zodat er niets verspringt. Ook `?inbed=1` zet de modus aan, handig om hem
 * buiten een iframe te bekijken.
 */
export const INBED_SCRIPT = `
(function () {
  try {
    var inIframe = window.self !== window.top;
    var gevraagd = /[?&]inbed=1(&|$)/.test(window.location.search);
    if (inIframe || gevraagd) document.documentElement.setAttribute("data-inbed", "");
  } catch (e) {
    // window.top weigeren gebeurt alleen in een iframe: dan staan we dus ingesloten.
    document.documentElement.setAttribute("data-inbed", "");
  }
})();
`;
