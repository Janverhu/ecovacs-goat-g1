/**
 * Ecovacs GOAT Card
 * -----------------
 * No-build Lovelace card for the ECOVACS GOAT mower integration.
 *
 * YAML usage (every option is optional; the card finds the GOAT mower and the
 * sensors on its device by themselves, and a value set here wins):
 *   type: custom:ecovacs-goat-card
 *   entity: lawn_mower.mower
 *   battery_entity: sensor.mower_battery_level
 *   area_entity: sensor.mower_mowing_area
 *   progress_entity: sensor.mower_mowing_progress
 *   error_entity: sensor.mower_error
 *   map_entity: sensor.mower_live_map
 *   direction_entity: number.mower_cut_direction
 *   stop_button: button.mower_stop_mowing
 */

const DEFAULT_CONFIG = {
  entity: "lawn_mower.mower",
  battery_entity: "sensor.mower_battery_level",
  area_entity: "sensor.mower_mowing_area",
  progress_entity: "sensor.mower_mowing_progress",
  error_entity: "sensor.mower_error",
  map_entity: "sensor.mower_live_map",
  map_static_url: "/local/ecovacs_goat/map-info.json?v=202604272002",
  direction_entity: "number.mower_cut_direction",
  stop_button: "button.mower_end_mowing",
  name: "Mower",
};

const INTEGRATION_DOMAIN = "ecovacs_goat_g1";
// Entity ids follow "<device>_<name>", so the ending finds each sensor on the
// mower's device. The stop button was named "End mowing" before "Stop mowing".
const ROLE_ENTITY_ENDINGS = {
  battery_entity: ["sensor", ["_battery_level"]],
  area_entity: ["sensor", ["_mowing_area"]],
  progress_entity: ["sensor", ["_mowing_progress"]],
  error_entity: ["sensor", ["_error"]],
  map_entity: ["sensor", ["_live_map"]],
  direction_entity: ["number", ["_cut_direction"]],
  stop_button: ["button", ["_stop_mowing", "_end_mowing"]],
};

const CARD_FORMAT_VERSION = "rounded-summary-v2";
const LIVE_STREAM_KEEPALIVE_MS = 65000;
const KEEPALIVE_DURATION_SECONDS = 600;
const KEEPALIVE_COUNTDOWN_TICK_MS = 1000;

const STATE_META = {
  mowing: { label: "mowing", className: "active", icon: "mdi:robot-mower" },
  paused: { label: "paused", className: "paused", icon: "mdi:pause-circle" },
  docked: { label: "docked", className: "docked", icon: "mdi:home-lightning-bolt" },
  returning: { label: "returning", className: "returning", icon: "mdi:home-import-outline" },
  idle: { label: "idle", className: "paused", icon: "mdi:map-marker-alert-outline" },
  error: { label: "error", className: "error", icon: "mdi:alert-circle" },
  unavailable: { label: "unavailable", className: "muted", icon: "mdi:cloud-alert" },
  unknown: { label: "unknown", className: "muted", icon: "mdi:help-circle" },
};

// Card strings for the official EU languages. English is the fallback.
// hass.locale.language picks the table; a missing language uses English.
const I18N = {
  en: {
    mowing: "Mowing",
    paused: "Paused",
    docked: "Docked",
    returning: "Returning",
    idle: "Idle",
    error: "Error",
    unavailable: "Unavailable",
    unknown: "Unknown",
    mower: "Mower",
    mowing_area: "Mowing area",
    progress: "Progress",
    battery: "Battery",
    start: "Start",
    pause: "Pause",
    resume: "Resume",
    end: "End",
    dock: "Dock",
    cancel_dock: "Cancel Dock",
    keepalive: "Keepalive",
    keepalive_help: "Ask the mower for faster map updates, as if its map is open in the ECOVACS app. Press again to stop.",
    keepalive_stop: "Stop the faster map updates.",
    cut_direction: "Cut direction",
    waiting_for_map: "Waiting for live map data",
    live_map_label: "Live mower map",
    start_failed: "Mower did not start mowing.",
    pause_failed: "Mower did not pause.",
    end_failed: "Mower did not end mowing.",
    dock_failed: "Mower did not start returning to dock.",
    cancel_dock_failed: "Mower did not cancel docking.",
    keepalive_failed: "Could not start mower keepalive.",
    cut_direction_timeout: "Cut direction did not change to {value} degrees.",
    cut_direction_rejected: "Could not set cut direction to {value} degrees.",
  },
  bg: {
    mowing: "Коси",
    paused: "На пауза",
    docked: "В станцията",
    returning: "Връща се",
    idle: "Готова",
    error: "Грешка",
    unavailable: "Недостъпна",
    unknown: "Неизвестно",
    mower: "Косачка",
    mowing_area: "Площ",
    progress: "Напредък",
    battery: "Батерия",
    start: "Старт",
    pause: "Пауза",
    resume: "Продължи",
    end: "Край",
    dock: "Станция",
    cancel_dock: "Отказ на връщането",
    keepalive: "Карта на живо",
    keepalive_help: "Пита за позицията по-често, сякаш картата е отворена в приложението ECOVACS. Натиснете отново, за да спре.",
    keepalive_stop: "Спиране на по-бързите обновявания на картата.",
    cut_direction: "Посока на косене",
    waiting_for_map: "Изчакване на картата",
    live_map_label: "Карта на косачката на живо",
    start_failed: "Косачката не започна да коси.",
    pause_failed: "Косачката не влезе в пауза.",
    end_failed: "Косачката не прекрати косенето.",
    dock_failed: "Косачката не тръгна обратно към станцията.",
    cancel_dock_failed: "Връщането към станцията не беше отменено.",
    keepalive_failed: "По-бързите обновявания не можаха да се пуснат.",
    cut_direction_timeout: "Посоката на косене не се смени на {value} градуса.",
    cut_direction_rejected: "Посоката на косене не можа да се зададе на {value} градуса.",
  },
  cs: {
    mowing: "Seká",
    paused: "Pozastaveno",
    docked: "Ve stanici",
    returning: "Vrací se",
    idle: "Připraveno",
    error: "Chyba",
    unavailable: "Nedostupné",
    unknown: "Neznámé",
    mower: "Sekačka",
    mowing_area: "Plocha",
    progress: "Průběh",
    battery: "Baterie",
    start: "Start",
    pause: "Pauza",
    resume: "Pokračovat",
    end: "Ukončit",
    dock: "Stanice",
    cancel_dock: "Zrušit návrat",
    keepalive: "Živá mapa",
    keepalive_help: "Ptá se na polohu častěji, jako když je mapa otevřená v aplikaci ECOVACS. Dalším stiskem se zastaví.",
    keepalive_stop: "Zastavit rychlejší aktualizace mapy.",
    cut_direction: "Směr sečení",
    waiting_for_map: "Čeká se na mapu",
    live_map_label: "Živá mapa sekačky",
    start_failed: "Sekačka nezačala sekat.",
    pause_failed: "Sekačka se nepozastavila.",
    end_failed: "Sekačka sečení neukončila.",
    dock_failed: "Sekačka nevyjela zpět do stanice.",
    cancel_dock_failed: "Návrat do stanice nebyl zrušen.",
    keepalive_failed: "Rychlejší aktualizace mapy se nepodařilo spustit.",
    cut_direction_timeout: "Směr sečení se nezměnil na {value} stupňů.",
    cut_direction_rejected: "Směr sečení se nepodařilo nastavit na {value} stupňů.",
  },
  da: {
    mowing: "Klipper",
    paused: "På pause",
    docked: "I stationen",
    returning: "Vender tilbage",
    idle: "Klar",
    error: "Fejl",
    unavailable: "Ikke tilgængelig",
    unknown: "Ukendt",
    mower: "Klipper",
    mowing_area: "Areal",
    progress: "Forløb",
    battery: "Batteri",
    start: "Start",
    pause: "Pause",
    resume: "Fortsæt",
    end: "Afslut",
    dock: "Station",
    cancel_dock: "Annuller hjemkørsel",
    keepalive: "Livekort",
    keepalive_help: "Beder oftere om positionen, som om kortet er åbent i ECOVACS-appen. Tryk igen for at stoppe.",
    keepalive_stop: "Stop de hurtigere kortopdateringer.",
    cut_direction: "Klipperetning",
    waiting_for_map: "Venter på kortet",
    live_map_label: "Livekort for klipperen",
    start_failed: "Klipperen begyndte ikke at klippe.",
    pause_failed: "Klipperen gik ikke på pause.",
    end_failed: "Klipperen afsluttede ikke klipningen.",
    dock_failed: "Klipperen begyndte ikke at køre hjem til stationen.",
    cancel_dock_failed: "Hjemkørslen blev ikke annulleret.",
    keepalive_failed: "Det var ikke muligt at bede om hurtigere opdateringer.",
    cut_direction_timeout: "Klipperetningen blev ikke ændret til {value} grader.",
    cut_direction_rejected: "Klipperetningen kunne ikke sættes til {value} grader.",
  },
  de: {
    mowing: "Mäht",
    paused: "Pausiert",
    docked: "In der Station",
    returning: "Fährt zurück",
    idle: "Bereit",
    error: "Fehler",
    unavailable: "Nicht verfügbar",
    unknown: "Unbekannt",
    mower: "Mähroboter",
    mowing_area: "Mähfläche",
    progress: "Fortschritt",
    battery: "Akku",
    start: "Start",
    pause: "Pause",
    resume: "Fortsetzen",
    end: "Beenden",
    dock: "Zur Station",
    cancel_dock: "Rückkehr abbrechen",
    keepalive: "Live halten",
    keepalive_help: "Fordert schnellere Kartenupdates an, als wäre die Karte in der ECOVACS-App offen. Erneut drücken, um zu beenden.",
    keepalive_stop: "Schnellere Kartenupdates beenden.",
    cut_direction: "Mährichtung",
    waiting_for_map: "Warte auf Live-Kartendaten",
    live_map_label: "Live-Karte des Mähroboters",
    start_failed: "Der Mähroboter hat nicht mit dem Mähen begonnen.",
    pause_failed: "Der Mähroboter wurde nicht pausiert.",
    end_failed: "Der Mähroboter hat das Mähen nicht beendet.",
    dock_failed: "Der Mähroboter ist nicht zur Station zurückgefahren.",
    cancel_dock_failed: "Die Rückkehr zur Station wurde nicht abgebrochen.",
    keepalive_failed: "Live-Verbindung zum Mähroboter konnte nicht gestartet werden.",
    cut_direction_timeout: "Mährichtung hat sich nicht auf {value} Grad geändert.",
    cut_direction_rejected: "Mährichtung konnte nicht auf {value} Grad gesetzt werden.",
  },
  el: {
    mowing: "Κουρεύει",
    paused: "Σε παύση",
    docked: "Στη βάση",
    returning: "Επιστρέφει",
    idle: "Έτοιμο",
    error: "Σφάλμα",
    unavailable: "Μη διαθέσιμο",
    unknown: "Άγνωστο",
    mower: "Χλοοκοπτικό",
    mowing_area: "Επιφάνεια",
    progress: "Πρόοδος",
    battery: "Μπαταρία",
    start: "Έναρξη",
    pause: "Παύση",
    resume: "Συνέχεια",
    end: "Τέλος",
    dock: "Βάση",
    cancel_dock: "Ακύρωση επιστροφής",
    keepalive: "Ζωντανός χάρτης",
    keepalive_help: "Ζητά τη θέση πιο συχνά, σαν ο χάρτης να είναι ανοιχτός στην εφαρμογή ECOVACS. Πατήστε ξανά για διακοπή.",
    keepalive_stop: "Διακοπή των γρήγορων ενημερώσεων χάρτη.",
    cut_direction: "Κατεύθυνση κοπής",
    waiting_for_map: "Αναμονή για τον χάρτη",
    live_map_label: "Ζωντανός χάρτης του χλοοκοπτικού",
    start_failed: "Το χλοοκοπτικό δεν άρχισε να κουρεύει.",
    pause_failed: "Το χλοοκοπτικό δεν μπήκε σε παύση.",
    end_failed: "Το χλοοκοπτικό δεν τερμάτισε το κούρεμα.",
    dock_failed: "Το χλοοκοπτικό δεν ξεκίνησε την επιστροφή στη βάση.",
    cancel_dock_failed: "Η επιστροφή στη βάση δεν ακυρώθηκε.",
    keepalive_failed: "Δεν ήταν δυνατή η αίτηση πιο γρήγορων ενημερώσεων.",
    cut_direction_timeout: "Η κατεύθυνση κοπής δεν άλλαξε σε {value} μοίρες.",
    cut_direction_rejected: "Δεν ήταν δυνατή η ρύθμιση της κατεύθυνσης κοπής στις {value} μοίρες.",
  },
  es: {
    mowing: "Cortando",
    paused: "En pausa",
    docked: "En la base",
    returning: "Volviendo",
    idle: "Listo",
    error: "Error",
    unavailable: "No disponible",
    unknown: "Desconocido",
    mower: "Robot cortacésped",
    mowing_area: "Superficie",
    progress: "Progreso",
    battery: "Batería",
    start: "Iniciar",
    pause: "Pausa",
    resume: "Reanudar",
    end: "Terminar",
    dock: "Base",
    cancel_dock: "Cancelar regreso",
    keepalive: "Mapa en directo",
    keepalive_help: "Pide la posición más a menudo, como si el mapa estuviera abierto en la aplicación ECOVACS. Púlsalo otra vez para parar.",
    keepalive_stop: "Parar las actualizaciones rápidas del mapa.",
    cut_direction: "Dirección de corte",
    waiting_for_map: "Esperando el mapa",
    live_map_label: "Mapa en directo del robot",
    start_failed: "El robot no ha empezado a cortar.",
    pause_failed: "El robot no se ha puesto en pausa.",
    end_failed: "El robot no ha terminado el corte.",
    dock_failed: "El robot no ha vuelto hacia la base.",
    cancel_dock_failed: "No se ha cancelado el regreso a la base.",
    keepalive_failed: "No se han podido pedir actualizaciones más rápidas.",
    cut_direction_timeout: "La dirección de corte no ha pasado a {value} grados.",
    cut_direction_rejected: "No se ha podido poner la dirección de corte en {value} grados.",
  },
  et: {
    mowing: "Niidab",
    paused: "Peatatud",
    docked: "Jaamas",
    returning: "Naaseb",
    idle: "Valmis",
    error: "Viga",
    unavailable: "Pole saadaval",
    unknown: "Teadmata",
    mower: "Niiduk",
    mowing_area: "Pindala",
    progress: "Edenemine",
    battery: "Aku",
    start: "Käivita",
    pause: "Paus",
    resume: "Jätka",
    end: "Lõpeta",
    dock: "Jaam",
    cancel_dock: "Tühista naasmine",
    keepalive: "Reaalajas kaart",
    keepalive_help: "Küsib asukohta sagedamini, justkui oleks kaart ECOVACSi rakenduses avatud. Peatamiseks vajutage uuesti.",
    keepalive_stop: "Peata kiiremad kaardivärskendused.",
    cut_direction: "Niitmissuund",
    waiting_for_map: "Ootan kaarti",
    live_map_label: "Niiduki reaalajas kaart",
    start_failed: "Niiduk ei hakanud niitma.",
    pause_failed: "Niidukit ei peatatud.",
    end_failed: "Niiduk ei lõpetanud niitmist.",
    dock_failed: "Niiduk ei hakanud jaama tagasi minema.",
    cancel_dock_failed: "Naasmist jaama ei tühistatud.",
    keepalive_failed: "Kiiremaid värskendusi ei õnnestunud käivitada.",
    cut_direction_timeout: "Niitmissuund ei muutunud {value} kraadile.",
    cut_direction_rejected: "Niitmissuunda ei õnnestunud seada {value} kraadile.",
  },
  fi: {
    mowing: "Leikkaa",
    paused: "Tauolla",
    docked: "Asemassa",
    returning: "Palaa",
    idle: "Valmis",
    error: "Virhe",
    unavailable: "Ei käytettävissä",
    unknown: "Tuntematon",
    mower: "Leikkuri",
    mowing_area: "Ala",
    progress: "Eteneminen",
    battery: "Akku",
    start: "Käynnistä",
    pause: "Tauko",
    resume: "Jatka",
    end: "Lopeta",
    dock: "Asema",
    cancel_dock: "Peruuta paluu",
    keepalive: "Live-kartta",
    keepalive_help: "Pyytää sijaintia useammin, aivan kuin kartta olisi auki ECOVACS-sovelluksessa. Pysäytä painamalla uudelleen.",
    keepalive_stop: "Pysäytä nopeammat karttapäivitykset.",
    cut_direction: "Leikkuusuunta",
    waiting_for_map: "Odotetaan karttaa",
    live_map_label: "Leikkurin live-kartta",
    start_failed: "Leikkuri ei alkanut leikata.",
    pause_failed: "Leikkuri ei mennyt tauolle.",
    end_failed: "Leikkuri ei lopettanut leikkuuta.",
    dock_failed: "Leikkuri ei lähtenyt takaisin asemaan.",
    cancel_dock_failed: "Paluuta asemaan ei peruttu.",
    keepalive_failed: "Nopeampia päivityksiä ei voitu pyytää.",
    cut_direction_timeout: "Leikkuusuunta ei vaihtunut {value} asteeseen.",
    cut_direction_rejected: "Leikkuusuuntaa ei voitu asettaa {value} asteeseen.",
  },
  fr: {
    mowing: "En tonte",
    paused: "En pause",
    docked: "À la station",
    returning: "Retour",
    idle: "Prêt",
    error: "Erreur",
    unavailable: "Indisponible",
    unknown: "Inconnu",
    mower: "Tondeuse",
    mowing_area: "Surface",
    progress: "Progression",
    battery: "Batterie",
    start: "Démarrer",
    pause: "Pause",
    resume: "Reprendre",
    end: "Terminer",
    dock: "Station",
    cancel_dock: "Annuler le retour",
    keepalive: "Carte en direct",
    keepalive_help: "Demande la position plus souvent, comme si la carte était ouverte dans l'application ECOVACS. Appuyez encore pour arrêter.",
    keepalive_stop: "Arrêter les mises à jour rapides de la carte.",
    cut_direction: "Sens de coupe",
    waiting_for_map: "En attente de la carte",
    live_map_label: "Carte en direct de la tondeuse",
    start_failed: "La tondeuse n'a pas commencé à tondre.",
    pause_failed: "La tondeuse ne s'est pas mise en pause.",
    end_failed: "La tondeuse n'a pas terminé la tonte.",
    dock_failed: "La tondeuse n'est pas repartie vers la station.",
    cancel_dock_failed: "Le retour à la station n'a pas été annulé.",
    keepalive_failed: "Impossible de demander des mises à jour plus rapides.",
    cut_direction_timeout: "Le sens de coupe n'est pas passé à {value} degrés.",
    cut_direction_rejected: "Impossible de régler le sens de coupe sur {value} degrés.",
  },
  ga: {
    mowing: "Ag lomairt",
    paused: "Ar sos",
    docked: "Sa stáisiún",
    returning: "Ag filleadh",
    idle: "Réidh",
    error: "Earráid",
    unavailable: "Níl sé ar fáil",
    unknown: "Anaithnid",
    mower: "Lomairé",
    mowing_area: "Achar",
    progress: "Dul chun cinn",
    battery: "Ceallra",
    start: "Tosaigh",
    pause: "Sos",
    resume: "Atosaigh",
    end: "Críochnaigh",
    dock: "Stáisiún",
    cancel_dock: "Cealaigh an filleadh",
    keepalive: "Léarscáil bheo",
    keepalive_help: "Iarrann sé an suíomh níos minice, amhail is go bhfuil an léarscáil oscailte san aip ECOVACS. Brúigh arís chun stopadh.",
    keepalive_stop: "Stop na nuashonruithe mapa níos tapa.",
    cut_direction: "Treo gearrtha",
    waiting_for_map: "Ag fanacht leis an léarscáil",
    live_map_label: "Léarscáil bheo an lomairé",
    start_failed: "Níor thosaigh an lomairé ag lomairt.",
    pause_failed: "Níor cuireadh an lomairé ar sos.",
    end_failed: "Níor chríochnaigh an lomairé an lomairt.",
    dock_failed: "Níor thosaigh an lomairé ag filleadh ar an stáisiún.",
    cancel_dock_failed: "Níor cealaíodh an filleadh ar an stáisiún.",
    keepalive_failed: "Níorbh fhéidir nuashonruithe níos tapa a iarraidh.",
    cut_direction_timeout: "Níor athraigh an treo gearrtha go {value} céim.",
    cut_direction_rejected: "Níorbh fhéidir an treo gearrtha a shocrú ar {value} céim.",
  },
  hr: {
    mowing: "Kosi",
    paused: "Pauzirano",
    docked: "U stanici",
    returning: "Vraća se",
    idle: "Spremna",
    error: "Pogreška",
    unavailable: "Nedostupno",
    unknown: "Nepoznato",
    mower: "Kosilica",
    mowing_area: "Površina",
    progress: "Napredak",
    battery: "Baterija",
    start: "Pokreni",
    pause: "Pauza",
    resume: "Nastavi",
    end: "Završi",
    dock: "Stanica",
    cancel_dock: "Odustani od povratka",
    keepalive: "Karta uživo",
    keepalive_help: "Češće traži položaj, kao da je karta otvorena u aplikaciji ECOVACS. Pritisnite ponovno za zaustavljanje.",
    keepalive_stop: "Zaustavi brža osvježavanja karte.",
    cut_direction: "Smjer košnje",
    waiting_for_map: "Čeka se karta",
    live_map_label: "Karta kosilice uživo",
    start_failed: "Kosilica nije počela kositi.",
    pause_failed: "Kosilica nije pauzirana.",
    end_failed: "Kosilica nije završila košnju.",
    dock_failed: "Kosilica nije krenula natrag u stanicu.",
    cancel_dock_failed: "Povratak u stanicu nije otkazan.",
    keepalive_failed: "Brža osvježavanja nisu se mogla pokrenuti.",
    cut_direction_timeout: "Smjer košnje nije promijenjen na {value} stupnjeva.",
    cut_direction_rejected: "Smjer košnje nije se mogao postaviti na {value} stupnjeva.",
  },
  hu: {
    mowing: "Nyír",
    paused: "Szüneteltetve",
    docked: "A töltőn",
    returning: "Visszatér",
    idle: "Kész",
    error: "Hiba",
    unavailable: "Nem érhető el",
    unknown: "Ismeretlen",
    mower: "Fűnyíró",
    mowing_area: "Terület",
    progress: "Állapot",
    battery: "Akku",
    start: "Indítás",
    pause: "Szünet",
    resume: "Folytatás",
    end: "Befejezés",
    dock: "Töltő",
    cancel_dock: "Visszatérés megszakítása",
    keepalive: "Élő térkép",
    keepalive_help: "Gyakrabban kéri a helyzetet, mintha a térkép nyitva lenne az ECOVACS alkalmazásban. Újra megnyomva leáll.",
    keepalive_stop: "A gyorsabb térképfrissítés leállítása.",
    cut_direction: "Vágás iránya",
    waiting_for_map: "Várakozás a térképre",
    live_map_label: "A fűnyíró élő térképe",
    start_failed: "A fűnyíró nem kezdte el a nyírást.",
    pause_failed: "A fűnyíró nem állt szünetre.",
    end_failed: "A fűnyíró nem fejezte be a nyírást.",
    dock_failed: "A fűnyíró nem indult vissza a töltőre.",
    cancel_dock_failed: "A visszatérés a töltőre nem lett megszakítva.",
    keepalive_failed: "A gyorsabb frissítést nem sikerült elindítani.",
    cut_direction_timeout: "A vágás iránya nem váltott {value} fokra.",
    cut_direction_rejected: "A vágás irányát nem sikerült {value} fokra állítani.",
  },
  it: {
    mowing: "In taglio",
    paused: "In pausa",
    docked: "Alla base",
    returning: "In rientro",
    idle: "Pronto",
    error: "Errore",
    unavailable: "Non disponibile",
    unknown: "Sconosciuto",
    mower: "Tagliaerba",
    mowing_area: "Superficie",
    progress: "Avanzamento",
    battery: "Batteria",
    start: "Avvia",
    pause: "Pausa",
    resume: "Riprendi",
    end: "Termina",
    dock: "Base",
    cancel_dock: "Annulla il rientro",
    keepalive: "Mappa in diretta",
    keepalive_help: "Chiede la posizione più spesso, come se la mappa fosse aperta nell'app ECOVACS. Premi di nuovo per fermare.",
    keepalive_stop: "Ferma gli aggiornamenti rapidi della mappa.",
    cut_direction: "Direzione di taglio",
    waiting_for_map: "In attesa della mappa",
    live_map_label: "Mappa in diretta del tagliaerba",
    start_failed: "Il tagliaerba non ha iniziato a tagliare.",
    pause_failed: "Il tagliaerba non è andato in pausa.",
    end_failed: "Il tagliaerba non ha terminato il taglio.",
    dock_failed: "Il tagliaerba non è rientrato verso la base.",
    cancel_dock_failed: "Il rientro alla base non è stato annullato.",
    keepalive_failed: "Impossibile chiedere aggiornamenti più rapidi.",
    cut_direction_timeout: "La direzione di taglio non è passata a {value} gradi.",
    cut_direction_rejected: "Impossibile impostare la direzione di taglio su {value} gradi.",
  },
  lt: {
    mowing: "Pjauna",
    paused: "Pristabdyta",
    docked: "Stotelėje",
    returning: "Grįžta",
    idle: "Paruošta",
    error: "Klaida",
    unavailable: "Nepasiekiama",
    unknown: "Nežinoma",
    mower: "Vejapjovė",
    mowing_area: "Plotas",
    progress: "Eiga",
    battery: "Akumuliatorius",
    start: "Pradėti",
    pause: "Pauzė",
    resume: "Tęsti",
    end: "Baigti",
    dock: "Stotelė",
    cancel_dock: "Atšaukti grįžimą",
    keepalive: "Tiesioginis žemėlapis",
    keepalive_help: "Dažniau klausia padėties, tarsi žemėlapis būtų atidarytas ECOVACS programoje. Paspauskite dar kartą, kad sustabdytumėte.",
    keepalive_stop: "Sustabdyti spartesnius žemėlapio naujinimus.",
    cut_direction: "Pjovimo kryptis",
    waiting_for_map: "Laukiama žemėlapio",
    live_map_label: "Vejapjovės tiesioginis žemėlapis",
    start_failed: "Vejapjovė nepradėjo pjauti.",
    pause_failed: "Vejapjovė nebuvo pristabdyta.",
    end_failed: "Vejapjovė nebaigė pjovimo.",
    dock_failed: "Vejapjovė nepajudėjo atgal į stotelę.",
    cancel_dock_failed: "Grįžimas į stotelę nebuvo atšauktas.",
    keepalive_failed: "Spartesnių naujinimų nepavyko įjungti.",
    cut_direction_timeout: "Pjovimo kryptis nepasikeitė į {value} laipsnius.",
    cut_direction_rejected: "Pjovimo krypties nepavyko nustatyti į {value} laipsnius.",
  },
  lv: {
    mowing: "Pļauj",
    paused: "Pauzēta",
    docked: "Stacijā",
    returning: "Atgriežas",
    idle: "Gatava",
    error: "Kļūda",
    unavailable: "Nav pieejama",
    unknown: "Nezināms",
    mower: "Pļāvējs",
    mowing_area: "Platība",
    progress: "Progress",
    battery: "Akumulators",
    start: "Sākt",
    pause: "Pauze",
    resume: "Turpināt",
    end: "Beigt",
    dock: "Stacija",
    cancel_dock: "Atcelt atgriešanos",
    keepalive: "Tiešraides karte",
    keepalive_help: "Biežāk prasa atrašanās vietu, it kā karte būtu atvērta ECOVACS lietotnē. Nospiediet vēlreiz, lai apturētu.",
    keepalive_stop: "Apturēt ātrākos kartes atjauninājumus.",
    cut_direction: "Pļaušanas virziens",
    waiting_for_map: "Gaida karti",
    live_map_label: "Pļāvēja tiešraides karte",
    start_failed: "Pļāvējs nesāka pļaut.",
    pause_failed: "Pļāvējs netika pauzēts.",
    end_failed: "Pļāvējs nepabeidza pļaušanu.",
    dock_failed: "Pļāvējs nesāka atgriezties stacijā.",
    cancel_dock_failed: "Atgriešanās stacijā netika atcelta.",
    keepalive_failed: "Ātrākos atjauninājumus neizdevās ieslēgt.",
    cut_direction_timeout: "Pļaušanas virziens nemainījās uz {value} grādiem.",
    cut_direction_rejected: "Pļaušanas virzienu neizdevās iestatīt uz {value} grādiem.",
  },
  mt: {
    mowing: "Qed jaħsad",
    paused: "F'pawża",
    docked: "Fl-istazzjon",
    returning: "Qed jerġa' lura",
    idle: "Lest",
    error: "Żball",
    unavailable: "Mhux disponibbli",
    unknown: "Mhux magħruf",
    mower: "Robot tal-ħaxix",
    mowing_area: "Erja",
    progress: "Progress",
    battery: "Batterija",
    start: "Ibda",
    pause: "Pawża",
    resume: "Kompli",
    end: "Temm",
    dock: "Stazzjon",
    cancel_dock: "Ikkanċella r-ritorn",
    keepalive: "Mappa diretta",
    keepalive_help: "Jitlob il-pożizzjoni aktar spiss, bħallikieku l-mappa miftuħa fl-app tal-ECOVACS. Agħfas mill-ġdid biex tieqaf.",
    keepalive_stop: "Waqqaf l-aġġornamenti aktar mgħaġġla tal-mappa.",
    cut_direction: "Direzzjoni tal-qtugħ",
    waiting_for_map: "Qed nistenna l-mappa",
    live_map_label: "Mappa diretta tar-robot",
    start_failed: "Ir-robot ma bediex jaħsad.",
    pause_failed: "Ir-robot ma waqafx.",
    end_failed: "Ir-robot ma temmx il-ħsad.",
    dock_failed: "Ir-robot ma bediex jerġa' lura lejn l-istazzjon.",
    cancel_dock_failed: "Ir-ritorn lejn l-istazzjon ma ġiex ikkanċellat.",
    keepalive_failed: "L-aġġornamenti aktar mgħaġġla ma setgħux jinbdew.",
    cut_direction_timeout: "Id-direzzjoni tal-qtugħ ma nbidlitx għal {value} gradi.",
    cut_direction_rejected: "Id-direzzjoni tal-qtugħ ma setgħetx tiġi ssettjata għal {value} gradi.",
  },
  nl: {
    mowing: "Maait",
    paused: "Gepauzeerd",
    docked: "Op het station",
    returning: "Keert terug",
    idle: "Klaar",
    error: "Fout",
    unavailable: "Niet beschikbaar",
    unknown: "Onbekend",
    mower: "Maaier",
    mowing_area: "Oppervlak",
    progress: "Voortgang",
    battery: "Accu",
    start: "Start",
    pause: "Pauze",
    resume: "Hervat",
    end: "Beëindigen",
    dock: "Station",
    cancel_dock: "Terugkeer annuleren",
    keepalive: "Live kaart",
    keepalive_help: "Vraagt vaker de positie op, alsof de kaart openstaat in de ECOVACS-app. Druk nog eens om te stoppen.",
    keepalive_stop: "Stop de snellere kaartupdates.",
    cut_direction: "Maairichting",
    waiting_for_map: "Wachten op de kaart",
    live_map_label: "Live kaart van de maaier",
    start_failed: "De maaier is niet begonnen met maaien.",
    pause_failed: "De maaier is niet gepauzeerd.",
    end_failed: "De maaier heeft het maaien niet beëindigd.",
    dock_failed: "De maaier is niet naar het station teruggegaan.",
    cancel_dock_failed: "De terugkeer naar het station is niet geannuleerd.",
    keepalive_failed: "Snellere kaartupdates konden niet worden gestart.",
    cut_direction_timeout: "De maairichting is niet gewijzigd naar {value} graden.",
    cut_direction_rejected: "De maairichting kon niet op {value} graden worden gezet.",
  },
  pl: {
    mowing: "Kosi",
    paused: "Wstrzymana",
    docked: "W stacji",
    returning: "Wraca",
    idle: "Gotowa",
    error: "Błąd",
    unavailable: "Niedostępna",
    unknown: "Nieznany",
    mower: "Kosiarka",
    mowing_area: "Powierzchnia",
    progress: "Postęp",
    battery: "Bateria",
    start: "Start",
    pause: "Pauza",
    resume: "Wznów",
    end: "Zakończ",
    dock: "Stacja",
    cancel_dock: "Anuluj powrót",
    keepalive: "Mapa na żywo",
    keepalive_help: "Pyta o pozycję częściej, tak jak przy otwartej mapie w aplikacji ECOVACS. Naciśnij ponownie, aby zatrzymać.",
    keepalive_stop: "Zatrzymaj szybsze aktualizacje mapy.",
    cut_direction: "Kierunek koszenia",
    waiting_for_map: "Oczekiwanie na mapę",
    live_map_label: "Mapa kosiarki na żywo",
    start_failed: "Kosiarka nie zaczęła kosić.",
    pause_failed: "Kosiarka nie została wstrzymana.",
    end_failed: "Kosiarka nie zakończyła koszenia.",
    dock_failed: "Kosiarka nie ruszyła z powrotem do stacji.",
    cancel_dock_failed: "Powrót do stacji nie został anulowany.",
    keepalive_failed: "Nie udało się włączyć szybszych aktualizacji mapy.",
    cut_direction_timeout: "Kierunek koszenia nie zmienił się na {value} stopni.",
    cut_direction_rejected: "Nie udało się ustawić kierunku koszenia na {value} stopni.",
  },
  pt: {
    mowing: "A cortar",
    paused: "Em pausa",
    docked: "Na base",
    returning: "A regressar",
    idle: "Pronto",
    error: "Erro",
    unavailable: "Indisponível",
    unknown: "Desconhecido",
    mower: "Corta-relva",
    mowing_area: "Área",
    progress: "Progresso",
    battery: "Bateria",
    start: "Iniciar",
    pause: "Pausa",
    resume: "Retomar",
    end: "Terminar",
    dock: "Base",
    cancel_dock: "Cancelar o regresso",
    keepalive: "Mapa em direto",
    keepalive_help: "Pede a posição mais vezes, como se o mapa estivesse aberto na aplicação ECOVACS. Prima outra vez para parar.",
    keepalive_stop: "Parar as atualizações rápidas do mapa.",
    cut_direction: "Direção de corte",
    waiting_for_map: "À espera do mapa",
    live_map_label: "Mapa em direto do corta-relva",
    start_failed: "O corta-relva não começou a cortar.",
    pause_failed: "O corta-relva não entrou em pausa.",
    end_failed: "O corta-relva não terminou o corte.",
    dock_failed: "O corta-relva não regressou para a base.",
    cancel_dock_failed: "O regresso à base não foi cancelado.",
    keepalive_failed: "Não foi possível pedir atualizações mais rápidas.",
    cut_direction_timeout: "A direção de corte não passou para {value} graus.",
    cut_direction_rejected: "Não foi possível definir a direção de corte para {value} graus.",
  },
  ro: {
    mowing: "Tunde",
    paused: "În pauză",
    docked: "În stație",
    returning: "Se întoarce",
    idle: "Gata",
    error: "Eroare",
    unavailable: "Indisponibil",
    unknown: "Necunoscut",
    mower: "Mașină de tuns",
    mowing_area: "Suprafață",
    progress: "Progres",
    battery: "Baterie",
    start: "Pornește",
    pause: "Pauză",
    resume: "Reia",
    end: "Oprește",
    dock: "Stație",
    cancel_dock: "Anulează întoarcerea",
    keepalive: "Hartă live",
    keepalive_help: "Cere poziția mai des, ca și cum harta ar fi deschisă în aplicația ECOVACS. Apăsați din nou pentru a opri.",
    keepalive_stop: "Opriți actualizările rapide ale hărții.",
    cut_direction: "Direcție de tăiere",
    waiting_for_map: "Se așteaptă harta",
    live_map_label: "Harta live a mașinii de tuns",
    start_failed: "Mașina de tuns nu a început să tundă.",
    pause_failed: "Mașina de tuns nu a intrat în pauză.",
    end_failed: "Mașina de tuns nu a oprit tunderea.",
    dock_failed: "Mașina de tuns nu a pornit înapoi spre stație.",
    cancel_dock_failed: "Întoarcerea la stație nu a fost anulată.",
    keepalive_failed: "Nu s-au putut cere actualizări mai rapide.",
    cut_direction_timeout: "Direcția de tăiere nu a trecut la {value} grade.",
    cut_direction_rejected: "Nu s-a putut seta direcția de tăiere la {value} grade.",
  },
  sk: {
    mowing: "Kosí",
    paused: "Pozastavené",
    docked: "V stanici",
    returning: "Vracia sa",
    idle: "Pripravené",
    error: "Chyba",
    unavailable: "Nedostupné",
    unknown: "Neznáme",
    mower: "Kosačka",
    mowing_area: "Plocha",
    progress: "Priebeh",
    battery: "Batéria",
    start: "Štart",
    pause: "Pauza",
    resume: "Pokračovať",
    end: "Ukončiť",
    dock: "Stanica",
    cancel_dock: "Zrušiť návrat",
    keepalive: "Živá mapa",
    keepalive_help: "Pýta sa na polohu častejšie, ako keď je mapa otvorená v aplikácii ECOVACS. Ďalším stlačením sa zastaví.",
    keepalive_stop: "Zastaviť rýchlejšie aktualizácie mapy.",
    cut_direction: "Smer kosenia",
    waiting_for_map: "Čaká sa na mapu",
    live_map_label: "Živá mapa kosačky",
    start_failed: "Kosačka nezačala kosiť.",
    pause_failed: "Kosačka sa nepozastavila.",
    end_failed: "Kosačka kosenie neukončila.",
    dock_failed: "Kosačka sa nevydala späť do stanice.",
    cancel_dock_failed: "Návrat do stanice nebol zrušený.",
    keepalive_failed: "Rýchlejšie aktualizácie mapy sa nepodarilo spustiť.",
    cut_direction_timeout: "Smer kosenia sa nezmenil na {value} stupňov.",
    cut_direction_rejected: "Smer kosenia sa nepodarilo nastaviť na {value} stupňov.",
  },
  sl: {
    mowing: "Kosi",
    paused: "Zaustavljeno",
    docked: "V postaji",
    returning: "Vrača se",
    idle: "Pripravljena",
    error: "Napaka",
    unavailable: "Ni na voljo",
    unknown: "Neznano",
    mower: "Kosilnica",
    mowing_area: "Površina",
    progress: "Napredek",
    battery: "Baterija",
    start: "Zaženi",
    pause: "Premor",
    resume: "Nadaljuj",
    end: "Končaj",
    dock: "Postaja",
    cancel_dock: "Prekliči vrnitev",
    keepalive: "Zemljevid v živo",
    keepalive_help: "Pogosteje vpraša za lego, kot da je zemljevid odprt v aplikaciji ECOVACS. Znova pritisnite za ustavitev.",
    keepalive_stop: "Ustavi hitrejše posodobitve zemljevida.",
    cut_direction: "Smer košnje",
    waiting_for_map: "Čakanje na zemljevid",
    live_map_label: "Zemljevid kosilnice v živo",
    start_failed: "Kosilnica ni začela kositi.",
    pause_failed: "Kosilnica se ni zaustavila.",
    end_failed: "Kosilnica ni končala košnje.",
    dock_failed: "Kosilnica se ni odpravila nazaj v postajo.",
    cancel_dock_failed: "Vrnitev v postajo ni bila preklicana.",
    keepalive_failed: "Hitrejših posodobitev ni bilo mogoče zagnati.",
    cut_direction_timeout: "Smer košnje se ni spremenila na {value} stopinj.",
    cut_direction_rejected: "Smeri košnje ni bilo mogoče nastaviti na {value} stopinj.",
  },
  sv: {
    mowing: "Klipper",
    paused: "Pausad",
    docked: "I stationen",
    returning: "Återvänder",
    idle: "Redo",
    error: "Fel",
    unavailable: "Inte tillgänglig",
    unknown: "Okänd",
    mower: "Klippare",
    mowing_area: "Yta",
    progress: "Förlopp",
    battery: "Batteri",
    start: "Starta",
    pause: "Pausa",
    resume: "Fortsätt",
    end: "Avsluta",
    dock: "Station",
    cancel_dock: "Avbryt återgång",
    keepalive: "Livekarta",
    keepalive_help: "Ber om positionen oftare, som om kartan är öppen i ECOVACS-appen. Tryck igen för att stoppa.",
    keepalive_stop: "Stoppa de snabbare kartuppdateringarna.",
    cut_direction: "Klippriktning",
    waiting_for_map: "Väntar på kartan",
    live_map_label: "Livekarta för klipparen",
    start_failed: "Klipparen började inte klippa.",
    pause_failed: "Klipparen pausades inte.",
    end_failed: "Klipparen avslutade inte klippningen.",
    dock_failed: "Klipparen började inte återvända till stationen.",
    cancel_dock_failed: "Återgången till stationen avbröts inte.",
    keepalive_failed: "Det gick inte att be om snabbare uppdateringar.",
    cut_direction_timeout: "Klippriktningen ändrades inte till {value} grader.",
    cut_direction_rejected: "Det gick inte att ställa in klippriktningen på {value} grader.",
  },
};

// O-series maps are millimetres. Below this span the card is zoomed onto the
// dock and the first few metres, which makes the marker jump. 8 m is enough
// to leave the dock without filling the card.
const MILLIMETRE_MIN_SPAN = 8000;
// A step shorter than this is noise, not the direction of travel.
const MILLIMETRE_HEADING_LOOKBACK = 800;

const ACTION_OUTCOMES = {
  start: {
    domain: "lawn_mower",
    service: "start_mowing",
    target: "entity",
    optimisticState: "mowing",
    expectedStates: ["mowing"],
    retryAfterMs: 5000,
    timeoutMs: 18000,
    failureMessage: "start_failed",
  },
  pause: {
    domain: "lawn_mower",
    service: "pause",
    target: "entity",
    optimisticState: "paused",
    expectedStates: ["paused"],
    retryAfterMs: 5000,
    timeoutMs: 18000,
    failureMessage: "pause_failed",
  },
  end: {
    domain: "button",
    service: "press",
    target: "stop_button",
    optimisticState: "idle",
    expectedStates: ["idle", "docked"],
    retryAfterMs: 5000,
    timeoutMs: 18000,
    failureMessage: "end_failed",
  },
  dock: {
    domain: "lawn_mower",
    service: "dock",
    target: "entity",
    optimisticState: "returning",
    expectedStates: ["docked"],
    settlingStates: ["returning"],
    retryAfterMs: 5000,
    timeoutMs: 240000,
    failureMessage: "dock_failed",
  },
  cancel_dock: {
    domain: "lawn_mower",
    service: "dock",
    target: "entity",
    optimisticState: "paused",
    expectedStates: ["paused", "mowing", "idle"],
    retryAfterMs: 5000,
    timeoutMs: 30000,
    failureMessage: "cancel_dock_failed",
  },
};

const STYLE = `
  :host {
    display: block;
  }
  ha-card {
    padding: 16px;
  }
  .header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }
  .title {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }
  .title h2 {
    margin: 0;
    font-size: 1.15rem;
    font-weight: 500;
  }
  .title ha-icon {
    color: var(--primary-color);
  }
  .chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    border-radius: 999px;
    padding: 4px 10px;
    font-size: 0.85rem;
    font-weight: 600;
    background: var(--secondary-background-color);
    color: var(--primary-text-color);
    white-space: nowrap;
  }
  .chip.active {
    background: var(--success-color, #43a047);
    color: #fff;
  }
  .chip.paused,
  .chip.returning {
    background: var(--warning-color, #f9a825);
    color: #111;
  }
  .chip.docked {
    background: var(--info-color, #0288d1);
    color: #fff;
  }
  .chip.error {
    background: var(--error-color, #d32f2f);
    color: #fff;
  }
  .chip.muted {
    color: var(--secondary-text-color);
  }
  .chip.pending {
    box-shadow: 0 0 0 2px rgba(255, 255, 255, 0.28) inset;
  }
  .summary {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;
    margin: 14px 0;
  }
  .metric {
    padding: 10px;
    border: 1px solid var(--divider-color);
    border-radius: 10px;
    background: var(--secondary-background-color);
  }
  .metric .label {
    color: var(--secondary-text-color);
    font-size: 0.78rem;
    margin-bottom: 4px;
  }
  .metric .value {
    font-size: 1.05rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .error-line {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    margin: 8px 0 12px;
    padding: 8px 10px;
    border-radius: 8px;
    background: rgba(211, 47, 47, 0.12);
    color: var(--error-color, #d32f2f);
  }
  .map {
    margin: 0 0 14px;
    border: 1px solid var(--divider-color);
    border-radius: 12px;
    overflow: hidden;
    background: var(--secondary-background-color);
  }
  .map-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 10px 12px;
    color: var(--secondary-text-color);
    font-size: 0.85rem;
  }
  .map-title {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: var(--primary-text-color);
    font-weight: 600;
  }
  .map svg {
    display: block;
    width: 100%;
    min-height: 300px;
    background: #dfe5ec;
  }
  .map-empty {
    padding: 20px 12px;
    color: var(--secondary-text-color);
    text-align: center;
  }
  .map-trail {
    fill: none;
    stroke: #b9ee98;
    stroke-width: 3;
    stroke-linecap: round;
    stroke-linejoin: round;
    opacity: 0.55;
  }
  .map-mowed-area {
    fill: #b9ee98;
    opacity: 0.55;
  }
  .map-garden {
    fill: #4f9a43;
    opacity: 0.9;
  }
  .map-obstacle {
    fill: #dfe5ec;
    opacity: 0.95;
  }
  .map-station {
    fill: #263847;
    stroke: #fff;
    stroke-width: 2;
  }
  .map-beacon {
    fill: #5772e8;
    stroke: #fff;
    stroke-width: 3;
  }
  .map-rtk-station {
    fill: #f5a623;
    stroke: #fff;
    stroke-width: 2;
  }
  .map-nogo {
    fill: rgba(229, 57, 53, 0.18);
    stroke: #e53935;
    stroke-width: 1.5;
    stroke-dasharray: 4 3;
  }
  .map-area {
    fill: #26a69a;
    stroke: #fff;
    stroke-width: 1.5;
  }
  .map-mower {
    fill: #2196f3;
    stroke: #fff;
    stroke-width: 2;
  }
  .actions {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 8px;
  }
  .direction {
    margin: 14px 0 0;
    padding: 10px;
    border: 1px solid var(--divider-color);
    border-radius: 10px;
    background: var(--secondary-background-color);
  }
  .direction-header {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 8px;
    color: var(--secondary-text-color);
    font-size: 0.85rem;
  }
  .direction-value {
    color: var(--primary-text-color);
    font-weight: 600;
  }
  .direction-presets {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 6px;
  }
  button {
    min-height: 46px;
    border: 0;
    border-radius: 10px;
    background: var(--secondary-background-color);
    color: var(--primary-text-color);
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    font: inherit;
    position: relative;
    transition:
      background-color 120ms ease,
      box-shadow 120ms ease,
      filter 120ms ease,
      opacity 120ms ease,
      transform 80ms ease;
  }
  button:active:not(:disabled) {
    filter: brightness(0.82);
    transform: translateY(1px) scale(0.98);
  }
  button.pending {
    box-shadow: inset 0 0 0 999px rgba(255, 255, 255, 0.18);
    filter: saturate(1.15);
  }
  button.pending::after {
    content: "";
    width: 10px;
    height: 10px;
    border: 2px solid currentColor;
    border-top-color: transparent;
    border-radius: 50%;
    animation: ecovacs-goat-spin 0.8s linear infinite;
  }
  @keyframes ecovacs-goat-spin {
    to {
      transform: rotate(360deg);
    }
  }
  .direction-presets button {
    min-height: 46px;
    padding: 8px 0;
    font-size: 0.95rem;
    font-weight: 600;
    line-height: 1;
  }
  .direction-presets button.selected {
    background: var(--primary-color);
    color: var(--text-primary-color);
    opacity: 1;
  }
  button.primary {
    background: var(--primary-color);
    color: var(--text-primary-color);
  }
  button.pause {
    background: var(--warning-color, #f9a825);
    color: #111;
  }
  button.stop {
    background: var(--error-color, #d32f2f);
    color: #fff;
  }
  button.keepalive-active {
    background: var(--primary-color);
    color: var(--text-primary-color);
  }
  button:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
  .warning {
    color: var(--error-color, #d32f2f);
    padding: 8px 0 0;
  }
  @media (max-width: 450px) {
    .summary {
      grid-template-columns: 1fr;
    }
    .actions {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .direction-presets {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
  }
`;

class EcovacsGoatCard extends HTMLElement {
  connectedCallback() {
    this._setupVisibilityTracking();
    this._maybeRequestLivePositionStream("card_connected");
  }

  disconnectedCallback() {
    window.clearInterval(this._liveStreamTimer);
    this._liveStreamTimer = null;
    window.clearInterval(this._keepaliveCountdownTimer);
    this._keepaliveCountdownTimer = null;
    if (this._visibilityHandler) {
      document.removeEventListener("visibilitychange", this._visibilityHandler);
      this._visibilityHandler = null;
    }
    if (this._intersectionObserver) {
      this._intersectionObserver.disconnect();
      this._intersectionObserver = null;
    }
  }

  static getStubConfig(hass) {
    const mower = Object.values(hass?.entities || {}).find(
      (entry) => entry.platform === INTEGRATION_DOMAIN && entry.entity_id.startsWith("lawn_mower.")
    );
    return mower ? { entity: mower.entity_id } : {};
  }

  setConfig(config) {
    this._userConfig = { ...config };
    this._resolvedRegistry = undefined;
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  set hass(hass) {
    this._hass = hass;
    this._resolveEntities();
    this._loadStaticMap();
    this._checkPendingOutcome();
    if (!this.config || !this.querySelector("ha-card")) {
      this.render();
      return;
    }
    const signature = this._nonMapSignature();
    if (signature === this._nonMapSignatureValue) {
      this._updateMapOnly();
      return;
    }
    this.render();
  }

  getCardSize() {
    return 4;
  }

  render() {
    if (!this.config || !this._hass) {
      return;
    }

    const mower = this._state(this.config.entity);
    const actualState = mower?.state || "unavailable";
    const state = this._displayState(actualState);
    const meta = STATE_META[state] || {
      label: this._label(state),
      className: "muted",
      icon: "mdi:robot-mower-outline",
    };
    const pendingAction = this._pendingAction?.key;
    const chipClass = `${meta.className}${pendingAction ? " pending" : ""}`;

    const area = this._state(this.config.area_entity);
    const progress = this._state(this.config.progress_entity);
    const battery = this._state(this.config.battery_entity);
    const error = this._state(this.config.error_entity);
    const direction = this._state(this.config.direction_entity);
    const map = this._state(this.config.map_entity);
    const unavailable = !mower || state === "unavailable";
    const returning = state === "returning";
    const mowing = state === "mowing";
    const paused = state === "paused";
    const docked = state === "docked";
    const errorState = state === "error";
    const primaryDisabled = unavailable || returning;
    const endDisabled = unavailable || returning || (!mowing && !paused && !errorState);
    const dockDisabled = unavailable || docked;
    const primaryAction = mowing ? "pause" : "start";
    const primaryLabel = mowing
      ? this._t("pause")
      : paused
        ? this._t("resume")
        : this._t("start");
    const primaryIcon = mowing ? "mdi:pause" : "mdi:play";
    const primaryClass = mowing ? "pause" : "primary";
    const dockLabel = returning ? this._t("cancel_dock") : this._t("dock");
    const dockIcon = returning ? "mdi:home-export-outline" : "mdi:home-import-outline";
    const dockAction = returning ? "cancel_dock" : "dock";
    const keepaliveRemaining = this._keepaliveRemainingSeconds();
    const keepaliveActive = keepaliveRemaining > 0;
    const keepaliveClass = keepaliveActive ? "keepalive-active" : "";
    const keepaliveIcon = keepaliveActive ? "mdi:timer-sand" : "mdi:access-point-network";
    const keepaliveLabel = keepaliveActive
      ? this._formatKeepaliveRemaining(keepaliveRemaining)
      : this._t("keepalive");
    const keepaliveTitle = this._t(keepaliveActive ? "keepalive_stop" : "keepalive_help");

    this.innerHTML = `
      <ha-card>
        <style>${STYLE}</style>
        <div class="header">
          <div class="title">
            <ha-icon icon="mdi:robot-mower-outline"></ha-icon>
            <h2>${this._escape(this.config.name || this._friendlyName(mower) || this._t("mower"))}</h2>
          </div>
          <div class="chip ${chipClass}">
            <ha-icon icon="${meta.icon}"></ha-icon>
            ${this._escape(this._t(meta.label))}
          </div>
        </div>

        <div class="summary">
          ${this._metric(this._t("mowing_area"), this._formatAreaState(area))}
          ${this._metric(this._t("progress"), this._formatRoundedState(progress))}
          ${this._metric(this._t("battery"), this._formatState(battery))}
        </div>

        ${this._errorLine(error)}

        <div class="map-slot">${this._mapPanel(map, state)}</div>

        <div class="actions">
          <button class="${this._buttonClass(primaryClass, primaryAction)}" data-action="${primaryAction}" ${primaryDisabled ? "disabled" : ""}>
            <ha-icon icon="${primaryIcon}"></ha-icon>
            <span>${primaryLabel}</span>
          </button>
          <button class="${this._buttonClass("stop", "end")}" data-action="end" ${endDisabled ? "disabled" : ""}>
            <ha-icon icon="mdi:stop"></ha-icon>
            <span>${this._t("end")}</span>
          </button>
          <button class="${this._buttonClass("", dockAction)}" data-action="${dockAction}" ${dockDisabled ? "disabled" : ""}>
            <ha-icon icon="${dockIcon}"></ha-icon>
            <span>${dockLabel}</span>
          </button>
          <button class="${this._buttonClass(keepaliveClass, "keepalive")}" data-action="keepalive" title="${this._escape(keepaliveTitle)}">
            <ha-icon icon="${keepaliveIcon}"></ha-icon>
            <span>${keepaliveLabel}</span>
          </button>
        </div>

        ${this._directionControl(direction)}
      </ha-card>
    `;

    this.querySelector('[data-action="start"]')?.addEventListener("click", () =>
      this._runStateAction("start")
    );
    this.querySelector('[data-action="pause"]')?.addEventListener("click", () =>
      this._runStateAction("pause")
    );
    this.querySelector('[data-action="end"]')?.addEventListener("click", () =>
      this._runStateAction("end")
    );
    this.querySelector('[data-action="dock"]')?.addEventListener("click", () =>
      this._runStateAction("dock")
    );
    this.querySelector('[data-action="cancel_dock"]')?.addEventListener("click", () =>
      this._runStateAction("cancel_dock")
    );
    this.querySelector('[data-action="keepalive"]')?.addEventListener("click", () =>
      this._runKeepaliveAction()
    );
    this.querySelectorAll("[data-direction]").forEach((button) =>
      button.addEventListener("click", () =>
        this._runDirectionAction(Number(button.dataset.direction))
      )
    );
    this._nonMapSignatureValue = this._nonMapSignature();
  }

  _state(entityId) {
    return entityId ? this._hass.states[entityId] : undefined;
  }

  _resolveEntities() {
    const registry = this._hass?.entities;
    if (!this._userConfig || !registry || registry === this._resolvedRegistry) {
      return;
    }
    this._resolvedRegistry = registry;
    const entries = Object.values(registry).filter(
      (entry) => entry.platform === INTEGRATION_DOMAIN
    );
    const resolved = { ...DEFAULT_CONFIG };
    resolved.entity =
      this._userConfig.entity ||
      (this._hass.states[DEFAULT_CONFIG.entity] ? DEFAULT_CONFIG.entity : undefined) ||
      entries.find((entry) => entry.entity_id.startsWith("lawn_mower."))?.entity_id ||
      DEFAULT_CONFIG.entity;
    const deviceId = registry[resolved.entity]?.device_id;
    if (deviceId) {
      const ownEntries = entries.filter((entry) => entry.device_id === deviceId);
      for (const [role, [domain, endings]] of Object.entries(ROLE_ENTITY_ENDINGS)) {
        const match = endings
          .map((ending) =>
            ownEntries.find(
              (entry) =>
                entry.entity_id.startsWith(`${domain}.`) && entry.entity_id.endsWith(ending)
            )
          )
          .find(Boolean);
        if (match) {
          resolved[role] = match.entity_id;
        }
      }
    }
    this.config = { ...resolved, ...this._userConfig };
  }

  _displayState(actualState) {
    if (
      this._pendingAction?.type === "state" &&
      this._pendingAction.optimisticState &&
      !this._stateOutcomeReached(this._pendingAction)
    ) {
      return this._pendingAction.optimisticState;
    }
    return actualState;
  }

  _buttonClass(baseClass, key) {
    return [baseClass, this._pendingAction?.key === key ? "pending" : ""]
      .filter(Boolean)
      .join(" ");
  }

  _nonMapSignature() {
    const entityState = (entityId) => {
      const state = this._state(entityId);
      return [
        entityId,
        state?.state,
        state?.attributes?.unit_of_measurement,
        state?.attributes?.description,
        state?.attributes?.friendly_name,
      ];
    };
    return JSON.stringify([
      CARD_FORMAT_VERSION,
      entityState(this.config.entity),
      entityState(this.config.area_entity),
      entityState(this.config.progress_entity),
      entityState(this.config.battery_entity),
      entityState(this.config.error_entity),
      entityState(this.config.direction_entity),
      this._pendingAction?.key,
      this._pendingAction?.optimisticState,
    ]);
  }

  _updateMapOnly() {
    const slot = this.querySelector(".map-slot");
    if (!slot) {
      this.render();
      return;
    }
    const mower = this._state(this.config.entity);
    const mowerState = this._displayState(mower?.state || "unavailable");
    const mapState = this._state(this.config.map_entity);
    const resolved = this._resolveMapData(mapState, mowerState);

    // Skip all DOM work when the underlying map data is unchanged. HA calls
    // `set hass` on every entity update, many of which never touch the map.
    const dataSignature = this._mapDataSignature(resolved, mowerState);
    if (dataSignature === this._lastMapDataSignature) {
      return;
    }

    const render = this._computeMapRender(resolved, mowerState);
    const svg = slot.querySelector("svg");
    // When only the dynamic layers changed (trail, mowed area, mower marker)
    // patch them in place instead of rebuilding the whole SVG. Tearing down
    // and recreating the SVG (and its background) on every frame is what
    // causes the visible flicker while mowing.
    if (
      render &&
      !render.empty &&
      svg &&
      render.structureSignature === this._lastMapStructureSignature &&
      this._patchMapSvg(svg, render)
    ) {
      this._lastMapDataSignature = dataSignature;
      return;
    }

    if (!render) {
      slot.innerHTML = "";
      this._lastMapStructureSignature = null;
    } else if (render.empty) {
      slot.innerHTML = `<div class="map"><div class="map-empty">${this._escape(this._t("waiting_for_map"))}</div></div>`;
      this._lastMapStructureSignature = null;
    } else {
      slot.innerHTML = `<div class="map">${this._buildMapSvgHtml(render)}</div>`;
      this._lastMapStructureSignature = render.structureSignature;
    }
    this._lastMapDataSignature = dataSignature;
  }

  _updateKeepaliveButton() {
    const button = this.querySelector('[data-action="keepalive"]');
    if (!button) {
      return;
    }
    const remaining = this._keepaliveRemainingSeconds();
    const active = remaining > 0;
    button.className = this._buttonClass(active ? "keepalive-active" : "", "keepalive");
    const icon = button.querySelector("ha-icon");
    if (icon) {
      icon.setAttribute("icon", active ? "mdi:timer-sand" : "mdi:access-point-network");
    }
    const label = button.querySelector("span");
    if (label) {
      label.textContent = active
        ? this._formatKeepaliveRemaining(remaining)
        : this._t("keepalive");
    }
    button.title = this._t(active ? "keepalive_stop" : "keepalive_help");
  }

  _runStateAction(key) {
    const outcome = ACTION_OUTCOMES[key];
    const entityId = outcome?.target ? this.config[outcome.target] : undefined;
    if (!outcome || !entityId) {
      return;
    }

    this._beginPendingAction({
      key,
      type: "state",
      domain: outcome.domain,
      service: outcome.service,
      entityId,
      optimisticState: outcome.optimisticState,
      expectedStates: outcome.expectedStates,
      settlingStates: outcome.settlingStates,
      alreadySatisfied: outcome.expectedStates?.includes(this._state(this.config.entity)?.state),
      retryAfterMs: outcome.retryAfterMs,
      timeoutMs: outcome.timeoutMs,
      failureMessage: outcome.failureMessage,
      attempts: 1,
    });
    this._callAction(outcome.domain, outcome.service, entityId)
      .then(() => {
        if (["start", "end", "dock", "cancel_dock"].includes(key)) {
          this._startKeepalive(`card_${key}`);
        }
      })
      .catch(() => this._failPendingAction(key, outcome.failureMessage));
  }

  _runDirectionAction(value) {
    if (!Number.isFinite(value) || !this.config.direction_entity) {
      return;
    }
    this._beginPendingAction({
      key: `direction-${value}`,
      type: "direction",
      domain: "number",
      service: "set_value",
      entityId: this.config.direction_entity,
      serviceData: { value },
      expectedValue: value,
      retryAfterMs: 5000,
      timeoutMs: 16000,
      failureMessage: "cut_direction_timeout",
      failureVars: { value },
      attempts: 1,
    });
    this._callAction("number", "set_value", this.config.direction_entity, { value }).catch(
      () => this._failPendingAction(`direction-${value}`, "cut_direction_rejected")
    );
  }

  _runKeepaliveAction() {
    if (this._keepaliveRemainingSeconds() > 0) {
      this._keepaliveUntil = 0;
      this._stopKeepaliveCountdown();
      this._maybeRequestLivePositionStream("card_keepalive_stop", true, 0, true)?.catch(
        () => {}
      );
      this.render();
      return;
    }
    this._startKeepalive("card_keepalive_button", true);
  }

  _startKeepalive(reason, surfaceErrors = false) {
    this._keepaliveUntil = Date.now() + KEEPALIVE_DURATION_SECONDS * 1000;
    this._startKeepaliveCountdown();
    const request = this._maybeRequestLivePositionStream(
      reason,
      true,
      KEEPALIVE_DURATION_SECONDS,
      surfaceErrors
    );
    request?.catch(() => {
      this._keepaliveUntil = 0;
      this._stopKeepaliveCountdown();
      this._showToast(this._t("keepalive_failed"));
      this.render();
    });
    this.render();
  }

  _beginPendingAction(action) {
    this._clearPendingAction();
    this._pendingAction = action;
    this.render();

    if (action.alreadySatisfied) {
      action.timeoutTimer = window.setTimeout(() => {
        if (this._pendingAction?.key === action.key) {
          this._clearPendingAction();
          this.render();
        }
      }, 900);
      return;
    }

    action.retryTimer = window.setTimeout(() => {
      if (!this._pendingAction || this._pendingAction.key !== action.key) {
        return;
      }
      if (
        this._pendingOutcomeReached(action) ||
        this._pendingActionIsSettling(action) ||
        action.attempts >= 2
      ) {
        return;
      }
      action.attempts += 1;
      this._callAction(action.domain, action.service, action.entityId, action.serviceData).catch(
        () => this._failPendingAction(action.key, action.failureMessage)
      );
    }, action.retryAfterMs);

    action.timeoutTimer = window.setTimeout(() => {
      if (!this._pendingAction || this._pendingAction.key !== action.key) {
        return;
      }
      if (this._pendingOutcomeReached(action)) {
        this._clearPendingAction();
        this.render();
        return;
      }
      this._failPendingAction(action.key, action.failureMessage);
    }, action.timeoutMs);
  }

  _checkPendingOutcome() {
    if (this._pendingAction && this._pendingOutcomeReached(this._pendingAction)) {
      this._clearPendingAction();
    }
  }

  _pendingOutcomeReached(action) {
    if (action.type === "state") {
      return this._stateOutcomeReached(action);
    }
    if (action.type === "direction") {
      return this._directionOutcomeReached(action);
    }
    return false;
  }

  _pendingActionIsSettling(action) {
    if (action.type !== "state") {
      return false;
    }
    return action.settlingStates?.includes(this._state(this.config.entity)?.state);
  }

  _stateOutcomeReached(action) {
    const state = this._state(this.config.entity)?.state;
    return action.expectedStates?.includes(state);
  }

  _directionOutcomeReached(action) {
    const value = Number(this._state(action.entityId)?.state);
    return Number.isFinite(value) && Math.round(value) === action.expectedValue;
  }

  _failPendingAction(key, message) {
    if (this._pendingAction?.key !== key) {
      return;
    }
    const vars = this._pendingAction.failureVars;
    this._clearPendingAction();
    this._showToast(this._t(message, vars));
    this.render();
  }

  _clearPendingAction() {
    if (!this._pendingAction) {
      return;
    }
    window.clearTimeout(this._pendingAction.retryTimer);
    window.clearTimeout(this._pendingAction.timeoutTimer);
    this._pendingAction = null;
  }

  _callAction(domain, service, entityId, data = {}) {
    return this._hass.callService(domain, service, {
      entity_id: entityId,
      ...data,
    });
  }

  _setupVisibilityTracking() {
    if (!this._visibilityHandler) {
      this._visibilityHandler = () =>
        this._maybeRequestLivePositionStream("card_visibility");
      document.addEventListener("visibilitychange", this._visibilityHandler);
    }
    if (!this._intersectionObserver && "IntersectionObserver" in window) {
      this._visibleOnPage = false;
      this._intersectionObserver = new IntersectionObserver((entries) => {
        this._visibleOnPage = entries.some((entry) => entry.isIntersecting);
        this._maybeRequestLivePositionStream("card_intersection");
      });
      this._intersectionObserver.observe(this);
    } else if (!("IntersectionObserver" in window)) {
      this._visibleOnPage = true;
    }
  }

  _maybeRequestLivePositionStream(
    reason,
    force = false,
    durationSeconds = undefined,
    surfaceErrors = false
  ) {
    if (!this.config || !this._hass || (!force && !this._cardIsVisible())) {
      return Promise.resolve(false);
    }
    if (!force && this._state(this.config.entity)?.state !== "mowing") {
      return Promise.resolve(false);
    }
    const now = Date.now();
    if (
      !force &&
      this._lastLiveStreamRequestAt &&
      now - this._lastLiveStreamRequestAt < LIVE_STREAM_KEEPALIVE_MS
    ) {
      return Promise.resolve(false);
    }
    this._lastLiveStreamRequestAt = now;
    const serviceData = {
      entity_id: this.config.entity,
      reason,
      force,
    };
    if (durationSeconds !== undefined) {
      serviceData.duration_seconds = durationSeconds;
    }
    return this._hass
      .callService("ecovacs_goat_g1", "request_live_position_stream", serviceData)
      .catch((err) => {
        this._lastLiveStreamRequestAt = 0;
        if (surfaceErrors) {
          throw err;
        }
        return false;
      });
  }

  _startKeepaliveCountdown() {
    if (this._keepaliveCountdownTimer) {
      return;
    }
    this._keepaliveCountdownTimer = window.setInterval(() => {
      if (this._keepaliveRemainingSeconds() <= 0) {
        this._stopKeepaliveCountdown();
      }
      this._updateKeepaliveButton();
    }, KEEPALIVE_COUNTDOWN_TICK_MS);
  }

  _stopKeepaliveCountdown() {
    window.clearInterval(this._keepaliveCountdownTimer);
    this._keepaliveCountdownTimer = null;
  }

  _keepaliveRemainingSeconds() {
    if (!this._keepaliveUntil) {
      return 0;
    }
    return Math.max(0, Math.ceil((this._keepaliveUntil - Date.now()) / 1000));
  }

  _formatKeepaliveRemaining(seconds) {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes}:${String(remainingSeconds).padStart(2, "0")}`;
  }

  _cardIsVisible() {
    return (
      this.isConnected &&
      document.visibilityState !== "hidden" &&
      this._visibleOnPage !== false
    );
  }

  _showToast(message) {
    this.dispatchEvent(
      new CustomEvent("hass-notification", {
        detail: { message },
        bubbles: true,
        composed: true,
      })
    );
  }

  _metric(label, value) {
    return `
      <div class="metric">
        <div class="label">${this._escape(label)}</div>
        <div class="value">${value || this._escape(this._t("unavailable"))}</div>
      </div>
    `;
  }

  _errorLine(error) {
    if (!error || error.state in { unknown: true, unavailable: true }) {
      return "";
    }
    const description = error.attributes?.description;
    const value = this._formatState(error);
    if (error.state === "0" || error.state === "100") {
      return "";
    }
    return `
      <div class="error-line">
        <ha-icon icon="mdi:alert-circle"></ha-icon>
        <span>${value}${description ? ` - ${this._escape(description)}` : ""}</span>
      </div>
    `;
  }

  _mapPanel(mapState, mowerState) {
    const resolved = this._resolveMapData(mapState, mowerState);
    const render = this._computeMapRender(resolved, mowerState);
    this._lastMapDataSignature = this._mapDataSignature(resolved, mowerState);
    if (!render) {
      this._lastMapStructureSignature = null;
      return "";
    }
    if (render.empty) {
      this._lastMapStructureSignature = null;
      return `<div class="map"><div class="map-empty">${this._escape(this._t("waiting_for_map"))}</div></div>`;
    }
    this._lastMapStructureSignature = render.structureSignature;
    return `<div class="map">${this._buildMapSvgHtml(render)}</div>`;
  }

  // Merge each incoming map update into a persistent model, keeping the last
  // known value for any layer the update omits. The mower's map sensor pushes
  // sparse payloads (e.g. a position update without the garden outline), so
  // rebuilding purely from the latest payload would make layers flash in and
  // out. Treating the geometry as sticky keeps the map stable and robust.
  _resolveMapData(mapState, mowerState) {
    const model = this._mapModel || (this._mapModel = {});

    // Drop the previous run's trail and mowed area the moment a fresh mow
    // starts. "Fresh" means entering `mowing` from a non-mowing, non-paused
    // state, so resuming from a pause keeps the existing trail.
    const previousMowerState = this._mapMowerState;
    this._mapMowerState = mowerState;
    if (
      mowerState === "mowing" &&
      previousMowerState !== undefined &&
      previousMowerState !== "mowing" &&
      previousMowerState !== "paused"
    ) {
      delete model.position_history;
      delete model.tracePath;
    }

    const hasAttributes =
      !!mapState && mapState.state !== "unavailable" && !!mapState.attributes;

    if (hasAttributes) {
      const map = mapState.attributes;
      const liveInfo = map.info || {};
      const staticInfo = this._staticMapInfo || {};

      const keep = (key, value) => {
        if (Array.isArray(value)) {
          if (value.length) {
            model[key] = value;
          }
        } else if (value !== undefined && value !== null) {
          model[key] = value;
        }
      };

      keep("outline", liveInfo.outline?.length ? liveInfo.outline : staticInfo.outline);
      keep(
        "obstacles",
        liveInfo.obstacles?.length ? liveInfo.obstacles : staticInfo.obstacles
      );
      keep("position_history", map.position_history);
      keep("tracePath", map.trace?.path);
      keep("current_position", map.current_position);
      keep("charge_positions", map.charge_positions);
      keep("uwb_positions", map.uwb_positions);
      keep("rtk_station", map.rtk_station);
      keep("areas", map.areas);
      keep("no_go_zones", map.no_go_zones);
      if (map.millimetres === true || map.millimetres === false) {
        model.millimetres = map.millimetres;
      }
    }

    const hasGeometry = Boolean(
      model.outline?.length ||
        model.obstacles?.length ||
        model.charge_positions?.length ||
        model.uwb_positions?.length ||
        model.areas?.length ||
        model.no_go_zones?.length ||
        model.position_history?.length ||
        model.tracePath?.length ||
        model.current_position ||
        model.rtk_station
    );

    return {
      available: hasAttributes || hasGeometry,
      outline: model.outline,
      obstacles: model.obstacles,
      position_history: model.position_history,
      tracePath: model.tracePath,
      current_position: model.current_position,
      charge_positions: model.charge_positions,
      uwb_positions: model.uwb_positions,
      rtk_station: model.rtk_station,
      areas: model.areas,
      no_go_zones: model.no_go_zones,
      millimetres: model.millimetres === true,
    };
  }

  // Cheap fingerprint of the resolved map inputs. Used to skip rendering
  // entirely when an unrelated `set hass` update arrives. Intentionally avoids
  // the projection/animation work (and its side effects) in `_computeMapRender`.
  _mapDataSignature(resolved, mowerState) {
    if (!resolved || !resolved.available) {
      return "none";
    }
    return JSON.stringify([
      mowerState,
      resolved.outline,
      resolved.obstacles,
      resolved.position_history,
      resolved.tracePath,
      resolved.current_position,
      resolved.charge_positions,
      resolved.uwb_positions,
      resolved.rtk_station,
      resolved.areas,
      resolved.no_go_zones,
      resolved.millimetres,
    ]);
  }

  _computeMapRender(resolved, mowerState) {
    if (!resolved || !resolved.available) {
      return null;
    }

    const garden = this._positions(resolved.outline);
    const obstacles = this._polygons(resolved.obstacles);
    const livePath = this._positions(resolved.position_history);
    const tracePath = this._positions(resolved.tracePath);
    const mowedArea = tracePath;
    const charge = this._positions(resolved.charge_positions);
    const rawCurrent = this._position(resolved.current_position);
    const current = this._displayMowerPosition({
      mowerState,
      rawCurrent,
      charge,
    });
    const beacons = this._positions(resolved.uwb_positions);
    const rtkStation = this._position(resolved.rtk_station);
    const areas = this._positions(resolved.areas);
    const noGoZones = this._polygons(resolved.no_go_zones);

    const points = [
      ...garden,
      ...obstacles.flat(),
      ...mowedArea,
      ...livePath,
      ...(current ? [current] : []),
      ...charge,
      ...beacons,
      ...(rtkStation ? [rtkStation] : []),
      ...areas,
      ...noGoZones.flat(),
    ];
    if (!points.length) {
      return { empty: true };
    }

    const width = 360;
    const height = 300;
    const millimetres = resolved.millimetres === true;
    const bounds = this._viewBounds(this._mapBounds(points), millimetres);

    // Static layers: only depend on the persistent geometry + viewport. When
    // these are unchanged we can patch the dynamic layers in place.
    const gardenPath = this._closedPath(garden, bounds, width, height);
    const gardenMarkup = gardenPath
      ? `<path class="map-garden" d="${gardenPath}"></path>`
      : "";
    const obstacleMarkup = obstacles
      .map((obstacle) => this._closedPath(obstacle, bounds, width, height))
      .filter(Boolean)
      .map((path) => `<path class="map-obstacle" d="${path}"></path>`)
      .join("");
    const stationMarkup = charge
      .map((position) => {
        const point = this._project(position, bounds, width, height);
        return `<path class="map-station" d="${this._housePath(point.x, point.y - 10)}"></path>`;
      })
      .join("");
    const noGoMarkup = noGoZones
      .map((zone) => this._closedPath(zone, bounds, width, height))
      .filter(Boolean)
      .map((path) => `<path class="map-nogo" d="${path}"></path>`)
      .join("");
    const areaMarkup = areas
      .map((position) => {
        const point = this._project(position, bounds, width, height);
        return `<circle class="map-area" cx="${point.x}" cy="${point.y}" r="5"></circle>`;
      })
      .join("");
    const beaconMarkup = beacons
      .map((position) => {
        const point = this._project(position, bounds, width, height);
        return `<circle class="map-beacon" cx="${point.x}" cy="${point.y}" r="6"></circle>`;
      })
      .join("");
    const rtkMarkup = rtkStation
      ? (() => {
          const point = this._project(rtkStation, bounds, width, height);
          return `<path class="map-rtk-station" d="M ${point.x} ${point.y - 8} L ${
            point.x + 7
          } ${point.y + 5} L ${point.x - 7} ${point.y + 5} Z"></path>`;
        })()
      : "";

    // Dynamic layers: change on (almost) every position update.
    const mowedAreaPath = this._closedPath(mowedArea, bounds, width, height);
    const liveSvgPath = this._path(livePath, bounds, width, height);
    const currentPoint = current ? this._project(current, bounds, width, height) : null;
    const currentHeading = current
      ? this._mowerHeading(current, charge, livePath, mowerState, millimetres)
      : 0;
    const markerAnimation = this._mowerMarkerAnimation(
      current,
      currentPoint,
      bounds,
      width,
      height
    );
    const mowerMarkup = currentPoint
      ? `<g class="map-mower-group" transform="translate(${currentPoint.x} ${currentPoint.y})">${markerAnimation}<g class="map-mower-rotate" transform="rotate(${currentHeading})"><path class="map-mower" d="M 13 0 L -9 -8 L -5 0 L -9 8 Z"></path></g></g>`
      : "";

    const structureSignature = JSON.stringify([
      width,
      height,
      gardenMarkup,
      obstacleMarkup,
      stationMarkup,
      noGoMarkup,
      areaMarkup,
      beaconMarkup,
      rtkMarkup,
    ]);

    return {
      width,
      height,
      gardenMarkup,
      obstacleMarkup,
      stationMarkup,
      noGoMarkup,
      areaMarkup,
      beaconMarkup,
      rtkMarkup,
      mowedAreaPath,
      liveSvgPath,
      currentPoint,
      currentHeading,
      markerAnimation,
      mowerMarkup,
      structureSignature,
    };
  }

  _buildMapSvgHtml(render) {
    return `
      <svg viewBox="0 0 ${render.width} ${render.height}" role="img" aria-label="${this._escape(this._t("live_map_label"))}">
        ${render.gardenMarkup}
        ${render.obstacleMarkup}
        <path class="map-mowed-area"${render.mowedAreaPath ? ` d="${render.mowedAreaPath}"` : ""}></path>
        <path class="map-trail"${render.liveSvgPath ? ` d="${render.liveSvgPath}"` : ""}></path>
        ${render.stationMarkup}
        ${render.noGoMarkup}
        ${render.areaMarkup}
        ${render.beaconMarkup}
        ${render.rtkMarkup}
        ${render.mowerMarkup}
      </svg>
    `;
  }

  _patchMapSvg(svg, render) {
    const group = svg.querySelector(".map-mower-group");
    // The mower marker appeared/disappeared since the last render: fall back to
    // a full rebuild so the element ordering stays correct.
    if (render.currentPoint ? !group : group) {
      return false;
    }

    const mowed = svg.querySelector(".map-mowed-area");
    if (mowed) {
      if (render.mowedAreaPath) {
        mowed.setAttribute("d", render.mowedAreaPath);
      } else {
        mowed.removeAttribute("d");
      }
    }

    const trail = svg.querySelector(".map-trail");
    if (trail) {
      if (render.liveSvgPath) {
        trail.setAttribute("d", render.liveSvgPath);
      } else {
        trail.removeAttribute("d");
      }
    }

    if (render.currentPoint && group) {
      group.setAttribute(
        "transform",
        `translate(${render.currentPoint.x} ${render.currentPoint.y})`
      );
      group.innerHTML = `${render.markerAnimation}<g class="map-mower-rotate" transform="rotate(${render.currentHeading})"><path class="map-mower" d="M 13 0 L -9 -8 L -5 0 L -9 8 Z"></path></g>`;
    }

    return true;
  }

  _displayMowerPosition({ mowerState, rawCurrent, charge }) {
    if (mowerState === "docked" && charge.length) {
      return rawCurrent || charge[0];
    }
    return rawCurrent;
  }

  _fastestMowerPosition(rawCurrent, livePath, tracePath) {
    const traceLead = this._traceLeadPosition(tracePath, rawCurrent);
    if (!traceLead) {
      return rawCurrent;
    }

    const previous = this._lastMowerPosition || this._lastPathPosition(livePath);
    if (!previous) {
      return rawCurrent || traceLead;
    }

    const rawDistance = rawCurrent
      ? Math.hypot(rawCurrent.x - previous.x, rawCurrent.y - previous.y)
      : 0;
    const traceDistance = Math.hypot(traceLead.x - previous.x, traceLead.y - previous.y);
    return traceDistance > rawDistance + 50 ? traceLead : rawCurrent || traceLead;
  }

  _traceLeadPosition(tracePath, rawCurrent) {
    if (!tracePath.length) {
      this._lastTracePointKeys = null;
      return null;
    }

    const pointKeys = new Set(tracePath.map((position) => this._positionKey(position)));
    const previousKeys = this._lastTracePointKeys;
    this._lastTracePointKeys = pointKeys;
    if (!previousKeys) {
      return null;
    }

    const changed = tracePath.filter((position) => !previousKeys.has(this._positionKey(position)));
    if (!changed.length) {
      return null;
    }

    const anchor = rawCurrent || this._lastMowerPosition || this._lastPathPosition(tracePath);
    if (!anchor) {
      return changed[changed.length - 1];
    }
    return changed.reduce((closest, position) => {
      const closestDistance = Math.hypot(closest.x - anchor.x, closest.y - anchor.y);
      const distance = Math.hypot(position.x - anchor.x, position.y - anchor.y);
      return distance < closestDistance ? position : closest;
    }, changed[0]);
  }

  _lastPathPosition(path) {
    return path.length ? path[path.length - 1] : null;
  }

  _positionKey(position) {
    return `${Math.round(position.x)}:${Math.round(position.y)}`;
  }

  _mapBounds(points) {
    const xs = points.map((point) => point.x);
    const ys = points.map((point) => point.y);
    let minX = Math.min(...xs);
    let maxX = Math.max(...xs);
    let minY = Math.min(...ys);
    let maxY = Math.max(...ys);

    if (minX === maxX) {
      minX -= 1000;
      maxX += 1000;
    }
    if (minY === maxY) {
      minY -= 1000;
      maxY += 1000;
    }

    return { minX, maxX, minY, maxY };
  }

  _viewBounds(bounds, millimetres) {
    if (!millimetres) {
      return bounds;
    }
    const padX = Math.max(0, (MILLIMETRE_MIN_SPAN - (bounds.maxX - bounds.minX)) / 2);
    const padY = Math.max(0, (MILLIMETRE_MIN_SPAN - (bounds.maxY - bounds.minY)) / 2);
    if (!padX && !padY) {
      return bounds;
    }
    return {
      minX: bounds.minX - padX,
      maxX: bounds.maxX + padX,
      minY: bounds.minY - padY,
      maxY: bounds.maxY + padY,
    };
  }

  _path(points, bounds, width, height) {
    if (points.length < 2) {
      return "";
    }
    return points
      .map((position, index) => {
        const point = this._project(position, bounds, width, height);
        return `${index === 0 ? "M" : "L"} ${point.x.toFixed(1)} ${point.y.toFixed(1)}`;
      })
      .join(" ");
  }

  _closedPath(points, bounds, width, height) {
    const path = this._path(points, bounds, width, height);
    return path ? `${path} Z` : "";
  }

  _housePath(x, y) {
    const size = 10;
    return [
      `M ${x.toFixed(1)} ${(y - size).toFixed(1)}`,
      `L ${(x + size).toFixed(1)} ${(y - 1).toFixed(1)}`,
      `L ${(x + size * 0.7).toFixed(1)} ${(y - 1).toFixed(1)}`,
      `L ${(x + size * 0.7).toFixed(1)} ${(y + size).toFixed(1)}`,
      `L ${(x - size * 0.7).toFixed(1)} ${(y + size).toFixed(1)}`,
      `L ${(x - size * 0.7).toFixed(1)} ${(y - 1).toFixed(1)}`,
      `L ${(x - size).toFixed(1)} ${(y - 1).toFixed(1)}`,
      "Z",
    ].join(" ");
  }

  _mowerHeading(current, charge, path, mowerState, millimetres) {
    if (mowerState === "docked" && charge.length) {
      const heading = this._headingToTarget(current, charge[0]);
      if (heading !== null) {
        return heading;
      }
      return Number(charge[0].a || current.a || 0) + 180;
    }
    // On a millimetre map, onPos `a` is a math angle (0 east, counter-clockwise)
    // and matches the direction of travel. SVG rotation is clockwise.
    if (millimetres && Number.isFinite(Number(current?.a))) {
      return -Number(current.a);
    }
    return this._heading(current, path, millimetres);
  }

  _headingToTarget(current, target) {
    const dx = target.x - current.x;
    const dy = -(target.y - current.y);
    if (Math.hypot(dx, dy) < 1) {
      return null;
    }
    return (Math.atan2(dy, dx) * 180) / Math.PI;
  }

  _heading(current, path, millimetres) {
    const previous = this._previousPosition(
      current,
      path,
      millimetres ? MILLIMETRE_HEADING_LOOKBACK : 20
    );
    if (previous) {
      const dx = current.x - previous.x;
      const dy = -(current.y - previous.y);
      if (Math.hypot(dx, dy) >= 1) {
        return (Math.atan2(dy, dx) * 180) / Math.PI;
      }
    }
    return this._mowerHeadingToSvg(current, millimetres) ?? 0;
  }

  _mowerHeadingToSvg(position, millimetres) {
    const heading = Number(position?.a);
    if (!Number.isFinite(heading)) {
      return null;
    }
    return millimetres ? -heading : heading - 90;
  }

  _previousPosition(current, path, minDistance) {
    for (let index = path.length - 1; index >= 0; index -= 1) {
      const candidate = path[index];
      if (Math.hypot(current.x - candidate.x, current.y - candidate.y) > minDistance) {
        return candidate;
      }
    }
    if (path.length >= 2) {
      return path[path.length - 2];
    }
    return null;
  }

  _project(position, bounds, width, height) {
    const padding = 4;
    const spanX = bounds.maxX - bounds.minX;
    const spanY = bounds.maxY - bounds.minY;
    const scale = Math.min(
      (width - padding * 2) / spanX,
      (height - padding * 2) / spanY
    );
    const drawnWidth = spanX * scale;
    const drawnHeight = spanY * scale;
    const offsetX = (width - drawnWidth) / 2;
    const offsetY = (height - drawnHeight) / 2;

    return {
      x: offsetX + (position.x - bounds.minX) * scale,
      y: height - (offsetY + (position.y - bounds.minY) * scale),
    };
  }

  _mowerMarkerAnimation(current, currentPoint, bounds, width, height) {
    if (!current || !currentPoint) {
      this._lastMowerPosition = null;
      this._lastMowerUpdateAt = null;
      return "";
    }

    const previousPosition = this._lastMowerPosition;
    const previousUpdateAt = this._lastMowerUpdateAt;
    const updateAt = Date.now();
    this._lastMowerPosition = current;
    this._lastMowerUpdateAt = updateAt;

    if (!previousPosition) {
      return "";
    }

    const previousPoint = this._project(previousPosition, bounds, width, height);
    const distance = Math.hypot(
      currentPoint.x - previousPoint.x,
      currentPoint.y - previousPoint.y
    );
    if (distance < 1) {
      return "";
    }

    const elapsedMs = previousUpdateAt ? updateAt - previousUpdateAt : 2500;
    const durationSeconds = Math.min(8, Math.max(1.2, elapsedMs / 1000 + 0.3));

    return `
      <animateTransform
        attributeName="transform"
        type="translate"
        from="${previousPoint.x} ${previousPoint.y}"
        to="${currentPoint.x} ${currentPoint.y}"
        dur="${durationSeconds.toFixed(1)}s"
        fill="freeze"
      ></animateTransform>
    `;
  }

  _positions(value) {
    return Array.isArray(value)
      ? value.map((position) => this._position(position)).filter(Boolean)
      : [];
  }

  _polygons(value) {
    return Array.isArray(value)
      ? value.map((polygon) => this._positions(polygon)).filter((polygon) => polygon.length)
      : [];
  }

  _combinedPath(primary, secondary) {
    const combined = [];
    const seen = new Set();
    [...primary, ...secondary].forEach((position) => {
      const key = `${Math.round(position.x)}:${Math.round(position.y)}`;
      if (seen.has(key)) {
        return;
      }
      seen.add(key);
      combined.push(position);
    });
    return combined;
  }

  _position(value) {
    if (!value || value.x === undefined || value.y === undefined) {
      return null;
    }
    const x = Number(value.x);
    const y = Number(value.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      return null;
    }
    return {
      ...value,
      x,
      y,
      a: value.a === undefined || value.a === null ? null : Number(value.a),
    };
  }

  _directionControl(direction) {
    const value = Number(direction?.state);
    const safeValue = Number.isFinite(value) ? Math.round(value) : 90;
    const pendingValue =
      this._pendingAction?.type === "direction"
        ? this._pendingAction.expectedValue
        : null;
    const displayValue = Number.isFinite(pendingValue) ? pendingValue : safeValue;
    return `
      <div class="direction">
        <div class="direction-header">
          <span>${this._t("cut_direction")}</span>
          <span class="direction-value">${Number.isFinite(displayValue) ? `${displayValue}°` : this._escape(this._t("unknown"))}</span>
        </div>
        <div class="direction-presets">
          ${[0, 45, 90, 135, 180]
            .map(
              (angle) => `
                <button class="${[
                  displayValue === angle ? "selected" : "",
                  this._pendingAction?.key === `direction-${angle}` ? "pending" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}" data-direction="${angle}">
                  ${angle}°
                </button>
              `
            )
            .join("")}
        </div>
      </div>
    `;
  }

  _t(key, vars) {
    const language = String(this._hass?.locale?.language || "en")
      .toLowerCase()
      .split("-")[0];
    const table = I18N[language] || I18N.en;
    const template = table[key] ?? I18N.en[key] ?? key;
    if (!vars) {
      return template;
    }
    return template.replace(/\{(\w+)\}/g, (_, name) =>
      vars[name] === undefined || vars[name] === null ? "" : String(vars[name])
    );
  }

  _formatState(stateObj) {
    if (!stateObj) {
      return this._t("unavailable");
    }
    if (stateObj.state === "unknown" || stateObj.state === "unavailable") {
      return this._t(stateObj.state);
    }
    if (this._hass?.formatEntityState) {
      return this._escape(this._hass.formatEntityState(stateObj));
    }
    const unit = stateObj.attributes?.unit_of_measurement;
    return `${this._escape(stateObj.state)}${unit ? ` ${this._escape(unit)}` : ""}`;
  }

  _formatAreaState(stateObj) {
    if (!stateObj) {
      return this._t("unavailable");
    }
    if (stateObj.state === "unknown" || stateObj.state === "unavailable") {
      return this._t(stateObj.state);
    }

    const targetUnit = this._areaDisplayUnit();
    if (targetUnit !== "ft²") {
      const value = Number(stateObj.state);
      if (!Number.isFinite(value)) {
        return this._formatState(stateObj);
      }
      const unit = stateObj.attributes?.unit_of_measurement;
      return `${this._formatFixed(value, 0)}${unit ? ` ${this._escape(unit)}` : ""}`;
    }

    const value = Number(stateObj.state);
    const sourceUnit = stateObj.attributes?.unit_of_measurement;
    if (!Number.isFinite(value)) {
      return this._formatState(stateObj);
    }

    let squareFeet;
    if (sourceUnit === "ft²") {
      squareFeet = value;
    } else if (sourceUnit === "m²") {
      squareFeet = value * 10.76391041671;
    } else if (sourceUnit === "cm²") {
      squareFeet = value / 929.0304;
    } else if (sourceUnit === "in²") {
      squareFeet = value / 144;
    } else {
      return this._formatState(stateObj);
    }

    return `${this._formatFixed(squareFeet, 0)} ft²`;
  }

  _formatRoundedState(stateObj) {
    if (!stateObj) {
      return this._t("unavailable");
    }
    if (stateObj.state === "unknown" || stateObj.state === "unavailable") {
      return this._t(stateObj.state);
    }
    const value = Number(stateObj.state);
    if (!Number.isFinite(value)) {
      return this._formatState(stateObj);
    }
    const unit = stateObj.attributes?.unit_of_measurement;
    return `${Math.round(value)}${unit ? ` ${this._escape(unit)}` : ""}`;
  }

  _areaDisplayUnit() {
    return (
      this._hass?.config?.unit_system?.area ||
      this._hass?.config?.unit_system?.area_unit ||
      (this._hass?.locale?.unit_system === "us_customary" ? "ft²" : undefined)
    );
  }

  _formatFixed(value, digits) {
    const language = this._hass?.locale?.language || navigator.language;
    return new Intl.NumberFormat(language, {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }).format(value);
  }

  _friendlyName(stateObj) {
    return stateObj?.attributes?.friendly_name;
  }

  _label(value) {
    return String(value || "")
      .replace(/_/g, " ")
      .replace(/\b\w/g, (char) => char.toUpperCase());
  }

  _escape(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  _loadStaticMap() {
    const url = this.config?.map_static_url;
    if (!url || this._staticMapInfo !== undefined || this._staticMapPromise) {
      return;
    }
    this._staticMapPromise = fetch(url)
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        this._staticMapInfo = data || null;
        this._staticMapPromise = null;
        this.render();
      })
      .catch(() => {
        this._staticMapInfo = null;
        this._staticMapPromise = null;
      });
  }

  _call(domain, service, entityId) {
    if (!entityId) {
      return;
    }
    this._hass.callService(domain, service, {
      entity_id: entityId,
    });
  }

  _setDirection(value) {
    if (!Number.isFinite(value) || !this.config.direction_entity) {
      return;
    }
    this._hass.callService("number", "set_value", {
      entity_id: this.config.direction_entity,
      value,
    });
  }
}

// Guard against double-registration: the integration now auto-loads this card,
// so an existing manual Lovelace resource pointing at the old path would
// otherwise try to define the element a second time and throw.
if (!customElements.get("ecovacs-goat-card")) {
  customElements.define("ecovacs-goat-card", EcovacsGoatCard);

  window.customCards = window.customCards || [];
  window.customCards.push({
    type: "ecovacs-goat-card",
    name: "Ecovacs GOAT Card",
    description: "Control an ECOVACS GOAT mower with explicit start, stop, dock, and live-map keepalive buttons.",
  });
}
