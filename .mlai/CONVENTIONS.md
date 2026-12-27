# Conventions

- Report a test, build or fix as passing only after running it in the same task; quote the command and its result, and write "Not verified:" otherwise.
- Before calling UI work done, check changed app screens (ignoring generated artifacts like graphify-out/graph.html) at 390px and 1280px for overflow, clipped text, overlap, and contrast; fix issues introduced by the current slice and log pre-existing shared-chrome defects separately. If a screen requires a live session/DB that isn't running, record "Not visually verified (login gate)".
