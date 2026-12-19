# Bobby’s Care

The parent folder contains the static GitHub Pages app. GitHub Pages only serves the frontend. Each device connects directly to the shared PostgreSQL database through a restricted Supabase RPC. A personal key is required for every read and write. The Supabase publishable key in the frontend identifies the project and is safe for use in a browser.

## Build

From this folder, use Node 22.18 or newer, run `npm ci` and `npm run build`, then commit the regenerated files in the parent folder with any source changes. The build uses the existing HTML and illustrations in that folder and replaces the bundled JS, CSS and dependency licenses.

## Data

The database definition in `database.sql` is provided for maintenance. Caregiver key hashes, the profile and the initial routine and entries live only in the database. Never add caregiver keys, exports or production data to this folder. To revoke a key, disable that member in the private members table. To clear access on a device, choose Lock journal from the caregiver menu.

The client sends entry versions to detect concurrent changes. Open browsers check for new entries every 12 seconds and when focus or connectivity returns. Writes require a connection. If a save fails, leave the entry open and retry after reconnecting.
