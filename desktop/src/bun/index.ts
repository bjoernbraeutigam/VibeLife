// VibeLife desktop app: starts the bundled VibeLife server inside the app and
// shows the game master console in a native window. A tray icon keeps the
// server reachable after the window is closed (phones and the TV still need it).
import { ApplicationMenu, BrowserWindow, Tray, Utils } from "electrobun/main";
import Electrobun from "electrobun/main";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { cpSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { networkInterfaces } from "node:os";
import { join } from "node:path";

const FIRST_PORT = Number(process.env.PORT) || 3000;
const PORT_TRIES = 10;

// Same preference as the server's lanAddress(): default-route interface first, then home
// networks; VM bridges (virbr0 …), docker and VPN last.
function defaultRouteInterface(): string | null {
	try {
		for (const line of readFileSync("/proc/net/route", "utf8").split("\n").slice(1)) {
			const [iface, dest] = line.trim().split(/\s+/);
			if (dest === "00000000") return iface;
		}
	} catch {
		// not Linux
	}
	return null;
}

const VIRTUAL_IF = /docker|veth|br-|virbr|vmnet|vbox|lxcbr|lxdbr|podman|cni|flannel|tun|tap|wg|zt|tailscale|utun/i;

function lanAddress(): string {
	const candidates: { name: string; address: string }[] = [];
	for (const [name, list] of Object.entries(networkInterfaces())) {
		for (const a of list || []) {
			if (a.family === "IPv4" && !a.internal) candidates.push({ name, address: a.address });
		}
	}
	const route = defaultRouteInterface();
	const score = (c: { name: string; address: string }) =>
		(c.name === route && !VIRTUAL_IF.test(c.name) ? 10 : 0) +
		(/^192\.168\./.test(c.address) ? 3 : /^10\./.test(c.address) ? 2 : /^172\./.test(c.address) ? 1 : 0) -
		(VIRTUAL_IF.test(c.name) ? 5 : 0);
	candidates.sort((a, b) => score(b) - score(a));
	return candidates[0]?.address ?? "localhost";
}

// Probe on IPv4: without a host Bun's net server binds "::" and fails on systems with
// IPv6 turned off, which made every port look busy. A server on "::" (dual stack) still
// occupies 0.0.0.0, so busy ports are detected either way.
function portFree(port: number): Promise<boolean> {
	return new Promise((resolve) => {
		const probe = createServer();
		probe.once("error", () => resolve(false));
		probe.once("listening", () => probe.close(() => resolve(true)));
		probe.listen(port, "0.0.0.0");
	});
}

async function findPort(): Promise<number | null> {
	for (let p = FIRST_PORT; p < FIRST_PORT + PORT_TRIES; p++) {
		if (await portFree(p)) return p;
	}
	return null;
}

// Game state and admin PIN live in the user's app data folder, not in the app bundle.
const dataDir = Utils.paths.userData;
// The identifier changed with the GitHub owner name: take over the data of the old folder once.
const OLD_ID = "io.github.bjoernbraeutigam.vibelife";
const NEW_ID = "io.github.braeubjoern.vibelife";
const oldDataDir = dataDir.split(NEW_ID).join(OLD_ID);
if (oldDataDir !== dataDir && !existsSync(dataDir) && existsSync(oldDataDir)) {
	try {
		cpSync(oldDataDir, dataDir, { recursive: true });
	} catch {}
}
mkdirSync(dataDir, { recursive: true });
process.env.STATE_FILE ??= join(dataDir, "state.json");

// Menu texts follow the language chosen in the console (read once at start).
// Without a saved language: English, like the server.
const TEXT = {
	en: {
		cantStart: "VibeLife cannot start.",
		portsBusy: (a: number, b: number) => `Ports ${a}–${b} are all in use. Is VibeLife already running?`,
		quitBtn: "Quit",
		windowTitle: "VibeLife – Game Master",
		openConsole: "Open game master console",
		openDash: "Open dashboard in browser",
		copyPlay: "Copy player address",
		openData: "Open data folder",
		quit: "Quit VibeLife",
		edit: "Edit",
		window: "Window",
		closeTitle: "Close the game master console?",
		closeDetail: "This also stops the VibeLife server: phones and the dashboard lose the connection. The game state is saved and restored at the next start.",
		closeQuit: "Close and stop server",
		closeCancel: "Cancel",
	},
	de: {
		cantStart: "VibeLife kann nicht starten.",
		portsBusy: (a: number, b: number) => `Die Ports ${a}–${b} sind alle belegt. Läuft VibeLife schon?`,
		quitBtn: "Beenden",
		windowTitle: "VibeLife – Spielleiter",
		openConsole: "Spielleiter-Konsole öffnen",
		openDash: "Dashboard im Browser öffnen",
		copyPlay: "Spieler-Adresse kopieren",
		openData: "Datenordner öffnen",
		quit: "VibeLife beenden",
		edit: "Bearbeiten",
		window: "Fenster",
		closeTitle: "Spielleiter-Konsole schließen?",
		closeDetail: "Dabei wird auch der VibeLife-Server beendet: Handys und Dashboard verlieren die Verbindung. Der Spielstand wird gespeichert und beim nächsten Start wiederhergestellt.",
		closeQuit: "Schließen und Server beenden",
		closeCancel: "Abbrechen",
	},
};
function savedLanguage(): "en" | "de" {
	try {
		const s = JSON.parse(readFileSync(process.env.STATE_FILE as string, "utf8"));
		const lang = s && s.settings && s.settings.language;
		return lang === "de" ? "de" : "en";
	} catch {
		return "en"; // first start
	}
}
const T = TEXT[savedLanguage()];

const port = await findPort();
if (port === null) {
	await Utils.showMessageBox({
		type: "error",
		title: "VibeLife",
		message: T.cantStart,
		detail: T.portsBusy(FIRST_PORT, FIRST_PORT + PORT_TRIES - 1),
		buttons: [T.quitBtn],
	});
	Utils.quit(1);
	throw new Error("no free port");
}
process.env.PORT = String(port);
process.env.OPEN_BROWSER = "0";

const require = createRequire(import.meta.url);
const server = require(join(import.meta.dir, "..", "server", "server.js"));

const localUrl = `http://localhost:${port}`;
const lanUrl = () => `http://${lanAddress()}:${port}`;

let win: BrowserWindow | null = null;

function openConsole() {
	if (win) {
		win.activate();
		return;
	}
	win = new BrowserWindow({
		title: T.windowTitle,
		url: `${localUrl}/admin`,
		frame: { width: 1180, height: 860, x: 120, y: 80 },
	});
	// Closing the console stops the whole app and with it the server, after asking.
	// will-close must be answered right away, so the close is refused first and the app
	// quits once the dialog is confirmed.
	win.on("will-close", (event: any) => {
		event.response = { allow: false };
		void confirmQuit();
	});
	win.on("close", () => {
		win = null;
	});
	// Links that open a new window (the dashboard and player addresses): open them in the
	// system browser instead of a second app window.
	win.webview.on("new-window-open", (event: any) => {
		const d = event?.data?.detail;
		const url = typeof d === "string" ? d : d?.url;
		if (typeof url === "string" && /^https?:\/\//.test(url)) Utils.openExternal(url);
	});
}

let asking = false;
async function confirmQuit() {
	if (asking) return;
	asking = true;
	try {
		const { response } = await Utils.showMessageBox({
			type: "warning",
			title: "VibeLife",
			message: T.closeTitle,
			detail: T.closeDetail,
			buttons: [T.closeQuit, T.closeCancel],
			defaultId: 1,
			cancelId: 1,
		});
		if (response === 0) quitApp();
	} finally {
		asking = false;
	}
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
	{ type: "normal", label: T.openConsole, action: "console" },
	{ type: "normal", label: T.openDash, action: "dash" },
	{ type: "normal", label: T.copyPlay, action: "copy-play" },
	{ type: "normal", label: T.openData, action: "data" },
	{ type: "separator" },
	{ type: "normal", label: T.quit, action: "quit" },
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
			quitApp();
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
			{ label: T.openConsole, action: "console", accelerator: "CommandOrControl+N" },
			{ type: "separator" },
			{ role: "hide" },
			{ role: "hideOthers" },
			{ type: "separator" },
			{ role: "quit" },
		],
	},
	{
		label: T.edit,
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
		label: T.window,
		submenu: [{ role: "minimize" }, { role: "toggleFullScreen" }, { role: "close" }],
	},
]);
ApplicationMenu.on("application-menu-clicked", (event: any) => {
	if (event?.data?.action === "console") openConsole();
});

// Quit from the dialog or the tray: save, tell the network that vibelife.local is gone, then quit.
function quitApp() {
	server.flushSave();
	server.mdnsGoodbye(() => Utils.quit(0));
}

// Every way of quitting (dialog, tray, menu): write the latest game state first.
Electrobun.events.on("before-quit", () => server.flushSave());

// macOS: clicking the dock icon brings the console back.
Electrobun.events.on("reopen", () => openConsole());

openConsole();
console.log(`VibeLife Desktop: server at ${localUrl}, data in ${dataDir}`);
