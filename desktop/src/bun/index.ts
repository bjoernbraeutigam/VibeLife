// VibeLife desktop app: starts the bundled VibeLife server inside the app and
// shows the game master console in a native window. A tray icon keeps the
// server reachable after the window is closed (phones and the TV still need it).
import { ApplicationMenu, BrowserWindow, Tray, Utils } from "electrobun/main";
import Electrobun from "electrobun/main";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { mkdirSync } from "node:fs";
import { networkInterfaces } from "node:os";
import { join } from "node:path";

const FIRST_PORT = Number(process.env.PORT) || 3000;
const PORT_TRIES = 10;

// Same preference as the server's lanAddress(): home networks first, no docker/VPN.
function lanAddress(): string {
	const candidates: { name: string; address: string }[] = [];
	for (const [name, list] of Object.entries(networkInterfaces())) {
		for (const a of list || []) {
			if (a.family === "IPv4" && !a.internal) candidates.push({ name, address: a.address });
		}
	}
	const score = (c: { name: string; address: string }) =>
		(/^192\.168\./.test(c.address) ? 3 : /^10\./.test(c.address) ? 2 : /^172\./.test(c.address) ? 1 : 0) -
		(/docker|veth|br-|vmnet|vbox|tun|tap/i.test(c.name) ? 5 : 0);
	candidates.sort((a, b) => score(b) - score(a));
	return candidates[0]?.address ?? "localhost";
}

function portFree(port: number): Promise<boolean> {
	return new Promise((resolve) => {
		const probe = createServer();
		probe.once("error", () => resolve(false));
		probe.once("listening", () => probe.close(() => resolve(true)));
		probe.listen(port);
	});
}

async function findPort(): Promise<number | null> {
	for (let p = FIRST_PORT; p < FIRST_PORT + PORT_TRIES; p++) {
		if (await portFree(p)) return p;
	}
	return null;
}

const port = await findPort();
if (port === null) {
	await Utils.showMessageBox({
		type: "error",
		title: "VibeLife",
		message: "VibeLife kann nicht starten.",
		detail: `Die Ports ${FIRST_PORT}–${FIRST_PORT + PORT_TRIES - 1} sind alle belegt. Läuft VibeLife schon?`,
		buttons: ["Beenden"],
	});
	Utils.quit(1);
	throw new Error("no free port");
}

// Game state and admin PIN live in the user's app data folder, not in the app bundle.
const dataDir = Utils.paths.userData;
mkdirSync(dataDir, { recursive: true });
process.env.PORT = String(port);
process.env.STATE_FILE ??= join(dataDir, "state.json");
process.env.OPEN_BROWSER = "0";

const require = createRequire(import.meta.url);
require(join(import.meta.dir, "..", "server", "server.js"));

const localUrl = `http://localhost:${port}`;
const lanUrl = () => `http://${lanAddress()}:${port}`;

let win: BrowserWindow | null = null;

function openConsole() {
	if (win) {
		win.activate();
		return;
	}
	win = new BrowserWindow({
		title: "VibeLife – Spielleiter",
		url: `${localUrl}/admin`,
		frame: { width: 1180, height: 860, x: 120, y: 80 },
	});
	win.on("close", () => {
		win = null;
	});
}

// macOS menu bar: monochrome template icon; Windows/Linux trays get the coloured one.
const isMac = process.platform === "darwin";
const tray = new Tray({
	image: isMac ? "views://assets/tray.png" : "views://assets/tray-color.png",
	template: isMac,
	width: isMac ? 18 : 24,
	height: isMac ? 18 : 24,
});
tray.setMenu([
	{ type: "normal", label: "Spielleiter-Konsole öffnen", action: "console" },
	{ type: "normal", label: "Dashboard im Browser öffnen", action: "dash" },
	{ type: "normal", label: "Spieler-Adresse kopieren", action: "copy-play" },
	{ type: "normal", label: "Datenordner öffnen", action: "data" },
	{ type: "separator" },
	{ type: "normal", label: "VibeLife beenden", action: "quit" },
]);
tray.on("tray-clicked", (event: any) => {
	switch (event?.data?.action) {
		case "console":
			openConsole();
			break;
		case "dash":
			Utils.openExternal(`${lanUrl()}/dash`);
			break;
		case "copy-play":
			Utils.clipboardWriteText(`${lanUrl()}/play`);
			break;
		case "data":
			// Holds state.json and admin.json (delete admin.json to reset the PIN).
			Utils.openPath(dataDir);
			break;
		case "quit":
			Utils.quit(0);
			break;
		case undefined:
		case "":
			// Click on the icon itself (Windows/Linux): show the console.
			openConsole();
			break;
	}
});

// Edit roles make copy/paste and text selection work in the window on macOS.
ApplicationMenu.setApplicationMenu([
	{
		submenu: [
			{ label: "Spielleiter-Konsole öffnen", action: "console", accelerator: "CommandOrControl+N" },
			{ type: "separator" },
			{ role: "hide" },
			{ role: "hideOthers" },
			{ type: "separator" },
			{ role: "quit" },
		],
	},
	{
		label: "Bearbeiten",
		submenu: [
			{ role: "undo" },
			{ role: "redo" },
			{ type: "separator" },
			{ role: "cut" },
			{ role: "copy" },
			{ role: "paste" },
			{ role: "selectAll" },
		],
	},
	{
		label: "Fenster",
		submenu: [{ role: "minimize" }, { role: "toggleFullScreen" }, { role: "close" }],
	},
]);
ApplicationMenu.on("application-menu-clicked", (event: any) => {
	if (event?.data?.action === "console") openConsole();
});

// macOS: clicking the dock icon brings the console back.
Electrobun.events.on("reopen", () => openConsole());

openConsole();
console.log(`VibeLife Desktop: Server auf ${localUrl}, Daten in ${dataDir}`);
