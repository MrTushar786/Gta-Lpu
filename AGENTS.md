# LPU Campus Life

Read PLAN.md before changing the game. Keep React responsible for the interface and Three.js and Cannon for simulation and rendering. Preserve both offline and static builds and the existing save format.

- Run npm run build and npm test after feature changes. Use node smoke.mjs and node smoke.mjs --gpu to exercise both paths. Use GAME_BROWSER=chrome when the Playwright browser is unavailable.
- Use Playwright Interactive for live keyboard, mouse and screenshot checks. Inspect the output after each visual change. Report measured frame rates and internal and output sizes separately.
- Use ImageGen for original bitmap art and save reusable prompts in .prompts. Keep assets local.
- Keep dated implementation notes, decisions, test results and open issues under .logs.
- Consult current OpenAI docs before any API integration. Keep secrets off the client. For rendering questions use Context7 when available or official Three.js documentation.
