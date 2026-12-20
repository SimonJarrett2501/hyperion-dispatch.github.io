# Hyperion · Interstellar Dispatch

## Technical specification and acceptance criteria

This specification draws on ten exchanges in the [original design discussion](https://chatgpt.com/share/6b0ea93b-7008-83ea-b7d8-9e94976ffa6a). Each exchange consists of Simon’s message and the reply. Simon subsequently defined the early completion bonus and authorized a reproducible scenario for unspecified worlds and economic parameters.

### Fleet registry · exchanges 1 and 3–6

| Class | Role | FTL speed, ly/s | Departure | Arrival | Berths for small craft |
|---|---|---:|---:|---:|---|
| AET shuttle | Dry cargo, personnel and shuttle service | 0.0167 | 10 min | 10 min | — |
| MANTA corvette | Defense | 0.015 | 10 min | 10 min | — |
| Goliath battleship | Defense | 0.1 | 20 min | 20 min | 1 AET or MANTA |
| Negev landing ship | Personnel | 0.11 | 15 min | 15 min | — |
| Damocles missile carrier | Defense | 0.1 | 20 min | 20 min | — |
| Hermes space liner | Personnel | 1.2 | 5 min | 5 min | Up to 4 AETs and MANTAs combined |
| Karakum superheavy tanker | Fuel | 0.9 | 30–90 min | 30–90 min | 2 AETs |
| Sayan superheavy mining liner | Raw materials | 0.89 | 30–90 min | 30–90 min | 2 AETs |

**F01** Ships of all eight classes coexist. Each has a unique ID, individual log, home port and current location. Ships remain at their destination after a flight. Each inhabited world has a spaceport and a local fleet. Fleet composition may vary.

**F02** The English designation for СКАТ (СКоростной Аэрокосмический Транспортник) is AET, Aerospace Express Transporter. Other classes use their assigned names. Load the eight approved silhouettes from the original PNG and WebP drawings. Use 512 × 512 textures on the map, in the registry and in ship records. The ship record displays the icon at 128 to 192 pixels depending on screen width.

**F03** Verify speed and the full, separate departure and arrival allowances for each class. Departure includes ascent and establishing a stable trajectory. Arrival includes orbital capture or suborbital approach and landing. Hermes performs both maneuvers in orbit at celestial bodies and cannot land on a surface.

### Stars, worlds and maps · exchanges 1–4 and 9

**A01** The left side of the terminal contains a 4:3 window. Center the rotatable 3D map on the Sun and use actual positions within 100 light-years of Earth. Include the full available radial selection of the catalogs. Document coverage, observational gaps, reference frame, units and epochs.

**A02** Distinguish measured positions, distances, spectra, components of multiple systems and known exoplanets from the Hyperion scenario. Nearly every star has planets and some planets have moons. Identify generated bodies, estimates for missing parameters, settlements and generated specializations as scenario data. Generation is deterministic.

**A03** Proxima Centauri b and TRAPPIST-1 d are industrial worlds, marked dark gray. Ross 128 b and other agrarian or urban worlds are green. Uninhabited worlds are white and have no spaceport. Support selecting a system, zooming, selecting a planet or moon and returning to the sector.

**A04** Color-code stellar spectral types. Give each ship class a distinct pixel icon. The first click selects and tracks a ship. A second click opens its telemetry and actions. Provide layers for orbits, spheres of influence and FTL exclusion zones, predictions, autonomous flights, routes by ship class, resource shortages, spaceport traffic and traffic density. Distinguish actual tracks, predictions, planned maneuvers, canceled routes and orbits.

### Physics and time · exchanges 2–4 and 7–9

**P01** Interstellar traffic, star systems, local motion and the economy run concurrently on a shared clock. Analytical orbits use natural periods, including shorter periods around red dwarfs when the physical parameters imply them. Hold Shift for ×10 or Ctrl + Shift for ×50, including in fullscreen.

**P02** Model time at port, takeoff or departure from orbit, FTL transit, system entry, orbital capture or suborbital approach, descent and landing. Hermes waits in orbit at celestial bodies. Use local gravity and thrust to calculate actual and predicted tracks. Distant flights can advance by events. Changing maps preserves flight progress.

**P03** The interstellar leg is straight and uses the class speed. On FTL exit, reset the initial velocity vector and match the destination star’s velocity. Local propulsion begins the next stage.

**P04** Both FTL entry and exit require g/g₀ < 0.75 relative to the body whose sphere of influence contains the ship. Account for nested lunar, planetary and stellar spheres. One reference body governs clearance. Local motion includes the influence of surrounding bodies. For a spherical body the FTL exclusion radius is R/√0.75, measured from the center. The boundary itself is excluded. Check both ends of the flight and allow exit near a planet outside the exclusion zone. Show the local gravity ratio, drive status and reference body in telemetry.

### Flights, intervention and docking · exchanges 1–5 and 9

**L01** Stations and fleets operate autonomously. Systems separated by ≤5 ly exchange ships and resources according to demand, stock and ship availability. The dispatcher may order longer flights. Ship control modes are AUTONOMOUS, ASSIGNED and OVERRIDE.

**L02** Rerouting a ship in flight starts from its current position, incurs an extra charge and releases the promised delivery at the former destination. The ship proceeds to the selected port for loading or unloading. Display the canceled route, recalculate the prediction and enforce gravity limits.

**L03** Offer DIRECT flight, a ride aboard a CARRIER and INTERCEPT of a moving carrier. Check rendezvous geometry, availability and compatibility. Allow ordered intermediate stops. Break out distance, FTL time, maneuvers, waiting and docking time. Compare the costs of direct and shared travel.

**L04** An AET may take off, catch a passing carrier, dock in space and ride aboard. Docking and undocking each occupy both ships for the same 60 simulation seconds. Count each interval once. Observe the registry’s berth and class limits, reserve berths in advance even under competing orders, and release unnecessary reservations on a change of orders. A docked craft moves with its carrier.

**L05** Transfers are possible in flight and while holding in orbit. After release a shuttle may proceed to its own destination. Hermes passengers reach the surface by shuttle. Without a shuttle, cargo waits in orbit and the surface request stays outstanding.

### Economy · exchanges 1–5 and Simon’s clarification

**E01** Worlds request goods and services with varying urgency, including evacuation. Account for ship roles, availability, supply, demand and priority. Stock movements have visible consequences. Fuel and raw material shortages affect production and future deliveries.

**E02** The dispatch department has its own balance. Heavier ships and longer flights cost more. A shared leg uses carrier travel that is already paid for. Autonomous operations have a separate budget. The department receives both regular allocations and request rewards.

**E03** The five ledger codes are ALLOCATION, REWARD, OPERATING COST, OVERRIDE COST and NEGATIVE COST. A request completed **strictly before the deadline** earns an early bonus in addition to the regular reward. Completion at or after the deadline earns the regular reward only. Post each transaction once. The log must account for balance changes.

### Workstation · exchanges 1–5 and 9

**U01** Observer and Dispatcher modes show traffic, worlds, requests, fleets and trajectories. The dispatcher issues orders and overrides. The autonomous network runs in both modes.

**U02** The right-hand console shows distance in ly, AU and km, total time including maneuvers, ships at the selected port, world requests and notifications. Dim unavailable choices. Keep the balance accessible. Record departures, arrivals, delays, cancellations and transactions in the shift log and the relevant ship logs.

**U03** Use rectangular panels, technical identifiers, clear Cyrillic, monospaced readouts and concise system messages. Use the RGB222 palette for the interface and the map with 64 colors and channel levels 00, 55, AA and FF. Use #000000 for backgrounds and title bars, #FFFFAA for text, #AAAA55 for ochre, #AAFFAA for mint, #FFAAAA for pink, #55AAAA for teal and #005500 for green highlights. Set Latin and Cyrillic text in Sector Mono on an 8×16 grid and use pixel icons. Keep readouts and symbols legible when selected or zoomed.

**U04** Save the shift locally. Restore the clock, fleet, operations, inventories, requests, reservations, balance and carrier links on reload. Resuming a shift posts each transaction and runs each operation once.

### Scope of the scenario and acceptance

Fleet size follows from port counts and their local fleets. Cost rates, initial balance, fleet quotas, settlement density, quantities, scenario epoch and maneuver thrust are simulation parameters. FEZ originated as a proposed interface label for the FTL exclusion zone.

Verify each requirement numerically, by scenario or through the interface. Cover the strict FTL threshold, combined maneuver times, simultaneous 60-second docking, the inclusive 5 ly limit, delivery to the surface, the exact bonus deadline and resuming an active shift. Record the results in the test report.

### Additions during development

**A05** Proxima Centauri c is an uninhabited scenario world. Additional planets around existing stars are permitted. Consider the habitable zone, stellar spectrum and known activity, likely composition and landing suitability. Gas giants have no surface ports. Identify estimated parameters when measurements are missing. Habitable-zone membership alone cannot establish the presence of water, life or an oxygen atmosphere.

**A06** Keep three orthogonal axes at the lower right of the map. +Z points to Earth’s north celestial pole. +X has the Galactic Center’s right ascension and lies in Earth’s equatorial plane. +Y = +Z × +X. The indicator rotates with the camera and retains its orientation across map levels and zoom settings.

### Settlement, specializations and supplies

**A07** Industrial worlds predominate and agrarian worlds are rare. Venus, Mars, Europa, Ganymede, Titan, Iapetus, Triton and Enceladus have surface ports. Assign mining or salt extraction to industrial worlds without a specified industry. Port and industry assignments are reproducible. The Worlds registry supports filtering by industry, inspecting stocks and planning a flight.

**E04** Every inhabited world consumes fuel and provisions. Garrison worlds use more provisions and foundries use more fuel. Ports supply their own products. Garrisons can also request personnel reinforcements. E13 lists their requirements. Worlds may request several resources concurrently. Show stocks, current production, inputs and consumption.

**E05** Track stock separately by commodity. Each industry has its own inputs and products. Shortages of required inputs reduce production. Consumption rates and batch sizes belong to the scenario.

| Specialization | Output or service | Designated world |
|---|---|---|
| Foundry | Smelts metal from ore, with higher fuel consumption | Mars |
| Mining | Ore | Proxima Centauri b |
| Oil | Petroleum fractions, hydrocarbons and fuel | Titan |
| Ice | Water ice or unique types of ice | Enceladus |
| Salt | Salts, including sulfates and nitrates | Venus |
| Garrison | Stations troops, provides defense and consumes more provisions | Unspecified |
| Factory | Uses refined metal, hydrocarbons and salts to produce machinery and spare parts | Moon |

**F04/L06** AET and Hermes carry provisions, machinery, spare parts and refined metal. Karakum carries hydrocarbons and fuel. Hermes and Sayan carry ice and salts. Sayan carries ore. Apply the same eligibility rules to manual and autonomous orders. Hermes requires a shuttle for surface deliveries and unloads directly at Helios.

**A08** Retain known exoplanet names and designators. Sort new planets of each star by semimajor axis and assign unused letters starting with b. Skip reserved designators, including Proxima Centauri c. Display the full stellar name, catalog number and component. Preserve identifiers when loading a saved shift. Cards, search results and registries omit internal generation labels.

**E06** Machinery and spare parts are separate dry cargoes with individual stocks, demand, requests, production and delivery records. AET and Hermes can fulfill these requests.

**A09** The system map shows stars and planets. Natural satellites and ships in orbit or on the surface appear in Local view. Place ship markers outside the visible disk with their own hit areas and retain their link to physical positions. Clicking anywhere on the disk selects the body. Show moons fits the moons’ orbits in the view.

**H01–H04** Helios is an orbital spaceport in a circular equatorial geostationary orbit around Earth. It can be an origin, destination or stop. The station has zero gravity of its own and permits immediate FTL entry at berth. Departure and arrival each take 1/20 of the class allowance. Ship-to-ship operations still take one minute each. Hermes can berth, load and unload directly here. Other destinations require a shuttle for transfers to the surface.

**A10/U03** Use the approved yellow Helios icon near Earth. Double ship icon sizes on the map, in the registry and in telemetry. Use #FFAA55 for the selected ship’s silhouette and #55AA55 for all other ships. Restore green when the selection clears. Use “Rocky planet” as the surface label. Render headings and map labels at screen resolution with Cyrillic support.

**U05/U06** Place the fullscreen toggle beside the three camera controls. Retain the three map levels, camera controls and time acceleration in fullscreen. Escape returns to the regular view. Releasing Ctrl while holding Shift restores ×10. Releasing Shift restores ×1.

**S01–S02** Settle the nearest whole number to 80% of systems within 100 ly. Count a known multiple system once. Every system with a component within 20 ly has a rocky planet or moon with a port. Uninhabited systems have no ports. Keep the original three agrarian worlds and reproducibly select four more in the habitable zones of quiet stars. Eligible bodies include rocky planets and rocky moons of gas giants.

**S03** Additional industrial worlds have small local shuttle fleets. Garrisons form a separate class marked in ocher. Only military ships may be based there. When upgrading a shift and reassigning a civilian ship’s home port, preserve its class, ID, operation and position.

**S04** Include Sirius A and B in one binary system with their measured parameters. Allow switching between components on the system map. Stellar positions refer to the catalog epochs.

**D01–D06** With a compatible small craft selected, clicking a carrier with a free berth prompts “DOCK WITH CARRIER?” before changing selection. CANCEL retains the current state. YES rechecks the mode, berth and rendezvous, reserves the berth and orders the approach. Docking occupies both ships. The craft stays aboard until undocking and retains cargo from an interrupted flight.

**A11** Highlight systems with at least three spaceports on the sector overview. Count planets, moons and stations across all components. Systems with fewer ports are dim selectable points. Selection and route markers are independent of the port count.

**A12** In Local view, the system star lights planets and moons. The globe, touchdown point and flight path share the same scale. As a ship descends, its position marker approaches its footprint on the surface. The globe hides the landing site and the part of the trajectory beyond the horizon. Offset ship icons remain selectable. The selected ship shows its altitude or “On the surface” and, when applicable, “Beyond horizon”.

### Fleet, camera and sound · release 9

**F05–F07** Apply the multipliers to the total count per class from the release 8 generator and round to the nearest integer, with halves rounded up. The following base totals precede catalogue expansions and the Helios reinforcement in F10.

| Class | Multiplier | Previous | Revised | Capacity |
|---|---:|---:|---:|---:|
| AET | 1.5 | 15,411 | 23,117 | 40 |
| MANTA | 0.667 | 1,164 | 776 | 30 |
| Goliath | 1 | 127 | 127 | 80 |
| Damocles | 0.333 | 85 | 28 | 80 |
| Negev | 0.333 | 1,088 | 362 | 120 |
| Hermes | 1 | 1,074 | 1,074 | 400 |
| Karakum | 0.5 | 96 | 48 | 600 |
| Sayan | 0.333 | 1,051 | 350 | 600 |

Apply home port, specialization, class compatibility and berth limits. An AET or MANTA occupies 80 units inside a hangar. Include internal berth reservations immediately in flight planning. Goliath’s single external berth leaves its full cargo capacity available. Check remaining capacity before a manual order, autonomous transport or docking. Display free and total capacity in ship records and the console.

**F08** To deliver to a surface, Hermes needs a suitable shuttle aboard or an available docking port for a local AET. If the hold has less than 80 units free, the AET takes cargo at an external docking port. Each AET carries up to 40 units per trip. The rest waits in orbit. Close the request and pay the reward once the receiving warehouse has the full quantity. Helios accepts direct deliveries.

**F09** Autonomous planning checks that the cargo fits and limits shuttle collection by available berths and capacity remaining after loading.

**F10** Helios has 32 registered ships, including 18 AETs, 10 Hermes liners, two Karakum tankers and two Sayan liners. Autonomous dispatch from the station stops when only 24 free ships remain. The dispatcher can still issue orders. In a new shift each oil world has two Karakums. Sayan liners concentrate at ore, ice and salt producers. Industrial, agricultural and urban ports receive extra AETs and Hermes liners. Garrisons receive more military ships. When an existing shift loads, Helios receives reinforcements once. Unused ships relocate in batches on one-time transfer flights. Active orders and cargo remain intact.

**F11** To load a Hermes in stable orbit, choose cargo from the local port, select TRANSFER or DOCK and press START LOADING. The terminal displays shuttle availability, wave count and duration. At least one free AET on the surface and one free docking port are required. The warehouse sets aside the entire manifest once. Each wave launches up to four AETs together. Each carries 40 units, except when fewer remain. A single shuttle can carry several cargo types.

- **TRANSFER** uses external docking ports. AETs transfer their loads to the liner, return to the surface and repeat until the last wave has landed. Four AETs load 400 units in 66 minutes over three waves of 160, 160 and 80 units.
- **DOCK** takes 11 minutes. The loaded AETs stay aboard. Each occupies 80 units of capacity, including its cargo. Four AETs can bring 160 units in one wave. At the first stop they detach together and deliver their loads.

**V01** Right-click clears selection and stops tracking. Suppress the browser context menu in interactive panels. Preserve position in the map’s frame, orientation and scale. Tracking preserves physical scale when switching between kilometers and light-years. Back and Forward, left of the map levels, restore the view, system, body, ship and camera settings. A new action after Back branches the history.

**U07** Preload Starting website and play it once at the saved volume when the loading screen closes. A click, tap or keystroke during loading may unlock audio early. If the browser still blocks playback, play the recording on the first permitted interaction in the terminal. Ship selected and Ship deselected apply across workspaces. Ship takeoff, Ship landing, Docking, Undocking and FTL Enter follow local events in the open system or near the open body. See U08 for FTL Enter. A shared volume control is available on the fullscreen map and persists between visits.

### Transport, orbital cues and map · release 10 and later

**E07–E08** Urban worlds supply personnel. Garrisons supply personnel and defense. Production replenishes availability and pickup depletes it. AET, Negev and Hermes transport personnel. MANTA, Goliath and Damocles provide defense. The dispatcher may enter a quantity under Take aboard or accept a request. Manual and autonomous orders check port specialization, ship role, stock and capacity. Hermes uses shuttles for surface transfers.

**U08** Use the revised FTL Enter recording for FTL departure from a body’s vicinity. Local approaches by AET or MANTA use orbit and docking cues. Play env_ship_up.wav at −5 dB relative to master volume upon reaching stable orbit, including Hermes orbital capture. Use the berthing cue at Helios.

**V02** A ship appearing in system or local view emits a ring in the icon’s color, expanding and fading over 1.8 real seconds. Center it on the ship marker at arrival or shuttle release, respect filters and keep the body selectable.

**E09** Show up to 40 available ships with sufficient stock for the request. Measure current 3D distance to the requesting body or station, including orbital positions. Rank nearest first and display the distance beside the origin. An AET can serve a large refined metal order in batches of up to 40 units. The order is reserved during the flight. Once a batch arrives, any outstanding balance reopens with the original deadline. The request card shows the shipment size and the registry shows delivery progress. The usual reward rules apply once, on completion.

**E10** For evacuation, the requesting port is the pickup point. AET and Negev embark passengers on the surface. A shuttle takes the group to a Hermes in stable orbit. After pickup the transport automatically heads to the nearest urban world by spatial distance. The dispatcher may reroute it. Partial delivery reopens the remainder of the request. Pay after the entire group arrives.

**E11** At initialization or once on upgrading a save, add 3,100–4,700 units to stocks of locally produced materials and 160–480 to other material stocks. Use a reproducible variation per port and commodity. Production can replenish material stocks to 5,500. E13 sets batch sizes for nine world types. Helios requests 80–280 units of fuel and 32 of provisions. Preserve consumption rates.

**U10** Stop search matches partial names of planets, moons and the station. Enter adds the selected port. Preserve stop order. Hovering over or selecting a body in the terminal leaves the clipboard unchanged. Use the name buttons in the Fleet and Requests tables to copy a name.

**U11** In fullscreen, clicking or dragging the right-hand tab reveals the same dispatch console. Worlds, map search, origin, destination and stops share a system, planet and moon catalog. Sort systems by distance from the camera anchor when opened. Show one colored dot per inhabited world, including moons. Empty systems have no dots. Only spaceports can be route points.

**E12** Once evacuees board, the console shows the assigned port. Reselecting the flight or its shuttle shows the current destination. The dispatcher may choose another receiving world, including an agrarian world.

**D09** The selected carrier’s console lists IDs, cargo and maneuver status for all docked and incoming AETs and MANTAs. Select an ID to inspect the individual craft. The dispatcher can release it once the current maneuver ends. An AET with evacuees released at an urban or agrarian world ferries them to the surface and credits the delivery to the request.

**S05** Add four agrarian worlds to the existing seven in distinct systems 80–100 ly from the Sun. Each is rocky, receives 0.7–1.1 times Earth’s stellar flux and stays in a quiet star’s habitable zone throughout its orbit. Add ports, stocks, local ships and requests when upgrading a shift.

**S06** Reassign five urban and six agrarian ports below 0.7 S to reproducibly chosen industries. Move each former role to a rocky planet orbiting the same star in its habitable zone at 0.7–1.1 S. Keep the original ports available for flights.

**L09** An idle Karakum on an oil world automatically loads fuel. Sayan loads local ore, ice or salts at the corresponding world. At the autonomous operations check, load as much as available stock and free capacity allow. After the standard maneuver the ship awaits orders in a circular orbit. Its altitude in local body radii is half the altitude of Helios in Earth radii. Save the cargo with the shift. Deliver the requested quantity against an order or take the remainder directly to a recipient. Returning to a suitable base allows reloading and ascent to orbit again.

**U12** For a loaded ship, rank systems with at least one port requesting cargo from its hold first. Measure distance from the ship to the closest matching body or, for systems without demand, to the nearest star in each system. Include open requests and deliveries assigned to this ship. Evacuation pickups do not create demand for incoming personnel. Rank before pagination and include multiple stars and moons.

**U13** Place RU / EN above the Dispatcher / Observer selector on the right and in the fullscreen map header. Preserve the active flight, selection, camera, plan, filters and expanded catalog branches when switching. Store the language separately from the shift. Localize labels, notifications, past log entries, units and plurals. Search accepts both languages. Copy buttons use the displayed language. Use AET for СКАТ in English and the registry’s Latin spellings for other ships. IDs, letter designators, route codes and ledger codes are shared across languages.

**L10** At the start of a new shift, every Sayan and Karakum at a world matching its specialization awaits orders in a stable high orbit with 600 units of local cargo. When an older shift is opened for the first time, idle ships and ships ascending automatically are placed in orbit and topped up from local stock, subject to occupied berths and cargo already aboard. Active flights and docking operations continue. Subsequent returns follow L09.

**P05** Each Sayan or Karakum takeoff and landing takes 1800 + 6Q seconds, where Q is the actual load at the start of the maneuver, from 0 to 600 units. Count cargo in the hold, shipments assigned to requests and 80 units per AET aboard. Berth reservations only affect available capacity. Forecasts include planned loading and docking. At Helios, divide the resulting duration by 20.

**V03** The sector map zooms in to 0.001 light-years.

**U14** Picking an available ship from a request opens the local map at its default zoom and tracks the vessel at its current body. The console retains the selected request, ship and destination.

### Request distribution

**E13** Entries are cargo capacity units per order. Zero excludes requests. Ice supplies process water. Hydrocarbons include crude oil. World details show demand and batch size.

| World | Personnel | Provisions | Defense | Spares | Machinery | Ore | Salts | Ice | Metal | Fuel | Hydrocarbons |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Urban | 0 | 4 | 12 | 12 | 12 | 0 | 0 | 4 | 12 | 40 | 0 |
| Agrarian | 4 | 0 | 12 | 12 | 4 | 0 | 12 | 12 | 4 | 4 | 12 |
| Garrison | 4 | 40 | 0 | 40 | 40 | 0 | 0 | 12 | 4 | 80 | 0 |
| Factory | 40 | 40 | 12 | 0 | 0 | 4 | 12 | 40 | 80 | 40 | 80 |
| Mining | 40 | 40 | 12 | 40 | 40 | 0 | 0 | 12 | 12 | 40 | 4 |
| Salt | 12 | 4 | 4 | 12 | 12 | 0 | 0 | 40 | 4 | 4 | 4 |
| Ice | 12 | 4 | 4 | 4 | 12 | 0 | 4 | 0 | 4 | 4 | 4 |
| Foundry | 12 | 12 | 12 | 40 | 12 | 80 | 12 | 12 | 0 | 40 | 4 |
| Oil | 4 | 4 | 12 | 12 | 12 | 4 | 12 | 40 | 4 | 0 | 0 |

**E14** None, low, medium, high and very high demand correspond to batches of 0, 4, 12, 40 and 80 with selection weights of 0, 1, 2, 3 and 4. Shortages are prioritized by time to depletion, with weighted selection for ties. Each port can have up to three concurrent orders for distinct cargo types, including personnel and defense.

**E15** Rebalance unassigned orders once per saved shift. Keep IDs and quantities for completed, assigned and partially delivered orders and any eligible request in the dispatch plan. Finish shipments in transit under their original terms.

**E16** The Moon is a factory world producing machinery and spare parts. Remove the former generic factory product from stock and unassigned requests. Account for committed shipments as spare parts while preserving volumes and order IDs.

**E17** Load requests at producers or at Helios, subject to stock. Apply this to ship selection, manual dispatch and autonomous transport. Cargo already on board remains available for delivery. Evacuees board at the requesting port.

**L11** An AET or MANTA can switch from DIRECT to CARRIER during a maneuver. The same outbound destination retains the order, cargo and queued stops. During approach the operator can select a new onward destination and a carrier at the arrival port. Reserve the berth immediately, complete the maneuver and land or climb as needed. Docking and undocking each take one minute.

**E18** In dispatcher mode, landed ships can adjust each compatible local product using a slider or a numeric input. Helios allows transfers from storage. Controls start at the quantities aboard. Lowering a value returns cargo to storage. All goods share capacity. Assigned orders use cargo already aboard. Manually delivered goods count toward open requests up to the quantity received.

**E19** Fuel and hydrocarbons can share a tanker. Selected ships wait on the surface during manual loading. After deselection, specialized liners resume automatic staging with the selected cargo. Maneuver time reflects all goods aboard.

**E20** Loading Hermes at Helios accounts for shuttle space. Orbital unloading transfers each cargo type in turn within the capacity of the serving shuttles.

**U15** The destination list offers a shortcut to the nearest world requesting any cargo aboard. Rank matching systems by the current distance from the ship to the nearest matching body, including moons. Expand the closest system and highlight matching worlds in green.

**E21** Show all 11 cargo sliders and stock levels for available ships berthed at Helios. List compatible goods first and label the disabled controls.

**U16** Display outstanding quantities for open and assigned requests on every destination, including unhighlighted worlds. Subtract delivered quantities. Show the remaining amount in the nearest destination shortcut and the console request line.

**U17** In Stops, project the remaining cargo after the destination and queued stops. Highlight the nearest open request for remaining cargo measured from the last planned port. Exclude planned ports and evacuations from suggestions. Recalculate after adding or clearing stops.

**L12** At intermediate ports deliver only the outstanding quantity requested on arrival. Carry the balance onward. Apply normal unloading at the final port.

**U18** Show the two-color Hyperion emblem in orange #FFAA55 and white #FFFFFF on a transparent background above a stepped progress bar and a startup log in the selected language. Append one line per stage.

1. Connecting terminal drivers...
2. Loading interface preset...
3. Connecting to the chiral network...
4. Building galactic map...
5. Range: 0-100 ly.
6. Ready!

Reach 100% after loading catalogs and graphics, creating or restoring the shift, rendering the interface and connecting the controls. At 100%, reveal the START button between the emblem and progress bar together with Ready! Move the emblem 50 px higher on standard-height screens, with a compact layout on short screens. The top-right RU/EN control works during loading and persists the terminal language. Press START to dismiss the screen, start the shift clock and play the sound per U07. Provide a retry button if the terminal fails to load.

**U19** Show ship tips only for the object in Body view. Selecting a planet in System view or changing the departure port without opening Body view does not trigger a tip. No ship selection is required. If a Karakum or Sayan is waiting in high orbit, show the loading tip with both liner images, then highlight Stops with a frame and arrow. If a Hermes is present, explain its capacity and how to dock. When both tips apply, show Hermes second. Each tip has two cards with an OK button. Remember completion in the browser after the second card. Pause the shift clock while the tips are visible. Preserve the current step on language changes.
