# API handler playground

From the repository root, install the locked dependencies with `npm ci`, then run `npm run demo` and open the local address printed by Angular CLI (normally `http://localhost:4200`). Only the frontend dev server is needed. Mock requests never leave the browser.

The page includes expected outcomes beside each control. Try **Drop connection**, **Fetch Users**, then **Silent Request**: the offline indicator turns on, clears on success, and the silent failure updates the last error without adding a notification. In the result scenario, run failure and then success to see a single click subscription deliver both outcomes. Form validation always fails, regardless of values entered.

The app registers the real adapter and handler in `src/demo/app.config.ts`. Keep the mock interceptor last: it returns the response itself. Non-mock requests pass through to the normal backend. The logger writes each normalized failure message to the browser console.

Build the static app with `npm run build:demo` (output: `dist-demo/browser`). Build the library independently with `npm run build`; demo code is outside its public API.
