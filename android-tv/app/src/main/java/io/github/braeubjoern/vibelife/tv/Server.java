package io.github.braeubjoern.vibelife.tv;

/** A VibeLife server: its base address (http://host:port), name and version as it reported them. */
final class Server {
    final String url;
    final String name; // local name such as "vibelife.local", or null
    final String version; // e.g. "0.2.7", or null for servers that don't say

    Server(String url, String name, String version) {
        this.url = url;
        this.name = name;
        this.version = version;
    }

    /** Host and port without "http://", e.g. "192.168.178.20:3000". */
    String address() {
        return url.replaceFirst("^https?://", "");
    }
}
