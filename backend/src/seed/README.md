# Synthetic Network Generator

This directory contains the logic for deterministically generating a synthetic electrical subdivision matching the KSPDB requirements.

## Generation Rules

- **Substations**: 4 fixed substations.
- **Feeders**: Between 15 and 30 feeders distributed across substations.
- **Transformers (DTs)**: Between 100 and 200 DTs clustered around a base geographical coordinate.
- **Poles**: 
  - Each DT has between 9 and 240 poles (median biased towards ~70 using a polynomial skew).
  - Poles are laid out geographically using a random-walk algorithm (radial line + 1-5 branches), with approximately 30m spacing per pole.
  - **Topology**: ~40% of DTs have fully recorded topology (a valid spanning tree with `seq_on_line` and `parent_pole_id`). The other ~60% have unknown topology (these fields are NULL).
  - **Devices**: ~91% of poles have an assigned sensor `device_id`.
  - **Metadata**: ~97% of poles have a `pincode`.

## Determinism

The generator relies on a seeded pseudo-random number generator (PRNG) based on the `mulberry32` algorithm (`random.ts`). This ensures that running the generator with the same seed produces exactly the same network topology, geographic coordinates, and attributes every time.

This deterministic property is critical for consistent end-to-end testing and localization algorithm verification.

## Idempotency

The `seed.ts` script in the database directory executes this generator on boot. It uses a **skip-if-populated** strategy: if any feeders are found in the database, it assumes the database is already seeded and cleanly skips execution. This prevents duplicate data and speeds up container restarts.
