import groovy.json.JsonSlurper
import java.net.URI
import java.security.MessageDigest
import java.util.zip.ZipEntry
import java.util.zip.ZipInputStream
import java.util.zip.ZipOutputStream

plugins {
    id("com.android.application")
}

// Same version as the server (package.json in the repository root).
@Suppress("UNCHECKED_CAST")
val appVersion = (JsonSlurper().parse(rootDir.resolve("../package.json")) as Map<String, Any>)["version"] as String
val (major, minor, patch) = appVersion.split(".").map { it.takeWhile(Char::isDigit).toInt() }

// ---------------------------------------------------------------- server on this TV
// The embedded Node.js runtime: nodejs-mobile (MIT), downloaded once and checked against this hash.
val nodeMobileVersion = "18.20.4"
val nodeMobileSha256 = "bd7321eaa1a7602fbe0bb87302df2d79d87835cf4363fbdd17c350dbb485c2af"
val nodeMobileUrl = "https://github.com/nodejs-mobile/nodejs-mobile/releases/download/v$nodeMobileVersion/nodejs-mobile-v$nodeMobileVersion-android.zip"
// ABIs of TV boxes and TVs; -Pvibelife.emulator adds x86_64 for the emulator.
val abis = listOf("arm64-v8a", "armeabi-v7a") + if (providers.gradleProperty("vibelife.emulator").isPresent) listOf("x86_64") else emptyList()
val libnodeDir = layout.buildDirectory.dir("libnode").get().asFile
val repoRoot = rootDir.resolve("..")

// libnode.so per ABI and the Node.js headers for the bridge (cpp/), into build/libnode.
val fetchLibnode by tasks.registering {
    val out = libnodeDir
    val url = nodeMobileUrl
    val sha = nodeMobileSha256
    inputs.property("sha256", sha)
    outputs.dir(out)
    doLast {
        val zip = out.resolve("nodejs-mobile.zip")
        out.mkdirs()
        if (!zip.isFile) URI(url).toURL().openStream().use { input -> zip.outputStream().use { input.copyTo(it) } }
        val actual = MessageDigest.getInstance("SHA-256").digest(zip.readBytes()).joinToString("") { "%02x".format(it) }
        if (actual != sha) {
            zip.delete()
            throw GradleException("nodejs-mobile download has SHA-256 $actual, expected $sha")
        }
        ZipInputStream(zip.inputStream()).use { z ->
            generateSequence { z.nextEntry }.filter { !it.isDirectory && (it.name.startsWith("bin/") || it.name.startsWith("include/")) }.forEach { e ->
                val f = out.resolve(e.name)
                if (!f.canonicalPath.startsWith(out.canonicalPath + File.separator)) throw GradleException("bad zip entry ${e.name}")
                f.parentFile.mkdirs()
                f.outputStream().use { z.copyTo(it) }
            }
        }
    }
}

// server.js, public/, gamemodes/ and the dependency files the server uses (android-tv/scripts/stage-server.mjs,
// needs Node.js and npm).
val stageServer by tasks.registering(Exec::class) {
    val out = layout.buildDirectory.dir("server-stage").get().asFile
    inputs.files(repoRoot.resolve("server.js"), repoRoot.resolve("package.json"), repoRoot.resolve("package-lock.json"))
    inputs.dir(repoRoot.resolve("public"))
    inputs.dir(repoRoot.resolve("gamemodes"))
    inputs.files(repoRoot.resolve("scripts/stage-server.mjs"), repoRoot.resolve("scripts/prune-deps.mjs"), repoRoot.resolve("scripts/runtime-files.mjs"))
    outputs.dir(out)
    inputs.file(rootDir.resolve("scripts/stage-server.mjs"))
    commandLine("node", rootDir.resolve("scripts/stage-server.mjs").path, out.path)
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
            abiFilters += abis
        }
        externalNativeBuild {
            cmake {
                arguments += "-DLIBNODE_DIR=${libnodeDir.path}"
                arguments += "-DANDROID_STL=c++_shared" // libnode.so needs libc++_shared.so in the APK
            }
        }
    }

    ndkVersion = "28.2.13676358"
    externalNativeBuild {
        cmake {
            path = file("src/main/cpp/CMakeLists.txt")
            version = "3.31.6"
        }
    }

    packaging {
        jniLibs {
            useLegacyPackaging = true // compressed in the APK: libnode.so is about 60 MB per ABI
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
    }
}

tasks.named("preBuild") { dependsOn(fetchLibnode) }
tasks.matching { it.name.startsWith("configureCMake") || it.name.startsWith("buildCMake") }.configureEach { dependsOn(fetchLibnode) }
