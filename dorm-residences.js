/* V1.35: independent residence policy registry. No residence inherits another's rules.
   demo = enabled LOCAL prototype; pending = rules not confirmed, no new transactions;
   off = not offered. null means unknown, not zero or unlimited (except IGK explicitly
   agreed no duration limit, represented by maxMinutes null and demo mode).
   This is frontend configuration, NOT authentication or server-side authorization. */
(()=>{'use strict';
const definitions={
  "igk": {
    "name": "IGK",
    "fullName": "Ivan Goran Kovačić",
    "path": "",
    "activities": {
      "laundry": {
        "label": [
          "Praonica",
          "Laundry"
        ],
        "mode": "demo",
        "closure": true,
        "rules": {
          "machines": [
            1,
            2,
            3,
            4,
            5
          ],
          "startHour": 0,
          "endHour": 24,
          "slotMinutes": 30,
          "bookingDays": 30,
          "maxSlotsPerMachinePerDay": 6,
          "priceCents": null
        }
      },
      "dryers": {
        "label": [
          "Sušilice",
          "Dryers"
        ],
        "mode": "demo",
        "closure": true,
        "rules": {
          "machines": [
            1,
            2,
            3,
            4,
            5
          ],
          "startHour": 0,
          "endHour": 24,
          "slotMinutes": 30,
          "bookingDays": 30,
          "maxSlotsPerMachinePerDay": 6,
          "priceCents": null
        }
      },
      "gym": {
        "label": [
          "Teretana",
          "Gym"
        ],
        "mode": "demo",
        "closure": true,
        "rules": {
          "model": 138,
          "capacity": 6,
          "maxMinutes": 90,
          "opening": [
            "06:00",
            "24:00"
          ],
          "booking": true,
          "bookingDays": 2,
          "slotMinutes": 30,
          "membershipCents": 2000,
          "singleCents": 500,
          "singleMinutes": 120,
          "cleaningWeekday": 2,
          "cleaning": [
            "07:00",
            "08:00"
          ],
          "extensionEnabled": false,
          "eligibility": "residents",
          "cardRequired": true
        }
      },
      "playstation": {
        "label": [
          "Veselica",
          "Veselica"
        ],
        "mode": "demo",
        "closure": true,
        "rules": {
          "capacity": 1,
          "maxMinutes": null,
          "advanceBooking": false,
          "cardRequired": true
        }
      },
      "sports": {
        "label": [
          "Sportska oprema",
          "Sports equipment"
        ],
        "mode": "demo",
        "closure": true,
        "rules": {
          "opening": [
            "06:00",
            "22:00"
          ],
          "maxMinutes": null,
          "cardRequired": true
        },
        "inventory": [
          {
            "id": "football",
            "hr": "Nogometna lopta",
            "en": "Football",
            "total": 3,
            "unavailable": 0,
            "icon": "ball"
          },
          {
            "id": "basketball",
            "hr": "Košarkaška lopta",
            "en": "Basketball",
            "total": 2,
            "unavailable": 0,
            "icon": "basketball"
          },
          {
            "id": "volleyball",
            "hr": "Odbojkaška lopta",
            "en": "Volleyball",
            "total": 2,
            "unavailable": 0,
            "icon": "volleyball"
          },
          {
            "id": "volley-net",
            "hr": "Mreža za odbojku",
            "en": "Volleyball net",
            "total": 1,
            "unavailable": 0,
            "icon": "net"
          },
          {
            "id": "handball",
            "hr": "Rukometna lopta",
            "en": "Handball",
            "total": 2,
            "unavailable": 0,
            "icon": "ball"
          },
          {
            "id": "table-tennis",
            "hr": "Set za stolni tenis",
            "en": "Table tennis set",
            "total": 2,
            "unavailable": 0,
            "icon": "racket"
          },
          {
            "id": "badminton",
            "hr": "Set za badminton",
            "en": "Badminton set",
            "total": 2,
            "unavailable": 0,
            "icon": "racket"
          },
          {
            "id": "badminton-net",
            "hr": "Mreža za badminton",
            "en": "Badminton net",
            "total": 1,
            "unavailable": 0,
            "icon": "net"
          },
          {
            "id": "frisbee",
            "hr": "Frizbi",
            "en": "Frisbee",
            "total": 1,
            "unavailable": 0,
            "icon": "disc"
          },
          {
            "id": "pump",
            "hr": "Pumpa za lopte",
            "en": "Ball pump",
            "total": 1,
            "unavailable": 0,
            "icon": "pump"
          }
        ]
      },
      "games": {
        "label": [
          "Društvene igre",
          "Board games"
        ],
        "mode": "demo",
        "closure": true,
        "rules": {
          "opening": [
            "06:00",
            "22:00"
          ],
          "maxMinutes": null,
          "cardRequired": true
        },
        "inventory": [
          {
            "id": "uno",
            "hr": "UNO",
            "en": "UNO",
            "total": 1,
            "unavailable": 0,
            "icon": "cards"
          },
          {
            "id": "tip-tower",
            "hr": "Tip Tower",
            "en": "Tip Tower",
            "total": 1,
            "unavailable": 0,
            "icon": "tower"
          },
          {
            "id": "pictionary",
            "hr": "Pictionary",
            "en": "Pictionary",
            "total": 1,
            "unavailable": 0,
            "icon": "draw"
          },
          {
            "id": "5-seconds",
            "hr": "5 sekundi",
            "en": "5 Seconds",
            "total": 1,
            "unavailable": 0,
            "icon": "clock"
          },
          {
            "id": "activity",
            "hr": "Activity Original",
            "en": "Activity Original",
            "total": 1,
            "unavailable": 0,
            "icon": "party"
          },
          {
            "id": "alias",
            "hr": "Original Alias",
            "en": "Original Alias",
            "total": 1,
            "unavailable": 0,
            "icon": "party"
          },
          {
            "id": "monopoly-got",
            "hr": "Monopoly, Game of Thrones",
            "en": "Monopoly, Game of Thrones",
            "total": 1,
            "unavailable": 0,
            "icon": "board"
          },
          {
            "id": "chess",
            "hr": "Šah",
            "en": "Chess",
            "total": 1,
            "unavailable": 0,
            "icon": "chess"
          },
          {
            "id": "dixit",
            "hr": "Dixit",
            "en": "Dixit",
            "total": 1,
            "unavailable": 0,
            "icon": "cards"
          },
          {
            "id": "dixit-daydreams",
            "hr": "Dixit Daydreams",
            "en": "Dixit Daydreams",
            "total": 1,
            "unavailable": 0,
            "icon": "cards"
          },
          {
            "id": "dixit-harmonies",
            "hr": "Dixit Harmonies",
            "en": "Dixit Harmonies",
            "total": 1,
            "unavailable": 0,
            "icon": "cards"
          },
          {
            "id": "belot",
            "hr": "Karte za belot",
            "en": "Belot cards",
            "total": 1,
            "unavailable": 0,
            "icon": "cards"
          },
          {
            "id": "cluedo",
            "hr": "Cluedo",
            "en": "Cluedo",
            "total": 1,
            "unavailable": 0,
            "icon": "board"
          },
          {
            "id": "frustration",
            "hr": "Frustration!",
            "en": "Frustration!",
            "total": 1,
            "unavailable": 0,
            "icon": "dice"
          },
          {
            "id": "codenames",
            "hr": "Codenames",
            "en": "Codenames",
            "total": 1,
            "unavailable": 0,
            "icon": "cards"
          },
          {
            "id": "triestine",
            "hr": "Karte triestine",
            "en": "Triestine cards",
            "total": 1,
            "unavailable": 0,
            "icon": "cards"
          },
          {
            "id": "rummikub",
            "hr": "Rummikub",
            "en": "Rummikub",
            "total": 1,
            "unavailable": 0,
            "icon": "tiles"
          },
          {
            "id": "draw-out",
            "hr": "Draw Out",
            "en": "Draw Out",
            "total": 1,
            "unavailable": 0,
            "icon": "draw"
          },
          {
            "id": "poker",
            "hr": "Karte za poker",
            "en": "Poker cards",
            "total": 1,
            "unavailable": 0,
            "icon": "cards"
          },
          {
            "id": "catan",
            "hr": "Catan (osnovna igra)",
            "en": "Catan (base game)",
            "total": 1,
            "unavailable": 0,
            "icon": "board"
          },
          {
            "id": "catan-seafarers",
            "hr": "Catan Pomorci (proširenje)",
            "en": "Catan Seafarers (expansion)",
            "total": 1,
            "unavailable": 0,
            "icon": "board"
          },
          {
            "id": "scrabble",
            "hr": "Scrabble",
            "en": "Scrabble",
            "total": 1,
            "unavailable": 0,
            "icon": "tiles"
          },
          {
            "id": "twister",
            "hr": "Twister",
            "en": "Twister",
            "total": 1,
            "unavailable": 0,
            "icon": "party"
          }
        ]
      },
      "issues": {
        "label": [
          "Prijava problema",
          "Issue reports"
        ],
        "mode": "demo"
      },
      "saldo": {
        "label": [
          "Saldo kartice",
          "Card balance"
        ],
        "mode": "demo",
        "rules": {
          "manualOnly": true
        }
      }
    }
  },
  "trsat": {
    "name": "Trsat",
    "fullName": "Trsat",
    "path": "trsat",
    "activities": {
      "laundry": {
        "label": [
          "Praonica",
          "Laundry"
        ],
        "mode": "pending",
        "closure": true,
        "rules": {
          "machines": null,
          "startHour": 0,
          "endHour": 24,
          "slotMinutes": null,
          "bookingDays": null,
          "maxSlotsPerMachinePerDay": null,
          "priceCents": 250,
          "priceUnit": "cycle",
          "location": "pavilion-4-ground",
          "paymentHours": [
            "06:00",
            "21:30"
          ],
          "accessCard": true,
          "receptionBookingList": true,
          "detergentIncluded": true
        }
      },
      "dryers": {
        "label": [
          "Sušilice",
          "Dryers"
        ],
        "mode": "pending",
        "closure": true,
        "rules": {
          "machines": null,
          "startHour": 0,
          "endHour": 24,
          "slotMinutes": null,
          "bookingDays": null,
          "maxSlotsPerMachinePerDay": null,
          "priceCents": 50,
          "priceUnit": "cycle",
          "location": "pavilion-4-ground",
          "paymentHours": [
            "06:00",
            "21:30"
          ],
          "accessCard": true,
          "receptionBookingList": true
        }
      },
      "gym": {
        "label": [
          "Teretana",
          "Gym"
        ],
        "mode": "pending",
        "closure": true,
        "rules": {
          "capacity": null,
          "maxMinutes": null,
          "opening": [
            "06:00",
            "22:00"
          ],
          "booking": null,
          "membershipCents": 2000,
          "eligibility": "uniri-veleri-students",
          "model": null,
          "singleCents": 500,
          "singleMinutes": 120,
          "accessCard": true,
          "declarationRequired": true,
          "location": "pavilion-1-ground"
        }
      },
      "playstation": {
        "label": [
          "PlayStation soba",
          "PlayStation room"
        ],
        "mode": "pending",
        "closure": true,
        "rules": {
          "capacity": null,
          "maxMinutes": null,
          "advanceBooking": null,
          "cardRequired": null,
          "cardPresentation": true,
          "keyCollection": true
        },
        "catalog": [
          "Battlefield 2042",
          "Crash Bandicoot 4: It’s About Time",
          "Destruction AllStars",
          "FIFA 22",
          "Gran Turismo Sport",
          "GTA V",
          "Just Dance 2024",
          "It Takes Two",
          "NBA 2K22",
          "NBA 2K25",
          "Overcooked! / Overcooked! 2",
          "Riders Republic",
          "Star Wars Jedi: Fallen Order"
        ]
      },
      "sports": {
        "label": [
          "Sportska oprema",
          "Sports equipment"
        ],
        "mode": "pending",
        "closure": true,
        "rules": {
          "opening": [
            "06:00",
            "22:00"
          ],
          "maxMinutes": null,
          "cardRequired": null,
          "cardPresentation": true
        },
        "inventory": [
          {
            "id": "trsat-sport-basketball",
            "hr": "Oprema za košarku",
            "en": "Basketball equipment",
            "total": null,
            "unavailable": 0,
            "icon": "basketball",
            "stockConfirmed": false
          },
          {
            "id": "trsat-sport-football",
            "hr": "Oprema za mali nogomet",
            "en": "Futsal equipment",
            "total": null,
            "unavailable": 0,
            "icon": "ball",
            "stockConfirmed": false
          },
          {
            "id": "trsat-sport-handball",
            "hr": "Oprema za rukomet",
            "en": "Handball equipment",
            "total": null,
            "unavailable": 0,
            "icon": "ball",
            "stockConfirmed": false
          },
          {
            "id": "trsat-sport-badminton",
            "hr": "Oprema za badminton",
            "en": "Badminton equipment",
            "total": null,
            "unavailable": 0,
            "icon": "racket",
            "stockConfirmed": false
          },
          {
            "id": "trsat-sport-frisbee",
            "hr": "Frizbi",
            "en": "Frisbee",
            "total": null,
            "unavailable": 0,
            "icon": "disc",
            "stockConfirmed": false
          },
          {
            "id": "trsat-sport-archery",
            "hr": "Komplet za streličarstvo",
            "en": "Archery set",
            "total": null,
            "unavailable": 0,
            "icon": "ball",
            "stockConfirmed": false
          },
          {
            "id": "trsat-sport-pump",
            "hr": "Pumpa za lopte",
            "en": "Ball pump",
            "total": null,
            "unavailable": 0,
            "icon": "pump",
            "stockConfirmed": false
          },
          {
            "id": "trsat-sport-billiards",
            "hr": "Oprema za biljar",
            "en": "Billiards equipment",
            "total": null,
            "unavailable": 0,
            "icon": "ball",
            "stockConfirmed": false
          },
          {
            "id": "trsat-sport-table-tennis",
            "hr": "Oprema za stolni tenis",
            "en": "Table tennis equipment",
            "total": null,
            "unavailable": 0,
            "icon": "racket",
            "stockConfirmed": false
          }
        ]
      },
      "games": {
        "label": [
          "Društvene igre",
          "Board games"
        ],
        "mode": "pending",
        "closure": true,
        "rules": {
          "opening": [
            "06:00",
            "22:00"
          ],
          "maxMinutes": null,
          "cardRequired": null,
          "cardPresentation": true
        },
        "inventory": [
          {
            "id": "trsat-game-1",
            "hr": "5 sekundi",
            "en": "5 Seconds",
            "total": null,
            "unavailable": 0,
            "icon": "board"
          },
          {
            "id": "trsat-game-2",
            "hr": "Activity Original",
            "en": "Activity Original",
            "total": null,
            "unavailable": 0,
            "icon": "board"
          },
          {
            "id": "trsat-game-3",
            "hr": "Alias Hrvatska",
            "en": "Alias Hrvatska",
            "total": null,
            "unavailable": 0,
            "icon": "board"
          },
          {
            "id": "trsat-game-4",
            "hr": "Alias Original",
            "en": "Alias Original",
            "total": null,
            "unavailable": 0,
            "icon": "board"
          },
          {
            "id": "trsat-game-5",
            "hr": "Alias Party",
            "en": "Alias Party",
            "total": null,
            "unavailable": 0,
            "icon": "board"
          },
          {
            "id": "trsat-game-6",
            "hr": "Azul",
            "en": "Azul",
            "total": null,
            "unavailable": 0,
            "icon": "board"
          },
          {
            "id": "trsat-game-7",
            "hr": "Battleship",
            "en": "Battleship",
            "total": null,
            "unavailable": 0,
            "icon": "board"
          },
          {
            "id": "trsat-game-8",
            "hr": "Catan (osnovna igra)",
            "en": "Catan (base game)",
            "total": null,
            "unavailable": 0,
            "icon": "board"
          },
          {
            "id": "trsat-game-9",
            "hr": "Catan (dodatak za 5. i 6. igrača)",
            "en": "Catan (5–6 player extension)",
            "total": null,
            "unavailable": 0,
            "icon": "board"
          },
          {
            "id": "trsat-game-10",
            "hr": "Catan Pomorci (proširenje)",
            "en": "Catan Seafarers",
            "total": null,
            "unavailable": 0,
            "icon": "board"
          },
          {
            "id": "trsat-game-11",
            "hr": "Catan Gradovi i vitezovi (proširenje)",
            "en": "Catan Cities & Knights",
            "total": null,
            "unavailable": 0,
            "icon": "board"
          },
          {
            "id": "trsat-game-12",
            "hr": "Catan Blago, zmajevi i istraživači (proširenje)",
            "en": "Catan Treasures, Dragons & Adventurers",
            "total": null,
            "unavailable": 0,
            "icon": "board"
          },
          {
            "id": "trsat-game-13",
            "hr": "Codenames",
            "en": "Codenames",
            "total": null,
            "unavailable": 0,
            "icon": "board"
          },
          {
            "id": "trsat-game-14",
            "hr": "Čovječe, ne ljuti se",
            "en": "Ludo",
            "total": null,
            "unavailable": 0,
            "icon": "board"
          },
          {
            "id": "trsat-game-15",
            "hr": "Dixit",
            "en": "Dixit",
            "total": null,
            "unavailable": 0,
            "icon": "board"
          },
          {
            "id": "trsat-game-16",
            "hr": "Dixit 4 – Origins (proširenje)",
            "en": "Dixit 4 – Origins (expansion)",
            "total": null,
            "unavailable": 0,
            "icon": "board"
          },
          {
            "id": "trsat-game-17",
            "hr": "Domino",
            "en": "Domino",
            "total": null,
            "unavailable": 0,
            "icon": "board"
          },
          {
            "id": "trsat-game-18",
            "hr": "Jungle Speed",
            "en": "Jungle Speed",
            "total": null,
            "unavailable": 0,
            "icon": "board"
          },
          {
            "id": "trsat-game-19",
            "hr": "Karte za belot",
            "en": "Belot cards",
            "total": null,
            "unavailable": 0,
            "icon": "cards"
          },
          {
            "id": "trsat-game-20",
            "hr": "Karte za poker",
            "en": "Poker cards",
            "total": null,
            "unavailable": 0,
            "icon": "cards"
          },
          {
            "id": "trsat-game-21",
            "hr": "Karte triestine",
            "en": "Triestine cards",
            "total": null,
            "unavailable": 0,
            "icon": "cards"
          },
          {
            "id": "trsat-game-22",
            "hr": "Komplet 50 igara",
            "en": "50-game set",
            "total": null,
            "unavailable": 0,
            "icon": "board"
          },
          {
            "id": "trsat-game-23",
            "hr": "Let’s Party",
            "en": "Let’s Party",
            "total": null,
            "unavailable": 0,
            "icon": "board"
          },
          {
            "id": "trsat-game-24",
            "hr": "Monopoly Classic",
            "en": "Monopoly Classic",
            "total": null,
            "unavailable": 0,
            "icon": "board"
          },
          {
            "id": "trsat-game-25",
            "hr": "Pictionary",
            "en": "Pictionary",
            "total": null,
            "unavailable": 0,
            "icon": "board"
          },
          {
            "id": "trsat-game-26",
            "hr": "Risk, Game of Thrones",
            "en": "Risk, Game of Thrones",
            "total": null,
            "unavailable": 0,
            "icon": "board"
          },
          {
            "id": "trsat-game-27",
            "hr": "Rummikub",
            "en": "Rummikub",
            "total": null,
            "unavailable": 0,
            "icon": "board"
          },
          {
            "id": "trsat-game-28",
            "hr": "Scrabble",
            "en": "Scrabble",
            "total": null,
            "unavailable": 0,
            "icon": "board"
          },
          {
            "id": "trsat-game-29",
            "hr": "Scotland Yard",
            "en": "Scotland Yard",
            "total": null,
            "unavailable": 0,
            "icon": "board"
          },
          {
            "id": "trsat-game-30",
            "hr": "Story kocke",
            "en": "Story cubes",
            "total": null,
            "unavailable": 0,
            "icon": "board"
          },
          {
            "id": "trsat-game-31",
            "hr": "Šah",
            "en": "Chess",
            "total": null,
            "unavailable": 0,
            "icon": "chess"
          },
          {
            "id": "trsat-game-32",
            "hr": "Ticket to Ride Europe",
            "en": "Ticket to Ride Europe",
            "total": null,
            "unavailable": 0,
            "icon": "board"
          },
          {
            "id": "trsat-game-33",
            "hr": "Tip Tower",
            "en": "Tip Tower",
            "total": null,
            "unavailable": 0,
            "icon": "board"
          },
          {
            "id": "trsat-game-34",
            "hr": "Twister",
            "en": "Twister",
            "total": null,
            "unavailable": 0,
            "icon": "board"
          },
          {
            "id": "trsat-game-35",
            "hr": "UNO",
            "en": "UNO",
            "total": null,
            "unavailable": 0,
            "icon": "cards"
          },
          {
            "id": "trsat-game-36",
            "hr": "Yamb",
            "en": "Yamb",
            "total": null,
            "unavailable": 0,
            "icon": "dice"
          }
        ]
      },
      "issues": {
        "label": [
          "Prijava problema",
          "Issue reports"
        ],
        "mode": "demo"
      },
      "saldo": {
        "label": [
          "Saldo kartice",
          "Card balance"
        ],
        "mode": "pending",
        "rules": {
          "manualOnly": null
        }
      },
      "barbecue": {
        "label": [
          "Veselica – roštilj",
          "Veselica – barbecue area"
        ],
        "mode": "pending",
        "closure": false,
        "rules": {
          "location": "pavilion-4-behind",
          "eligibility": "scri-residents",
          "advanceReceptionNotice": true,
          "opening": null,
          "capacity": null,
          "maxMinutes": null,
          "bookingDays": null,
          "priceCents": null
        }
      }
    }
  }
};
const freeze=o=>{if(o&&typeof o==='object'&&!Object.isFrozen(o)){Object.values(o).forEach(freeze);Object.freeze(o);}return o;};
const id=Object.keys(definitions).find(k=>definitions[k].path&&location.pathname.split('/').includes(definitions[k].path))||'igk';
const storageKey=(id==='igk'?'':id+':')+'dom-app-admin-policy-v1';
let raw=null,adminState={revision:0,activities:{},details:{},staff:[],audit:[]},policyError=false;
try{raw=localStorage.getItem(storageKey);if(raw!==null){const v=JSON.parse(raw);if(!v||v.residence!==id||!Number.isInteger(v.revision)||!v.activities||!Array.isArray(v.staff)||!Array.isArray(v.audit))throw Error('policy');adminState=v;}}catch{policyError=true;}
const base=JSON.parse(JSON.stringify(definitions[id]));
const current=definitions[id];
for(const [k,v] of Object.entries(adminState.activities||{})){const a=current.activities[k];if(!a||!v||typeof v!=='object')continue;if(k==='gym'){if(id==='igk'&&v.rules?.model===138){if(['demo','pending','off'].includes(v.mode))a.mode=v.mode;for(const key of ['membershipCents','singleCents','extensionEnabled'])if(Object.hasOwn(v.rules,key))a.rules[key]=v.rules[key];}else if(id==='trsat'&&v.rules){for(const key of ['capacity','maxMinutes','opening','booking','membershipCents','singleCents'])if(Object.hasOwn(v.rules,key))a.rules[key]=v.rules[key];}continue;}if(['demo','pending','off'].includes(v.mode))a.mode=v.mode;if(v.rules&&typeof v.rules==='object')for(const [key,value] of Object.entries(v.rules))if(Object.hasOwn(a.rules||{},key)||key==='priceUnit'||key==='opening'||key==='notes')a.rules[key]=value;}
// V1.41: published Trsat facts are informational, not approval of a booking model.
// Preserve all previous policy drafts and operational records, but do not activate unverified workflows.
if(id==='trsat')for(const [k,a] of Object.entries(current.activities)){
 const official=base.activities[k];
 if(k!=='issues'&&a.mode==='demo')a.mode='pending';
 for(const [field,value] of Object.entries(official.rules||{}))if(value!=null&&a.rules[field]==null)a.rules[field]=value;
}
if(policyError)for(const [k,a] of Object.entries(current.activities))if(k!=='issues')a.mode='pending';
freeze(definitions);freeze(base);freeze(adminState);
const fresh=()=>!policyError&&localStorage.getItem(storageKey)===raw;
// Reload other open tabs after a policy update. The shared mutex also rejects stale writes.
window.addEventListener('storage',e=>{if(e.key===storageKey||e.key===null)location.reload();});
window.addEventListener('pageshow',e=>{if(e.persisted&&!fresh()&&!policyError)location.reload();});
const activity=k=>current.activities[k];
const mode=k=>activity(k)?.mode||'off';
const allows=k=>mode(k)==='demo';
const visible=k=>mode(k)!=='off';
const canClose=k=>visible(k)&&activity(k)?.closure===true;
const label=(k,en=false)=>activity(k)?.label[en?1:0]||k;
window.DORM_RESIDENCES=Object.freeze({definitions,id,current,base,activity,mode,allows,visible,canClose,label,storageKey,adminState,policyError,fresh});
})();
