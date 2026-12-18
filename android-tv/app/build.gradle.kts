import groovy.json.JsonSlurper
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream

plugins {
    id("com.android.application")
}

// Same version as the server (package.json in the repository root).
@Suppress("UNCHECKED_CAST")
val appVersion = (JsonSlurper().parse(rootDir.resolve("../package.json")) as Map<String, Any>)["version"] as String
val (major, minor, patch) = appVersion.split(".").map { it.takeWhile(Char::isDigit).toInt() }

// ---------------------------------------------------------------- server on this TV
// Node.js, built from the official source for Android by android-tv/node/build.sh (version in
// android-tv/node/node.env). Expected in <node dir>/<abi>/node and <node dir>/<abi>/libc++_shared.so;
// <node dir> is VIBELIFE_NODE_DIR (environment or Gradle property), default android-tv/node/out.
val repoRoot = rootDir.resolve("..")
val nodeEnv = rootDir.resolve("node/node.env").readLines()
    .filter { it.contains("=") && !it.trimStart().startsWith("#") }
    .associate { it.substringBefore("=").trim() to it.substringAfter("=").trim() }
val nodeDir = (providers.gradleProperty("VIBELIFE_NODE_DIR").orNull ?: System.getenv("VIBELIFE_NODE_DIR"))
    ?.takeIf { it.isNotBlank() }?.let { file(it) } ?: rootDir.resolve("node/out")
val nodeAbis = listOf("arm64-v8a", "armeabi-v7a", "x86_64").filter { nodeDir.resolve("$it/node").isFile }
if (nodeAbis.isEmpty()) {
    throw GradleException(
        "No Node.js for Android in $nodeDir. Build it with android-tv/node/build.sh (see docs/android-tv.md) " +
            "or set VIBELIFE_NODE_DIR to a folder with <abi>/node and <abi>/libc++_shared.so."
    )
}
for (abi in nodeAbis) {
    val built = nodeDir.resolve("$abi/VERSION").takeIf { it.isFile }?.readText()?.trim()
    if (built != null && built != nodeEnv["NODE_VERSION"]) {
        throw GradleException("Node.js in $nodeDir/$abi is $built, android-tv/node/node.env wants ${nodeEnv["NODE_VERSION"]}: build it again.")
    }
}

// node runs as a program of its own; Android only lets apps execute files from their native library
// folder, so it goes into the APK as lib/<abi>/libnode.so (with libc++_shared.so next to it).
abstract class NodeLibs : DefaultTask() {
    @get:InputDirectory
    abstract val node: DirectoryProperty

    @get:Input
    abstract val abis: ListProperty<String>

    @get:OutputDirectory
    abstract val out: DirectoryProperty

    @TaskAction
    fun copy() {
        val dir = out.get().asFile
        dir.deleteRecursively()
        for (abi in abis.get()) {
            val src = node.get().asFile.resolve(abi)
            val dst = dir.resolve(abi).apply { mkdirs() }
            src.resolve("node").copyTo(dst.resolve("libnode.so"))
            src.resolve("libc++_shared.so").copyTo(dst.resolve("libc++_shared.so"))
        }
    }
}

val nodeLibs by tasks.registering(NodeLibs::class) {
    node.set(nodeDir)
    abis.set(nodeAbis)
    out.set(layout.buildDirectory.dir("generated/nodeLibs"))
}

// server.js, server/, public/, gamemodes/ and the dependency files the server uses (scripts/stage-server.mjs,
// shared with the desktop build; needs Node.js and npm).
val stageServer by tasks.registering(Exec::class) {
    val out = layout.buildDirectory.dir("server-stage").get().asFile
    inputs.files(repoRoot.resolve("server.js"), repoRoot.resolve("package.json"), repoRoot.resolve("package-lock.json"))
    inputs.dir(repoRoot.resolve("server"))
    inputs.dir(repoRoot.resolve("public"))
    inputs.dir(repoRoot.resolve("gamemodes"))
    inputs.files(repoRoot.resolve("scripts/stage-server.mjs"), repoRoot.resolve("scripts/prune-deps.mjs"), repoRoot.resolve("scripts/runtime-files.mjs"))
    outputs.dir(out)
    commandLine("node", repoRoot.resolve("scripts/stage-server.mjs").path, out.path)
}

// One asset, assets/server.zip, unpacked by ServerService on the TV.
abstract class ServerAssets : DefaultTask() {
    @get:InputDirectory
    abstract val stage: DirectoryProperty

    @get:OutputDirectory
    abstract val out: DirectoryProperty

    @TaskAction
    fun pack() {
        val root = stage.get().asFile
        val dir = out.get().asFile
        dir.deleteRecursively()
        dir.mkdirs()
        ZipOutputStream(dir.resolve("server.zip").outputStream()).use { zip ->
            root.walkTopDown().filter { it.isFile }.sortedBy { it.path }.forEach { f ->
                zip.putNextEntry(ZipEntry(f.relativeTo(root).invariantSeparatorsPath))
                f.inputStream().use { it.copyTo(zip) }
                zip.closeEntry()
            }
        }
    }
}

val serverAssets by tasks.registering(ServerAssets::class) {
    stage.set(layout.dir(stageServer.map { it.outputs.files.singleFile }))
    out.set(layout.buildDirectory.dir("generated/serverAssets"))
}

android {
    namespace = "io.github.braeubjoern.vibelife.tv"
    compileSdk = 36
    buildFeatures {
        buildConfig = true // VERSION_NAME for the user agent
    }

    defaultConfig {
        applicationId = "io.github.braeubjoern.vibelife.tv"
        minSdk = 24
        targetSdk = 36
        versionCode = major * 10000 + minor * 100 + patch
        versionName = appVersion
        ndk {
            abiFilters += nodeAbis
        }
    }

    packaging {
        jniLibs {
            useLegacyPackaging = true // extracted on install (node must be a file to run) and compressed in the APK
        }
    }

    // Release signing: your own key from the environment (VIBELIFE_KEYSTORE, …_PASSWORD, …_ALIAS);
    // without it the public debug key, only for test builds (the release workflow refuses it).
    val keystore = System.getenv("VIBELIFE_KEYSTORE")?.takeIf { it.isNotBlank() }
    signingConfigs {
        // Fixed debug key in the repository (not secret): every build has the same signature, so
        // a newer APK installs over an older one. A key of your own replaces it (see below).
        getByName("debug") {
            storeFile = rootDir.resolve("debug.keystore")
            storePassword = "android"
            keyAlias = "androiddebugkey"
            keyPassword = "android"
        }
        if (keystore != null) {
            create("release") {
                storeFile = file(keystore)
                storePassword = System.getenv("VIBELIFE_KEYSTORE_PASSWORD")
                keyAlias = System.getenv("VIBELIFE_KEY_ALIAS")
                keyPassword = System.getenv("VIBELIFE_KEYSTORE_PASSWORD")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = if (keystore != null) signingConfigs.getByName("release") else signingConfigs.getByName("debug")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    lint {
        abortOnError = true
        warningsAsErrors = false
    }
}

androidComponents {
    onVariants { variant ->
        variant.sources.assets?.addGeneratedSourceDirectory(serverAssets, ServerAssets::out)
        variant.sources.jniLibs?.addGeneratedSourceDirectory(nodeLibs, NodeLibs::out)
    }
}
