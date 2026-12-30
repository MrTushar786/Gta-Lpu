# LPU Campus Life | Realistic Car Handling & Vehicle Physics Defaults

Use this physics specification for every 4-wheel vehicle (`Sports Car`, `SUV`, `Sedan`, `Ambulance`, `E-cart`, `Campus Bus`). Translate every physical law into **Three.js + `cannon-es` `RaycastVehicle`** running at a fixed `120 Hz` physics substep (`world.step(1/120, dt, 4)`), with zero frame-rate-dependent jumps, bounces, or runaway launches.

## 1. Static Equilibrium, Center of Mass & Suspensions

- **Exact Equilibrium Spawn (Zero Launch / Zero Drop):** Compute chassis spawn height directly from spring sag (`eqSag = g / (4 * stiffness)`) and wheel mount offset (`restChassisY = groundY + wheelRadius + (restLength - eqSag) - connLocalY`) so upward spring impulse equals gravity on Frame 0. Never spawn a vehicle with compressed springs or intersecting the ground collider.
- **Center of Mass (`CoM`):** Keep the chassis collision box raised above ground clearance and lower the effective roll center using `rollInfluence` (`0.03–0.08`) rather than extreme raw torque, preventing rollover flips on sharp corners while preserving authentic body lean.
- **Spring & Damper Pairing (`dampingRelaxation > dampingCompression`):**
  - **Sports Car (`Verto GT Coupe`, `1380 kg`, AWD):** stiff track suspension (`stiffness: 48`, `rest: 0.24 m`, `maxTravel: 0.18 m`, `dampingCompression: 5.8`, `dampingRelaxation: 6.8`, `rollInfluence: 0.03`).
  - **Sedan (`Apex Executive`, `1540 kg`, RWD):** balanced street suspension (`stiffness: 34`, `rest: 0.28 m`, `maxTravel: 0.22 m`, `dampingCompression: 4.4`, `dampingRelaxation: 5.2`, `rollInfluence: 0.05`).
  - **SUV (`GT-X Off-Roader`, `2100 kg`, AWD):** plush tall-travel suspension (`stiffness: 26`, `rest: 0.36 m`, `maxTravel: 0.30 m`, `dampingCompression: 3.6`, `dampingRelaxation: 4.4`, `rollInfluence: 0.08`).
  - **Ambulance / Van (`2600 kg`, RWD):** firm commercial damping (`stiffness: 36`, `rest: 0.32 m`, `dampingCompression: 4.6`, `dampingRelaxation: 5.6`, `rollInfluence: 0.06`).
  - **Campus Bus (`6800 kg`, RWD):** heavy-duty damped air-ride (`stiffness: 38`, `rest: 0.34 m`, `dampingCompression: 5.2`, `dampingRelaxation: 6.4`, `rollInfluence: 0.04`).
  - **E-cart (`640 kg`, RWD):** light nimble shuttle (`stiffness: 32`, `rest: 0.24 m`, `dampingCompression: 4.0`, `dampingRelaxation: 4.8`, `rollInfluence: 0.05`).
- **Max Suspension Force Clamp:** Cap `maxSuspensionForce` at `mass * 18`–`22` N so kerb/bump hits absorb naturally without catapulting the car skyward.
- **Anti-Roll Bars (ARBs):** Apply proportional left-vs-right spring-compression transfer across each axle so corners load the outside tires realistically without excessive chassis roll.

## 2. Ackermann Steering, Weight Transfer & Tire Grip

- **True Ackermann Geometry:** Turn the inside front wheel sharper than the outside front wheel ($\cot\delta_o - \cot\delta_i = T / L$) so front tires track clean concentric arcs without scrubbing.
- **Speed-Sensitive Steering & Self-Centering:** Taper maximum steering angle smoothly with speed (`~33°` parking → `~16°` at `50 km/h` → `~7°` at `140+ km/h`). Use smooth progressive rack turn-in (`~4.5–6.5 rad/s`) and speed-assisted return-to-center (caster aligning torque) so keyboard `A`/`D` feels weighted, never darty or twitchy.
- **Tire Friction & Drift (`frictionSlip`):**
  - Keep normal tarmac lateral grip high enough for predictable cornering (`2.4–3.6`), scaled by surface (`road: 1.0`, `hard: 0.92`, `grass: 0.65`, `soil/dirt: 0.58`).
  - Under **Handbrake / Drift (`Shift`)**, drop rear `frictionSlip` progressively (`~0.95–1.2`) while keeping front bite stronger, plus subtle counter-steer assist so slides feel controllable like GTA V / Forza Horizon rather than spinning uncontrollably.
- **Weight Transfer & Trail Braking:** Under braking, forward inertia compresses front springs and unloads the rear; apply front-biased brake calipers (`62% front / 38% rear`) and gentle ABS lateral stabilization so braking straight stops cleanly with visible nose dive and zero rear spinouts.
- **Aerodynamic Downforce & Drag:** Apply meaningful high-speed downforce only to aerodynamic sports/executive chassis (`Sports Car`, `Sedan`), keeping `SUV`/`Bus`/`E-cart` light and natural.

## 3. Engine Torque Curve, Gearbox & Coasting

- **Realistic Acceleration Curve (No Rocket Launches):** Tune forward acceleration to believable real-world `0–100 km/h` timings (`Sports Car ~3.4 s`, `Sedan ~6.0 s`, `SUV ~7.2 s`, `Ambulance ~8.5 s`, `Campus Bus ~13 s`, `E-cart ~6.5 s`) instead of instant teleport-like wheelspin.
- **6-Speed Multi-Gear Transmission & Engine Braking:** Couple wheel RPM directly to gear ratios × final drive, deliver smooth bell-curve torque peaking in mid-range (`torqueAt(rpm)`), execute crisp automatic/manual shifts (`N` toggles Auto/Manual, `Q`/`B` shift), and apply proportional **engine braking** when lifting off throttle (`W`).
- **Standstill Rotor Lock:** Zero out sub-threshold solver creep (`< 0.35 m/s`) after `world.step` while brakes are applied so cars sit completely still on level ground.
