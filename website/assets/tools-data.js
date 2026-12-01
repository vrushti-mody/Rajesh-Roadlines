/* Data behind the shipper tools. Lists that only RRPL can supply (cut-offs, trucks, hazardous goods, e-way
 * limits) start empty and are entered in the admin; the tools say "not set up yet" until then.
 * Everything else here is a starting point that RRPL should check.
 */
window.RRPL_TOOLS = {

  /* Booking cut-offs (IST, at the origin hub) and transit days between regions:
     [origin, destination, "HH:MM", days]. Entered by RRPL in the admin (Tool data -> Cut-offs and transit days). */
  lanes: [],
  closedDays: [0],            // 0 = Sunday: no dispatch, no delivery
  doorstepExtraDays: 1,
  partnerExtraDays: 1,
  doorstepRadiusKm: 30,       // a town this close to a branch is served door-step from it

  /* Truck bodies for the load planner: inside body length, width and height in feet, payload in kg.
     Vehicle types and payloads follow the fleet list on RRPL's old website (Fleets page: pick-up 1 t, canter 3 to 3.5 t,
     LCV/LPT 5, 6 and 8 t, tempo and container body 9 t, truck 10 t, multi-axle 16 t, 20 ft and 40 ft trailers).
     Body sizes are TYPICAL Indian market dimensions for those types, not measured from RRPL's trucks: confirm in the
     admin (Tool data -> Trucks). 20 ft and 40 ft use standard container inside sizes. Gas tankers are left out: they
     carry bulk gas, not packages. */
  trucks: [
    { id: "pickup-1t", name: "Pick-up 1 t (8 ft)", l: 8, w: 5, h: 5, kg: 1000 },
    { id: "canter-3t", name: "Canter 3.5 t (14 ft)", l: 14, w: 6, h: 6, kg: 3500 },
    { id: "lcv-5t", name: "LCV 5 t (17 ft)", l: 17, w: 6, h: 6.5, kg: 5000 },
    { id: "lpt-6t", name: "LPT 6 t (19 ft)", l: 19, w: 7, h: 7, kg: 6000 },
    { id: "lpt-8t", name: "LPT 8 t (20 ft)", l: 20, w: 7, h: 7, kg: 8000 },
    { id: "tempo-9t", name: "Tempo 9 t, full body (22 ft)", l: 22, w: 7.5, h: 7.5, kg: 9000 },
    { id: "container-9t", name: "Container body 9 t (22 ft)", l: 22, w: 7.5, h: 8, kg: 9000 },
    { id: "truck-10t", name: "Truck 10 t, 6-wheel (19 ft)", l: 19, w: 7.5, h: 7.5, kg: 10000 },
    { id: "multi-16t", name: "Multi-axle 16 t (24 ft)", l: 24, w: 8, h: 8, kg: 16000 },
    { id: "trailer-20", name: "20 ft trailer (container)", l: 19.3, w: 7.7, h: 7.8, kg: 21000 },
    { id: "trailer-40", name: "40 ft trailer (container)", l: 39.4, w: 7.7, h: 7.8, kg: 26000 }
  ],

  /* Package presets for the load planner, centimetres and kilograms. */
  packages: [
    { name: "Pallet 120 × 100", l: 120, w: 100, h: 140, kg: 600, stackable: false },
    { name: "Drum 200 L", l: 60, w: 60, h: 90, kg: 230, stackable: false },
    { name: "Carboy 50 L", l: 40, w: 40, h: 55, kg: 60, stackable: true },
    { name: "IBC 1000 L", l: 120, w: 100, h: 116, kg: 1150, stackable: false },
    { name: "Carton 60 × 40", l: 60, w: 40, h: 40, kg: 18, stackable: true },
    { name: "Paint pail 20 L", l: 32, w: 32, h: 38, kg: 28, stackable: true }
  ],

  /* Hazardous goods RRPL carries or refuses, and hazard classes it never carries.
     Entered by RRPL's hazmat desk in the admin (Tool data -> Hazardous goods list / Classes never carried). */
  refusedClasses: [],
  hazmat: [],
  classNames: { "1": "Explosives", "2.1": "Flammable gas", "2.2": "Non-flammable gas", "2.3": "Toxic gas", "3": "Flammable liquid", "4.1": "Flammable solid", "4.2": "Spontaneously combustible", "4.3": "Dangerous when wet", "5.1": "Oxidiser", "5.2": "Organic peroxide", "6.1": "Toxic", "6.2": "Infectious", "7": "Radioactive", "8": "Corrosive", "9": "Miscellaneous" },

  /* E-way bill limits in rupees. Entered in the admin (Tool data -> E-way bill limits) after RRPL's CA confirms them. */
  eway: null,

  /* Towns for "Deliver here?" and the dealer map: lat, lon, region (mumbai | konkan | goa | gujarat | other).
     Branch towns are matched to these by name. Coordinates are approximate (town centre). */
  places: [
    ["Mumbai", 18.96, 72.82, "mumbai"], ["Mulund", 19.17, 72.96, "mumbai"], ["Sakinaka", 19.10, 72.89, "mumbai"], ["Katha Bazar", 18.95, 72.83, "mumbai"],
    ["Andheri", 19.12, 72.85, "mumbai"], ["Thane", 19.20, 72.97, "mumbai"], ["Bhiwandi", 19.30, 73.06, "mumbai"], ["Kalyan", 19.24, 73.13, "mumbai"],
    ["Vasai", 19.39, 72.84, "mumbai"], ["Virar", 19.46, 72.81, "mumbai"], ["Vashi", 19.08, 73.00, "mumbai"], ["Turbhe", 19.07, 73.02, "mumbai"],
    ["Taloja", 19.07, 73.12, "mumbai"], ["Panvel", 18.99, 73.11, "mumbai"], ["Palghar", 19.70, 72.77, "mumbai"], ["Boisar", 19.80, 72.75, "mumbai"],
    ["Ambernath", 19.20, 73.19, "mumbai"], ["Dombivli", 19.22, 73.09, "mumbai"],
    ["Pune", 18.52, 73.86, "other"], ["Chakan", 18.76, 73.86, "other"], ["Nashik", 20.00, 73.79, "other"], ["Khopoli", 18.79, 73.34, "other"],
    ["Mahad", 18.08, 73.42, "other"], ["Roha", 18.44, 73.12, "other"], ["Kolhapur", 16.70, 74.24, "other"],
    ["Chiplun", 17.53, 73.52, "konkan"], ["Ratnagiri", 16.99, 73.30, "konkan"], ["Rajapur", 16.65, 73.52, "konkan"], ["Kharepathan", 16.55, 73.62, "konkan"],
    ["Tarele", 16.43, 73.65, "konkan"], ["Devgad", 16.38, 73.39, "konkan"], ["Kankavli", 16.27, 73.71, "konkan"], ["Kasal", 16.12, 73.69, "konkan"],
    ["Oros", 16.10, 73.70, "konkan"], ["Kudal", 16.01, 73.69, "konkan"], ["Malvan", 16.06, 73.47, "konkan"], ["Vengurla", 15.86, 73.63, "konkan"],
    ["Sawantwadi", 15.90, 73.82, "konkan"], ["Banda", 15.81, 73.87, "konkan"], ["Dodamarg", 15.77, 74.03, "konkan"], ["Vaibhavwadi", 16.50, 73.75, "konkan"],
    ["Pernem", 15.72, 73.80, "goa"], ["Mapusa", 15.59, 73.81, "goa"], ["Calangute", 15.54, 73.76, "goa"], ["Bicholim", 15.59, 73.95, "goa"],
    ["Valpoi", 15.53, 74.14, "goa"], ["Panjim", 15.49, 73.83, "goa"], ["Old Goa", 15.50, 73.91, "goa"], ["Corlim", 15.48, 73.90, "goa"],
    ["Kundaim", 15.45, 74.01, "goa"], ["Ponda", 15.40, 74.01, "goa"], ["Vasco da Gama", 15.39, 73.81, "goa"], ["Verna", 15.36, 73.93, "goa"],
    ["Margao", 15.28, 73.96, "goa"], ["Sauvordem", 15.26, 74.11, "goa"], ["Curchorem", 15.26, 74.11, "goa"], ["Quepem", 15.21, 74.08, "goa"],
    ["Cuncolim", 15.18, 73.99, "goa"], ["Canacona", 15.01, 74.05, "goa"],
    ["Belagavi", 15.85, 74.50, "other"], ["Karwar", 14.81, 74.13, "other"], ["Hubballi", 15.36, 75.12, "other"],
    ["Ahmedabad", 23.03, 72.58, "gujarat"], ["Aslali", 22.92, 72.60, "gujarat"], ["Narol", 22.97, 72.58, "gujarat"], ["Gandhinagar", 23.22, 72.65, "gujarat"],
    ["Sanand", 22.99, 72.38, "gujarat"], ["Kalol", 23.24, 72.50, "gujarat"], ["Mehsana", 23.60, 72.38, "gujarat"], ["Nadiad", 22.69, 72.86, "gujarat"],
    ["Anand", 22.56, 72.95, "gujarat"], ["Vadodara", 22.31, 73.18, "gujarat"], ["Halol", 22.50, 73.47, "gujarat"], ["Bharuch", 21.70, 72.98, "gujarat"],
    ["Dahej", 21.71, 72.58, "gujarat"], ["Ankleshwar", 21.63, 73.00, "gujarat"], ["Surat", 21.17, 72.83, "gujarat"], ["Hazira", 21.11, 72.65, "gujarat"],
    ["Navsari", 20.95, 72.92, "gujarat"], ["Valsad", 20.61, 72.93, "gujarat"], ["Vapi", 20.37, 72.90, "gujarat"], ["Daman", 20.40, 72.83, "gujarat"],
    ["Silvassa", 20.27, 73.02, "gujarat"], ["Sarigam", 20.32, 72.79, "gujarat"],
    ["Rajkot", 22.30, 70.80, "gujarat"], ["Jamnagar", 22.47, 70.06, "gujarat"], ["Bhavnagar", 21.76, 72.15, "gujarat"], ["Morbi", 22.82, 70.84, "gujarat"],
    ["Gandhidham", 23.08, 70.13, "gujarat"]
  ],
  /* Branch town (as in data.js) -> place name above, where they differ. */
  branchPlace: { "Corporate Office": "Mulund", "Ponda (Area Office)": "Ponda", "Ahmedabad (Aslali)": "Aslali", "Ahmedabad (Narol)": "Narol" },
  placeAliases: { "panaji": "Panjim", "vasco": "Vasco da Gama", "madgaon": "Margao", "belgaum": "Belagavi", "hubli": "Hubballi", "baroda": "Vadodara",
    "amdavad": "Ahmedabad", "kankavali": "Kankavli", "savantwadi": "Sawantwadi", "sanvordem": "Sauvordem", "kundai": "Kundaim", "navi mumbai": "Vashi",
    "bombay": "Mumbai", "ankaleshwar": "Ankleshwar", "talere": "Tarele", "kharepatan": "Kharepathan", "mulund west": "Mulund", "saki naka": "Sakinaka" },

  /* Route and monsoon alerts shown until the platform's live feed is connected. EXAMPLES, not live conditions. */
  alerts: [
    { kind: "monsoon", severity: "caution", date: "Example", title: "Monsoon schedule on Konkan and Goa lanes", text: "From June to September, allow one extra day for Konkan and Goa deliveries on heavy-rain days. We message you on WhatsApp if your LR is held." },
    { kind: "route", severity: "closed", date: "Example", title: "Ghat closed to heavy vehicles at night", text: "Example notice: a ghat section on the Konkan route closed to heavy vehicles from 10 pm to 6 am for repairs. Loads re-routed; add half a day to deliveries beyond it." },
    { kind: "holiday", severity: "info", date: "Example", title: "Festival dispatch schedule", text: "Example notice: no dispatch on the main festival day; bookings made before the cut-off the day before go out as normal." }
  ],

  /* Areas where RRPL picks up from the customer's door (Pickup request). Confirm with operations. */
  pickupAreas: ["Mumbai and Navi Mumbai", "Bhiwandi and Thane", "Vasai", "Ahmedabad", "Ankleshwar and Bharuch", "Vapi", "Verna and Kundaim industrial estates", "Ponda, Panjim and Margao"]
};
