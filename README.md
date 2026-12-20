# Brewlabel by Brewnode

A print-ready beer label maker that turns completed Brewfather batches into a custom Brewnode label.

## Features

- Connect to Brewfather with a read-only API key and fetch up to 50 completed batches, newest first.
- Use batch-specific fermentable and hop quantities when Brewfather provides them.
- Include the batch number in the batch picker when available.
- Restyle labels and choose which batch values are visible in the preview; design preferences are saved in the current browser.
- Batch values are imported from Brewfather and remain read-only; their appearance and visibility can be customized.
- Print over the supplied stitched-label image, with the original black lettering removed for live batch details.
- Connecting to Brewfather and importing batches requires a Brewfather Premium account. You can still edit and print labels manually without connecting.

## Get started

Requires Node.js 18 or newer.

```bash
npm install
npm start
```

Open [http://localhost:3000](http://localhost:3000). `npm start` runs the React development server and its local API bridge.

For production, build the React app and run the same-origin server:

```bash
npm run build
npm run serve
```

The production server listens on `127.0.0.1:3001` by default. Set `PORT` to change the port. To make it accessible from your network, set `HOST=0.0.0.0` explicitly.

## Deploy to Netlify

The Netlify configuration builds the static app and publishes the two Netlify Functions used by the Brewfather connection. Connect this repository to Netlify and deploy with the default build settings from `netlify.toml`.

On Netlify, enter your Brewfather User ID and read-only API key in the app each session. The functions do not read credentials from Netlify environment variables or persist credentials; they forward the submitted values to Brewfather over HTTPS. Do not add your Brewfather API key as a Netlify environment variable.

## Connect Brewfather

Connecting to Brewfather and importing batches requires a Brewfather Premium account. Without Premium, you can still preview and print a label, but batch import will not work.

1. In Brewfather, open **Settings → API keys** and create a key with the **Batches: Read** (`batches.read`) scope.
2. Either enter your User ID and API key in Brewlabel, or copy `.env.example` to `.env` and add them there:

   ```dotenv
   BREWFATHER_USER_ID=your-brewfather-user-id
   BREWFATHER_API_KEY=your-read-only-api-key
   ```

   Restart the server after changing `.env`. When both values are present, the app connects and fetches batches automatically.
3. Choose a completed batch. Its beer name, recipe style, ABV, and bottling date populate the label and cannot be edited in Brewlabel. Use **Label appearance and visibility** in the preview to restyle the label and choose which fields to show.

The server reads `.env` locally and uses credentials only to request batches from `api.brewfather.app`; they are not sent to or bundled into the browser. The `.env` file is excluded from Git. Credentials entered in the form are sent to the local server for the request and are not persisted. Use an API key with read-only access.

## License

This project is released under the Beerware License:

```
Beerware License

Copyright (c) 2026 Brewnode

You are free to use, copy, modify, and redistribute this software for any
purpose, provided that this notice is kept with all copies.

If we meet someday and you find this software useful, you are welcome to buy
the Brewnode team a beer. No one is required to do so.

This software is provided "as is", without any warranty.
```

## Print

Select **Print label** to print only the label. In the print dialog, enable background graphics to include the reference image. Print size is 7.5 × 2.5 inches.

Uploaded backgrounds should use a 3:1 landscape ratio. For sharp printing at the label's 7.5 × 2.5 inch size, use an image around 2250 × 750 pixels; other sizes are stretched to fill the label.

## Available scripts

- `npm start` — start the React app and local Brewfather API bridge.
- `npm run build` — create a production build.
- `npm run serve` — serve the production build and API bridge.
- `npm test` — run the React test suite.
