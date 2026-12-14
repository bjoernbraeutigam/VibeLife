package io.github.braeubjoern.vibelife.tv;

/** The embedded Node.js runtime (nodejs-mobile) via cpp/node_bridge.cpp. Only in the ":server" process. */
final class NodeBridge {
    static {
        System.loadLibrary("c++_shared"); // needed by libnode.so
        System.loadLibrary("node");
        System.loadLibrary("vibelife-node");
    }

    private NodeBridge() {}

    /** Sets an environment variable for Node.js (before {@link #start}). */
    static native void setEnv(String key, String value);

    /** Runs Node.js with these arguments (the first is "node") until it ends; returns the exit code. */
    static native int start(String[] args);
}
