import type { ElectrobunConfig } from "electrobun";
import rootPackage from "../package.json";

export default {
	app: {
		name: "VibeLife",
		identifier: "io.github.bjoernbraeutigam.vibelife",
		version: rootPackage.version,
	},
	build: {
		mainProcess: "bun",
		bun: {
			entrypoint: "src/bun/index.ts",
		},
		// The VibeLife server, staged by `npm run stage` (scripts/stage.mjs).
		copy: {
			"stage/server/**": "server",
			"assets/tray.png": "views/assets/tray.png",
			"assets/tray-color.png": "views/assets/tray-color.png",
		},
		mac: {
			bundleCEF: false,
			icons: "assets/icon.iconset",
		},
		linux: {
			bundleCEF: false,
			icon: "assets/icon.png",
		},
		win: {
			bundleCEF: false,
			icon: "assets/icon-256.png",
		},
	},
	runtime: {
		// Closing the window keeps the server running for phones and the TV;
		// quit from the tray or the app menu.
		exitOnLastWindowClosed: false,
	},
} satisfies ElectrobunConfig;
