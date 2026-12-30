Drop real CC0 / Mixamo / Sketchfab .glb 3D models into this folder (assets/models/).
`npm run build` automatically copies them into public/models/ for Vercel / HTTP serving,
and src/assets-loader.js loads them automatically at runtime with AnimationMixer & PBR shadows.

Supported filenames (exact):
  Vehicles (facing -Z, metres):
    sports_car.glb    (Verto GT Coupe)
    suv.glb           (GT-X Off-Roader)
    sedan.glb         (Apex Executive)
    ambulance.glb     (Uni Hospital Ambulance)
    bus.glb           (LPU Express Bus)
    ecart.glb         (Campus E-cart)
    bicycle.glb       (Bicycle)

  Rigged Characters (Mixamo-compatible clips: Idle, Walk, Run, Punch, Kick, Hit, Fall/KO):
    ashok.glb         (Dr. Ashok Kumar Mittal)
    rashmi.glb        (Dr. Rashmi Mittal)
    student.glb       (Campus students)

Recommended free sources:
  - Characters + animations: https://www.mixamo.com (export as GLB via Blender or glTF Converter)
  - Cars & props (CC0): https://kenney.nl/assets/car-kit or https://polyhaven.com/models
